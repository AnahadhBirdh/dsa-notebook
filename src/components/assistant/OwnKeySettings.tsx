// "Use my own free Gemini key" (docs/AI_ASSISTANT.md, "Bring your own key"): a short guide, the
// key (password field), the model id, "Remember on this device", "Test key", "Use this key" and
// "Remove my key". The key is kept only in this browser and sent only to Google.

import { useId, useState } from 'react';
import { DEFAULT_GEMINI_MODEL } from '../../config';
import type { OwnKey } from '../../lib/ownKey';
import { testOwnKey } from '../../lib/ownKeyClient';
import { REMEMBER_WARNING } from './assistantText';

interface OwnKeySettingsProps {
  current: OwnKey | null;
  onSave: (own: OwnKey) => boolean;
  onRemove: () => void;
  onBack: () => void;
}

type Status = { tone: 'ok' | 'error' | 'info'; text: string } | null;

export function OwnKeySettings({ current, onSave, onRemove, onBack }: OwnKeySettingsProps) {
  const id = useId();
  const [key, setKey] = useState(current?.key ?? '');
  const [model, setModel] = useState(current?.model ?? DEFAULT_GEMINI_MODEL);
  const [remember, setRemember] = useState(current?.remember ?? false);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const filled = key.trim() !== '' && model.trim() !== '';

  const test = async () => {
    setTesting(true);
    setStatus({ tone: 'info', text: 'Testing your key…' });
    const result = await testOwnKey(key, model);
    setTesting(false);
    setStatus({ tone: result.ok ? 'ok' : 'error', text: result.message });
  };

  const save = () => {
    const saved = onSave({ key: key.trim(), model: model.trim(), remember });
    setStatus(
      saved
        ? { tone: 'ok', text: remember ? 'Saved on this device. Your questions now use your own key.' : 'Saved for this tab. Your questions now use your own key.' }
        : { tone: 'error', text: 'This browser would not save the key (storage is blocked).' },
    );
  };

  const remove = () => {
    onRemove();
    setKey('');
    setModel(DEFAULT_GEMINI_MODEL);
    setRemember(false);
    setStatus({ tone: 'ok', text: 'Your key was removed from this browser.' });
  };

  return (
    <div className="own-key">
      <button type="button" className="own-key__back" onClick={onBack}>
        <span aria-hidden="true">←</span> Back to questions
      </button>
      <h3 className="own-key__title">Use my own free Gemini key</h3>
      <p className="own-key__why">
        Your questions then use your own free quota, not the shared one. Your key stays in this browser and goes only to
        Google, never to our server.
      </p>
      <ol className="own-key__guide">
        <li>
          Open{' '}
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">
            aistudio.google.com
          </a>{' '}
          and sign in with a Google account.
        </li>
        <li>
          Click <strong>Get API key</strong> → <strong>Create API key</strong>.
        </li>
        <li>Copy the key and paste it below. Don't add a billing account: the free tier is enough.</li>
      </ol>

      <form
        className="own-key__form"
        onSubmit={(e) => {
          e.preventDefault();
          if (filled) save();
        }}
      >
        <label htmlFor={`${id}-key`}>Your Gemini API key</label>
        <input
          id={`${id}-key`}
          type="password"
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="off"
          value={key}
          onChange={(e) => {
            setKey(e.target.value);
            setStatus(null);
          }}
        />

        <label htmlFor={`${id}-model`}>Model id</label>
        <input
          id={`${id}-model`}
          type="text"
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="off"
          value={model}
          onChange={(e) => {
            setModel(e.target.value);
            setStatus(null);
          }}
          aria-describedby={`${id}-model-hint`}
        />
        <p id={`${id}-model-hint`} className="own-key__hint">
          Model names change: if this one stops working, copy a current "Flash-Lite" id from AI Studio.
        </p>

        <label className="own-key__remember">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Remember on this device
        </label>
        {remember ? (
          <p className="own-key__warning" role="note">
            <strong>{REMEMBER_WARNING}</strong>
          </p>
        ) : (
          <p className="own-key__hint">Off: the key is forgotten when you close this tab.</p>
        )}

        <div className="own-key__buttons">
          <button type="button" className="own-key__btn" disabled={!filled || testing} onClick={() => void test()}>
            {testing ? 'Testing…' : 'Test key'}
          </button>
          <button type="submit" className="own-key__btn own-key__btn--primary" disabled={!filled}>
            Use this key
          </button>
        </div>
        {current && (
          <button type="button" className="own-key__remove" onClick={remove}>
            Remove my key
          </button>
        )}
      </form>

      <p className={`own-key__status${status ? ` is-${status.tone}` : ''}`} role="status">
        {status?.text}
      </p>
    </div>
  );
}
