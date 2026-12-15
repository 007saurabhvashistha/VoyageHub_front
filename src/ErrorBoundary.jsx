import { Component } from 'react';

/**
 * Catches render errors so one broken screen shows a recovery message instead of a blank page.
 * Lazy-loaded chunks that fail after a redeploy are retried with a full reload once.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    const chunkFailed = /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError/i.test(error?.message ?? '');
    if (chunkFailed && !sessionStorage.getItem('voyagehub:chunk-reload')) {
      sessionStorage.setItem('voyagehub:chunk-reload', '1');
      window.location.reload();
      return;
    }
    console.error('VoyageHub screen error', error, info?.componentStack);
  }

  reset = () => {
    sessionStorage.removeItem('voyagehub:chunk-reload');
    this.setState({ error: null });
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="auth-wait" role="alert">
        <section>
          <h1>Something went wrong on this screen</h1>
          <p>Your data is safe. Try again, or reload the page if the problem continues.</p>
          <div className="error-boundary-actions">
            <button type="button" className="primary-button" onClick={this.reset}>Try again</button>
            <button type="button" className="secondary-button" onClick={() => window.location.reload()}>Reload page</button>
          </div>
        </section>
      </main>
    );
  }
}
