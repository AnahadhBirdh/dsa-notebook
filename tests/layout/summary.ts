// Prints the check:layout report after every worker finished (Playwright globalTeardown), saves it
// to tests/layout/report.txt, and fails the run when there is any failure.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export default function summary(): void {
  const dir = join(process.cwd(), 'tests', 'layout', '.results');
  if (!existsSync(dir)) return;
  const rows = readdirSync(dir).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as { lesson: string; width: number; frames: number; failures: string[] });
  rmSync(dir, { recursive: true, force: true });
  const failures = rows.flatMap((r) => r.failures);
  const frames = rows.reduce((a, r) => a + r.frames, 0);
  const byRule = new Map<string, number>();
  for (const f of failures) {
    const rule = /: (\([a-e]\))/.exec(f)?.[1] ?? '?';
    byRule.set(rule, (byRule.get(rule) ?? 0) + 1);
  }
  const report = [
    `Layout check: ${frames} frames (${rows.length} lesson × width runs), ${failures.length} failures`,
    ...['(a)', '(b)', '(c)', '(d)', '(e)'].map((r) => `  ${r} ${byRule.get(r) ?? 0}`),
    ...failures.map((f) => `  ${f}`),
  ].join('\n');
  writeFileSync(join(process.cwd(), 'tests', 'layout', 'report.txt'), `${report}\n`);
  process.stdout.write(`\n${report.split('\n').slice(0, 60).join('\n')}${failures.length > 54 ? `\n  … the full list: tests/layout/report.txt` : ''}\n`);
  if (failures.length) process.exitCode = 1;
}
