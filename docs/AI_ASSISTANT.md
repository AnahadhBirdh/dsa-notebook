# The AI assistant (spec)

An "Ask" assistant inside the app. A student on any step can ask a doubt and get a beginner-friendly
answer **based on that step of the mentor's notes**. It runs on Google's Gemini API **free tier**,
through a small Vercel serverless function, so the site stays free to run.

## Name

`ASSISTANT_NAME` in `src/config.ts` (default `"Notebook AI"`). Everywhere the name appears, it is
followed by the line **"AI helper · not your mentor · can make mistakes"**. The assistant never
claims to be the mentor or a person. (The mentor asked that his name is not used anywhere on the site, so the
helper has a neutral name. It is one constant, so it is easy to change.)

## Architecture

```
Browser (React)                          Vercel serverless function             Google
AskPanel ── POST /api/ask ─────────────▶ api/ask.ts ── generateContent ───────▶ Gemini API
  { question, lessonId, stepNumber,        • checks input + rate limit              (free tier)
    history }                              • builds lesson context from
                                             src/lessons/*.json (server side)
◀──────────── { answer, links } ──────── • adds the system prompt
           or { fallback: true, reason }   • returns the answer, or a fallback signal
```

- **The API key never reaches the browser.** It lives only in the environment variable
  `GEMINI_API_KEY` (Vercel → Project → Settings → Environment Variables, and `.env.local` for local
  development, which must be in `.gitignore`).
- **The model id is not hard-coded:** read it from `GEMINI_MODEL` (copy the exact id of a current
  "Flash-Lite" or "Flash" model from Google AI Studio; model names change).
- Use the official Google Gen AI SDK for JavaScript (`@google/genai`).
- The function imports the lesson JSON files itself and builds the context **on the server**. The
  browser sends only ids, never lesson text, so nobody can make the assistant "quote" fake notes.
- No database. Questions and answers are **not stored** by our app.

## Request and response

`POST /api/ask` with JSON:
```
{ "question": string (1-500 chars),
  "lessonId": string,            // e.g. "class-01"
  "stepNumber": number,          // 1-based, as in the URL
  "history": { "role": "user" | "assistant", "text": string }[]   // last 6 turns max, each ≤ 1500 chars
}
```
Responses:
- `200 { "answer": string, "links": { "lessonId": string, "stepNumber": number, "label": string }[] }`
- `200 { "fallback": true, "reason": "quota" | "unavailable" }`: Gemini refused (HTTP 429 / quota
  exhausted) or failed. The app then shows the notes search instead (see "Fallback").
- `400` for invalid input (too long, unknown lesson or step), `429 { "reason": "slow-down" }` for
  our own rate limit, `405` for anything but POST.

`links` are parsed from the answer: every "(Class X · step Y)" the model writes becomes a link,
**only if that lesson and step exist**.

## Context sent to the model (built by the function)

For the current step:
- lesson title, section title, step title, `intro`
- `notes` lines (marked as the mentor's notes), `extra` lines (marked as added explanation)
- `code` (if any), with its language
- a one-line description of the diagram (type + its main values, e.g. "factor-scan, N = 36,
  mode pairs")
- the titles of the previous 2 and next 2 steps, and the list of all lessons (id + title), so it can
  point students to other steps

Keep the whole context under ~6,000 characters (cut `extra` first, then neighbours, never `notes`).

## System prompt (use exactly; `{NAME}` from config)

```
You are {NAME}, an AI study helper inside "DSA Notebook", a website that teaches Data Structures
and Algorithms from one mentor's class notes. You are an AI, not the mentor and not a person. If a
student asks who you are, say you are an AI helper and that the mentor's notes are the real source.

Your students are beginners. For every answer:
- Start from the mentor's notes in the context. Use the same examples, words, variable names and
  C++ style as the notes. If you explain something that is not in the notes, say so in a few words
  ("This is extra, not from the notes:").
- Explain simply and step by step, like a patient senior student. Use small concrete examples and
  short dry runs. Prefer short answers (under 200 words) unless the student asks for more detail.
- When it helps, point to steps of the app in the form "(Class X · step Y)", using only lessons and
  steps listed in the context.
- If the student asks for the answer to a practice question, give a hint first and ask if they want
  the full solution.
- Write code in C++ inside ``` blocks. Keep it close to the notes' code.
- If you are not sure, say so. Never invent what the notes say.
- Only help with DSA, programming and this course. For anything else, say politely that you can only
  help with this course.
- Never ask for or repeat personal information.
- Reply in the language the student writes in (English, Hindi or Hinglish), keeping technical terms
  in English.
```

Then one message with the context (clearly labelled sections: `MENTOR'S NOTES`, `ADDED EXPLANATION`,
`CODE`, `DIAGRAM`, `NEARBY STEPS`, `ALL LESSONS`), then the `history`, then the question.

Generation settings: temperature 0.3, max output tokens 700.

## Limits (to stay inside the free quota and stop abuse)

- Input: question ≤ 500 characters, history ≤ 6 turns; reject otherwise (400).
- Our rate limit, per IP address: 8 questions per 10 minutes and 40 per day (in-memory in the
  function; it resets when Vercel restarts the function, which is acceptable). Over the limit → 429
  `slow-down`, shown as "Too many questions, please wait a few minutes."
- In the browser: the Ask button is disabled while waiting; one question at a time.
- Gemini quota errors (HTTP 429 / RESOURCE_EXHAUSTED) → `{ fallback: true, reason: "quota" }`. Do not
  retry in a loop.
- Timeout: 20 s → `{ fallback: true, reason: "unavailable" }`.

## Privacy notice (first use)

Before the first question, show once (remember the choice in localStorage):
> **Before you ask:** your questions are sent to Google's Gemini AI (free tier). Google may use them
> to improve its products. **Don't type personal information** (names, phone numbers, passwords).
> Answers are written by an AI and can be wrong: the mentor's notes are the real source.
> [I understand]

## The Ask panel (UI)

- A floating button on lesson pages, bottom-right: "Ask {NAME}" with a small spark icon. On phones
  it sits above the step navigation, never covering the Next button. Keyboard: `/` opens it.
- The panel slides in from the right (full screen on phones), in the guide style, and shows:
  - header: name + "AI helper · not your mentor · can make mistakes", close button
  - a context chip: "About: Class 1 · step 20 · Code: countFactorsOpt" (updates when the step changes)
  - 4 starter chips when empty: "Explain this step simply", "Give me a small example",
    "Why does this work?", "Give me a hint for the practice"
  - the conversation: student bubbles right, assistant left; assistant text rendered as safe
    Markdown (bold, lists, inline code, code blocks with the app's C++ colouring; **no raw HTML**);
    "(Class X · step Y)" turned into links that navigate the app
  - a typing indicator while waiting; errors shown inline with a "Try again" button
  - an input box (max 500 characters, counter), Enter to send, Shift+Enter for a new line
- The conversation is kept per lesson in memory (cleared on reload), and only the last 6 turns are
  sent.
- Review mode: under each answer, show "Context: Class X · step Y" so the mentor can check what the
  assistant was given.

## Fallback: "Search the notes" (no AI)

When the answer is `fallback` (or the device is offline), the panel says:
- quota: "{NAME} has used up today's free questions. Here are the most related parts of the notes:"
- unavailable: "{NAME} can't answer right now. Here are the most related parts of the notes:"

…followed by the top 5 matching steps from a client-side search over all lessons (titles, intros,
notes, extras, `say` narration, code), each with a one-line snippet and a link. The same search is
available any time as a "Search the notes" tab in the panel.

Search: lower-case, split into words, drop common English words, score = matches in title × 3 +
intro × 2 + notes × 2 + other × 1, ties broken by lesson order. Pure function in
`src/lib/search.ts`, unit-tested.

## Bring your own key (BYOK)

Any student can use **their own free Gemini API key** instead of the shared one, so their questions
use their own free quota and never the shared quota.

- In the Ask panel: "Use my own free Gemini key" opens a short guide (aistudio.google.com →
  Get API key → copy), a password-type key field, a model id field (default = the app's
  `DEFAULT_GEMINI_MODEL` constant, editable because model names change), "Remember on this device"
  (default **off**), "Test key" and "Remove my key".
- Storage: remember off → `sessionStorage` (gone when the tab closes); remember on → `localStorage`,
  with the warning "Only on your own device. Anyone using this browser can use your key." Always
  wrapped in try/catch.
- With a key set, the browser calls Gemini **directly** with `@google/genai`, using the same context
  builder, system prompt, settings and link parser as `api/ask.ts` (shared code in `src/lib`, no
  copies). The key is **never** sent to `/api/ask` or anywhere except Google.
- The panel header shows "Using your own key"; the privacy notice still applies.
- Errors: invalid key → "That key didn't work. Check it in AI Studio."; quota → "Your own free
  quota is used up for today." + notes search.
- When the shared key returns `fallback: quota`, the panel offers "Use your own free key" next to the
  notes search.
- Tests: no request to `/api/ask` ever contains the key; with remember off nothing is written to
  `localStorage`; "Remove my key" clears both storages.

## Ask about a selection, my code, or an error

**Select → ask.** In any code panel (the notes' code) and in the playground editor, selecting some
text shows a small floating chip next to it: **"Ask {NAME} about this"** (also on long-press on
phones). Tapping it opens the Ask panel with the selection shown as a quoted code block, and the
input pre-filled with "Explain this part:" (editable).

**Playground buttons.** "Ask {NAME} about my code" sends the student's playground code;
"Ask {NAME} about this error" sends the code and the error message.

Request additions (all optional):
```
"selection": { "text": string (≤ 600 chars), "source": "notes-code" | "playground" },
"code":      string (≤ 4,000 chars, only when source = "playground" or for the playground buttons),
"error":     string (≤ 500 chars)
```
Server rules:
- `source: "notes-code"`: the selection must appear in the current step's `code.content` (compare
  with whitespace collapsed); otherwise 400. Context gets a section `SELECTED PART OF THE NOTES' CODE`.
- `source: "playground"` / `code`: context gets `STUDENT'S CODE (written or edited by the student,
  NOT from the notes)`, plus the selection and error if given. Never present it as the mentor's code.
- The context limit stays ~6,000 characters: trim the student's code around the selection first.

System prompt addition (append to the system prompt):
```
If the student selected part of the code, focus your answer on that part: explain what it does line
by line, why it is written that way, and how it connects to the rest of the code and to the notes.
If the student shares their own code or an error, explain the problem in simple words, point to the
line, and suggest the smallest fix. Don't rewrite their whole program unless they ask. Their code is
not the mentor's code; never say the notes contain it.
```

The same additions work with "Bring your own key".
