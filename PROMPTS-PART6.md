# Build plan, part 6: the AI assistant (Gemini free tier)

Same routine: one prompt → wait → "Check yourself" → commit. The full spec is in
`docs/AI_ASSISTANT.md`.

## Before you start (you do these yourself, no prompt)

**1. Unzip** this kit into `dsa-notebook`: it adds `docs/AI_ASSISTANT.md`, replaces `CLAUDE.md`
(new "AI assistant" section) and adds this file.

**2. Get a free Gemini API key**
1. Go to Google AI Studio (aistudio.google.com) and sign in with a Google account.
2. Click **Get API key → Create API key**. Copy it. Treat it like a password: never paste it into
   chat, code files or GitHub.
3. In AI Studio, open the model list and copy the exact id of a current **Flash-Lite** model (or
   Flash). Also look at the **rate limits** page to see your free daily quota.
   Do **not** add a billing account, so it stays on the free tier.

**3. Put the key where only the server can see it**
- In your project folder, create a file named `.env.local` with two lines:
  ```
  GEMINI_API_KEY=paste-your-key-here
  GEMINI_MODEL=paste-the-model-id-here
  ```
  Then check that `.gitignore` contains `.env.local` (Phase 21 also makes sure). Never commit it.
- On vercel.com → your project → **Settings → Environment Variables**: add `GEMINI_API_KEY` and
  `GEMINI_MODEL` with the same values, for Production and Preview.

**4. Install the Vercel CLI** (to run the backend function on your computer):
```
npm i -g vercel
vercel login
vercel link
```

Commit (without the key): `git add -A && git commit -m "Spec for AI assistant"`

---

## Phase 21: the backend function

```
Read CLAUDE.md and docs/AI_ASSISTANT.md (the whole file).
1. Make sure .env.local and .env*.local are in .gitignore. Never print or log the API key.
2. Install @google/genai. Create api/ask.ts as a Vercel serverless function (Node runtime) exactly as
   specified: POST only, input validation, the per-IP rate limit, context built on the server from
   src/lessons/*.json (put the builder in src/lib/assistantContext.ts so it can be unit-tested),
   the system prompt word for word with {NAME} from src/config.ts (add ASSISTANT_NAME = "Satya AI"),
   temperature 0.3, max 700 output tokens, a 20 s timeout, quota errors → { fallback: true,
   reason: "quota" }, other failures → { fallback: true, reason: "unavailable" }, and link parsing
   that keeps only "(Class X · step Y)" references that really exist.
3. Unit tests (no real API calls: mock the Gemini client): context for class-01 step 20 contains the
   notes, the code and "factor-scan, N = 36"; context stays under 6,000 characters and never drops
   notes; a 501-character question → 400; unknown lesson → 400; a mocked 429 from Gemini →
   fallback quota; links: "(Class 1 · step 20)" kept, "(Class 9 · step 99)" dropped.
4. Tell me exactly how to run it locally with "vercel dev" and test it with one curl command.
Run build, lint, test. Explain why the API key must stay on the server.
```

**Check yourself**
- `vercel dev`, then the curl command from Claude Code → you get an answer that mentions the notes.
- `git status` does not show `.env.local`.
- `npm test` passes.

---

## Phase 22: the Ask panel

```
Build the Ask panel exactly as in docs/AI_ASSISTANT.md ("The Ask panel", "Privacy notice"): the
floating "Ask Satya AI" button (name from config, with "AI helper · not your mentor · can make
mistakes"), the slide-in panel (full screen on phones), the context chip that follows the current
step, the 4 starter chips, safe Markdown rendering (no raw HTML) with the app's C++ code colouring,
"(Class X · step Y)" links that navigate inside the app, the typing indicator, inline errors with
Try again, the 500-character input with counter, the first-use privacy notice, the "/" shortcut,
and the Review mode "Context:" line under answers. Keep the last 6 turns per lesson in memory.
Make sure the button never covers the Next button on phones.
Run build, lint, test. Explain how the panel knows which step it is about.
```

**Check yourself** (run with `vercel dev`)
- Class 1, step 20 → "Explain this step simply" → the answer talks about i*i <= N and N = 36.
- Ask "who are you?" → it says it is an AI helper, not the mentor.
- Ask something unrelated (e.g. a cricket score) → it politely says it only helps with this course.
- Links like "(Class 1 · step 17)" open that step.

---

## Phase 23: fallback search and limits

```
Build "Search the notes" exactly as in docs/AI_ASSISTANT.md ("Fallback"): src/lib/search.ts (pure,
unit-tested: searching "i*i <= N" puts Class 1 step 17 in the top 3; "log" finds Class 3 log steps;
"dijkstra" finds Class 2 step 8), the "Search the notes" tab in the panel, and the automatic
fallback when /api/ask returns fallback (quota / unavailable) or the device is offline, with the
exact messages from the spec. Show our own rate limit (429 slow-down) as "Too many questions,
please wait a few minutes." Run build, lint, test.
```

**Check yourself**
- Temporarily set `GEMINI_API_KEY` to a wrong value in `.env.local`, restart `vercel dev`, ask
  something → the "can't answer right now" message + 5 related steps appear. Put the right key back.
- Ask 9 questions within 10 minutes → the 9th says "Too many questions…".

---

## Phase 24: deploy and test

Commit and push. Wait for Vercel **Ready**. Then on the live site:
- Ask 2-3 real doubts from Classes 1-3 and read the answers critically: do they match the notes?
- Open it on your phone: panel full screen, button not covering Next.

Send me the link: I'll test the assistant with tricky questions (wrong-answer traps, off-topic,
"just give me the solution") and check the answers against the notes.
