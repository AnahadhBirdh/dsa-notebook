// zod schema for lesson files. Must match docs/LESSON_FORMAT.md and src/types/lesson.ts.
//
// TypeScript types only exist while compiling; they cannot check a JSON file at runtime.
// This schema does that: it checks every lesson file's shape plus the "Validation rules"
// section of the docs. Every object is strict, so an unknown (e.g. misspelled) field is an error.

import { addLessonContext, GoalSchema, GlossarySchema } from './lessonContext';
import { z } from 'zod';
import type { Diagram, KnownDiagramType, Lesson, Loop, SyllabusDataset } from '../types/lesson';
import { isConnected } from './graph';
import { MAX_ITERATIONS, simulateLoops } from './loops';
import { frameCount, ladderPowers } from './narration';
import { langOfTag, parseSource } from '../lang';
import { defaultEntry } from '../playground/interpreter';
import { parseMath } from './mathExpr';
import { spaceSumErrors } from './space';

// ---------- helpers ----------

const nonEmptyString = z.string().min(1);
const index = z.number().int().nonnegative();

/** Adds an "index out of bounds" issue when `value` is not a valid index of an array of `length`. */
function checkIndex(
  ctx: z.RefinementCtx,
  value: number | undefined,
  length: number,
  path: (string | number)[],
  what: string,
): void {
  if (value !== undefined && value >= length) {
    ctx.addIssue({
      code: 'custom',
      path,
      message: `${what} ${value} is out of bounds (there are ${length} items, so the last index is ${length - 1})`,
    });
  }
}

// ---------- shared fields of animated diagrams ----------

const animationField = z
  .strictObject({
    autoplay: z.boolean().optional(),
    intervalMs: z.number().int().positive().optional(),
    intro: nonEmptyString.optional(),
  })
  .optional();

/** One string per frame; its length is checked against the frame count at step level. */
const narrationField = z.array(nonEmptyString).min(1).optional();

// ---------- interaction ----------

const PollInteractionSchema = z.strictObject({
  type: z.literal('poll'),
  options: z.array(nonEmptyString).min(1),
  revealAnswerAtStep: nonEmptyString,
});

const PollRevealInteractionSchema = z.strictObject({
  type: z.literal('poll-reveal'),
  pollStep: nonEmptyString,
  correct: nonEmptyString,
});

// "Guess first" (docs/LESSON_FORMAT.md, Interaction): `correct` must be a valid option index.
const PredictInteractionSchema = z
  .strictObject({
    type: z.literal('predict'),
    question: nonEmptyString,
    options: z.array(nonEmptyString).min(2),
    correct: z.number().int().nonnegative(),
    why: nonEmptyString.optional(),
  })
  .refine((p) => p.correct < p.options.length, { message: 'predict.correct is not a valid option index', path: ['correct'] });

const InteractionSchema = z.discriminatedUnion('type', [
  PollInteractionSchema,
  PollRevealInteractionSchema,
  PredictInteractionSchema,
]);

// ---------- diagrams ----------

const filledByExtra = z.boolean().optional();
/** UI v2.4: "How to read it" for this diagram, 1–3 lines of at most 60 characters (docs/AUTHORING_V2_4.md). */
const diagramKey = z.array(z.string().min(1).max(60)).min(1).max(3).optional();

const AgendaDiagramSchema = z
  .strictObject({
    type: z.literal('agenda'),
    filledByExtra,
    key: diagramKey,
    items: z.array(nonEmptyString).min(1),
    active: index.optional(),
    highlightItem: index.optional(),
    highlightLabel: nonEmptyString.optional(),
  })
  .superRefine((d, ctx) => {
    checkIndex(ctx, d.active, d.items.length, ['active'], 'active');
    checkIndex(ctx, d.highlightItem, d.items.length, ['highlightItem'], 'highlightItem');
  });

const PollDiagramSchema = z.strictObject({
  type: z.literal('poll'),
  filledByExtra,
  key: diagramKey,
});

const FactorColumnSchema = z.strictObject({
  number: z.number().int(),
  factors: z.array(z.number().int()),
  label: nonEmptyString.optional(),
});

const CrossOutSchema = z.strictObject({
  column: index,
  factors: z.array(z.number().int()).min(1),
  reason: nonEmptyString,
});

const FactorColumnsDiagramSchema = z
  .strictObject({
    type: z.literal('factor-columns'),
    filledByExtra,
    key: diagramKey,
    animation: animationField,
    narration: narrationField,
    columns: z.array(FactorColumnSchema),
    highlight: z.number().int().optional(),
    result: z.number().int().optional(),
    crossOut: CrossOutSchema.optional(),
  })
  .superRefine((d, ctx) => {
    if (d.highlight !== undefined) {
      d.columns.forEach((col, i) => {
        if (!col.factors.includes(d.highlight as number)) {
          ctx.addIssue({
            code: 'custom',
            path: ['columns', i, 'factors'],
            message: `highlight ${d.highlight} is not in the factors of column ${i} (number ${col.number})`,
          });
        }
      });
    }
    if (d.crossOut) {
      checkIndex(ctx, d.crossOut.column, d.columns.length, ['crossOut', 'column'], 'crossOut.column');
    }
  });

const NumberLineItemSchema = z.strictObject({
  label: nonEmptyString,
  kind: z.enum(['prime', 'marker', 'gap']).optional(),
  highlighted: z.boolean().optional(),
});

const NumberLineDiagramSchema = z
  .strictObject({
    type: z.literal('number-line'),
    filledByExtra,
    key: diagramKey,
    animation: animationField,
    narration: narrationField,
    script: z.array(z.strictObject({ show: z.array(nonEmptyString), say: nonEmptyString })).min(1).optional(),
    items: z.array(NumberLineItemSchema).min(1),
    highlightRange: z.tuple([index, index]).optional(),
    pairs: z.array(z.tuple([index, index])).optional(),
    pairLabel: nonEmptyString.optional(),
    arrow: z
      .strictObject({ from: index, to: index, label: nonEmptyString })
      .optional(),
    verdict: nonEmptyString.optional(),
    bracket: z
      .strictObject({ from: index, to: index, left: z.enum(['[', '(']), right: z.enum([']', ')']) })
      .optional(),
  })
  .superRefine((d, ctx) => {
    const n = d.items.length;
    if (d.bracket) {
      checkIndex(ctx, d.bracket.from, n, ['bracket', 'from'], 'bracket.from');
      checkIndex(ctx, d.bracket.to, n, ['bracket', 'to'], 'bracket.to');
      if (d.bracket.from > d.bracket.to) {
        ctx.addIssue({ code: 'custom', path: ['bracket'], message: 'bracket.from is after bracket.to' });
      }
    }
    // script keys refer to things that exist
    d.script?.forEach((entry, e) =>
      entry.show.forEach((key, k) => {
        const [kind, num] = key.split(':');
        const i = Number(num);
        const ok =
          (kind === 'item' || kind === 'highlight') ? num !== undefined && Number.isInteger(i) && i >= 0 && i < n
          : kind === 'pair' ? num !== undefined && Number.isInteger(i) && i >= 0 && i < (d.pairs?.length ?? 0)
          : kind === 'band' ? num === undefined && d.highlightRange !== undefined
          : kind === 'arrow' ? num === undefined && d.arrow !== undefined
          : kind === 'verdict' ? num === undefined && d.verdict !== undefined
          : kind === 'bracket' ? num === undefined && d.bracket !== undefined
          : false;
        if (!ok) ctx.addIssue({ code: 'custom', path: ['script', e, 'show', k], message: `script key "${key}" does not refer to anything in this number line` });
      }),
    );
    if (d.highlightRange) {
      const [from, to] = d.highlightRange;
      checkIndex(ctx, from, n, ['highlightRange', 0], 'highlightRange start');
      checkIndex(ctx, to, n, ['highlightRange', 1], 'highlightRange end');
      if (from > to) {
        ctx.addIssue({
          code: 'custom',
          path: ['highlightRange'],
          message: `highlightRange start (${from}) is after its end (${to})`,
        });
      }
    }
    d.pairs?.forEach(([a, b], i) => {
      checkIndex(ctx, a, n, ['pairs', i, 0], 'pair index');
      checkIndex(ctx, b, n, ['pairs', i, 1], 'pair index');
    });
    if (d.arrow) {
      checkIndex(ctx, d.arrow.from, n, ['arrow', 'from'], 'arrow.from');
      checkIndex(ctx, d.arrow.to, n, ['arrow', 'to'], 'arrow.to');
    }
  });

const ModuleMapDiagramSchema = z.strictObject({
  type: z.literal('module-map'),
  filledByExtra,
  key: diagramKey,
  groups: z
    .array(z.strictObject({ name: nonEmptyString, items: z.array(nonEmptyString).min(1), say: nonEmptyString.optional() }))
    .min(1),
});

const TimelineDiagramSchema = z.strictObject({
  type: z.literal('timeline'),
  filledByExtra,
  key: diagramKey,
});

// ---------- animated diagrams ----------

const animation = animationField;
const narration = narrationField;

/** Same strings, same number of times (order ignored). */
function sameStrings(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && [...a].sort().join('\u0000') === [...b].sort().join('\u0000');
}

const CardSortDiagramSchema = z
  .strictObject({
    type: z.literal('card-sort'),
    filledByExtra,
    key: diagramKey,
    animation,
    title: nonEmptyString.optional(),
    cards: z.array(nonEmptyString).min(1),
    order: z.array(nonEmptyString).min(1),
    state: z.enum(['jumbled', 'sorted']),
    interactive: z.boolean().optional(),
    reasons: z.array(nonEmptyString).optional(),
    narration,
  })
  .superRefine((d, ctx) => {
    if (d.reasons && d.reasons.length !== d.order.length) {
      ctx.addIssue({ code: 'custom', path: ['reasons'], message: `reasons has ${d.reasons.length} entries but order has ${d.order.length} cards` });
    }
    if (!sameStrings(d.cards, d.order)) {
      ctx.addIssue({
        code: 'custom',
        path: ['order'],
        message: '`order` must contain exactly the same strings as `cards`',
      });
    }
    if (d.interactive && d.state !== 'jumbled') {
      ctx.addIssue({
        code: 'custom',
        path: ['interactive'],
        message: '`interactive` is only allowed with state "jumbled"',
      });
    }
  });

const GroupingDiagramSchema = z.strictObject({
  type: z.literal('grouping'),
  filledByExtra,
  key: diagramKey,
  animation,
  narration,
  pileLabel: nonEmptyString.optional(),
  groups: z
    .array(z.strictObject({ name: nonEmptyString, items: z.array(nonEmptyString).min(1), say: nonEmptyString.optional() }))
    .min(1),
  columns: z.number().int().positive().optional(),
  startGrouped: z.boolean().optional(),
  legend: z.array(z.strictObject({ from: nonEmptyString, to: nonEmptyString, say: nonEmptyString })).min(1).optional(),
})
  .superRefine((d, ctx) => {
    // No silent frames: every group fills with a sentence (unless the grid starts arranged).
    if (!d.startGrouped) {
      d.groups.forEach((g, i) => {
        if (!g.say) ctx.addIssue({ code: 'custom', path: ['groups', i, 'say'], message: 'no silent frames: this group needs a `say`' });
      });
    }
  });

const StackFrameSchema = z
  .strictObject({
    items: z.array(nonEmptyString),
    waiting: z.array(nonEmptyString).optional(),
    action: z.enum(['push', 'pop']).optional(),
    actionItem: nonEmptyString.optional(),
    caption: nonEmptyString.optional(),
    extra: z.boolean().optional(),
  })
  .superRefine((f, ctx) => {
    if (f.caption === undefined) {
      ctx.addIssue({ code: 'custom', path: ['caption'], message: 'no silent frames: every stack frame needs a `caption`' });
    }
    if (f.action !== undefined && f.actionItem === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['actionItem'],
        message: '`actionItem` is required when `action` is set',
      });
    }
  });

const StackDiagramSchema = z.strictObject({
  type: z.literal('stack'),
  filledByExtra,
  key: diagramKey,
  animation,
  narration,
  topLabel: nonEmptyString.optional(),
  frames: z.array(StackFrameSchema).min(1),
});

const DerivationDiagramSchema = z.strictObject({
  type: z.literal('derivation'),
  filledByExtra,
  key: diagramKey,
  animation,
  narration,
  lines: z
    .array(
      z.strictObject({
        text: nonEmptyString,
        highlight: z.enum(['green', 'orange', 'red', 'blue']).optional(),
        note: nonEmptyString.optional(),
        say: nonEmptyString.optional(),
      }),
    )
    .min(1),
})
  .superRefine((d, ctx) => {
    if (d.narration) return;
    d.lines.forEach((l, i) => {
      if (!l.say) ctx.addIssue({ code: 'custom', path: ['lines', i, 'say'], message: 'no silent frames: this line needs a `say`' });
    });
  });

const lineNumber = z.number().int().positive();

const FactorScanDiagramSchema = z.strictObject({
  type: z.literal('factor-scan'),
  filledByExtra,
  key: diagramKey,
  animation,
  narration,
  n: z.number().int().min(1).max(64),
  mode: z.enum(['brute', 'pairs']),
  highlightEnds: z.boolean().optional(),
  // Checked against the step's code (it must exist, lines in range) at step level below.
  codeSync: z
    .strictObject({
      init: lineNumber.optional(),
      loop: lineNumber.optional(),
      check: lineNumber.optional(),
      count: lineNumber.optional(),
      countOne: lineNumber.optional(),
      countTwo: lineNumber.optional(),
      return: lineNumber.optional(),
    })
    .optional(),
});

const FactorPairsDiagramSchema = z
  .strictObject({
    type: z.literal('factor-pairs'),
    filledByExtra,
    key: diagramKey,
    animation,
    narration,
    n: z.number().int().min(1).max(10_000),
    view: z.enum(['arcs', 'table']),
    focus: z.number().int().positive().optional(),
  })
  .superRefine((d, ctx) => {
    if (d.focus !== undefined && d.n % d.focus !== 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['focus'],
        message: `focus ${d.focus} does not divide n ${d.n}`,
      });
    }
  });

const TraceTableDiagramSchema = z
  .strictObject({
    type: z.literal('trace-table'),
    filledByExtra,
    key: diagramKey,
    animation,
    narration,
    header: nonEmptyString.optional(),
    // "" = a blank corner cell (as in the notes' tables); at least one real heading
    columns: z.array(z.string()).min(1).refine((cs) => cs.some((c) => c.trim() !== ''), { message: 'at least one column needs a heading' }),
    rows: z
      .array(
        z.strictObject({
          cells: z.array(z.string()),
          status: z.enum(['ok', 'false', 'break', 'error']).optional(),
          markCell: index.optional(),
          say: nonEmptyString.optional(),
          mine: z.boolean().optional(),
        }),
      )
      .min(1),
    footer: nonEmptyString.optional(),
    fix: nonEmptyString.optional(),
    fixSay: nonEmptyString.optional(),
    footerSay: nonEmptyString.optional(),
  })
  .superRefine((d, ctx) => {
    if (!d.narration) {
      d.rows.forEach((r, i) => {
        if (!r.say) ctx.addIssue({ code: 'custom', path: ['rows', i, 'say'], message: 'no silent frames: this row needs a `say`' });
      });
      if (d.fix !== undefined && !d.fixSay) ctx.addIssue({ code: 'custom', path: ['fixSay'], message: '`fixSay` is required when `fix` is set' });
      if (d.footer !== undefined && !d.footerSay) ctx.addIssue({ code: 'custom', path: ['footerSay'], message: '`footerSay` is required when `footer` is set' });
    }
    d.rows.forEach((row, r) => {
      if (row.cells.length !== d.columns.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['rows', r, 'cells'],
          message: `row has ${row.cells.length} cells but there are ${d.columns.length} columns`,
        });
      }
      checkIndex(ctx, row.markCell, d.columns.length, ['rows', r, 'markCell'], 'markCell');
    });
  });

const TimeCompareDiagramSchema = z.strictObject({
  type: z.literal('time-compare'),
  filledByExtra,
  key: diagramKey,
  animation,
  narration,
  rows: z
    .array(
      z.strictObject({
        input: nonEmptyString,
        iterations: nonEmptyString,
        time: nonEmptyString,
        seconds: z.number().positive(),
        approach: nonEmptyString.optional(),
        source: z.number().int().positive().optional(),
        ladder: z.array(nonEmptyString).min(1).optional(),
        say: nonEmptyString.optional(),
      }),
    )
    .min(1),
  footnote: nonEmptyString.optional(),
})
  .superRefine((d, ctx) => {
    if (d.narration) return;
    d.rows.forEach((r, i) => {
      if (!r.say) ctx.addIssue({ code: 'custom', path: ['rows', i, 'say'], message: 'no silent frames: this row needs a `say`' });
    });
  });

const AlgoRaceDiagramSchema = z.strictObject({
  type: z.literal('algo-race'),
  filledByExtra,
  key: diagramKey,
  defaultN: z.number().int().positive(),
  animateUpTo: z.number().int().positive(),
  maxExponent: z.number().int().positive(),
});

// ---------- graph-fire and syllabus ----------

const coordinate = z.number().min(0).max(100);

const GraphFireDiagramSchema = z
  .strictObject({
    type: z.literal('graph-fire'),
    filledByExtra,
    key: diagramKey,
    animation,
    narration,
    nodes: z.array(z.strictObject({ id: nonEmptyString, x: coordinate, y: coordinate })).min(1),
    edges: z.array(z.strictObject({ from: nonEmptyString, to: nonEmptyString, w: z.number().positive() })),
    source: nonEmptyString,
    mode: z.enum(['fire', 'steps', 'distances']),
    edgeLabelSuffix: z.string().optional(),
    labels: z.record(z.string(), nonEmptyString).optional(),
    labelPrefix: z.string().optional(),
    sourceLabel: nonEmptyString.optional(),
    showLegend: z.boolean().optional(),
    showTable: z.boolean().optional(),
    focusNode: nonEmptyString.optional(),
    interactiveSource: z.boolean().optional(),
  })
  .superRefine((d, ctx) => {
    const ids = new Set<string>();
    d.nodes.forEach((node, i) => {
      if (ids.has(node.id)) {
        ctx.addIssue({ code: 'custom', path: ['nodes', i, 'id'], message: `duplicate node id "${node.id}"` });
      }
      ids.add(node.id);
    });
    const known = (id: string, path: (string | number)[], what: string) => {
      if (!ids.has(id)) ctx.addIssue({ code: 'custom', path, message: `${what} "${id}" is not a node id` });
    };
    d.edges.forEach((edge, i) => {
      known(edge.from, ['edges', i, 'from'], 'edge end');
      known(edge.to, ['edges', i, 'to'], 'edge end');
    });
    known(d.source, ['source'], 'source');
    if (d.focusNode !== undefined) known(d.focusNode, ['focusNode'], 'focusNode');
    for (const key of Object.keys(d.labels ?? {})) known(key, ['labels', key], 'labels key');
    if (d.edges.every((e) => ids.has(e.from) && ids.has(e.to)) && !isConnected(d.nodes, d.edges)) {
      ctx.addIssue({ code: 'custom', path: ['edges'], message: 'the graph is not connected: some bunk can never be reached' });
    }
  });

/** Checked at lesson level against `lesson.datasets` (dataset, focusModule, lessonLinks). */
const SyllabusDiagramSchema = z.strictObject({
  type: z.literal('syllabus'),
  filledByExtra,
  key: diagramKey,
  dataset: nonEmptyString,
  focusModule: nonEmptyString.optional(),
  search: z.boolean().optional(),
  lessonLinks: z.array(z.strictObject({ class: nonEmptyString, lessonId: nonEmptyString })).min(1).optional(),
});

/** The shape a dataset must have when a `syllabus` diagram uses it. */
export const SyllabusDatasetSchema = z.strictObject({
  modules: z
    .array(
      z.strictObject({
        name: nonEmptyString,
        page: z.number().int().positive(),
        classes: z
          .array(
            z.strictObject({
              name: nonEmptyString,
              page: z.number().int().positive(),
              subtopics: z.array(nonEmptyString),
            }),
          )
          .min(1),
      }),
    )
    .min(1),
});

// ---------- Class 3 ----------

const EnvCompareDiagramSchema = z
  .strictObject({
    type: z.literal('env-compare'),
    filledByExtra,
    key: diagramKey,
    animation,
    narration,
    columns: z.array(z.strictObject({ name: nonEmptyString })).min(1),
    rows: z
      .array(
        z.strictObject({
          cells: z.array(
            z.strictObject({ time: nonEmptyString, env: nonEmptyString.optional(), change: nonEmptyString.optional() }),
          ),
          say: nonEmptyString,
        }),
      )
      .min(1),
  })
  .superRefine((d, ctx) => {
    d.rows.forEach((row, r) => {
      if (row.cells.length !== d.columns.length) {
        ctx.addIssue({ code: 'custom', path: ['rows', r, 'cells'], message: `row has ${row.cells.length} cells but there are ${d.columns.length} columns` });
      }
    });
  });

const PowerLadderDiagramSchema = z
  .strictObject({
    type: z.literal('power-ladder'),
    filledByExtra,
    key: diagramKey,
    animation,
    narration,
    base: z.number().int().min(2),
    target: z.number().gt(1),
  })
  .superRefine((d, ctx) => {
    const frames = ladderPowers(d.base, d.target).length;
    if (frames > 40) ctx.addIssue({ code: 'custom', path: ['target'], message: `the ladder would need ${frames} frames (at most 40)` });
  });

const PairSumDiagramSchema = z
  .strictObject({
    type: z.literal('pair-sum'),
    filledByExtra,
    key: diagramKey,
    animation,
    narration,
    // "N", or an integer ≥ 7 so the two ends and the "…" middle do not overlap
    n: z.union([z.literal('N'), z.number().int().min(7)]),
    show: z.number().int().min(1).max(3).optional(),
  });

const loopValue = z.union([z.number().int(), nonEmptyString]);

const LoopSchema: z.ZodType<Loop> = z.lazy(() =>
  z.strictObject({
    var: nonEmptyString,
    kind: z.enum(['for', 'while']).optional(),
    start: loopValue,
    cond: z.enum(['<', '<=', '>', '>=']),
    bound: loopValue,
    update: z.enum(['++', '--', '*2', '/2']),
    body: LoopSchema.optional(),
    declaredOutside: z.boolean().optional(),
    label: nonEmptyString.optional(),
  }),
);

// The notes' "# Outer loop / # Inner loop / # Total" slots; answers from the notes need their page.
const loopSummary = z
  .strictObject({
    outer: nonEmptyString.optional(),
    inner: nonEmptyString.optional(),
    total: nonEmptyString.optional(),
    source: z.enum(['notes', 'extra']).optional(),
    page: z.number().int().positive().optional(),
  })
  .refine((x) => x.source !== 'notes' || x.page !== undefined, { message: 'a summary from the notes needs its `page`', path: ['page'] });

// A sample input: a number, text, true / false, or an array (2D: an array of arrays).
const argValue = z.union([z.number(), z.string(), z.boolean(), z.array(z.number()), z.array(z.array(z.number()))]);
const argRecord = z.record(z.string(), argValue);

// A formula in N (src/lib/mathExpr.ts): it must parse.
const mathExpr = nonEmptyString.superRefine((text, ctx) => {
  try {
    parseMath(text);
  } catch (e) {
    ctx.addIssue({ code: 'custom', message: (e as Error).message });
  }
});
const colorName = z.enum(['green', 'red', 'blue', 'purple']);
const growthFunctions = z.array(z.strictObject({ label: nonEmptyString, expr: mathExpr, color: colorName.optional() })).min(2).max(3);
const termList = z.array(z.strictObject({ label: nonEmptyString, expr: mathExpr })).min(2);

const GrowthChartDiagramSchema = z
  .strictObject({
    type: z.literal('growth-chart'),
    filledByExtra,
    key: diagramKey,
    animation,
    narration,
    functions: growthFunctions.optional(),
    variants: z.array(z.strictObject({ name: nonEmptyString, functions: growthFunctions, note: nonEmptyString.optional() })).min(1).optional(),
    xMin: z.number().optional(),
    xMax: z.number(),
    scale: z.enum(['linear', 'log']).optional(),
    crossover: z.boolean().optional(),
    regions: z.boolean().optional(),
    probes: z.array(z.number()).optional(),
    interactive: z.boolean().optional(),
  })
  .superRefine((d, ctx) => {
    if ((d.functions === undefined) === (d.variants === undefined)) {
      ctx.addIssue({ code: 'custom', path: ['functions'], message: 'use exactly one of `functions` / `variants`' });
    }
    const xMin = d.xMin ?? 1;
    if (!(d.xMax > xMin)) ctx.addIssue({ code: 'custom', path: ['xMax'], message: `xMax (${d.xMax}) must be bigger than xMin (${xMin})` });
    if (d.scale === 'log' && !(xMin > 0)) ctx.addIssue({ code: 'custom', path: ['xMin'], message: 'a log scale needs xMin > 0' });
    (d.probes ?? []).forEach((p, k) => {
      if (p < xMin || p > d.xMax) ctx.addIssue({ code: 'custom', path: ['probes', k], message: `probe ${p} is outside [${xMin}, ${d.xMax}]` });
    });
  });

const OrderLadderDiagramSchema = z
  .strictObject({
    type: z.literal('order-ladder'),
    filledByExtra,
    key: diagramKey,
    animation,
    narration,
    terms: termList,
    n: z.number().int().positive(),
    expand: z.array(z.strictObject({ term: z.number().int().nonnegative(), text: nonEmptyString })).optional(),
    interactive: z.boolean().optional(),
  })
  .superRefine((d, ctx) => {
    (d.expand ?? []).forEach((e, k) => {
      if (e.term >= d.terms.length) ctx.addIssue({ code: 'custom', path: ['expand', k, 'term'], message: `there is no term ${e.term} (${d.terms.length} terms)` });
    });
  });

const TermShareDiagramSchema = z.strictObject({
  type: z.literal('term-share'),
  filledByExtra,
  key: diagramKey,
  animation,
  narration,
  terms: termList,
  ns: z.array(z.number().positive()).min(1),
  interactive: z.boolean().optional(),
});

const SpaceTallyDiagramSchema = z
  .strictObject({
    type: z.literal('space-tally'),
    filledByExtra,
    key: diagramKey,
    animation,
    narration,
    n: z.number().int().positive(),
    items: z
      .array(z.strictObject({ line: lineNumber, decl: nonEmptyString, bytes: mathExpr, kind: z.enum(['input', 'output', 'aux']), say: nonEmptyString.optional() }))
      .min(1),
    aux: z.strictObject({ expr: mathExpr, text: nonEmptyString, bigO: nonEmptyString }),
    total: z.strictObject({ expr: mathExpr, text: nonEmptyString, bigO: nonEmptyString }).optional(),
  })
  .superRefine((d, ctx) => {
    if (ctx.issues.length) return;
    for (const message of spaceSumErrors(d)) ctx.addIssue({ code: 'custom', path: [message.startsWith('all') ? 'total' : 'aux', 'expr'], message });
  });

const TleCheckDiagramSchema = z.strictObject({
  type: z.literal('tle-check'),
  filledByExtra,
  key: diagramKey,
  animation,
  narration,
  n: z.number().positive(),
  exprs: z.array(z.strictObject({ label: nonEmptyString, expr: mathExpr })).min(1),
  interactive: z.boolean().optional(),
});

const IoBoxDiagramSchema = z.strictObject({
  type: z.literal('io-box'),
  filledByExtra,
  key: diagramKey,
  left: nonEmptyString,
  right: nonEmptyString,
  middle: z.array(nonEmptyString).min(1),
  title: nonEmptyString.optional(),
});

// Runs the step's code with the playground interpreter (docs/LESSON_FORMAT.md, "code-run").
const CodeRunDiagramSchema = z.strictObject({
  type: z.literal('code-run'),
  filledByExtra,
  key: diagramKey,
  animation,
  args: argRecord.optional(),
  scenarios: z.array(z.strictObject({ label: nonEmptyString, args: argRecord, say: nonEmptyString.optional() })).min(1).optional(),
  runAs: nonEmptyString.optional(),
  runAsNote: nonEmptyString.optional(),
  view: z.enum(['iterations', 'trace']).optional(),
  summary: loopSummary.refine((x) => x.source !== undefined, { message: 'a code-run summary says where it comes from (`source`)', path: ['source'] }).optional(),
  infinite: z.boolean().optional(),
  // whole programs, input, expected results, call-stack boxes (docs/LESSON_FORMAT.md, Class 6.5)
  entry: nonEmptyString.optional(),
  stdin: z.string().optional(),
  callStack: z.literal('boxes').optional(),
  expectOutput: z.string().optional(),
  expectError: z.strictObject({ line: z.number().int().positive(), text: nonEmptyString }).optional(),
  outputBefore: z.string().optional(),
  expectWarning: z.strictObject({ line: z.number().int().positive(), text: nonEmptyString }).optional(),
  expectReturn: z.union([z.number(), z.boolean()]).optional(),
});

const LoopRunDiagramSchema = z
  .strictObject({
    type: z.literal('loop-run'),
    filledByExtra,
    key: diagramKey,
    animation,
    narration,
    n: z.number().int().nonnegative(),
    m: z.number().int().nonnegative().optional(),
    loops: z.array(LoopSchema).min(1),
    compress: z.number().int().min(6).optional(),
    // per loop variable { check, update?, body? }, and `end`: lines of step.code (checked at step level)
    codeSync: z
      .record(z.string(), z.union([lineNumber, z.strictObject({ check: lineNumber, update: lineNumber.optional(), body: lineNumber.optional() })]))
      .optional(),
    summary: loopSummary.optional(),
  })
  .superRefine((d, ctx) => {
    // Names: N, M, or the variable of an enclosing loop. `declaredOutside` only on inner loops.
    let usesM = false;
    const check = (loop: Loop, path: (string | number)[], outer: string[], isInner: boolean) => {
      for (const key of ['start', 'bound'] as const) {
        const v = loop[key];
        if (typeof v !== 'string') continue;
        if (v === 'M') usesM = true;
        if (v !== 'N' && v !== 'M' && !outer.includes(v)) {
          ctx.addIssue({ code: 'custom', path: [...path, key], message: `"${v}" is not N, M or an enclosing loop's variable` });
        }
      }
      if (loop.declaredOutside && !isInner) {
        ctx.addIssue({ code: 'custom', path: [...path, 'declaredOutside'], message: '`declaredOutside` is only for inner loops' });
      }
      if (loop.body) check(loop.body, [...path, 'body'], [...outer, loop.var], true);
    };
    d.loops.forEach((loop, i) => check(loop, ['loops', i], [], false));
    if (usesM && d.m === undefined) ctx.addIssue({ code: 'custom', path: ['m'], message: 'M is used, so `m` (its sample value) is required' });
    // codeSync keys: `end` (a line) or a loop variable ({ check, … })
    const vars = new Set<string>();
    const collect = (l: Loop) => {
      vars.add(l.var);
      if (l.body) collect(l.body);
    };
    d.loops.forEach(collect);
    for (const [key, value] of Object.entries(d.codeSync ?? {})) {
      const ok = key === 'end' ? typeof value === 'number' : vars.has(key) && typeof value === 'object';
      if (!ok) ctx.addIssue({ code: 'custom', path: ['codeSync', key], message: key === 'end' ? '`end` must be a line number' : `"${key}" is not a loop variable` });
    }
    // The simulated run (with the sample N) must end, or be detected as infinite.
    if (!ctx.issues.length || !usesM || d.m !== undefined) {
      try {
        const run = simulateLoops(d);
        if (run.tooLong) ctx.addIssue({ code: 'custom', path: ['n'], message: `with N = ${d.n} a loop runs more than ${MAX_ITERATIONS} times` });
      } catch (error) {
        ctx.addIssue({ code: 'custom', path: ['loops'], message: error instanceof Error ? error.message : String(error) });
      }
    }
  });

const KnownDiagramSchema = z.discriminatedUnion('type', [
  AgendaDiagramSchema,
  PollDiagramSchema,
  FactorColumnsDiagramSchema,
  NumberLineDiagramSchema,
  ModuleMapDiagramSchema,
  TimelineDiagramSchema,
  CardSortDiagramSchema,
  GroupingDiagramSchema,
  StackDiagramSchema,
  DerivationDiagramSchema,
  FactorScanDiagramSchema,
  FactorPairsDiagramSchema,
  TraceTableDiagramSchema,
  TimeCompareDiagramSchema,
  AlgoRaceDiagramSchema,
  GraphFireDiagramSchema,
  SyllabusDiagramSchema,
  EnvCompareDiagramSchema,
  PowerLadderDiagramSchema,
  PairSumDiagramSchema,
  LoopRunDiagramSchema,
  CodeRunDiagramSchema,
  GrowthChartDiagramSchema,
  OrderLadderDiagramSchema,
  TermShareDiagramSchema,
  SpaceTallyDiagramSchema,
  TleCheckDiagramSchema,
  IoBoxDiagramSchema,
]);

export const KNOWN_DIAGRAM_TYPES: readonly KnownDiagramType[] = [
  'agenda',
  'poll',
  'factor-columns',
  'number-line',
  'module-map',
  'timeline',
  'card-sort',
  'grouping',
  'stack',
  'derivation',
  'factor-scan',
  'factor-pairs',
  'trace-table',
  'time-compare',
  'algo-race',
  'graph-fire',
  'syllabus',
  'env-compare',
  'power-ladder',
  'pair-sum',
  'loop-run',
  'code-run',
  'growth-chart',
  'order-ladder',
  'term-share',
  'space-tally',
  'tle-check',
  'io-box',
];

function isKnownDiagramType(type: string): type is KnownDiagramType {
  return (KNOWN_DIAGRAM_TYPES as readonly string[]).includes(type);
}

/**
 * A known diagram type is checked strictly. An unknown type does NOT fail the lesson:
 * it becomes `{ type: 'unsupported', originalType }` so the app can draw a visible
 * placeholder (CLAUDE.md). `npm run check:lessons` reports it as a warning.
 */
const DiagramSchema = z
  .looseObject({ type: nonEmptyString, filledByExtra })
  .transform((d, ctx): Diagram => {
    if (!isKnownDiagramType(d.type)) {
      return { type: 'unsupported', originalType: d.type, filledByExtra: d.filledByExtra };
    }
    const parsed = KnownDiagramSchema.safeParse(d);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message });
      }
      return z.NEVER;
    }
    return parsed.data;
  });

// ---------- step, section, practice, lesson ----------

// "What it should be" (docs/COMPLEXITY.md): the target complexity of a code step.
const ComplexityTargetSchema = z.strictObject({
  // Big-O text, or INFINITE for code that is meant never to end (docs/COMPLEXITY.md golden convention)
  value: nonEmptyString.regex(/^(O\(.+\)|INFINITE)$/, 'a target value is Big-O text like "O(√N)" (or INFINITE)'),
  source: z.enum(['notes', 'extra']),
  page: z.number().int().positive().optional(),
  basis: nonEmptyString.optional(),
});

const ArgValueSchema = argValue;

// How to test a student's version of this step's code (docs/COMPLEXITY.md, "correctness").
const ProblemSchema = z.strictObject({
  reference: nonEmptyString.optional(),
  constraints: z.record(z.string(), z.tuple([z.number(), z.number()])).optional(),
  edgeCases: z.array(z.record(z.string(), ArgValueSchema)).optional(),
  tests: z.array(z.strictObject({ args: z.record(z.string(), ArgValueSchema), expect: ArgValueSchema.optional(), expectOutput: z.string().optional() })).optional(),
  inputs: z.record(z.string(), z.array(nonEmptyString).min(1)).optional(),
  stdin: z.string().optional(),
  expectOutput: z.string().optional(),
});

const StepSchema = z
  .strictObject({
  id: nonEmptyString,
  title: nonEmptyString,
  intro: nonEmptyString.max(160, 'intro is one sentence of at most 160 characters').optional(),
  tag: nonEmptyString,
  source: z.strictObject({
    page: z.number().int().positive(),
    note: nonEmptyString.optional(),
  }),
  // Empty if and only if extraOnly (checked below).
  notes: z.array(z.string()),
  // a string, or { text, kind } (docs/UI_V2_4.md section 5): kind picks the callout card
  extra: z.array(z.union([z.string(), z.object({ text: z.string(), kind: z.enum(['picture', 'remember', 'watch', 'cpp', 'extra']) }).strict()])).min(1).optional(),
  answer: z.array(z.string()).min(1).optional(),
  extraOnly: z.boolean().optional(),
  reviewFlag: nonEmptyString.optional(),
  interaction: InteractionSchema.optional(),
  code: z
    .strictObject({
      language: nonEmptyString,
      content: z.string(),
      source: nonEmptyString.optional(),
    })
    .optional(),
  diagram: DiagramSchema,
  complexity: z.strictObject({ time: ComplexityTargetSchema, space: ComplexityTargetSchema }).optional(),
  problem: ProblemSchema.optional(),
})
  .superRefine((step, ctx) => {
    // complexity / problem: only on steps with code; a "notes" target says which page.
    for (const key of ['complexity', 'problem'] as const) {
      if (step[key] !== undefined && !step.code) {
        ctx.addIssue({ code: 'custom', path: [key], message: `\`${key}\` is only allowed on steps that have \`code\`` });
      }
    }
    for (const [param, range] of Object.entries(step.problem?.constraints ?? {})) {
      if (range[0] > range[1]) ctx.addIssue({ code: 'custom', path: ['problem', 'constraints', param], message: 'min is larger than max' });
    }
    if (step.extraOnly === true && step.notes.length > 0) {
      ctx.addIssue({ code: 'custom', path: ['notes'], message: '`notes` must be [] when `extraOnly` is true' });
    }
    if (step.extraOnly !== true && step.notes.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['notes'], message: '`notes` must have at least 1 line (or set `extraOnly`)' });
    }

    const diagram = step.diagram;

    // `narration` (override): exactly one string per frame.
    if ('narration' in diagram && diagram.narration) {
      const frames = frameCount(diagram, step);
      if (frames === null) {
        ctx.addIssue({ code: 'custom', path: ['diagram', 'narration'], message: 'this diagram is not animated, so it cannot have `narration`' });
      } else if (diagram.narration.length !== frames) {
        ctx.addIssue({ code: 'custom', path: ['diagram', 'narration'], message: `narration has ${diagram.narration.length} entries but the diagram has ${frames} frames` });
      }
    }

    // loop-run codeSync: needs the step's code, and every line number must exist in it.
    // answer: only behind a "Guess first" question.
    if (step.answer && step.interaction?.type !== 'predict') {
      ctx.addIssue({ code: 'custom', path: ['answer'], message: 'a step with `answer` must have a `predict` interaction' });
    }

    // code-run: needs the step's code; the args are parameters of the code's entry function.
    if (diagram.type === 'code-run') {
      const isMain = diagram.entry === 'main';
      if (isMain && (diagram.args !== undefined || diagram.scenarios !== undefined)) {
        ctx.addIssue({ code: 'custom', path: ['diagram', 'entry'], message: '`entry: "main"` runs the whole program: no `args` / `scenarios`' });
      } else if (!isMain && (diagram.args === undefined) === (diagram.scenarios === undefined)) {
        ctx.addIssue({ code: 'custom', path: ['diagram', 'args'], message: 'use exactly one of `args` / `scenarios`' });
      }
      if (diagram.callStack && diagram.view !== 'trace') ctx.addIssue({ code: 'custom', path: ['diagram', 'callStack'], message: '`callStack` only with `view: "trace"`' });
      if (diagram.expectError && diagram.expectOutput !== undefined && diagram.runAs === undefined && diagram.outputBefore === undefined) {
        ctx.addIssue({ code: 'custom', path: ['diagram', 'expectOutput'], message: '`expectError` and `expectOutput` together need `runAs` (output of the runnable copy) or `outputBefore`' });
      }
      if (diagram.outputBefore !== undefined && !diagram.expectError) ctx.addIssue({ code: 'custom', path: ['diagram', 'outputBefore'], message: '`outputBefore` goes with a runtime `expectError`' });
      if (step.code) {
        const lineCount = step.code.content.split('\n').length;
        for (const key of ['expectError', 'expectWarning'] as const) {
          const l = diagram[key]?.line;
          if (l !== undefined && l > lineCount) ctx.addIssue({ code: 'custom', path: ['diagram', key, 'line'], message: `line ${l} is past the end of the code (${lineCount} lines)` });
        }
      }
      if (!step.code) {
        ctx.addIssue({ code: 'custom', path: ['diagram'], message: '`code-run` needs the step to have `code`' });
      } else {
        const source = diagram.runAs ?? step.code.content;
        try {
          const program = parseSource(source, langOfTag(step.code.language));
          if (isMain && !program.functions.some((f) => f.name === 'main')) ctx.addIssue({ code: 'custom', path: ['diagram', 'entry'], message: '`entry: "main"` but the code has no main' });
          if (diagram.entry && !isMain && !program.functions.some((f) => f.name === diagram.entry)) ctx.addIssue({ code: 'custom', path: ['diagram', 'entry'], message: `there is no function \`${diagram.entry}\`` });
          const entry = diagram.entry ?? defaultEntry(program);
          const params = program.functions.find((f) => f.name === entry)?.params.map((p) => p.name) ?? [];
          const sets: [(string | number)[], Record<string, unknown>][] = diagram.scenarios
            ? diagram.scenarios.map((s, k) => [['diagram', 'scenarios', k, 'args'], s.args])
            : [[['diagram', 'args'], diagram.args ?? {}]];
          for (const [path, args] of sets) {
            for (const name of Object.keys(args)) {
              if (!params.includes(name)) {
                ctx.addIssue({ code: 'custom', path: [...path, name], message: `"${name}" is not a parameter of \`${entry ?? '?'}\`` });
              }
            }
          }
        } catch (e) {
          ctx.addIssue({ code: 'custom', path: ['diagram', diagram.runAs ? 'runAs' : 'type'], message: `the code doesn't parse: ${(e as Error).message}${diagram.runAs ? '' : ' (add a runnable `runAs`)'}` });
        }
      }
    }

    // space-tally: highlights lines of the step's code
    if (diagram.type === 'space-tally') {
      if (!step.code) ctx.addIssue({ code: 'custom', path: ['diagram'], message: '`space-tally` needs the step to have `code`' });
      else {
        const lineCount = step.code.content.split('\n').length;
        diagram.items.forEach((item, k) => {
          if (item.line > lineCount) ctx.addIssue({ code: 'custom', path: ['diagram', 'items', k, 'line'], message: `line ${item.line} is past the end of the code (${lineCount} lines)` });
        });
      }
    }

    if (diagram.type === 'loop-run' && diagram.codeSync) {
      if (!step.code) {
        ctx.addIssue({ code: 'custom', path: ['diagram', 'codeSync'], message: '`codeSync` needs the step to have `code`' });
      } else {
        const lineCount = step.code.content.split('\n').length;
        for (const [key, value] of Object.entries(diagram.codeSync)) {
          const lines = typeof value === 'number' ? [value] : [value.check, value.update, value.body];
          for (const line of lines) {
            if (line !== undefined && line > lineCount) {
              ctx.addIssue({ code: 'custom', path: ['diagram', 'codeSync', key], message: `line ${line} is past the end of the code (${lineCount} lines)` });
            }
          }
        }
      }
    }

    // factor-scan codeSync: needs the step's code, and every line number must exist in it.
    if (diagram.type === 'factor-scan' && diagram.codeSync) {
      if (!step.code) {
        ctx.addIssue({
          code: 'custom',
          path: ['diagram', 'codeSync'],
          message: '`codeSync` needs the step to have `code`',
        });
      } else {
        const lineCount = step.code.content.split('\n').length;
        for (const [key, line] of Object.entries(diagram.codeSync)) {
          if (line !== undefined && line > lineCount) {
            ctx.addIssue({
              code: 'custom',
              path: ['diagram', 'codeSync', key],
              message: `line ${line} is past the end of the code (${lineCount} lines)`,
            });
          }
        }
      }
    }
  });

const SectionSchema = z.strictObject({
  goal: GoalSchema.optional(),
  glossary: GlossarySchema.optional(),
  id: nonEmptyString,
  title: nonEmptyString,
  steps: z.array(StepSchema).min(1),
});

const PracticeSchema = z.strictObject({
  label: nonEmptyString,
  note: nonEmptyString,
  questions: z
    .array(
      z.strictObject({
        level: z.enum(['easy', 'medium', 'hard', 'thinking']),
        q: nonEmptyString,
        answer: nonEmptyString,
      }),
    )
    .min(1),
  // Part 31: real problems to solve, with their links (docs/LESSON_FORMAT.md "Practice")
  problems: z
    .array(
      z.strictObject({
        name: nonEmptyString,
        url: z.string().regex(/^https:\/\/[^\s]+$/, 'a problem link must be an https:// URL'),
        type: z.enum(['classwork', 'homework']),
        difficulty: z.enum(['easy', 'medium', 'hard']),
        platform: z.enum(['gfg', 'leetcode', 'interviewbit', 'hackerrank']),
      }),
    )
    .min(1)
    .optional(),
});

export const LessonSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    id: nonEmptyString,
    // a whole number, or a half for a homework class between two classes (3.5)
    classNumber: z.number().nonnegative().refine((n) => Number.isInteger(n * 2), 'classNumber is a whole number or a half (like 3.5)'),
    title: nonEmptyString,
    source: z.strictObject({
      file: nonEmptyString,
      pages: z.number().int().positive(),
      language: nonEmptyString,
    }),
    conventions: z.record(z.string(), z.string()).optional(),
    sections: z.array(SectionSchema).min(1),
    practice: PracticeSchema.optional(),
    datasets: z.record(z.string(), z.unknown()).optional(),
    // the course roadmap from the notes, for the home page, when it is not a step of the lesson
    roadmap: z.strictObject({ page: z.number().int().positive(), diagram: ModuleMapDiagramSchema }).optional(),
  })
  .superRefine((lesson, ctx) => {
    // Section ids are unique.
    const sectionIds = new Set<string>();
    lesson.sections.forEach((section, si) => {
      if (sectionIds.has(section.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['sections', si, 'id'],
          message: `duplicate section id "${section.id}"`,
        });
      }
      sectionIds.add(section.id);
    });

    // Step ids are unique (across the whole lesson).
    const stepIds = new Set<string>();
    lesson.sections.forEach((section, si) =>
      section.steps.forEach((step, ti) => {
        if (stepIds.has(step.id)) {
          ctx.addIssue({
            code: 'custom',
            path: ['sections', si, 'steps', ti, 'id'],
            message: `duplicate step id "${step.id}"`,
          });
        }
        stepIds.add(step.id);
      }),
    );

    lesson.sections.forEach((section, si) =>
      section.steps.forEach((step, ti) => {
        const stepPath = ['sections', si, 'steps', ti];

        // source.page is between 1 and lesson.source.pages.
        if (step.source.page > lesson.source.pages) {
          ctx.addIssue({
            code: 'custom',
            path: [...stepPath, 'source', 'page'],
            message: `page ${step.source.page} is outside the notes (they have ${lesson.source.pages} pages)`,
          });
        }

        // syllabus: the dataset exists and has the syllabus shape; focusModule and lessonLinks
        // name modules / classes that are in it.
        const diagram = step.diagram;
        if (diagram.type === 'syllabus') {
          const dataPath = [...stepPath, 'diagram', 'dataset'];
          const raw = lesson.datasets?.[diagram.dataset];
          if (raw === undefined) {
            ctx.addIssue({ code: 'custom', path: dataPath, message: `no dataset named "${diagram.dataset}" in lesson.datasets` });
          } else {
            const parsed = SyllabusDatasetSchema.safeParse(raw);
            if (!parsed.success) {
              for (const issue of parsed.error.issues) {
                ctx.addIssue({ code: 'custom', path: ['datasets', diagram.dataset, ...issue.path], message: issue.message });
              }
            } else {
              const data: SyllabusDataset = parsed.data;
              data.modules.forEach((module, mi) =>
                module.classes.forEach((cls, ci) => {
                  for (const [what, page] of [['module', module.page], ['class', cls.page]] as const) {
                    if (page > lesson.source.pages) {
                      ctx.addIssue({
                        code: 'custom',
                        path: ['datasets', diagram.dataset, 'modules', mi, ...(what === 'class' ? ['classes', ci] : []), 'page'],
                        message: `page ${page} is outside the notes (they have ${lesson.source.pages} pages)`,
                      });
                    }
                  }
                }),
              );
              if (diagram.focusModule !== undefined && !data.modules.some((m) => m.name === diagram.focusModule)) {
                ctx.addIssue({ code: 'custom', path: [...stepPath, 'diagram', 'focusModule'], message: `no module named "${diagram.focusModule}" in dataset "${diagram.dataset}"` });
              }
              const classNames = new Set(data.modules.flatMap((m) => m.classes.map((c) => c.name)));
              diagram.lessonLinks?.forEach((link, li) => {
                if (!classNames.has(link.class)) {
                  ctx.addIssue({ code: 'custom', path: [...stepPath, 'diagram', 'lessonLinks', li, 'class'], message: `no class named "${link.class}" in dataset "${diagram.dataset}"` });
                }
              });
            }
          }
        }

        // Interactions refer to existing step ids.
        const interaction = step.interaction;
        if (interaction?.type === 'poll' && !stepIds.has(interaction.revealAnswerAtStep)) {
          ctx.addIssue({
            code: 'custom',
            path: [...stepPath, 'interaction', 'revealAnswerAtStep'],
            message: `no step has id "${interaction.revealAnswerAtStep}"`,
          });
        }
        if (interaction?.type === 'poll-reveal' && !stepIds.has(interaction.pollStep)) {
          ctx.addIssue({
            code: 'custom',
            path: [...stepPath, 'interaction', 'pollStep'],
            message: `no step has id "${interaction.pollStep}"`,
          });
        }
      }),
    );
  });

// Compile-time guard: if the schema and src/types/lesson.ts drift apart, `npm run build` fails here.
type SchemaLesson = z.output<typeof LessonSchema>;
const schemaMatchesTypes: [SchemaLesson] extends [Lesson]
  ? [Lesson] extends [SchemaLesson]
    ? true
    : false
  : false = true;
void schemaMatchesTypes;

// ---------- validating one file ----------

export type LessonValidationResult =
  | { ok: true; lesson: Lesson; warnings: string[] }
  | { ok: false; errors: string[] };

/** Turns a zod path like ['sections', 1, 'steps', 3, 'source', 'page'] into "sections[1].steps[3].source.page". */
function formatPath(path: readonly PropertyKey[]): string {
  let out = '';
  for (const key of path) {
    if (typeof key === 'number') out += `[${key}]`;
    else out += out === '' ? String(key) : `.${String(key)}`;
  }
  return out === '' ? '(top level)' : out;
}

/** If the path points inside a step, returns that step's id from the raw data, so errors name the step. */
function stepIdAt(data: unknown, path: readonly PropertyKey[]): string | undefined {
  const [s, si, t, ti] = path;
  if (s !== 'sections' || t !== 'steps' || typeof si !== 'number' || typeof ti !== 'number') {
    return undefined;
  }
  const raw = data as { sections?: { steps?: { id?: unknown }[] }[] } | null;
  const id = raw?.sections?.[si]?.steps?.[ti]?.id;
  return typeof id === 'string' ? id : undefined;
}

/**
 * Validates the parsed JSON of one lesson file.
 * @param fileId the file name without ".json" (e.g. "class-00"); the lesson `id` must equal it.
 */
export function validateLessonData(fileId: string, data: unknown): LessonValidationResult {
  const result = LessonSchema.safeParse(data);
  if (!result.success) {
    const errors = result.error.issues.map((issue) => {
      const stepId = stepIdAt(data, issue.path);
      const where = formatPath(issue.path) + (stepId ? ` (step "${stepId}")` : '');
      return `${where}: ${issue.message}`;
    });
    return { ok: false, errors };
  }

  const lesson = result.data;
  if (lesson.id !== fileId) {
    return {
      ok: false,
      errors: [`id: lesson id "${lesson.id}" must equal the file name "${fileId}"`],
    };
  }

  const warnings: string[] = [];
  lesson.sections.forEach((section, si) =>
    section.steps.forEach((step, ti) => {
      if (step.diagram.type === 'unsupported') {
        warnings.push(
          `sections[${si}].steps[${ti}].diagram.type (step "${step.id}"): unknown diagram type "${step.diagram.originalType}"; the app will show a placeholder`,
        );
      }
    }),
  );

  return { ok: true, lesson: addLessonContext(lesson), warnings };
}
