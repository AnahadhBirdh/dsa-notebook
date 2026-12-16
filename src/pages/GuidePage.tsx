// /guide: every feature of DSA Notebook in one place (words in src/guide/content.ts): the loop each
// class follows, the features page by page, the keyboard shortcuts, and the lesson tour.
import { Link } from 'react-router';
import { ASSISTANT_NAME } from '../config';
import { KEYS, LOOP, SECTIONS } from '../guide/content';
import { stepPath } from '../lib/steps';
import '../styles/guide.css';

/** The lesson the tour runs on: it has every feature (code, numbers, variables, the animation). */
export const TOUR_PATH = `${stepPath('class-04', 2)}?tour=1`;

export default function GuidePage() {
  return (
    <div className="guide-page">
      <section className="guide-hero">
        <div className="guide-hero__text">
          <p className="guide-eyebrow">Guide · every feature in one place</p>
          <h1 className="guide-h1">How to use <span className="guide-hl">DSA Notebook</span></h1>
          <p className="guide-lead">What each feature does, where to find it and when it helps. Read it in five minutes, or take the one-minute tour on a real lesson.</p>
          <div className="guide-actions">
            <Link to={TOUR_PATH} className="guide-btn is-dark">Take the lesson tour <span>1 min</span></Link>
            <a href="#guide-keys" className="guide-btn" onClick={(e) => { e.preventDefault(); document.getElementById('guide-keys')?.scrollIntoView({ block: 'start' }); }}>Keyboard shortcuts</a>
          </div>
          <p className="guide-note">On any lesson, the <span className="guide-q" aria-hidden="true">?</span> Help button (by the step title) puts a ? on each feature: click one to see what it does. Hide help, or Esc, takes them away.</p>
        </div>
        <ol className="guide-loop" aria-label="The loop every class follows">
          <li className="guide-loop__head" aria-hidden="true">The loop every class follows</li>
          {LOOP.map((s, k) => (
            <li key={s.title} className="guide-loop__step">
              <span className="guide-loop__n" aria-hidden="true">{k + 1}</span>
              <span><b>{s.title}</b><span>{s.text}</span></span>
            </li>
          ))}
        </ol>
      </section>

      <nav className="guide-jump" aria-label="Guide sections">
        {SECTIONS.map((s, k) => (
          <a key={s.id} href={`#guide-${s.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(`guide-${s.id}`)?.scrollIntoView({ block: 'start' }); }}>
            {String(k + 1).padStart(2, '0')} · {s.title}
          </a>
        ))}
      </nav>

      {SECTIONS.map((s, k) => (
        <section key={s.id} id={`guide-${s.id}`} className="guide-section" aria-labelledby={`guide-h-${s.id}`}>
          <header className="guide-section__head">
            <span className="guide-section__n" aria-hidden="true">{String(k + 1).padStart(2, '0')}</span>
            <div>
              <h2 id={`guide-h-${s.id}`} className="guide-h2">{s.title}</h2>
              <p>{s.lead}</p>
            </div>
            <Link to={s.open.to} className="guide-open">{s.open.label} →</Link>
          </header>
          <div className="guide-cards">
            {s.cards.map((c) => (
              <article key={c.title} className="guide-feature">
                <p className="guide-feature__where">{c.where}</p>
                <h3>{c.title}</h3>
                <p>{c.text}</p>
                <div className="guide-feature__chips" aria-hidden="true">
                  {c.chips.map((chip) => <span key={chip}>{chip}</span>)}
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}

      <section id="guide-keys" className="guide-keys" aria-labelledby="guide-keys-h">
        <h2 id="guide-keys-h" className="guide-h2">Keyboard shortcuts</h2>
        <p>They work on lesson pages. Press <kbd>?</kbd> on any page to open this guide.</p>
        <dl>
          {KEYS.map((k) => (
            <div key={k.key}><dt><kbd>{k.key}</kbd></dt><dd>{k.what}</dd></div>
          ))}
        </dl>
      </section>

      <section className="guide-stuck">
        <p><b>Still stuck?</b> Ask {ASSISTANT_NAME} about the step you are on (press <kbd>/</kbd> on a lesson), or take the tour again.</p>
        <Link to={TOUR_PATH} className="guide-btn is-primary">Replay the tour</Link>
      </section>
    </div>
  );
}
