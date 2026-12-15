import { FOOTER_TEXT } from '../../config';

export function Footer() {
  return (
    <footer className="app-footer">
      <p className="app-footer__line">
        <span>{FOOTER_TEXT}</span>
        {/* Plain links (not router links): these are static pages outside the # router. */}
        <span className="app-footer__legal">
          <a href="/privacy.html">Privacy</a>
          <a href="/terms.html">Terms</a>
        </span>
        <span className="app-footer__keys">
          Press <kbd>M</kbd> anywhere for your class&apos;s chapters
        </span>
      </p>
    </footer>
  );
}
