// The language picker (docs/LANGUAGES.md "Choosing the language"): C++ · C · Python · Java, the ones
// not built yet disabled with "coming soon". And the paste suggestion: "Looks like C: switch?" —
// never a silent switch.

import { useId, useState } from 'react';
import { detectLanguage, LANGS, langName, type LangId } from '../../lang';

export function LanguagePicker({ value, onChange, label = 'Language' }: { value: LangId; onChange: (lang: LangId) => void; label?: string }) {
  const id = useId();
  return (
    <label className="lang-picker" htmlFor={id}>
      <span>{label}</span>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as LangId)}>
        {LANGS.map((l) => (
          <option key={l.id} value={l.id} disabled={!l.available}>
            {l.name}
            {l.available ? '' : ' (coming soon)'}
          </option>
        ))}
      </select>
    </label>
  );
}

/** "Looks like C: switch?" when the code looks like another (available) language than the one picked. */
export function LanguageHint({ code, lang, onSwitch }: { code: string; lang: LangId; onSwitch: (lang: LangId) => void }) {
  const [dismissed, setDismissed] = useState<string | null>(null);
  const guess = detectLanguage(code);
  const key = `${guess}:${lang}`;
  if (!guess || guess === lang || dismissed === key) return null;
  const available = LANGS.find((l) => l.id === guess)?.available === true;
  return (
    <p className="lang-hint" role="status">
      {available ? (
        <>
          Looks like {langName(guess)}: switch?{' '}
          <button type="button" className="pg-btn pg-btn--quiet" onClick={() => onSwitch(guess)}>
            Switch to {langName(guess)}
          </button>{' '}
          <button type="button" className="pg-linkbtn" onClick={() => setDismissed(key)}>
            Keep {langName(lang)}
          </button>
        </>
      ) : (
        <>
          Looks like {langName(guess)}: {langName(guess)} is coming soon. For now, write it in C++ or C.{' '}
          <button type="button" className="pg-linkbtn" onClick={() => setDismissed(key)}>
            OK
          </button>
        </>
      )}
    </p>
  );
}

/** The Input (stdin) box: what scanf / cin read. */
export function InputBox({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const id = useId();
  return (
    <div className="input-box">
      <label htmlFor={id} className="pg-output__label">
        Input (stdin)
      </label>
      <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} rows={3} spellCheck={false} placeholder="Values the program reads (scanf / cin), e.g. 4 1 2 3 4" />
    </div>
  );
}
