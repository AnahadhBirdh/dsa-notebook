// The learn layer is valid (docs/LEARN_MODE.md "Validation"), and the validator catches each kind
// of mistake.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkLearn, checkScene } from '../src/lib/learnCheck';
import { formatSceneNumber } from '../src/lib/formatSceneNumber';
import { validateLessonData } from '../src/lib/lessonSchema';
import type { Scene } from '../src/scenes/types';
import type { Lesson } from '../src/types/lesson';

const root = process.cwd();
const json = (dir: string) => readdirSync(join(root, dir)).filter((f) => f.endsWith('.json')).map((f) => [f, JSON.parse(readFileSync(join(root, dir, f), 'utf8')) as unknown] as const);
const lessons = json('src/lessons').flatMap(([f, d]) => {
  const r = validateLessonData(f.replace(/\.json$/, ''), d);
  return r.ok ? [r.lesson as Lesson] : [];
});
const concepts = new Set(readdirSync(join(root, 'src/concepts')).map((f) => f.replace(/\.md$/, '')));
const files = Object.fromEntries(json('src/learn'));

describe('check:learn', () => {
  it('the pilot learn files are valid', () => expect(checkLearn(files, lessons, concepts)).toEqual([]));
  it('catches unknown actions, anchors, placeholders, silent beats and bad checkpoints', () => {
    const scene: Scene = {
      kind: 'loop-machine',
      params: { var: 'i', start: 1, cond: '<=', bound: 'N', update: '++', n: 3, body: 's', track: [0, 4] },
      beats: [
        { do: 'fly', at: 'token', say: 'x' },
        { do: 'init', at: 'moon', say: '{nope}' },
        { do: 'check', at: 'gate' },
        { do: 'pause', at: 'gate', checkpoint: { q: 'q', options: ['a', 'b'], correct: 5, why: 'w', replayFrom: 3 } },
      ],
    };
    const errors = checkScene(scene, 's').join('\n');
    expect(errors).toContain('"fly" is not an action');
    expect(errors).toContain('"moon" is not an anchor');
    expect(errors).toContain('{nope} is not in the loop-machine state');
    expect(errors).toContain('beat 2: a silent beat');
    expect(errors).toContain('checkpoint correct 5 is not an option');
    expect(errors).toContain('replayFrom 3 must be before the checkpoint');
  });
  it('catches a missing step, lesson and concept page', () => {
    const bad = { 'x.json': { schemaVersion: 1, lesson: 'class-06', steps: { 'no-such-step': { concepts: ['no-such-concept'] } } }, 'y.json': { schemaVersion: 1, lesson: 'class-99', steps: {} } };
    const errors = checkLearn(bad, lessons, concepts).join('\n');
    expect(errors).toContain('step "no-such-step" is not in class-06');
    expect(errors).toContain('concept "no-such-concept" has no page');
    expect(errors).toContain('lesson "class-99" does not exist');
  });
});

describe('formatSceneNumber (docs/LEARN_MODE.md)', () => {
  it.each([
    [true, 'yes'],
    [false, 'no'],
    ['as is', 'as is'],
    [0.001, '0.001'],
    [1.5, '1.5'],
    [12.6, '13'],
    [100000, '10⁵'],
    [1000, '10³'],
    [100000000000000n, '10¹⁴'],
    [2000000000, '2 × 10⁹'],
    [50000000, '5 × 10⁷'],
    [2147483647, '2,147,483,647'],
    [4056, '4,056'],
    [999, '999'],
    [-1294967296, '−1,294,967,296'],
    [-1000000000, '−10⁹'],
    [9223372036854775807n, '9.2 × 10¹⁸'],
    [12345678901, '1.2 × 10¹⁰'],
  ] as const)('%s → %s', (v, want) => expect(formatSceneNumber(v)).toBe(want));
});
