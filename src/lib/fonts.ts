// Caveat is only for the mentor's ruled notes (home showcase, step panel), so it is loaded the first
// time one of them appears, not for every page.
import { useEffect } from 'react';

const CAVEAT_HREF = 'https://fonts.googleapis.com/css2?family=Caveat:wght@500;700&display=swap';

export function useCaveat(): void {
  useEffect(() => {
    if (document.querySelector(`link[href="${CAVEAT_HREF}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = CAVEAT_HREF;
    document.head.appendChild(link);
  }, []);
}
