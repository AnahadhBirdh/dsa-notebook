// The syntax tree the parser builds. Every node keeps its position and its source text range,
// so errors and the step-through narration can quote the student's own code.

export type TypeName = 'int' | 'll' | 'double' | 'bool' | 'void';

export interface Pos {
  line: number;
  col: number;
  /** Character offsets in the source (for quoting the code). */
  start: number;
  end: number;
}

export type Expr =
  | (Pos & { kind: 'num'; value: number; isFloat: boolean; long: boolean; raw: string })
  | (Pos & { kind: 'str'; value: string })
  | (Pos & { kind: 'bool'; value: boolean })
  | (Pos & { kind: 'var'; name: string })
  | (Pos & { kind: 'unary'; op: '-' | '+' | '!'; arg: Expr })
  | (Pos & { kind: 'incdec'; op: '++' | '--'; prefix: boolean; target: Expr })
  | (Pos & { kind: 'binary'; op: string; left: Expr; right: Expr })
  | (Pos & { kind: 'logical'; op: '&&' | '||'; left: Expr; right: Expr })
  | (Pos & { kind: 'assign'; op: string; target: Expr; value: Expr })
  | (Pos & { kind: 'ternary'; cond: Expr; then: Expr; else: Expr })
  | (Pos & { kind: 'cast'; to: TypeName; arg: Expr })
  | (Pos & { kind: 'call'; name: string; args: Expr[] })
  /** v2-arrays: `a[i]` (2D: an index of an index, `d[i][j]`). */
  | (Pos & { kind: 'index'; array: Expr; index: Expr });

export interface Declarator extends Pos {
  name: string;
  init: Expr | null;
  /** v2-arrays: `int a[N]` → [N]; `int a[]` → [null]; 2D → two sizes. Absent for plain variables. */
  dims?: (Expr | null)[];
  /** v2-arrays: `= {1, 2, 3}`. */
  list?: Expr[];
}

export type Stmt =
  | (Pos & { kind: 'decl'; type: TypeName; decls: Declarator[] })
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
  /** v2-arrays: `int arr[]` → [null]; `int m[][100]` → [null, 100]; `int arr[N]` → [N]. */
  dims?: (Expr | null)[];
}

export interface FunctionDecl extends Pos {
  name: string;
  returnType: TypeName;
  params: Param[];
  body: Stmt & { kind: 'block' };
}

export interface Program {
  source: string;
  functions: FunctionDecl[];
  /** Statements outside every function (global variables, or a whole program without functions). */
  topLevel: Stmt[];
}
