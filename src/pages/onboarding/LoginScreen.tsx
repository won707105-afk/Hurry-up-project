import React, { useEffect, useState } from 'react';
import {
  Dumbbell,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ScanFace,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import { HeoriLogo } from '../../components/CommonUI';
import { Mascot } from '../../components/Mascot';
import { useAppStore } from '../../hooks/useAppStore';

function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code || '')
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return '이메일 또는 비밀번호가 올바르지 않습니다.';
    case 'auth/user-disabled':
      return '비활성화된 계정입니다. 관리자에게 문의해주세요.';
    case 'auth/email-already-in-use':
      return '이미 가입된 이메일입니다. 로그인하거나 비밀번호 재설정을 이용해주세요.';
    case 'auth/weak-password':
      return '비밀번호는 6자 이상으로 입력해주세요.';
    case 'auth/invalid-email':
      return '올바른 이메일 형식을 입력해주세요. (예: name@example.com)';
    case 'auth/operation-not-allowed':
      return 'Firebase Console > Authentication에서 해당 로그인 방식(이메일/비밀번호 등)을 먼저 활성화해주세요.';
    case 'auth/too-many-requests':
      return '로그인 시도가 너무 많습니다. 잠시 후 다시 시도해주세요.';
    case 'auth/popup-blocked':
      return '브라우저 팝업이 차단되었습니다. 팝업 차단을 해제한 뒤 다시 시도해주세요.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google 로그인이 취소되었습니다.';
    case 'auth/unauthorized-domain':
      return '현재 접속 도메인이 Firebase Authentication 승인된 도메인에 등록되지 않았습니다.';
    case 'auth/network-request-failed':
      return '네트워크 연결 상태를 확인한 뒤 다시 시도해주세요.';
    default: {
      const rawMsg = error instanceof Error ? error.message : String(error || '');
      if (rawMsg.includes('permission-denied') || rawMsg.includes('Missing or insufficient permissions')) {
        return 'Cloud Firestore 접근 권한이 거부되었습니다. 로그인 계정 UID와 Firestore 보안 규칙을 확인해주세요.';
      }
      if (rawMsg.includes('client is offline') || rawMsg.includes('unavailable')) {
        return 'Firestore 데이터베이스에 연결할 수 없습니다. 네트워크 상태를 확인한 뒤 다시 시도해주세요.';
      }
      if (rawMsg.includes('Quota exceeded')) {
        return '오늘의 Firestore 무료 사용량을 초과했습니다. 내일 다시 시도하거나 요금제를 확인해주세요.';
      }
      if (rawMsg.startsWith('{') && rawMsg.includes('"operationType"')) {
        try {
          const parsed = JSON.parse(rawMsg) as { error?: string; path?: string };
          return `회원정보 저장/조회 중 오류가 발생했습니다. (${parsed.error || parsed.path || 'Firestore 오류'})`;
        } catch {
          // fall through
        }
      }
      return rawMsg
        ? `로그인 처리 중 오류가 발생했습니다. (${code || rawMsg})`
        : '인증 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.';
    }
  }
}

const FEATURE_HIGHLIGHTS = [
  { id: 'analysis', label: 'AI 자세 분석', Icon: ScanFace },
  { id: 'workout', label: '맞춤 운동', Icon: Dumbbell },
  { id: 'progress', label: '변화 기록', Icon: TrendingUp },
] as const;

export const LoginScreen: React.FC = () => {
  const {
    authError,
    clearAuthError,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    setOnboardingStep,
  } = useAppStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [modalMode, setModalMode] = useState<'signup' | 'find' | null>(null);
  const [signupNick, setSignupNick] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPw, setSignupPw] = useState('');
  const [signupError, setSignupError] = useState('');
  const [signupLoading, setSignupLoading] = useState(false);

  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [findResult, setFindResult] = useState('');
  const [findError, setFindError] = useState('');

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  useEffect(() => {
    if (!modalMode) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setModalMode(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalMode]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('이메일을 입력해주세요.');
      return;
    }
    if (!emailRegex.test(trimmedEmail)) {
      setErrorMsg('올바른 이메일 형식을 입력해주세요. (예: name@example.com)');
      return;
    }
    if (!password) {
      setErrorMsg('비밀번호를 입력해주세요.');
      return;
    }

    setErrorMsg('');
    clearAuthError();
    setIsSubmitting(true);
    try {
      await signInWithEmail(trimmedEmail, password);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nick = signupNick.trim();
    const trimmedEmail = signupEmail.trim();

    if (!nick) {
      setSignupError('닉네임을 입력해주세요.');
      return;
    }
    if (!emailRegex.test(trimmedEmail)) {
      setSignupError('올바른 이메일 형식을 입력해주세요.');
      return;
    }
    if (signupPw.length < 6) {
      setSignupError('비밀번호는 6자 이상 입력해주세요.');
      return;
    }

    setSignupError('');
    setSignupLoading(true);
    try {
      await signUpWithEmail(nick, trimmedEmail, signupPw);
      setModalMode(null);
    } catch (err) {
      setSignupError(mapFirebaseAuthError(err));
    } finally {
      setSignupLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = resetEmail.trim();
    if (!emailRegex.test(trimmed)) {
      setFindError('가입한 이메일 주소를 올바르게 입력해주세요.');
      return;
    }
    setFindError('');
    setFindResult('');
    setResetLoading(true);
    try {
      await sendPasswordReset(trimmed);
      setFindResult(
        '비밀번호 재설정 메일을 발송했습니다. 메일함(또는 스팸함)을 확인해주세요.'
      );
    } catch (err) {
      setFindError(mapFirebaseAuthError(err));
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="relative min-h-dvh flex flex-col justify-between px-5 pt-[max(1.5rem,env(safe-area-inset-top,0px))] pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] bg-gradient-to-b from-[#F2FAF4] via-[#F9FDFB] to-[#EAF7EE] overflow-hidden">
      {/* Bottom subtle mint wave backdrop */}
      <svg
        aria-hidden="true"
        viewBox="0 0 460 120"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-24 opacity-80"
      >
        <path
          d="M0,74 C76,34 152,96 244,64 C326,35 394,76 460,52 L460,120 L0,120 Z"
          fill="#DCF2E3"
        />
        <path
          d="M0,92 C95,62 184,108 286,78 C358,56 416,86 460,72 L460,120 L0,120 Z"
          fill="#D2EEDB"
          opacity="0.7"
        />
      </svg>

      {/* Main centered vertical stack */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center w-full max-w-[388px] mx-auto py-2">
        {/* Brand header */}
        <header className="flex flex-col items-center text-center">
          <button
            type="button"
            onClick={() => setOnboardingStep('welcome')}
            aria-label="처음 화면으로 돌아가기"
            className="min-h-[44px] px-2 flex items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#228B55]/40"
          >
            <HeoriLogo size="lg" />
          </button>
          <p className="mt-1 text-[13.5px] font-semibold text-[#3B5043] tracking-tight">
            AI 자세 분석 · 맞춤형 운동 관리
          </p>
        </header>

        {/* Fixed mascot character stage */}
        <div className="relative mt-4 mb-2 flex items-center justify-center w-full">
          {/* Soft pale-mint organic oval backdrop */}
          <div
            aria-hidden="true"
            className="absolute w-48 h-36 rounded-[52%_48%_46%_54%/58%_44%_56%_42%] bg-[#DCF2E1]/85 -rotate-6 translate-y-2"
          />

          <div className="relative flex items-center justify-center">
            {/* Left green spark lines */}
            <svg
              aria-hidden="true"
              viewBox="0 0 42 42"
              className="absolute -left-6 top-2 w-8 h-8 text-[#4FA25C]"
              fill="none"
            >
              <path
                d="M27 8L31 18M12 16L22 22M8 29L18 28"
                stroke="currentColor"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
            </svg>

            {/* Right heart speech bubble */}
            <div
              aria-hidden="true"
              className="absolute -right-5 top-2.5 z-20 w-10 h-10 rounded-full bg-white shadow-[0_6px_16px_rgba(27,122,70,0.14)] border border-[#E7F3EB] flex items-center justify-center"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5 text-[#75C267]" fill="currentColor">
                <path d="M12 20.3c-.4 0-.8-.15-1.1-.43C6.1 15.55 3.5 12.7 3.5 9.2 3.5 6.55 5.55 4.5 8.15 4.5c1.52 0 2.96.73 3.85 1.9.89-1.17 2.33-1.9 3.85-1.9 2.6 0 4.65 2.05 4.65 4.7 0 3.5-2.6 6.35-7.4 10.67-.3.28-.7.43-1.1.43z" />
              </svg>
              <span className="absolute -bottom-1 left-1 w-2.5 h-2.5 bg-white border-l border-b border-[#E7F3EB] rotate-12 rounded-bl-[2px]" />
            </div>

            <Mascot
              variant="clipboard"
              size="lg"
              className="!w-[154px] !h-[154px] sm:!w-[168px] sm:!h-[168px] relative z-10 drop-shadow-[0_10px_16px_rgba(27,122,70,0.12)]"
            />
          </div>
        </div>

        {/* Slogan */}
        <div className="relative text-center mt-1 mb-4 px-2">
          {/* Small mint accent sparks on upper-right */}
          <svg
            aria-hidden="true"
            viewBox="0 0 32 32"
            className="hidden min-[360px]:block absolute -right-4 -top-4 w-6 h-6 text-[#96D08B]"
            fill="none"
          >
            <path
              d="M8 22L13 11M14 24L22 15M18 26L27 22"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </svg>

          <h1 className="text-[20px] min-[390px]:text-[22px] font-black text-[#185D37] tracking-tight leading-snug">
            <span className="relative inline-block mr-1.5">
              <span>Hurry up!</span>
              <svg
                aria-hidden="true"
                viewBox="0 0 120 12"
                preserveAspectRatio="none"
                className="absolute left-0 right-0 -bottom-1 w-full h-2.5 text-[#9BD88D]"
                fill="none"
              >
                <path
                  d="M2 8.5C34 3.5 84 2.5 118 6.5"
                  stroke="currentColor"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span>허리가 기다리잖아.</span>
          </h1>
          <p className="mt-2 text-[13.5px] font-medium text-[#526559]">
            나만의 자세 관리, 지금 시작하기
          </p>
        </div>

        {/* 3 Feature highlight cards */}
        <div className="w-full grid grid-cols-3 gap-2.5 mb-4" aria-label="허리UP 주요 기능">
          {FEATURE_HIGHLIGHTS.map(({ id, label, Icon }) => (
            <div
              key={id}
              className="rounded-2xl bg-[#ECF8EF]/95 border border-[#DCEEE1] py-3 px-1.5 flex flex-col items-center justify-center gap-1.5 text-center shadow-[0_4px_12px_-8px_rgba(27,122,70,0.18)]"
            >
              <Icon className="w-5 h-5 text-[#24814E] stroke-[2.1]" aria-hidden="true" />
              <span className="text-[11.5px] min-[390px]:text-[12px] font-bold text-[#2D4436] whitespace-nowrap">
                {label}
              </span>
            </div>
          ))}
        </div>

        {/* White Login Card */}
        <section
          aria-label="이메일 로그인"
          className="w-full rounded-[24px] bg-white border border-[#E1EFE5] shadow-[0_14px_32px_-12px_rgba(27,122,70,0.15)] px-5 pt-5 pb-3.5"
        >
          <h2 className="text-[16px] font-extrabold text-[#1E2B22] mb-3.5 text-left">
            로그인
          </h2>

          <form onSubmit={handleLogin} className="space-y-2.5" noValidate>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#7D9184] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="이메일을 입력해주세요"
                aria-label="이메일"
                autoComplete="email"
                disabled={isSubmitting}
                className="w-full h-12 pl-10 pr-4 rounded-xl bg-[#FCFDFC] border border-[#D8E7DC] text-[14px] text-[#1E2B22] placeholder:text-[#96A79C] focus:outline-none focus:border-[#228B55] focus:ring-2 focus:ring-[#228B55]/15 disabled:opacity-60 transition"
              />
            </div>

            <div className="relative">
              <Lock className="w-4 h-4 text-[#7D9184] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="비밀번호를 입력해주세요"
                aria-label="비밀번호"
                autoComplete="current-password"
                disabled={isSubmitting}
                className="w-full h-12 pl-10 pr-12 rounded-xl bg-[#FCFDFC] border border-[#D8E7DC] text-[14px] text-[#1E2B22] placeholder:text-[#96A79C] focus:outline-none focus:border-[#228B55] focus:ring-2 focus:ring-[#228B55]/15 disabled:opacity-60 transition"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? '비밀번호 숨기기' : '비밀번호 표시'}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center rounded-lg text-[#7D9184] hover:text-[#1E2B22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#228B55]/30"
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {(errorMsg || authError) && (
              <p className="text-xs font-medium text-[#D93838] px-1 pt-0.5 leading-relaxed" role="alert">
                {errorMsg || authError}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-12 mt-1.5 rounded-xl heori-cta text-[15px] font-bold flex items-center justify-center gap-2 disabled:opacity-70"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>로그인 중...</span>
                </>
              ) : (
                <span>로그인</span>
              )}
            </button>
          </form>

          <div className="mt-2.5 pt-1 flex items-center justify-center gap-4 text-[12px] font-medium text-[#6C7F73]">
            <button
              type="button"
              onClick={() => {
                setSignupError('');
                setModalMode('signup');
              }}
              className="min-h-[40px] px-2 hover:text-[#1E7C4B] transition"
            >
              회원가입
            </button>
            <span aria-hidden="true" className="text-[#D4E2D8]">
              |
            </span>
            <button
              type="button"
              onClick={() => {
                setFindResult('');
                setFindError('');
                setResetEmail(email.trim());
                setModalMode('find');
              }}
              className="min-h-[40px] px-2 hover:text-[#1E7C4B] transition"
            >
              아이디/비밀번호 찾기
            </button>
          </div>
        </section>
      </div>

      {/* Bottom tagline */}
      <footer className="relative z-10 pt-3 pb-1 text-center">
        <p className="text-[12.5px] font-medium text-[#4C6254]">
          오늘의 바른 자세가 <strong className="font-bold text-[#1E2B22]">내일의 나를 만들어요</strong>{' '}
          <span aria-hidden="true">💚</span>
        </p>
      </footer>

      {modalMode && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalMode(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="login-modal-title"
            className="w-full max-w-[440px] max-h-[85dvh] overflow-y-auto bg-white rounded-3xl p-5 shadow-xl border border-[#DCEDE1]"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 id="login-modal-title" className="text-base font-bold text-[#1E2B22]">
                {modalMode === 'signup' ? '회원가입' : '비밀번호 재설정'}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                aria-label="닫기"
                className="w-10 h-10 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalMode === 'signup' ? (
              <form onSubmit={handleSignupSubmit} className="space-y-3" noValidate>
                <div className="relative">
                  <User className="w-4 h-4 text-[#7D9184] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={signupNick}
                    onChange={(e) => setSignupNick(e.target.value)}
                    placeholder="닉네임 (예: 채원)"
                    disabled={signupLoading}
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-[#D4E6DA] text-sm focus:outline-none focus:border-[#228B55]"
                  />
                </div>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#7D9184] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                    placeholder="이메일 입력"
                    autoComplete="email"
                    disabled={signupLoading}
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-[#D4E6DA] text-sm focus:outline-none focus:border-[#228B55]"
                  />
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#7D9184] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={signupPw}
                    onChange={(e) => setSignupPw(e.target.value)}
                    placeholder="비밀번호 (6자 이상)"
                    autoComplete="new-password"
                    disabled={signupLoading}
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-[#D4E6DA] text-sm focus:outline-none focus:border-[#228B55]"
                  />
                </div>
                {signupError && (
                  <p className="text-xs font-medium text-[#D93838] leading-relaxed" role="alert">
                    {signupError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={signupLoading}
                  className="w-full h-11 rounded-xl heori-cta text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {signupLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>가입 처리 중...</span>
                    </>
                  ) : (
                    <span>가입하고 시작하기</span>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetPasswordSubmit} className="space-y-3" noValidate>
                <p className="text-xs text-[#5A6D61] leading-relaxed">
                  가입하신 이메일 주소를 입력하시면 비밀번호 재설정 링크를 보내드립니다.
                </p>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#7D9184] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="가입한 이메일 입력"
                    disabled={resetLoading}
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-[#D4E6DA] text-sm focus:outline-none focus:border-[#228B55]"
                  />
                </div>
                {findError && (
                  <p className="text-xs font-medium text-[#D93838] leading-relaxed" role="alert">
                    {findError}
                  </p>
                )}
                {findResult && (
                  <p className="text-xs font-semibold text-[#1F7A4C] bg-[#ECF8F0] p-3 rounded-xl leading-relaxed">
                    {findResult}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={resetLoading}
                  className="w-full h-11 rounded-xl heori-cta text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {resetLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>메일 발송 중...</span>
                    </>
                  ) : (
                    <span>비밀번호 재설정 메일 보내기</span>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
