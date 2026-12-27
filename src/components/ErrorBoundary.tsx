import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { getStoredLanguage } from '../i18n/maps';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    const isEn = getStoredLanguage() === 'en';
    return {
      hasError: true,
      message:
        error?.message ||
        (isEn ? 'An unexpected error occurred.' : 'حدث خطأ غير متوقع في التطبيق.'),
    };
  }

  render() {
    if (this.state.hasError) {
      const isEn = getStoredLanguage() === 'en';
      return (
        <div
          dir={isEn ? 'ltr' : 'rtl'}
          className="min-h-screen flex items-center justify-center bg-[#060B09] p-6"
        >
          <div className="w-full max-w-md bg-[#0C1612] border border-[#1E332B] rounded-2xl p-6 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-full bg-rose-500/15 text-rose-400 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-[#EDF7F2]">
              {isEn ? 'Unexpected Error' : 'حدث خطأ غير متوقع'}
            </h1>
            <p className="text-sm text-[#A7C4B8] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#10B981] text-[#04120C] text-sm font-bold hover:bg-[#34D399] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              {isEn ? 'Reload App' : 'إعادة تحميل التطبيق'}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
