import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import help from '../../data/help-text.json';
import { readStorage, writeStorage } from '../../lib/storage';

const key = 'dsa-onboarding-done';
const targets = ['[data-guide="lessons"]', '.anim-play', '[data-guide="input"]', '[data-guide="practice"]', '.ask-fab'];
const demo = '/lesson/class-04/2';

export function StartGuide() {
  const [index, setIndex] = useState<number | null>(() => readStorage(key) === '1' ? null : 0);
  const panel = useRef<HTMLElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const done = () => {
    writeStorage(key, '1');
    setIndex(null);
    launcher.current?.focus();
  };

  useLayoutEffect(() => {
    const selector = index === null ? undefined : targets[index];
    if (!selector) return;
    let target: HTMLElement | null = null;
    const align = () => {
      const element = panel.current;
      if (!element) return;
      const next = Array.from(document.querySelectorAll<HTMLElement>(selector)).find((el) => el.getClientRects().length) ?? null;
      if (next !== target) {
        target?.classList.remove('guide-target');
        target = next;
        target?.classList.add('guide-target');
        target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      const rect = (target ?? launcher.current)?.getBoundingClientRect();
      if (!rect) return;
      const width = element.offsetWidth;
      const height = element.offsetHeight;
      const left = Math.min(window.innerWidth - width - 8, Math.max(8, rect.left));
      const below = rect.bottom + 10;
      const top = below + height <= window.innerHeight ? below : Math.max(8, rect.top - height - 10);
      element.style.left = `${left}px`;
      element.style.top = `${top}px`;
    };
    align();
    const timer = window.setInterval(align, 100);
    window.addEventListener('resize', align);
    window.addEventListener('scroll', align, true);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', align);
      window.removeEventListener('scroll', align, true);
      target?.classList.remove('guide-target');
    };
  }, [index]);

  useEffect(() => {
    if (index !== null) panel.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [index]);

  return (
    <>
      <button ref={launcher} type="button" className="theme-button" aria-label="Start here guide" aria-expanded={index !== null} onClick={() => setIndex(0)}>?</button>
      {index !== null && (
        <section ref={panel} className="start-guide" role="dialog" aria-label="Start here"
          onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); done(); } }}>
          <strong>Start here</strong>
          <p>{help.onboarding[index]}</p>
          <div>
            <button type="button" onClick={() => {
              if (index === targets.length - 1) done();
              else {
                if (index === 0) navigate(demo);
                setIndex(index + 1);
              }
            }}>{index === targets.length - 1 ? 'Done' : 'Next tip'}</button>
            <button type="button" onClick={done}>Skip guide</button>
          </div>
        </section>
      )}
    </>
  );
}
