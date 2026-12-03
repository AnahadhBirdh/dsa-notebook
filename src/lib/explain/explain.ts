// "Explain my code" (docs/EXPLAIN_MY_CODE.md): everything the page shows, from the student's code,
// one traced run and the analyzer's verdict. Every number comes from running the code or from the
// analyzer; nothing here guesses.

import { PlaygroundError } from '../../playground/errors';
import type { Program } from '../../playground/ast';
import { defaultEntry } from '../../playground/interpreter';
import { parseProgram } from '../../playground/parser';
import type { AnalysisInfo, RunInfo } from '../../playground/protocol';
import { buildCodeMap, flattenParts, type CodeMap, type CodePart } from './codeMap';
import { buildFrames, CUT_NOTE, type ExplainPlan } from './frames';
import { detectPatterns, type FoundPattern } from './patterns';
import { mainPicture, picturesFor, type Picture } from './picture';
import { roughCodeMap, unsupportedMessage } from './rough';
import { buildSummary, type SummaryVerdict } from './summary';

export const EXPLAIN_LABEL = 'Explain my code: your code, explained by the app (not from the notes)';

export type Parsed =
  | { kind: 'ok'; program: Program; entry: string }
  | { kind: 'unsupported'; message: string; rough: CodePart[] }
  | { kind: 'error'; message: string };

/** Parse first (on the page): a syntax error or a feature the playground can't run is shown at once. */
export function parseForExplain(source: string, entry: string | null): Parsed {
  try {
    const program = parseProgram(source);
    const name = entry && program.functions.some((f) => f.name === entry) ? entry : defaultEntry(program);
    if (!name) return { kind: 'error', message: 'Write a function to explain, e.g. `int fun(int N){ … }`.' };
    return { kind: 'ok', program, entry: name };
  } catch (e) {
    if (e instanceof PlaygroundError && e.kind === 'unsupported') return { kind: 'unsupported', message: unsupportedMessage(e.message), rough: roughCodeMap(source) };
    if (e instanceof PlaygroundError) return { kind: 'error', message: e.message };
    throw e;
  }
}

export interface Explanation {
  map: CodeMap;
  patterns: FoundPattern[];
  /** The picture of each top-level part, and the program's main one. */
  pictures: Picture[];
  picture: Picture;
  plan: ExplainPlan;
  summary: string;
  /** "Things to check": only facts (pattern warnings and what happened in the run). */
  checks: { text: string; links: string[] }[];
  run: RunInfo;
  analysis: AnalysisInfo | null;
  /** The trace stopped recording at 2,000 events. */
  cutNote: string | null;
}

/** "O(N²) ✓" → "O(N²)"; "Can't determine exactly" → null. */
export function verdictText(part: AnalysisInfo['time'] | undefined): string | null {
  if (!part || part.cx === null) return null;
  return part.text.replace(/\s*✓\s*$/, '').trim();
}

function runChecks(run: RunInfo, patterns: readonly FoundPattern[]): { text: string; links: string[] }[] {
  const out: { text: string; links: string[] }[] = patterns.filter((p) => p.warning).map((p) => ({ text: p.warning as string, links: p.info.links }));
  const has = (id: string) => patterns.some((p) => p.id === id);
  const err = run.error;
  if (err?.kind === 'runaway' && !has('infinite-multiply-zero')) out.push({ text: `The run was stopped as an infinite loop (line ${err.line}): its condition never became false.`, links: [] });
  if (err?.kind === 'recursion') out.push({ text: `${err.message}`, links: [] });
  if (err?.kind === 'runtime') {
    if (/out of range/.test(err.message)) out.push({ text: `Index out of range happened: ${err.message}`, links: ['class-05/search'] });
    else if (/read before it was given a value/.test(err.message)) out.push({ text: `A variable was read before it was set: ${err.message}`, links: [] });
    else out.push({ text: err.message, links: [] });
  }
  return out;
}

export function buildExplanation(program: Program, entry: string, run: RunInfo, analysis: AnalysisInfo | null): Explanation | null {
  const map = buildCodeMap(program, entry);
  if (!map) return null;
  const patterns = detectPatterns(program, entry, run);
  const pictures = picturesFor(map.parts, program, entry);
  const picture = mainPicture(map.parts, program, entry);
  const plan = buildFrames(run, map.parts, pictures, { recursive: map.recursive, entryCall: run.entryCall ?? `${entry}(…)` });
  const verdict: SummaryVerdict = {
    time: verdictText(analysis?.time),
    space: verdictText(analysis?.space),
    infinite: run.error?.kind === 'runaway' || analysis?.time.status === 'infinite',
  };
  return {
    map,
    patterns,
    pictures,
    picture,
    plan,
    summary: buildSummary(map, verdict),
    checks: runChecks(run, patterns),
    run,
    analysis,
    cutNote: run.traceCut ? CUT_NOTE : null,
  };
}

/** The facts the optional AI explanation may use (docs/EXPLAIN_MY_CODE.md "In plain words"). */
export function explainFacts(e: Explanation): string {
  const lines = [
    `SUMMARY: ${e.summary.replace(/\*\*/g, '')}`,
    `CODE MAP:\n${flattenParts(e.map.parts)
      .map((p) => `- ${p.text}`)
      .join('\n')}`,
    `PATTERNS: ${e.patterns.map((p) => `${p.info.name} (${p.id})`).join('; ') || 'none'}`,
    `TIME: ${e.analysis?.time.text ?? 'not analysed'}${e.analysis?.time.detail ? ` (${e.analysis.time.detail})` : ''}`,
    `EXTRA SPACE: ${e.analysis?.space.text ?? 'not analysed'}`,
    `RUN: ${e.run.entryCall ?? ''}${e.run.returnValue !== null ? ` returned ${e.run.returnValue}` : ''}; loops: ${e.run.loops.map((l) => `line ${l.line} ran ${l.total} times`).join(', ') || 'none'}${e.run.maxDepth > 1 ? `; deepest call stack ${e.run.maxDepth}` : ''}`,
    `WARNINGS: ${e.checks.map((c) => c.text).join(' | ') || 'none'}`,
  ];
  return lines.join('\n').slice(0, 2000);
}
