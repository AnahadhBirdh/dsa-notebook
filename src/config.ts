// App-wide constants. The app name lives only here, so renaming the app is a one-line change.
export const APP_NAME = 'DSA Notebook';

/** One-line description of the app shown on the home page (UI text, not lesson content). */
export const APP_TAGLINE =
  'Data Structures & Algorithms, step by step, exactly as taught in class.';

/**
 * Who the notes are by. Placeholder until the mentor confirms how they want to be named
 * (see the review flag on Class 0, "About the mentor"). Change it here only.
 */
export const MENTOR_NAME = 'our mentor';

/**
 * Course sidebar (docs/UI_V2.md section 2): how many items of the roadmap's first module the
 * classes so far teach (DSA 1: 1. Intro, 2. TC). "Coming next" lists the roadmap items after them.
 * Update it here when a class starts the next roadmap item.
 */
export const ROADMAP_ITEMS_TAUGHT = 2;

/** Footer line shown on every page. */
export const FOOTER_TEXT = `Content from class notes by ${MENTOR_NAME}. Extras are marked.`;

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
