import { Link } from 'react-router';
import { APP_NAME } from '../../config';
import { useUser } from '../../user/context';
import { dueCount, today } from '../../user/model';
import { ModeSwitch } from './ModeSwitch';

export function Header() {
  const { data } = useUser();
  const due = dueCount(data, today());
  return (
    <header className="app-header">
      <div className="app-header__inner">
        <Link to="/" className="brand">
          <BrandMark />
          <span>{APP_NAME}</span>
        </Link>
        <ModeSwitch />
        <Link to="/playground" className="header-link" aria-label="Playground: edit and run code">
          <span aria-hidden="true">✏️</span>
          <span className="header-link__text">Playground</span>
        </Link>
        <Link to="/practice" className="header-link" aria-label="Practice: questions and coding problems">
          <span aria-hidden="true">🎯</span>
          <span className="header-link__text">Practice</span>
        </Link>
        <Link to={due > 0 ? '/my?tab=review' : '/my'} className="header-link is-notes" aria-label={`My Notes${due ? `: ${due} review${due === 1 ? '' : 's'} due today` : ''}`}>
          <span aria-hidden="true">📒</span>
          <span className="header-link__text">My Notes</span>
          {due > 0 && (
            <span className="header-badge" aria-hidden="true">
              {due}
            </span>
          )}
        </Link>
      </div>
    </header>
  );
}

/** A small notebook page with a green highlighter stroke. */
function BrandMark() {
  return (
    <svg className="brand__mark" viewBox="0 0 28 28" aria-hidden="true">
      {/* Colors via style (not attributes): CSS variables work reliably there in every browser. */}
      <rect x="3" y="2" width="22" height="24" rx="4" strokeWidth="2"
        style={{ fill: 'var(--paper-raised)', stroke: 'var(--ink-purple)' }} />
      <path d="M9 2v24" strokeWidth="2" style={{ stroke: 'var(--margin-line)' }} />
      <rect x="11" y="9" width="11" height="4" rx="1.5" style={{ fill: 'var(--highlighter-strong)' }} />
      <path d="M12 11h9M12 17h9M12 21h6" strokeWidth="1.6" strokeLinecap="round"
        style={{ stroke: 'var(--ink-blue)' }} />
    </svg>
  );
}
