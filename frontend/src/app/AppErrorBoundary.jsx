/**
 * Catch rendering failures so a broken component can show a recovery screen.
 * Network and intake failures are handled by workspace actions rather than this boundary.
 */
import { Component } from "react";

export class AppErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <main className="app">
          <h1>The workspace could not be displayed.</h1>
          <p>
            Your previously saved drafts remain in browser storage. Reload to
            reopen the workspace.
          </p>
          <button
            type="button"
            className="btn"
            onClick={() => window.location.reload()}
          >
            Reload workspace
          </button>
        </main>
      );
    return this.props.children;
  }
}
