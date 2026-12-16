// The app header (docs/UI_V2.md section 2): logo tile + "DSA Notebook", the main nav (Lessons ·
// Practice · Playground · Theory · My Notes; the active one is a soft pill), a divider, the moon,
// and Ask Notebook AI (with the / hint), the same on every page (docs/PAGES_V2_5.md section 0; the
// helper is mounted once in AppShell). (Phones: the steps drawer opens from the "Steps" button on the stage, UI v2.1.)

import { lazy, Suspense } from 'react';
import { NavLink, useLocation } from 'react-router';
import { APP_NAME } from '../../config';
import { useUser } from '../../user/context';
import { dueCount, today } from '../../user/model';
import { setTheme, useTheme } from '../../lib/theme';


const AccountMenu = lazy(() => import('./AccountMenu'));

export function Header() {
  const { data } = useUser();
  const due = dueCount(data, today());
  const { pathname } = useLocation();
  const onLesson = pathname.startsWith('/lesson/') || pathname.startsWith('/class/');
  const [first, ...rest] = APP_NAME.split(' ');
  const pill = ({ isActive }: { isActive: boolean }) => `nav-pill${isActive ? ' is-active' : ''}`;

  return (
    <header className="app-header">
      <div className="app-header__inner">
        <NavLink to="/" className="brand" end aria-label={APP_NAME}>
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
        <nav className="main-nav" aria-label="Main" data-scroll-x>
          <NavLink to="/" end className={({ isActive }) => pill({ isActive: isActive || onLesson })}>
            Lessons
          </NavLink>
          <NavLink to="/practice" className={pill}>
            Practice
          </NavLink>
          <NavLink to="/leaderboard" className={({ isActive }) => pill({ isActive: isActive || (pathname.startsWith('/u/') || pathname === '/classmate') })}>
            Leaderboard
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
          <NavLink to="/guide" className={pill}>
            Guide
          </NavLink>
        </nav>
        <span className="header-divider" aria-hidden="true" />
        <ThemeButton />
        <Suspense fallback={<NavLink to="/profile" className="nav-pill">Profile</NavLink>}>
          <AccountMenu />
        </Suspense>
        {/* the Ask button (AskAssistant, lesson pages) is rendered here */}
        <span id="header-ask-slot" className="header-ask" />
      </div>
    </header>
  );
}

/** The moon button: the optional Night theme (light "paper" is the default; UI_V2_2.md section 1). */
function ThemeButton() {
  const theme = useTheme();
  const night = theme === 'night';
  return (
    <button type="button" className="theme-button" aria-pressed={night} aria-label="Night theme" title={night ? 'Night theme on: switch to the light paper theme' : 'Switch to the Night theme'} onClick={() => setTheme(night ? 'light' : 'night')}>
      {night ? (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      )}
    </button>
  );
}
