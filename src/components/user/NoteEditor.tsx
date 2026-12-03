// Writing a note: a small Markdown editor with a toolbar (bold, italic, lists, inline code, code
// block, checkbox), tags with suggestions, and AUTO-SAVE 500 ms after typing stops ("Saved ✓").
// Text is never lost: leaving the step or closing the drawer saves at once.

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { updateNote } from '../../user/actions';
import { useUser } from '../../user/context';
import type { Note } from '../../user/model';
import { allTags } from '../../user/model';
import { QuoteView } from './NoteView';

const SAVE_AFTER_MS = 500;

type Tool = { label: string; title: string; apply: (text: string, a: number, b: number) => { text: string; a: number; b: number } };

const wrap = (left: string, right = left, placeholder = 'text'): Tool['apply'] => (text, a, b) => {
  const inner = text.slice(a, b) || placeholder;
  return { text: text.slice(0, a) + left + inner + right + text.slice(b), a: a + left.length, b: a + left.length + inner.length };
};

/** Puts `prefix` at the start of every selected line. */
const linePrefix = (prefix: (k: number) => string): Tool['apply'] => (text, a, b) => {
  const start = text.lastIndexOf('\n', a - 1) + 1;
  const lines = text.slice(start, b).split('\n');
  const changed = lines.map((l, k) => prefix(k) + l).join('\n');
  return { text: text.slice(0, start) + changed + text.slice(b), a: start, b: start + changed.length };
};

const TOOLS: Tool[] = [
  { label: 'B', title: 'Bold', apply: wrap('**') },
  { label: 'I', title: 'Italic', apply: wrap('*') },
  { label: '•', title: 'Bullet list', apply: linePrefix(() => '- ') },
  { label: '1.', title: 'Numbered list', apply: linePrefix((k) => `${k + 1}. `) },
  { label: '`c`', title: 'Inline code', apply: wrap('`', '`', 'code') },
  { label: '{ }', title: 'Code block', apply: wrap('\n```cpp\n', '\n```\n', '// code') },
  { label: '☐', title: 'Checkbox', apply: linePrefix(() => '- [ ] ') },
];

interface NoteEditorProps {
  note: Note;
  onDone: () => void;
  onDelete: () => void;
  autoFocus?: boolean;
}

export function NoteEditor({ note, onDone, onDelete, autoFocus = false }: NoteEditorProps) {
  const { data, update } = useUser();
  const id = useId();
  const [title, setTitle] = useState(note.title ?? '');
  const [body, setBody] = useState(note.body);
  const [tags, setTags] = useState(note.tags);
  const [tagDraft, setTagDraft] = useState('');
  const [status, setStatus] = useState<'saved' | 'typing'>('saved');
  const [confirming, setConfirming] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const latest = useRef({ title, body, tags });
  useEffect(() => {
    latest.current = { title, body, tags };
  });

  // Save now (on Done, on leaving, and 500 ms after typing stops).
  const save = useRef(() => {});
  useEffect(() => {
    save.current = () => {
      const { title: t, body: b, tags: g } = latest.current;
      update((d) => updateNote(d, note.id, { title: t.trim() ? t : undefined, body: b, tags: g }));
      setStatus('saved');
    };
  });
  useEffect(() => {
    if (status !== 'typing') return;
    const timer = setTimeout(() => save.current(), SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [status, title, body, tags]);
  // Leaving (another step, closing the drawer): never lose what was typed.
  useEffect(() => () => save.current(), []);

  useEffect(() => {
    if (autoFocus) box.current?.focus();
  }, [autoFocus]);

  const changed = () => setStatus('typing');

  const applyTool = (tool: Tool) => {
    const el = box.current;
    if (!el) return;
    const r = tool.apply(body, el.selectionStart, el.selectionEnd);
    setBody(r.text);
    changed();
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(r.a, r.b);
    });
  };

  const addTag = (raw: string) => {
    const t = raw.trim().replace(/^#/, '').replace(/\s+/g, '-').toLowerCase();
    if (t && !tags.includes(t)) {
      setTags([...tags, t]);
      changed();
    }
    setTagDraft('');
  };

  const onTagKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(tagDraft);
    } else if (e.key === 'Backspace' && tagDraft === '' && tags.length > 0) {
      setTags(tags.slice(0, -1));
      changed();
    }
  };

  const suggestions = allTags(data).filter((t) => !tags.includes(t));

  return (
    <div className="yn-editor">
      {/* saved quotes stay visible while writing (they are saved already; × removes one) */}
      {note.quotes.map((q, k) => (
        <div key={k} className="yn-editor__quote">
          <QuoteView quote={q} />
          <button
            type="button"
            className="yn-tag__remove"
            aria-label="Remove this quote"
            onClick={() => update((d) => updateNote(d, note.id, { quotes: note.quotes.filter((_, j) => j !== k) }))}
          >
            ×
          </button>
        </div>
      ))}
      <label className="sr-only" htmlFor={`${id}-title`}>
        Title (optional)
      </label>
      <input
        id={`${id}-title`}
        className="yn-editor__title"
        placeholder="Title (optional)"
        value={title}
        onChange={(e) => {
          setTitle(e.target.value);
          changed();
        }}
      />
      <div className="yn-toolbar" role="toolbar" aria-label="Formatting">
        {TOOLS.map((t) => (
          <button key={t.title} type="button" className="yn-tool" title={t.title} aria-label={t.title} onMouseDown={(e) => e.preventDefault()} onClick={() => applyTool(t)}>
            {t.label}
          </button>
        ))}
      </div>
      <label className="sr-only" htmlFor={`${id}-body`}>
        Your note (Markdown)
      </label>
      <textarea
        ref={box}
        id={`${id}-body`}
        className="yn-editor__body"
        rows={6}
        placeholder="Write in your own words… (Markdown: **bold**, - lists, ```code```)"
        value={body}
        onChange={(e) => {
          setBody(e.target.value);
          changed();
        }}
      />
      <div className="yn-editor__tags">
        {tags.map((t) => (
          <span key={t} className="yn-tag">
            #{t}
            <button
              type="button"
              className="yn-tag__remove"
              aria-label={`Remove tag ${t}`}
              onClick={() => {
                setTags(tags.filter((x) => x !== t));
                changed();
              }}
            >
              ×
            </button>
          </span>
        ))}
        <label className="sr-only" htmlFor={`${id}-tag`}>
          Add a tag
        </label>
        <input
          id={`${id}-tag`}
          className="yn-editor__tag-input"
          placeholder="+ tag, Enter"
          list={`${id}-tags`}
          value={tagDraft}
          onChange={(e) => setTagDraft(e.target.value)}
          onKeyDown={onTagKey}
          onBlur={() => tagDraft && addTag(tagDraft)}
        />
        <datalist id={`${id}-tags`}>
          {suggestions.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </div>
      <div className="yn-editor__row">
        <span className="yn-status" role="status">
          {status === 'saved' ? 'Saved ✓' : 'Saving…'}
        </span>
        {confirming ? (
          <span className="yn-confirm">
            Delete this note?{' '}
            <button type="button" className="yn-btn is-danger" onClick={onDelete}>
              Delete
            </button>{' '}
            <button type="button" className="yn-btn" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </span>
        ) : (
          <span>
            <button type="button" className="yn-btn is-quiet" onClick={() => setConfirming(true)}>
              Delete
            </button>{' '}
            <button
              type="button"
              className="yn-btn is-primary"
              onClick={() => {
                save.current();
                onDone();
              }}
            >
              Done
            </button>
          </span>
        )}
      </div>
    </div>
  );
}
