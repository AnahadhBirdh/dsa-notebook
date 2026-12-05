// The app header (docs/UI_V2.md section 2): logo tile + "DSA Notebook", the main nav (Lessons ·
// Practice · Playground · Theory · My Notes; the active one is a filled purple pill), the Learn /
// Revise switch. The "Ask Satya Sir · AI helper" button sits at its right end on lesson pages
// (AskAssistant). (Phones: the steps drawer opens from the "Steps" button on the stage, UI v2.1.)

import { NavLink, useLocation } from 'react-router';
import { APP_NAME } from '../../config';
import { useUser } from '../../user/context';
import { dueCount, today } from '../../user/model';
import { ModeSwitch } from './ModeSwitch';

export function Header() {
  const { data } = useUser();
  const due = dueCount(data, today());
  const { pathname } = useLocation();
  const onLesson = pathname.startsWith('/lesson/');
  const [first, ...rest] = APP_NAME.split(' ');
  const pill = ({ isActive }: { isActive: boolean }) => `nav-pill${isActive ? ' is-active' : ''}`;

  return (
    <header className="app-header">
      <div className="app-header__inner">
        <NavLink to="/" className="brand" end>
          <span className="brand__tile" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" strokeWidth="2.2">
              <path d="M4 5h11a3 3 0 0 1 3 3v11H7a3 3 0 0 1-3-3z" />
              <path d="M8 9h6M8 13h6" />
            </svg>
          </span>
          <span className="brand__name">
            {first} <span className="brand__accent">{rest.join(' ')}</span>
          </span>
        </NavLink>
        <span className="app-header__spacer" />
        <nav className="main-nav" aria-label="Main">
          <NavLink to="/" end className={({ isActive }) => pill({ isActive: isActive || onLesson })}>
            Lessons
          </NavLink>
          <NavLink to="/practice" className={pill}>
            Practice
          </NavLink>
          <NavLink to="/playground" className={pill}>
            Playground
          </NavLink>
          <NavLink to="/concepts" className={({ isActive }) => pill({ isActive: isActive || pathname.startsWith('/concept/') })}>
            Theory
          </NavLink>
          <NavLink
            to={due > 0 ? '/my?tab=review' : '/my'}
            className={({ isActive }) => `${pill({ isActive })} is-notes`}
            aria-label={`My Notes${due ? `: ${due} review${due === 1 ? '' : 's'} due today` : ''}`}
          >
            My Notes
            {due > 0 && (
              <span className="header-badge" aria-hidden="true">
                {due}
              </span>
            )}
          </NavLink>
        </nav>
        <ModeSwitch />
        {/* the Ask button (AskAssistant, lesson pages) is rendered here */}
        <span id="header-ask-slot" className="header-ask" />
      </div>
    </header>
  );
}
