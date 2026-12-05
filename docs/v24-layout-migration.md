# Phase 100: one layout for every step

Every step of every class now uses the v2.4 lesson screen (docs/UI_V2_4_ALL.md section 1).

## Where the old layout was still used (before it was removed)

1. **`AnimatedDiagram` (every animated diagram, every Learn scene):** the bubble lived in a
   "narration lane" beside the picture (`.anim__body.has-side-lane`, chosen by a ResizeObserver when
   the body was ≥ 600px wide) or under it, with the code panel, result card and live state panel
   stacked in that lane, and the controls docked under the picture. Now: one scene card with the
   bubble bar on top (sentence + Play/Pause, ‹ beat n / m ›, speed), the scene at full width with its
   "How to read it" key, the counter tiles under it, and Code | Variables under the card.
2. **`StageCard`:** worked out `--body-max` so the side lane and the scene could scroll inside a
   window-high card. Removed (the v2.4 card follows its content).
3. **`StepPanel`:** could show the code and the Variables panel inside the step panel when a step's
   code was not in the stage (`codeInStage = false`). Every step with code puts it in the stage, so
   that branch and the prop were removed.
4. **The stage title row:** showed the section title; now `CLASS N · LESSON · TAG` and the step's
   short title.
5. **CSS:** the side-lane / lane rules in `animated.css` (3 rules), `v22.css` (6 rules and an emptied
   media block) and `stage-v2.css` (4 rules) were deleted.
6. **The pointer line** from the bubble to the anchor: the v2.4 design has none (the bubble bar sits
   above the scene). The anchor is still found and outlined; the line is hidden in the card.
7. **Bubble / anchor helpers:** looked for anchors and code lines inside `.bubble-lane`; now inside
   the card (`.v24-tiles`, `.lane-code` under the card).

Also in this phase: complexity chips moved after the callouts; `extraOnly` steps show a yellow "This
whole step is Extra, not from the class notes" card instead of From the notes; poll / poll-reveal
and Learn checkpoints use the Guess first option cards.
