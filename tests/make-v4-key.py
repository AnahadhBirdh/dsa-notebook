"""v4 (STL + LeetCode) answer key. For every program:
 - sampleOutput: what g++ prints for a small fixed input (the interpreter must print exactly this);
 - measured loop/call counts with the instrumented harness (loops only: library costs are not counted);
 - a timing fit at -O2 for growing N (to confirm the library costs from the cost model);
 - time/aux: expected verdict = loop counts + library costs from the C++ standard (cost model)."""
import json, math, re, subprocess, statistics
from harness import instrument

C = []
def case(id, title, code, focus, size, time, aux, drive, sample_main, timeNs, note="", tags=(), kind="exact", unordered_order=False):
    C.append(dict(id=id, title=title, code=code.strip("\n"), focus=focus, size=size, time=time, aux=aux, drive=drive,
                  sample_main=sample_main, timeNs=timeNs, note=note, tags=list(tags), kind=kind, unordered_order=unordered_order))

BIG = [10**4 * 2**k for k in range(0, 7)]          # 1e4 .. 6.4e5
SQ = [500 * 2**k for k in range(0, 6)]             # quadratic traps: 500 .. 16000

case("lc-two-sum", "Two Sum (LeetCode, unordered_map)", r"""
class Solution {
public:
    vector<int> twoSum(vector<int>& nums, int target) {
        unordered_map<int, int> pos;
        for (int i = 0; i < nums.size(); i++) {
            int need = target - nums[i];
            if (pos.find(need) != pos.end()) {
                return {pos[need], i};
            }
            pos[nums[i]] = i;
        }
        return {};
    }
};""", "Solution::twoSum", "nums", "O(N)", "O(N)",
 "vector<int> v(N); for(int i=0;i<N;i++) v[i]=i; Solution s; s.twoSum(v, -5);",
 'Solution s; vector<int> v = {2, 7, 11, 15}; vector<int> r = s.twoSum(v, 9); cout << r[0] << " " << r[1];', BIG,
 note="Average O(1) per hash operation → O(N) average; worst case O(N²) with many collisions. Aux: the map can hold N entries.",
 tags=["leetcode", "hash-lookup", "pass-by-reference"], kind="average")

case("contains-duplicate", "Contains duplicate (unordered_set)", r"""
bool containsDuplicate(vector<int>& nums) {
    unordered_set<int> seen;
    for (int x : nums) {
        if (seen.count(x)) {
            return true;
        }
        seen.insert(x);
    }
    return false;
}""", "containsDuplicate", "nums", "O(N)", "O(N)",
 "vector<int> v(N); for(int i=0;i<N;i++) v[i]=i; containsDuplicate(v);",
 'vector<int> v = {1, 2, 3, 1}; cout << containsDuplicate(v);', BIG,
 note="Worst-case input: all distinct (no early return). Average O(1) per set operation.", tags=["hash-lookup", "range-for"], kind="average")

case("find-duplicates-print", "Print duplicates (the student's unordered_set program)", r"""
#include <iostream>
#include <unordered_set>
using namespace std;

void findDuplicates(int arr[], int n) {
    unordered_set<int> seen;

    for (int i = 0; i < n; i++) {
        if (seen.find(arr[i]) != seen.end()) {
            cout << arr[i] << " ";
        }
        else {
            seen.insert(arr[i]);
        }
    }
}

int main() {
    int arr[] = {10, 20, 30, 20, 40, 10, 50};
    int n = 7;

    findDuplicates(arr, n);

    return 0;
}""", "findDuplicates", "n", "O(N)", "O(N)",
 "vector<int> v(N); for(int i=0;i<N;i++) v[i]=i/2; findDuplicates(v.data(), N);",
 None, BIG, note="Prints 20 10. Average O(N) time, O(N) extra space for seen.", tags=["hash-lookup", "main-driver"], kind="average")

case("count-unique-sort", "Count distinct values by sorting", r"""
int countDistinct(vector<int> a) {
    sort(a.begin(), a.end());
    int c = 0;
    for (int i = 0; i < a.size(); i++) {
        if (i == 0 || a[i] != a[i - 1]) {
            c++;
        }
    }
    return c;
}""", "countDistinct", "a", "O(N log N)", "O(N)",
 "vector<int> v(N); for(int i=0;i<N;i++) v[i]=(i*7919)%N; countDistinct(v);",
 'cout << countDistinct({3, 1, 3, 2, 1});', BIG,
 note="sort is O(N log N). a is passed BY VALUE: the call copies the vector (O(N) time, O(N) extra space). With vector<int>& a it would be O(log N) extra (sort's stack) but it would change the caller's vector.",
 tags=["sort-then-scan", "pass-by-value"])

case("freq-map", "Frequency of each value with map (sorted output)", r"""
void printFreq(vector<int>& a) {
    map<int, int> freq;
    for (int x : a) {
        freq[x]++;
    }
    for (auto& p : freq) {
        cout << p.first << ":" << p.second << " ";
    }
}""", "printFreq", "a", "O(N log N)", "O(N)",
 "vector<int> v(N); for(int i=0;i<N;i++) v[i]=i; printFreq(v);",
 'vector<int> v = {5, 1, 5, 3, 1, 5}; printFreq(v);', BIG,
 note="map operations are O(log K) (K = distinct keys ≤ N) → O(N log N) worst case; iteration is in sorted key order.", tags=["map", "range-for"])

case("prefix-vector", "Prefix sums into a new vector (push_back)", r"""
vector<long long> prefix(vector<int>& a) {
    vector<long long> pf;
    long long s = 0;
    for (int x : a) {
        s += x;
        pf.push_back(s);
    }
    return pf;
}""", "prefix", "a", "O(N)", "O(1)",
 "vector<int> v(N,1); prefix(v);",
 'vector<int> v = {3, 1, 4, 1, 5}; vector<long long> p = prefix(v); for (long long x : p) cout << x << " ";', BIG,
 note="push_back is O(1) amortised. pf is the OUTPUT (returned), so it is not auxiliary: aux O(1). Total space O(N).", tags=["push-back", "output-container"])

case("grid-sum", "Sum of a grid (vector<vector<int>>)", r"""
long long gridSum(vector<vector<int>>& g) {
    long long s = 0;
    for (int i = 0; i < g.size(); i++) {
        for (int j = 0; j < g[i].size(); j++) {
            s += g[i][j];
        }
    }
    return s;
}""", "gridSum", "g", "O(N·M)", "O(1)",
 "vector<vector<int>> g(N/100+1, vector<int>(100, 1)); gridSum(g);",
 'vector<vector<int>> g = {{1, 2, 3}, {4, 5, 6}}; cout << gridSum(g);', BIG,
 note="N rows × M columns. (Measured with M = 100 fixed, so it grows like N.)", tags=["2d-vector", "two-sizes"])

case("merge-intervals", "Merge overlapping intervals (vector<pair> + sort)", r"""
vector<pair<int, int>> mergeIntervals(vector<pair<int, int>> v) {
    sort(v.begin(), v.end());
    vector<pair<int, int>> res;
    for (auto& p : v) {
        if (!res.empty() && p.first <= res.back().second) {
            res.back().second = max(res.back().second, p.second);
        } else {
            res.push_back(p);
        }
    }
    return res;
}""", "mergeIntervals", "v", "O(N log N)", "O(N)",
 "vector<pair<int,int>> v(N); for(int i=0;i<N;i++) v[i]={(i*7919)%N, (i*7919)%N+2}; mergeIntervals(v);",
 'vector<pair<int, int>> v = {{1, 3}, {8, 10}, {2, 6}, {15, 18}}; for (auto& p : mergeIntervals(v)) cout << p.first << "-" << p.second << " ";', BIG,
 note="Sorting pairs compares .first then .second. v is by value (copy O(N)).", tags=["pair", "sort-then-scan", "pass-by-value"])

case("two-pointer-vector", "Pair with sum k in a sorted vector", r"""
bool pairSum(vector<int>& a, int k) {
    int i = 0, j = a.size() - 1;
    while (i < j) {
        if (a[i] + a[j] == k) {
            return true;
        } else if (a[i] + a[j] < k) {
            i++;
        } else {
            j--;
        }
    }
    return false;
}""", "pairSum", "a", "O(N)", "O(1)",
 "vector<int> v(N); for(int i=0;i<N;i++) v[i]=2*i; pairSum(v, -1);",
 'vector<int> v = {1, 3, 4, 6, 9}; cout << pairSum(v, 10) << pairSum(v, 2);', BIG, tags=["two-pointers"])

case("longest-consecutive", "Longest consecutive sequence (unordered_set)", r"""
int longestConsecutive(vector<int>& nums) {
    unordered_set<int> s(nums.begin(), nums.end());
    int best = 0;
    for (int x : s) {
        if (!s.count(x - 1)) {
            int len = 1;
            while (s.count(x + len)) {
                len++;
            }
            best = max(best, len);
        }
    }
    return best;
}""", "longestConsecutive", "nums", "O(N)", "O(N)",
 "vector<int> v(N); for(int i=0;i<N;i++) v[i]=i; longestConsecutive(v);",
 'vector<int> v = {100, 4, 200, 1, 3, 2}; cout << longestConsecutive(v);', BIG,
 note="Looks like a nested loop, but the inner while only runs from the start of each run: each value is visited at most twice → O(N) average. Trap: not O(N²).",
 tags=["hash-lookup", "amortised-inner-loop", "trap-looks-quadratic"], kind="average")

case("subarray-sum-k", "Count subarrays with sum k (prefix sums + unordered_map)", r"""
int subarraySum(vector<int>& nums, int k) {
    unordered_map<int, int> cnt;
    cnt[0] = 1;
    int sum = 0, ans = 0;
    for (int x : nums) {
        sum += x;
        if (cnt.count(sum - k)) {
            ans += cnt[sum - k];
        }
        cnt[sum]++;
    }
    return ans;
}""", "subarraySum", "nums", "O(N)", "O(N)",
 "vector<int> v(N,1); subarraySum(v, 3);",
 'vector<int> v = {1, 1, 1}; cout << subarraySum(v, 2);', BIG, tags=["hash-lookup", "prefix-sum"], kind="average")

case("window-distinct", "Distinct elements in every window of size k", r"""
vector<int> distinctInWindows(vector<int>& a, int k) {
    unordered_map<int, int> freq;
    vector<int> res;
    for (int i = 0; i < a.size(); i++) {
        freq[a[i]]++;
        if (i >= k) {
            freq[a[i - k]]--;
            if (freq[a[i - k]] == 0) {
                freq.erase(a[i - k]);
            }
        }
        if (i >= k - 1) {
            res.push_back(freq.size());
        }
    }
    return res;
}""", "distinctInWindows", "a", "O(N)", "O(K)",
 "vector<int> v(N); for(int i=0;i<N;i++) v[i]=i%50; distinctInWindows(v, 100);",
 'vector<int> v = {1, 2, 1, 3, 4, 2, 3}; for (int x : distinctInWindows(v, 4)) cout << x << " ";', BIG,
 note="The map holds at most k keys → aux O(K); res is the output.", tags=["sliding-window", "hash-lookup"], kind="average")

case("top-k-frequent", "Top k frequent values (map + sort pairs)", r"""
vector<int> topK(vector<int>& a, int k) {
    unordered_map<int, int> f;
    for (int x : a) {
        f[x]++;
    }
    vector<pair<int, int>> v;
    for (auto& p : f) {
        v.push_back({-p.second, p.first});
    }
    sort(v.begin(), v.end());
    vector<int> res;
    for (int i = 0; i < k && i < v.size(); i++) {
        res.push_back(v[i].second);
    }
    return res;
}""", "topK", "a", "O(N log N)", "O(N)",
 "vector<int> v(N); for(int i=0;i<N;i++) v[i]=i; topK(v, 3);",
 'vector<int> v = {1, 1, 1, 2, 2, 3}; for (int x : topK(v, 2)) cout << x << " ";', BIG,
 note="Sorting up to N distinct pairs dominates. Ties are broken by value (pair comparison), so the output is deterministic.", tags=["hash-lookup", "sort-then-scan", "pair"])

case("lc-binary-search", "Binary search (LeetCode, vector)", r"""
class Solution {
public:
    int search(vector<int>& nums, int target) {
        int lo = 0, hi = nums.size() - 1;
        while (lo <= hi) {
            int mid = lo + (hi - lo) / 2;
            if (nums[mid] == target) {
                return mid;
            }
            if (nums[mid] < target) {
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
        }
        return -1;
    }
};""", "Solution::search", "nums", "O(log N)", "O(1)",
 "vector<int> v(N); for(int i=0;i<N;i++) v[i]=i; Solution s; s.search(v, -3);",
 'Solution s; vector<int> v = {-1, 0, 3, 5, 9, 12}; cout << s.search(v, 9) << " " << s.search(v, 2);', BIG, tags=["leetcode", "binary-search"])

case("erase-front-loop", "Remove from the front with erase (trap)", r"""
long long drainFront(vector<int> v) {
    long long s = 0;
    while (!v.empty()) {
        s += v[0];
        v.erase(v.begin());
    }
    return s;
}""", "drainFront", "v", "O(N²)", "O(N)",
 "vector<int> v(N,1); drainFront(v);",
 'cout << drainFront({1, 2, 3, 4});', SQ,
 note="erase(begin()) shifts every remaining element: O(N) each, N times → O(N²). Use a pointer/index or a deque instead.",
 tags=["trap-erase-front", "pass-by-value"])

case("insert-front-loop", "Insert at the front (trap)", r"""
vector<int> reversedCopy(vector<int>& a) {
    vector<int> r;
    for (int x : a) {
        r.insert(r.begin(), x);
    }
    return r;
}""", "reversedCopy", "a", "O(N²)", "O(1)",
 "vector<int> v(N,1); reversedCopy(v);",
 'vector<int> v = {1, 2, 3}; for (int x : reversedCopy(v)) cout << x << " ";', SQ,
 note="insert(begin()) shifts everything: O(N²). push_back then reverse would be O(N). r is the output, so aux O(1).", tags=["trap-insert-front", "output-container"])

case("pass-by-value-recursion", "Recursive sum that copies the vector each call (trap)", r"""
long long sumFrom(vector<int> v, int i) {
    if (i == v.size()) {
        return 0;
    }
    return v[i] + sumFrom(v, i + 1);
}""", "sumFrom", "v", "O(N²)", "O(N²)",
 "vector<int> v(N,1); sumFrom(v, 0);",
 'cout << sumFrom({1, 2, 3, 4}, 0);', [200 * 2**k for k in range(0, 5)],
 note="Each call copies the whole vector (by value): N calls × N copies = O(N²) time, and N stack frames each holding a copy = O(N²) memory. With const vector<int>& v: O(N) time, O(N) stack.",
 tags=["trap-pass-by-value", "recursion"])

case("set-sorted-unique", "Sorted unique values with set", r"""
vector<int> sortedUnique(vector<int>& a) {
    set<int> s;
    for (int x : a) {
        s.insert(x);
    }
    return vector<int>(s.begin(), s.end());
}""", "sortedUnique", "a", "O(N log N)", "O(N)",
 "vector<int> v(N); for(int i=0;i<N;i++) v[i]=(i*7919)%N; sortedUnique(v);",
 'vector<int> v = {4, 1, 4, 2, 9, 1}; for (int x : sortedUnique(v)) cout << x << " ";', BIG, tags=["set"])

case("count-pairs-diff", "Count pairs with difference k (unordered_map)", r"""
int countPairs(vector<int>& a, int k) {
    unordered_map<int, int> f;
    int c = 0;
    for (int x : a) {
        if (f.count(x - k)) {
            c += f[x - k];
        }
        if (k != 0 && f.count(x + k)) {
            c += f[x + k];
        }
        f[x]++;
    }
    return c;
}""", "countPairs", "a", "O(N)", "O(N)",
 "vector<int> v(N); for(int i=0;i<N;i++) v[i]=i; countPairs(v, 2);",
 'vector<int> v = {1, 5, 3, 4, 2}; cout << countPairs(v, 2);', BIG, tags=["hash-lookup"], kind="average")

case("kadane-vector", "Maximum subarray (LeetCode style)", r"""
class Solution {
public:
    int maxSubArray(vector<int>& nums) {
        int best = nums[0], cur = 0;
        for (int x : nums) {
            cur = max(cur + x, x);
            best = max(best, cur);
        }
        return best;
    }
};""", "Solution::maxSubArray", "nums", "O(N)", "O(1)",
 "vector<int> v(N,-1); Solution s; s.maxSubArray(v);",
 'Solution s; vector<int> v = {-2, 1, -3, 4, -1, 2, 1, -5, 4}; cout << s.maxSubArray(v);', BIG, tags=["leetcode", "range-for"])

case("rotate-matrix-vector", "Rotate an N×N matrix (vector<vector<int>>&)", r"""
void rotate(vector<vector<int>>& m) {
    int n = m.size();
    for (int i = 0; i < n; i++) {
        for (int j = i + 1; j < n; j++) {
            swap(m[i][j], m[j][i]);
        }
    }
    for (int i = 0; i < n; i++) {
        reverse(m[i].begin(), m[i].end());
    }
}""", "rotate", "m", "O(N²)", "O(1)",
 "int n=(int)sqrt((double)N); vector<vector<int>> m(n, vector<int>(n,1)); rotate(m);",
 'vector<vector<int>> m = {{1, 2, 3}, {4, 5, 6}, {7, 8, 9}}; rotate(m); for (auto& r : m) { for (int x : r) cout << x << " "; cout << "| "; }', BIG,
 note="N = side length: N² cells. (Timed with total cells growing.) reverse is O(row length).", tags=["2d-vector", "swap", "reverse"])

case("accumulate-minmax", "Sum, min and max with library calls", r"""
long long spread(vector<int>& a) {
    long long s = accumulate(a.begin(), a.end(), 0LL);
    int mn = *min_element(a.begin(), a.end());
    int mx = *max_element(a.begin(), a.end());
    return s + mx - mn;
}""", "spread", "a", "O(N)", "O(1)",
 "vector<int> v(N,1); spread(v);",
 'vector<int> v = {3, 9, 1, 4}; cout << spread(v);', BIG,
 note="No loops written, but each library call walks the vector: 3 × N → O(N). The analyzer must not say O(1).", tags=["library-loops", "trap-no-loop"])

case("lc-contains-nearby", "Contains duplicate within k (LeetCode, sliding unordered_set)", r"""
class Solution {
public:
    bool containsNearbyDuplicate(vector<int>& nums, int k) {
        unordered_set<int> win;
        for (int i = 0; i < nums.size(); i++) {
            if (win.count(nums[i])) {
                return true;
            }
            win.insert(nums[i]);
            if (win.size() > k) {
                win.erase(nums[i - k]);
            }
        }
        return false;
    }
};""", "Solution::containsNearbyDuplicate", "nums", "O(N)", "O(K)",
 "vector<int> v(N); for(int i=0;i<N;i++) v[i]=i; Solution s; s.containsNearbyDuplicate(v, 50);",
 'Solution s; vector<int> a = {1, 2, 3, 1}; vector<int> b = {1, 2, 3, 1, 2, 3}; cout << s.containsNearbyDuplicate(a, 3) << s.containsNearbyDuplicate(b, 2);', BIG,
 note="Window set holds at most k+1 values → aux O(K).", tags=["leetcode", "sliding-window", "hash-lookup"], kind="average")

# ---------------- run ----------------
HDR = "#include <bits/stdc++.h>\nusing namespace std;\n"
def strip_main(code):
    code = re.sub(r"#include[^\n]*\n|using namespace std;\n", "", code)
    return re.sub(r"int main\(\) \{.*\}\s*$", "", code, flags=re.S)

def run(src, opt="-O0", timeout=120):
    open("/tmp/s.cpp", "w").write(src)
    r = subprocess.run(["g++", opt, "-w", "-std=c++17", "-o", "/tmp/s", "/tmp/s.cpp"], capture_output=True, text=True)
    if r.returncode: raise SystemExit(r.stderr[:2500])
    return subprocess.run(["/tmp/s"], capture_output=True, text=True, timeout=timeout).stdout

def call_expr(focus, drive):
    return drive

CANDS = {"O(log N)": lambda n: math.log2(n), "O(N)": lambda n: n, "O(N log N)": lambda n: n * math.log2(n), "O(N²)": lambda n: n * n}
out = []
for c in C:
    code = c["code"]
    # 1) sample output
    if c["sample_main"] is None:
        sample = run(HDR + code if "#include" not in code else code)
    else:
        sample = run(HDR + strip_main(code) + "\nint main() { " + c["sample_main"] + " return 0; }\n")
    # 2) loop counts (instrumented, -O0)
    body = strip_main(code)
    inst = instrument(body).replace("int __student_main()", "int __sm()")
    src = HDR + "long long __ops=0; int __d=0,__md=0; struct __Depth{ __Depth(){ __d++; if(__d>__md) __md=__d; } ~__Depth(){ __d--; } };\nstd::ostringstream __sink;\n#define cout __sink\n" + inst + "\n#undef cout\nint main(){\n"
    for N in [64, 256, 1024, 4096]:
        src += "  { __ops=0; __md=0; int N=%d; %s printf(\"%%d %%lld %%d\\n\", N, __ops, __md); }\n" % (N, c["drive"])
    src += "}\n"
    rows = [tuple(map(int, l.split())) for l in run(src).split("\n") if l.strip()]
    # 3) timing at -O2 (median of 3)
    tsrc = HDR + "std::ostringstream __sink;\n#define cout __sink\n" + body + "\n#undef cout\nint main(){\n"
    short = c["focus"].split("::")[-1]
    d = c["drive"]; k = d.rfind(short + "(")
    k = d.rfind(";", 0, k) + 1
    setup, callpart = d[:k], d[k:]
    if "Solution s;" in setup: callpart = callpart
    for N in c["timeNs"]:
        tsrc += ("  { int N=%d; double best__=1e9; for(int r__=0;r__<3;r__++){ %s auto t0__=chrono::steady_clock::now(); %s "
                 "double el__=chrono::duration<double>(chrono::steady_clock::now()-t0__).count(); if(el__<best__) best__=el__;} printf(\"%%d %%.7f\\n\", N, best__); }\n") % (N, setup, callpart)
    tsrc += "}\n"
    trows = [(int(a), float(b)) for a, b in (l.split() for l in run(tsrc, "-O2", 300).split("\n") if l.strip())]
    pts = trows[-4:]
    res = {}
    for k, f in CANDS.items():
        r = [t / f(n) for n, t in pts]
        m = statistics.mean(r)
        res[k] = statistics.pstdev(r) / m if m > 0 else 9
    tbest = min(res, key=res.get) if min(res.values()) < 9 else "too fast to time"
    want = c["time"].replace("O(N·M)", "O(N)").replace("O(K)", "O(N)")
    flag = "" if tbest == want else f"   (timing best {tbest}; cost model {want})"
    print(f"{c['id']:26} out={sample.strip()[:40]!r:44} loops@4096={rows[-1][1]:>8} timing≈{tbest:10}{flag}")
    rec = {k: c[k] for k in ("id", "title", "code", "focus", "size", "time", "aux", "note", "tags") if c[k] not in ("", [], None)}
    rec["verdictKind"] = c["kind"]
    rec["requires"] = "v4-stl"
    rec["sampleMain"] = c["sample_main"]
    rec["sampleOutput"] = sample
    rec["measuredLoops"] = {"N": [r[0] for r in rows], "loopBodiesAndCalls": [r[1] for r in rows], "maxStackDepth": [r[2] for r in rows]}
    rec["timingO2"] = {"N": [t[0] for t in trows], "seconds": [t[1] for t in trows], "bestFit": tbest}
    out.append(rec)
json.dump({"note": "v4 answer key. sampleOutput = exactly what g++ prints for sampleMain (or the program's own main). time/aux = loop counts (measuredLoops, instrumented g++) + library costs from the C++ standard (cost model); timingO2 = wall-clock fit at -O2 as a sanity check (it cannot separate N from N log N reliably, so the cost model decides those). verdictKind 'average' = hash containers (O(1) average per operation, O(N) worst).",
           "cases": out}, open("/home/claude/pkg18/tests/complexity-golden-v4.json", "w"), ensure_ascii=False, indent=2)
print(len(out))
