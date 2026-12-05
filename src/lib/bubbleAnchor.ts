// Where the dialog bubble points (docs/LEARN_MODE.md "Anchors"): the element the frame changes.
//   1. a scene's anchor id (`data-anchor="cpu"`)
//   2. the element the diagram marks with `data-bubble-anchor`
//   3. the picture's current mark (.is-current / .is-lit / .is-top / .is-focus, then .flash)
//   4. on a code step: the variable that changed in the Variables panel, else the line being run
//   5. the picture itself (an opening frame where nothing in particular changes)

const visible = (el: Element) => el.getClientRects().length > 0 && !el.closest('details:not([open]) > :not(summary), [aria-hidden="true"]');

/** Where the bubble's anchor is: inside the picture, or in the code panel / Variables of a code step. */
export function findAnchor(stage: HTMLElement, anchorId: string | null | undefined): HTMLElement | null {
  const last = (root: ParentNode | null | undefined, selector: string): HTMLElement | null => {
    if (!root) return null;
    const all = [...root.querySelectorAll<HTMLElement>(selector)].filter(visible);
    return all[all.length - 1] ?? null;
  };
  if (anchorId) return last(stage, `[data-anchor="${CSS.escape(anchorId)}"]`);
  const own = last(stage, '[data-bubble-anchor]') ?? last(stage, '.is-current, .is-lit, .is-top, .is-focus') ?? last(stage, '.flash, .flash-svg');
  if (own) return own;
  // a code step: the variable that changed, else the line being run (its code panel sits beside the picture)
  const root = stage.closest('.lesson-stage, .dev-sample, .concept-scene, .diagram-panel')?.parentElement ?? stage.parentElement;
  const code = last(root, '.vars tr.is-changed') ?? last(root, '.vars tr.is-tested') ?? last(root, '.code-dock .code-line.is-active, .code-with-vars .code-line.is-active, .step-code .code-line.is-active');
  if (code) return code;
  // nothing in particular changes (an opening frame, a whole-picture frame): the picture itself
  const picture = stage.firstElementChild;
  return picture instanceof HTMLElement && visible(picture) ? picture : null;
}

