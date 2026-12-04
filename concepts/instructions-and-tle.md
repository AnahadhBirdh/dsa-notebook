---
id: instructions-and-tle
title: Instructions, the 10⁸ rule and TLE
classes: [class-06]
prerequisites: [iteration]
next: [constant-time, constraints]
readingMinutes: auto
---

## In one line

The judge's computer does about **10⁹ tiny instructions per second**; one loop iteration is about
**10 instructions**, so about **10⁸ iterations fit in 1 second**. More than that → **TLE** (Time
Limit Exceeded).

## What it is

When you submit code on LeetCode, CodeChef or in an exam portal, it runs on the **online judge's
server**, and it must finish within a **time limit**, usually **1 second**. If it is still running
after that, the judge stops it and shows **TLE: Time Limit Exceeded**. Your answer may be correct,
but it is rejected because it was too slow.

To predict TLE before submitting, we need to turn "how many iterations does my code do" (which we
can count, see [Iterations](#/concept/iteration)) into "how many seconds will it take" on that
server. This page shows how.

## Why it exists

Counting iterations lets us compare algorithms, but the judge does not care about comparisons: it
has a clock. We need one bridge between the two worlds: **how many iterations does the server do
per second?** Once we know that (about 10⁸), every question "will this pass?" becomes simple
arithmetic.

## The idea (analogy)

A printing press prints **1,000 letters per second**. Say each page has **10 letters** (tiny pages,
to keep the numbers simple). Then the press prints **100 pages per second**. Your book has 50,000 pages → 500
seconds. If the shop closes in 1 second, your book will not be ready: that is TLE.

- letters = **instructions** (the smallest things the CPU does)
- pages = **iterations** (one round of your loop is a few instructions)
- book = **your program** (all its iterations)
- the shop's closing time = **the time limit**

## How it works inside

### Step 1: the clock

::notes{lesson="class-06" step="tle-power"}

The server's processor has a **clock** that ticks 1 GHz = 10⁹ times every second ("giga" = 10⁹).
The notes assume that on every tick the processor finishes **one instruction**. An instruction is
something tiny: create a variable, one `+`, one `%`, one comparison `<=`, `i++`, a function call.

So: **10⁹ instructions per second**.

### Step 2: one iteration is several instructions

Look at one round of the countfactor loop:

```cpp
for(int i=1; i<=N; i++){   // i<=N → 1,  i++ → 1
    if(N%i==0){            // N%i → 1,   ==0 → 1
        c++;               // c++ → 1
    }
}
```

That is 5 instructions per round. The mentor counts the whole function:

::notes{lesson="class-06" step="tle-count"}

**5N + 3**: 5 per iteration, N iterations, plus 3 that run once (`int c=0`, `int i=1`,
`return c`). For N = 10 that is 53.

::scene{lesson="class-06" step="tle-count"}

Real loops are a bit heavier (loading values from memory, jumps), so the notes round it to a
simple assumption: **1 iteration ≈ 10 instructions**.

### Step 3: iterations per second

::notes{lesson="class-06" step="tle-assume"}

10⁹ instructions per second, in groups of 10 → **10⁸ iterations per second**. With a 1 second
limit, your code may do about **10⁸ iterations**.

::scene{lesson="class-06" step="tle-assume"}

### Step 4: the rule

::notes{lesson="class-06" step="tle-rule"}

| Your code's iterations | Result |
|---|---|
| more than 10⁸ | **TLE** |
| about 10⁸ | might fail or pass |
| less than 10⁸ | works |

Why is "about 10⁸" risky? Because "10 instructions per iteration" is only an average. If your loop
body is heavier, say **20** instructions, then 10⁸ iterations = 2 × 10⁹ instructions: twice what
the server can do in a second → TLE.

::scene{lesson="class-06" step="tle-rule"}

## Worked examples

**Example 1: O(N) with N = 10⁵**

Iterations = 10⁵. Time ≈ 10⁵ ÷ 10⁸ = 0.001 s. Far below 1 second → **works**.

**Example 2: O(N²) with N = 10⁵**

Iterations = (10⁵)² = 10¹⁰. Time ≈ 10¹⁰ ÷ 10⁸ = **100 seconds**. The limit is 1 second → **TLE**.
The same problem needs a faster idea, like O(N log N): 10⁵ × 17 ≈ 1.7 × 10⁶ iterations → works.

**Example 3: O(N²) with N = 10³**

Iterations = 10⁶ → 0.01 s → **works**. The same O(N²) code passes or fails depending on N. That is
why the constraints matter (next concept).

**Example 4: counting it for real**

The nested loop below does N × N iterations. With N = 1000 it counts exactly 1,000,000 = 10⁶:

```cpp run
#include <iostream>
using namespace std;
int main(){
    int N = 1000;
    long long count = 0;
    for(int i=1; i<=N; i++){
        for(int j=1; j<=N; j++){
            count++;
        }
    }
    cout << count << endl;
}
```
<!-- expect: 1000000 -->

10⁶ < 10⁸ → this would pass a 1 second limit easily.

**Example 5: from constraints to the allowed complexity (Extra: rule of thumb)**

Using 10⁸ iterations per second, you can read the constraint and know which complexities fit:

| N up to | Fits in 1 second | Too slow |
|---|---|---|
| 10⁸ | O(1), O(log N), O(N) (borderline) | O(N log N) and above |
| 10⁶ | O(N), O(N log N) | O(N²) (10¹²) |
| 10⁵ | O(N log N), O(N√N) (3.2 × 10⁷) | O(N²) (10¹⁰) |
| 10⁴ | O(N²) borderline (10⁸) | O(N³) |
| 10³ | O(N²) (10⁶) | O(N³) (10⁹) |
| 20 | O(2ᴺ) (10⁶) | O(N!) |

## Common mistakes

- **"It works on my laptop."** Your laptop may be faster or slower than the judge, and you
  probably tested with a small N. Always test the **largest** N from the constraints in your head.
- **Confusing instructions with iterations.** 10⁹ is instructions; 10⁸ is iterations (10
  instructions each).
- **Ignoring constant factors near the limit.** 10⁸ iterations of a heavy body (20 instructions)
  is already 2 seconds.
- **Thinking TLE means a wrong answer.** TLE says nothing about correctness: the code was too slow
  and was stopped.
- **Real numbers vary.** Modern CPUs do more than one instruction per tick, and judges differ. 10⁸
  is a planning estimate, not a hardware fact. It is the estimate everyone uses, and it works.

## In exams and interviews

- "N ≤ 10⁵. Will an O(N²) solution pass?" → 10¹⁰ > 10⁸ → no, TLE.
- "What is the largest N an O(N²) solution can handle in 1 second?" → N² ≈ 10⁸ → N ≈ 10⁴.
- "Calculate the number of instructions for this code" (like countfactor's 5N + 3).
- In interviews, say the reasoning aloud: "N is up to 10⁵, so O(N²) is 10¹⁰, too slow; I need
  O(N log N) or better." Interviewers look for exactly this.

## Recap

- Server: 1 GHz = 10⁹ ticks per second, about 1 instruction per tick.
- 1 iteration ≈ 10 instructions → **10⁸ iterations per second**.
- Time limit 1 s → about **10⁸ iterations allowed**.
- More than 10⁸ → TLE; about 10⁸ → risky; less → works.
- Plug the **largest N** from the constraints into your code's iteration count.
- TLE is about speed, not correctness.

## Check yourself

:::check
q: N ≤ 10⁶ and your code is O(N log N). TLE or not?
options: ["Works: about 2 × 10⁷ iterations", "TLE: more than 10⁸", "Might fail or pass", "Cannot say"]
correct: 0
why: log₂(10⁶) ≈ 20, so 10⁶ × 20 = 2 × 10⁷ < 10⁸.
:::

:::check
q: If one iteration takes 20 instructions instead of 10, how many iterations fit in 1 second?
options: ["5 × 10⁷", "10⁸", "2 × 10⁸", "10⁹"]
correct: 0
why: 10⁹ instructions ÷ 20 per iteration = 5 × 10⁷ iterations.
:::

:::check
q: Your O(N²) code passes for N = 1000 but gets TLE on the judge. Why could that be? (thinking)
options: ["The judge tests a larger N from the constraints, e.g. 10⁵ → 10¹⁰ iterations", "The judge's computer is broken", "O(N²) is always TLE", "TLE means the answer is wrong"]
correct: 0
why: Judges test the largest inputs allowed. 1000² = 10⁶ is fine, but (10⁵)² = 10¹⁰ is 100 seconds.
:::

## Connected ideas

- Before this: [Iterations](#/concept/iteration).
- Next: [Constraints decide the data type](#/concept/constraints) and the complexity you need.
- [O(1): constant time](#/concept/constant-time): a big but fixed number of iterations never grows.
- Later: every algorithm class (sorting, searching, prefix sums) starts from "which complexity fits
  the constraints?".
