import { Component, type ErrorInfo, type ReactNode } from "react";

type ErrorBoundaryProps = {
  readonly fallback: (reset: () => void) => ReactNode;
  readonly children: ReactNode;
};

type ErrorBoundaryState = { readonly hasFailed: boolean };

// React catches a render error only in a class component: the one exception to function
// components here. It keeps a crash inside the part it wraps; reset renders its children again.
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  override state: ErrorBoundaryState = { hasFailed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasFailed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // The browser console is the cockpit's only log for now.
    console.error(error, info.componentStack);
  }

  private readonly reset = (): void => {
    this.setState({ hasFailed: false });
  };

  override render(): ReactNode {
    return this.state.hasFailed
      ? this.props.fallback(this.reset)
      : this.props.children;
  }
}
