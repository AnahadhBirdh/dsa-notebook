// Prints the code-layout summary after every worker finished (Playwright globalTeardown).
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export default function summary(): void {
  const dir = join(process.cwd(), 'tests', 'e2e', '.layout');
  if (!existsSync(dir)) return;
  const rows = readdirSync(dir).flatMap((f) => readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { lesson: string; width: number; scrollY: number; steps: number; failures: string[] }));
  rmSync(dir, { recursive: true, force: true });
  const perLesson = new Map<string, { steps: number; checks: number }>();
  for (const r of rows) {
    const x = perLesson.get(r.lesson) ?? { steps: 0, checks: 0 };
    x.checks += r.steps;
    x.steps = Math.max(x.steps, r.steps);
    perLesson.set(r.lesson, x);
  }
  const failures = rows.flatMap((r) => r.failures);
  const lines = [...perLesson.entries()].sort().map(([id, x]) => `  ${id}: ${x.steps} code steps × 4 sizes × 2 scroll positions = ${x.checks} step runs (3 checks each)`);
  const total = [...perLesson.values()].reduce((a, x) => a + x.checks, 0);
  process.stdout.write(`\nCode layout summary\n${lines.join('\n')}\n  total: ${total} step runs, ${total * 3} checks, ${failures.length} failures\n`);
  if (failures.length) process.stdout.write(`  FAILURES:\n${failures.map((f) => `    ${f}`).join('\n')}\n`);
}
