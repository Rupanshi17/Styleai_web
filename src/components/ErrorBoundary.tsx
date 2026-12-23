import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('StyleAI boundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F4F3EE] dark:bg-[#111310] p-6">
          <div className="glass-panel max-w-md w-full rounded-2xl p-8 text-center">
            <h1 className="font-serif text-2xl font-medium text-[#1D221A] dark:text-[#F2F1EC]">
              Something went wrong
            </h1>
            <p className="mt-3 text-sm text-[#556349] dark:text-[#B8BDB2] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="mt-6 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#3E4A35] text-white hover:bg-[#2C3427] transition-colors"
            >
              Reload StyleAI
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
