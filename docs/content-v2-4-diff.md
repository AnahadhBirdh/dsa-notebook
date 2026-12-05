# Content changes for UI v2.4 (Phase 98): review before Phase 99

Written for the reviewer. Every change below is in **Extra** text (`answer` and `extra` items, the
app's own explanations). **No line of the mentor's notes was changed**, and no `intro` needed a change
(all are already ≤ 120 characters). A script checked that every step's `notes` and all other
fields are identical to before, and that every number in a changed step's answer / extra text is
still there (same numbers, same count).

What changed, and why (docs/UI_V2_4.md section 5):
1. **Answer items start with a short lead** ending in `:` or `→` (under 40 characters). The step
   panel shows the lead in bold as the start of a numbered "Why" point. 30 answer items were
   reworded only at the start (the words after the lead are kept; a few gained or lost a linking word
   such as "So", "But", "This is").
2. **Long extra items were split** into two short ones (one idea each, at most 220 characters):
   8 items.
3. **Extra items got a kind**, which picks their small card in the step panel: PICTURE IT,
   REMEMBER, WATCH OUT or IN C++. Items without a kind stay on the default EXTRA card. 61
   items only got a kind (their text is unchanged). Every card is still labelled "· EXTRA".

Also new: the content check (part of `npm run check:lessons`) fails when an `intro` is over 120
characters or an `answer` / `extra` item is over 220. All lessons pass.

Golden values (scene, complexity, code-run, nested-rows) were not changed.

## Class 0 (`class-00`)

- **primes-1** · extra[0] · kind → **remember** (REMEMBER card). Text unchanged: “Exactly 2 factors, no more and no less. That is why 1 is NOT prime: it has only one factor (1 itself).”
- **gcd-5** · extra[0] · kind → **remember** (REMEMBER card). Text unchanged: “Neither 15 nor 22 is prime, yet their gcd is still 1. gcd = 1 does not require prime numbers.”
- **proof-1** · extra[0] · kind → **remember** (REMEMBER card). Text unchanged: “This is proof by contradiction: assume the opposite of what we want, and show it leads to something impossible.”
- **proof-5** · extra[2] · kind → **watch** (WATCH OUT card). Text unchanged: “Common mistake: thinking 'X + 1 is always prime'. It is not (30031 is not). The proof only needs Y to have a prime factor outside the list.”

## Class 1 (`class-01`)

- **algo-2** · extra[1] · kind → **remember** (REMEMBER card). Text unchanged: “Order matters: you cannot enter the PIN before inserting the card. A program is the same: the right instructions in the wrong order give a wrong result.”
- **ds-1** · extra[0] · kind → **picture** (PICTURE IT card). Text unchanged: “CB1 and CB2 are probably the children's bedrooms, and MB the master bedroom.”
- **ds-2** · extra[0] · kind → **picture** (PICTURE IT card). Text unchanged: “The house is the computer's memory, the rooms are the different structures, and the stuff is our data.”
- **stack-1** · extra[0] · kind → **picture** (PICTURE IT card). Text unchanged: “Like a pile of plates: you put a new plate on top, and you also take a plate from the top.”
- **cf-1** · extra[0] · kind → **remember** (REMEMBER card). Text unchanged: “% gives the remainder after dividing. 24 % 4 = 0 because 24 = 4 × 6 exactly, so 4 is a factor.”
- **cf-3** · extra[0] · kind → **remember** (REMEMBER card). Text unchanged: “1 and N are always factors of N, for every N. In both examples they are the first and last factor (highlighted in the notes).”
- **cf-5** · extra[0] · kind → **remember** (REMEMBER card). Text unchanged: “We can't give time in seconds without knowing how fast the machine is. So we assume a typical server does about 10^8 (100,000,000) loop iterations per second.”
- **opt-1** · extra[0] · kind → **remember** (REMEMBER card). Text unchanged: “Factors come in pairs. The arcs join each factor i with its partner N/i. Find one, and you get the other for free.”
- **opt-3** · extra[1] · kind → **cpp** (IN C++ card). Text unchanged: “The notes highlight i*i <= N in green. It avoids computing √N, which uses decimals and can be slightly off for large numbers. For very large N, use long long so i*i does not overflow.”
- **opt-4** · extra[0] · kind → **watch** (WATCH OUT card). Text unchanged: “Look at 6 <= 6: here i and N/i are the same number. Keep this in mind, it matters in the code.”
- **opt-7** · extra[0] · kind → **watch** (WATCH OUT card). Text unchanged: “The factors of 16 are 1, 2, 4, 8, 16: that is 5. Adding 2 for i = 4 would count 4 twice and give 6.”

## Class 3 (`class-03`)

- **log-1** · extra[0] · kind → **remember** (REMEMBER card). Text unchanged: “Exponential asks: 2 raised to 3 is what? (8). Logarithm asks the opposite: 2 raised to what gives 8? (3). So log₂(8) = 3.”
- **log-5** · extra[0] · kind → **remember** (REMEMBER card). Text unchanged: “Remember this one: whenever we find N = 2^k, the number of steps k is log₂N.”
- **it-2** · extra[0] · kind → **watch** (WATCH OUT card). Text unchanged: “A common mistake is to say 50. The loop starts at 3, so 1 and 2 are never used.”
- **it-4** · extra[0] · kind → **watch** (WATCH OUT card). Text unchanged: “i < N means N itself is not used, so the last value is N − 1. From 0 to N − 1 there are still N numbers.”
- **it-8** · extra[0] · kind → **watch** (WATCH OUT card). Text unchanged: “0 × 2 = 0. i stays 0 forever, so 0 < N stays true forever. The fix is to start at i = 1.”
- **nest-5** · extra[1] · kind → **watch** (WATCH OUT card). Text unchanged: “l starts at 1 once, before the outer loop. In the first round the while loop runs until l = 11. After that l stays 11, so l <= 10 is false in every later round.”
- **nest-5** · extra[2] · kind → **watch** (WATCH OUT card). Text unchanged: “Outer loop: N. Inner loop: 10 in total (all in the first round). Total: N + 10. It is not 10N!”

## Class 3.5 (`class-03-5`)

- **q1** · answer[1]
  - before: “About N/2 iterations. Dropping the constant 1/2, this is O(N).”
  - after: “Iterations: about N/2. Dropping the constant 1/2, this is O(N).”
- **q1** · extra[0] · split into 2
  - before: “Careful with the last line: print(i) is outside the for loop. In real C++, i only exists inside the loop, so this line does not compile. It does not change the number of iterations. The "Runnable version" declares i before the loop so the code can run.”
  - after: “Careful with the last line: print(i) is outside the for loop. In real C++, i only exists inside the loop, so this line does not compile.” *(kind: watch)*
  - after: “It does not change the number of iterations. The "Runnable version" declares i before the loop so the code can run.”
- **q2** · answer[0]
  - before: “i = N, N/2, N/4, …, 1, then 1/2 = 0 and the loop stops. N = 16 → 16, 8, 4, 2, 1: 5 iterations.”
  - after: “Values of i: N, N/2, N/4, …, 1, then 1/2 = 0 and the loop stops. N = 16 → 16, 8, 4, 2, 1: 5 iterations.”
- **q2** · answer[1]
  - before: “That is log₂N + 1 (log₂N rounded down, plus 1). In Class 3 the condition was i > 1, which stopped one round earlier. Either way: O(log N).”
  - after: “Count: log₂N + 1 (log₂N rounded down, plus 1). In Class 3 the condition was i > 1, which stopped one round earlier. Either way: O(log N).”
- **q3** · answer[1]
  - before: “log₅N + 1 iterations. The base of the log (2, 5, 10…) only changes a constant factor, so this is O(log N) too.”
  - after: “Count: log₅N + 1 iterations. The base of the log (2, 5, 10…) only changes a constant factor, so this is O(log N) too.”
- **q4** · answer[0]
  - before: “After k rounds, s = 1 + 2 + … + k = k(k + 1)/2 (the sum formula from Class 3).”
  - after: “After k rounds: s = 1 + 2 + … + k = k(k + 1)/2 (the sum formula from Class 3).”
- **q4** · answer[1]
  - before: “The loop stops once k(k + 1)/2 > N, so k² ≈ 2N and k ≈ √(2N). N = 20 → s goes 1, 3, 6, 10, 15, 21: 6 iterations.”
  - after: “When it stops: k(k + 1)/2 > N, so k² ≈ 2N and k ≈ √(2N). N = 20 → s goes 1, 3, 6, 10, 15, 21: 6 iterations.”
- **q4** · answer[2]
  - before: “√(2N) = √2 × √N, and √2 is a constant, so this is O(√N).”
  - after: “Big O: √(2N) = √2 × √N, and √2 is a constant, so this is O(√N).”
- **q5** · answer[0]
  - before: “i starts at 1 and i = i × i = 1 × 1 = 1. i never grows, so for any N ≥ 1 the condition i <= N stays true forever: an infinite loop.”
  - after: “i never grows: it starts at 1 and i = i × i = 1 × 1 = 1, so for any N ≥ 1 the condition i <= N stays true forever: an infinite loop.”
- **q5** · answer[1]
  - before: “If i started at 2, it would go 2, 4, 16, 256, … (squaring each time), and the loop would run only about log₂(log₂N) times.”
  - after: “If i started at 2: it would go 2, 4, 16, 256, … (squaring each time), and the loop would run only about log₂(log₂N) times.”
- **q7** · answer[1]
  - before: “s passes N when k² > N, so after about √N odd numbers. But i also steps through the even numbers in between, so i reaches about 2√N.”
  - after: “When s passes N: k² > N, so after about √N odd numbers. But i also steps through the even numbers in between, so i reaches about 2√N.”

## Class 4 (`class-04`)

- **n5** · extra[1] · kind → **remember** (REMEMBER card). Text unchanged: “The highlighted note: b − a + 1 only works when b >= a. If b < a, the range is empty: 0 numbers.”
- **n7** · extra[0] · kind → **watch** (WATCH OUT card). Text unchanged: “After the first round, l is 11 and nobody resets it. So "l <= 10" is false for every later i: the while loop runs 0 times.”
- **n8** · extra[1] · split into 2
  - before: “Exactly: for N = 16 (a power of 2) the outer loop runs 16, 8, 4, 2, 1 = 5 times (log₂N + 1) and the inner loop 31 = 2N − 1 times. For other N (e.g. 10) the inner total is a little less than 2N − 1 (18 instead of 19). The Big-O is the same.”
  - after: “Exactly: for N = 16 (a power of 2) the outer loop runs 16, 8, 4, 2, 1 = 5 times (log₂N + 1) and the inner loop 31 = 2N − 1 times.”
  - after: “For other N (e.g. 10) the inner total is a little less than 2N − 1 (18 instead of 19). The Big-O is the same.”
- **hw1** · answer[3]
  - before: “This is the "N/2 LogN" tricky question listed in the course plan for TC 3.”
  - after: “Course plan: this is the "N/2 LogN" tricky question listed for TC 3.”
- **hw2** · answer[3]
  - before: “This is the "4^N" tricky question listed in the course plan for TC 3.”
  - after: “Course plan: this is the "4^N" tricky question listed for TC 3.”
- **hw2** · extra[0] · kind → **cpp** (IN C++ card). Text unchanged: “In the notes, 2^N means "2 to the power N". In real C++ code you would write pow(2, N) or (1 << N): the ^ symbol is a different operation (XOR, coming in the Bit Manipulation classes).”
- **hw4** · answer[2]
  - before: “So the code is O(N^(k+1)) for a fixed k. With k = 2 (the runnable copy): O(N³).”
  - after: “Big O: the code is O(N^(k+1)) for a fixed k. With k = 2 (the runnable copy): O(N³).”
- **hw5** · answer[0]
  - before: “j is created once, before both loops, and only ever goes up (j++).”
  - after: “j is shared: it is created once, before both loops, and only ever goes up (j++).”
- **hw5** · answer[1]
  - before: “However the while loop behaves for each i, j can go up at most N times in the whole run, because it stops at j = N.”
  - after: “At most N rounds: however the while loop behaves for each i, j can go up at most N times in the whole run, because it stops at j = N.”

## Class 5 (`class-05`)

- **sort-two** · answer[1]
  - before: “But log₂N grows very slowly, while N/10 keeps growing. At N = 1,000,000: DSort ≈ 1,993, NSort = 100,000.”
  - after: “Large N: log₂N grows very slowly, while N/10 keeps growing. At N = 1,000,000: DSort ≈ 1,993, NSort = 100,000.”
- **sort-two** · answer[2]
  - before: “So the answer changes with N. The next step (the graph in the notes) shows where it changes.”
  - after: “It depends on N: the answer changes with N. The next step (the graph in the notes) shows where it changes.”
- **graph** · extra[2] · kind → **remember** (REMEMBER card). Text unchanged: “Big O ignores the base of the log anyway: log₂N = 3.32 × log₁₀N, and constant multipliers are dropped (rule 3 on page 3).”
- **aa-def** · extra[0] · kind → **remember** (REMEMBER card). Text unchanged: “"Asymptotic" means "as N gets very large". We stop asking "exactly how many iterations?" and ask "how fast does the count grow when N grows?".”
- **aa-how** · extra[1] · kind → **remember** (REMEMBER card). Text unchanged: “Big O is read "order of": O(N) = "grows like N".”
- **order-ladder** · extra[2] · kind → **watch** (WATCH OUT card). Text unchanged: “This order is for large N. For small N it can break: at N = 9, N³ = 729 is still bigger than 2^9 = 512; from N = 10 on, 2^N stays ahead (1,024 > 1,000). Move the N slider to see where the order holds.”
- **bo-q3** · extra[0] · kind → **watch** (WATCH OUT card). Text unchanged: “A bigger coefficient does not make a term "higher order": 5N log N has the bigger number, but N² grows faster. Only the order list decides.”
- **const** · extra[1] · kind → **remember** (REMEMBER card). Text unchanged: “Bigger constants only move the crossing point to the right. They never stop the crossing from happening.”
- **search** · extra[1] · kind → **remember** (REMEMBER card). Text unchanged: “Why always the worst case? It is a promise: the code never does more than this, whatever input the user (or the online judge) gives.”
- **max4** · answer[1]
  - before: “4 iterations that never grow with N = constant iterations → **O(1)**.”
  - after: “Constant: 4 iterations that never grow with N = constant iterations → **O(1)**.”
- **max4** · answer[2]
  - before: “Class 6 (page 2) solves the same pattern (Sum4) the same way: "# Iterations = 4 → O(1): constant iterations, fixed / not depending on input".”
  - after: “Same in Class 6: page 2 solves the same pattern (Sum4) the same way: "# Iterations = 4 → O(1): constant iterations, fixed / not depending on input".”
- **max4** · extra[1] · kind → **cpp** (IN C++ card). Text unchanged: “INT_MIN is the smallest int (−2,147,483,648, from <climits>). Any element is ≥ it, so the first comparison always updates max.”

## Class 6 (`class-06`)

- **loop-1e5** · extra[0] · kind → **watch** (WATCH OUT card). Text unchanged: “O(1) does not mean "1 iteration" or "fast". It means the count does not grow with N: 10⁵ for N = 10 and still 10⁵ for N = 10⁸. On the chart, the green line is flat.”
- **loop-1e5** · extra[1] · split into 2
  - before: “Careful in real C++: `^` is not "to the power", it is XOR (a bit operation, coming in the Bit Manipulation classes). Worse, C++ checks `<=` before `^`, so `i<=10^5` means `(i<=10)^5`, which is never 0: the loop never stops. Write `100000` (or `1e5`) instead.”
  - after: “Careful in real C++: `^` is not "to the power", it is XOR (a bit operation, coming in the Bit Manipulation classes).” *(kind: watch)*
  - after: “Worse, C++ checks `<=` before `^`, so `i<=10^5` means `(i<=10)^5`, which is never 0: the loop never stops. Write `100000` (or `1e5`) instead.” *(kind: cpp)*
- **tle-count** · extra[0] · split into 2
  - before: “5N + 3 is a safe upper count. Exactly, `c++` runs only for factors, and there is one extra `i <= N` check at the end: 4N + (number of factors) + 4. For N = 10 that is 48 instead of 53. The Big O is the same: O(N).”
  - after: “5N + 3 is a safe upper count. Exactly, `c++` runs only for factors, and there is one extra `i <= N` check at the end: 4N + (number of factors) + 4.”
  - after: “For N = 10 that is 48 instead of 53. The Big O is the same: O(N).”
- **tle-assume** · extra[0] · kind → **remember** (REMEMBER card). Text unchanged: “This is where the "10⁸ iterations ≈ 1 second" rule from earlier classes comes from.”
- **tle-try** · extra[0] · split into 2
  - before: “Uses the notes' rule (10⁸ iterations per second, 1 second limit). Verdicts: under 5×10⁷ iterations works, 5×10⁷ … 10⁸ might fail or pass, over 10⁸ TLE (the "≈ 10⁸" band is our choice; the scenes in Learn mode use the same rule).”
  - after: “Uses the notes' rule (10⁸ iterations per second, 1 second limit).” *(kind: remember)*
  - after: “Verdicts: under 5×10⁷ iterations works, 5×10⁷ … 10⁸ might fail or pass, over 10⁸ TLE (the "≈ 10⁸" band is our choice; the scenes in Learn mode use the same rule).”
- **con-code** · extra[0] · kind → **watch** (WATCH OUT card). Text unchanged: “With three values of 10⁹ the sum is 3,000,000,000, already more than an int can hold. As a long it prints correctly.”
- **con-code** · extra[1] · kind → **cpp** (IN C++ card). Text unchanged: “Exact limits: int is −2,147,483,648 … 2,147,483,647 (≈ ±2×10⁹, as in the notes); a 64-bit long is about ±9.2×10¹⁸ (the notes round to 8×10¹⁸).”
- **con-code** · extra[2] · kind → **cpp** (IN C++ card). Text unchanged: “On some compilers (e.g. Visual C++ on Windows) `long` is only 32 bits. `long long` is 64 bits everywhere, so it is the safe choice for 10¹⁴.”
- **con-try** · extra[0] · kind → **watch** (WATCH OUT card). Text unchanged: “3,000,000,000 does not fit in an int, so it wraps around and prints −1,294,967,296: a wrong answer with no error. The playground shows an overflow warning on the line `s=s+ar[i];`.”
- **sc-def** · extra[0] · kind → **remember** (REMEMBER card). Text unchanged: “Total space counts everything in memory: the input you were given, the output you return, and the extra variables the algorithm creates.”
- **sc-def** · extra[1] · kind → **remember** (REMEMBER card). Text unchanged: “Auxiliary space counts only the extra. It is the "SC" (space complexity) usually asked for.”
- **sc-1** · extra[0] · kind → **remember** (REMEMBER card). Text unchanged: “int is 4 bytes and long is 8 bytes (the notes' sizes). N is the input (red in the notes), so it is not counted.”
- **sc-2** · extra[1] · kind → **cpp** (IN C++ card). Text unchanged: “In real C++ two arrays in one function cannot both be named `ar`. The playground will report that; rename the second one (e.g. `arr`) to run it. The bytes are the same.”
- **sc-3** · extra[1] · kind → **remember** (REMEMBER card). Text unchanged: “Same rules as time: keep the highest order term (8N²), drop the constant 8 → O(N²).”
- **trick** · answer[2]
  - before: “So the code is O(N^(k+1)). With k = 2 (the runnable copy): N = 5 → 55 inner iterations, O(N³).”
  - after: “Big O: the code is O(N^(k+1)). With k = 2 (the runnable copy): N = 5 → 55 inner iterations, O(N³).”

## Class 6.5 (`class-06-5`)

- **fact-def** · extra[0] · kind → **remember** (REMEMBER card). Text unchanged: “0! = 1 is a definition (an empty product is 1). It keeps formulas like nCr working when R = 0 or R = N.”
- **fact-main** · extra[0] · kind → **watch** (WATCH OUT card). Text unchanged: “f starts at 1, not 0: anything × 0 is 0.”
- **fact-try** · extra[0] · kind → **cpp** (IN C++ card). Text unchanged: “12! = 479,001,600 fits in an int. 13! = 6,227,020,800 does not (int max is 2,147,483,647), so gcc prints 1932053504: wrong, with no error.”
- **fact-try** · extra[1] · kind → **cpp** (IN C++ card). Text unchanged: “The playground shows the overflow warning on `f=f*i;`. Use `long long` (and `%lld`) to go up to 20!.”
- **ncr-main** · extra[0] · split into 2
  - before: “Careful with the brackets on the ans line. In C, `/` and `*` are done left to right, so `Nf/(NRf)*(Rf)` means `(Nf/NRf)*Rf` = (120/6)*2 = **40**, not 10. The notes' square brackets show the intent: divide by the product. Write `Nf/(NRf*Rf)`.”
  - after: “Careful with the brackets on the ans line. In C, `/` and `*` are done left to right, so `Nf/(NRf)*(Rf)` means `(Nf/NRf)*Rf` = (120/6)*2 = **40**, not 10.” *(kind: watch)*
  - after: “The notes' square brackets show the intent: divide by the product. Write `Nf/(NRf*Rf)`.” *(kind: cpp)*
- **fn-syntax** · extra[1] · kind → **remember** (REMEMBER card). Text unchanged: “The first line is also called the function header (or signature); the part in { } is the body.”
- **fn-rule1** · answer[0]
  - before: “The compiler reads the file **top to bottom**. When it reaches `fact(4)` inside main, it must already know fact: its name, input types and output type.”
  - after: “Top to bottom: the compiler reads the file **top to bottom**. When it reaches `fact(4)` inside main, it must already know fact: its name, input types and output type.”
- **fn-rule1** · answer[1]
  - before: “If fact is written below main, a C compiler (gcc) warns 'implicit declaration of function'; C++ stops with an error ('was not declared in this scope'). Writing it on top avoids both.”
  - after: “If fact is below main: a C compiler (gcc) warns 'implicit declaration of function'; C++ stops with an error ('was not declared in this scope'). Writing it on top avoids both.”
- **fn-rule1** · extra[0] · kind → **cpp** (IN C++ card). Text unchanged: “Later you will see a prototype: `int fact(int n);` on top lets you write the body below main.”
- **fn-call** · extra[2] · kind → **remember** (REMEMBER card). Text unchanged: “Writing the function is the **definition**; using it is a **call**. One definition, three calls (the screwdriver).”
- **fn-sum** · extra[1] · kind → **remember** (REMEMBER card). Text unchanged: “`sum(30,40);`: sum runs and returns 70, but nobody stores or prints it, so 70 is simply thrown away. No error (rule 5), and nothing is printed.”
- **fn-void** · extra[0] · split into 2
  - before: “The last line is a deliberate mistake: max returns nothing (void), so `printf("%d", max(50,40))` has nothing to print. gcc stops with 'invalid use of void expression' (rule 7). `int y = max(50,40);` (commented out) fails the same way.”
  - after: “The last line is a deliberate mistake: max returns nothing (void), so `printf("%d", max(50,40))` has nothing to print.” *(kind: watch)*
  - after: “gcc stops with 'invalid use of void expression' (rule 7). `int y = max(50,40);` (commented out) fails the same way.” *(kind: cpp)*
- **se-check** · extra[0] · kind → **cpp** (IN C++ card). Text unchanged: “`# i is even` is the mentor's note, not C. The runnable copy uses `//`.”
- **mr-void-return** · extra[0] · kind → **remember** (REMEMBER card). Text unchanged: “`return;` (no value) = return nothing. Here it is the last line of the if, so it changes nothing: optional. It matters when lines come after it (Q11 below).”
- **mr-memory** · extra[0] · kind → **picture** (PICTURE IT card). Text unchanged: “This is the 'call stack': each call gets a box (frame) for its own variables; it is removed when the call ends. The quizzes Q12–Q15 draw these boxes.”
- **q9** · answer[0]
  - before: “`return;` returns nothing, which is allowed in a void function. test2 prints 'Hi ', ends, main prints 'Hello'.”
  - after: “`return;` in a void function: it returns nothing, which is allowed. test2 prints 'Hi ', ends, main prints 'Hello'.”
- **q10** · answer[1]
  - before: “In C, bool/true/false need `#include <stdbool.h>` (before C23). Without it gcc says 'unknown type name bool'.”
  - after: “In C: bool/true/false need `#include <stdbool.h>` (before C23). Without it gcc says 'unknown type name bool'.”
- **q11** · answer[1]
  - before: “Here `return;` in a void function is not optional: without it the output would be 'Even Odd Hello'.”
  - after: “Not optional here: without `return;` in this void function, the output would be 'Even Odd Hello'.”
- **q12** · answer[0]
  - before: “sum(x,y) copies x = 100 into sum's a and y = 200 into sum's b (rule 4). sum's a and b are not main's a and b (own memory block), so the answer is 100 + 200 = 300, not 10 + 5.”
  - after: “Copies (rule 4): sum(x,y) copies x = 100 into sum's a and y = 200 into sum's b. sum's a and b are not main's a and b (own memory block), so the answer is 100 + 200 = 300, not 10 + 5.”
- **q13** · answer[0]
  - before: “sum makes its own x = 20, y = 30 (different from main's x, y), but returns a + b = 100 + 200 = 300.”
  - after: “Own variables: sum makes its own x = 20, y = 30 (different from main's x, y), but returns a + b = 100 + 200 = 300.”
- **q14** · answer[0]
  - before: “a = 20; b = 30; changes sum's copies (no `int`, so no new variables). a + b = 50. main's x and y are still 100 and 200: only the copies changed.”
  - after: “Only the copies change: a = 20; b = 30; changes sum's copies (no `int`, so no new variables). a + b = 50. main's x and y are still 100 and 200.”
- **q15** · answer[0] · split into 2
  - before: “The parameters a and b are already sum2's variables. `int a = 20, b = 30;` declares them a second time in the same block → compile error. gcc (C): "'a' redeclared as different kind of symbol"; g++: "declaration of 'int a' shadows a parameter".”
  - after: “Declared twice: the parameters a and b are already sum2's variables, and `int a = 20, b = 30;` declares them a second time in the same block → compile error.”
  - after: “Compiler messages: gcc (C): "'a' redeclared as different kind of symbol"; g++: "declaration of 'int a' shadows a parameter".”
- **lc** · answer[0] · split into 2
  - before: “On LeetCode you write only the function. The website has its own hidden main that reads the test input and calls your function by its **name**, passing the **parameters** in a fixed order and types, and checks the **return value**.”
  - after: “On LeetCode: you write only the function. The website has its own hidden main that reads the test input.”
  - after: “The hidden main: calls your function by its **name**, passing the **parameters** in a fixed order and types, and checks the **return value**.”
- **cf-void** · extra[0] · kind → **cpp** (IN C++ card). Text unchanged: “`return N;` in a void function: gcc (C) only warns "'return' with a value, in function returning void"; g++ (C++) stops with an error. Either way it is a mistake: void means nothing comes back.”
- **cf-nonvoid** · extra[0] · split into 2
  - before: “half(10) returns 5. half(7) skips the if and reaches the end of the function with no return: in C and C++ the value is **undefined** (garbage, any number). gcc warns 'control reaches end of non-void function'.”
  - after: “half(10) returns 5. half(7) skips the if and reaches the end of the function with no return: in C and C++ the value is **undefined** (garbage, any number).” *(kind: watch)*
  - after: “gcc warns 'control reaches end of non-void function'.” *(kind: cpp)*
- **lp-inc** · extra[0] · kind → **remember** (REMEMBER card). Text unchanged: “Rule from the notes: when i goes **up** (i++), the condition compares with the **upper** limit: i <= N.”
- **lp-dec** · extra[0] · kind → **watch** (WATCH OUT card). Text unchanged: “When i goes **down** (i--), compare with the **lower** limit: i >= 1. Writing i <= N here would never be false → infinite loop (Class 3 & 4).”
- **ps-bug** · extra[0] · kind → **watch** (WATCH OUT card). Text unchanged: “A return ends the function at once (rule from page 7). At i = 1, 1 ≠ 9 → the else returns false, so i = 2 and i = 3 are never tried. Answer for 9: false (wrong).”
- **ps-bug** · extra[1] · kind → **remember** (REMEMBER card). Text unchanged: “It only works for N = 1. Rule of thumb: return 'false' only after the loop has tried everything.”
- **ps-ok** · extra[1] · kind → **watch** (WATCH OUT card). Text unchanged: “Careful with very big N (near 2×10⁹): i*i can overflow int before the loop stops. Use `(long long)i*i <= N` or `i <= N/i`.”
