// Writes docs/v24-coverage.md from the per-lesson results (one row per step, grouped by class,
// ✓ / ✗ per check) and fails the run when any row has a ✗.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

interface Row {
  lesson: string;
  classNumber: number;
  n: number;
  id: string;
  type: string;
  scene: string;
  size: string;
  fill: string;
  overflow: number;
  parts: string;
  ok: { layout: boolean; size: boolean; fill: boolean; overflow: boolean; parts: boolean };
}

export default function summary(): void {
  const dir = join(process.cwd(), 'tests', 'v24', '.results');
  if (!existsSync(dir)) return;
  const rows = readdirSync(dir).flatMap((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as Row[]);
  rmSync(dir, { recursive: true, force: true });
  rows.sort((a, b) => a.classNumber - b.classNumber || a.n - b.n);
  const mark = (b: boolean) => (b ? '✓' : '✗');
  const bad = rows.filter((r) => !Object.values(r.ok).every(Boolean));
  const out: string[] = [
    '# UI v2.4 coverage (`npm run check:v24`)',
    '',
    'Every step of every lesson at 1440 × 900 (docs/UI_V2_4_ALL.md section 4). Columns: the scene it',
    'uses (✗ if the old layout or no scene), the scene area (✗ under 800 × 400), how much of it the',
    'picture fills (✗ under 65% of the width **and** under 70% of the height), the overflow count from',
    '`check:overflow` at this size, and the panel parts (✗ on an empty box).',
    '',
    `**${rows.length} steps, ${rows.length - bad.length} all ✓, ${bad.length} with a ✗.**`,
  ];
  let cls = '';
  for (const r of rows) {
    if (r.lesson !== cls) {
      cls = r.lesson;
      out.push('', `## Class ${r.classNumber} (\`${r.lesson}\`)`, '', '| # | step | diagram | scene | size | fill | overflow | panel |', '|---|---|---|---|---|---|---|---|');
    }
    out.push(`| ${r.n} | ${r.id} | ${r.type} | ${mark(r.ok.layout)} ${r.scene} | ${mark(r.ok.size)} ${r.size} | ${mark(r.ok.fill)} ${r.fill} | ${mark(r.ok.overflow)} ${r.overflow} | ${mark(r.ok.parts)} ${r.parts} |`);
  }
  writeFileSync(join(process.cwd(), 'docs', 'v24-coverage.md'), `${out.join('\n')}\n`);
  process.stdout.write(`\nv2.4 coverage: ${rows.length} steps, ${bad.length} with a ✗ (docs/v24-coverage.md)\n${bad.slice(0, 40).map((r) => `  ${r.lesson}/${r.id}: ${Object.entries(r.ok).filter(([, v]) => !v).map(([k]) => k).join(', ')} (${r.scene}, ${r.size}, fill ${r.fill}, ${r.parts})`).join('\n')}\n`);
  if (bad.length) process.exitCode = 1;
}
