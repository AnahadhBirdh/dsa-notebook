import { Link } from 'react-router';
import { APP_NAME } from '../../config';
import { NotesOnlyToggle } from './NotesOnlyToggle';
import { ThemeToggle } from './ThemeToggle';

export function Header() {
  return (
    <header className="app-header">
      <div className="app-header__inner">
        <Link to="/" className="brand">
          <BrandMark />
          <span>{APP_NAME}</span>
        </Link>
        <div className="header-tools">
          <NotesOnlyToggle />
          <ThemeToggle />
        </div>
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
