import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button, Card } from '@/components/ui';

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  title?: string;
  description?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    if (import.meta.env.DEV) {
      // Log component stack in development only; avoid exposing internal details in UI.
      console.error('ErrorBoundary caught render error:', error, errorInfo);
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="flex min-h-[280px] items-center justify-center p-6">
          <Card className="w-full max-w-md space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {this.props.title ?? 'Something went wrong'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {this.props.description ??
                  'This section encountered an unexpected error. Your data is safe—try reloading.'}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <Button
                variant="secondary"
                onClick={this.handleReset}
                leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
              >
                Try Again
              </Button>
              <Button onClick={() => window.location.reload()}>Reload Page</Button>
            </div>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}
