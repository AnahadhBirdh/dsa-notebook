"""Random loop programs with measured ground truth. Each program is generated, compiled with g++ with a
counter in every loop body, run at N = 16 … 4096 and fitted. Only programs with an unambiguous fit
(best CV < 0.04 and the next class at least 4x worse) are kept, with that class as the truth."""
import random, subprocess, math, statistics, json, sys

random.seed(int(sys.argv[1]) if len(sys.argv) > 1 else 17)
CAND = {"O(1)": lambda n: 1, "O(log N)": lambda n: math.log2(n), "O(√N)": lambda n: math.sqrt(n), "O(N)": lambda n: n,
        "O(N log N)": lambda n: n * math.log2(n), "O(N√N)": lambda n: n ** 1.5, "O(N²)": lambda n: n * n,
        "O(N² log N)": lambda n: n * n * math.log2(n), "O(N³)": lambda n: n ** 3, "O((log N)²)": lambda n: math.log2(n) ** 2}
VARS = "ijkl"

def loop(depth, outer, decl_outside_ok):
    v = VARS[depth]
    o = outer[-1] if outer else None
    shape = random.choice(["up", "up", "up", "down", "double", "half", "sqrt", "up-step", "jump-outer"] if o else
                          ["up", "up", "down", "double", "half", "sqrt", "up-step", "const"])
    lo = random.choice(["0", "1"])
    hi = random.choice(["n", "n", "n / 2", "n - 1"] + ([o, o, o + " * " + o] if o else []) + ["100"] * (shape == "const"))
    if shape == "const": init, cond, upd = f"{v} = 0", f"{v} < {random.choice([10, 50, 100])}", f"{v}++"
    elif shape == "up": init, cond, upd = f"{v} = {lo}", f"{v} < {hi}", f"{v}++"
    elif shape == "up-step": init, cond, upd = f"{v} = 0", f"{v} < {hi}", f"{v} += {random.choice([2, 3])}"
    elif shape == "down": init, cond, upd = f"{v} = {hi}", f"{v} > 0", f"{v}--"
    elif shape == "double": init, cond, upd = f"{v} = 1", f"{v} < {hi}", f"{v} *= 2"
    elif shape == "half": init, cond, upd = f"{v} = {hi}", f"{v} > 1", f"{v} /= 2"
    elif shape == "sqrt": init, cond, upd = f"{v} = 1", f"{v} * {v} <= {hi}", f"{v}++"
    elif shape == "jump-outer": init, cond, upd = f"{v} = 0", f"{v} < n", f"{v} += {o}"
    if shape == "jump-outer" and o: init = f"{v} = 0"
    outside = decl_outside_ok and random.random() < 0.15 and shape in ("up", "up-step", "const")
    brk = ""
    if o and random.random() < 0.15: brk = f"if ({v} == {o}) {{ break; }}"
    return v, init, cond, upd, outside, brk, shape

def gen_program(idx):
    lines, pre = [], []
    nloops = random.choice([1, 1, 2])
    for s in range(nloops):
        depth = random.choice([1, 2, 2, 3])
        stack = []; opened = 0; outer = []
        for d in range(depth):
            v, init, cond, upd, outside, brk, shape = loop(d, outer, d > 0)
            ind = "    " * (d + 1)
            # "jump-outer" needs outer >= 1 to terminate
            if shape == "jump-outer" and outer:
                cond = f"{v} < n && {outer[-1]} > 0"
            if outside:
                pre.append(f"    long {v}{s} = 0;")
                lines.append(f"{ind}for (; {cond.replace(v, v + str(s))}; {upd.replace(v, v + str(s))}) {{ __ops++;")
                vname = v + str(s)
            else:
                lines.append(f"{ind}for (long {init.replace(v, v + str(s), 1).replace(' ' + v + ' ', ' ' + v + str(s) + ' ')}; {cond.replace(v, v + str(s))}; {upd.replace(v, v + str(s))}) {{ __ops++;")
                vname = v + str(s)
            if brk: lines.append(ind + "    " + brk.replace(v + " ==", vname + " ==").replace("== " + (outer[-1] if outer else ""), "== " + (outer[-1] if outer else "")))
            outer.append(vname)
        lines.append("    " * (depth + 1) + "c++;")
        for d in range(depth - 1, -1, -1): lines.append("    " * (d + 1) + "}")
        # replace outer names used in hi expressions (they were generated before suffixing)
    body = "\n".join(lines)
    # outer variable references were generated with bare names (i, j...); map to suffixed names per segment
    code = f"long f{idx}(long n) {{\n    long c = 0;\n" + "\n".join(pre) + "\n" + body + "\n    return c;\n}"
    return code

def fix_names(code):
    # bare outer refs like ' i ' or ' i)' inside a segment refer to the same segment's suffixed var:
    out = []
    seg = None
    for line in code.split("\n"):
        import re
        m = re.search(r"for \((?:long )?([ijkl])(\d)", line) or re.search(r"for \(; ([ijkl])(\d)", line)
        if m: seg = m.group(2)
        if seg is not None:
            line = re.sub(r"(?<![\w])([ijkl])(?![\w\d])", lambda mm: mm.group(1) + seg, line)
        out.append(line)
    return "\n".join(out)

def build(n_programs):
    progs = []
    for i in range(n_programs):
        progs.append(fix_names(gen_program(i)))
    return progs

def measure(progs, Ns=(16, 32, 64, 128, 256, 512, 1024, 2048, 4096)):
    src = "#include <bits/stdc++.h>\nusing namespace std;\nlong long __ops=0;\n" + "\n".join(progs) + "\nint main(){\n"
    for i in range(len(progs)):
        src += "  { bool stop=false; for(long N : {%s}) { if(stop) break; __ops=0; auto t0=chrono::steady_clock::now(); f%d(N); double s=chrono::duration<double>(chrono::steady_clock::now()-t0).count(); printf(\"%d %%ld %%lld\\n\", N, __ops); if(s>0.5) stop=true; } }\n" % (",".join(map(str, Ns)), i, i)
    src += "}\n"
    open("/tmp/fz.cpp", "w").write(src)
    r = subprocess.run(["g++", "-O0", "-w", "-o", "/tmp/fz", "/tmp/fz.cpp"], capture_output=True, text=True)
    if r.returncode: raise SystemExit(r.stderr[:3000])
    out = subprocess.run(["/tmp/fz"], capture_output=True, text=True, timeout=600).stdout
    rows = {}
    for l in out.split("\n"):
        if l.strip():
            i, n, ops = map(int, l.split()); rows.setdefault(i, []).append((n, ops))
    return rows

def classify(rows):
    pts = [r for r in rows if r[1] > 0][-5:]
    if len(pts) < 5: return None
    res = {}
    for k, f in CAND.items():
        r = [y / f(n) for n, y in pts]
        m = statistics.mean(r)
        res[k] = statistics.pstdev(r) / m if m else 9
    order = sorted(res.items(), key=lambda kv: kv[1])
    (b, cb), (s2, c2) = order[0], order[1]
    if cb < 0.04 and c2 > 4 * max(cb, 0.005): return b
    return None

if __name__ == "__main__":
    N = int(sys.argv[2]) if len(sys.argv) > 2 else 400
    progs = build(N)
    rows = measure(progs)
    kept = []
    for i, code in enumerate(progs):
        cls = classify(rows.get(i, []))
        if cls:
            clean = code.replace(" __ops++;", "")
            kept.append({"id": f"fuzz-{i}", "code": clean, "focus": f"f{i}", "size": "n", "time": cls, "aux": "O(1)",
                         "measured": {"N": [r[0] for r in rows[i]], "work": [r[1] for r in rows[i]]}})
    from collections import Counter
    print("generated", N, "kept", len(kept), Counter(k["time"] for k in kept))
    json.dump({"note": "Random loop programs. Each was compiled with g++ with a counter in every loop body and run at N = 16 … 4096; kept only when one complexity class fits clearly (CV < 0.04, next class ≥ 4× worse). The analyzer must give exactly 'time', or say it can't determine / give an upper bound that is NOT smaller than 'time'. A different exact answer is a failure.",
               "cases": kept}, open("/home/claude/pkg17/tests/complexity-fuzz.json", "w"), indent=1)
