// Review mode is switched on by "?review=1" in the URL (for the mentor). Because it lives in
// the URL, a review link can be shared, and it is never stored: normal readers never see it.
import { useLocation } from 'react-router';

export function isReviewSearch(search: string): boolean {
  return new URLSearchParams(search).get('review') === '1';
}

export function useReviewMode(): boolean {
  return isReviewSearch(useLocation().search);
}

/** The same query string without the review flag (for the "Turn off" link). */
export function searchWithoutReview(search: string): string {
  const params = new URLSearchParams(search);
  params.delete('review');
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}
