/**
 * ErrorBoundary.tsx — Catches React render errors and shows a friendly fallback.
 */

import { AlertTriangle, RefreshCw } from "lucide-react";
import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[ErrorBoundary]", error, info.componentStack);
  }

  override render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div
          className="flex flex-col items-center justify-center py-16 px-6 text-center"
          data-ocid="error_boundary.error_state"
        >
          <div className="size-14 rounded-2xl bg-destructive/10 flex items-center justify-center mb-4">
            <AlertTriangle className="size-6 text-destructive" />
          </div>
          <h3 className="text-base font-semibold text-foreground mb-1">
            Something went wrong
          </h3>
          <p className="text-sm text-muted-foreground max-w-xs mb-5">
            This section ran into an error. Try refreshing or contact support if
            it continues.
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false });
              window.location.reload();
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
            data-ocid="error_boundary.retry_button"
          >
            <RefreshCw className="size-3.5" />
            Reload Page
          </button>
          {this.state.error && (
            <p className="text-[10px] text-muted-foreground/50 mt-4 font-mono max-w-xs truncate">
              {this.state.error.message}
            </p>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}

/** Inline warning banner when backend is unavailable */
export function BackendUnavailableBanner() {
  return (
    <div
      className="mx-4 md:mx-8 mb-4 flex items-center gap-3 rounded-xl bg-warning/10 border border-warning/30 px-4 py-3"
      data-ocid="backend_unavailable.error_state"
    >
      <AlertTriangle className="size-4 text-warning shrink-0" />
      <p className="text-sm text-warning font-medium flex-1 min-w-0">
        Having trouble connecting. Using cached data — changes may not save
        right now.
      </p>
    </div>
  );
}
