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

/** Footer line shown on every page. */
export const FOOTER_TEXT = `Content from class notes by ${MENTOR_NAME}. Extras are marked.`;

/** localStorage keys. The theme key is also used by the inline script in index.html. */
export const STORAGE_KEYS = {
  theme: 'dsa-notebook:theme',
  notesOnly: 'dsa-notebook:notes-only',
  /** + lesson id, e.g. "dsa-notebook:polls:class-00" → { "primes-2": "Infinite" } */
  pollsPrefix: 'dsa-notebook:polls:',
  /** + lesson id, e.g. "dsa-notebook:progress:class-00" → { seen: [step ids], completed } */
  progressPrefix: 'dsa-notebook:progress:',
} as const;
