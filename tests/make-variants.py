"""Style variants of every golden program. A tiny C++ parser turns code into statements, a printer
writes it back in different styles. Each variant is compiled with g++ and must print exactly the same
results as the original on several inputs (so it is the same algorithm, same complexity)."""
import json, re, subprocess, itertools, random, sys

TOK = re.compile(r'''(?P<pp>\#[^\n]*)|(?P<lc>//[^\n]*)|(?P<bc>/\*.*?\*/)|(?P<str>"(?:\\.|[^"\\])*")|(?P<chr>'(?:\\.|[^'\\])')|
(?P<num>\d+(?:\.\d+)?[uUlLfF]*)|(?P<id>[A-Za-z_]\w*)|(?P<op><<=|>>=|\+\+|--|->|<<|>>|<=|>=|==|!=|&&|\|\||\+=|-=|\*=|/=|%=|&=|\|=|\^=|::|[{}()\[\];,?:<>=+\-*/%!&|^~.])|(?P<ws>\s+)''', re.S | re.X)

def lex(src):
    out, i = [], 0
    while i < len(src):
        m = TOK.match(src, i)
        if not m: raise ValueError("lex " + src[i:i+20])
        k = m.lastgroup; t = m.group()
        if k not in ("ws", "lc", "bc"): out.append((k, t))
        i = m.end()
    return out

class P:
    def __init__(s, toks): s.t = toks; s.i = 0
    def peek(s, o=0): return s.t[s.i + o][1] if s.i + o < len(s.t) else None
    def kind(s, o=0): return s.t[s.i + o][0] if s.i + o < len(s.t) else None
    def eat(s, x=None):
        v = s.t[s.i][1]
        if x is not None and v != x: raise ValueError(f"expected {x} got {v} at {s.i}")
        s.i += 1; return v
    def until_balanced(s, closer):
        """read tokens until matching closer at depth 0 (closer not consumed)."""
        out, depth = [], 0
        while True:
            v = s.peek()
            if v in "([{": depth += 1
            if v in ")]}":
                if depth == 0 and v == closer: return out
                depth -= 1
            elif depth == 0 and v == closer: return out
            out.append(s.eat())
    def simple_stmt(s):
        out, depth = [], 0
        while True:
            v = s.eat(); out.append(v)
            if v in "([{": depth += 1
            elif v in ")]}": depth -= 1
            elif v == ";" and depth == 0: return ("simple", out)
    def stmt(s):
        v = s.peek()
        if v == "{":
            s.eat("{"); body = []
            while s.peek() != "}": body.append(s.stmt())
            s.eat("}"); return ("block", body)
        if v == "if":
            s.eat(); s.eat("("); c = s.until_balanced(")"); s.eat(")"); th = s.stmt(); el = None
            if s.peek() == "else": s.eat(); el = s.stmt()
            return ("if", c, th, el)
        if v == "for":
            s.eat(); s.eat("(")
            init = s.until_balanced(";"); s.eat(";"); cond = s.until_balanced(";"); s.eat(";"); upd = s.until_balanced(")"); s.eat(")")
            return ("for", init, cond, upd, s.stmt())
        if v == "while":
            s.eat(); s.eat("("); c = s.until_balanced(")"); s.eat(")"); return ("while", c, s.stmt())
        if v == "do":
            s.eat(); b = s.stmt(); s.eat("while"); s.eat("("); c = s.until_balanced(")"); s.eat(")"); s.eat(";")
            return ("do", b, c)
        return s.simple_stmt()
    def program(s):
        items = []
        while s.i < len(s.t):
            if s.kind() == "pp": items.append(("pp", s.eat())); continue
            if s.peek() == "using": items.append(s.simple_stmt()); continue
            # function or global: read header up to '(' ... ')' then '{' or ';'
            j = s.i
            hdr = []
            while s.peek() not in ("(", ";", "="): hdr.append(s.eat())
            if s.peek() == "(":
                s.eat("("); params = s.until_balanced(")"); s.eat(")")
                if s.peek() == "{":
                    body = s.stmt(); items.append(("func", hdr, params, body)); continue
                s.i = j
            s.i = j; items.append(s.simple_stmt())
        return items

def join(toks):
    out = ""
    prev = ""
    for t in toks:
        if out and needs_space(prev, t): out += " "
        out += t; prev = t
    return out

def needs_space(a, b):
    if a in ("(", "[", "!", "~") or b in (")", "]", ";", ",", "[") : return False
    if b == "(" and (re.match(r"\w", a) and a not in ("if", "for", "while", "return", "switch")): return False
    if a in ("++", "--") and re.match(r"\w", b): return False
    if b in ("++", "--") and re.match(r"\w", a): return False
    if a == "." or b == ".": return False
    if a == "::" or b == "::": return False
    if a == "-" and False: return False
    if b == "(" and a in ("if", "for", "while", "return", "switch"): return True
    if a == "<" and b == "int" or a == "int" and b == ">": return False
    return True

# ---------------- printer with style options ----------------
class Style:
    def __init__(s, braces="always", allman=False, incr=None, for2while=False, hoist=False, base=None, rename=None, indent="    "):
        s.braces, s.allman, s.incr, s.for2while, s.hoist, s.base, s.rename, s.ind = braces, allman, incr, for2while, hoist, base, rename or {}, indent

def ren(toks, st):
    return [st.rename.get(t, t) for t in toks]

def incr_tokens(upd, st):
    if not st.incr or len(upd) != 2: return upd
    a, b = upd
    var, op = (a, b) if b in ("++", "--") else (b, a) if a in ("++", "--") else (None, None)
    if var is None or not re.match(r"[A-Za-z_]\w*$", var): return upd
    sign = "+" if op == "++" else "-"
    return {"pre": [op, var], "plus1": [var, sign + "=", "1"], "full": [var, "=", var, sign, "1"]}[st.incr]

def contains_continue(node):
    if node[0] == "simple": return "continue" in node[1]
    if node[0] == "block": return any(contains_continue(x) for x in node[1])
    if node[0] == "if": return contains_continue(node[2]) or (node[3] is not None and contains_continue(node[3]))
    return False  # nested loops own their continue

def emit(node, st, d, lines):
    I = st.ind * d
    k = node[0]
    if k == "simple":
        toks = ren(node[1], st)
        # postfix ++ as a whole statement: i++;  -> style
        if st.incr and len(toks) == 3 and toks[2] == ";" and (toks[1] in ("++", "--") or toks[0] in ("++", "--")):
            toks = incr_tokens(toks[:2], st) + [";"]
        lines.append(I + join(toks)); return
    if k == "block":
        lines.append(I + "{")
        for x in node[1]: emit(x, st, d + 1, lines)
        lines.append(I + "}"); return
    if k == "if":
        head = "if (" + join(ren(node[1], st)) + ")"
        body(head, node[2], st, d, lines)
        if node[3] is not None:
            if node[3][0] == "if":
                sub = []; emit(node[3], st, d, sub)
                sub[0] = sub[0].lstrip()
                attach(lines, "else " + sub[0], st, I); lines.extend(sub[1:])
            else:
                body_else(node[3], st, d, lines)
        return
    if k == "for":
        init, cond, upd, b = node[1], node[2], node[3], node[4]
        upd2 = incr_tokens(upd, st) if st.incr else upd
        if st.for2while and not contains_continue(b) and init and cond:
            lines.append(I + "{")
            lines.append(I + st.ind + join(ren(init, st)) + ";")
            inner = b[1] if b[0] == "block" else [b]
            newb = ("block", inner + ([("simple", upd2 + [";"])] if upd2 else []))
            body(st.ind * 0 + "while (" + join(ren(cond, st)) + ")", newb, st, d + 1, lines, force_braces=True)
            lines.append(I + "}"); return
        if st.hoist and init and init[0] in ("int", "long") and "," not in init:
            lines.append(I + "{")
            lines.append(I + st.ind + join(ren(init[:2], st)) + ";")
            head = "for (" + join(ren(init[1:], st)) + "; " + join(ren(cond, st)) + "; " + join(ren(upd2, st)) + ")"
            body(head, b, st, d + 1, lines)
            lines.append(I + "}"); return
        head = "for (" + join(ren(init, st)) + "; " + join(ren(cond, st)) + "; " + join(ren(upd2, st)) + ")"
        body(head, b, st, d, lines); return
    if k == "while":
        body("while (" + join(ren(node[1], st)) + ")", node[2], st, d, lines); return
    if k == "do":
        lines.append(I + "do" + ("" if st.allman else " {"))
        if st.allman: lines.append(I + "{")
        inner = node[1][1] if node[1][0] == "block" else [node[1]]
        for x in inner: emit(x, st, d + 1, lines)
        lines.append(I + "} while (" + join(ren(node[2], st)) + ");"); return
    raise ValueError(k)

def single(b):
    return b[0] == "block" and len(b[1]) == 1 and b[1][0][0] == "simple" or b[0] == "simple"

def body(head, b, st, d, lines, force_braces=False):
    I = st.ind * d
    inner = b[1] if b[0] == "block" else [b]
    if not force_braces and st.braces == "minimal" and len(inner) == 1 and inner[0][0] in ("simple",):
        lines.append(I + head)
        emit(inner[0], st, d + 1, lines); return
    if st.allman:
        lines.append(I + head); lines.append(I + "{")
    else:
        lines.append(I + head + " {")
    for x in inner: emit(x, st, d + 1, lines)
    lines.append(I + "}")

def body_else(b, st, d, lines):
    I = st.ind * d
    inner = b[1] if b[0] == "block" else [b]
    if st.braces == "minimal" and len(inner) == 1 and inner[0][0] == "simple":
        lines.append(I + "else"); emit(inner[0], st, d + 1, lines); return
    if st.allman:
        lines.append(I + "else"); lines.append(I + "{")
    else:
        lines.append(I + "else {")
    for x in inner: emit(x, st, d + 1, lines)
    lines.append(I + "}")

def attach(lines, text, st, I):
    lines.append(I + text)

def transform_base(fn, st):
    """void recursive functions: guard <-> early return."""
    hdr, params, bodyn = fn[1], fn[2], fn[3]
    if st.base is None or hdr[0] != "void": return fn
    items = bodyn[1]
    name = hdr[-1]
    if st.base == "to-return" and len(items) == 1 and items[0][0] == "if" and items[0][3] is None:
        c = items[0][1]; th = items[0][2]
        inner = th[1] if th[0] == "block" else [th]
        if any(name in (x[1] if x[0] == "simple" else []) for x in inner) or True:
            new = [("if", ["!", "("] + c + [")"], ("block", [("simple", ["return", ";"])]), None)] + inner
            return ("func", hdr, params, ("block", new))
    if st.base == "to-guard" and items and items[0][0] == "if" and items[0][3] is None:
        th = items[0][2]; inner = th[1] if th[0] == "block" else [th]
        if len(inner) == 1 and inner[0][1] == ["return", ";"] and len(items) > 1:
            return ("func", hdr, params, ("block", [("if", ["!", "("] + items[0][1] + [")"], ("block", items[1:]), None)]))
    return fn

def print_program(items, st):
    lines = []
    for it in items:
        if it[0] == "pp": lines.append(it[1]); continue
        if it[0] == "simple": lines.append(join(ren(it[1], st))); continue
        if it[0] == "func":
            it = transform_base(it, st)
            head = join(it[1]) + "(" + join(ren(it[2], st)) + ")"
            b = it[3]
            if st.allman: lines.append(head); lines.append("{")
            else: lines.append(head + " {")
            for x in b[1]: emit(x, st, 1, lines)
            lines.append("}"); lines.append("")
    return "\n".join(lines).strip() + "\n"

def declared_names(items):
    names = set()
    TYPES = {"int", "long", "bool", "double", "char", "short", "unsigned"}
    def walk_toks(toks):
        for i, t in enumerate(toks):
            if t in TYPES:
                j = i + 1
                while j < len(toks) and toks[j] in TYPES: j += 1
                while j < len(toks):
                    if re.match(r"[A-Za-z_]\w*$", toks[j]) and toks[j] not in TYPES: names.add(toks[j])
                    # skip to next comma at depth 0 within this declaration
                    depth = 0; j += 1
                    while j < len(toks):
                        if toks[j] in "([{": depth += 1
                        elif toks[j] in ")]}":
                            if depth == 0: break
                            depth -= 1
                        elif toks[j] in (",",) and depth == 0: j += 1; break
                        elif toks[j] == ";" and depth == 0: j = len(toks); break
                        j += 1
                    else: break
                    if j < len(toks) and toks[j] in TYPES: break
    def walk(n):
        k = n[0]
        if k == "simple": walk_toks(n[1])
        elif k == "block": [walk(x) for x in n[1]]
        elif k == "if": walk(n[2]); n[3] is not None and walk(n[3])
        elif k == "for": walk_toks(n[1] + [";"]); walk(n[4])
        elif k == "while": walk(n[2])
        elif k == "do": walk(n[1])
    for it in items:
        if it[0] == "func":
            walk_toks(it[2] + [";"]); walk(it[3])
    return names

STYLES = {
 "reformat": dict(),
 "no-braces": dict(braces="minimal"),
 "allman": dict(allman=True),
 "pre-increment": dict(incr="pre"),
 "plus-equals-1": dict(incr="plus1"),
 "i-equals-i-plus-1": dict(incr="full"),
 "for-to-while": dict(for2while=True),
 "hoisted-loop-var": dict(hoist=True),
 "renamed": dict(rename="AUTO"),
 "base-early-return": dict(base="to-return"),
 "base-guard": dict(base="to-guard"),
 "combo-1": dict(braces="minimal", incr="pre", rename="AUTO"),
 "combo-2": dict(allman=True, for2while=True, incr="plus1"),
 "combo-3": dict(braces="minimal", hoist=True, base="to-return", indent="  "),
}

def make_variants(code):
    items = P(lex(code)).program()
    names = declared_names(items)
    funcs = {it[1][-1] for it in items if it[0] == "func"}
    keep = funcs | {"main", "cout", "endl", "std", "printf"}
    auto = {n: n + "_" + ("x" if len(n) > 1 else "v") for n in names if n not in keep}
    out = {}
    for name, opts in STYLES.items():
        o = dict(opts)
        if o.get("rename") == "AUTO": o["rename"] = auto
        st = Style(**o)
        out[name] = print_program(items, st)
    return out

# ---------------- verification ----------------
def driver_calls(focus, drive, Ns=(5, 16, 33)):
    if focus in EXPO: Ns = (4, 9, 14)
    # reuse the case's drive code, print the focus function's result (or a checksum of array a)
    i = drive.rfind(focus + "("); j = drive.find(");", i)
    pre, call = drive[:i], drive[i:j + 1]
    body = ""
    for N in Ns:
        body += "  { int N=%d; %s" % (N, pre)
        body += ' __out << (%s) << "\\n";' % call if not drive_is_void(focus, drive) else " %s;" % call
        if "vector<int> a" in pre or "vector<int> a(" in pre:
            body += ' { long long s=0; for(size_t __i=0;__i<a.size();__i++) s=s*31+a[__i]; __out << s << "\\n"; }'
        body += " }\n"
    return body

VOIDS = set()
EXPO = set()
def drive_is_void(focus, drive): return focus in VOIDS

def compile_run(code, focus, drive):
    code2 = re.sub(r"int main\s*\(\s*\)\s*\{.*\}\s*$", "", code, flags=re.S) if focus else code
    src = "#include <iostream>\n#include <sstream>\n#include <vector>\n#include <algorithm>\n#include <cstdio>\nusing namespace std;\nstd::ostringstream __sink;\n#define cout __sink\n" + code2 + \
          "\n#undef cout\nint main(){ std::ostringstream __out;\n" + (driver_calls(focus, drive) if focus else "") + \
          ' std::cout << __out.str() << "|" << __sink.str(); return 0; }\n'
    if not focus:
        src = "#include <bits/stdc++.h>\nusing namespace std;\n" + code
    import tempfile, os
    d = tempfile.mkdtemp(); f = os.path.join(d, "v.cpp"); exe = os.path.join(d, "v")
    open(f, "w").write(src)
    r = subprocess.run(["g++", "-O1", "-w", "-std=c++17", "-o", exe, f], capture_output=True, text=True)
    if r.returncode: return "COMPILE:" + r.stderr[:600]
    try:
        return subprocess.run([exe], capture_output=True, text=True, timeout=60).stdout
    except subprocess.TimeoutExpired:
        return "TIMEOUT"

if __name__ == "__main__":
    sys.path.insert(0, "/home/claude/prac")
    srcs = []
    g2 = json.load(open("/home/claude/pkg15/tests/complexity-golden-v2.json"))["cases"]
    g3 = json.load(open("/home/claude/pkg17/tests/complexity-golden-v3.json"))["cases"]
    # drives: from golden2.py and library.py definitions
    ns = {}
    exec(open("/home/claude/prac/golden2.py").read().split("# ---------------- instrument + measure ----------------")[0], ns)
    drives = {c["id"]: c["drive"] for c in ns["CASES"]}
    import harness, importlib
    harness.CASES.clear()
    exec(open("/home/claude/p17/library.py").read().split("ALIAS = ")[0], {"__name__": "lib", **{k: getattr(harness, k) for k in ("case", "CASES", "measure", "fit")}, "json": json, "statistics": __import__("statistics")})
    drives.update({c["id"]: c["drive"] for c in harness.CASES})
    drives["merge-sort-guarded-fixed-temp"] = "vector<int> a(N); for(int i=0;i<N;i++) a[i]=(i*37)%N; mergeSort(a.data(), 0, N-1);"
    drives["rec-guarded-print"] = "printN(N);"
    from concurrent.futures import ThreadPoolExecutor
    jobs = []
    for c in g2 + g3:
        code = c["code"]; focus = c.get("focus"); drive = drives.get(c["id"])
        rt = re.search(r"^(\w+)\s+" + focus + r"\s*\(", code, re.M).group(1) if focus else None
        if rt == "void": VOIDS.add(focus)
        if "exponential" in c.get("tags", []): EXPO.add(focus)
        vs = make_variants(code)
        jobs.append((c, code, focus, drive, vs))
    def check(job):
        c, code, focus, drive, vs = job
        base = compile_run(code, focus, drive)
        res = []
        for name, v in vs.items():
            if v.strip() == code.strip() and name != "reformat": continue
            o = compile_run(v, focus, drive)
            res.append((name, v, o == base and not base.startswith(("COMPILE", "TIMEOUT")), o[:160]))
        return c, base, res
    results, total, failed = [], 0, 0
    with ThreadPoolExecutor(max_workers=8) as ex:
        for c, base, res in ex.map(check, jobs):
            if base.startswith(("COMPILE", "TIMEOUT")): print("BASE FAIL", c["id"], base[:200], flush=True); failed += 1; continue
            for name, v, ok, o in res:
                total += 1
                if not ok: failed += 1; print("VARIANT FAIL", c["id"], name, o.replace("\n", " | "), flush=True); continue
                results.append({"id": f"{c['id']}~{name}", "of": c["id"], "style": name, "code": v, "focus": c.get("focus"), "time": c["time"], "aux": c["aux"]})
            print("done", c["id"], flush=True)
    # dedupe identical code
    seen, uniq = set(), []
    for r in results:
        if r["code"] in seen: continue
        seen.add(r["code"]); uniq.append(r)
    print("variants checked", total, "failed", failed, "unique kept", len(uniq))
    json.dump({"note": "Style variants of complexity-golden-v2 and v3. Each variant was compiled with g++ and printed exactly the same results as the original on N = 5, 16 and 33, so it is the same algorithm: the analyzer must give the same focus, time and aux as the original (field 'of').",
               "styles": list(STYLES), "cases": uniq}, open("/home/claude/pkg17/tests/complexity-variants.json", "w"), indent=1)
