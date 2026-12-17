import { Component } from 'react';

/**
 * Last-resort boundary: a rendering error should never leave a blank page.
 * Content already saved is untouched — this only replaces the broken view.
 */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Keep the detail in the console for debugging; never surface stack traces.
    console.error('THE UNWRITTEN failed to render a view:', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="page-loading">
        <p className="eyebrow eyebrow-accent">Something went wrong</p>
        <h1 className="welcome-title" style={{ fontSize: 'clamp(1.6rem, 3vw, 2.2rem)' }}>
          This view could not be drawn.
        </h1>
        <p className="muted" style={{ maxWidth: '52ch', textAlign: 'center' }}>
          Your saved archive is untouched. Reload the page to try again. If it keeps happening, export a backup from
          the Archive panel in Edit Mode before making further changes.
        </p>
        <div className="row gap-12" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            Reload the page
          </button>
          <button type="button" className="btn btn-outline" onClick={() => this.setState({ error: null })}>
            Try again without reloading
          </button>
        </div>
        <p className="muted tiny" style={{ fontFamily: 'var(--font-mono)' }}>
          {String(this.state.error?.message || this.state.error).slice(0, 200)}
        </p>
      </div>
    );
  }
}

export default ErrorBoundary;
