// The home showcase reads the mentor's real note lines from the named lesson steps (never retyped),
// links every scene to a real step, and labels its fallback summary and example code as Extra.
import { describe, expect, it } from 'vitest';
import { loadLessons } from './loadLessons';
import { flattenSteps } from './steps';
import { SHOWCASE_FILE, resolveShowcase } from './showcase';

const { lessons } = loadLessons();
const scenes = resolveShowcase(lessons);

describe('home showcase', () => {
  it('has five scenes, each linked to a real step', () => {
    expect(scenes.map((s) => s.id)).toEqual(['tray', 'loop', 'halving', 'nested', 'callstack']);
    for (const raw of SHOWCASE_FILE.scenes) {
      const lesson = lessons.find((l) => l.id === raw.lesson);
      expect(lesson, raw.lesson).toBeDefined();
      expect(raw.step, `${raw.id} has a step id`).not.toBeNull();
      expect(flattenSteps(lesson!).some((f) => f.step.id === raw.step), `${raw.lesson}/${raw.step}`).toBe(true);
    }
  });

  it("shows the mentor's own lines, word for word", () => {
    for (const s of scenes) {
      const raw = SHOWCASE_FILE.scenes.find((r) => r.id === s.id)!;
      const step = flattenSteps(lessons.find((l) => l.id === raw.lesson)!).find((f) => f.step.id === (raw.notesStep ?? raw.step))!.step;
      expect(s.notes.extra, s.id).toBe(false);
      expect(s.notes.label).toMatch(/^CLASS [\d.]+ · MENTOR'S NOTES$/);
      expect(s.notes.lines.length).toBeGreaterThan(0);
      expect(s.notes.lines.length).toBeLessThanOrEqual(4);
      for (const line of s.notes.lines) expect(step.notes).toContain(line);
    }
  });

  it('falls back to a labelled Extra summary when the step is missing', () => {
    const file = { ...SHOWCASE_FILE, scenes: SHOWCASE_FILE.scenes.map((s) => ({ ...s, step: 'no-such-step', notesStep: undefined })) };
    const out = resolveShowcase(lessons, file);
    expect(out[1]!.notes).toEqual({ label: 'CLASS 3 · SUMMARY (EXTRA)', lines: SHOWCASE_FILE.scenes[1]!.fallbackNotes, extra: true });
  });

  it("uses the step's code where the file says so, else Extra example code", () => {
    const byId = Object.fromEntries(scenes.map((s) => [s.id, s]));
    expect(byId.halving!.code.extra).toBe(false);
    expect(byId.halving!.code.lines.join('\n')).toContain('i=i/2;');
    expect(byId.callstack!.code.extra).toBe(false);
    expect(byId.callstack!.code.lines[0]).toMatch(/^int fact\(int n\)/);
    expect(byId.loop!.code.extra).toBe(true);
  });
});

describe('home showcase scenes (Learn mode engine)', () => {
  it('every scene 2–5 is a valid engine scene with its listed beat count, a sentence and a code line per beat', async () => {
    const { KINDS } = await import('../scenes/engine');
    const { COMMON_ACTIONS: COMMON } = await import('../scenes/types');
    for (const s of scenes.slice(1)) {
      expect(s.scene, s.id).not.toBeNull();
      const def = s.scene!.def;
      const spec = KINDS[def.kind]!;
      expect(spec, def.kind).toBeDefined();
      expect(spec.checkParams(def.params), s.id).toEqual([]);
      expect(def.beats.length, s.id).toBe(s.beats);
      for (const b of def.beats) expect([...spec.actions, ...COMMON], `${s.id}: ${b.do}`).toContain(b.do);
      for (const say of s.scene!.says) expect(say, s.id).not.toMatch(/\{[a-z]/i);
      s.scene!.lines.forEach((l, k) => {
        expect(l, `${s.id} beat ${k}`).not.toBeNull();
        expect(l!).toBeLessThan(s.code.lines.length);
      });
    }
  });
});
