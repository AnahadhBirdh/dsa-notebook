// Scenes always fit their box (docs/UI_V2_5.md section 4.1). The scene's content sits in an
// absolutely placed box inside the scene area (16px padding; 40px more at the bottom when there is
// a KEY strip), and:
//   - a scene that is one drawing (an <svg>, maybe inside single wrappers): the SVG's viewBox is
//     set to the bounds of everything it draws (labels included) + 16px, with
//     preserveAspectRatio="xMidYMid meet", so it fills the box and small drawings are scaled up.
//     The bounds only grow within a step (the picture does not zoom back and forth between beats).
//   - anything else (HTML, or a drawing with HTML labels laid over it): scaled down as a whole
//     (never up) to fit, centred.
// Nothing is ever drawn outside the scene area.
import { useLayoutEffect, useRef, type ReactNode } from 'react';

const PAD = 16;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The one SVG this content is (through single-child wrappers), else null. */
function singleSvg(root: HTMLElement): { svg: SVGSVGElement; chain: HTMLElement[] } | null {
  const chain: HTMLElement[] = [];
  let el: Element = root;
  for (let depth = 0; depth < 6; depth++) {
    const kids = [...el.children].filter((c) => !c.matches('.sr-only, [data-fit-skip]'));
    if (kids.length !== 1) return null;
    const only = kids[0] as Element;
    if (only instanceof SVGSVGElement) return { svg: only, chain };
    if (!(only instanceof HTMLElement)) return null;
    // a wrapper with its own text beside the drawing is not "one drawing"
    if ([...only.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim())) return null;
    chain.push(only);
    el = only;
  }
  return null;
}

/** Sets an inline style only when it changes (our own writes must not wake the observer again). */
function put(el: HTMLElement | SVGElement, prop: 'width' | 'height' | 'maxWidth' | 'maxHeight' | 'margin' | 'transform', value: string) {
  if (el.style[prop] !== value) el.style[prop] = value;
}

export function SceneFit({ children, resetKey, hasKey }: { children: ReactNode; resetKey: string; hasKey: boolean }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const bounds = useRef<{ key: string; box: Box | null }>({ key: resetKey, box: null });

  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    let pending = 0;
    const fit = () => {
      pending = 0;
      if (bounds.current.key !== resetKey) bounds.current = { key: resetKey, box: null };
      const W = o.clientWidth;
      const H = o.clientHeight;
      if (W < 2 || H < 2) return;
      const one = singleSvg(i);
      if (one) {
        const { svg, chain } = one;
        if (i.dataset.fit !== 'svg') i.dataset.fit = 'svg';
        put(i, 'transform', 'none');
        put(i, 'width', '100%');
        put(i, 'height', '100%');
        for (const w of chain) {
          put(w, 'width', '100%');
          put(w, 'height', '100%');
          put(w, 'maxWidth', 'none');
          put(w, 'maxHeight', 'none');
          put(w, 'margin', '0');
        }
        let bb: DOMRect;
        try {
          bb = svg.getBBox();
        } catch {
          return;
        }
        if (bb.width < 1 || bb.height < 1) return;
        const prev = bounds.current.box;
        const box: Box = prev
          ? (() => {
              const x = Math.min(prev.x, bb.x);
              const y = Math.min(prev.y, bb.y);
              return { x, y, w: Math.max(prev.x + prev.w, bb.x + bb.width) - x, h: Math.max(prev.y + prev.h, bb.y + bb.height) - y };
            })()
          : { x: bb.x, y: bb.y, w: bb.width, h: bb.height };
        bounds.current.box = box;
        const vb = `${Math.floor(box.x - PAD)} ${Math.floor(box.y - PAD)} ${Math.ceil(box.w + 2 * PAD)} ${Math.ceil(box.h + 2 * PAD)}`;
        if (svg.getAttribute('viewBox') !== vb) svg.setAttribute('viewBox', vb);
        if (svg.getAttribute('preserveAspectRatio') !== 'xMidYMid meet') svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
        if (svg.hasAttribute('width')) svg.removeAttribute('width');
        if (svg.hasAttribute('height')) svg.removeAttribute('height');
        put(svg, 'width', '100%');
        put(svg, 'height', '100%');
        put(svg, 'maxWidth', 'none');
        put(svg, 'maxHeight', 'none');
        return;
      }
      // HTML: lay out at the full width, then scale down to fit (never up)
      // (layout sizes ignore transforms: no need to undo the scale to measure)
      if (i.dataset.fit !== 'html') i.dataset.fit = 'html';
      put(i, 'height', '');
      put(i, 'width', `${W}px`);
      const w = Math.max(i.scrollWidth, i.offsetWidth);
      const h = Math.max(i.scrollHeight, i.offsetHeight);
      const s = Math.min(1, W / Math.max(1, w), H / Math.max(1, h));
      put(i, 'transform', s < 0.999 ? `translate(-50%, -50%) scale(${s.toFixed(3)})` : 'translate(-50%, -50%)');
    };
    const soon = () => {
      if (!pending) pending = requestAnimationFrame(fit);
    };
    fit();
    const ro = new ResizeObserver(soon);
    ro.observe(o);
    const mo = new MutationObserver(soon);
    mo.observe(i, { childList: true, subtree: true, attributes: true, characterData: true });
    void document.fonts?.ready.then(soon);
    return () => {
      ro.disconnect();
      mo.disconnect();
      cancelAnimationFrame(pending);
    };
  }, [resetKey]);

  return (
    <div ref={outer} className={`v25-fit${hasKey ? ' has-key' : ''}`}>
      <div ref={inner} className="v25-fit__inner">
        {children}
      </div>
    </div>
  );
}
