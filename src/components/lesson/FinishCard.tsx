// "Finish Class N" on the last step: what to do next, in the order a beginner should do it —
// practise this class, try its problem sheet, then the next class.
import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { loadLessons } from '../../lib/loadLessons';
import { loadPractice } from '../../lib/practice/load';
import { stepPath } from '../../lib/steps';

export function FinishCard({ lessonId, classNumber, search, homePath, open, onClose }: {
  lessonId: string; classNumber: number; search: string; homePath: string; open: boolean; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const lessons = loadLessons().lessons;
  const next = lessons[lessons.findIndex((l) => l.id === lessonId) + 1];
  const bank = loadPractice();
  const questions = [...bank.lessonOf.values()].filter((id) => id === lessonId).length;
  const sheetClass = Number.isInteger(classNumber) ? String(classNumber) : null;

  return (
    <dialog ref={ref} className="finish" aria-labelledby="finish-title" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <p className="finish__eyebrow">CLASS {classNumber} · DONE</p>
      <h2 id="finish-title" className="finish__title">Nice work. What next?</h2>
      <ol className="finish__list">
        {questions > 0 && (
          <li><Link to={`/practice?class=${lessonId}`} onClick={onClose}><b>Practise Class {classNumber}</b><span>{questions} {questions === 1 ? 'question' : 'questions'}, checked by the judge</span></Link></li>
        )}
        {sheetClass && (
          <li><Link to={`/practice/problems?class=${sheetClass}`} onClick={onClose}><b>Solve the problem sheet</b><span>Class {classNumber}&apos;s GFG and LeetCode problems</span></Link></li>
        )}
        <li>
          {next
            ? <Link to={stepPath(next.id, 1, search)} onClick={onClose}><b>Start Class {next.classNumber}</b><span>{next.title}</span></Link>
            : <Link to={homePath} onClick={onClose}><b>Back to the lessons</b><span>more classes are on the way</span></Link>}
        </li>
      </ol>
      <button type="button" className="finish__close" onClick={onClose}>Stay on this step</button>
    </dialog>
  );
}
