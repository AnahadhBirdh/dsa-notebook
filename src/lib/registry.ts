// Loads and checks the problem sheet (src/data/practice-registry.json). A file that fails the schema
// or whose totals don't add up is reported as an error, never guessed at (CLAUDE.md rule 7).
import { z } from 'zod';
import raw from '../data/practice-registry.json';
import type { BatchId, PracticeClass, PracticeRegistry, RegistryProblem } from '../types/registry';

const batchId = z.enum(['prev', 'curr']);

const problemSchema = z.object({
  name: z.string().min(1),
  type: z.enum(['classwork', 'homework']),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  platform: z.enum(['', 'leetcode', 'gfg', 'interviewbit', 'hackerrank']),
  url: z.string().regex(/^https:\/\/[^\s"<>]+$/, 'must be an https link').optional(),
}).strict();

const classSchema = z.object({
  id: z.string().min(1),
  batch: batchId,
  batchLabel: z.string().min(1),
  seqInBatch: z.number().int().positive(),
  rawTitle: z.string().min(1),
  title: z.string().min(1),
  problems: z.array(problemSchema),
}).strict();

export const registrySchema = z.object({
  schemaVersion: z.union([z.literal(2), z.literal(3)]),
  source: z.string().optional(),
  extractedAt: z.string().optional(),
  batches: z.array(z.object({ id: batchId, label: z.string().min(1), classCount: z.number().int().nonnegative() }).strict()),
  totalClasses: z.number().int().nonnegative(),
  classesWithProblems: z.number().int().nonnegative(),
  totalProblems: z.number().int().nonnegative(),
  problemsWithUrl: z.number().int().nonnegative().optional(),
  classes: z.array(classSchema),
}).strict();

export type RegistryResult = { ok: true; registry: PracticeRegistry } | { ok: false; errors: string[] };

/** Checks a registry: the schema, then that every count and label in it agrees with its classes. */
export function checkRegistry(data: unknown): RegistryResult {
  const parsed = registrySchema.safeParse(data);
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join('.') || '(file)'}: ${i.message}`) };
  const r = parsed.data;
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const c of r.classes) {
    if (ids.has(c.id)) errors.push(`class id "${c.id}" appears twice`);
    ids.add(c.id);
  }
  for (const b of r.batches) {
    const inBatch = r.classes.filter((c) => c.batch === b.id);
    if (inBatch.length !== b.classCount) errors.push(`batch "${b.id}" says ${b.classCount} classes but has ${inBatch.length}`);
    inBatch.forEach((c, k) => {
      if (c.seqInBatch !== k + 1) errors.push(`${c.id}: seqInBatch is ${c.seqInBatch}, expected ${k + 1}`);
      if (c.batchLabel !== b.label) errors.push(`${c.id}: batchLabel "${c.batchLabel}" is not the batch's label "${b.label}"`);
    });
  }
  for (const c of r.classes) if (!r.batches.some((b) => b.id === c.batch)) errors.push(`${c.id}: batch "${c.batch}" is not in batches`);
  const problems = r.classes.reduce((n, c) => n + c.problems.length, 0);
  const withProblems = r.classes.filter((c) => c.problems.length > 0).length;
  if (r.totalClasses !== r.classes.length) errors.push(`totalClasses is ${r.totalClasses} but there are ${r.classes.length} classes`);
  if (r.classesWithProblems !== withProblems) errors.push(`classesWithProblems is ${r.classesWithProblems} but ${withProblems} classes have problems`);
  if (r.totalProblems !== problems) errors.push(`totalProblems is ${r.totalProblems} but the classes have ${problems}`);
  const withUrl = r.classes.reduce((n, c) => n + c.problems.filter((p) => p.url).length, 0);
  if (r.problemsWithUrl !== undefined && r.problemsWithUrl !== withUrl) errors.push(`problemsWithUrl is ${r.problemsWithUrl} but ${withUrl} problems have a url`);
  return errors.length ? { ok: false, errors } : { ok: true, registry: r };
}

let cached: RegistryResult | null = null;
/** The app's problem sheet, checked once. */
export function loadRegistry(): RegistryResult {
  cached ??= checkRegistry(raw);
  return cached;
}

export function classesOf(r: PracticeRegistry, batch: BatchId): PracticeClass[] {
  return r.classes.filter((c) => c.batch === batch);
}

export function countTypes(problems: readonly RegistryProblem[]): { classwork: number; homework: number } {
  return {
    classwork: problems.filter((p) => p.type === 'classwork').length,
    homework: problems.filter((p) => p.type === 'homework').length,
  };
}

export const PLATFORM_NAME: Record<Exclude<RegistryProblem['platform'], ''>, string> = {
  gfg: 'GeeksforGeeks',
  leetcode: 'LeetCode',
  interviewbit: 'InterviewBit',
  hackerrank: 'HackerRank',
};

const HOSTS: [RegExp, Exclude<RegistryProblem['platform'], ''>][] = [
  [/(^|\.)geeksforgeeks\.org$/, 'gfg'],
  [/(^|\.)leetcode\.com$/, 'leetcode'],
  [/(^|\.)interviewbit\.com$/, 'interviewbit'],
  [/(^|\.)hackerrank\.com$/, 'hackerrank'],
];

/** The problem's site: the one its link points to, or else the sheet's platform (null: unknown). */
export function platformOf(p: RegistryProblem): Exclude<RegistryProblem['platform'], ''> | null {
  // the link is what the student opens, so its site wins; the sheet's platform field is a fallback
  // (3 rows of the 25B sheet name one site and link to another)
  if (p.url) {
    try {
      const host = new URL(p.url).hostname;
      const site = HOSTS.find(([re]) => re.test(host))?.[1];
      if (site) return site;
    } catch {
      // not a link: use the field
    }
  }
  return p.platform || null;
}

/** "Count Odd and Even" → "count-odd-and-even". */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * The problem's own id, the same in every class that lists it (PROMPTS-PART34.md, Phase 124):
 * `${platform}:${slug}`, slug = the path segment after /problems/ (HackerRank: /challenges/) in its
 * link, lowercase, without "/1", trailing slashes, query or hash. No usable link → the name slugified.
 */
export function canonicalId(p: RegistryProblem): string {
  const site = platformOf(p) ?? 'other';
  if (p.url) {
    try {
      const m = /\/(?:problems|challenges)\/([^/]+)/i.exec(new URL(p.url).pathname);
      if (m) return `${site}:${decodeURIComponent(m[1] as string).toLowerCase()}`;
    } catch {
      // not a link: use the name
    }
  }
  return `${site}:${slugify(p.name)}`;
}
