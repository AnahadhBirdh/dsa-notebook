# Build plan, part 30: arrays and vectors in the Playground scene

Run this after Part 29. A student pasted LeetCode "Trapping Rain Water" (two pointers on a
`vector<int>`) into the Playground. The interpreter is right (`trap([5,2,8,1,9,3,7,4,10,6])`
returns 23), but:
1. the scene area stays **empty** for all 37 steps (the scene picker found no scene and fell
   back to a trace view that draws nothing);
2. Variables shows `height` as plain text `[5, 2, 8, …]`;
3. the KEY strip is cut off ("box = one varia…");
4. the array input box is huge and leaves only ~6 lines for the editor;
5. the Complexity card lacks the "iterations it really ran" bars and the Will it TLE? box.

Commit this file first: `git add -A && git commit -m "Spec for Part 30"`

---

## Phase 116: array scene, never an empty scene

```
1. New scene kind array-pointers (in the scene engine, also used by lessons and Explain my code):
   - one row of cells for an array or vector (values on top, indexes under), 3D paper tiles as in
     the other scenes; up to 40 cells, then "…" and the last 3;
   - every int variable that is used as an index into that array (height[left], height[right])
     drawn as a labelled pointer above its cell (left in --ink, right in green, a third one in
     orange); the cell being read is outlined blue and a written cell green, as in v2-arrays;
   - when two pointers move toward each other, shade the cells between them (the part still to
     check) and fade the cells already done;
   - a "Cells | Bars" switch: Bars draws each value as a bar of that height (the natural picture
     for rain water, histograms, stock prices). Default: Bars when the array is called height /
     heights / h or when the code compares two elements of the same array, otherwise Cells;
   - KEY: "cell = one element · ↓ left / ↓ right = the indexes · shaded = still to check".
2. Scene picker: vector<int> / int arr[] parameters or locals indexed by loop variables → this
   scene. Keep nested loops → nested-rows, etc. If nothing matches, the fallback trace view must
   still draw every array as cells and every scalar as a box: **a scene is never empty**. Add to
   check:scene-fit: fail if beat 1 of any scene draws no element.
3. Variables card: arrays and vectors as a row of small cells with their index pointers (not
   text); scalars as tiles; the tested-now line ("height[left] < height[right] → 5 < 6 ✓").
4. Bubble narration for arrays: "left = 1, right = 9: height[1] = 2 < height[9] = 6, so the left
   side moves. 2 < leftMax = 5, so water += 5 − 2 = 3 (water = 3)."
5. KEY strip: never cut off. Wrap to a second line, or use the short texts above.
6. Playground layout: the array input is ONE line (with a ⤢ button that opens a bigger box), so the
   editor keeps most of the left column. Random / Sorted / Reverse sit on the same line.
7. Complexity card for array inputs: run with random arrays of size 10, 100 and 1000 and show the
   "iterations it really ran" bars, the growth sentence and Will it TLE? for N = 10⁵, as in
   docs/PAGES_V2_5.md §1.

Tests (golden, checked with g++):
- trap([5,2,8,1,9,3,7,4,10,6]) = 23
- trap([0,1,0,2,1,0,1,3,2,1,2,1]) = 6
- trap([4,2,0,3,2,5]) = 9
- The scene for trap draws the cells, the left/right pointers on every beat, and the shaded range;
  the pointers match the Variables values on every beat (sync test).
- Complexity for trap: Time O(N), Space O(1), and the measured iterations grow ×10 when N grows
  ×10.
Screenshots at 1440 × 900 of the trap example at beats 1, 10 and the last one, in Cells and Bars.
Then run all checks and deploy.
```

**Check yourself**
- Paste the rain-water code and press Run. You see the heights as bars, with `left` and `right`
  arrows moving toward each other and the space between them shaded. The bubble explains every
  move and how much water was added.
- Variables shows `height` as cells with the two arrows.
- The KEY is fully readable, and the editor shows the whole function.
