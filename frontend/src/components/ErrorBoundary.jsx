import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 text-center max-w-md mx-auto my-12 glass-card rounded-3xl border border-red-200">
          <h2 className="font-serif-heading text-xl font-bold text-red-800 mb-2">
            Something unexpected occurred
          </h2>
          <p className="text-xs text-red-600 mb-4">
            {this.state.error?.message || 'A UI component encountered an error.'}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-full bg-[#283618] text-[#F7F4EE] text-xs font-bold uppercase font-mono"
          >
            Reload Campus Page
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
