import { lazy, Suspense, useEffect, type MouseEvent } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { resumePoint } from '../../lib/resume';
import { classPath } from '../../lib/chapters';
import { Footer } from './Footer';
import { Header } from './Header';
import { ScrollMemory } from './ScrollMemory';
import { ReviewBanner } from './ReviewBanner';
import { BackupBanner } from '../user/BackupBanner';
import { AskAssistant } from '../assistant/AskAssistant';
import { GENERAL_ABOUT, useAskPage } from '../../lib/askAbout';
import { SyncHost } from '../progress/SyncHost';

const AutoSyncHost = lazy(() => import('../progress/AutoSyncHost'));

/** The frame around every page: skip link, header, and the page itself (<Outlet />). */
export function AppShell() {
  // "Press M anywhere for your class's chapters" (UI v3): M opens the Class page (intro and
  // chapters) of the class being read: the lesson on screen, else the reader's current class (or Class 0)
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (pathname.startsWith('/class/')) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== 'm' && e.key !== 'M') || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [contenteditable="true"], .cm-editor')) return;
      if (t?.closest('[role="dialog"]')) return;
      e.preventDefault();
      const onLesson = /^\/lesson\/([^/]+)\//.exec(pathname)?.[1];
      navigate(classPath(onLesson ?? resumePoint()?.lesson.id ?? 'class-00'));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pathname, navigate]);
  // "?" opens the Guide from any page (not while typing)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [contenteditable="true"], .cm-editor, dialog')) return;
      e.preventDefault();
      navigate('/guide');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);
  // With HashRouter, href="#main" would be read as a route, so move focus by hand instead.
  const skipToContent = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    document.getElementById('main')?.focus();
  };

  return (
    <>
      <a className="skip-link" href="#main" onClick={skipToContent}>
        Skip to content
      </a>
      <ScrollMemory />
      <Header />
      <ReviewBanner />
      <BackupBanner />
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
      <Footer />
      <AskHost />
      <SyncHost />
      <Suspense fallback={null}><AutoSyncHost /></Suspense>
    </>
  );
}

/** Ask Notebook AI on every page (docs/PAGES_V2_5.md section 0): about what the page says, else the course. */
function AskHost() {
  const page = useAskPage();
  const about = page?.about ?? GENERAL_ABOUT;
  return <AskAssistant key={about.conversation} about={about} defaultAttachment={page?.attachment} />;
}
