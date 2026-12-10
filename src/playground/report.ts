// "Looks wrong?" reports from the Playground (components/playground/ReportDialog.tsx).
import type { LangId } from '../lang';

export type ReportKind = 'picture' | 'complexity' | 'output' | 'other';

export const REPORT_KINDS: [ReportKind, string][] = [
  ['picture', 'The picture (scene) is wrong'],
  ['complexity', 'The complexity is wrong'],
  ['output', 'The output is wrong'],
  ['other', 'Something else'],
];

export interface ReportInput {
  code: string;
  lang: LangId;
  entry: string | null;
  args: Record<string, string>;
  stdin: string;
}

/** The report as text (for copying when signed out). */
export function reportText(r: ReportInput, kind: ReportKind, note: string): string {
  const what = REPORT_KINDS.find(([k]) => k === kind)?.[1] ?? kind;
  const args = Object.entries(r.args).map(([k, v]) => `${k} = ${v}`).join(', ');
  return [
    `DSA Notebook Playground: looks wrong`,
    `What: ${what}`,
    note.trim() ? `Note: ${note.trim()}` : null,
    `Language: ${r.lang === 'c' ? 'C' : 'C++'}${r.entry ? ` · ran: ${r.entry}` : ''}${args ? ` · inputs: ${args}` : ''}`,
    r.stdin ? `Input box:\n${r.stdin}` : null,
    '',
    r.code,
  ]
    .filter((x) => x !== null)
    .join('\n');
}

