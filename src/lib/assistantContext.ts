// The AI assistant's server-side helpers (docs/AI_ASSISTANT.md). Used by api/ask.ts, kept here as
// pure functions so they can be unit-tested without calling Gemini.
//
//   validateAskInput  checks the request body (question, lesson, step, history, and the optional
//                     selection / student code / error: "Ask about a selection, my code, or an error")
//   buildContext      the lesson context sent to the model, built from the lesson files ONLY
//                     (the browser sends ids, never lesson text)
//   systemPrompt      the system prompt, word for word from the spec, with the assistant's name
//   parseLinks        the "(Class X · step Y)" references in an answer that really exist
//   RateLimiter       our own per-IP limit (8 per 10 minutes, 40 per day), in memory
//
// Only type imports from the app: this file runs on the server too.

import { ASK_LIMITS } from '../config.js';
import type { Diagram, Lesson } from '../types/lesson.js';
import { flattenSteps } from './steps.js';

// ---------- System prompt (docs/AI_ASSISTANT.md, "System prompt": use exactly) ----------

const SYSTEM_PROMPT = `You are {NAME}, an AI study helper inside "DSA Notebook", a website that teaches Data Structures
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
- Write code in C++ inside \`\`\` blocks. Keep it close to the notes' code.
- If you are not sure, say so. Never invent what the notes say.
- Only help with DSA, programming and this course. For anything else, say politely that you can only
  help with this course.
- Never ask for or repeat personal information.
- Reply in the language the student writes in (English, Hindi or Hinglish), keeping technical terms
  in English.`;

// "Ask about a selection, my code, or an error" (docs/AI_ASSISTANT.md): appended to the prompt.
const SYSTEM_PROMPT_ADDITION = `If the student selected part of the code, focus your answer on that part: explain what it does line
by line, why it is written that way, and how it connects to the rest of the code and to the notes.
If the student shares their own code or an error, explain the problem in simple words, point to the
line, and suggest the smallest fix. Don't rewrite their whole program unless they ask. Their code is
not the mentor's code; never say the notes contain it.`;

// "Ask Satya Sir for a hint" on a practice question (docs/PRACTICE.md "Satya Sir hints").
const HINT_RULES = `The student is working on a practice question (written for this app, not from the notes) and asks
for a hint. Give one hint that moves the student one step forward. Never give the full solution or
full code. Point to the lesson step that helps (by its title). Keep it under 80 words.`;

// "Explain my code" (docs/EXPLAIN_MY_CODE.md "In plain words"): the app already worked out every
// number by running the code; the AI only puts the given facts into plain words.
const EXPLAIN_RULES = `Explain this student's code in 3-6 short sentences for a beginner, in the order the code runs.
Use only the facts given (complexity, counts, warnings); do not state any other numbers. If the code
has a bug listed in warnings, explain it kindly.`;

// The helper's chat modes (docs/PAGES_V2_5.md section 5). Hint only never gives the full solution
// (and the reply is checked: enforceHint); Quiz me asks one question at a time in a fixed format.
const HINT_CHAT_RULES = `HINT ONLY MODE: the student asked for hints, not answers. Give ONE short hint (under 60 words)
that moves them one step forward: a question to think about, a value to try, or the line to look at.
Never write the full solution or the final answer, and never write more than 2 lines of code. If the
student asks for the answer, say you can only give hints in this mode and that the solution stays
behind "Show the solution" on the question.`;

const QUIZ_RULES = `QUIZ ME MODE: quiz the student about this step with ONE multiple-choice question per reply (3 in all
over the conversation), based on the notes. Reply in exactly this format and nothing else:
Q: <the question>
A) <option>
B) <option>
C) <option>
ANSWER: <A, B or C>
WHY: <one short sentence, from the notes>`;

/** What a Hint only reply that breaks the rule is replaced with. */
export const HINT_REFUSAL = 'I can only give hints in this mode. Try the next hint, or open "Show the solution" on the question.';

/** Hint only: a reply with a code block longer than 2 lines is replaced by HINT_REFUSAL. */
export function enforceHint(answer: string): string {
  for (const m of answer.matchAll(/```[^\n]*\n([\s\S]*?)```/g)) {
    const lines = (m[1] ?? '').split('\n').filter((l) => l.trim() !== '');
    if (lines.length > 2) return HINT_REFUSAL;
  }
  return answer;
}

/** Facts for "Explain my code" are at most this long (built by the app, not typed by the student). */
export const EXPLAIN_FACTS_LIMIT = 2000;

export function systemPrompt(name: string, mode?: 'hint' | 'explain', style?: ChatStyle): string {
  const rules =
    (mode === 'hint' ? `\n\n${HINT_RULES}` : mode === 'explain' ? `\n\n${EXPLAIN_RULES}` : '') +
    (style === 'hint' ? `\n\n${HINT_CHAT_RULES}` : style === 'quiz' ? `\n\n${QUIZ_RULES}` : '');
  return `${SYSTEM_PROMPT.replaceAll('{NAME}', name)}\n\n${SYSTEM_PROMPT_ADDITION}${rules}`;
}

/** A practice question as the hint context needs it (never its solution or reference code). */
export interface PracticeHintSource {
  title: string;
  prompt: string;
  /** "Class 1 · step 12 · Count Factors Optimization" */
  topics: string[];
}

export type FindPractice = (id: string) => PracticeHintSource | null;

/** Looks practice questions up in the question bank files (server: from disk; browser: bundled). */
export function practiceFinder(files: readonly { lesson: string; questions: readonly { id: string; title: string; prompt: string; topics: readonly { lesson: string; step: string }[] }[] }[], lessons: readonly Lesson[]): FindPractice {
  return (id) => {
    for (const f of files) {
      const q = f.questions.find((x) => x.id === id);
      if (!q) continue;
      const topics = q.topics.flatMap((t) => {
        const lesson = lessons.find((l) => l.id === t.lesson);
        const flat = lesson ? flattenSteps(lesson).find((s) => s.step.id === t.step) : undefined;
        return lesson && flat ? [`${stepRef(lesson.classNumber, flat.number)} · ${flat.step.title}`] : [];
      });
      return { title: q.title, prompt: q.prompt, topics };
    }
    return null;
  };
}

// ---------- Request validation ----------

export interface HistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AskSelection {
  text: string;
  /** "notes-code": selected in a lesson's code panel; "playground": in the student's editor. */
  source: 'notes-code' | 'playground';
}

/** The extra things a question can be about (all optional). */
export interface AskExtras {
  /** "Ask Satya Sir for a hint" on a practice question: resolved by the server from its id. */
  practice?: PracticeHintSource & { id: string; verdict?: string };
  selection?: AskSelection;
  /** The student's playground code (written or edited by them: NOT from the notes). */
  code?: string;
  /** A playground error message. */
  error?: string;
  /** "Explain my code": the facts the app computed (code map, patterns, complexity, warnings). */
  explain?: string;
}

/** The chat mode a question is asked in (Explain is the default, no style). */
export type ChatStyle = 'hint' | 'quiz';

export interface AskInput extends AskExtras {
  /** Hint only / Quiz me (docs/PAGES_V2_5.md section 5). */
  style?: ChatStyle;
  question: string;
  lessonId: string;
  stepNumber: number;
  history: HistoryTurn[];
}

/** lessonId for questions from the standalone playground (no lesson step): stepNumber 0, code required. */
export const PLAYGROUND_LESSON = 'playground';

/** lessonId for a question from a page without a step (Practice, Theory, My Notes, home): stepNumber
 * 0, the general course context (docs/PAGES_V2_5.md section 0: the helper is on every page). */
export const APP_LESSON = 'app';

/** Whitespace-insensitive text, to compare a selection with the code it came from. */
export const collapseSpace = (s: string) => s.replace(/\s+/g, ' ').trim();

export type ValidationResult = { ok: true; value: AskInput } | { ok: false; error: string };

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Checks a request body. Unknown lesson or step, a too long question or history → an error. */
export function validateAskInput(body: unknown, lessons: readonly Lesson[], findPractice?: FindPractice): ValidationResult {
  if (!isRecord(body)) return { ok: false, error: 'The body must be a JSON object.' };
  // a hint on a practice question: { mode: "hint", practiceId, verdict? } (the question text comes from our files)
  let practice: AskExtras['practice'];
  let explain: string | undefined;
  if (body.mode === 'explain') {
    // "Explain my code": { mode: "explain", facts, code } from the playground (lessonId "playground")
    if (typeof body.facts !== 'string' || body.facts.trim() === '' || body.facts.length > EXPLAIN_FACTS_LIMIT) return { ok: false, error: `facts must be a non-empty string of at most ${EXPLAIN_FACTS_LIMIT} characters.` };
    if (body.lessonId !== PLAYGROUND_LESSON) return { ok: false, error: 'Explanations come from the playground (lessonId "playground").' };
    explain = body.facts;
  } else if (body.mode !== undefined) {
    if (body.mode !== 'hint') return { ok: false, error: 'mode must be "hint" or "explain".' };
    if (typeof body.practiceId !== 'string' || body.practiceId.length > 40) return { ok: false, error: 'practiceId must be a short string.' };
    const found = findPractice?.(body.practiceId) ?? null;
    if (!found) return { ok: false, error: `Unknown practice question "${body.practiceId.slice(0, 40)}".` };
    if (body.verdict !== undefined && (typeof body.verdict !== 'string' || body.verdict.length > ASK_LIMITS.errorChars)) return { ok: false, error: `verdict must be at most ${ASK_LIMITS.errorChars} characters.` };
    practice = { id: body.practiceId, ...found, ...(typeof body.verdict === 'string' && body.verdict.trim() ? { verdict: body.verdict } : {}) };
  }
  const { question, lessonId, stepNumber, history = [] } = body;

  if (typeof question !== 'string' || question.trim().length === 0) {
    return { ok: false, error: 'question must be a non-empty string.' };
  }
  if (question.length > ASK_LIMITS.questionChars) {
    return { ok: false, error: `question must be at most ${ASK_LIMITS.questionChars} characters.` };
  }
  if (typeof lessonId !== 'string') return { ok: false, error: 'lessonId must be a string.' };
  const fromPlayground = lessonId === PLAYGROUND_LESSON;
  const fromApp = lessonId === APP_LESSON;
  const lesson = lessons.find((l) => l.id === lessonId);
  if (!lesson && !fromPlayground && !fromApp) return { ok: false, error: `Unknown lesson "${lessonId.slice(0, 40)}".` };
  if (lesson) {
    const total = flattenSteps(lesson).length;
    if (typeof stepNumber !== 'number' || !Number.isInteger(stepNumber) || stepNumber < 1 || stepNumber > total) {
      return { ok: false, error: `stepNumber must be a whole number from 1 to ${total}.` };
    }
  } else if (stepNumber !== 0) {
    return { ok: false, error: 'Questions from the playground or a page without a step use stepNumber 0.' };
  }

  // ----- optional: a selection, the student's code, an error -----
  const extras: AskExtras = {};
  const { selection, code, error } = body;
  if (code !== undefined) {
    if (typeof code !== 'string' || code.trim() === '') return { ok: false, error: 'code must be a non-empty string.' };
    if (code.length > ASK_LIMITS.codeChars) return { ok: false, error: `code must be at most ${ASK_LIMITS.codeChars} characters.` };
    extras.code = code;
  }
  if (error !== undefined) {
    if (typeof error !== 'string' || error.trim() === '') return { ok: false, error: 'error must be a non-empty string.' };
    if (error.length > ASK_LIMITS.errorChars) return { ok: false, error: `error must be at most ${ASK_LIMITS.errorChars} characters.` };
    extras.error = error;
  }
  if (selection !== undefined) {
    if (!isRecord(selection) || typeof selection.text !== 'string' || selection.text.trim() === '') {
      return { ok: false, error: 'selection must be { text, source }.' };
    }
    if (selection.text.length > ASK_LIMITS.selectionChars) {
      return { ok: false, error: `The selection must be at most ${ASK_LIMITS.selectionChars} characters.` };
    }
    if (selection.source === 'notes-code') {
      // It must really be part of this step's code (so nobody can make the assistant "quote" fake notes).
      const stepCode = lesson ? flattenSteps(lesson)[(stepNumber as number) - 1]?.step.code?.content : undefined;
      if (!stepCode || !collapseSpace(stepCode).includes(collapseSpace(selection.text))) {
        return { ok: false, error: "The selected text is not part of this step's code." };
      }
      if (extras.code !== undefined) return { ok: false, error: 'code is only sent from the playground.' };
    } else if (selection.source === 'playground') {
      if (extras.code === undefined) return { ok: false, error: 'A playground selection needs the code it came from.' };
      if (!collapseSpace(extras.code).includes(collapseSpace(selection.text))) {
        return { ok: false, error: 'The selected text is not part of the code that was sent.' };
      }
    } else {
      return { ok: false, error: 'selection.source must be "notes-code" or "playground".' };
    }
    extras.selection = { text: selection.text, source: selection.source };
  }
  if (fromPlayground && extras.code === undefined) return { ok: false, error: 'Questions from the playground must include the code.' };

  if (!Array.isArray(history) || history.length > ASK_LIMITS.historyTurns) {
    return { ok: false, error: `history must be a list of at most ${ASK_LIMITS.historyTurns} turns.` };
  }
  const turns: HistoryTurn[] = [];
  for (const turn of history) {
    if (!isRecord(turn) || (turn.role !== 'user' && turn.role !== 'assistant') || typeof turn.text !== 'string') {
      return { ok: false, error: 'Each history turn must be { role: "user" | "assistant", text: string }.' };
    }
    if (turn.text.length > ASK_LIMITS.historyTurnChars) {
      return { ok: false, error: `Each history turn must be at most ${ASK_LIMITS.historyTurnChars} characters.` };
    }
    turns.push({ role: turn.role, text: turn.text });
  }

  let style: ChatStyle | undefined;
  if (body.style !== undefined) {
    if (body.style !== 'hint' && body.style !== 'quiz') return { ok: false, error: 'style must be "hint" or "quiz".' };
    style = body.style;
  }

  return { ok: true, value: { ...(style ? { style } : {}), question: question.trim(), lessonId, stepNumber: stepNumber as number, history: turns, ...extras, ...(practice ? { practice } : {}), ...(explain ? { explain } : {}) } };
}

// ---------- Context ----------

export const CONTEXT_LIMIT = 6000;

/** "(Class 1 · step 20)": the reference format the model is asked to use. */
export const stepRef = (classNumber: number, stepNumber: number): string => `(Class ${classNumber} · step ${stepNumber})`;

const SKIP_DIAGRAM_KEYS = new Set(['type', 'animation', 'filledByExtra', 'codeSync', 'say', 'intro']);

const shortValue = (v: unknown): string | null => {
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (typeof v === 'string') return v.length > 40 ? `${v.slice(0, 39)}…` : v;
  return null;
};

/**
 * One line about the diagram: its type and its main values, e.g. "factor-scan, N = 36,
 * mode = pairs". Sample sizes `n` / `m` come first and are written N / M, as in the notes.
 */
export function describeDiagram(diagram: Diagram): string {
  const record = diagram as unknown as Record<string, unknown>;
  const keys = Object.keys(record).filter((k) => !SKIP_DIAGRAM_KEYS.has(k));
  keys.sort((a, b) => Number(b === 'n' || b === 'm') - Number(a === 'n' || a === 'm'));
  const parts = [String(record.type)];
  for (const key of keys) {
    const value = record[key];
    const name = key === 'n' ? 'N' : key === 'm' ? 'M' : key;
    const single = shortValue(value);
    if (single !== null) {
      parts.push(`${name} = ${single}`);
    } else if (Array.isArray(value) && value.length > 0) {
      // A list: its plain values, or the text / label of each item.
      const items = value
        .map((item) => shortValue(item) ?? (isRecord(item) ? shortValue(item.text ?? item.label ?? item.name ?? item.id ?? item.number) : null))
        .filter((x): x is string => x !== null);
      if (items.length > 0) {
        const shown = items.slice(0, 10).join(' | ');
        parts.push(`${name}: ${shown}${items.length > 10 ? ` | … (${items.length} in all)` : ''}`);
      } else {
        parts.push(`${name}: ${value.length} items`);
      }
    }
  }
  const line = parts.join(', ');
  return line.length > 500 ? `${line.slice(0, 499)}…` : line;
}

const bullet = (lines: readonly string[]) => lines.map((l) => `- ${l}`).join('\n');

/**
 * The student's code cut down to about `maxChars`, keeping the lines around `focusLine` (the
 * selection or the error), with a note where lines were left out.
 */
export function trimAround(code: string, focusLine: number, maxChars: number): string {
  if (code.length <= maxChars) return code;
  const lines = code.split('\n');
  const focus = Math.min(Math.max(focusLine, 1), lines.length) - 1;
  let from = focus;
  let to = focus;
  let size = (lines[focus] ?? '').length;
  for (let grew = true; grew; ) {
    grew = false;
    const below = lines[to + 1];
    if (below !== undefined && size + below.length + 1 <= maxChars) {
      to++;
      size += below.length + 1;
      grew = true;
    }
    const above = lines[from - 1];
    if (above !== undefined && size + above.length + 1 <= maxChars) {
      from--;
      size += above.length + 1;
      grew = true;
    }
  }
  return [
    ...(from > 0 ? [`// … ${from} line${from === 1 ? '' : 's'} left out …`] : []),
    ...lines.slice(from, to + 1),
    ...(to < lines.length - 1 ? [`// … ${lines.length - 1 - to} more line${lines.length - 2 - to === 0 ? '' : 's'} left out …`] : []),
  ].join('\n');
}

/** The line of the student's code the question is about: the selection's line, else the error's line. */
function focusLineOf(extras: AskExtras): number {
  const code = extras.code ?? '';
  if (extras.selection?.source === 'playground') {
    const first = extras.selection.text.trim().split('\n')[0]?.trim() ?? '';
    const k = first ? code.split('\n').findIndex((l) => l.includes(first)) : -1;
    if (k >= 0) return k + 1;
  }
  const m = /Line (\d+)/.exec(extras.error ?? '');
  return m ? Number(m[1]) : 1;
}

const fence = (code: string) => `\`\`\`cpp\n${code}\n\`\`\``;

/**
 * The context for one step, under CONTEXT_LIMIT characters. With a selection, the student's code or
 * an error, labelled sections are added (the student's code is NEVER put with the mentor's notes).
 * To stay under the limit: the student's code is trimmed around the selection first, then extra
 * lines are cut, then the nearby steps; the mentor's notes are never cut.
 * lessonId PLAYGROUND_LESSON: a question from the standalone playground (no step).
 * Returns null for an unknown lesson / step.
 */
export function buildContext(lessons: readonly Lesson[], lessonId: string, stepNumber: number, extras: AskExtras = {}): string | null {
  const allLessons = lessons.map((l) => `- Class ${l.classNumber} · ${l.title} (steps 1 to ${flattenSteps(l).length})`).join('\n');

  // Sections about the student's question (shared by lesson steps and the playground).
  const studentSections = (studentCode: string | null): (string | null)[] => [
    extras.selection?.source === 'notes-code'
      ? `SELECTED PART OF THE NOTES' CODE (the student selected this and asks about it):\n${fence(extras.selection.text)}`
      : null,
    studentCode !== null ? `STUDENT'S CODE (written or edited by the student, NOT from the notes):\n${fence(studentCode)}` : null,
    extras.selection?.source === 'playground'
      ? `SELECTED PART OF THE STUDENT'S CODE (the student selected this and asks about it):\n${fence(extras.selection.text)}`
      : null,
    extras.error !== undefined ? `ERROR MESSAGE (from the playground, for the student's code):\n${extras.error}` : null,
    extras.explain
      ? `FACTS COMPUTED BY THE APP by running the student's code (the ONLY numbers you may use):\n${extras.explain}`
      : null,
    extras.practice
      ? `PRACTICE QUESTION (written for this app, NOT from the notes; the student wants ONE hint, not the solution):\n${extras.practice.title}\n${extras.practice.prompt}\nBased on these lesson steps: ${extras.practice.topics.join('; ') || '(none)'}${extras.practice.verdict ? `\nLAST VERDICT on the student's code: ${extras.practice.verdict}` : ''}`
      : null,
  ];
  const join = (parts: (string | null)[]) => parts.filter((p): p is string => p !== null).join('\n\n');
  const code = extras.code ?? null;
  const focus = focusLineOf(extras);
  /** The student's code, trimmed if needed so that `assemble(code)` fits. */
  const fitCode = (assemble: (c: string | null) => string): string | null => {
    if (code === null || assemble(code).length <= CONTEXT_LIMIT) return code;
    const room = CONTEXT_LIMIT - assemble('').length - 120;
    return trimAround(code, focus, Math.max(400, room));
  };

  if (lessonId === APP_LESSON) {
    const head = 'PAGE: the student is on a page of the app without a lesson step (practice, theory, their notes or home). Answer about the course in general and point to the lessons that help.';
    const assemble = (c: string | null) => join([head, ...studentSections(c), `ALL LESSONS:\n${allLessons}`]);
    return assemble(fitCode(assemble));
  }

  if (lessonId === PLAYGROUND_LESSON) {
    const head = 'PLAYGROUND: the student is writing their own code in the playground (not a lesson step).';
    const assemble = (c: string | null) => join([head, ...studentSections(c), `ALL LESSONS:\n${allLessons}`]);
    return assemble(fitCode(assemble));
  }

  const lesson = lessons.find((l) => l.id === lessonId);
  if (!lesson) return null;
  const steps = flattenSteps(lesson);
  const flat = steps[stepNumber - 1];
  if (!flat) return null;
  const { step, section } = flat;

  const head = [
    `LESSON: Class ${lesson.classNumber} · ${lesson.title}`,
    `SECTION: ${section.title}`,
    `STEP: ${stepRef(lesson.classNumber, stepNumber)} of ${steps.length} steps · ${step.title}`,
    ...(step.intro ? [`STEP INTRO (app's guide text, not the notes): ${step.intro}`] : []),
  ].join('\n');

  const notes =
    step.notes.length > 0
      ? `MENTOR'S NOTES (Class ${lesson.classNumber}, page ${step.source.page}; the real source, quoted exactly):\n${bullet(step.notes)}`
      : `MENTOR'S NOTES: none. This whole step is added content, not from the notes.`;

  const stepCode = step.code
    ? `CODE (${step.code.language}${step.code.source ? `, from ${step.code.source}` : ''}):\n\`\`\`${step.code.language}\n${step.code.content}\n\`\`\``
    : null;

  const diagram = `DIAGRAM: ${describeDiagram(step.diagram)}`;

  const nearby = steps
    .filter((f) => f.number !== stepNumber && Math.abs(f.number - stepNumber) <= 2)
    .map((f) => `${stepRef(lesson.classNumber, f.number)} ${f.step.title}`);

  const assemble = (extraLines: readonly string[], withNearby: boolean, cut: boolean, studentCode: string | null): string =>
    join([
      head,
      notes,
      extraLines.length > 0
        ? `ADDED EXPLANATION (not from the notes):\n${bullet(extraLines)}`
        : (step.extra?.length ?? 0) > 0 && cut
          ? 'ADDED EXPLANATION: (left out to keep this short)'
          : null,
      stepCode,
      diagram,
      ...studentSections(studentCode),
      withNearby && nearby.length > 0 ? `NEARBY STEPS:\n${bullet(nearby)}` : null,
      `ALL LESSONS:\n${allLessons}`,
    ]);

  // 1. trim the student's code around the selection; 2. cut extra lines from the end, one at a time;
  // 3. leave out the nearby steps. Never the notes.
  const extra = (step.extra ?? []).map((x) => (typeof x === 'string' ? x : x.text));
  const trimmed = fitCode((c) => assemble(extra, true, false, c));
  for (let keep = extra.length; keep >= 0; keep--) {
    const text = assemble(extra.slice(0, keep), true, keep < extra.length, trimmed);
    if (text.length <= CONTEXT_LIMIT) return text;
  }
  return assemble([], false, extra.length > 0, trimmed);
}

// ---------- Links ----------

export interface AnswerLink {
  lessonId: string;
  stepNumber: number;
  label: string;
}

/** Matches "(Class 1 · step 20)", also with "-", "," or "|" instead of "·". */
export const STEP_REF_PATTERN = /\(\s*Class\s+(\d+)\s*[·•,|–-]\s*step\s+(\d+)\s*\)/gi;

/** Every "(Class X · step Y)" in the answer whose lesson and step exist (each once, in order). */
export function parseLinks(answer: string, lessons: readonly Lesson[]): AnswerLink[] {
  const links: AnswerLink[] = [];
  for (const match of answer.matchAll(STEP_REF_PATTERN)) {
    const classNumber = Number(match[1]);
    const stepNumber = Number(match[2]);
    const lesson = lessons.find((l) => l.classNumber === classNumber);
    if (!lesson || stepNumber < 1 || stepNumber > flattenSteps(lesson).length) continue;
    if (links.some((l) => l.lessonId === lesson.id && l.stepNumber === stepNumber)) continue;
    links.push({ lessonId: lesson.id, stepNumber, label: `Class ${classNumber} · step ${stepNumber}` });
  }
  return links;
}

// ---------- Rate limit ----------

export interface RateWindow {
  ms: number;
  max: number;
}

export const DEFAULT_WINDOWS: readonly RateWindow[] = [
  { ms: 10 * 60 * 1000, max: 8 },
  { ms: 24 * 60 * 60 * 1000, max: 40 },
];

/** Per-key (IP) limit over several time windows, in memory. */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly windows: readonly RateWindow[];
  private readonly longest: number;

  constructor(windows: readonly RateWindow[] = DEFAULT_WINDOWS) {
    this.windows = windows;
    this.longest = Math.max(...windows.map((w) => w.ms));
  }

  /** Records one question for `key` and returns false if it is over a limit (then it is not recorded). */
  allow(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.longest);
    const over = this.windows.some((w) => recent.filter((t) => now - t < w.ms).length >= w.max);
    if (!over) recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 5000) this.prune(now);
    return !over;
  }

  private prune(now: number): void {
    for (const [key, times] of this.hits) {
      if (times.every((t) => now - t >= this.longest)) this.hits.delete(key);
    }
  }
}
