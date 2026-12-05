---
id: iteration
title: Iterations: counting how many times a loop runs
classes: [class-03, class-06]
prerequisites: []
next: [instructions-and-tle, constant-time]
readingMinutes: auto
---

## In one line

An **iteration** is one complete round of a loop. Counting iterations tells you how much work your
code does, and that count is the same on every computer.

## What it is

A loop repeats a block of code. Every time the block runs once, that is **one iteration**.

```cpp
for(int i=1; i<=5; i++){
    s = s + i;      // this line runs once per iteration
}
```

This loop has **5 iterations**: one for i = 1, one for i = 2, and so on up to i = 5.

The mentor writes it like this:

::notes{lesson="class-03" step="cmp-4"}

"i = [1..N]: N iterations" means: i takes every value from 1 to N, and each value is one round,
so there are N rounds.

## Why it exists

In Class 3 we tried to compare two sorting programs by **timing them in seconds**. It went wrong:
the same program took 15 seconds on an old Windows XP computer and 7 seconds on a Mac M5. The
seconds were measuring the **computer**, the **language** and even the **weather**, not the
algorithm.

::notes{lesson="class-03" step="cmp-3"}

We needed a measure that belongs to the **algorithm itself**. The number of iterations is exactly
that: a loop from 1 to N runs N times in C++, in Python, on a phone, on a supercomputer, in the
Himalayas. So we compare algorithms by counting iterations.

## The idea (analogy)

Think of climbing stairs. **Seconds** depend on who is climbing: a child, an athlete, someone
carrying shopping. **The number of steps** depends only on the staircase. A staircase with 100
steps is 100 steps for everyone.

The loop is the staircase. Each step is one iteration. Computers climb at different speeds, but
the number of steps is fixed by your code.

## How it works inside

Every `for` loop has three parts, and they always run in the same order:

```cpp
for( int i=1 ;  i<=N ;  i++ ) {  body  }
//   ^ start    ^ check  ^ update
```

1. **Start** (once): `int i = 1` creates i.
2. **Check**: is `i <= N`? If **no**, the loop ends right here. If **yes**, go on.
3. **Body**: run the code inside `{ }`. ← this is one iteration
4. **Update**: `i++`, then go back to step 2.

So one iteration = check (yes) → body → update. The last check (the one that says **no**) does not
start an iteration; it only ends the loop.

::scene{lesson="class-03" step="cmp-4"}

Watch the token: it walks along the track, the gate checks the condition, the body box lights up,
the counter goes up by one. When the gate says no, the counter shows the number of iterations.

### The counting formula

You do not need to play the loop to count it. Write down the **first** and the **last** value of
i that pass the check, then use the formula from Class 3:

> Numbers from a to b, both included: **b − a + 1**

::notes{lesson="class-03" step="range-1"}

Why + 1? From 3 to 7 there are 7 − 3 = 4 **gaps**, but 5 **numbers** (3, 4, 5, 6, 7). Fence posts
are always one more than the gaps between them.

## Worked examples

**Example 1: i from 1 to 100**

```cpp
for(int i=1; i<=100; i++)
```
First value 1, last value 100 → 100 − 1 + 1 = **100 iterations**.

::notes{lesson="class-03" step="it-1"}

**Example 2: i from 3 to 50**

First value 3, last value 50 → 50 − 3 + 1 = **48**, not 50. i never takes the values 1 and 2.

**Example 3: i from 0 while i < N**

```cpp
for(int i=0; i<N; i++)
```
`i < N` means N itself fails the check, so the last value is **N − 1**. First 0, last N − 1 →
(N − 1) − 0 + 1 = **N iterations**.

::notes{lesson="class-03" step="it-4"}

::scene{lesson="class-03" step="it-4"}

**Example 4: check it by running it**

This program counts its own iterations. With N = 6 both loops run 6 times:

```cpp run
#include <iostream>
using namespace std;
int main(){
    int N = 6, a = 0, b = 0;
    for(int i=1; i<=N; i++){ a++; }
    for(int i=0; i<N; i++){ b++; }
    cout << a << " " << b << endl;
}
```
<!-- expect: 6 6 -->

**Example 5: two loops one after another**

```cpp
for(int i=1; i<=N; i++){ … }   // N iterations
for(int i=1; i<=M; i++){ … }   // M iterations
```
The second loop starts only after the first one is completely done, so the counts **add**:
N + M iterations.

## Common mistakes

- **Using b − a without + 1.** From 1 to 100 is 100 numbers, not 99.
- **Counting the last check as an iteration.** In `i<=5` the check runs 6 times (i = 1 … 6), but
  the body runs only 5 times. Iterations = body runs.
- **`<` vs `<=`.** `i<N` stops at N − 1, `i<=N` stops at N. Write down the last value before
  using the formula.
- **Thinking iterations = seconds.** 10⁵ iterations are fast on one machine and slow on another.
  The count is what we compare; seconds come later (the 10⁸ rule).
- **A variable that never changes.** `for(int i=0; i<N; i=i*2)`: 0 × 2 = 0, so i stays 0 and the
  loop never ends (Class 3, page 7). Always check that the update moves i toward the end.

## In exams and interviews

- "How many times does this loop run?" → find first and last value, use b − a + 1.
- "How many times is `Hello` printed?" → that is the iteration count of the loop that prints it
  (for nested loops, multiply or add the rows; Class 3 and 4).
- "Compare these two algorithms" → compare their iteration counts as N grows, not their timings.
- Watch for traps: `<` vs `<=`, loops that start at 0 or 3, updates like `i+=2` (half the
  iterations) or `i*=2` (log₂N iterations).

## Recap

- One iteration = one round of the loop: check (yes) → body → update.
- Iterations depend only on the code, not on the computer, language or place.
- Count with **b − a + 1** using the first and last value of the loop variable.
- `i<N` ends at N − 1; `i<=N` ends at N.
- Loops one after another: add their counts.
- If the update never moves the variable towards the end, the loop is infinite.

## Check yourself

:::check
q: How many iterations does `for(int i=5; i<=20; i++)` have?
options: ["16", "15", "20", "21"]
correct: 0
why: First 5, last 20 → 20 − 5 + 1 = 16.
:::

:::check
q: `for(int i=1; i<10; i++)`: how many times does the body run?
options: ["9", "10", "11", "1"]
correct: 0
why: i < 10 stops at 9. From 1 to 9 → 9 − 1 + 1 = 9.
:::

:::check
q: Why do we compare algorithms by iterations and not by seconds? (thinking)
options: ["Seconds change with the computer, language and environment; iterations do not", "Iterations are always smaller numbers", "Seconds cannot be measured", "Iterations are faster to type"]
correct: 0
why: The same code takes different seconds on different machines, but its loop runs the same number of times everywhere.
:::

## Connected ideas

- Next: [Instructions, the 10⁸ rule and TLE](#/concept/instructions-and-tle): how iterations turn
  back into seconds on the judge's computer.
- [O(1): constant time](#/concept/constant-time): when the count does not grow with N.
- Later classes: loops that double or halve (log₂N iterations, Class 3) and nested loops
  (Class 3 and 4).
