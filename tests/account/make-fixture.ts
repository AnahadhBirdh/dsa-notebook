// Builds tests/account/batch-fixture.json: a sample batch for the account page tests (fake people).
import { writeFileSync } from 'node:fs';
import { canonicalId, loadRegistry } from '../../src/lib/registry';
import { readdirSync, readFileSync } from 'node:fs';

const r = loadRegistry();
if (!r.ok) throw new Error('registry');
const ids = [...new Set(r.registry.classes.flatMap((c) => c.problems.map(canonicalId)))];
const lessons = readdirSync('src/lessons').filter((f) => f.endsWith('.json')).sort().map((f) => {
  const l = JSON.parse(readFileSync('src/lessons/' + f, 'utf8')) as { id: string; sections: { steps: { id: string }[] }[] };
  return { id: l.id, steps: l.sections.flatMap((s) => s.steps.map((x) => x.id)) };
});
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const names = ['Meera Nair','Ishaan Kapoor','Nikhil Rao','Ishita Verma','Kabir Shah','Aanya Reddy','Vihaan Gupta','Sara Thomas','Arjun Mehta','Diya Sharma','Rohan Iyer','Tara Bose','Yash Patil','Neha Kulkarni','Om Joshi','Ritika Sen','Riya Das','Anahadh Birdh','Dev Malhotra','Pooja Reddy','Aditya Nair','Sneha Pillai'];
const today = new Date('2026-12-09T12:00:00+05:30');
const day = (back: number) => { const d = new Date(today); d.setDate(d.getDate() - back); return d.toISOString().slice(0, 10); };
const people = names.map((name, i) => {
  const count = Math.max(3, Math.round(200 * Math.pow(0.86, i) * (0.8 + rnd() * 0.4)));
  const pool = ids.slice(0, Math.min(ids.length, count + 60));
  const chosen = new Set<string>();
  while (chosen.size < count) chosen.add(pool[Math.floor(rnd() * pool.length)]!);
  const streak = Math.floor(rnd() * 8);
  const problems = [...chosen].map((id, k) => ({ id, day: k < streak ? day(k) : rnd() < 0.15 ? null : day(Math.floor(rnd() * 120)) }));
  const done = Math.floor(rnd() * lessons.length) + 1;
  const lessonSteps = Object.fromEntries(lessons.slice(0, done).map((l, k) => [l.id, k === done - 1 ? Math.max(1, l.steps.length - 2) : l.steps.length]));
  return { key: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, name, problems, lessons: lessonSteps, last_backup: today.toISOString() };
});
writeFileSync('tests/account/batch-fixture.json', JSON.stringify({ batch: '25B', members: 64, people }, null, 1));
console.log(people.length, 'people', people.map((p) => p.problems.length).join(','));
