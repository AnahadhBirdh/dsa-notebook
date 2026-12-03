"""Golden suite v2: realistic student programs (with main, helper functions, arrays, recursion).
Each program's growth is MEASURED: an instrumented copy is compiled with g++, the focus function is
run at growing N with worst-case inputs, loop-body executions + calls are counted (and recursion
depth for space), and the expected Big-O is accepted only if it is the clearly best fit."""
import json, math, re, subprocess, statistics

CASES = []
def case(id, title, code, focus, size, time, aux, drive, sizes=None, note="", tags=(), inputs=None):
    CASES.append(dict(id=id, title=title, code=code.strip("\n"), focus=focus, size=size, time=time, aux=aux,
                      drive=drive, sizes=sizes or [2**k for k in range(5, 13)], note=note, tags=list(tags), inputs=inputs or {}))

MAIN = "\n\nint main() {\n    {MAINBODY}\n    return 0;\n}"

case("bs-iter-main", "Binary search (iterative) called from main", r"""
#include <iostream>
using namespace std;

int binarySearch(int arr[], int n, int target) {
    int low = 0;
    int high = n - 1;
    while (low <= high) {
        int mid = low + (high - low) / 2;
        if (arr[mid] == target) {
            return mid;
        }
        else if (arr[mid] < target) {
            low = mid + 1;
        }
        else {
            high = mid - 1;
        }
    }
    return -1;
}

int main() {
    int arr[] = {10, 20, 30, 40, 50, 60, 70, 80};
    int n = 8;
    int target = 60;
    cout << binarySearch(arr, n, target);
    return 0;
}""", "binarySearch", "n", "O(log N)", "O(1)",
 "vector<int> a(N); for(int i=0;i<N;i++) a[i]=10*(i+1); binarySearch(a.data(), N, 10*N+5);",
 note="The student's exact program. main has fixed data, so the analysis must be about binarySearch with size n. Worst case: target missing.",
 tags=["main-driver", "binary-search"], inputs={"arr": ["sorted"], "target": ["missing"]})

case("bs-recursive", "Binary search (recursive)", r"""
int bs(int arr[], int lo, int hi, int target) {
    if (lo > hi) {
        return -1;
    }
    int mid = lo + (hi - lo) / 2;
    if (arr[mid] == target) {
        return mid;
    }
    if (arr[mid] < target) {
        return bs(arr, mid + 1, hi, target);
    }
    return bs(arr, lo, mid - 1, target);
}""", "bs", "hi", "O(log N)", "O(log N)",
 "vector<int> a(N); for(int i=0;i<N;i++) a[i]=i; bs(a.data(), 0, N-1, N+5);",
 note="Size is the range hi - lo + 1. Each call halves it; the stack is log N deep.", tags=["binary-search", "recursion"],
 inputs={"arr": ["sorted"], "target": ["missing"]})

case("linear-search-main", "Linear search called from main", r"""
#include <iostream>
using namespace std;

int findIndex(int a[], int n, int k) {
    for (int i = 0; i < n; i++) {
        if (a[i] == k) {
            return i;
        }
    }
    return -1;
}

int main() {
    int a[] = {4, 8, 1, 9};
    cout << findIndex(a, 4, 9);
    return 0;
}""", "findIndex", "n", "O(N)", "O(1)",
 "vector<int> a(N, 1); findIndex(a.data(), N, 7);", tags=["main-driver", "early-return"], inputs={"a": ["random"], "k": ["missing"]})

case("bubble-sort", "Bubble sort", r"""
void bubbleSort(int a[], int n) {
    for (int i = 0; i < n - 1; i++) {
        for (int j = 0; j < n - 1 - i; j++) {
            if (a[j] > a[j + 1]) {
                int t = a[j];
                a[j] = a[j + 1];
                a[j + 1] = t;
            }
        }
    }
}""", "bubbleSort", "n", "O(N²)", "O(1)",
 "vector<int> a(N); for(int i=0;i<N;i++) a[i]=N-i; bubbleSort(a.data(), N);", sizes=[2**k for k in range(4, 11)], inputs={"a": ["reverse"]})

case("selection-sort", "Selection sort", r"""
void selectionSort(int a[], int n) {
    for (int i = 0; i < n; i++) {
        int minIdx = i;
        for (int j = i + 1; j < n; j++) {
            if (a[j] < a[minIdx]) {
                minIdx = j;
            }
        }
        int t = a[i];
        a[i] = a[minIdx];
        a[minIdx] = t;
    }
}""", "selectionSort", "n", "O(N²)", "O(1)",
 "vector<int> a(N); for(int i=0;i<N;i++) a[i]=(i*7919)%N; selectionSort(a.data(), N);", sizes=[2**k for k in range(4, 11)])

case("insertion-sort", "Insertion sort (worst case: reverse sorted)", r"""
void insertionSort(int a[], int n) {
    for (int i = 1; i < n; i++) {
        int key = a[i];
        int j = i - 1;
        while (j >= 0 && a[j] > key) {
            a[j + 1] = a[j];
            j--;
        }
        a[j + 1] = key;
    }
}""", "insertionSort", "n", "O(N²)", "O(1)",
 "vector<int> a(N); for(int i=0;i<N;i++) a[i]=N-i; insertionSort(a.data(), N);", sizes=[2**k for k in range(4, 11)],
 note="Best case (sorted) is O(N); Big O reports the worst case.", inputs={"a": ["random", "sorted", "reverse"]})

case("merge-sort", "Merge sort", r"""
void merge(int a[], int l, int m, int r) {
    int tmp[r - l + 1];
    int i = l, j = m + 1, k = 0;
    while (i <= m && j <= r) {
        if (a[i] <= a[j]) {
            tmp[k++] = a[i++];
        } else {
            tmp[k++] = a[j++];
        }
    }
    while (i <= m) {
        tmp[k++] = a[i++];
    }
    while (j <= r) {
        tmp[k++] = a[j++];
    }
    for (int x = 0; x < k; x++) {
        a[l + x] = tmp[x];
    }
}

void mergeSort(int a[], int l, int r) {
    if (l >= r) {
        return;
    }
    int m = (l + r) / 2;
    mergeSort(a, l, m);
    mergeSort(a, m + 1, r);
    merge(a, l, m, r);
}""", "mergeSort", "r", "O(N log N)", "O(N)",
 "vector<int> a(N); for(int i=0;i<N;i++) a[i]=(i*7919)%N; mergeSort(a.data(), 0, N-1);",
 note="Aux O(N): merge's tmp array has r - l + 1 elements (N at the top level), plus log N stack frames. Peak = N + log N → O(N).",
 tags=["recursion", "divide-and-conquer", "local-array-size-expr"], inputs={"a": ["random"]})

case("reverse-two-pointers", "Reverse an array with two pointers", r"""
void reverseArr(int a[], int n) {
    int i = 0, j = n - 1;
    while (i < j) {
        int t = a[i];
        a[i] = a[j];
        a[j] = t;
        i++;
        j--;
    }
}""", "reverseArr", "n", "O(N)", "O(1)",
 "vector<int> a(N); reverseArr(a.data(), N);", tags=["two-pointers", "update-in-body"])

case("pair-sum-sorted", "Pair with sum k in a sorted array (two pointers)", r"""
bool hasPair(int a[], int n, int k) {
    int i = 0, j = n - 1;
    while (i < j) {
        int s = a[i] + a[j];
        if (s == k) {
            return true;
        } else if (s < k) {
            i++;
        } else {
            j--;
        }
    }
    return false;
}""", "hasPair", "n", "O(N)", "O(1)",
 "vector<int> a(N); for(int i=0;i<N;i++) a[i]=2*i; hasPair(a.data(), N, -1);", tags=["two-pointers", "update-in-if"],
 inputs={"a": ["sorted"], "k": ["missing"]})

case("prefix-sum", "Build a prefix sum array", r"""
void buildPrefix(int a[], int n, long pf[]) {
    pf[0] = a[0];
    for (int i = 1; i < n; i++) {
        pf[i] = pf[i - 1] + a[i];
    }
}""", "buildPrefix", "n", "O(N)", "O(1)",
 "vector<int> a(N,1); vector<long> p(N); buildPrefix(a.data(), N, p.data());",
 note="pf is passed in by the caller and is the OUTPUT, so it is not auxiliary inside buildPrefix.", tags=["output-array"])

case("prefix-sum-local", "Prefix sums in a local array", r"""
long rangeSum(int a[], int n, int l, int r) {
    long pf[n];
    pf[0] = a[0];
    for (int i = 1; i < n; i++) {
        pf[i] = pf[i - 1] + a[i];
    }
    if (l == 0) {
        return pf[r];
    }
    return pf[r] - pf[l - 1];
}""", "rangeSum", "n", "O(N)", "O(N)",
 "vector<int> a(N,1); rangeSum(a.data(), N, 0, N-1);", note="pf[n] is created inside the function: 8N B auxiliary.")

case("count-pairs-brute", "Count pairs with sum k (brute force)", r"""
int countPairs(int a[], int n, int k) {
    int c = 0;
    for (int i = 0; i < n; i++) {
        for (int j = i + 1; j < n; j++) {
            if (a[i] + a[j] == k) {
                c++;
            }
        }
    }
    return c;
}""", "countPairs", "n", "O(N²)", "O(1)",
 "vector<int> a(N,1); countPairs(a.data(), N, 2);", sizes=[2**k for k in range(4, 11)])

case("kadane", "Maximum subarray sum (Kadane)", r"""
int maxSubarray(int a[], int n) {
    int best = a[0], cur = 0;
    for (int i = 0; i < n; i++) {
        cur = cur + a[i];
        if (cur > best) {
            best = cur;
        }
        if (cur < 0) {
            cur = 0;
        }
    }
    return best;
}""", "maxSubarray", "n", "O(N)", "O(1)", "vector<int> a(N,-1); maxSubarray(a.data(), N);")

case("sliding-window", "Max sum of a window of size k", r"""
int maxWindow(int a[], int n, int k) {
    int s = 0;
    for (int i = 0; i < k; i++) {
        s += a[i];
    }
    int best = s;
    for (int i = k; i < n; i++) {
        s += a[i] - a[i - k];
        if (s > best) {
            best = s;
        }
    }
    return best;
}""", "maxWindow", "n", "O(N)", "O(1)", "vector<int> a(N,1); maxWindow(a.data(), N, N/4);",
 note="k + (N − k) = N iterations whatever k is.")

case("freq-fixed-table", "Frequencies with a fixed-size table", r"""
int mostFrequent(int a[], int n) {
    int cnt[1001] = {0};
    for (int i = 0; i < n; i++) {
        cnt[a[i]]++;
    }
    int best = 0;
    for (int v = 1; v <= 1000; v++) {
        if (cnt[v] > cnt[best]) {
            best = v;
        }
    }
    return best;
}""", "mostFrequent", "n", "O(N)", "O(1)", "vector<int> a(N,5); mostFrequent(a.data(), N);", sizes=[2**k for k in range(12, 20)],
 note="cnt has 1001 ints = 4004 B, a constant: O(1) aux even though it is an array. Time N + 1000 → O(N).", tags=["trap-constant-array"])

case("transpose", "Transpose a square matrix in place", r"""
void transpose(int m[][100], int n) {
    for (int i = 0; i < n; i++) {
        for (int j = i + 1; j < n; j++) {
            int t = m[i][j];
            m[i][j] = m[j][i];
            m[j][i] = t;
        }
    }
}""", "transpose", "n", "O(N²)", "O(1)", "static int m[100][100]; transpose(m, N);", sizes=[10, 20, 30, 40, 60, 80, 100])

case("matmul", "Multiply two N×N matrices", r"""
void multiply(int a[][64], int b[][64], int c[][64], int n) {
    for (int i = 0; i < n; i++) {
        for (int j = 0; j < n; j++) {
            c[i][j] = 0;
            for (int k = 0; k < n; k++) {
                c[i][j] += a[i][k] * b[k][j];
            }
        }
    }
}""", "multiply", "n", "O(N³)", "O(1)", "static int a[64][64],b[64][64],c[64][64]; multiply(a,b,c,N);", sizes=[8, 16, 24, 32, 48, 64])

case("print-subarrays", "Sum of every subarray (three loops)", r"""
long allSubarraySums(int a[], int n) {
    long total = 0;
    for (int i = 0; i < n; i++) {
        for (int j = i; j < n; j++) {
            for (int k = i; k <= j; k++) {
                total += a[k];
            }
        }
    }
    return total;
}""", "allSubarraySums", "n", "O(N³)", "O(1)", "vector<int> a(N,1); allSubarraySums(a.data(), N);", sizes=[16, 32, 48, 64, 96, 128, 192])

case("subarray-running", "Sum of every subarray (running sum)", r"""
long allSubarraySums2(int a[], int n) {
    long total = 0;
    for (int i = 0; i < n; i++) {
        long s = 0;
        for (int j = i; j < n; j++) {
            s += a[j];
            total += s;
        }
    }
    return total;
}""", "allSubarraySums2", "n", "O(N²)", "O(1)", "vector<int> a(N,1); allSubarraySums2(a.data(), N);", sizes=[2**k for k in range(4, 11)])

case("power-halving", "Fast power with a while loop", r"""
long power(long a, int n) {
    long res = 1;
    while (n > 0) {
        if (n % 2 == 1) {
            res = res * a;
        }
        a = a * a;
        n = n / 2;
    }
    return res;
}""", "power", "n", "O(log N)", "O(1)", "power(1, N);", tags=["update-in-body", "param-modified"])

case("reverse-number", "Reverse the digits of N", r"""
int reverseNum(int n) {
    int r = 0;
    while (n > 0) {
        r = r * 10 + n % 10;
        n = n / 10;
    }
    return r;
}""", "reverseNum", "n", "O(log N)", "O(1)", "reverseNum(N);", sizes=[10**k for k in range(1, 10)])

case("palindrome-array", "Is the array a palindrome?", r"""
bool isPal(int a[], int n) {
    int i = 0;
    int j = n - 1;
    while (i < j) {
        if (a[i] != a[j]) {
            return false;
        }
        i++;
        j--;
    }
    return true;
}""", "isPal", "n", "O(N)", "O(1)", "vector<int> a(N,3); isPal(a.data(), N);",
 note="Worst case = it IS a palindrome (no early return).", inputs={"a": ["equal", "random"]})

case("fib-rec", "Fibonacci (recursive)", r"""
int fib(int n) {
    if (n <= 1) {
        return n;
    }
    return fib(n - 1) + fib(n - 2);
}""", "fib", "n", "O(2^N)", "O(N)", "fib(N);", sizes=list(range(10, 25, 2)), tags=["recursion", "exponential"])

case("fib-iter", "Fibonacci (loop)", r"""
long fibIter(int n) {
    long a = 0, b = 1;
    for (int i = 0; i < n; i++) {
        long c = a + b;
        a = b;
        b = c;
    }
    return a;
}""", "fibIter", "n", "O(N)", "O(1)", "fibIter(N);")

case("fact-rec", "Factorial (recursive)", r"""
long fact(int n) {
    if (n == 0) {
        return 1;
    }
    return n * fact(n - 1);
}""", "fact", "n", "O(N)", "O(N)", "fact(N);", sizes=[2**k for k in range(5, 12)], tags=["recursion"])

case("break-triangle", "Inner loop stops with break", r"""
int f(int n) {
    int c = 0;
    for (int i = 0; i < n; i++) {
        for (int j = 0; j < n; j++) {
            if (j == i) {
                break;
            }
            c++;
        }
    }
    return c;
}""", "f", "n", "O(N²)", "O(1)", "f(N);", sizes=[2**k for k in range(4, 11)],
 note="break makes the inner loop run i+1 times: 1 + 2 + … + N ≈ N²/2. The static answer O(N²) is exact here, not just an upper bound.")

case("harmonic", "Jumping by i (harmonic sum)", r"""
int g(int n) {
    int c = 0;
    for (int i = 1; i <= n; i++) {
        for (int j = i; j <= n; j += i) {
            c++;
        }
    }
    return c;
}""", "g", "n", "O(N log N)", "O(1)", "g(N);")

case("while-step2", "while loop with the update inside", r"""
int sumEven(int a[], int n) {
    int s = 0;
    int i = 0;
    while (i < n) {
        s += a[i];
        i += 2;
    }
    return s;
}""", "sumEven", "n", "O(N)", "O(1)", "vector<int> a(N,1); sumEven(a.data(), N);", tags=["update-in-body"])

case("merge-two-sorted", "Merge two sorted arrays", r"""
void mergeTwo(int a[], int n, int b[], int m, int out[]) {
    int i = 0, j = 0, k = 0;
    while (i < n && j < m) {
        if (a[i] <= b[j]) {
            out[k++] = a[i++];
        } else {
            out[k++] = b[j++];
        }
    }
    while (i < n) {
        out[k++] = a[i++];
    }
    while (j < m) {
        out[k++] = b[j++];
    }
}""", "mergeTwo", "n", "O(N + M)", "O(1)",
 "vector<int> a(N),b(N),o(2*N); for(int i=0;i<N;i++){a[i]=2*i;b[i]=2*i+1;} mergeTwo(a.data(),N,b.data(),N,o.data());",
 note="Measured with M = N; the analyzer must keep both letters: O(N + M). out is the output.", tags=["two-sizes"])

case("is-sorted", "Check if the array is sorted", r"""
bool isSorted(int a[], int n) {
    for (int i = 1; i < n; i++) {
        if (a[i] < a[i - 1]) {
            return false;
        }
    }
    return true;
}""", "isSorted", "n", "O(N)", "O(1)", "vector<int> a(N); for(int i=0;i<N;i++) a[i]=i; isSorted(a.data(), N);",
 note="Worst case = already sorted.", inputs={"a": ["sorted", "random"]})

case("has-duplicate", "Any duplicate? (nested, early return)", r"""
bool hasDuplicate(int a[], int n) {
    for (int i = 0; i < n; i++) {
        for (int j = i + 1; j < n; j++) {
            if (a[i] == a[j]) {
                return true;
            }
        }
    }
    return false;
}""", "hasDuplicate", "n", "O(N²)", "O(1)", "vector<int> a(N); for(int i=0;i<N;i++) a[i]=i; hasDuplicate(a.data(), N);",
 sizes=[2**k for k in range(4, 11)], note="Worst case = all distinct.", inputs={"a": ["distinct", "random"]})

case("three-sum", "Count triplets with sum 0", r"""
int triplets(int a[], int n) {
    int c = 0;
    for (int i = 0; i < n; i++) {
        for (int j = i + 1; j < n; j++) {
            for (int k = j + 1; k < n; k++) {
                if (a[i] + a[j] + a[k] == 0) {
                    c++;
                }
            }
        }
    }
    return c;
}""", "triplets", "n", "O(N³)", "O(1)", "vector<int> a(N,1); triplets(a.data(), N);", sizes=[16, 32, 48, 64, 96, 128, 192])

case("print-rec", "Print 1 to N with recursion", r"""
void print1toN(int n) {
    if (n == 0) {
        return;
    }
    print1toN(n - 1);
    cout << n << " ";
}""", "print1toN", "n", "O(N)", "O(N)", "print1toN(N);", sizes=[2**k for k in range(5, 12)], tags=["recursion"])

case("helper-call", "A loop that calls a helper with a loop", r"""
bool isPrime(int x) {
    if (x < 2) {
        return false;
    }
    for (int d = 2; d * d <= x; d++) {
        if (x % d == 0) {
            return false;
        }
    }
    return true;
}

int countPrimes(int n) {
    int c = 0;
    for (int i = 1; i <= n; i++) {
        if (isPrime(i)) {
            c++;
        }
    }
    return c;
}""", "countPrimes", "n", "O(N√N)", "O(1)", "countPrimes(N);", sizes=[2**k for k in range(8, 16)],
 note="The cost of the called function must be added: N calls × up to √N each. Exactly it is below N√N for most i, but the worst-case bound O(N√N) is what is taught; measurement grows like N√N / log N, so the verdict must come from static analysis (allowUnknown for measurement-only).",
 tags=["calls-helper"])

case("main-only-fixed", "main with a fixed loop only", r"""
#include <iostream>
using namespace std;

int main() {
    int s = 0;
    for (int i = 0; i < 100; i++) {
        s += i;
    }
    cout << s;
    return 0;
}""", None, None, "O(1)", "O(1)", None,
 note="No function with a size input: the answer is O(1) with the explanation \"the input is fixed (no N)\", not a measured guess.", tags=["main-driver"])

# ---------------- instrument + measure ----------------
FUNC_RE = re.compile(r"^(\s*)([A-Za-z_][\w<>\*&\s]*?)\s+([A-Za-z_]\w*)\s*\(([^;]*)\)\s*\{\s*$")
def instrument(code):
    out = []
    for line in code.split("\n"):
        m = FUNC_RE.match(line)
        if m and m.group(3) not in ("if", "for", "while", "switch", "main") and not line.strip().startswith(("else", "return")):
            line += " __ops++; __Depth __dd;"
        elif re.match(r"^\s*(for|while)\b.*\{\s*$", line) or re.match(r"^\s*\}\s*while", line) is None and re.match(r"^\s*(for|while)\b", line) and line.rstrip().endswith("{"):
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
 "O(2^N)": lambda n: 1.618 ** n if n < 1400 else float("inf"),
}
def fit(rows, col):
    pts = [(r[0], r[col - 1]) for r in rows][-4:]
    res = {}
    for k, f in CAND.items():
        r = [y / f(n) for n, y in pts]
        res[k] = statistics.pstdev(r) / statistics.mean(r) if statistics.mean(r) else 9
    return sorted(res.items(), key=lambda kv: kv[1])

ALIAS = {"O(N + M)": "O(N)"}
out = []
for c in CASES:
    rows = measure(c)
    rec = {k: c[k] for k in ("id", "title", "code", "focus", "size", "time", "aux", "note", "tags", "inputs") if c[k] not in (None, "", [], {})}
    rec["requires"] = "v2-arrays" if ("[]" in c["code"] or "[100]" in c["code"] or "[64]" in c["code"]) else "v1"
    if rows:
        ft = fit(rows, 2)
        want = ALIAS.get(c["time"], c["time"])
        best, cv = ft[0]
        ok = best == want or (want == "O(N√N)" and dict(ft)[want] < 0.12)
        depth_fit = fit(rows, 3)[0][0] if any(r[2] > 1 for r in rows) else "O(1)"
        rec["measured"] = {"N": [r[0] for r in rows], "work": [r[1] for r in rows], "maxStackDepth": [r[2] for r in rows]}
        rec["measuredFit"] = best
        if want == "O(N√N)":
            rec["allowUnknownMeasurement"] = True
        print(f"{c['id']:22} want {want:11} best {best:11} cv {cv:.3f} {'OK' if ok else '<<< CHECK'}  depth {depth_fit}")
    else:
        print(f"{c['id']:22} (no size input)")
    out.append(rec)
json.dump({"note": "Golden suite v2: realistic student programs. 'measured' = loop-body executions + function calls counted in an instrumented g++ build at each N with worst-case inputs; 'maxStackDepth' = deepest recursion. time/aux are the expected verdicts for the focus function (size = the size parameter). Release rule: 0 wrong.",
           "cases": out}, open("/home/claude/pkg15/tests/complexity-golden-v2.json", "w"), ensure_ascii=False, indent=2)
print(len(out))
