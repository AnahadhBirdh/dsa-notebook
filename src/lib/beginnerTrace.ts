import { langOfTag } from '../lang';
import { run } from '../playground/interpreter';
import type { Step, TraceRow, TraceTableDiagram } from '../types/lesson';

export function explainDigitRounds(n: string, rounds: string[]) {
  let number = n;
  if (!rounds.length) return `${n} is already one digit, so it needs no rounds.`;
  return rounds.map((sum, index) => {
    const sentence = `Round ${index + 1}: ${[...number].join(' + ')} = ${sum}. ${sum.length > 1 ? `Still ${sum.length} digits, so go again.` : 'One digit remains, so stop.'}`;
    number = sum;
    return sentence;
  }).join(' ');
}

export function explainTraceRow(diagram: TraceTableDiagram, row: TraceRow): string {
  const say = row.say ?? '';
  if (!/^\s*[\d\s→+×=.,*−-]+(?:\s*\(no loop needed\)\.)?\s*$/.test(say) || !say.includes('→')) return say;
  const [n, ...rest] = row.cells;
  if (/^Round 1 sum$/i.test(diagram.columns[1] ?? '')) {
    return explainDigitRounds(n ?? '0', rest.slice(0, -1).filter((cell) => /^\d+$/.test(cell)));
  }
  return row.cells.map((cell, i) => `${diagram.columns[i] || 'value'} is ${cell}`).join(', then ') + '.';
}

export function runBeginnerTrace(step: Step, sourceStep: Step, n: number) {
  if (step.diagram.type !== 'trace-table' || sourceStep.diagram.type !== 'code-run' || !sourceStep.code) return;
  const source = sourceStep.diagram.runAs ?? sourceStep.code.content;
  const result = run(source, { entry: sourceStep.diagram.entry, lang: langOfTag(sourceStep.code.language), args: { N: n }, trace: true, maxWork: 500 });
  if (result.error || result.returnValue === null) return;
  const diagram = step.diagram;
  const trace = result.trace ?? [];
  const value = (event: (typeof trace)[number], name: string) => event.vars.find((item) => item.name === name)?.value ?? '—';
  const answer = result.returnValue;
  const iterations = result.loops.reduce((sum, loop) => sum + loop.total, 0);
  if (step.id === 'std-examples') {
    const rounds = trace.flatMap(({ detail, code }) =>
      detail.kind === 'assign' && detail.name === 'N' && /^N\s*=\s*s\b/.test(code.trim()) ? [detail.value] : [],
    );
    const cells = [`Your N = ${n}`, ...Array.from({ length: 3 }, (_, i) => rounds[i] ?? '–'), answer];
    return {
      diagram: { ...diagram, rows: [...diagram.rows, { cells, say: explainDigitRounds(String(n), rounds), interactive: true }] },
      iterations,
      result: `result ${answer} · ${rounds.length} rounds`,
    };
  }
  const counting = step.id === 'cd-dryrun';
  const rows = trace.flatMap((event) => {
    const detail = event.detail;
    if (detail.kind !== 'assign' || detail.name !== 'N') return [];
    const cells = counting ? [detail.old, value(event, 'c'), detail.value] : [detail.old, value(event, 'd'), value(event, 'r'), detail.value];
    const say = counting
      ? `Remove the last digit from ${detail.old} and count it. c = ${cells[1]}, and N becomes ${detail.value}.`
      : `Append ${cells[1]} to the reversed number, giving ${cells[2]}. N becomes ${detail.value}.`;
    return [{ cells, say }];
  });
  return {
    diagram: { ...diagram, rows, footer: `return ${answer}`, footerSay: counting ? `${n} has ${answer} digits.` : `The reverse of ${n} is ${answer}.` },
    iterations,
    result: counting ? `${answer} digits` : answer,
  };
}
