/// <reference lib="dom" />
// The overflow rules on the current page (docs/UI_V2_4.md section 1): (o) text wider than its box,
// (f) bare text or <sup>/<sub> as a flex / grid child, (s) text over a sibling's text. Shared by
// check:overflow and check:v24.
import type { Page } from '@playwright/test';

export function overflowProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const root = document.querySelector('#root') ?? document.body;
    const css = new Map<Element, CSSStyleDeclaration>();
    const style = (el: Element) => {
      let st = css.get(el);
      if (!st) {
        st = getComputedStyle(el);
        css.set(el, st);
      }
      return st;
    };
    const rects = new Map<Element, DOMRect>();
    const rect = (el: Element) => {
      let r = rects.get(el);
      if (!r) {
        r = el.getBoundingClientRect();
        rects.set(el, r);
      }
      return r;
    };
    const name = (el: Element) => {
      const cls = (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean).slice(0, 2).join('.');
      const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 32);
      return `<${el.tagName.toLowerCase()}${cls ? `.${cls}` : ''}> "${text}"`;
    };
    const visible = new Map<Element, boolean>();
    const shown = (el: Element): boolean => {
      const known = visible.get(el);
      if (known !== undefined) return known;
      const st = style(el);
      const r = rect(el);
      const parent = el.parentElement;
      const ok =
        st.display !== 'none' &&
        st.visibility !== 'hidden' &&
        Number(st.opacity) >= 0.05 &&
        r.width > 0 &&
        r.height > 0 &&
        !el.classList.contains('sr-only') && !(el.parentElement?.tagName === 'DETAILS' && !(el.parentElement as HTMLDetailsElement).open && el.tagName !== 'SUMMARY') && !(st.position === 'absolute' && r.width <= 1 && r.height <= 1) &&
        !el.hasAttribute('hidden') &&
        (!parent || parent === root || shown(parent));
      visible.set(el, ok);
      return ok;
    };
    const scrollsOnPurpose = (el: Element) => /auto|scroll/.test(style(el).overflowX) && !!el.closest('pre, code, [data-scroll-x], .cm-editor, table, [role="tablist"]');
    const skip = 'svg, .cm-editor, pre, code, [data-overflow-ok]';
    const all = [...root.querySelectorAll('*')].filter((el) => el instanceof HTMLElement && !el.closest(skip)) as HTMLElement[];
    for (const el of all) {
      if (!shown(el)) continue;
      const st = style(el);
      // (o) wider inside than its box
      if (st.display !== 'inline' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && !scrollsOnPurpose(el)) {
        const box = rect(el);
        let sticks = st.overflowX !== 'visible';
        // a visible overflow counts when TEXT sticks out (decorative bleeds such as a border that
        // runs to the card edge are fine); text inside a box that scrolls on purpose is fine too
        if (!sticks)
          for (const c of el.querySelectorAll('*')) {
            if (c.closest('svg') && !(c instanceof SVGSVGElement)) continue;
            if (![...c.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '')) continue;
            if (!shown(c)) continue;
            const scroller = c.parentElement?.closest('pre, [data-scroll-x], .cm-editor');
            if (scroller && el.contains(scroller) && scroller !== el) continue;
            const r = rect(c);
            if (r.right > box.right + 1 || r.left < box.left - 1) {
              sticks = true;
              break;
            }
          }
        if (sticks) out.push(`(o) ${name(el)} content ${el.scrollWidth}px in ${el.clientWidth}px`);
      }
      // (f) flex / grid: bare text next to other children, or <sup>/<sub> as a child
      if (/flex|grid/.test(st.display)) {
        const bare = [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '');
        if (bare && el.children.length > 0) out.push(`(f) ${name(el)} has bare text next to other ${st.display} children`);
        if ([...el.children].some((c) => c.tagName === 'SUP' || c.tagName === 'SUB')) out.push(`(f) ${name(el)} has <sup>/<sub> as a ${st.display} child`);
      }
      // (s) text of one child box overlapping text of a sibling box (boxes only: inline text wraps)
      const kids = [...el.children].filter(
        // a box marked data-overflow-ok lies over its siblings on purpose (UI v2.5: the question pop-up over the scene)
        (c) => c instanceof HTMLElement && shown(c) && !['inline', 'contents'].includes(style(c).display) && !['fixed', 'sticky'].includes(style(c).position) && c.getAttribute('aria-hidden') !== 'true' && !c.hasAttribute('data-overflow-ok'),
      ) as HTMLElement[];
      if (kids.length > 1) {
        const textRects = (k: HTMLElement) => {
          const out: DOMRect[] = [];
          const walker = document.createTreeWalker(k, NodeFilter.SHOW_TEXT);
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if (!(n.textContent ?? '').trim() || !n.parentElement || !shown(n.parentElement) || n.parentElement.closest('svg')) continue;
            const range = document.createRange();
            range.selectNodeContents(n);
            // only the part you can see: clipped by every scrolling / clipping box above it
            let clip = { l: -1e9, t: -1e9, r: 1e9, b: 1e9 };
            for (let up = n.parentElement as Element | null; up && up !== root; up = up.parentElement) {
              const st = style(up);
              if (st.overflowX !== 'visible' || st.overflowY !== 'visible') {
                const r = rect(up);
                clip = { l: Math.max(clip.l, r.left), t: Math.max(clip.t, r.top), r: Math.min(clip.r, r.right), b: Math.min(clip.b, r.bottom) };
              }
            }
            for (const r of range.getClientRects()) {
              const v = new DOMRect(Math.max(r.left, clip.l), Math.max(r.top, clip.t), 0, 0);
              const right = Math.min(r.right, clip.r);
              const bottom = Math.min(r.bottom, clip.b);
              if (right - v.left > 0 && bottom - v.top > 0) out.push(new DOMRect(v.left, v.top, right - v.left, bottom - v.top));
            }
          }
          return out;
        };
        const texts = kids.map(textRects);
        for (let a = 0; a < kids.length; a++)
          for (let b = a + 1; b < kids.length; b++) {
            const hitAt = (texts[a] ?? []).flatMap((ra) => (texts[b] ?? []).map((rb) => [Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top)])).find(([w, h]) => (w ?? 0) > 2 && (h ?? 0) > 2);
            if (hitAt) out.push(`(s) ${name(kids[a] as Element)} overlaps ${name(kids[b] as Element)} by ${Math.round(hitAt[0] ?? 0)}×${Math.round(hitAt[1] ?? 0)}px`);
          }
      }
    }
    return out;
  });
}

