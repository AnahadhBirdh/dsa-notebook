// Step card callouts (docs/UI_V2.md section 5). They come from a step's `extra` lines, shown as
// callouts instead of in the Extra box, and are still labelled Extra (never the mentor's notes):
//   Picture it  (green)   the first extra line of a step tagged ANALOGY
//   Notice      (purple)  an extra line starting with "Notice"
//   Careful     (red)     an extra line starting with "Careful"
// Everything else stays in the Extra box. The text is shown exactly as written.

export type CalloutKind = 'picture' | 'notice' | 'careful';

export interface Callout {
  kind: CalloutKind;
  text: string;
}

export function splitCallouts(tag: string, extra: readonly string[] | undefined): { callouts: Callout[]; rest: string[] } {
  const callouts: Callout[] = [];
  const rest: string[] = [];
  (extra ?? []).forEach((line, i) => {
    if (i === 0 && tag.trim().toUpperCase() === 'ANALOGY') callouts.push({ kind: 'picture', text: line });
    else if (/^Careful\b/.test(line)) callouts.push({ kind: 'careful', text: line });
    else if (/^Notice\b/.test(line)) callouts.push({ kind: 'notice', text: line });
    else rest.push(line);
  });
  return { callouts, rest };
}
