// The playground's parser: tokens → syntax tree (src/playground/ast.ts), for the small part of C++
// in docs/PLAYGROUND.md. Errors name the line and column in plain words, e.g.
// "Line 2, col 18: expected ';' after `i<N`". Unsupported features say so clearly.
//
// Expressions use C++ precedence, lowest first:
//   assignment (= += -= *= /= %=, right to left) · ?: · || · && · == != · < <= > >= · << >> ·
//   + - · * / % · unary (! - + ++ -- casts) · postfix (++ -- calls)

import type { Declarator, Expr, FunctionDecl, OpSemantics, Param, Pos, Program, StlType, Stmt, TypeName, ValType } from '../ir';
import { isStl } from '../ir';
import { syntaxError, unsupported } from '../../playground/errors';
import { lex, type Token } from './lexer';

/** Arithmetic operators: their nodes carry the language's semantics (division rounding, overflow). */
const ARITH = new Set(['+', '-', '*', '/', '%']);

const UNSUPPORTED_TYPES: Record<string, string> = {
  char: 'char', float: 'float (use double)', unsigned: 'unsigned numbers', short: 'short',
  string: 'strings (they come with v3)', struct: 'structs', template: 'templates', typedef: 'typedef',
};

/** STL containers that come later (docs/STL_V4.md "Headers"): a clear "not yet". */
const LATER_CONTAINERS: Record<string, string> = {
  stack: '`stack` (it comes with v6: stacks, queues, heaps)', queue: '`queue` (it comes with v6: stacks, queues, heaps)',
  priority_queue: '`priority_queue` (it comes with v6: stacks, queues, heaps)', deque: '`deque` (it comes with v6: stacks, queues, heaps)',
  multiset: '`multiset`', multimap: '`multimap`', list: '`list` (the linked list comes with v5)', array: '`array` (use vector)', bitset: '`bitset`', tuple: '`tuple`',
};

/** v4-stl container names (identifiers, or the keyword `vector`) that start a type when `<` follows. */
const STL_NAMES = new Set(['vector', 'pair', 'map', 'set', 'unordered_map', 'unordered_set']);

/**
 * The rules of one C-family language (docs/LANGUAGES.md "The language rules"). C++ and C share this
 * parser: C is (almost) a subset of the C++ the playground supports, and what differs is checked
 * here with the language's own error messages.
 */
export interface Dialect {
  lang: 'cpp' | 'c';
  /** Integer `/` and `%` truncate; ints are fixed size and wrap. */
  sem: OpSemantics;
  /** `char` and 'x' literals. */
  chars: boolean;
  /** C: `bool` / true / false need <stdbool.h>. */
  boolAllowed: boolean;
}

export const CPP: Dialect = { lang: 'cpp', sem: { div: 'trunc', overflow: 'wrap' }, chars: false, boolAllowed: true };

/** C++ (the default front end). */
export function parseProgram(source: string): Program {
  return parseCFamily(source, CPP);
}

export function parseCFamily(source: string, dialect: Dialect): Program {
  return new Parser(source, dialect).program();
}

/** "`cout` is C++. In C, use …": what a C++ feature is called in C. */
const C_ONLY_MESSAGES: Record<string, string> = {
  cout: '`cout` is C++. In C, use `printf("%d\\n", x);`',
  cin: '`cin` is C++. In C, use `scanf("%d", &x);`',
  endl: '`endl` is C++. In C, end the line with `\\n` inside printf.',
  using: '`using namespace` is C++. C has no namespaces: remove this line.',
  vector: '`vector` is C++ (the STL). In C, use an array: `int a[n];`',
  string: '`string` is C++. In C, text is an array of char (coming with strings in a later version).',
  reference: 'References (`int &x`) are C++. In C, return the value instead (or pass a pointer, coming later).',
  bool: '`bool` needs `#include <stdbool.h>` in C (or use int: 0 is false, 1 is true).',
};

class Parser {
  private readonly tokens: Token[];
  private p = 0;

  constructor(
    private readonly src: string,
    private readonly d: Dialect = CPP,
  ) {
    this.tokens = lex(src, { chars: d.chars });
  }

  /** A C++ feature used in C: the C error. */
  private cOnly(what: keyof typeof C_ONLY_MESSAGES, t: Token): never {
    throw syntaxError(t.line, t.col, C_ONLY_MESSAGES[what] as string);
  }

  // ---------- token helpers ----------

  private peek(k = 0): Token {
    return this.tokens[Math.min(this.p + k, this.tokens.length - 1)] as Token;
  }

  private next(): Token {
    const t = this.peek();
    if (t.kind !== 'eof') this.p++;
    return t;
  }

  private is(text: string, k = 0): boolean {
    const t = this.peek(k);
    return (t.kind === 'op' || t.kind === 'keyword') && t.text === text;
  }

  private accept(text: string): Token | null {
    return this.is(text) ? this.next() : null;
  }

  private prev(): Token {
    return this.tokens[Math.max(0, this.p - 1)] as Token;
  }

  /** Line/col just after the previous token: where a missing ';' or ')' belonged. */
  private afterPrev(): { line: number; col: number } {
    const t = this.prev();
    return { line: t.line, col: t.col + (t.end - t.start) };
  }

  private expect(text: string, after?: string): Token {
    const t = this.accept(text);
    if (t) return t;
    const where = this.afterPrev();
    const what = after ?? this.prev().text;
    throw syntaxError(where.line, where.col, `expected '${text}' after \`${what}\``);
  }

  private textOf(node: { start: number; end: number }): string {
    return this.src.slice(node.start, node.end).replace(/\s+/g, ' ').trim();
  }

  private pos(start: Token, end: Token = this.prev()): Pos {
    return { line: start.line, col: start.col, start: start.start, end: end.end };
  }

  // ---------- types ----------

  /** Is a type name next (optionally after `const` / `std::`)? */
  private atType(k = 0): boolean {
    let t = this.peek(k);
    if (t.kind === 'keyword' && t.text === 'const') t = this.peek(++k);
    if (t.kind === 'ident' && t.text === 'std' && this.peek(k + 1).text === '::') t = this.peek((k += 2));
    if (t.kind === 'keyword') {
      if (this.d.lang === 'cpp' && t.text === 'auto') return true;
      if (t.text === 'vector') return this.d.lang === 'c' || this.peek(k + 1).text === '<';
      return ['int', 'long', 'bool', 'double', 'void'].includes(t.text) || (t.text === 'char' && this.d.chars) || t.text in UNSUPPORTED_TYPES;
    }
    if (t.kind !== 'ident' || this.d.lang === 'c') return false;
    if (t.text === 'size_t') return true;
    if (this.classes.has(t.text)) return this.peek(k + 1).kind === 'ident';
    return (STL_NAMES.has(t.text) || t.text in LATER_CONTAINERS) && this.peek(k + 1).text === '<';
  }

  /** A scalar type (int, long long, …), as before v4. */
  private type(): TypeName {
    const v = this.valType();
    if (v.auto || v.stl) throw syntaxError(this.prev().line, this.prev().col, 'expected a type like int here');
    return v.type;
  }

  /** `>` closing a template argument list: splits `>>` (vector<vector<int>>). */
  private closeAngle(): void {
    const t = this.peek();
    if (t.kind === 'op' && t.text === '>>') {
      const a: Token = { ...t, text: '>', end: t.start + 1 };
      const b: Token = { ...t, text: '>', start: t.start + 1, col: t.col + 1 };
      this.tokens.splice(this.p, 1, a, b);
    }
    this.expect('>', 'the type');
  }

  /** One template argument: a scalar or a container type. */
  private typeArg(): ValType {
    const v = this.valType(true);
    if (v.auto) throw syntaxError(this.prev().line, this.prev().col, '`auto` can\'t be used inside < >');
    return v.stl ?? v.type;
  }

  /**
   * Any type: scalar, container (v4-stl), `auto`, a LeetCode class. `type` is the scalar (or the
   * innermost scalar of a vector; 'void' for maps, sets, pairs and vectors of them).
   */
  private valType(inner = false): { type: TypeName; stl?: StlType; auto?: boolean } {
    this.accept('const');
    if (this.peek().text === 'std' && this.peek(1).text === '::') {
      this.next();
      this.next();
    }
    const t = this.next();
    if (this.d.lang === 'c' && (t.text === 'vector' || t.text === 'string')) this.cOnly(t.text, t);
    if (t.text === 'auto' && t.kind === 'keyword') return { type: 'void', auto: true };
    if (t.kind === 'ident' && t.text in LATER_CONTAINERS) throw unsupported(LATER_CONTAINERS[t.text] as string, t.line, t.col);
    if (t.kind === 'ident' && this.classes.has(t.text)) return { type: 'void', stl: { k: 'class', name: t.text } };
    if (t.kind === 'ident' && t.text === 'size_t') return this.scalarEnd({ type: 'll' }, inner);
    if (STL_NAMES.has(t.text)) {
      this.expect('<', t.text);
      let stl: StlType;
      switch (t.text) {
        case 'vector':
          stl = { k: 'vector', of: this.typeArg() };
          break;
        case 'pair': {
          const a = this.typeArg();
          this.expect(',', 'the first type of the pair');
          stl = { k: 'pair', a, b: this.typeArg() };
          break;
        }
        case 'map':
        case 'unordered_map': {
          const key = this.typeArg();
          this.expect(',', 'the key type');
          stl = { k: t.text === 'map' ? 'map' : 'umap', key, val: this.typeArg() };
          break;
        }
        default:
          stl = { k: t.text === 'set' ? 'set' : 'uset', key: this.typeArg() };
      }
      if (this.is(',')) throw unsupported('a custom comparator or hash inside < > (sort with a lambda instead)', this.peek().line, this.peek().col);
      this.closeAngle();
      return { type: innerScalar(stl), stl };
    }
    if (t.text === 'char' && this.d.chars) {
      if (this.is('*')) throw unsupported('pointers (char * strings come in a later version)', this.peek().line, this.peek().col);
      return { type: 'char' };
    }
    if (t.text in UNSUPPORTED_TYPES) throw unsupported(UNSUPPORTED_TYPES[t.text] as string, t.line, t.col);
    if (t.text === 'bool' && !this.d.boolAllowed) this.cOnly('bool', t);
    let type: TypeName;
    switch (t.text) {
      case 'int':
        type = 'int';
        break;
      case 'long':
        this.accept('long');
        this.accept('int');
        type = 'll'; // long and long long: 64-bit here
        break;
      case 'bool':
        type = 'bool';
        break;
      case 'double':
        type = 'double';
        break;
      case 'void':
        type = 'void';
        break;
      default:
        throw syntaxError(t.line, t.col, `expected a type (like int) but found \`${t.text}\``);
    }
    return this.scalarEnd({ type }, inner);
  }

  private scalarEnd(v: { type: TypeName }, inner: boolean): { type: TypeName } {
    if (this.is('*')) throw unsupported('pointers', this.peek().line, this.peek().col);
    if (this.is('&') && !inner && this.d.lang === 'c') this.cOnly('reference', this.peek());
    return v;
  }

  /** `&` after a type: a reference. Scalars by reference are not supported (only containers and range-for). */
  private refMark(container: boolean, allowScalar = false): boolean {
    if (!this.is('&')) return false;
    const t = this.next();
    if (this.d.lang === 'c') this.cOnly('reference', t);
    if (!container && !allowScalar) throw unsupported('references to a number (&) (return the value instead)', t.line, t.col);
    return true;
  }

  private ident(what: string): Token {
    const t = this.peek();
    if (t.kind === 'ident') return this.next();
    if (t.kind === 'keyword') throw syntaxError(t.line, t.col, `\`${t.text}\` is a C++ keyword and can't be used as ${what}`);
    throw syntaxError(t.line, t.col, `expected ${what} but found \`${t.text}\``);
  }

  // ---------- program ----------

  /** LeetCode-style class names seen so far (`Solution`), and variables of those classes. */
  private readonly classes = new Set<string>();
  private readonly classVars = new Map<string, string>();
  /** Inside a class body: its name and its methods (calls to them get the class prefix). */
  private inClass: { name: string; methods: Set<string> } | null = null;

  program(): Program {
    const functions: FunctionDecl[] = [];
    const topLevel: Stmt[] = [];
    let leetcode: Program['leetcode'] = null;
    while (this.peek().kind !== 'eof') {
      if (this.is('using')) {
        if (this.d.lang === 'c') this.cOnly('using', this.peek());
        this.next();
        this.expect('namespace');
        this.ident('a namespace name');
        this.expect(';');
        continue;
      }
      if ((this.is('class') || this.is('struct')) && this.d.lang === 'cpp' && this.peek(1).kind === 'ident' && this.peek(2).text === '{') {
        const c = this.classDecl();
        functions.push(...c.functions);
        leetcode ??= { className: c.name, methods: c.publicMethods };
        continue;
      }
      if (this.atType() && this.isFunctionStart()) {
        functions.push(this.functionDecl());
        continue;
      }
      topLevel.push(this.statement());
    }
    const seen = new Set<string>();
    for (const f of functions) {
      if (seen.has(f.name)) throw syntaxError(f.line, f.col, `the function \`${f.name}\` is written twice`);
      seen.add(f.name);
    }
    return { lang: this.d.lang, source: this.src, functions, topLevel, leetcode };
  }

  /**
   * `class Solution { public: … private: … };` (docs/STL_V4.md "LeetCode format"): its methods become
   * functions named `Solution::twoSum`; a call to another method inside the class uses that name.
   * Member variables are not supported.
   */
  private classDecl(): { name: string; functions: FunctionDecl[]; publicMethods: string[] } {
    const kw = this.next();
    const name = this.ident('a class name');
    this.classes.add(name.text);
    const open = this.expect('{');
    // first pass: the method names (a method may call one written below it)
    const methods = new Set<string>();
    const start = this.p;
    let depth = 0;
    for (let k = start; k < this.tokens.length; k++) {
      const t = this.tokens[k] as Token;
      if (t.text === '{') depth++;
      else if (t.text === '}') {
        if (depth === 0) break;
        depth--;
      } else if (depth === 0 && t.kind === 'ident' && this.tokens[k + 1]?.text === '(') methods.add(t.text);
    }
    this.inClass = { name: name.text, methods };
    const functions: FunctionDecl[] = [];
    const publicMethods: string[] = [];
    let isPublic = kw.text === 'struct';
    try {
      while (!this.is('}')) {
        const t = this.peek();
        if (t.kind === 'eof') throw syntaxError(open.line, open.col, "this '{' is never closed with '}'");
        if ((t.text === 'public' || t.text === 'private' || t.text === 'protected') && this.peek(1).text === ':') {
          this.next();
          this.next();
          isPublic = t.text === 'public';
          continue;
        }
        if (this.atType() && this.isFunctionStart()) {
          const f = this.functionDecl();
          const plain = f.name;
          f.name = `${name.text}::${plain}`;
          f.className = name.text;
          functions.push(f);
          if (isPublic) publicMethods.push(f.name);
          continue;
        }
        if (this.atType()) throw unsupported('member variables in a class (keep values in local variables or parameters)', t.line, t.col);
        throw syntaxError(t.line, t.col, `expected a method inside \`${name.text}\` but found \`${t.text}\``);
      }
    } finally {
      this.inClass = null;
    }
    this.next();
    this.expect(';', '}');
    return { name: name.text, functions, publicMethods };
  }

  /** type name ( … → a function definition (the type may be a container: `vector<int> f(…)`). */
  private isFunctionStart(): boolean {
    const save = this.p;
    try {
      this.valType();
      return this.peek().kind === 'ident' && this.peek(1).text === '(';
    } catch {
      return false;
    } finally {
      this.p = save;
    }
  }

  private functionDecl(): FunctionDecl {
    const start = this.peek();
    const ret = this.valType();
    if (ret.auto) throw unsupported('`auto` as a return type (write the type)', start.line, start.col);
    if (ret.stl?.k === 'class') throw unsupported('returning a class', start.line, start.col);
    if (this.is('&')) throw unsupported('returning a reference (&)', this.peek().line, this.peek().col);
    const name = this.ident('a function name');
    this.expect('(');
    const params: Param[] = [];
    if (!this.is(')')) {
      if (this.is('void') && this.peek(1).text === ')') this.next();
      else {
        do {
          if (!this.atType()) {
            const t = this.peek();
            throw syntaxError(t.line, t.col, `expected a parameter type (like int) but found \`${t.text}\``);
          }
          const pt = this.valType();
          if (pt.auto) throw unsupported('`auto` parameters', this.prev().line, this.prev().col);
          const type = pt.type;
          if (type === 'void' && !pt.stl) throw syntaxError(this.prev().line, this.prev().col, 'a parameter cannot be void');
          const ref = this.refMark(pt.stl !== undefined);
          const pname = this.ident('a parameter name');
          if (pt.stl) {
            if (this.is('[')) throw unsupported('an array of containers', this.peek().line, this.peek().col);
            const levels = vectorLevels(pt.stl);
            params.push({ type, name: pname.text, stl: pt.stl, ref, ...(levels > 0 ? { dims: new Array<null>(levels).fill(null) } : {}) });
            continue;
          }
          const dims = this.dims(true);
          params.push(dims ? { type, name: pname.text, dims } : { type, name: pname.text });
        } while (this.accept(','));
      }
    }
    this.expect(')', `${name.text}(…`);
    this.accept('const');
    if (!this.is('{')) {
      const t = this.peek();
      throw syntaxError(t.line, t.col, `expected '{' to start the body of \`${name.text}\``);
    }
    const body = this.block();
    return { ...this.pos(start), name: name.text, returnType: ret.type, ...(ret.stl ? { returnStl: ret.stl } : {}), params, body };
  }

  // ---------- statements ----------

  private block(): Stmt & { kind: 'block' } {
    const open = this.expect('{');
    const body: Stmt[] = [];
    while (!this.is('}')) {
      if (this.peek().kind === 'eof') throw syntaxError(open.line, open.col, "this '{' is never closed with '}'");
      body.push(this.statement());
    }
    this.next();
    return { ...this.pos(open), kind: 'block', body };
  }

  private statement(): Stmt {
    const t = this.peek();
    if (t.kind === 'keyword') {
      switch (t.text) {
        case 'if':
          return this.ifStmt();
        case 'for':
          return this.forStmt();
        case 'while':
          return this.whileStmt();
        case 'do':
          return this.doWhile();
        case 'break':
        case 'continue': {
          this.next();
          this.expect(';', t.text);
          return { ...this.pos(t), kind: t.text };
        }
        case 'return': {
          this.next();
          const value = this.is(';') ? null : this.is('{') ? this.braceList() : this.expression();
          this.expect(';', value ? this.textOf(value) : 'return');
          return { ...this.pos(t), kind: 'return', value };
        }
        case 'switch':
        case 'case':
          throw unsupported('switch', t.line, t.col);
        case 'new':
        case 'delete':
          throw unsupported('new / delete', t.line, t.col);
        case 'else':
          throw syntaxError(t.line, t.col, "this `else` has no `if` before it");
      }
    }
    if (this.is('{')) return this.block();
    if (this.is(';')) {
      this.next();
      return { ...this.pos(t), kind: 'empty' };
    }
    if (this.atType()) {
      const decl = this.declaration();
      this.expect(';', this.textOf(decl));
      return { ...decl, end: this.prev().end };
    }
    if (t.kind === 'ident' && (t.text === 'cin' || (t.text === 'std' && this.peek(2).text === 'cin'))) {
      if (this.d.lang === 'c') this.cOnly('cin', t);
      return this.cinStatement();
    }
    const expr = this.expression();
    this.expect(';', this.textOf(expr));
    return { ...this.pos(t), kind: 'expr', expr };
  }

  /** `cin >> a >> b;` (reads from the Input box): a call to the input reader with the targets. */
  private cinStatement(): Stmt {
    const start = this.next();
    if (start.text === 'std') {
      this.expect('::');
      this.next();
    }
    const targets: Expr[] = [];
    while (this.accept('>>')) {
      const target = this.postfix();
      if (target.kind !== 'var' && target.kind !== 'index') throw syntaxError(target.line, target.col, `cin >> needs a variable, not \`${this.textOf(target)}\``);
      targets.push(target);
    }
    if (targets.length === 0) {
      const w = this.afterPrev();
      throw syntaxError(w.line, w.col, 'expected `>>` and a variable after `cin`');
    }
    const end = this.expect(';', this.textOf(targets[targets.length - 1] as Expr));
    const call: Expr = { ...this.pos(start, this.tokens[this.p - 2] as Token), kind: 'call', name: '__cin', args: targets };
    return { ...this.pos(start, end), kind: 'expr', expr: call };
  }

  private declaration(pre?: { type: TypeName; stl?: StlType; auto?: boolean; ref: boolean; start: Token }): Stmt & { kind: 'decl' } {
    const start = pre?.start ?? this.peek();
    const vt = pre ?? { ...this.valType(), ref: false };
    const ref = pre ? pre.ref : this.refMark(vt.stl !== undefined || vt.auto === true);
    const { type, stl } = vt;
    if (type === 'void' && !stl && !vt.auto) throw syntaxError(start.line, start.col, 'a variable cannot be void');
    const decls: Declarator[] = [];
    do {
      const name = this.ident('a variable name');
      if (stl?.k === 'class') this.classVars.set(name.text, stl.name);
      if (stl || vt.auto) {
        if (this.is('[')) throw unsupported('an array of containers (use vector<vector<…>>)', this.peek().line, this.peek().col);
        decls.push(this.containerDeclarator(name, stl ?? null, vt.auto === true, ref));
        continue;
      }
      const dims = this.dims(false);
      if (this.is('(')) throw syntaxError(name.line, name.col, 'a function cannot be created inside another function (rule 1).');
      if (dims) {
        let list: Expr[] | undefined;
        if (this.accept('=')) {
          if (this.peek().kind === 'string') throw unsupported(`text in a char array (\`char ${name.text}[] = "…"\`): give the letters one by one, like {'a', 'b', '\\0'}`, this.peek().line, this.peek().col);
          const open = this.expect('{', `${name.text}[…] =`);
          list = [];
          if (!this.is('}')) {
            do {
              if (this.is('{')) throw unsupported('nested { } initialisers (give a 2D array its values with loops)', this.peek().line, this.peek().col);
              if (this.is('}')) break; // a trailing comma
              list.push(this.assignment());
            } while (this.accept(','));
          }
          if (!this.is('}')) throw syntaxError(open.line, open.col, "this '{' is never closed with '}'");
          this.next();
        }
        if (dims[0] === null && !list) throw syntaxError(name.line, name.col, `\`${name.text}[]\` needs a size or values: \`${name.text}[5]\` or \`${name.text}[] = {1, 2}\``);
        if (dims.slice(1).some((d) => d === null)) throw syntaxError(name.line, name.col, `only the first size of \`${name.text}\` can be left out`);
        decls.push({ ...this.pos(name), name: name.text, init: null, dims, ...(list ? { list } : {}) });
        continue;
      }
      const init = this.accept('=') ? this.assignment() : null;
      decls.push({ ...this.pos(name), name: name.text, init });
    } while (this.accept(','));
    return { ...this.pos(start), kind: 'decl', type, decls, ...(stl ? { stl } : {}), ...(vt.auto ? { auto: true } : {}), ...(ref ? { ref: true } : {}) };
  }

  /** `v`, `v(n, 0)`, `v = {1, 2}`, `v{1, 2}`, `v = other`, `auto x = …` */
  private containerDeclarator(name: Token, stl: StlType | null, auto: boolean, ref: boolean): Declarator {
    if (auto || ref) {
      if (!this.accept('=')) throw syntaxError(name.line, name.col, `\`${name.text}\` needs a value: \`${auto ? 'auto' : '…&'} ${name.text} = …;\``);
      if (ref && !auto) throw unsupported('a reference variable (&) (use the container directly)', name.line, name.col);
      return { ...this.pos(name), name: name.text, init: this.assignment() };
    }
    if (this.is('(')) {
      if (stl?.k === 'class') throw syntaxError(name.line, name.col, `write \`${stl.name} ${name.text};\` (no parentheses)`);
      this.next();
      const ctor: Expr[] = [];
      if (!this.is(')')) {
        do ctor.push(this.assignment());
        while (this.accept(','));
      }
      this.expect(')', name.text);
      return { ...this.pos(name), name: name.text, init: null, ctor };
    }
    if (this.is('{')) return { ...this.pos(name), name: name.text, init: null, list: this.braceList().items };
    if (this.accept('=')) {
      if (this.is('{')) return { ...this.pos(name), name: name.text, init: null, list: this.braceList().items };
      return { ...this.pos(name), name: name.text, init: this.assignment() };
    }
    return { ...this.pos(name), name: name.text, init: null };
  }

  /** `{a, b, {c, d}}` → a list expression (items may be lists). */
  private braceList(): Expr & { kind: 'list' } {
    const open = this.expect('{');
    const items: Expr[] = [];
    if (!this.is('}')) {
      do {
        if (this.is('}')) break; // a trailing comma
        items.push(this.is('{') ? this.braceList() : this.assignment());
      } while (this.accept(','));
    }
    if (!this.is('}')) throw syntaxError(open.line, open.col, "this '{' is never closed with '}'");
    this.next();
    return { ...this.pos(open), kind: 'list', items };
  }

  /** `[N]`, `[]`, `[N][N]`, `[][100]` after a name (null = no size written). At most 2. */
  private dims(isParam: boolean): (Expr | null)[] | null {
    if (!this.is('[')) return null;
    const dims: (Expr | null)[] = [];
    while (this.is('[')) {
      const open = this.next();
      if (dims.length === 2) throw unsupported('arrays with more than 2 dimensions', open.line, open.col);
      dims.push(this.is(']') ? null : this.expression());
      this.expect(']', 'the size');
    }
    if (isParam && dims.length === 2 && dims[1] === null) throw syntaxError(this.prev().line, this.prev().col, 'a 2D array parameter needs its second size, like `int m[][100]`');
    return dims;
  }

  private paren(what: string): Expr {
    this.expect('(', what);
    const e = this.expression();
    this.expect(')', this.textOf(e));
    return e;
  }

  private ifStmt(): Stmt {
    const t = this.next();
    const cond = this.paren('if');
    const then = this.statement();
    const otherwise = this.accept('else') ? this.statement() : null;
    return { ...this.pos(t), kind: 'if', cond, then, else: otherwise };
  }

  private forStmt(): Stmt {
    const t = this.next();
    this.expect('(', 'for');
    let init: Stmt | null = null;
    if (!this.is(';')) {
      if (this.atType()) {
        const start = this.peek();
        const vt = this.valType();
        const ref = this.refMark(true, true);
        // range-for: for (int x : v), for (auto& p : m)
        if (this.peek().kind === 'ident' && this.peek(1).text === ':') {
          if (this.d.lang === 'c') throw syntaxError(start.line, start.col, 'range-for (`for (x : v)`) is C++');
          const name = this.next();
          this.next();
          const range = this.expression();
          this.expect(')', this.textOf(range));
          const header = this.src.slice(t.start, this.prev().end);
          const body = this.statement();
          return { ...this.pos(t), kind: 'foreach', type: vt.type, ...(vt.stl ? { stl: vt.stl } : {}), auto: vt.auto === true, ref, name: name.text, range, body, header };
        }
        if (ref && !vt.stl && !vt.auto) throw unsupported('references to a number (&) (return the value instead)', start.line, start.col);
        init = this.declaration({ ...vt, ref, start });
      } else {
        const e = this.expression();
        init = { line: e.line, col: e.col, start: e.start, end: e.end, kind: 'expr', expr: e };
      }
    }
    this.expect(';', init ? this.textOf(init) : 'for(');
    const cond = this.is(';') ? null : this.expression();
    this.expect(';', cond ? this.textOf(cond) : ';');
    const update = this.is(')') ? null : this.expression();
    this.expect(')', update ? this.textOf(update) : ';');
    const header = this.src.slice(t.start, this.prev().end);
    const body = this.statement();
    return { ...this.pos(t), kind: 'for', init, cond, update, body, header };
  }

  private whileStmt(): Stmt {
    const t = this.next();
    const cond = this.paren('while');
    const header = this.src.slice(t.start, this.prev().end);
    const body = this.statement();
    return { ...this.pos(t), kind: 'while', cond, body, header };
  }

  private doWhile(): Stmt {
    const t = this.next();
    const body = this.statement();
    if (!this.is('while')) {
      const n = this.peek();
      throw syntaxError(n.line, n.col, "expected `while (…);` after the body of `do`");
    }
    const w = this.next();
    const cond = this.paren('while');
    this.expect(';', `while(${this.textOf(cond)})`);
    return { ...this.pos(t), kind: 'dowhile', cond, body, header: this.src.slice(w.start, this.prev().end) };
  }

  // ---------- expressions ----------

  expression(): Expr {
    const e = this.assignment();
    if (this.is(',')) throw unsupported('the comma operator (use separate statements)', this.peek().line, this.peek().col);
    return e;
  }

  private assignment(): Expr {
    const left = this.ternary();
    const t = this.peek();
    if (t.kind === 'op' && ['=', '+=', '-=', '*=', '/=', '%=', '^=', '&=', '|='].includes(t.text)) {
      this.next();
      if (!isPlace(left)) throw syntaxError(t.line, t.col, `you can only assign to a variable, not to \`${this.textOf(left)}\``);
      const value = this.is('{') && this.d.lang === 'cpp' ? this.braceList() : this.assignment();
      return { line: left.line, col: left.col, start: left.start, end: value.end, kind: 'assign', op: t.text, target: left, value, ...(t.text !== '=' ? { sem: this.d.sem } : {}) };
    }
    if (t.kind === 'op' && (t.text === '<<=' || t.text === '>>=')) throw unsupported('bit shifts', t.line, t.col);
    return left;
  }

  private ternary(): Expr {
    const cond = this.or();
    if (!this.accept('?')) return cond;
    const then = this.assignment();
    this.expect(':', this.textOf(then));
    const otherwise = this.assignment();
    return { line: cond.line, col: cond.col, start: cond.start, end: otherwise.end, kind: 'ternary', cond, then, else: otherwise };
  }

  private or(): Expr {
    let left = this.and();
    while (this.is('||')) {
      this.next();
      const right = this.and();
      left = { line: left.line, col: left.col, start: left.start, end: right.end, kind: 'logical', op: '||', left, right };
    }
    return left;
  }

  private and(): Expr {
    let left = this.bitOr();
    while (this.is('&&')) {
      this.next();
      const right = this.bitOr();
      left = { line: left.line, col: left.col, start: left.start, end: right.end, kind: 'logical', op: '&&', left, right };
    }
    return left;
  }

  private binaryLevel(ops: string[], nextLevel: () => Expr): Expr {
    let left = nextLevel();
    for (;;) {
      const t = this.peek();
      if (t.kind !== 'op' || !ops.includes(t.text)) return left;
      this.next();
      const right = nextLevel();
      left = { line: left.line, col: left.col, start: left.start, end: right.end, kind: 'binary', op: t.text, left, right, ...(ARITH.has(t.text) ? { sem: this.d.sem } : {}) };
    }
  }

  // C++ bit operators, between && and ==: | below ^ below & (so `10^5` is XOR = 15, as in C++)
  private bitOr(): Expr {
    return this.binaryLevel(['|'], () => this.bitXor());
  }

  private bitXor(): Expr {
    return this.binaryLevel(['^'], () => this.bitAnd());
  }

  private bitAnd(): Expr {
    return this.binaryLevel(['&'], () => this.equality());
  }

  private equality(): Expr {
    return this.binaryLevel(['==', '!='], () => this.relational());
  }

  private relational(): Expr {
    return this.binaryLevel(['<', '<=', '>', '>='], () => this.shift());
  }

  private shift(): Expr {
    return this.binaryLevel(['<<', '>>'], () => this.additive());
  }

  private additive(): Expr {
    return this.binaryLevel(['+', '-'], () => this.multiplicative());
  }

  private multiplicative(): Expr {
    return this.binaryLevel(['*', '/', '%'], () => this.unary());
  }

  private unary(): Expr {
    const t = this.peek();
    if (t.kind === 'op') {
      if (t.text === '!' || t.text === '-' || t.text === '+') {
        this.next();
        const arg = this.unary();
        return { ...this.pos(t, this.prev()), end: arg.end, kind: 'unary', op: t.text, arg };
      }
      if (t.text === '++' || t.text === '--') {
        this.next();
        const target = this.unary();
        if (!isPlace(target)) throw syntaxError(t.line, t.col, `${t.text} needs a variable`);
        return { line: t.line, col: t.col, start: t.start, end: target.end, kind: 'incdec', op: t.text, prefix: true, target };
      }
      if (t.text === '&') {
        // &x: where scanf puts the value it reads (the only use of & in the playground's C / C++)
        this.next();
        const arg = this.unary();
        if (arg.kind !== 'var' && arg.kind !== 'index') throw syntaxError(t.line, t.col, `& needs a variable (like &x), not \`${this.textOf(arg)}\``);
        return { line: t.line, col: t.col, start: t.start, end: arg.end, kind: 'unary', op: '&', arg };
      }
      if (t.text === '*' && this.d.lang === 'cpp') {
        // *it, *min_element(…): the element an iterator points at
        this.next();
        const arg = this.unary();
        return { line: t.line, col: t.col, start: t.start, end: arg.end, kind: 'deref', arg };
      }
      if (t.text === '*' || t.text === '&') throw unsupported('pointers', t.line, t.col);
      if (t.text === '~' ) throw unsupported('bit operations', t.line, t.col);
      // (long long) x
      if (t.text === '(' && this.atType(1)) {
        this.next();
        const to = this.type();
        this.expect(')', 'the type');
        const arg = this.unary();
        if (to === 'void') throw syntaxError(t.line, t.col, 'cannot convert to void');
        return { line: t.line, col: t.col, start: t.start, end: arg.end, kind: 'cast', to, arg };
      }
    }
    return this.postfix();
  }

  private postfix(): Expr {
    let e = this.primary();
    for (;;) {
      const t = this.peek();
      if (t.kind !== 'op') return e;
      if (t.text === '++' || t.text === '--') {
        this.next();
        if (!isPlace(e)) throw syntaxError(t.line, t.col, `${t.text} needs a variable`);
        e = { line: e.line, col: e.col, start: e.start, end: t.end, kind: 'incdec', op: t.text, prefix: false, target: e };
        continue;
      }
      if (t.text === '[') {
        this.next();
        if (this.is(']')) throw syntaxError(t.line, t.col, 'expected an index inside [ ]');
        const index = this.expression();
        const close = this.expect(']', this.textOf(index));
        e = { line: e.line, col: e.col, start: e.start, end: close.end, kind: 'index', array: e, index };
        continue;
      }
      if ((t.text === '.' || t.text === '->') && this.d.lang === 'cpp') {
        this.next();
        const name = this.ident('a name after `.`');
        if (this.is('(')) {
          this.next();
          const args: Expr[] = [];
          if (!this.is(')')) {
            do args.push(this.is('{') ? this.braceList() : this.assignment());
            while (this.accept(','));
          }
          const close = this.expect(')', `${name.text}(`);
          // a method of a LeetCode class called on its object: s.twoSum(v, 9) → Solution::twoSum(v, 9)
          const cls = e.kind === 'var' && t.text === '.' ? this.classVars.get(e.name) : undefined;
          if (cls) e = { line: e.line, col: e.col, start: e.start, end: close.end, kind: 'call', name: `${cls}::${name.text}`, args };
          else e = { line: e.line, col: e.col, start: e.start, end: close.end, kind: 'method', obj: e, name: name.text, args, arrow: t.text === '->' };
        } else e = { line: e.line, col: e.col, start: e.start, end: name.end, kind: 'member', obj: e, name: name.text, arrow: t.text === '->' };
        continue;
      }
      if (t.text === '.' || t.text === '->') throw unsupported('structs and strings (the `.` operator)', t.line, t.col);
      return e;
    }
  }

  /** `vector<int>(…)`, `pair<int, int>(a, b)`, `greater<int>()`, `vector<int>{1, 2}` */
  private construct(start: Token): Expr {
    const t = this.peek();
    let type: (Expr & { kind: 'construct' })['type'];
    if (t.text === 'greater' || t.text === 'less') {
      this.next();
      this.expect('<', t.text);
      this.typeArg();
      this.closeAngle();
      type = { k: t.text };
    } else {
      const v = this.valType();
      if (!v.stl) throw syntaxError(t.line, t.col, `expected a container type`);
      type = v.stl;
    }
    if (this.is('{')) {
      const list = this.braceList();
      return { ...this.pos(start), kind: 'construct', type, args: [list] };
    }
    this.expect('(', 'the type');
    const args: Expr[] = [];
    if (!this.is(')')) {
      do args.push(this.assignment());
      while (this.accept(','));
    }
    this.expect(')', 'the values');
    return { ...this.pos(start), kind: 'construct', type, args };
  }

  /** `[](int a, int b) { return a > b; }` (captures are allowed: `[&]`; the body sees its own parameters and globals). */
  private lambda(): Expr {
    const open = this.expect('[');
    while (!this.is(']')) {
      if (this.peek().kind === 'eof') throw syntaxError(open.line, open.col, "this '[' is never closed with ']'");
      this.next();
    }
    this.next();
    this.expect('(', 'the lambda');
    const params: Param[] = [];
    if (!this.is(')')) {
      do {
        const pt = this.valType();
        if (pt.auto) throw unsupported('`auto` lambda parameters (write the type)', this.prev().line, this.prev().col);
        const ref = this.refMark(true, true);
        const pname = this.ident('a parameter name');
        params.push({ type: pt.type, name: pname.text, ...(pt.stl ? { stl: pt.stl } : {}), ...(ref ? { ref } : {}) });
      } while (this.accept(','));
    }
    this.expect(')', 'the lambda parameters');
    if (this.accept('->')) this.valType();
    const body = this.block();
    return { ...this.pos(open), kind: 'lambda', params, body };
  }

  private primary(): Expr {
    const t = this.next();
    switch (t.kind) {
      case 'number': {
        if (t.char) return { ...this.pos(t, t), kind: 'num', value: t.charCode ?? 0, isFloat: false, long: false, raw: t.text, char: true };
        const value = Number(t.text);
        return { ...this.pos(t, t), kind: 'num', value, isFloat: t.isFloat === true, long: t.long === true, raw: t.text };
      }
      case 'string':
        return { ...this.pos(t, t), kind: 'str', value: t.value ?? '' };
      case 'keyword':
        if (t.text === 'true' || t.text === 'false') {
          if (!this.d.boolAllowed) this.cOnly('bool', t);
          return { ...this.pos(t, t), kind: 'bool', value: t.text === 'true' };
        }
        if (t.text === 'vector' && this.d.lang === 'cpp' && this.is('<')) {
          this.p--;
          return this.construct(t);
        }
        if (t.text in UNSUPPORTED_TYPES) throw unsupported(UNSUPPORTED_TYPES[t.text] as string, t.line, t.col);
        throw syntaxError(t.line, t.col, `\`${t.text}\` can't be used here`);
      case 'ident': {
        let name = t;
        if (t.text === 'std' && this.is('::')) {
          this.next();
          name = this.ident('a name after std::');
        }
        if (this.d.lang === 'c' && (name.text === 'cout' || name.text === 'cin' || name.text === 'endl')) this.cOnly(name.text, name);
        // sizeof(type) is a number known at compile time; sizeof(variable) is worked out when it runs
        if (name.text === 'sizeof' && this.is('(')) {
          if (this.atType(1)) {
            this.next();
            const v = this.valType();
            this.expect(')', 'the type');
            const bytes = v.stl ? 24 : ({ int: 4, ll: 8, double: 8, bool: 1, char: 1, void: 1 } as const)[v.type];
            return { ...this.pos(t), kind: 'num', value: bytes, isFloat: false, long: false, raw: String(bytes) };
          }
          this.next();
          const arg = this.expression();
          this.expect(')', this.textOf(arg));
          return { ...this.pos(t), kind: 'call', name: '__sizeof', args: [arg] };
        }
        if (this.d.lang === 'cpp' && this.is('<') && (STL_NAMES.has(name.text) || name.text === 'greater' || name.text === 'less')) {
          this.p--;
          return this.construct(t);
        }
        if (this.d.lang === 'cpp' && name.text in LATER_CONTAINERS && this.is('<')) throw unsupported(LATER_CONTAINERS[name.text] as string, name.line, name.col);
        if (name.text === 'cin') throw syntaxError(name.line, name.col, '`cin` reads input as a statement of its own: `cin >> x;`');
        if (this.is('(')) {
          this.next();
          const args: Expr[] = [];
          if (!this.is(')')) {
            do args.push(this.is('{') && this.d.lang === 'cpp' ? this.braceList() : this.assignment());
            while (this.accept(','));
          }
          this.expect(')', args.length ? this.textOf(args[args.length - 1] as Expr) : `${name.text}(`);
          const method = this.inClass?.methods.has(name.text) ? `${this.inClass.name}::${name.text}` : name.text;
          return { ...this.pos(t), kind: 'call', name: method, args };
        }
        return { ...this.pos(t, name), kind: 'var', name: name.text };
      }
      case 'op':
        if (t.text === '(') {
          const e = this.expression();
          this.expect(')', this.textOf(e));
          return { ...e, line: t.line, col: t.col, start: t.start, end: this.prev().end };
        }
        if (t.text === '[' && this.d.lang === 'cpp') {
          this.p--;
          return this.lambda();
        }
        if (t.text === '{' && this.d.lang === 'cpp') {
          this.p--;
          return this.braceList();
        }
        if (t.text === ';' || t.text === ')') {
          const where = this.prev();
          throw syntaxError(t.line, t.col, `expected a value before \`${t.text}\`${where !== t ? '' : ''}`);
        }
        throw syntaxError(t.line, t.col, `unexpected \`${t.text}\``);
      case 'eof':
        throw syntaxError(t.line, t.col, 'the code ends too early (a value or `}` is missing)');
    }
  }
}

/** What can be assigned to: a variable, a cell, a member (`p.second`), `*it`, `v.back()`. */
function isPlace(e: Expr): boolean {
  return e.kind === 'var' || e.kind === 'index' || e.kind === 'member' || e.kind === 'deref' || (e.kind === 'method' && (e.name === 'back' || e.name === 'front' || e.name === 'at'));
}

/** vector<vector<int>> → 2; vector<pair<…>> → 1; map → 0. */
export function vectorLevels(t: ValType): number {
  return isStl(t) && t.k === 'vector' ? 1 + vectorLevels(t.of) : 0;
}

/** The scalar inside vectors (vector<vector<long long>> → ll); 'void' for anything else. */
function innerScalar(t: ValType): TypeName {
  if (!isStl(t)) return t;
  return t.k === 'vector' ? innerScalar(t.of) : 'void';
}
