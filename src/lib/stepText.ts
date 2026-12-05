// How the v2.4 step panel shows a step's text (docs/UI_V2_4.md section 2). Display only: the
// lesson text itself is never changed (CLAUDE.md rule 2); these helpers only decide WHERE and in
// WHICH STYLE each existing line goes.

/** One line of the "From the notes" card. */
export interface NotesLine {
  text: string;
  /** Code in the notes is shown monospaced. */
  mono: boolean;
}

/** An app comment in the notes array, e.g. "(The i-table … are left blank in the notes.)". */
const isAppComment = (line: string) => /^\(.*\)$/.test(line.trim()) && /\bnotes?\b/i.test(line);
/** A line of code: a statement / loop head, or a line ending in ; { } */
const isCode = (line: string) => /^\s*(for|while|if|else|int|long|void|return|print|printf|cout)\b\s*[(<a-z]/.test(line) || /[;{}]\s*$/.test(line.trim());

/** The mentor's lines for the ruled card, and the app's comments to show under it in plain text. */
export function splitNotes(notes: readonly string[]): { paper: NotesLine[]; comments: string[] } {
  const paper: NotesLine[] = [];
  const comments: string[] = [];
  for (const line of notes) {
    if (isAppComment(line)) comments.push(line.trim().slice(1, -1));
    else paper.push({ text: line, mono: isCode(line) });
  }
  return { paper, comments };
}

/** One numbered point of "Why": a bold lead and the rest. */
export interface WhyPoint {
  lead: string;
  rest: string;
}

/** The lead of an answer item: the part before the first ":" or "→" when it is short, else the first sentence. */
export function whyPoint(item: string): WhyPoint {
  const text = item.trim();
  const m = /^(.+?)(\s*[:→]\s*)(.*)$/s.exec(text);
  if (m && (m[1] ?? '').length < 40 && (m[3] ?? '').length > 0) {
    const sep = (m[2] ?? '').trim();
    return { lead: sep === '→' ? `${m[1]} →` : `${m[1]}.`.replace(/\.\.$/, '.'), rest: m[3] ?? '' };
  }
  const s = /^(.+?[.!?])\s+(.+)$/s.exec(text);
  if (s && (s[1] ?? '').length <= 90) return { lead: s[1] ?? '', rest: s[2] ?? '' };
  return { lead: '', rest: text };
}

/** The answer items as Why points, plus the worked-numbers item (contains "N = …") for the Check box. */
export function whyFromAnswer(answer: readonly string[]): { points: WhyPoint[]; check: string | null } {
  const checkIndex = answer.findIndex((a) => /\bN\s*=\s*\d/.test(a));
  const check = checkIndex >= 0 ? (answer[checkIndex] as string) : null;
  const points = answer.filter((_, k) => k !== checkIndex).map(whyPoint);
  return { points, check };
}

export type CalloutKind = 'picture' | 'remember' | 'watch' | 'cpp' | 'extra';

export const CALLOUT_LABEL: Record<CalloutKind, string> = {
  picture: 'PICTURE IT',
  remember: 'REMEMBER',
  watch: 'WATCH OUT',
  cpp: 'IN C++',
  extra: 'EXTRA',
};

/** An extra item: a string, or { text, kind } (docs/UI_V2_4.md section 5). */
export type ExtraItem = string | { text: string; kind?: CalloutKind };

/**
 * Each extra item as a callout. An explicit `kind` wins; otherwise the old rules: the first line of an
 * ANALOGY step pictures it, "Careful …" warns, "Notice …" is to remember, a C++ remark is IN C++.
 */
export function calloutsFor(tag: string, extra: readonly ExtraItem[] | undefined): { kind: CalloutKind; text: string }[] {
  return (extra ?? []).map((item, i) => {
    const text = typeof item === 'string' ? item : item.text;
    const given = typeof item === 'string' ? undefined : item.kind;
    if (given) return { kind: given, text };
    if (i === 0 && tag.trim().toUpperCase() === 'ANALOGY') return { kind: 'picture', text };
    if (/^Careful\b/.test(text)) return { kind: 'watch', text };
    if (/^Notice\b/.test(text)) return { kind: 'remember', text };
    if (/^In C\+\+\b/.test(text)) return { kind: 'cpp', text };
    return { kind: 'extra', text };
  });
}
