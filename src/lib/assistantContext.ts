// The AI assistant's server-side helpers (docs/AI_ASSISTANT.md). Used by api/ask.ts, kept here as
// pure functions so they can be unit-tested without calling Gemini.
//
//   validateAskInput  checks the request body (question, lesson, step, history)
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

export function systemPrompt(name: string): string {
  return SYSTEM_PROMPT.replaceAll('{NAME}', name);
}

// ---------- Request validation ----------

export interface HistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AskInput {
  question: string;
  lessonId: string;
  stepNumber: number;
  history: HistoryTurn[];
}

export type ValidationResult = { ok: true; value: AskInput } | { ok: false; error: string };

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Checks a request body. Unknown lesson or step, a too long question or history → an error. */
export function validateAskInput(body: unknown, lessons: readonly Lesson[]): ValidationResult {
  if (!isRecord(body)) return { ok: false, error: 'The body must be a JSON object.' };
  const { question, lessonId, stepNumber, history = [] } = body;

  if (typeof question !== 'string' || question.trim().length === 0) {
    return { ok: false, error: 'question must be a non-empty string.' };
  }
  if (question.length > ASK_LIMITS.questionChars) {
    return { ok: false, error: `question must be at most ${ASK_LIMITS.questionChars} characters.` };
  }
  if (typeof lessonId !== 'string') return { ok: false, error: 'lessonId must be a string.' };
  const lesson = lessons.find((l) => l.id === lessonId);
  if (!lesson) return { ok: false, error: `Unknown lesson "${lessonId.slice(0, 40)}".` };
  const total = flattenSteps(lesson).length;
  if (typeof stepNumber !== 'number' || !Number.isInteger(stepNumber) || stepNumber < 1 || stepNumber > total) {
    return { ok: false, error: `stepNumber must be a whole number from 1 to ${total}.` };
  }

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

  return { ok: true, value: { question: question.trim(), lessonId, stepNumber, history: turns } };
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
 * The context for one step, under CONTEXT_LIMIT characters: extra lines are cut first, then the
 * nearby steps; the mentor's notes are never cut. Returns null for an unknown lesson / step.
 */
export function buildContext(lessons: readonly Lesson[], lessonId: string, stepNumber: number): string | null {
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

  const code = step.code
    ? `CODE (${step.code.language}${step.code.source ? `, from ${step.code.source}` : ''}):\n\`\`\`${step.code.language}\n${step.code.content}\n\`\`\``
    : null;

  const diagram = `DIAGRAM: ${describeDiagram(step.diagram)}`;

  const nearby = steps
    .filter((f) => f.number !== stepNumber && Math.abs(f.number - stepNumber) <= 2)
    .map((f) => `${stepRef(lesson.classNumber, f.number)} ${f.step.title}`);

  const allLessons = lessons.map((l) => `- Class ${l.classNumber} · ${l.title} (steps 1 to ${flattenSteps(l).length})`).join('\n');

  const assemble = (extraLines: readonly string[], withNearby: boolean, cut: boolean): string =>
    [
      head,
      notes,
      extraLines.length > 0
        ? `ADDED EXPLANATION (not from the notes):\n${bullet(extraLines)}`
        : (step.extra?.length ?? 0) > 0 && cut
          ? 'ADDED EXPLANATION: (left out to keep this short)'
          : null,
      code,
      diagram,
      withNearby && nearby.length > 0 ? `NEARBY STEPS:\n${bullet(nearby)}` : null,
      `ALL LESSONS:\n${allLessons}`,
    ]
      .filter((part): part is string => part !== null)
      .join('\n\n');

  // Cut extra lines from the end, one at a time; then the nearby steps. Never the notes.
  const extra = step.extra ?? [];
  for (let keep = extra.length; keep >= 0; keep--) {
    const text = assemble(extra.slice(0, keep), true, keep < extra.length);
    if (text.length <= CONTEXT_LIMIT) return text;
  }
  return assemble([], false, extra.length > 0);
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
