# Build plan: Phase 91 (the missing home page phase from Part 23)

Your Part 23 run ended at Phase 90, because the copy you got was made before the home page was
added. This is the missing phase. Do it **before** Phase 92 of PROMPTS-PART24-26.md.

Unzip this kit into `dsa-notebook`:
- `docs/HOME_V2_2.md` (new): the home page spec (UI_V2_2.md section 6)
- `design/home-v2-2.dc.html` (new): the reference design (needs the design canvas; read it as the
  source for sizes, colours and wording; never import it). Everything below the hero is the same
  as in `design/home-v2-3.dc.html`.
- `PROMPTS-PHASE91.md` (this file)

Commit: `git add -A && git commit -m "Spec for Phase 91"`

---

## Phase 91: the new home page

```
Read docs/HOME_V2_2.md and design/home-v2-2.dc.html. Replace today's home page (roadmap list +
lesson list) with the new one: header, hero (pill, headline with the green highlighter mark,
sentence, "Continue Class N · step M →" from the reader's real progress or "Start Class 0 →" on a
first visit, "Start from Class 0", and four numbers computed from the content), the live tray demo
in the hero's right box (reuse the lesson tray's state machine and number formats), the resume
card from the reader's progress, the three "how every step works" cards, the journey metro lines
with clickable stations and class cards under them, the Playground and Practice cards with the
real question count, and the footer. Light theme tokens, motion and reduced motion, and phones as
specified. axe: 0 errors. Do not deploy yet. Then go straight on to Phase 92 in
PROMPTS-PART24-26.md, which turns the hero's right box into the five-scene showcase (the tray
becomes scene 1).
```
