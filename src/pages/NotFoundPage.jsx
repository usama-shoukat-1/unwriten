import { Link } from '../lib/router.jsx';

export function NotFoundPage({ title = 'Nothing here', message = 'This page has not been written yet.' }) {
  return (
    <div className="page-enter container" style={{ paddingTop: 180, paddingBottom: 140 }}>
      <p className="eyebrow eyebrow-accent">404</p>
      <h1 className="page-title">{title}</h1>
      <p className="page-desc">{message}</p>
      <div style={{ marginTop: 32 }}>
        <Link to="/" className="btn btn-outline">Return to the archive</Link>
      </div>
    </div>
  );
}

export default NotFoundPage;
