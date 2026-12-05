import type { MouseEvent } from 'react';
import { Outlet } from 'react-router';
import { Footer } from './Footer';
import { Header } from './Header';
import { ScrollMemory } from './ScrollMemory';
import { ReviewBanner } from './ReviewBanner';
import { BackupBanner } from '../user/BackupBanner';

/** The frame around every page: skip link, header, and the page itself (<Outlet />). */
export function AppShell() {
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
    </>
  );
}
