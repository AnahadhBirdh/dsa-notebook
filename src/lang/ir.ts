// The IR (docs/LANGUAGES.md "Architecture"): the one program form every language front end
// (src/lang/cpp, src/lang/c, later python and java) produces, and the interpreter, trace, analyzer,
// Explain my code and the Practice judge work on. Every node keeps its source line, column and text
// range, so the highlight and the narration quote the student's own code in any language.
//
// Types: int = 32-bit (wraps), ll = 64-bit (long / long long), double, bool, char (8-bit), void;
// arrays are declarators / parameters with `dims`.
// Operators carry their exact semantics, chosen by the front end (the interpreter never guesses the
// language): `div` (trunc: C / C++ / Java, floor: Python //) and `overflow` (wrap: fixed-size ints,
// none: Python's unlimited ints).

/** The languages (docs/LANGUAGES.md "Choosing the language"). */
export type LangId = 'cpp' | 'c' | 'python' | 'java';

export type TypeName = 'int' | 'll' | 'double' | 'bool' | 'char' | 'void';

/**
 * v4-stl (docs/STL_V4.md): container and pair types. A declaration, parameter or function with one
 * of these has `stl` set; its `type` is then the innermost scalar of a vector (`vector<int>` and
 * `vector<vector<int>>` → int, with `dims` on a parameter: one per vector level) or 'void' for
 * everything else (a map, a pair, a vector of pairs), so code that only knows scalars and arrays
 * never mistakes a container for a number.
 */
export type ValType = TypeName | StlType;
export type StlType =
  | { k: 'vector'; of: ValType }
  | { k: 'pair'; a: ValType; b: ValType }
  /** map: sorted by key; umap: unordered_map (hash table). */
  | { k: 'map' | 'umap'; key: ValType; val: ValType }
  | { k: 'set' | 'uset'; key: ValType }
  /** A LeetCode-style class (`Solution s;`). */
  | { k: 'class'; name: string };

export const isStl = (t: ValType | undefined | null): t is StlType => typeof t === 'object' && t !== null;

/** `vector<vector<int>>` → "vector<vector<int>>" (as C++ writes it). */
export function valTypeText(t: ValType): string {
  if (!isStl(t)) return t === 'll' ? 'long long' : t;
  switch (t.k) {
    case 'vector':
      return `vector<${valTypeText(t.of)}>`;
    case 'pair':
      return `pair<${valTypeText(t.a)}, ${valTypeText(t.b)}>`;
    case 'map':
      return `map<${valTypeText(t.key)}, ${valTypeText(t.val)}>`;
    case 'umap':
      return `unordered_map<${valTypeText(t.key)}, ${valTypeText(t.val)}>`;
    case 'set':
      return `set<${valTypeText(t.key)}>`;
    case 'uset':
      return `unordered_set<${valTypeText(t.key)}>`;
    case 'class':
      return t.name;
  }
}

/** How `/` and `%` round, and what happens past an int's range. */
export interface OpSemantics {
  div: 'trunc' | 'floor';
  overflow: 'wrap' | 'none';
}

export interface Pos {
  line: number;
  col: number;
  /** Character offsets in the source (for quoting the code). */
  start: number;
  end: number;
}

export type Expr =
  | (Pos & { kind: 'num'; value: number; isFloat: boolean; long: boolean; raw: string; char?: boolean })
  | (Pos & { kind: 'str'; value: string })
  | (Pos & { kind: 'bool'; value: boolean })
  | (Pos & { kind: 'var'; name: string })
  /** `&x`: only as an argument of scanf (where the value read goes). */
  | (Pos & { kind: 'unary'; op: '-' | '+' | '!' | '&'; arg: Expr })
  | (Pos & { kind: 'incdec'; op: '++' | '--'; prefix: boolean; target: Expr })
  | (Pos & { kind: 'binary'; op: string; left: Expr; right: Expr; sem?: OpSemantics })
  | (Pos & { kind: 'logical'; op: '&&' | '||'; left: Expr; right: Expr })
  | (Pos & { kind: 'assign'; op: string; target: Expr; value: Expr; sem?: OpSemantics })
  | (Pos & { kind: 'ternary'; cond: Expr; then: Expr; else: Expr })
  | (Pos & { kind: 'cast'; to: TypeName; arg: Expr })
  | (Pos & { kind: 'call'; name: string; args: Expr[] })
  /** v2-arrays: `a[i]` (2D: an index of an index, `d[i][j]`). v4: also `v[i]`, `m[key]`. */
  | (Pos & { kind: 'index'; array: Expr; index: Expr })
  /** v4-stl: `p.first`, `it->second` (arrow: `->`). */
  | (Pos & { kind: 'member'; obj: Expr; name: string; arrow: boolean })
  /** v4-stl: `v.push_back(x)`, `m.find(k)`, `it->first` is a member, not a method. */
  | (Pos & { kind: 'method'; obj: Expr; name: string; args: Expr[]; arrow: boolean })
  /** v4-stl: `*it`, `*min_element(…)`. */
  | (Pos & { kind: 'deref'; arg: Expr })
  /** v4-stl: a braced list `{a, b}` (return {i, j}; push_back({x, y}); f({3, 1, 2})). */
  | (Pos & { kind: 'list'; items: Expr[] })
  /** v4-stl: `vector<int>(s.begin(), s.end())`, `pair<int,int>(a, b)`, `greater<int>()`. */
  | (Pos & { kind: 'construct'; type: StlType | { k: 'greater' | 'less' }; args: Expr[] })
  /** v4-stl: a lambda `[](int a, int b) { return a > b; }` (a sort comparator). */
  | (Pos & { kind: 'lambda'; params: Param[]; body: Stmt & { kind: 'block' } });

export interface Declarator extends Pos {
  name: string;
  init: Expr | null;
  /** v2-arrays: `int a[N]` → [N]; `int a[]` → [null]; 2D → two sizes. Absent for plain variables. */
  dims?: (Expr | null)[];
  /** v2-arrays: `= {1, 2, 3}`. v4: also a container's values (items may be nested lists). */
  list?: Expr[];
  /** v4-stl: constructor arguments `vector<int> v(n, 0)`, `unordered_set<int> s(a.begin(), a.end())`. */
  ctor?: Expr[];
}

export type Stmt =
  | (Pos & { kind: 'decl'; type: TypeName; decls: Declarator[]; stl?: StlType; auto?: boolean; ref?: boolean })
  /** v4-stl: `for (int x : v)`, `for (auto& p : m)`, `for (const auto& r : grid)`. */
  | (Pos & { kind: 'foreach'; type: TypeName; stl?: StlType; auto: boolean; ref: boolean; name: string; range: Expr; body: Stmt; header: string })
  | (Pos & { kind: 'expr'; expr: Expr })
  | (Pos & { kind: 'block'; body: Stmt[] })
  | (Pos & { kind: 'if'; cond: Expr; then: Stmt; else: Stmt | null })
  | (Pos & { kind: 'for'; init: Stmt | null; cond: Expr | null; update: Expr | null; body: Stmt; header: string })
  | (Pos & { kind: 'while'; cond: Expr; body: Stmt; header: string })
  | (Pos & { kind: 'dowhile'; cond: Expr; body: Stmt; header: string })
  | (Pos & { kind: 'break' })
  | (Pos & { kind: 'continue' })
  | (Pos & { kind: 'return'; value: Expr | null })
  | (Pos & { kind: 'empty' });

export interface Param {
  type: TypeName;
  name: string;
  /** v2-arrays: `int arr[]` → [null]; `int m[][100]` → [null, 100]; `int arr[N]` → [N].
   * v4: a vector parameter has one null per vector level (`vector<vector<int>>&` → [null, null]). */
  dims?: (Expr | null)[];
  /** v4-stl: the container type, and whether it is a reference (`&`, no copy) or a copy (by value). */
  stl?: StlType;
  ref?: boolean;
}

export interface FunctionDecl extends Pos {
  /** A LeetCode method is `Solution::twoSum`. */
  name: string;
  returnType: TypeName;
  /** v4-stl: a function returning a container or a pair. */
  returnStl?: StlType;
  /** A method of a LeetCode-style class (its class name). */
  className?: string;
  params: Param[];
  body: Stmt & { kind: 'block' };
}

export interface Program {
  /** The language the source is written in (its front end made this program). */
  lang: LangId;
  source: string;
  functions: FunctionDecl[];
  /** Statements outside every function (global variables, or a whole program without functions). */
  topLevel: Stmt[];
  /** v4: a LeetCode-style `class Solution { public: … };` (its name and public methods). */
  leetcode?: { className: string; methods: string[] } | null;
}
