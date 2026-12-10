// Shared state for the account pages: the Google session, the sheet index, lesson sizes, and the
// batch board (loaded once per user and shared by every page and the header menu).
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { Session } from '@supabase/supabase-js';
import { loadLessons } from '../lib/loadLessons';
import { loadRegistry } from '../lib/registry';
import { flattenSteps } from '../lib/steps';
import { accountClient } from './client';
import { indexSheet, loadBoard, type Board, type Sheet } from './board';
import { lessonChapter, type Chapter } from './chapters';

// ---------------------------------------------------------------- session

let session: Session | null | undefined = accountClient ? undefined : null;
const sessionListeners = new Set<() => void>();
let started = false;

function startSession() {
  if (started || !accountClient) return;
  started = true;
  accountClient.auth.onAuthStateChange((_event, next) => {
    const changed = (session?.user.id ?? null) !== (next?.user.id ?? null);
    session = next;
    if (changed) resetBoard();
    sessionListeners.forEach((l) => l());
  });
}

/** undefined while checking, null when signed out (or accounts aren't set up). */
export function useSession(): Session | null | undefined {
  startSession();
  return useSyncExternalStore((l) => {
    sessionListeners.add(l);
    return () => sessionListeners.delete(l);
  }, () => session, () => undefined);
}

export function displayNameOf(s: Session): string {
  const m = s.user.user_metadata as Record<string, unknown>;
  const name = typeof m.full_name === 'string' ? m.full_name : typeof m.name === 'string' ? m.name : '';
  return name.trim() || s.user.email?.split('@')[0] || 'Student';
}

// ---------------------------------------------------------------- the board (one request, shared)

type BoardState = { status: 'idle' | 'loading' } | { status: 'ready'; board: Board; at: Date } | { status: 'error' };
let boardState: BoardState = { status: 'idle' };
let boardGeneration = 0;
const boardListeners = new Set<() => void>();
const emitBoard = (next: BoardState) => {
  boardState = next;
  boardListeners.forEach((l) => l());
};

function resetBoard() {
  boardGeneration += 1;
  emitBoard({ status: 'idle' });
}

/** Loads (or reloads) the batch board for the signed-in user. */
export function refreshBoard(): void {
  if (!accountClient || !session) return;
  const generation = ++boardGeneration;
  emitBoard(boardState.status === 'ready' ? boardState : { status: 'loading' });
  loadBoard().then(
    (board) => { if (generation === boardGeneration) emitBoard({ status: 'ready', board, at: new Date() }); },
    () => { if (generation === boardGeneration) emitBoard({ status: 'error' }); },
  );
}

export function useBoard(): BoardState {
  const s = useSession();
  const state = useSyncExternalStore((l) => {
    boardListeners.add(l);
    return () => boardListeners.delete(l);
  }, () => boardState, () => boardState);
  useEffect(() => {
    if (s && boardState.status === 'idle') refreshBoard();
  }, [s]);
  return state;
}

// ---------------------------------------------------------------- the sheet and the lessons

export interface CourseIndex {
  sheet: Sheet | null;
  /** Lesson id → number of steps. */
  lessonSteps: Map<string, number>;
  /** Lesson id → its chapter (for the rings on the route map). */
  lessonChapters: Map<string, Chapter>;
  lessonTitles: Map<string, string>;
}

let course: CourseIndex | null = null;
export function courseIndex(): CourseIndex {
  if (course) return course;
  const registry = loadRegistry();
  const lessons = loadLessons().lessons;
  const classes = registry.ok ? registry.registry.classes : [];
  course = {
    sheet: registry.ok ? indexSheet(registry.registry) : null,
    lessonSteps: new Map(lessons.map((l) => [l.id, flattenSteps(l).length])),
    lessonChapters: new Map(lessons.map((l) => [l.id, lessonChapter(l.classNumber, classes)])),
    lessonTitles: new Map(lessons.map((l) => [l.id, l.title])),
  };
  return course;
}

export function useCourse(): CourseIndex {
  return useMemo(() => courseIndex(), []);
}

/** A live clock for "x ago" labels: re-renders every minute. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}
