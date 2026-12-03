// Prints the code-layout summary after every worker finished (Playwright globalTeardown).
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export default function summary(): void {
  const dir = join(process.cwd(), 'tests', 'e2e', '.layout');
  if (!existsSync(dir)) return;
  const rows = readdirSync(dir).flatMap((f) => readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { lesson: string; width: number; steps: number; failures: string[]; missing: string[] }));
  rmSync(dir, { recursive: true, force: true });
  const perLesson = new Map<string, { steps: number; checks: number }>();
  for (const r of rows) {
    const x = perLesson.get(r.lesson) ?? { steps: 0, checks: 0 };
    x.checks += r.steps;
    x.steps = Math.max(x.steps, r.steps);
    perLesson.set(r.lesson, x);
  }
  const failures = rows.flatMap((r) => r.failures);
  const missing = rows.flatMap((r) => r.missing);
  const lines = [...perLesson.entries()].sort().map(([id, x]) => `  ${id}: ${x.steps} code steps × 4 sizes = ${x.checks} checks`);
  const total = [...perLesson.values()].reduce((a, x) => a + x.checks, 0);
  process.stdout.write(`\nCode layout summary\n${lines.join('\n')}\n  total: ${total} checks, ${failures.length} failures\n`);
  if (missing.length) process.stdout.write(`  not on that frame (reported, not failed): ${missing.length}\n${missing.map((m) => `    ${m}`).join('\n')}\n`);
  if (failures.length) process.stdout.write(`  FAILURES:\n${failures.map((f) => `    ${f}`).join('\n')}\n`);
}
