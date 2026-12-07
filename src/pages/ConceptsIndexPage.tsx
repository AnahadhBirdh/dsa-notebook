// #/concepts (docs/PAGES_V2_5.md section 3): the Theory page lists every page on its left, so the
// index opens the first page (in class order); a search that matched nothing still has the list.
import { Navigate } from 'react-router';
import { allConcepts } from '../lib/concepts';
import { loadLessons } from '../lib/loadLessons';

export default function ConceptsIndexPage() {
  const order = loadLessons().lessons.map((l) => l.id);
  const first = [...allConcepts()].sort((a, b) => order.indexOf(a.meta.classes[0] ?? '') - order.indexOf(b.meta.classes[0] ?? ''))[0];
  if (!first) return <p className="th2-muted">No theory pages yet.</p>;
  return <Navigate to={`/concept/${first.meta.id}`} replace />;
}
