# Home page v2.2 (the missing Phase 91 spec)

This is section 6 of docs/UI_V2_2.md. The copy of UI_V2_2.md that went with your Part 23 run did
not include it, so it is sent here on its own. The light theme tokens from UI_V2_2.md section 1
apply.

## The home page

Reference: `design/home-v2-2.dc.html` (click the O(N) … O(N²) and N buttons in the hero, and the
stations of the journey line). Replaces today's home page (a plain roadmap list + lesson list).

From top to bottom:
1. **Header** (same as the lesson pages, white).
2. **Hero**, two columns:
   - Left: a pill "YOUR MENTOR'S NOTES, ANIMATED" with a pulsing dot; the headline "See what
     your code **really does.**" (Space Grotesk 60px, the last words with a green highlighter
     mark); one sentence; two buttons: dark **"Continue Class N · step M →"** (from the reader's
     real progress; first visit: "Start Class 0 →") and outline "Start from Class 0"; four
     numbers under them, **computed from the content** (classes so far, animated steps, practice
     questions, languages), never typed by hand.
   - Right: a **live tray demo** (the `tray` scene, small): buttons O(N) / O(N log N) / O(N√N) /
     O(N²) and N = 10³ / 10⁵ / 10⁶; cubes drop in, the stopwatch fills, the verdict pill (Works /
     Might fail or pass / TLE) and one sentence update. Same state machine and number formats as
     the lesson's tray (UI_V2.md section 7), so the numbers always match the lesson.
3. **Resume card** (only when the reader has progress): progress ring of the current class,
   "PICK UP WHERE YOU LEFT OFF", class and section title, "Step 8 of 18 · {step} · next up:
   {next}", purple "Resume →".
4. **How every step works**: three cards (1 Read the notes, 2 See it run, 3 Try it yourself), each
   with a small illustration on top (notes lines in the notes' ink colour; a mini beat counter;
   a code line with "✓ 4 / 4 tests passed"). Cards lift 4px on hover.
5. **Your journey, station by station**: the Class 0 roadmap as two metro lines (DSA 1: 13
   stations, DSA 2: 6). Done stations green, the current one purple, coming ones outlined; the
   done part of the line is green. Clicking a station shows its classes under the lines as cards
   (class number, title, Done / In progress / Next tag, progress bar, steps). Modules without
   lessons yet say "coming soon: lessons are added as the classes are converted". Keyboard:
   stations are buttons with `aria-pressed`.
6. **Two feature cards**: Playground (dark card, green button) and Practice (purple-tint card,
   purple button) with the real number of practice questions.
7. **Footer**: "Content from the class notes of our mentor, N. Satya Sai Siva Rama Krishna.
   Everything added is marked Extra." and "Press M anywhere for the course map".

Motion: cubes drop (as in lessons), the pill dot pulses, cards and stations lift / scale slightly
on hover; reduced motion: none of these. Phones: the hero stacks (demo under the text), the
metro lines scroll horizontally, the cards stack.

## Note for this run
`design/home-v2-3.dc.html` (in the Parts 24–26 kit) is this same page with the new hero box from
Part 24. Everything **below** the hero is identical in both files. Build Phase 91 so that the hero's
right box is the tray demo described above: Part 24 Phase 92 then turns it into the five-scene
showcase, keeping the tray as scene 1.
