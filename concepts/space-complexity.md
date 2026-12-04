---
id: space-complexity
title: Space complexity: how much memory your code uses
classes: [class-06]
prerequisites: [constant-time]
next: []
readingMinutes: auto
---

## In one line

**Space complexity** measures how the **memory** your algorithm uses grows with N. Usually we mean
**auxiliary space**: only the **extra** memory the algorithm creates, not the input or the output.

## What it is

::notes{lesson="class-06" step="sc-def"}

Two ways to count memory:
1. **Total space** = input + output + extra.
2. **Auxiliary space** = only the extra space created by the algorithm.

When someone asks "what is the space complexity?", they almost always mean **auxiliary space**.

## Why it exists

Time is not the only limit. Judges also have a **memory limit** (often 256 MB), and phones,
servers and embedded devices have limited RAM. Two correct solutions may use very different memory:
one keeps a few variables, another builds an N × N table. For N = 10⁵, an N × N table of `long`s
would need 8 × 10¹⁰ bytes = 80 GB. No judge allows that. Space complexity lets you see this before
writing the code.

## The idea (analogy)

You are solving a maths problem from a textbook.
- The **question** printed in the book is the input: you did not create it.
- The **answer box** you fill in is the output: the question asks for it.
- Your **rough sheets** are the auxiliary space: the extra paper you used to get there.

"How much paper did you use?" means rough sheets. Some students solve it in the margin (O(1));
others fill one sheet per number in the question (O(N)).

## How it works inside

Each variable takes a fixed number of bytes in memory:

| Declaration | Bytes |
|---|---|
| `int x` | 4 |
| `long z` / `long long z` | 8 |
| `int ar[10]` | 10 × 4 = 40 |
| `int ar[N]` | 4N |
| `long d[N][N]` | 8N² |

To find the auxiliary space: list every variable the function **creates**, add their bytes, then
keep the highest order term and drop the constants (the same rules as time).

### Example: fixed variables only

::notes{lesson="class-06" step="sc-1"}

N is the input. x, y, z are extra: 4 + 4 + 8 = **16 bytes**, for every N → **O(1)**.

::scene{lesson="class-06" step="sc-1"}

### Example: an array of size N

::notes{lesson="class-06" step="sc-2"}

40 + 8 + 8 + 4N = **56 + 4N** bytes. The 56 never changes; the 4N part grows with N → **O(N)**.

::scene{lesson="class-06" step="sc-2"}

Turn the N dial in the scene: the fixed variables keep the same cells, while `ar[N]` gets longer.

### Example: input and output don't count

::notes{lesson="class-06" step="sc-maxarr"}

The array `ar` and `N` are the **input** (given to us). `max` is the **output** (returned). The
only extra memory is the loop variable `i`: **4 bytes → O(1) auxiliary**. Counting everything, the
total is 4N + 4 + 4 + 4 = 4N + 12 → O(N) total.

::scene{lesson="class-06" step="sc-maxarr"}

## Worked examples

**Example 1:** `int a; long b; int c[20];` → 4 + 8 + 80 = 92 B, fixed → **O(1)**.

**Example 2: a 2D table.** `long d[N][N];` alone is 8N² bytes → **O(N²)**. With N = 1000 that is
8,000,000 bytes = 8 MB. With N = 10⁵: 80 GB, impossible.

**Example 3: a prefix array.** A function `long f(int ar[], int N)` that creates `int pf[N]` and
`long s` and returns s: ar and N are input, s is output, pf is extra → **4N bytes → O(N)
auxiliary**.

**Example 4: check sizes on your machine**

```cpp run
#include <iostream>
using namespace std;
int main(){
    int ar[10];
    cout << sizeof(int) << " " << sizeof(long long) << " " << sizeof(ar) << endl;
}
```
<!-- expect: 4 8 40 -->

## Common mistakes

- **Counting the input as extra.** The array you are given is input space; only what you create
  counts as auxiliary.
- **Forgetting arrays of size N.** One `int temp[N]` makes the whole function O(N) space, however
  few other variables it has.
- **Thinking "O(1) space" means no variables.** A few fixed variables (i, s, max) are still O(1).
- **Mixing up time and space.** A loop of N iterations with one variable is O(N) time but O(1)
  space. A big array created once without a loop is O(1) time (in the notes' counting) but O(N)
  space.
- **Recursion uses space too** (later, Class 45): every call waiting on the call stack takes memory.

## In exams and interviews

- "What is the space complexity of this function?" → list created variables, add bytes, Big O.
- "Can you solve it in O(1) extra space?" → no new arrays; reuse the input or a few variables.
- "What is the total space?" → add input and output too.
- Common trade-off question: use more memory to save time (e.g. a prefix sum array, Class 25: O(N)
  space for O(1) range sums).

## Recap

- Total space = input + output + extra; **auxiliary** = extra only (the usual "SC").
- int 4 B, long / long long 8 B, int ar[N] 4N B, long d[N][N] 8N² B.
- Add the bytes, keep the highest order term, drop constants.
- Fixed variables → O(1); arrays of size N → O(N); N × N tables → O(N²).
- The input array and the returned value are not auxiliary.

## Check yourself

:::check
q: A function creates `int x, y; long z; int temp[N];`. Auxiliary space?
options: ["O(N): 16 + 4N bytes", "O(1): 16 bytes", "O(N²)", "O(log N)"]
correct: 0
why: temp[N] grows with N: 4 + 4 + 8 + 4N = 16 + 4N → O(N).
:::

:::check
q: `int sumArr(int ar[], int N)` uses one loop variable i and one variable s that it returns. Auxiliary space?
options: ["O(1): only i (4 B)", "O(N): the array", "O(N): the loop", "O(1): 0 bytes"]
correct: 0
why: ar and N are input, s is output. Only i is extra.
:::

:::check
q: Why can an algorithm be O(N) time but O(1) space? (thinking)
options: ["It repeats work N times but keeps only a fixed number of variables", "Space is always O(1)", "Time and space are always equal", "Loops don't use memory at all"]
correct: 0
why: Time counts repetitions; space counts memory held. A loop reuses the same few variables in every iteration.
:::

## Connected ideas

- [O(1): constant time](#/concept/constant-time): the same "does it grow with N?" test, for memory.
- [Constraints](#/concept/constraints): data types decide bytes as well as range.
- Later: prefix sum arrays (Classes 25–26), 2D matrices (Classes 18–21), recursion and the call
  stack (Class 45).
