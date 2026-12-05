import { FOOTER_TEXT } from '../../config';

export function Footer() {
  return (
    <footer className="app-footer">
      <p className="app-footer__line">
        <span>{FOOTER_TEXT}</span>
        <span className="app-footer__keys">
          Press <kbd>M</kbd> anywhere for the course map
        </span>
      </p>
    </footer>
  );
}
