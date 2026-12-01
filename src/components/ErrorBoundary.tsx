import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || '알 수 없는 오류가 발생했습니다.',
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('App ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMsg = '데이터를 불러오거나 저장하는 중 문제가 발생했습니다.';
      if (this.state.errorMessage.includes('permission-denied') || this.state.errorMessage.includes('Missing or insufficient permissions')) {
        friendlyMsg = '접근 권한이 없거나 로그인 상태가 만료되었습니다. 다시 로그인 후 시도해주세요.';
      }

      return (
        <div className="min-h-dvh w-full bg-[#E8F6EC] flex items-center justify-center p-4">
          <div className="w-full max-w-[360px] bg-white rounded-3xl p-6 shadow-xl border border-[#DCEEE1] text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#FFF2F2] text-[#D93838] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[#1E2B22]">
                일시적인 오류가 발생했어요
              </h2>
              <p className="text-[13px] text-[#5A7062] mt-1.5 leading-relaxed">
                {friendlyMsg}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full h-11 rounded-full heori-cta text-sm font-bold flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              <span>새로고침</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
