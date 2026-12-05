import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF8FB] text-[#1E122B] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E8DFF0] rounded-xl p-8 text-center shadow-sm">
            <h1 className="font-display text-2xl font-semibold text-[#1E122B] mb-2">
              Something went wrong
            </h1>
            <p className="text-sm text-[#57486B] mb-6 leading-relaxed">
              We encountered an issue loading this section. Please refresh or return to the boutique home page.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#5B21B6] text-white text-sm font-medium rounded-lg hover:bg-[#4C1D95] transition-colors cursor-pointer"
            >
              Reload Storefront
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
