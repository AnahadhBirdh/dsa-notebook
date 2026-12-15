// Scenes always fit their box (docs/UI_V2_5.md section 4.1). The scene's content sits in an
// absolutely placed box inside the scene area (16px padding; 40px more at the bottom when there is
// a KEY strip), and:
//   - a scene that is one drawing (an <svg>, maybe inside single wrappers): the SVG's viewBox is
//     set to the bounds of everything it draws (labels included) + 16px, with
//     preserveAspectRatio="xMidYMid meet", so it fills the box and small drawings are scaled up.
//     The bounds only grow within a step (the picture does not zoom back and forth between beats).
//   - anything else (HTML, or a drawing with HTML labels laid over it): scaled as a whole to fit,
//     centred (down as far as needed, up at most 1.25×).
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
        // the bounds of everything drawn, as shown on screen (so a piece moved by a CSS transform,
        // like the i cursor, counts where it is), in the SVG's own units
        const ctm = svg.getScreenCTM();
        if (!ctm) return;
        const inv = ctm.inverse();
        let x0 = Infinity;
        let y0 = Infinity;
        let x1 = -Infinity;
        let y1 = -Infinity;
        for (const g of svg.querySelectorAll<SVGGraphicsElement>('text, rect, path, polygon, polyline, circle, ellipse, line, image, use, foreignObject')) {
          if (g.closest('defs, clipPath, mask, pattern, marker, symbol')) continue;
          const r = g.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) continue;
          for (const [px, py] of [
            [r.left, r.top],
            [r.right, r.bottom],
          ] as const) {
            const p = new DOMPoint(px, py).matrixTransform(inv);
            x0 = Math.min(x0, p.x);
            y0 = Math.min(y0, p.y);
            x1 = Math.max(x1, p.x);
            y1 = Math.max(y1, p.y);
          }
        }
        if (!Number.isFinite(x0)) return;
        const bb = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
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
      // the real content: through wrappers that hold one element (a frame around a poll card)
      let core: HTMLElement = i;
      for (let d = 0; d < 4; d++) {
        const kids = [...core.children].filter((c): c is HTMLElement => c instanceof HTMLElement && !c.matches('.sr-only, [data-fit-skip]'));
        // stop at a box without its own size (display: contents rows)
        if (kids.length !== 1 || !kids[0] || kids[0].offsetWidth === 0) break;
        core = kids[0];
      }
      const h = Math.max(i.scrollHeight, i.offsetHeight, core.offsetHeight);
      // the box is scaled about its centre: every side of the content (overflow included) must stay
      // inside. A narrow card in the middle may grow; one that sits to a side, or spills over its
      // box, may not (in the wide pop-out view that pushed it out of the scene)
      const ir = i.getBoundingClientRect();
      const now = i.offsetWidth > 0 ? ir.width / i.offsetWidth : 1;
      const left = core === i ? 0 : (core.getBoundingClientRect().left - ir.left) / (now || 1);
      const right = left + (core === i ? Math.max(i.scrollWidth, i.offsetWidth) : Math.max(core.offsetWidth, core.scrollWidth, 1));
      const reach = Math.max(W / 2 - left, right - W / 2, 1);
      // a small card (a poll) may grow a little (≤ 1.25×) so it is easy to read; bigger ones only shrink
      const s = Math.min(1.25, W / 2 / reach, H / Math.max(1, h));
      put(i, 'transform', Math.abs(s - 1) > 0.001 ? `translate(-50%, -50%) scale(${s.toFixed(3)})` : 'translate(-50%, -50%)');
    };
    const soon = () => {
      if (!pending) pending = requestAnimationFrame(fit);
    };
    fit();
    const ro = new ResizeObserver(soon);
    ro.observe(o);
    // the content's own size can change with no change in the DOM (a drawing whose height follows
    // its width, a font, a details panel): fit again then too (a transform never resizes it)
    ro.observe(i);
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
    // data-overflow-ok: it clips on purpose; check:scene-fit checks what is drawn inside it
    <div ref={outer} className={`v25-fit${hasKey ? ' has-key' : ''}`} data-overflow-ok="">
      <div ref={inner} className="v25-fit__inner">
        {children}
      </div>
    </div>
  );
}
