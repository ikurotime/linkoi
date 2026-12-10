import { Component, type ErrorInfo, type ReactNode } from 'react';
import { errorDetails, log } from './logger';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    log('error', 'dashboard.render.failed', {
      error: errorDetails(error),
      component_stack: info.componentStack,
    });
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <main id="main">
          <div id="status" role="alert" className="error">
            Something went wrong. Reload the page to try again.
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
