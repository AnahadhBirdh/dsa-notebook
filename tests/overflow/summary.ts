// Prints the check:overflow report after every worker finished, saves it to
// tests/overflow/report.txt, and fails the run when there is any failure.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export default function summary(): void {
  const dir = join(process.cwd(), 'tests', 'overflow', '.results');
  if (!existsSync(dir)) return;
  const rows = readdirSync(dir).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as { pages: number; failures: string[] });
  rmSync(dir, { recursive: true, force: true });
  const failures = [...new Set(rows.flatMap((r) => r.failures))].sort();
  const pages = rows.reduce((a, r) => a + r.pages, 0);
  const report = [`Overflow check: ${pages} page views, ${failures.length} failures`, ...failures.map((f) => `  ${f}`)].join('\n');
  writeFileSync(join(process.cwd(), 'tests', 'overflow', 'report.txt'), `${report}\n`);
  process.stdout.write(`\n${report.split('\n').slice(0, 80).join('\n')}${failures.length > 79 ? '\n  … the full list: tests/overflow/report.txt' : ''}\n`);
  if (failures.length) process.exitCode = 1;
}
