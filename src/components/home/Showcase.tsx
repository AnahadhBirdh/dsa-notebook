// The home hero's showcase card (docs/HOME_V2_3.md): five scenes in turn on an 800 ms beat, each
// with the mentor's notes in three views (Notes | Code | Plain) and a bubble sentence per beat.
// Auto-play pauses with the button (WCAG 2.2.2), while the page is hidden and while the card is off
// screen; reduced motion turns it off, shows each scene's last beat and adds ‹ beat › buttons.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { stageBeat, trayAt, trayBeat, trayCodeLines, type BeatInfo, type TrayPick } from '../../home/beats';
import { TRAY_NS, trayCases } from '../../home/tray';
import { BEAT_MS, readNotesView, saveNotesView, showcaseScenes, type NotesView, type ShowcaseScene } from '../../lib/showcase';
import { usePrefersReducedMotion } from '../diagrams/animation/usePrefersReducedMotion';
import { GuideText } from '../guide/GuideText';
import { MathText } from '../lesson/MathText';
import { HomeTray } from './HomeTray';
import { ShowcaseStage } from './ShowcaseStage';

const VIEWS: { id: NotesView; label: string }[] = [
  { id: 'notes', label: 'Notes' },
  { id: 'code', label: 'Code' },
  { id: 'plain', label: 'Plain' },
];

const CAVEAT_HREF = 'https://fonts.googleapis.com/css2?family=Caveat:wght@500;700&display=swap';

/** Caveat is only for the Notes panel, so it is loaded when the showcase first appears. */
function useCaveat() {
  useEffect(() => {
    if (document.querySelector(`link[href="${CAVEAT_HREF}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = CAVEAT_HREF;
    document.head.appendChild(link);
  }, []);
}

interface Pos {
  scene: number;
  beat: number;
}

export function Showcase() {
  useCaveat();
  const scenes = showcaseScenes();
  const reduced = usePrefersReducedMotion();
  const last = (k: number) => (scenes[k]?.beats ?? 1) - 1;
  const [pos, setPos] = useState<Pos>(() => ({ scene: 0, beat: reduced ? last(0) : 0 }));
  const [autoChoice, setAuto] = useState(true);
  const [trayPick, setTrayPick] = useState<TrayPick | null>(null);
  const [view, setViewState] = useState<NotesView>(readNotesView);
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  const [offscreen, setOffscreen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const auto = autoChoice && !reduced;
  const running = auto && !hidden && !offscreen;

  // the beat clock
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => {
      setPos((p) => {
        if (p.beat + 1 < (scenes[p.scene]?.beats ?? 1)) return { scene: p.scene, beat: p.beat + 1 };
        return { scene: (p.scene + 1) % scenes.length, beat: 0 };
      });
    }, BEAT_MS);
    return () => window.clearInterval(t);
  }, [running, scenes]);

  // pause while the page is hidden or the card is scrolled away
  useEffect(() => {
    const onVis = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    const el = cardRef.current;
    let io: IntersectionObserver | null = null;
    if (el && 'IntersectionObserver' in window) {
      io = new IntersectionObserver((entries) => {
        const e = entries[entries.length - 1];
        if (e) setOffscreen(!e.isIntersecting);
      });
      io.observe(el);
    }
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      io?.disconnect();
    };
  }, []);

  const scene = scenes[pos.scene] as ShowcaseScene;
  const isTray = scene.id === 'tray';
  const pick = trayPick ?? trayAt(pos.beat);
  const info: BeatInfo = isTray ? trayBeat(pick) : stageBeat(scene, pos.beat);
  const codeLines = isTray ? trayCodeLines(pick.n) : scene.code.lines;
  const codeExtra = isTray ? true : scene.code.extra;

  const pickScene = (k: number) => {
    setPos({ scene: k, beat: reduced ? last(k) : 0 });
    setTrayPick(null);
  };
  const toggle = () => {
    if (!autoChoice) setTrayPick(null);
    setAuto(!autoChoice);
  };
  const stepBeat = (d: number) => setPos((p) => ({ scene: p.scene, beat: Math.max(0, Math.min(last(p.scene), p.beat + d)) }));
  const setView = (v: NotesView) => {
    setViewState(v);
    saveNotesView(v);
  };
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, k: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    e.stopPropagation();
    const next = (k + (e.key === 'ArrowRight' ? 1 : -1) + scenes.length) % scenes.length;
    pickScene(next);
    tabRefs.current[next]?.focus();
  };
  const onPickTray = (algo: number, n: number) => {
    setTrayPick({ algo, n });
    setAuto(false);
  };

  const progress = ((pos.beat + 1) / scene.beats) * 100;
  const head = info.suffix ? `${scene.title} · ${info.suffix}` : scene.title;
  const algos = trayCases();

  return (
    <div className="showcase" ref={cardRef} data-scene={scene.id} data-beat={pos.beat} data-running={running ? 'true' : 'false'}>
      <div className="showcase__tabs">
        <div className="showcase__tablist" role="tablist" aria-label="Animations">
          {scenes.map((s, k) => {
            const on = k === pos.scene;
            return (
              <button
                key={s.id}
                ref={(el) => {
                  tabRefs.current[k] = el;
                }}
                type="button"
                role="tab"
                id={`showcase-tab-${s.id}`}
                aria-selected={on}
                aria-controls="showcase-panel"
                tabIndex={on ? 0 : -1}
                className={`showcase__tab${on ? ' is-on' : ''}`}
                onClick={() => pickScene(k)}
                onKeyDown={(e) => onTabKey(e, k)}
              >
                {s.tab}
                <span className="showcase__tab-class">{s.classLabel}</span>
                {on && <span className="showcase__tab-bar" style={{ width: `${progress}%` }} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <span className="showcase__gap" />
        {reduced && (
          <span className="showcase__beats">
            <button type="button" className="showcase__icon" aria-label="Previous beat" onClick={() => stepBeat(-1)} disabled={pos.beat === 0}>
              ‹
            </button>
            <span className="showcase__beat-label">beat</span>
            <button type="button" className="showcase__icon" aria-label="Next beat" onClick={() => stepBeat(1)} disabled={pos.beat >= last(pos.scene)}>
              ›
            </button>
          </span>
        )}
        <button type="button" className="showcase__icon showcase__play" aria-label={auto ? 'Pause the animations' : 'Play the animations'} onClick={toggle} disabled={reduced}>
          <span aria-hidden="true">{auto ? '❚❚' : '▶'}</span>
        </button>
      </div>

      <div className="showcase__titlerow">
        <span className="showcase__title">{head}</span>
        <span className="showcase__gap" />
        <div className="showcase__views" role="group" aria-label="Notes view">
          {VIEWS.map((v) => (
            <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => setView(v.id)}>
              {v.label}
            </button>
          ))}
        </div>
      </div>

      <div className="showcase__body" id="showcase-panel" role="tabpanel" aria-labelledby={`showcase-tab-${scene.id}`}>
        <div className={`showcase__notes is-${view}`} tabIndex={0} aria-label={`${scene.tab}: ${VIEWS.find((v) => v.id === view)?.label}`}>
          {view === 'notes' && (
            <div className="showcase__paper" key={scene.id}>
              <span className="showcase__margin" aria-hidden="true" />
              <div className={`showcase__src${scene.notes.extra ? ' is-extra' : ''}`}>{scene.notes.label}</div>
              {scene.notes.lines.map((line, k) => (
                <div key={k} className={`showcase__ink${k === 0 ? ' is-first' : ''}`} style={{ animationDelay: `${k * 250}ms` }}>
                  <span className={k === scene.notes.lines.length - 1 && k > 0 ? 'showcase__hl' : undefined}>
                    <MathText text={line} />
                  </span>
                </div>
              ))}
            </div>
          )}
          {view === 'code' && (
            <div className="showcase__code">
              {codeExtra && <div className="showcase__code-tag">Example · Extra, not from the class notes</div>}
              {codeLines.map((line, k) => (
                <div key={k} className={`showcase__code-line${info.line === k ? ' is-on' : ''}`}>
                  <span className="showcase__code-n">{k + 1}</span>
                  <span className="showcase__code-t">{line}</span>
                </div>
              ))}
            </div>
          )}
          {view === 'plain' && (
            <div className="showcase__plain">
              <div className="showcase__src">IN PLAIN WORDS</div>
              <ol>
                {scene.plain.map((t, k) => (
                  <li key={k}>
                    <span className="showcase__chip" aria-hidden="true">
                      {k + 1}
                    </span>
                    <span>
                      <MathText text={t} />
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        <div className="showcase__stage">
          {isTray ? <HomeTray algo={pick.algo} n={pick.n} /> : <ShowcaseStage kind={scene.kind} state={scene.scene?.states[pos.beat]} params={scene.scene?.def.params ?? {}} />}
          <div className="showcase__controls">
            {isTray && (
              <>
                <div className="home-seg" role="group" aria-label="Algorithm">
                  {algos.map((a, k) => (
                    <button key={a.label} type="button" aria-pressed={k === pick.algo} onClick={() => onPickTray(k, pick.n)}>
                      {a.label}
                    </button>
                  ))}
                </div>
                <div className="home-seg" role="group" aria-label="N">
                  <span className="home-seg__label" aria-hidden="true">
                    N =
                  </span>
                  {TRAY_NS.map((x, k) => (
                    <button key={x.label} type="button" aria-pressed={k === pick.n} aria-label={`N = ${x.label}`} onClick={() => onPickTray(pick.algo, k)}>
                      {x.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="showcase__bubble">
        <span className="showcase__bubble-icon" aria-hidden="true">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
            <path d="M4 5h16v11H9l-5 4z" />
          </svg>
        </span>
        <span className="showcase__say" aria-live="polite">
          <GuideText text={info.say} />
        </span>
        <span className="showcase__gap" />
        <Link className="showcase__open" to={scene.href}>
          Open lesson →
        </Link>
      </div>
    </div>
  );
}
