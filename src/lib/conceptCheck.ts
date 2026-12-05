// `npm run check:concepts` (docs/LEARN_MODE.md "Validation", "Theory pages"): every theory page has
// complete front matter, the 11 sections in order (≥ 2 worked examples, a recap of ≤ 7 bullets,
// 2–5 checks with at least one thinking question), every ::notes / ::scene / ::playground reference
// exists, every `run` code block prints its expect (run with the playground interpreter), and every
// check has a valid answer. Pure: the script and the tests pass the files in.

import { run } from '../playground/interpreter';
import type { Lesson } from '../types/lesson';
import { parseConcept, SECTIONS, type ConceptBlock } from './conceptMarkdown';
import type { LearnFile } from './learnCheck';

const squash = (s: string) => s.trim().split(/\s+/).join(' ');

/** The blocks of one `##` section. */
function section(blocks: ConceptBlock[], title: string): ConceptBlock[] {
  const start = blocks.findIndex((b) => b.kind === 'heading' && b.level === 2 && b.text === title);
  if (start < 0) return [];
  const after = blocks.slice(start + 1);
  const end = after.findIndex((b) => b.kind === 'heading' && b.level === 2);
  return end < 0 ? after : after.slice(0, end);
}

export function checkConcept(file: string, source: string, lessons: Lesson[], learn: LearnFile[], conceptIds: Set<string>): string[] {
  const page = parseConcept(source);
  const out = page.errors.map((e) => `${file}: ${e}`);
  const id = file.replace(/\.md$/, '');
  if (page.meta.id && page.meta.id !== id) out.push(`${file}: id "${page.meta.id}" must be the file name "${id}"`);
  for (const c of page.meta.classes) if (!lessons.some((l) => l.id === c)) out.push(`${file}: class "${c}" is not a lesson`);
  for (const key of ['prerequisites', 'next'] as const) for (const c of page.meta[key]) if (!conceptIds.has(c)) out.push(`${file}: ${key} "${c}" has no page`);
  // the sections, in order
  const heads = page.blocks.filter((b): b is ConceptBlock & { kind: 'heading' } => b.kind === 'heading' && b.level === 2).map((b) => b.text);
  if (JSON.stringify(heads) !== JSON.stringify([...SECTIONS])) out.push(`${file}: the ## sections must be, in order: ${SECTIONS.join(' · ')} (found: ${heads.join(' · ')})`);
  const examples = section(page.blocks, 'Worked examples').filter((b) => (b.kind === 'para' && b.text.startsWith('**Example')) || (b.kind === 'heading' && b.level === 3)).length;
  if (examples < 2) out.push(`${file}: Worked examples needs at least 2 examples (found ${examples})`);
  const recap = section(page.blocks, 'Recap').filter((b) => b.kind === 'list').flatMap((b) => (b.kind === 'list' ? b.items : []));
  if (recap.length === 0 || recap.length > 7) out.push(`${file}: Recap is a list of at most 7 bullets (found ${recap.length})`);
  const checks = section(page.blocks, 'Check yourself').filter((b): b is ConceptBlock & { kind: 'check' } => b.kind === 'check');
  if (checks.length < 2 || checks.length > 5) out.push(`${file}: Check yourself has 2–5 checks (found ${checks.length})`);
  if (!checks.some((c) => /\(thinking\)\s*$/.test(c.check?.q ?? ''))) out.push(`${file}: Check yourself needs a thinking question (ending "(thinking)")`);
  // every block
  for (const b of page.blocks) {
    if (b.kind === 'check' && b.error) out.push(`${file}: check "${b.raw.split('\n')[0] ?? ''}": ${b.error}`);
    if (b.kind === 'notes' || b.kind === 'scene' || b.kind === 'playground') {
      const lesson = lessons.find((l) => l.id === b.lesson);
      const step = lesson?.sections.flatMap((s) => s.steps).find((s) => s.id === b.step);
      if (!step) out.push(`${file}: ::${b.kind}{lesson="${b.lesson}" step="${b.step}"}: no such step`);
      else if (b.kind === 'scene' && !learn.find((f) => f.lesson === b.lesson)?.steps[b.step]?.scene) out.push(`${file}: ::scene ${b.lesson}/${b.step}: that step has no scene`);
      else if (b.kind === 'playground' && !step.code) out.push(`${file}: ::playground ${b.lesson}/${b.step}: that step has no code`);
    }
    if (b.kind === 'code' && b.run) {
      const lang = b.lang === 'c' ? 'c' : 'cpp';
      const r = run(b.code, { entry: /\bint\s+main\s*\(/.test(b.code) ? 'main' : undefined, lang, runawayAt: 2_000_000 });
      if (r.error) out.push(`${file}: a run block stops with an error: ${r.error.message}`);
      else if (b.expect !== null && squash(r.output) !== squash(b.expect)) out.push(`${file}: a run block prints ${JSON.stringify(r.output)}, its expect says ${JSON.stringify(b.expect)}`);
    }
  }
  return out;
}
