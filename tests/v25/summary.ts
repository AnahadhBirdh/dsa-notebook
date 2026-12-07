// Writes docs/v25-checks.md from the per-lesson results of check:one-screen and check:scene-fit,
// and fails the run when any step fails. Each check writes only its own section; a run of one
// check keeps the other's last section.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

interface ScreenRow {
  lesson: string;
  classNumber: number;
  n: number;
  id: string;
  size: string;
  scroll: number;
  scene: number;
  ok: { scroll: boolean; scene: boolean; code: boolean; nav: boolean };
}
interface PageRow {
  page: string;
  size: string;
  scroll: number;
}
interface FitRow {
  lesson: string;
  classNumber: number;
  n: number;
  id: string;
  type: string;
  beats: number;
  problems: string[];
  count: number;
}

const DOC = join(process.cwd(), 'docs', 'v25-checks.md');

function section(name: string, body: string[]): void {
  const old = existsSync(DOC) ? readFileSync(DOC, 'utf8') : '';
  const parts = new Map<string, string>();
  for (const m of old.matchAll(/<!-- (\w[\w-]*) -->\n([\s\S]*?)<!-- \/\1 -->/g)) parts.set(m[1] as string, m[2] as string);
  parts.set(name, `${body.join('\n')}\n`);
  const order = ['one-screen', 'one-screen-pages', 'scene-fit'];
  const out = ['# UI v2.5 checks (`npm run check:one-screen`, `npm run check:scene-fit`)', '', 'docs/UI_V2_5.md section 6. Written by tests/v25/summary.ts.', ''];
  for (const k of order) if (parts.has(k)) out.push(`<!-- ${k} -->`, (parts.get(k) as string).trimEnd(), `<!-- /${k} -->`, '');
  writeFileSync(DOC, out.join('\n'));
}

export default function summary(): void {
  const dir = join(process.cwd(), 'tests', 'v25', '.results');
  if (!existsSync(dir)) return;
  const files = readdirSync(dir);
  const screen = files.filter((f) => f.startsWith('one-screen-')).flatMap((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as ScreenRow[]);
  const pages = files.filter((f) => f.startsWith('pages-')).flatMap((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as PageRow[]);
  const fit = files.filter((f) => f.startsWith('scene-fit-')).flatMap((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as FitRow[]);
  rmSync(dir, { recursive: true, force: true });
  const lines: string[] = [];
  let failed = false;

  if (screen.length) {
    screen.sort((a, b) => a.classNumber - b.classNumber || a.n - b.n || a.size.localeCompare(b.size));
    const bad = screen.filter((r) => !Object.values(r.ok).every(Boolean));
    const sizes = [...new Set(screen.map((r) => r.size))];
    const minScene = (size: string) => Math.min(...screen.filter((r) => r.size === size).map((r) => r.scene));
    const body = [
      '## check:one-screen',
      '',
      `Every step at ${sizes.join(', ')}: no page scroll; the scene area ≥ 440px (1440×900), ≥ 380px (1366×768), ≥ 360px (1280×720); Code and Variables on screen (steps with code); Back and Next on screen. Measured with the question pop-up open and after it closes.`,
      '',
      `**${screen.length} step × size runs, ${bad.length} with a ✗.** Smallest scene area: ${sizes.map((s) => `${s} ${minScene(s)}px`).join(' · ')}.`,
    ];
    if (bad.length) {
      body.push('', '| step | size | scroll | scene | code | nav |', '|---|---|---|---|---|---|');
      for (const r of bad) body.push(`| ${r.lesson}/${r.n} ${r.id} | ${r.size} | ${r.ok.scroll ? '✓' : `✗ ${r.scroll}px`} | ${r.ok.scene ? '✓' : `✗ ${r.scene}px`} | ${r.ok.code ? '✓' : '✗'} | ${r.ok.nav ? '✓' : '✗'} |`);
    }
    section('one-screen', body);
    lines.push(`One screen: ${screen.length} step × size runs, ${bad.length} failures`, ...bad.slice(0, 30).map((r) => `  ${r.lesson}/${r.n} ${r.id} @${r.size}: ${Object.entries(r.ok).filter(([, v]) => !v).map(([k]) => k).join(', ')} (scroll ${r.scroll}, scene ${r.scene})`));
    if (bad.length) failed = true;
  }

  if (pages.length) {
    const bad = pages.filter((r) => r.scroll > 0);
    const body = [
      '## check:one-screen: the other pages',
      '',
      'Playground (empty and after Run), practice (a code question, a choice question), every theory page and My Notes (docs/PAGES_V2_5.md section 6): no page scroll.',
      '',
      `**${pages.length} page × size runs, ${bad.length} with a ✗.**`,
      '',
      '| page | size | page scroll |',
      '|---|---|---|',
      ...pages.map((r) => `| ${r.page} | ${r.size} | ${r.scroll > 0 ? `✗ ${r.scroll}px` : '✓'} |`),
    ];
    section('one-screen-pages', body);
    lines.push(`One screen (pages): ${pages.length} page × size runs, ${bad.length} failures`, ...bad.map((r) => `  ${r.page} @${r.size}: scroll ${r.scroll}px`));
    if (bad.length) failed = true;
  }

  if (fit.length) {
    fit.sort((a, b) => a.classNumber - b.classNumber || a.n - b.n);
    const bad = fit.filter((r) => r.count > 0);
    const beats = fit.reduce((s, r) => s + r.beats, 0);
    const body = ['## check:scene-fit', '', 'On every beat of every step (1440 × 900): every drawn element inside the scene area and off the KEY strip.', '', `**${fit.length} steps, ${beats} beats, ${bad.length} steps with a problem.**`];
    if (bad.length) {
      body.push('', '| step | diagram | first problems |', '|---|---|---|');
      for (const r of bad) body.push(`| ${r.lesson}/${r.n} ${r.id} | ${r.type} | ${r.problems.join('; ').replace(/\|/g, '\\|')} |`);
    }
    section('scene-fit', body);
    lines.push(`Scene fit: ${fit.length} steps, ${beats} beats, ${bad.length} steps with a problem`, ...bad.slice(0, 30).map((r) => `  ${r.lesson}/${r.n} ${r.id} (${r.type}): ${r.problems.slice(0, 2).join('; ')}`));
    if (bad.length) failed = true;
  }
  process.stdout.write(`\n${lines.join('\n')}\n`);
  if (failed) process.exitCode = 1;
}
