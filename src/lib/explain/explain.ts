// "Explain my code" (docs/EXPLAIN_MY_CODE.md): everything the page shows, from the student's code,
// one traced run and the analyzer's verdict. Every number comes from running the code or from the
// analyzer; nothing here guesses.

import { PlaygroundError } from '../../playground/errors';
import type { Program } from '../../playground/ast';
import { defaultEntry, resolveEntry } from '../../playground/interpreter';
import { parseSource, type LangId } from '../../lang';
import type { AnalysisInfo, RunInfo } from '../../playground/protocol';
import { chooseFocus } from '../../analysis/roles';
import { detectUnsupported, estimateFromReading, unsupportedText, type Estimate } from '../../analysis/estimate';
import { buildCodeMap, buildCodeMaps, flattenParts, type CodeMap, type CodePart } from './codeMap';
import { buildFrames, CUT_NOTE, type ExplainPlan } from './frames';
import { detectPatterns, type FoundPattern } from './patterns';
import { mainPicture, picturesFor, type Picture } from './picture';
import { roughCodeMap, unsupportedMessage } from './rough';
import { buildSummary, type SummaryVerdict } from './summary';

export const EXPLAIN_LABEL = 'Explain my code: your code, explained by the app (not from the notes)';

export type Parsed =
  | { kind: 'ok'; program: Program; entry: string }
  | { kind: 'unsupported'; message: string; rough: CodePart[]; estimate: Estimate | null }
  | { kind: 'error'; message: string };

/** Parse first (on the page): a syntax error or a feature the playground can't run is shown at once. */
export function parseForExplain(source: string, entry: string | null, lang: LangId = 'cpp'): Parsed {
  try {
    const program = parseSource(source, lang);
    // "Run with": the program (main) when there is one, so the student's own example data is used
    const main = program.functions.some((f) => f.name === 'main') ? 'main' : null;
    const given = entry ? resolveEntry(program, entry) : null;
    const name = given ?? (main ?? chooseFocus(program).focus ?? defaultEntry(program));
    if (!name) return { kind: 'error', message: 'Write a function to explain, e.g. `int fun(int N){ … }`.' };
    return { kind: 'ok', program, entry: name };
  } catch (e) {
    // a feature the playground can't run yet (named up front, never a parser message), with an
    // estimate from reading the code
    const feature = e instanceof PlaygroundError ? detectUnsupported(source) : null;
    if (feature) return { kind: 'unsupported', message: unsupportedText(feature), rough: roughCodeMap(source), estimate: estimateFromReading(source) };
    if (e instanceof PlaygroundError && e.kind === 'unsupported') return { kind: 'unsupported', message: unsupportedMessage(e.message), rough: roughCodeMap(source), estimate: estimateFromReading(source) };
    if (e instanceof PlaygroundError) return { kind: 'error', message: e.message };
    throw e;
  }
}

export interface Explanation {
  /** The language the code is written in. */
  lang: LangId;
  /** The function explained (the analyzer's focus), and the one that was run (main for a whole program). */
  focus: string;
  entry: string;
  /** "`main` sets up example data and calls `binarySearch`; here is how `binarySearch` works." */
  banner: string | null;
  /** The focus function's map (summary, patterns) and every function's parts (code map, chapters). */
  map: CodeMap;
  parts: CodePart[];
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

function runChecks(run: RunInfo, patterns: readonly FoundPattern[], analysis: AnalysisInfo | null): { text: string; links: string[] }[] {
  const out: { text: string; links: string[] }[] = patterns.filter((p) => p.warning).map((p) => ({ text: p.warning as string, links: p.info.links }));
  for (const w of analysis?.warnings ?? []) if (!out.some((x) => x.text === w)) out.push({ text: w, links: [] });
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
  const focus = analysis?.focus ?? chooseFocus(program, entry).focus ?? entry;
  const map = buildCodeMap(program, focus);
  if (!map) return null;
  // a whole program (main + helpers): every function's parts; one function: its own
  const several = program.functions.length > 1;
  const parts = several ? buildCodeMaps(program).flatMap((m) => m.parts) : map.parts;
  const patterns = detectPatterns(program, focus, run);
  const pictures = picturesFor(parts, program, entry);
  const focusParts = several ? parts.filter((p) => p.fn === focus) : map.parts;
  const picture = mainPicture(focusParts, program, focus);
  const entryFn = program.functions.find((f) => f.name === entry);
  const recursive = entryFn !== undefined && buildCodeMap(program, entry)?.recursive === true && !several;
  const plan = buildFrames(run, parts, pictures, { recursive, entryCall: run.entryCall ?? `${entry}(…)`, entry });
  const verdict: SummaryVerdict = {
    time: verdictText(analysis?.time),
    space: verdictText(analysis?.space),
    infinite: run.error?.kind === 'runaway' || analysis?.time.status === 'infinite',
  };
  const sizeText = analysis?.sizeText.length ? ` (${analysis.sizeText.join('; ')})` : '';
  // a LeetCode-style class (docs/STL_V4.md "LeetCode format"): say so, with the method's own name
  const method = program.functions.find((f) => f.name === focus)?.className ? focus.replace(/^\w+::/, '') : null;
  const banner =
    method && entry !== 'main'
      ? `LeetCode-style class: here is how \`${method}\` works.`
      : entry === 'main' && focus !== 'main'
        ? `\`main\` sets up example data and calls \`${method ?? focus}\`${method ? ' (a method of a LeetCode-style class)' : ''}; here is how \`${method ?? focus}\` works.`
        : null;
  return {
    lang: program.lang,
    focus,
    entry,
    banner,
    map,
    parts,
    patterns,
    pictures,
    picture,
    plan,
    summary: `${buildSummary(map, verdict).replace(/\.$/, '')}${sizeText}.`,
    checks: runChecks(run, patterns, analysis),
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
