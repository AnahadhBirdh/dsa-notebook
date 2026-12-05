---
id: constraints
title: Constraints: what they tell you before you write code
classes: [class-06]
prerequisites: [instructions-and-tle]
next: [space-complexity]
readingMinutes: auto
---

## In one line

**Constraints** are the limits on the input (like `1 ≤ N ≤ 10⁵`). From them you can work out the
**largest possible answer** (so you pick a data type that can hold it) and the **largest amount of
work** (so you pick a fast enough algorithm).

## What it is

Every coding question ends with a "Constraints" section:

::notes{lesson="class-06" step="con-q"}

Here: the array has between 1 and 10⁵ elements, and every element is between 1 and 10⁹. These are
promises: the judge will never give you more than 10⁵ elements or a value above 10⁹. But it **will**
test the extremes.

## Why it exists

Two things can go silently wrong when inputs are large:

1. **The answer does not fit in its variable.** An `int` holds at most 2,147,483,647 (about 2 × 10⁹).
   If the real sum is 3 × 10⁹, the int **overflows**: it wraps around to a negative number and your
   program prints a wrong answer **with no error message**.
2. **The program is too slow** (TLE, see the previous concept).

Constraints let you prevent both **before** you code: compute the extreme case on paper.

## The idea (analogy)

You are buying a bucket to collect rainwater. The weather report (the constraints) says: at most
100 days of rain, at most 10 litres a day. So you need a bucket for 100 × 10 = **1000 litres**. A
500-litre bucket will overflow on a bad month, and nobody warns you: the water just spills.

- weather report = constraints
- 1000 litres = the maximum possible answer
- bucket size = the data type (`int` ≈ 2 × 10⁹, `long long` ≈ 9 × 10¹⁸)
- spilling = overflow (a wrong answer, silently)

## How it works inside

### Step 1: find the extremes of the answer

For the sum of the array:
- **Smallest sum**: the smallest array (N = 1) with the smallest value (1) → **1**.
- **Largest sum**: the largest array (N = 10⁵) with every value at the maximum (10⁹) →
  10⁵ × 10⁹ = **10¹⁴**.

::scene{lesson="class-06" step="con-q"}

### Step 2: compare with the data types

::notes{lesson="class-06" step="con-code"}

| Type | Size | Range (exact) | Notes' rounding |
|---|---|---|---|
| `int` | 4 bytes | −2,147,483,648 … 2,147,483,647 | ±2 × 10⁹ |
| `long long` | 8 bytes | −9,223,372,036,854,775,808 … 9,223,372,036,854,775,807 | ±8 × 10¹⁸ (≈ 9.2 × 10¹⁸) |

10¹⁴ is far above 2 × 10⁹, so `int` is not enough. 10¹⁴ is far below 9 × 10¹⁸, so `long long`
works. (The notes write `long`: it is 8 bytes on Linux and on most judges, but only 4 bytes on
Windows compilers. `long long` is 8 bytes everywhere, so it is the safe choice.)

### Step 3: what overflow looks like

An `int` is like a car's odometer with a fixed number of digits: past the largest value it rolls
over to the most negative one and keeps counting. Adding three values of 10⁹:

::scene{lesson="class-06" step="con-try"}

10⁹ + 10⁹ = 2 × 10⁹ still fits. Adding the third 10⁹ goes past 2,147,483,647, wraps around, and the
int ends at **−1,294,967,296**. No crash, no warning from the program: just a wrong answer.

```cpp run
#include <iostream>
using namespace std;
int main(){
    int ar[3] = {1000000000, 1000000000, 1000000000};
    int s1 = 0;
    long long s2 = 0;
    for(int i=0; i<3; i++){ s1 = s1 + ar[i]; s2 = s2 + ar[i]; }
    cout << s1 << " " << s2 << endl;
}
```
<!-- expect: -1294967296 3000000000 -->

(Strictly, overflowing a signed int is "undefined behaviour" in C and C++: the language does not
promise anything. In practice, on the judges' computers, it wraps exactly like this.)

### Step 4: negative values

::notes{lesson="class-06" step="con-q2"}

When values can be negative, the smallest sum is **not** 1 any more: it is the most elements, all
at the most negative value: −10⁹ × 10⁵ = **−10¹⁴**. Both ends must fit.

::scene{lesson="class-06" step="con-q2"}

### Step 5: the same constraints decide the speed

N ≤ 10⁵ also tells you an O(N²) idea does (10⁵)² = 10¹⁰ iterations → TLE, while O(N) or
O(N log N) passes. One look at the constraints answers both questions: **which type** and **which
complexity**.

## Worked examples

**Example 1:** 1 ≤ N ≤ 10⁶, 1 ≤ ar[i] ≤ 10⁴. Max sum = 10⁶ × 10⁴ = 10¹⁰ > 2 × 10⁹ → **long long**.

**Example 2:** 1 ≤ N ≤ 10³, 1 ≤ ar[i] ≤ 10⁵. Max sum = 10³ × 10⁵ = 10⁸ < 2 × 10⁹ → **int is enough**.

**Example 3: a product.** 1 ≤ a, b ≤ 10⁵, compute a × b. Max = 10¹⁰ → **long long**, and careful:
`long long p = a * b;` with int a and b still overflows, because `a * b` is computed as int
**before** it is stored. Write `(long long)a * b`.

**Example 4: a loop counter.** `for(int i=1; i*i<=N; i++)` with N up to 2 × 10⁹: i*i can pass the
int limit before the loop stops (Class 1). Use `(long long)i*i` or `i <= N/i`.

## Common mistakes

- **Checking only the typical case.** The judge tests the extremes: maximum N and maximum values.
- **Forgetting negatives** when the range allows them.
- **`long long x = a * b;` with int a, b.** The multiplication overflows first. Cast one side.
- **Using `long` on Windows.** It is 4 bytes there. Use `long long`.
- **Thinking a wrong answer means a wrong idea.** Often the idea is right and the type is too small.

## In exams and interviews

- "What data type should hold the answer?" → compute min and max from the constraints.
- "Why does your code fail on large inputs?" → overflow or TLE; check the constraints.
- In interviews, ask about the constraints if they are not given. Then say: "Sum can reach 10¹⁴,
  so I'll use long long."

## Recap

- Constraints = the guaranteed range of the inputs; the judge tests the extremes.
- Max answer = biggest N × biggest value (for a sum); include negatives for the minimum.
- int ≈ ±2 × 10⁹; long long ≈ ±9 × 10¹⁸.
- Overflow wraps silently to a wrong number.
- Cast before multiplying: `(long long)a * b`.
- Constraints also tell you which time complexity can pass.

## Check yourself

:::check
q: 1 ≤ N ≤ 10⁵ and 1 ≤ ar[i] ≤ 10⁴. Is int enough for the sum?
options: ["Yes: the max is 10⁹", "No: the max is 10⁹, too big", "No: the max is 10²⁰", "Yes: sums are always small"]
correct: 0
why: 10⁵ × 10⁴ = 10⁹ < 2,147,483,647.
:::

:::check
q: −10⁹ ≤ ar[i] ≤ 10⁹ and N ≤ 10⁵. What is the smallest possible sum?
options: ["−10¹⁴", "1", "−10⁹", "0"]
correct: 0
why: The most elements (10⁵), each at the smallest value (−10⁹).
:::

:::check
q: Your sum is correct for small tests but negative for a big test. What happened? (thinking)
options: ["The int overflowed and wrapped around", "The judge has a bug", "The loop ran too few times", "Negative numbers were in the input"]
correct: 0
why: Past 2,147,483,647 an int wraps to negative values. The constraints would have shown the sum needs long long.
:::

## Connected ideas

- [Instructions, the 10⁸ rule and TLE](#/concept/instructions-and-tle): constraints → allowed
  complexity.
- [Space complexity](#/concept/space-complexity): int is 4 bytes, long long is 8: types also cost
  memory.
- Later: Modular arithmetic (Classes 37–38) is the standard way to keep huge answers small.
