// The playground's parser: tokens → syntax tree (src/playground/ast.ts), for the small part of C++
// in docs/PLAYGROUND.md. Errors name the line and column in plain words, e.g.
// "Line 2, col 18: expected ';' after `i<N`". Unsupported features say so clearly.
//
// Expressions use C++ precedence, lowest first:
//   assignment (= += -= *= /= %=, right to left) · ?: · || · && · == != · < <= > >= · << >> ·
//   + - · * / % · unary (! - + ++ -- casts) · postfix (++ -- calls)

import type { Declarator, Expr, FunctionDecl, Param, Pos, Program, Stmt, TypeName } from './ast';
import { syntaxError, unsupported } from './errors';
import { lex, type Token } from './lexer';

const UNSUPPORTED_TYPES: Record<string, string> = {
  char: 'char', float: 'float (use double)', unsigned: 'unsigned numbers', short: 'short', auto: 'auto',
  string: 'strings', vector: 'vectors', struct: 'structs', class: 'classes', template: 'templates', typedef: 'typedef',
};

export function parseProgram(source: string): Program {
  return new Parser(source).program();
}

class Parser {
  private readonly tokens: Token[];
  private p = 0;

  constructor(private readonly src: string) {
    this.tokens = lex(src);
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

  /** Is a type name next (optionally after `const`)? */
  private atType(k = 0): boolean {
    let t = this.peek(k);
    if (t.kind === 'keyword' && t.text === 'const') t = this.peek(k + 1);
    return t.kind === 'keyword' && (['int', 'long', 'bool', 'double', 'void'].includes(t.text) || t.text in UNSUPPORTED_TYPES);
  }

  private type(): TypeName {
    this.accept('const');
    const t = this.next();
    if (t.text in UNSUPPORTED_TYPES) throw unsupported(UNSUPPORTED_TYPES[t.text] as string, t.line, t.col);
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
    if (this.is('*')) throw unsupported('pointers', this.peek().line, this.peek().col);
    if (this.is('&')) throw unsupported('references (&)', this.peek().line, this.peek().col);
    return type;
  }

  private ident(what: string): Token {
    const t = this.peek();
    if (t.kind === 'ident') return this.next();
    if (t.kind === 'keyword') throw syntaxError(t.line, t.col, `\`${t.text}\` is a C++ keyword and can't be used as ${what}`);
    throw syntaxError(t.line, t.col, `expected ${what} but found \`${t.text}\``);
  }

  // ---------- program ----------

  program(): Program {
    const functions: FunctionDecl[] = [];
    const topLevel: Stmt[] = [];
    while (this.peek().kind !== 'eof') {
      if (this.is('using')) {
        this.next();
        this.expect('namespace');
        this.ident('a namespace name');
        this.expect(';');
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
    return { source: this.src, functions, topLevel };
  }

  /** type name ( … → a function definition. */
  private isFunctionStart(): boolean {
    let k = this.is('const') ? 1 : 0;
    if (this.peek(k).text === 'long') {
      k++;
      if (this.peek(k).text === 'long') k++;
      if (this.peek(k).text === 'int') k++;
    } else k++;
    return this.peek(k).kind === 'ident' && this.peek(k + 1).text === '(';
  }

  private functionDecl(): FunctionDecl {
    const start = this.peek();
    const returnType = this.type();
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
          const type = this.type();
          if (type === 'void') throw syntaxError(this.prev().line, this.prev().col, 'a parameter cannot be void');
          const pname = this.ident('a parameter name');
          const dims = this.dims(true);
          params.push(dims ? { type, name: pname.text, dims } : { type, name: pname.text });
        } while (this.accept(','));
      }
    }
    this.expect(')', `${name.text}(…`);
    if (!this.is('{')) {
      const t = this.peek();
      throw syntaxError(t.line, t.col, `expected '{' to start the body of \`${name.text}\``);
    }
    const body = this.block();
    return { ...this.pos(start), name: name.text, returnType, params, body };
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
          const value = this.is(';') ? null : this.expression();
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
    if (t.kind === 'ident' && (t.text === 'cin' || (t.text === 'std' && this.peek(2).text === 'cin'))) throw unsupported('input (cin)', t.line, t.col);
    const expr = this.expression();
    this.expect(';', this.textOf(expr));
    return { ...this.pos(t), kind: 'expr', expr };
  }

  private declaration(): Stmt & { kind: 'decl' } {
    const start = this.peek();
    const type = this.type();
    if (type === 'void') throw syntaxError(start.line, start.col, 'a variable cannot be void');
    const decls: Declarator[] = [];
    do {
      const name = this.ident('a variable name');
      const dims = this.dims(false);
      if (this.is('(')) throw syntaxError(name.line, name.col, `a function (\`${name.text}\`) can only be written outside other functions`);
      if (dims) {
        let list: Expr[] | undefined;
        if (this.accept('=')) {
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
    return { ...this.pos(start), kind: 'decl', type, decls };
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
      if (this.atType()) init = this.declaration();
      else {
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
    if (t.kind === 'op' && ['=', '+=', '-=', '*=', '/=', '%='].includes(t.text)) {
      this.next();
      if (left.kind !== 'var' && left.kind !== 'index') throw syntaxError(t.line, t.col, `you can only assign to a variable, not to \`${this.textOf(left)}\``);
      const value = this.assignment();
      return { line: left.line, col: left.col, start: left.start, end: value.end, kind: 'assign', op: t.text, target: left, value };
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
      left = { line: left.line, col: left.col, start: left.start, end: right.end, kind: 'binary', op: t.text, left, right };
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
        if (target.kind !== 'var' && target.kind !== 'index') throw syntaxError(t.line, t.col, `${t.text} needs a variable`);
        return { line: t.line, col: t.col, start: t.start, end: target.end, kind: 'incdec', op: t.text, prefix: true, target };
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
        if (e.kind !== 'var' && e.kind !== 'index') throw syntaxError(t.line, t.col, `${t.text} needs a variable`);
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
      if (t.text === '.' || t.text === '->') throw unsupported('structs and strings (the `.` operator)', t.line, t.col);
      return e;
    }
  }

  private primary(): Expr {
    const t = this.next();
    switch (t.kind) {
      case 'number': {
        const value = Number(t.text);
        return { ...this.pos(t, t), kind: 'num', value, isFloat: t.isFloat === true, long: t.long === true, raw: t.text };
      }
      case 'string':
        return { ...this.pos(t, t), kind: 'str', value: t.value ?? '' };
      case 'keyword':
        if (t.text === 'true' || t.text === 'false') return { ...this.pos(t, t), kind: 'bool', value: t.text === 'true' };
        if (t.text in UNSUPPORTED_TYPES) throw unsupported(UNSUPPORTED_TYPES[t.text] as string, t.line, t.col);
        throw syntaxError(t.line, t.col, `\`${t.text}\` can't be used here`);
      case 'ident': {
        let name = t;
        if (t.text === 'std' && this.is('::')) {
          this.next();
          name = this.ident('a name after std::');
        }
        if (name.text === 'cin') throw unsupported('input (cin)', name.line, name.col);
        if (this.is('(')) {
          this.next();
          const args: Expr[] = [];
          if (!this.is(')')) {
            do args.push(this.assignment());
            while (this.accept(','));
          }
          this.expect(')', args.length ? this.textOf(args[args.length - 1] as Expr) : `${name.text}(`);
          return { ...this.pos(t), kind: 'call', name: name.text, args };
        }
        return { ...this.pos(t, name), kind: 'var', name: name.text };
      }
      case 'op':
        if (t.text === '(') {
          const e = this.expression();
          this.expect(')', this.textOf(e));
          return { ...e, line: t.line, col: t.col, start: t.start, end: this.prev().end };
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
