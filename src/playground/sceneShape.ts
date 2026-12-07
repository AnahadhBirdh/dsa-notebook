// The Playground scene's shape (docs/PAGES_V2_5.md section 1), from a run.
import type { RunInfo } from './protocol';
import type { ArgValue } from '../types/lesson';

/** Largest size the scene animates (above it: counts only). */
export const MAX_SCENE_N = 64;

export type SceneShape = 'nested' | 'calls' | 'trace';

/** The code's shape, from a run's loops and calls. */
export function shapeOf(run: RunInfo): SceneShape {
  if (run.loops.some((l) => l.parentLine !== null && l.runs.length > 0)) return 'nested';
  if (run.maxDepth > 1) return 'calls';
  return 'trace';
}

export const SHAPE_TEXT: Record<SceneShape, string> = {
  nested: "picked by the code's shape: nested loops",
  calls: "picked by the code's shape: function calls",
  trace: "picked by the code's shape: step by step",
};

/** The run bar's text values as diagram args (numbers, arrays of numbers); null: not drawable. */
export function sceneArgs(values: Record<string, string>): Record<string, ArgValue> | null {
  const out: Record<string, ArgValue> = {};
  for (const [k, raw] of Object.entries(values)) {
    const v = raw.trim();
    if (/^-?\d+(\.\d+)?$/.test(v)) out[k] = Number(v);
    else {
      const inner = v.replace(/^\[|\]$/g, '').trim();
      const parts = inner === '' ? [] : inner.split(/\s*,\s*|\s+/);
      if (parts.length === 0 || parts.some((x) => !/^-?\d+(\.\d+)?$/.test(x))) return null;
      out[k] = parts.map(Number);
    }
  }
  return out;
}
