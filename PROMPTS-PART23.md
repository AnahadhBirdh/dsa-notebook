# Build plan, part 23: UI v2.2 (light theme, course map rail, Next always visible)

After Part 22. Fixes the sidebar scroll jump, the hidden Next button, the heavy dark theme and
the empty space in the stage, and replaces the course sidebar with the new map rail.

Unzip this kit into `dsa-notebook`, replacing files:
- `docs/UI_V2_2.md` (new): read it first; it wins over UI_V2.md and UI_V2_1.md
- `design/lesson-screen-v2-2.dc.html` (new): reference design, open in a browser, never import
- `PROMPTS-PART23.md` (this file)

Commit: `git add -A && git commit -m "Spec for UI v2.2"`

Every phase: build, lint, test. Golden tests must not change (layout and colours only).

---

## Phase 86: light theme

```
Read docs/UI_V2_2.md section 1 and open design/lesson-screen-v2-2.dc.html. Make the light
"paper" tokens the default and keep the dark ones as an optional Night theme (moon toggle in the
header menu, remembered in localStorage dsa-notebook:theme:v1). Update the scene palettes (slab
sides, shadow, text in scenes) for light; cubes keep their paper / red looks. Green is only used
as a fill or as --hl-text, never light green text on white. Run axe on home, a lesson step, a
theory page, practice and the playground in both themes: 0 contrast errors. Screenshots of
Class 6 tle-try in both themes.
```

---

## Phase 87: the course map rail

```
Read docs/UI_V2_2.md section 2. Remove the course sidebar and build the index-tab rail (MAP
button, one tab per class, the current class's tab sticking out with its progress ring, ✓ badges,
hover slide + tooltip, press M) and the floating map card (overlays the page; class title,
progress, sections with done/total, the current section open with its steps; clicking a step
opens it and closes the card; closes with ✕ / Esc / M / outside click; focus trap; open
animation from the tab; reduced motion). Phones: bottom bar + bottom sheet.
Fix the scroll bug: no scrollIntoView on click anywhere in the map; only the card's own list
scrolls to the current step when it opens.
e2e: with the page scrolled to the middle, click every class tab, every section and a step in
the card: window.scrollY and the rail's scrollTop never change. Keyboard-only run: M opens,
arrows move, Enter opens a step, Esc closes and focus returns to the tab.
```

---

## Phase 88: step panel with Next always in view

```
Read docs/UI_V2_2.md section 3. Make the step panel 400px, sticky, window-height, with a fixed
header (step number, tag, title, icon buttons for Bookmark / Review / My notes), a scrolling body
and a fixed footer ("Up next", ← Back, the wide dark Next button with the green arrow; "Finish
Class N ✓" on the last step). Under 1100px: the panel goes under the stage and the footer becomes
a sticky bottom bar.
Test: for every step of every lesson at 1440 × 900 and 1280 × 720, the Next button is fully
inside the viewport without scrolling.
```

---

## Phase 89: live state panel under the code box

```
Read docs/UI_V2_2.md section 5 (it reverses UI_V2_1 section 2). Move the live state panel
(Variables, Iteration budget, Memory, Call stack, counters) out of the step panel into the stage
lane, directly under the code panel, as in design/lesson-screen-v2-2.dc.html. One component,
rows supplied by the diagram; max 260px high with its own scroll; under the code panel also when
the lane goes under the scene (< 880px). Remove it from the step panel.
Test: on Class 6 sum4, tle-try and sc-maxarr the panel is inside the stage card below the code
panel. Screenshots of those three steps at 1440px.
```

---

## Phase 90: the stage fits its content

```
Read docs/UI_V2_2.md section 4. The stage takes the space between rail and step panel; its height
follows the content (min 420px, scene area min 320px, max window height), smaller content is
centred vertically, small diagrams use comfortable sizes (derivation lines 26–34px, max width
640px). Add a check: for every step of every lesson at 1440 × 900, the empty space inside the
stage's scene area is at most 120px above or below the content. Show me the report and
screenshots of Class 3 "What is a logarithm?", Class 0 "Today's content", Class 6 tle-try and
Class 3 cmp-4. Then deploy.
```

**Check yourself**
- The app is light and calm; the moon toggle switches to the old dark look.
- No sidebar. The tabs on the left show where you are; MAP or a tab opens the floating map; the
  page never jumps when you click inside it.
- The Next button is always visible at the bottom of the step panel.
- Short animations sit in the middle of their box; there are no big empty areas.
- Variables (and the Iteration budget, Memory, Call stack) sit under the code box, next to the
  animation, not under the step text.
- Put the app and the design side by side: they should look the same.
