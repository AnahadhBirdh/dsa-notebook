# DSA Notebook

**Live site: [dsa-notebook-eight.vercel.app](https://dsa-notebook-eight.vercel.app)**

A free website that teaches Data Structures & Algorithms step by step, exactly as our mentor taught
it in class. Each class's handwritten notes become one interactive lesson: small steps, each with a
diagram that changes as you click **Next**.

It is built for beginners and works well on a phone.

## What's inside

- **Lessons**: 10 classes so far. Every step shows the mentor's notes word for word, with a source
  badge (for example "Class 0 · page 2") so it can be checked against the original notes.
- **Animated diagrams**: SVG diagrams that move the way the idea works. Computed diagrams use real
  code, not hard-coded values.
- **Guide layer**: plain-words explanations for beginners, always styled differently from the notes.
  The **Notes only** toggle hides them.
- **Practice**: questions with a code judge.
- **Playground**: write and run your own code in the browser, with our own interpreter in a Web
  Worker (no server, no `eval`), plus a time and space complexity analyzer.
- **My Notes**: your own notes and bookmarks, kept only in your browser.
- **Notebook AI**: an AI helper you can ask about any step. It is an AI, not the mentor, and it can
  make mistakes.

## Run it locally

You need Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

Then open the address Vite prints.

Lessons, diagrams, the playground and practice all work without any setup. Two optional features
need keys, which go in a `.env.local` file (never commit it):

| Variable | Used for |
|---|---|
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Notebook AI (read only by the server function `api/ask.ts`) |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Sign-in, profiles and the leaderboard |

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check and build |
| `npm run check:lessons` | Validate every lesson file against the schema |
| `npm run lint` | Lint, plus a check for raw colours |
| `npm test` | Unit tests and layout checks |
| `npm run test:e2e` | End-to-end tests (Playwright) |

## How it is built

Vite, React 18 and TypeScript (strict), React Router (`HashRouter`), plain CSS with a light and a
dark theme, SVG diagrams animated with `motion`, and `zod` to validate lesson files. It is hosted on
Vercel, with one serverless function for the AI helper.

Lesson content lives only in `src/lessons/*.json`; the format is described in
[docs/LESSON_FORMAT.md](docs/LESSON_FORMAT.md).

## Privacy

See the [privacy page](https://dsa-notebook-eight.vercel.app/privacy.html) and the
[terms](https://dsa-notebook-eight.vercel.app/terms.html).
