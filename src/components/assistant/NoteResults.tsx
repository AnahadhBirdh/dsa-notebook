// A list of "Search the notes" results: each step with its name, one matching line and a link.
import { Link } from 'react-router';
import type { SearchHit } from '../../lib/search';
import { stepPath } from '../../lib/steps';

interface NoteResultsProps {
  hits: readonly SearchHit[];
  search: string;
  onNavigate: () => void;
}

export function NoteResults({ hits, search, onNavigate }: NoteResultsProps) {
  if (hits.length === 0) return <p className="note-results__empty">No matching steps in the notes.</p>;
  return (
    <ul className="note-results">
      {hits.map((hit) => (
        <li key={`${hit.lessonId}-${hit.stepNumber}`}>
          <Link to={stepPath(hit.lessonId, hit.stepNumber, search)} onClick={onNavigate} className="note-results__link">
            <span className="note-results__where">
              Class {hit.classNumber} · step {hit.stepNumber}
            </span>
            <span className="note-results__title">{hit.title}</span>
          </Link>
          {hit.snippet && <p className="note-results__snippet">{hit.snippet}</p>}
        </li>
      ))}
    </ul>
  );
}
