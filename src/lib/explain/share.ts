// "Explain my code" share links and history (docs/EXPLAIN_MY_CODE.md "Where it appears"):
//   Share    the code (and inputs) compressed into the URL hash: #/explain?c=…  (lz-string)
//   History  the last 10 explained programs in localStorage (`dsa-notebook:explain:v1`)
// Nothing here leaves the browser: a share link only exists when the student copies it.

import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import { STORAGE_KEYS } from '../../config';
import { readStorage, writeStorage } from '../storage';
import { LANGS, type LangId } from '../../lang';

export interface SharedProgram {
  code: string;
  entry: string | null;
  args: Record<string, string>;
  /** The language (C++ when missing: links made before languages). */
  lang?: LangId;
  /** The Input (stdin) box. */
  stdin?: string;
}

export const HISTORY_SIZE = 10;
/** Longer code is not put in a link (URLs get too long to share). */
export const SHARE_MAX_CODE = 6000;

export function encodeShare(p: SharedProgram): string {
  return compressToEncodedURIComponent(JSON.stringify({ c: p.code, e: p.entry, a: p.args, ...(p.lang && p.lang !== 'cpp' ? { l: p.lang } : {}), ...(p.stdin ? { i: p.stdin } : {}) }));
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

export function decodeShare(text: string): SharedProgram | null {
  try {
    const raw = decompressFromEncodedURIComponent(text);
    if (!raw) return null;
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || typeof data.c !== 'string' || data.c.length > SHARE_MAX_CODE * 2) return null;
    const args: Record<string, string> = {};
    if (isRecord(data.a)) for (const [k, v] of Object.entries(data.a)) if (typeof v === 'string' && /^\w{1,30}$/.test(k)) args[k] = v.slice(0, 5000);
    const lang = LANGS.find((l) => l.id === data.l && l.available)?.id;
    return { code: data.c, entry: typeof data.e === 'string' ? data.e : null, args, ...(lang && lang !== 'cpp' ? { lang } : {}), ...(typeof data.i === 'string' ? { stdin: data.i.slice(0, 10_000) } : {}) };
  } catch {
    return null;
  }
}

/** The page URL for a program (hash route). */
export const explainPath = (p: SharedProgram) => `/explain?c=${encodeShare(p)}`;

export interface HistoryItem extends SharedProgram {
  /** "countFactors(int N)" or the first line. */
  title: string;
  at: number;
}

export function loadHistory(): HistoryItem[] {
  try {
    const data: unknown = JSON.parse(readStorage(STORAGE_KEYS.explainHistory) ?? 'null');
    if (!isRecord(data) || data.version !== 1 || !Array.isArray(data.items)) return [];
    return data.items.filter((x): x is HistoryItem => isRecord(x) && typeof x.code === 'string' && typeof x.title === 'string' && typeof x.at === 'number' && isRecord(x.args)).slice(0, HISTORY_SIZE);
  } catch {
    return [];
  }
}

function save(items: HistoryItem[]): void {
  writeStorage(STORAGE_KEYS.explainHistory, JSON.stringify({ version: 1, items: items.slice(0, HISTORY_SIZE) }));
}

/** Newest first; the same code again moves to the top instead of appearing twice. */
export function addToHistory(item: HistoryItem): HistoryItem[] {
  const items = [item, ...loadHistory().filter((h) => h.code !== item.code)].slice(0, HISTORY_SIZE);
  save(items);
  return items;
}

export function clearHistory(): void {
  save([]);
}
