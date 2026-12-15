// App-wide constants. The app name lives only here, so renaming the app is a one-line change.
export const APP_NAME = 'DSA Notebook';

/** One-line description of the app shown on the home page (UI text, not lesson content). */
export const APP_TAGLINE =
  'Data Structures & Algorithms, step by step, exactly as taught in class.';

/**
 * Who the notes are by (the home page footer, docs/HOME_V2_2.md section 7). Change it here only.
 */
export const MENTOR_NAME = 'N. Satya Sai Siva Rama Krishna';

/**
 * The home page's journey (docs/HOME_V2_2.md section 5): which item of the Class 0 course roadmap
 * (the first module, numbered from 1) each class teaches. Classes 0–2 are "Intro", 3–6.5 are "TC",
 * 8 (Loops) is "Problem Solving" (as in design/home-v2-2.dc.html). Add a line here when a new class is
 * added: a class without a line is on no station, so the home page never shows it.
 */
export const CLASS_MODULE: Record<string, number> = {
  'class-00': 1,
  'class-01': 1,
  'class-02': 1,
  'class-03': 2,
  'class-03-5': 2,
  'class-04': 2,
  'class-05': 2,
  'class-06': 2,
  'class-06-5': 2,
  'class-08': 3,
};

/** Footer line shown on every page. */
export const FOOTER_TEXT = `Content from the class notes of our mentor, ${MENTOR_NAME}. Explanations are woven in for beginners.`;

/**
 * The AI assistant's name (docs/AI_ASSISTANT.md). It matches the mentor's name: confirm with the
 * mentor that they are happy with it. Change it here only.
 */
export const ASSISTANT_NAME = 'Satya Sir';

/** Shown after the assistant's name everywhere it appears: it is an AI, not the mentor. */
export const ASSISTANT_TAGLINE = 'AI helper · not your mentor · can make mistakes';

/**
 * "Bring your own key": the model a student's own Gemini key uses unless they change it (model
 * names change; the field in the panel is editable). The app's own key uses GEMINI_MODEL instead.
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

/** Limits shared by the Ask panel and the server (docs/AI_ASSISTANT.md, "Limits"). */
export const ASK_LIMITS = {
  questionChars: 500,
  historyTurns: 6,
  historyTurnChars: 1500,
  /** "Ask about a selection, my code, or an error" */
  selectionChars: 600,
  codeChars: 4000,
  errorChars: 500,
} as const;

/** localStorage keys. */
export const STORAGE_KEYS = {
  /** + lesson id, e.g. "dsa-notebook:polls:class-00" → { "primes-2": "Infinite" } */
  pollsPrefix: 'dsa-notebook:polls:',
  /** + lesson id, e.g. "dsa-notebook:progress:class-00" → { seen: [step ids], completed } */
  progressPrefix: 'dsa-notebook:progress:',
  /** Practice progress (docs/PRACTICE.md): statuses, attempts, hints, drafts, reviews, streak. */
  practice: 'dsa-notebook:practice:v1',
  /** AI hints asked today, per question ({ day, counts }). */
  practiceAiHints: 'dsa-notebook:practice-ai-hints',
  /** The language picked for the playground, Explain my code and Practice ({ version, lang }). */
  lang: 'dsa-notebook:lang:v1',
  /** "Explain my code" history: the last 10 explained programs ({ version, items }). */
  explainHistory: 'dsa-notebook:explain:v1',
  /** "1" once the reader has accepted the AI assistant's privacy notice. */
  assistantPrivacy: 'dsa-notebook:assistant-privacy',
  /** A student's own Gemini key + model ({ key, model }): sessionStorage, or localStorage if "Remember". */
  ownGeminiKey: 'dsa-notebook:own-gemini-key',
} as const;
