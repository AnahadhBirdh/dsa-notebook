import { Link, useLocation } from 'react-router';
import { isReviewSearch, searchWithoutReview } from '../../lib/reviewMode';

/** Shown under the header while Review mode (?review=1) is on, with a link to turn it off. */
export function ReviewBanner() {
  const { pathname, search } = useLocation();
  if (!isReviewSearch(search)) return null;

  return (
    <div className="review-banner" role="status">
      <div className="review-banner__inner">
        <span>
          <strong>Review mode.</strong> Source pages, review flags (yellow) and Extra outlines are
          shown.
        </span>
        <Link to={pathname + searchWithoutReview(search)} className="review-banner__off">
          Turn off
        </Link>
      </div>
    </div>
  );
}
