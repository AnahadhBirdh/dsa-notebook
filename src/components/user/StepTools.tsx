// The student's buttons in the step header (docs/MY_NOTES.md):
//   ☆ Bookmark (toggles ★) · ⟳ Review (Revise later / I have a doubt / Important for exams / Remove)
//   · ✎ My notes (opens the drawer). Keyboard: b toggles the bookmark, Shift + N opens the notes (LessonPage).

import { useEffect, useId, useRef, useState } from 'react';
import { useUser } from '../../user/context';
import { toggleBookmark } from '../../user/actions';
import { newReview, notesForStep, REVIEW_REASONS, setMark, today, type ReviewReason } from '../../user/model';

interface StepToolsProps {
  stepKey: string;
  onOpenNotes: () => void;
}

export function StepTools({ stepKey, onOpenNotes }: StepToolsProps) {
  const { data, update } = useUser();
  const mark = data.marks[stepKey];
  const bookmarked = mark?.bookmarked === true;
  const review = mark?.review;
  const count = notesForStep(data, stepKey).length;
  const [menu, setMenu] = useState(false);
  const menuId = useId();
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setMenu(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const setReview = (reason: ReviewReason | null) => {
    update((d) =>
      setMark(d, stepKey, (m) => {
        if (reason === null) return { bookmarked: m.bookmarked };
        // changing the reason keeps the schedule; a new review is due tomorrow
        return { ...m, review: m.review ? { ...m.review, reason } : newReview(reason, today()) };
      }),
    );
    setMenu(false);
  };

  return (
    <div className="step-tools" ref={wrap}>
      <button
        type="button"
        className={`step-tool${bookmarked ? ' is-on' : ''}`}
        aria-pressed={bookmarked}
        title="Bookmark this step (b)"
        onClick={() => update((d) => toggleBookmark(d, stepKey))}
      >
        <span aria-hidden="true">{bookmarked ? '★' : '☆'}</span> <span className="step-tool__label">{bookmarked ? 'Bookmarked' : 'Bookmark'}</span>
      </button>
      <div className="step-tool__menu-wrap">
        <button
          type="button"
          className={`step-tool${review ? ' is-on' : ''}`}
          aria-haspopup="menu"
          aria-expanded={menu}
          aria-controls={menuId}
          title="Mark this step for review"
          onClick={() => setMenu(!menu)}
        >
          <span aria-hidden="true">⟳</span> <span className="step-tool__label">{review ? `Review: ${REVIEW_REASONS[review.reason].chip}` : 'Review'}</span>
        </button>
        {menu && (
          <div className="step-tool__menu" id={menuId} role="menu">
            {(Object.keys(REVIEW_REASONS) as ReviewReason[]).map((r) => (
              <button key={r} type="button" role="menuitemradio" aria-checked={review?.reason === r} className="step-tool__item" onClick={() => setReview(r)}>
                {review?.reason === r ? '✓ ' : ''}
                {REVIEW_REASONS[r].label}
              </button>
            ))}
            {review && (
              <button type="button" role="menuitem" className="step-tool__item is-remove" onClick={() => setReview(null)}>
                Remove from review
              </button>
            )}
          </div>
        )}
      </div>
      <button type="button" className={`step-tool${count ? ' is-on' : ''}`} title="My notes for this step (Shift + N)" onClick={onOpenNotes}>
        <span aria-hidden="true">✎</span> <span className="step-tool__label">My notes{count ? ` (${count})` : ''}</span>
      </button>
    </div>
  );
}
