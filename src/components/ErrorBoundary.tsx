import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let friendly = error.message || 'ያልተጠበቀ ስህተት ተፈጥሯል።';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error && parsed?.path) {
        friendly = `የዳታቤዝ ፈቃድ ወይም ግንኙነት ስህተት (${parsed.operationType} · ${parsed.path}): ${parsed.error}`;
      }
    } catch {
      // Not a JSON FirestoreErrorInfo payload
    }
    return { hasError: true, errorMessage: friendly };
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              ሲስተሙን በመጫን ላይ ስህተት ተፈጥሯል
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed break-words">
              {this.state.errorMessage}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] text-white text-xs font-semibold transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              ገጹን እንደገና ጫን
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
