// The home showcase (docs/HOME_V2_3.md): five scenes from src/home/showcase.json. The Notes view
// takes the mentor's real lines from each scene's lesson step (picked by index, never retyped);
// fallbackNotes are used only when that step is missing, and then they are labelled Extra. The
// Code view uses the step's own code where the file says so (stepCode); otherwise the scene's
// example code, which is Extra.
import { z } from 'zod';
import raw from '../home/showcase.json';
import { runScene } from '../scenes/engine';
import type { Scene, SceneState } from '../scenes/types';
import type { Lesson } from '../types/lesson';
import { loadLessons } from './loadLessons';
import { flattenSteps, stepPath } from './steps';

const beatSchema = z.object({
  do: z.string(),
  at: z.string().optional(),
  args: z.record(z.string(), z.unknown()).optional(),
  say: z.string(),
  line: z.number().int().positive().optional(),
});

const sceneSchema = z.object({
  id: z.string(),
  tab: z.string(),
  classLabel: z.string(),
  kind: z.string(),
  beats: z.number().int().positive(),
  args: z.record(z.string(), z.unknown()).optional(),
  lesson: z.string(),
  step: z.string().nullable(),
  stepHint: z.string().optional(),
  notesStep: z.string().optional(),
  notesLines: z.array(z.number().int().nonnegative()).max(4).optional(),
  title: z.string(),
  code: z.array(z.string()).optional(),
  stepCode: z.boolean().optional(),
  codeRange: z.tuple([z.number().int(), z.number().int()]).optional(),
  fallbackNotes: z.array(z.string()),
  plain: z.array(z.string()).length(3),
  scene: z.object({ kind: z.string(), params: z.record(z.string(), z.unknown()), beats: z.array(beatSchema) }).optional(),
});
const fileSchema = z.object({ schemaVersion: z.literal(1), beatMs: z.number().positive(), scenes: z.array(sceneSchema).length(5) });

export type ShowcaseEntry = z.infer<typeof sceneSchema>;

export interface ShowcaseScene {
  id: string;
  tab: string;
  classLabel: string;
  kind: string;
  beats: number;
  args: Record<string, unknown>;
  title: string;
  /** The lesson step "Open lesson →" goes to. */
  href: string;
  lessonId: string;
  notes: { label: string; lines: string[]; extra: boolean };
  code: { lines: string[]; extra: boolean };
  plain: string[];
  /** Scenes 2–5: the Learn mode scene and its run (one state, sentence and code line per beat). */
  scene: { def: Scene; states: SceneState[]; says: string[]; lines: (number | null)[] } | null;
}

function run(def: Scene) {
  const r = runScene(def);
  return { def, states: r.states, says: r.says, lines: def.beats.map((b) => (b.line ? b.line - 1 : null)) };
}

export const SHOWCASE_FILE = fileSchema.parse(raw);
export const BEAT_MS = SHOWCASE_FILE.beatMs;

const classNumber = (l: Lesson) => String(l.classNumber);

/** Resolves every scene against the lessons (pure: the lessons are passed in, so tests can use them). */
export function resolveShowcase(lessons: Lesson[], file = SHOWCASE_FILE): ShowcaseScene[] {
  return file.scenes.map((s) => {
    const lesson = lessons.find((l) => l.id === s.lesson);
    const flat = lesson ? flattenSteps(lesson) : [];
    const linkStep = flat.find((f) => f.step.id === s.step);
    const notesStep = flat.find((f) => f.step.id === (s.notesStep ?? s.step));
    const picked = notesStep ? (s.notesLines ?? [0, 1, 2, 3]).map((k) => notesStep.step.notes[k]).filter((x): x is string => typeof x === 'string') : [];
    const cls = lesson ? classNumber(lesson) : s.classLabel.replace(/^Class\s*/, '');
    const notes = picked.length
      ? { label: `CLASS ${cls} · MENTOR'S NOTES`, lines: picked, extra: false }
      : { label: `CLASS ${cls} · SUMMARY (EXTRA)`, lines: s.fallbackNotes, extra: true };
    const stepCode = s.stepCode ? linkStep?.step.code?.content.split('\n') : undefined;
    const code = stepCode
      ? { lines: s.codeRange ? stepCode.slice(s.codeRange[0], s.codeRange[1] + 1) : stepCode, extra: false }
      : { lines: s.code ?? [], extra: true };
    return {
      id: s.id,
      tab: s.tab,
      classLabel: s.classLabel,
      kind: s.kind,
      beats: s.beats,
      args: s.args ?? {},
      title: s.title,
      href: stepPath(s.lesson, linkStep?.number ?? 1),
      lessonId: s.lesson,
      notes,
      code,
      plain: s.plain,
      scene: s.scene ? run(s.scene as Scene) : null,
    };
  });
}

let cache: ShowcaseScene[] | null = null;
export function showcaseScenes(): ShowcaseScene[] {
  cache ??= resolveShowcase(loadLessons().lessons);
  return cache;
}

export const NOTES_VIEW_KEY = 'dsa-notebook:home-notes-view:v1';
export type NotesView = 'notes' | 'code' | 'plain';

export function readNotesView(): NotesView {
  try {
    const v = localStorage.getItem(NOTES_VIEW_KEY);
    return v === 'code' || v === 'plain' ? v : 'notes';
  } catch {
    return 'notes';
  }
}

export function saveNotesView(v: NotesView): void {
  try {
    localStorage.setItem(NOTES_VIEW_KEY, v);
  } catch {
    /* private mode: the choice just isn't remembered */
  }
}
