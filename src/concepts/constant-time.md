---
id: constant-time
title: O(1): constant time
classes: [class-06, class-05, class-03]
prerequisites: [iteration]
next: [instructions-and-tle, space-complexity]
readingMinutes: auto
---

## In one line

**O(1)** means the amount of work is **fixed**: it does not grow when the input N grows. It does
**not** mean "one step" or "very fast".

## What it is

::notes{lesson="class-06" step="sum4"}

The notes' definition: O(1) = **constant iterations** = a number of iterations that is **fixed /
not depending on the input**.

Sum4 always adds the first 4 elements. Give it an array of 6 elements or of 10⁵ elements: the loop
runs 4 times. The work does not care about N, so it is O(1).

## Why it exists

Big O describes **how the work grows as N grows**. Some code grows (a loop to N: double N, double
the work). Some code does not grow at all. We need a name for "does not grow", and that name is
O(1). The "1" is just a symbol for "some constant": it could be 4, 100 or 10⁵ iterations.

## The idea (analogy)

A shop gives every customer a bag with **exactly 4 sweets**, however big the queue is. Serving one
customer always costs 4 sweets: that is O(1) **per customer**. Compare a shop that gives each
customer **one sweet per person in the queue**: with 10 people that's 10 sweets each, with 10,000
people 10,000 each. That one grows with N.

## How it works inside

To decide if code is O(1), ask one question:

> **If I make N ten times bigger, does the number of iterations change?**

- No → O(1).
- Yes, it becomes 10× → O(N). Becomes 100× → O(N²). And so on.

::scene{lesson="class-06" step="sum4"}

In the race above, the top lane (Sum4, `i < 4`) always stops at 4. The bottom lane (a loop up to N)
keeps growing every time N grows. Turn the N dial: only one of them moves.

### A big constant is still a constant

::notes{lesson="class-06" step="loop-1e5"}

A loop to 10⁵ runs 100,000 times: a lot! But it runs 100,000 times for N = 10 and 100,000 times
for N = 10⁸. It never grows → **O(1)**.

::scene{lesson="class-06" step="loop-1e5"}

(Careful: in real C++, `10^5` is not "10 to the power 5". `^` is XOR, a bit operation, and the
loop `i<=10^5` actually never stops. Write `100000`. The lesson step explains this.)

## Worked examples

**Example 1: Sum4**

```cpp
int Sum4(int ar[], int N){
    int s=0;
    for(int i=0; i<4; i++){ s=s+ar[i]; }
    return s;
}
```
4 iterations for every N → **O(1)**.

**Example 2: no loop at all**

```cpp
int area(int L, int W){ return L*W; }
```
One multiplication, always → **O(1)**.

**Example 3: a loop that looks like it uses N but doesn't**

```cpp
for(int i=0; i<100; i++){ print(N); }
```
N appears in the body, but the **bound** is 100 → 100 iterations → **O(1)**. What decides the
growth is how many times the loop runs, not whether N is mentioned.

**Example 4: run it with two different N**

```cpp run
#include <iostream>
using namespace std;
int countIters(int N){
    int c = 0;
    for(int i=0; i<4; i++){ c++; }
    return c;
}
int main(){
    cout << countIters(10) << " " << countIters(100000) << endl;
}
```
<!-- expect: 4 4 -->

Same 4 iterations for N = 10 and N = 100,000.

**Example 5: Class 5's max4**

The Class 5 notes asked for the time complexity of max4, which also loops `i < 4`: O(1). (It also
gives the wrong answer for most arrays, because it only looks at 4 elements: fast but wrong.)

## Common mistakes

- **"O(1) means 1 iteration."** No: 4, 100 or 10⁵ fixed iterations are all O(1).
- **"O(1) means fast."** A fixed 10¹⁰ iterations is O(1) and still takes 100 seconds. Big O is
  about growth, not about speed for one input.
- **Looking for N in the code.** `for(i=0;i<100;i++) print(N)` mentions N but is O(1).
  `for(i=0;i<len;i++)` never says N but is O(N) if len grows with the input.
- **Forgetting that the bound can be hidden.** A loop up to `ar.size()` or to a parameter is not
  constant.

## In exams and interviews

- "What is the time complexity of this code?" with a fixed loop (`i < 4`, `i <= 1000`) → O(1).
- "Accessing `ar[i]` is O(?)" → O(1): one memory lookup, whatever the array size.
- "Can you do it in O(1) extra space?" → space version of the same idea: a fixed number of
  variables (see [Space complexity](#/concept/space-complexity)).
- Trick: a loop to a constant like 10⁵ or 10⁹ is O(1) on paper, but if it is 10⁹ it is still TLE.

## Recap

- O(1) = constant: the work does not change when N changes.
- Fixed loops (`i < 4`, `i <= 100000`) are O(1), however big the constant.
- Test: make N 10× bigger; if the iterations stay the same, it is O(1).
- O(1) is about growth, not about being fast.
- In C++, `10^5` is XOR, not a power.

## Check yourself

:::check
q: `for(int i=1; i<=1000; i++){ s = s + N; }`: time complexity?
options: ["O(1)", "O(N)", "O(1000N)", "O(N²)"]
correct: 0
why: The bound is 1000, fixed. N is only used in the body.
:::

:::check
q: Which statement is true?
options: ["O(1) code can take a long time if its constant is huge", "O(1) code always runs in 1 step", "O(1) code never has loops", "O(1) is the same as O(N) for small N"]
correct: 0
why: O(1) only says the work does not grow with N. A fixed 10¹⁰ iterations is O(1) and takes about 100 s.
:::

:::check
q: A function finds the maximum of the first 4 elements. Why is it O(1) even though the array has N elements? (thinking)
options: ["It never looks past index 3, so N does not change its work", "Arrays are always O(1)", "Finding a maximum is always O(1)", "Because it returns one value"]
correct: 0
why: Its loop is i < 4. N only changes the array, not how many elements are visited.
:::

## Connected ideas

- [Iterations](#/concept/iteration): how to count them.
- [Instructions, the 10⁸ rule and TLE](#/concept/instructions-and-tle): a big constant can still be
  too slow.
- [Space complexity](#/concept/space-complexity): O(1) space = a fixed number of variables.
- Class 5: the order of complexities, O(1) < O(log N) < O(√N) < O(N) < O(N log N) < O(N²) < …
