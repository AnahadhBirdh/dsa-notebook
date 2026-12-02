/** A question for the mentor from the lesson file. Rendered only in Review mode (by the parent). */
export function ReviewFlag({ text }: { text: string }) {
  return (
    <aside className="review-flag" aria-label="Review flag">
      <p className="review-flag__label">
        <span aria-hidden="true">⚑</span> Review flag · for the mentor
      </p>
      <p className="review-flag__text">{text}</p>
    </aside>
  );
}
