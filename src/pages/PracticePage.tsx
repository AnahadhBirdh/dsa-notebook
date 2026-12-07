// #/practice (docs/PAGES_V2_5.md section 2): there is no separate hub page any more. The first visit
// opens the next unsolved question (in the filtered list when the address has filters, for example
// "Practise this" from a step: ?topic=class-01/opt-6). The question page has the progress, the
// filters, the list, the review queue and Next. Practice is written for this app, not from the notes.

import { Navigate, useSearchParams } from 'react-router';
import { applyFilters, readFilters, writeFilters } from '../lib/practice/filters';
import { loadPractice } from '../lib/practice/load';
import { progressOf, usePractice } from '../lib/practice/progress';
import { useUser } from '../user/context';

export default function PracticePage() {
  const bank = loadPractice();
  const practice = usePractice();
  const { data: user } = useUser();
  const [params] = useSearchParams();
  const filters = readFilters(params);
  const list = applyFilters(bank.questions, bank.lessonOf, filters, practice, user);
  const pool = list.length ? list : bank.questions;
  const next = pool.find((q) => progressOf(practice, q.id).status !== 'solved') ?? pool[0];
  if (!next) return <p className="pr-muted">No practice questions yet.</p>;
  const query = writeFilters(filters).toString();
  return <Navigate to={`/practice/${next.id}${query ? `?${query}` : ''}`} replace />;
}
