import { Component } from "react";

/** Shows a message instead of a blank screen when a page crashes while rendering. */
export default class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="wrap">
        <div className="card accent empty" role="alert">
          <h2>Something went wrong</h2>
          <p className="mut">This page couldn't be shown.</p>
          <button className="btn" type="button" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </main>
    );
  }
}
