import { Link } from 'react-router';

export function NotFound() {
  return (
    <div className="page notice-page">
      <p className="big">404</p>
      <h1>Page not found</h1>
      <p>This page does not exist in the notebook.</p>
      <Link to="/">Back to the home page</Link>
    </div>
  );
}
