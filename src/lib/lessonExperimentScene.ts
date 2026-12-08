import type { Scene } from '../scenes/types';
import type { Step } from '../types/lesson';

export function sceneWithLessonInput(scene: Scene, step: Step): Scene {
  const n = step.exampleN;
  if (n === undefined) return scene;
  if (scene.kind === 'memory') {
    return { ...scene, params: { ...scene.params, n },
      beats: scene.beats.filter((beat) => beat.do !== 'setN' && !beat.checkpoint) };
  }
  if (scene.kind === 'loop-machine') {
    const start = Number(scene.params.start);
    return { ...scene, params: { ...scene.params, n, track: [Math.min(0, start), n + 1] }, beats: [
      { do: 'init', at: 'token', say: 'Start the loop at **{value}** with N = **{n}**.' },
      { do: 'round', at: 'counter', say: 'Check **{check}** → **{checkResult}**. Iterations so far: **{rounds}**.' },
      { do: 'runToEnd', at: 'gate', say: 'The final check is **{check}**. The body ran **{rounds}** times.' },
    ] };
  }
  if (scene.kind === 'race') {
    return { ...scene, params: { ...scene.params, ns: [n] }, beats: [
      { do: 'setN', at: 'dial', args: { n }, say: 'Set N to **{n}**.' },
      { do: 'run', at: 'lane:0', say: 'The fixed loop runs **{count:0}** times.' },
      { do: 'run', at: 'lane:1', say: 'The loop that depends on N runs **{count:1}** times.' },
    ] };
  }
  if (scene.kind === 'machine') {
    return { ...scene, beats: scene.beats.filter((beat) => !beat.checkpoint).map((beat) => beat.do === 'runCode' ? {
      ...beat, args: { ...beat.args, n }, say: 'At N = **{n}**, the loop runs **{iterations}** times and executes **{ticks}** instructions in its rounds.',
    } : beat) };
  }
  if (scene.kind === 'range-meter' && step.diagram.type === 'code-run') {
    const values = step.diagram.args?.ar;
    if (!Array.isArray(values)) return scene;
    return { ...scene, params: { ...scene.params, n: [n, n], values }, beats: [
      { do: 'focus', at: 'odometer', say: 'An int holds values up to **{intMax}**.' },
      ...values.map((value) => ({
        do: 'addValue', at: 'odometer', say: `Add ${value}. The true sum is **{trueSum}**, and the int shows **{odometer}**.`,
      })),
      { do: 'tryType', at: 'long', args: { type: 'long' }, say: 'A long long can represent the sum **{trueSum}**.' },
    ] };
  }
  return scene;
}
