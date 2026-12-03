import json, math, re, subprocess, statistics
CASES=[]
def case(id, title, code, focus, size, time, aux, drive, sizes=None, note="", tags=(), inputs=None):
    CASES.append(dict(id=id, title=title, code=code.strip("\n"), focus=focus, size=size, time=time, aux=aux, drive=drive, sizes=sizes or [2**k for k in range(5, 13)], note=note, tags=list(tags), inputs=inputs or {}))

FUNC_RE = re.compile(r"^(\s*)([A-Za-z_][\w<>\*&\s]*?)\s+([A-Za-z_]\w*)\s*\(([^;]*)\)\s*\{\s*$")
def instrument(code):
    out = []
    for line in code.split("\n"):
        m = FUNC_RE.match(line)
        if m and m.group(3) not in ("if", "for", "while", "switch", "main") and not line.strip().startswith(("else", "return")):
            line += " __ops++; __Depth __dd;"
        elif re.match(r"^\s*(for|while|do)\b.*\{\s*$", line) or re.match(r"^\s*\}\s*while", line) is None and re.match(r"^\s*(for|while)\b", line) and line.rstrip().endswith("{"):
            line += " __ops++;"
        out.append(line)
    s = "\n".join(out)
    return s.replace("int main()", "int __student_main()")

def measure(c):
    if c["drive"] is None:
        return None
    src = ("#include <bits/stdc++.h>\nusing namespace std;\nlong long __ops=0; int __d=0,__md=0;\n"
           "struct __Depth{ __Depth(){ __d++; if(__d>__md) __md=__d; } ~__Depth(){ __d--; } };\n"
           + "std::ostringstream __sink;\n#define cout __sink\n" + instrument(c["code"]) + "\n#undef cout\nint main(){\n")
    for N in c["sizes"]:
        src += f"  {{ __ops=0; __md=0; int N={N}; {c['drive']} cout<<N<<' '<<__ops<<' '<<__md<<'\\n'; }}\n"
    src += "}\n"
    open("/tmp/g2.cpp", "w").write(src)
    r = subprocess.run(["g++", "-O0", "-w", "-std=c++17", "-o", "/tmp/g2", "/tmp/g2.cpp"], capture_output=True, text=True)
    if r.returncode: raise SystemExit(c["id"] + "\n" + r.stderr[:2000])
    out = subprocess.run(["/tmp/g2"], capture_output=True, text=True, timeout=120).stdout.split("\n")
    rows = [tuple(map(int, l.split())) for l in out if l.strip()]
    return rows

CAND = {
 "O(1)": lambda n: 1, "O(log N)": lambda n: math.log2(n), "O(√N)": lambda n: math.sqrt(n), "O(N)": lambda n: n,
 "O(N log N)": lambda n: n * math.log2(n), "O(N√N)": lambda n: n ** 1.5, "O(N²)": lambda n: n * n, "O(N³)": lambda n: n ** 3,
 "O(2^N)": lambda n: 2.0 ** n if n < 1000 else float("inf"),
 "O(φ^N)": lambda n: 1.618 ** n if n < 1400 else float("inf"),
}
def fit(rows, col):
    pts = [(r[0], r[col - 1]) for r in rows][-4:]
    res = {}
    for k, f in CAND.items():
        r = [y / f(n) for n, y in pts]
        res[k] = statistics.pstdev(r) / statistics.mean(r) if statistics.mean(r) else 9
    return sorted(res.items(), key=lambda kv: kv[1])

