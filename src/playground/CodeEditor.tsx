// The playground's code editor: CodeMirror 6 with C++ highlighting (works with touch keyboards).
// While stepping through a trace it is read-only and the current line is highlighted.

import { cpp } from '@codemirror/lang-cpp';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState, StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import { basicSetup } from 'codemirror';
import { useEffect, useRef } from 'react';

const setActiveLine = StateEffect.define<number | null>();

/** The same C++ colours as the lessons' code panels (contrast-checked against paper and highlighter). */
const notebookColours = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.modifier, t.definitionKeyword], color: 'var(--tok-keyword)', fontWeight: '600' },
  { tag: [t.typeName, t.standard(t.typeName)], color: 'var(--tok-type)' },
  { tag: [t.number, t.bool, t.atom], color: 'var(--tok-number)' },
  { tag: [t.string, t.special(t.string)], color: 'var(--tok-string)' },
  { tag: [t.comment, t.lineComment, t.blockComment, t.processingInstruction, t.meta], color: 'var(--tok-comment)', fontStyle: 'italic' },
  { tag: [t.variableName, t.function(t.variableName), t.definition(t.variableName), t.operator, t.punctuation], color: 'var(--text)' },
]);

const activeLineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    let next = deco.map(tr.changes);
    for (const effect of tr.effects) {
      if (!effect.is(setActiveLine)) continue;
      const n = effect.value;
      if (n === null || n < 1 || n > tr.state.doc.lines) next = Decoration.none;
      else next = Decoration.set([Decoration.line({ class: 'cm-trace-line' }).range(tr.state.doc.line(n).from)]);
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

export interface EditorSelection {
  text: string;
  /** Where to show the "Ask about this" chip (viewport coordinates of the selection's end). */
  x: number;
  y: number;
}

interface CodeEditorProps {
  value: string;
  onChange: (code: string) => void;
  readOnly?: boolean;
  /** 1-based line to highlight (step-through), or null. */
  activeLine?: number | null;
  label: string;
  onSelection?: (selection: EditorSelection | null) => void;
}

export function CodeEditor({ value, onChange, readOnly = false, activeLine = null, label, onSelection }: CodeEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const editable = useRef(new Compartment());
  // The latest callbacks, read by CodeMirror's listener (created once).
  const handlers = useRef({ onChange, onSelection });
  useEffect(() => {
    handlers.current = { onChange, onSelection };
  });

  // Create the editor once.
  useEffect(() => {
    if (!host.current) return;
    const editor = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          basicSetup,
          cpp(),
          syntaxHighlighting(notebookColours),
          activeLineField,
          editable.current.of([EditorState.readOnly.of(false), EditorView.editable.of(true)]),
          EditorView.contentAttributes.of({ 'aria-label': label }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) handlers.current.onChange(u.state.doc.toString());
            if (u.selectionSet || u.docChanged) {
              const range = u.state.selection.main;
              const text = u.state.sliceDoc(range.from, range.to);
              if (!range.empty && text.trim() !== '') {
                const coords = u.view.coordsAtPos(range.to);
                handlers.current.onSelection?.(coords ? { text, x: coords.left, y: coords.bottom } : null);
              } else handlers.current.onSelection?.(null);
            }
          }),
        ],
      }),
    });
    // the scroll area is reachable by keyboard even while the code is read-only (Step through)
    editor.scrollDOM.tabIndex = 0;
    view.current = editor;
    return () => {
      editor.destroy();
      view.current = null;
    };
    // created once; later changes go through the effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A new value from outside (Reset, a loaded draft): replace the text.
  useEffect(() => {
    const editor = view.current;
    if (editor && editor.state.doc.toString() !== value) {
      editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value } });
    }
  }, [value]);

  useEffect(() => {
    view.current?.dispatch({
      effects: editable.current.reconfigure([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]),
    });
  }, [readOnly]);

  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    const effects: StateEffect<unknown>[] = [setActiveLine.of(activeLine)];
    editor.dispatch({ effects });
    // Keep the traced line in view by scrolling the EDITOR only (EditorView.scrollIntoView would
    // also scroll the page, moving the step-through controls away).
    if (activeLine !== null && activeLine >= 1 && activeLine <= editor.state.doc.lines) {
      const block = editor.lineBlockAt(editor.state.doc.line(activeLine).from);
      const scroller = editor.scrollDOM;
      const top = block.top + editor.documentPadding.top;
      if (top < scroller.scrollTop || top + block.height > scroller.scrollTop + scroller.clientHeight) {
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
        scroller.scrollTo({ top: Math.max(0, top - (scroller.clientHeight - block.height) / 2), behavior: reduced ? 'auto' : 'smooth' });
      }
    }
  }, [activeLine]);

  return <div ref={host} className={`pg-editor${readOnly ? ' is-readonly' : ''}`} />;
}
