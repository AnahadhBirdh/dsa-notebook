// Chapters for the account pages (DESIGN-SPEC.md 3.1): the memory map groups the sheet's problems
// by chapter, and the route map draws one station per chapter on two lines (Prev Sem, This Sem).
// A chapter comes from the class title on the problem sheet ("Class 20 : 2D Mat 2" → "2D Matrix").
import type { BatchId, PracticeClass } from '../types/registry';

export interface Chapter {
  id: string;
  name: string;
  line: BatchId;
}

/** In course order. The first rule that matches a class title wins. */
const RULES: readonly [RegExp, Chapter][] = [
  [/loops?/i, { id: 'loops', name: 'Loops', line: 'prev' }],
  [/2d\s*mat/i, { id: '2d-matrix', name: '2D Matrix', line: 'prev' }],
  [/array/i, { id: 'arrays', name: 'Arrays', line: 'prev' }],
  [/string/i, { id: 'strings', name: 'Strings', line: 'prev' }],
  [/carr+y\s*fo/i, { id: 'carry-forward', name: 'Carry Fwd', line: 'prev' }],
  [/prefix/i, { id: 'prefix-sum', name: 'Prefix Sum', line: 'prev' }],
  [/subarray/i, { id: 'subarrays', name: 'Subarrays', line: 'prev' }],
  [/bit/i, { id: 'bits', name: 'Bits', line: 'prev' }],
  [/math/i, { id: 'maths', name: 'Maths', line: 'prev' }],
  [/hash/i, { id: 'hashing', name: 'Hashing', line: 'prev' }],
  [/recursion/i, { id: 'recursion', name: 'Recursion', line: 'prev' }],
  [/sort/i, { id: 'sorting', name: 'Sorting', line: 'prev' }],
  [/search/i, { id: 'searching', name: 'Searching', line: 'prev' }],
  [/2\s*pointer/i, { id: '2-pointers', name: '2 Pointers', line: 'prev' }],
  [/linked\s*list/i, { id: 'linked-list', name: 'Linked List', line: 'prev' }],
  [/stack/i, { id: 'stacks', name: 'Stacks', line: 'curr' }],
  [/queue|deque/i, { id: 'queues', name: 'Queues', line: 'curr' }],
  [/bt\s*problem/i, { id: 'bt-problems', name: 'BT Problems', line: 'curr' }],
  [/bst/i, { id: 'bst', name: 'BST', line: 'curr' }],
  [/tree/i, { id: 'trees', name: 'Trees', line: 'curr' }],
  [/trie/i, { id: 'tries', name: 'Tries', line: 'curr' }],
  [/heap/i, { id: 'heaps', name: 'Heaps', line: 'curr' }],
  [/greedy/i, { id: 'greedy', name: 'Greedy', line: 'curr' }],
  [/back\s*tracking/i, { id: 'backtracking', name: 'Backtracking', line: 'curr' }],
];

const BASICS: Chapter = { id: 'basics', name: 'Basics', line: 'prev' };

/** Every chapter in course order (Basics first). */
export const CHAPTERS: readonly Chapter[] = (() => {
  const order = ['basics', 'loops', 'arrays', '2d-matrix', 'strings', 'carry-forward', 'prefix-sum', 'subarrays', 'bits', 'maths', 'hashing', 'recursion', 'sorting', 'searching', '2-pointers', 'linked-list', 'stacks', 'queues', 'trees', 'bst', 'bt-problems', 'tries', 'heaps', 'greedy', 'backtracking'];
  const all = new Map([BASICS, ...RULES.map(([, c]) => c)].map((c) => [c.id, c]));
  return order.map((id) => all.get(id) as Chapter);
})();

/** The topic part of a sheet title: "Class 20 : 2D Mat 2" → "2D Mat 2". */
function topic(title: string): string {
  const i = title.indexOf(':');
  return i >= 0 ? title.slice(i + 1) : title;
}

/** The chapter of a class on the sheet. Intro, complexity and C++ classes are "Basics". */
export function chapterOf(cls: Pick<PracticeClass, 'title' | 'batch'>): Chapter {
  const t = topic(cls.title);
  for (const [re, chapter] of RULES) if (re.test(t)) return chapter;
  return cls.batch === 'curr' ? CHAPTERS[16] as Chapter : BASICS;
}

/** The chapter a lesson belongs to, from its class number (lessons follow the prev-sem classes). */
export function lessonChapter(classNumber: number, classes: readonly PracticeClass[]): Chapter {
  const n = Math.floor(classNumber);
  const cls = classes.find((c) => c.batch === 'prev' && new RegExp(`^Class\\s*${n}\\s*:`, 'i').test(c.title));
  return cls ? chapterOf(cls) : BASICS;
}
