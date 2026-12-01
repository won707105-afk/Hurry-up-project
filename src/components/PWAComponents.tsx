import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-[70] flex items-center gap-2 rounded-full bg-amber-600 px-3.5 py-1.5 text-[11.5px] font-bold text-white shadow-lg max-w-[calc(100vw-2rem)]"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>오프라인 상태 · 저장된 캐시 데이터로 표시 중</span>
    </div>
  );
};

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      {compact ? (
        <button
          type="button"
          onClick={handleClick}
          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#E8F6EC] border border-[#BFE3C9] text-[11.5px] font-bold text-[#1F7A4C] inline-flex items-center gap-1.5 hover:bg-[#DCF1E2] transition"
        >
          <Download className="w-3.5 h-3.5" />
          <span>홈 화면에 앱 설치</span>
        </button>
      ) : (
        <div className="heori-card p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#EAF7EE] text-[#1F7A4C] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[13.5px] font-extrabold text-[#1E2B22]">홈 화면에 허리UP! 추가</p>
              <p className="text-[11.5px] text-[#5A7062] mt-0.5 leading-snug">
                앱처럼 바로 실행해 운동 약속을 챙겨보세요.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClick}
            className="min-h-[40px] px-3.5 rounded-xl heori-cta text-[12px] font-bold shrink-0 inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isInstallable ? '설치' : '방법 보기'}</span>
          </button>
        </div>
      )}

      {showGuideModal && (
        <div className="fixed inset-0 z-[75] bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full max-w-[460px] md:max-w-[468px] max-h-[85dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-[#DCEDE1]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[15.5px] font-extrabold text-[#1E2B22]">
                {isIOS ? 'iPhone · Safari 홈 화면 추가' : '브라우저에서 홈 화면 추가하기'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="닫기"
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-[12.5px] text-[#3C5244] bg-[#F4FBF6] p-3.5 rounded-2xl border border-[#DCEEE1]">
                <li className="flex items-start gap-2">
                  <span className="font-extrabold text-[#1F7A4C]">1.</span>
                  <span>
                    Safari 하단 또는 상단의 <strong className="inline-flex items-center gap-0.5">공유 <Share className="w-3.5 h-3.5 inline" /></strong> 버튼을 눌러주세요.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-extrabold text-[#1F7A4C]">2.</span>
                  <span>
                    아래로 스크롤해 <strong>홈 화면에 추가</strong>를 선택하고 오른쪽 위 <strong>추가</strong>를 누르면 완료돼요!
                  </span>
                </li>
              </ol>
            ) : (
              <div className="space-y-2 text-[12.5px] text-[#3C5244] bg-[#F4FBF6] p-3.5 rounded-2xl border border-[#DCEEE1]">
                <p>
                  현재 브라우저 메뉴(⋮ 또는 주소창 오른쪽 아이콘)에서 <strong>앱 설치</strong> 또는{' '}
                  <strong>홈 화면에 추가</strong>를 눌러 바로 설치할 수 있어요.
                </p>
                <p className="text-[11px] text-[#667B6E]">
                  ※ 일부 미리보기 iframe 환경에서는 새 탭으로 열었을 때 설치 배너가 활성화됩니다.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full h-11 mt-4 rounded-full heori-cta text-[13px] font-bold"
            >
              확인했어요
            </button>
          </div>
        </div>
      )}
    </>
  );
};
