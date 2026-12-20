import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('SHADOW TRAP ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#08131A] text-[#EEF3F6] p-6">
          <div className="max-w-md w-full bg-[#0C1821] border border-[#2A4252] rounded-xl p-6 shadow-2xl">
            <h1 className="text-xl font-bold text-[#F4B942]">SHADOW TRAP 4.0</h1>
            <p className="mt-2 text-sm text-[#B8CAD6]">
              Something went wrong while running this session. Your offline save progress is safely preserved.
            </p>
            <p className="mt-3 text-xs text-[#FCA5A5] bg-[#1C141A] border border-[#5B2531] rounded p-2.5 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 px-4 py-2 rounded-lg bg-[#F4B942] hover:bg-[#FACC5A] text-[#091117] font-bold text-sm cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
