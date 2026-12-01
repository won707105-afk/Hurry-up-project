import React, { useState } from 'react';
import { Eye, EyeOff, Loader2, Lock, Mail, User, X } from 'lucide-react';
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

export const LoginScreen: React.FC = () => {
  const {
    authError,
    clearAuthError,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    sendPasswordReset,
    loginDemo,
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

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    clearAuthError();
    setIsSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUnsupportedSocial = (label: string) => {
    setErrorMsg(
      `${label} 간편 로그인은 별도 OAuth 연동이 필요합니다. 이메일 또는 Google 로그인을 이용해주세요.`
    );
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
    <div className="min-h-dvh flex flex-col px-6 pt-8 pb-8 bg-gradient-to-b from-[#F1FBF3] to-[#FFFFFF]">
      {/* Top logo + peeking mascot */}
      <div className="flex items-center justify-between mt-2">
        <button
          type="button"
          onClick={() => setOnboardingStep('welcome')}
          className="text-left focus:outline-none"
        >
          <HeoriLogo size="lg" />
        </button>
        <Mascot variant="peek" size="sm" />
      </div>

      <p className="mt-4 text-[17px] font-bold text-[#1E2B22] leading-snug">
        로그인하고
        <br />
        나만의 자세 관리를 시작하기! 💚
      </p>

      <form onSubmit={handleLogin} className="mt-6 space-y-3" noValidate>
        <div className="relative">
          <Mail className="w-4 h-4 text-[#7D9184] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="이메일을 입력해주세요"
            aria-label="이메일"
            autoComplete="email"
            disabled={isSubmitting}
            className="w-full h-12 pl-11 pr-4 rounded-xl bg-white border border-[#D4E6DA] text-[14px] text-[#1E2B22] placeholder:text-[#98A89E] focus:outline-none focus:border-[#228B55] focus:ring-2 focus:ring-[#228B55]/15 disabled:opacity-60"
          />
        </div>

        <div className="relative">
          <Lock className="w-4 h-4 text-[#7D9184] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type={showPw ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="비밀번호를 입력해주세요"
            aria-label="비밀번호"
            autoComplete="current-password"
            disabled={isSubmitting}
            className="w-full h-12 pl-11 pr-11 rounded-xl bg-white border border-[#D4E6DA] text-[14px] text-[#1E2B22] placeholder:text-[#98A89E] focus:outline-none focus:border-[#228B55] focus:ring-2 focus:ring-[#228B55]/15 disabled:opacity-60"
          />
          <button
            type="button"
            onClick={() => setShowPw((v) => !v)}
            aria-label={showPw ? '비밀번호 숨기기' : '비밀번호 표시'}
            className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-[#7D9184] hover:text-[#1E2B22]"
          >
            {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>

        {(errorMsg || authError) && (
          <p className="text-xs font-medium text-[#D93838] px-1 leading-relaxed" role="alert">
            {errorMsg || authError}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full h-12 mt-1 rounded-xl heori-cta text-[15px] font-bold flex items-center justify-center gap-2 disabled:opacity-70"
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

      <div className="mt-2.5 flex justify-center">
        <button
          type="button"
          onClick={() => loginDemo('demo@heoriup.kr', '채원')}
          className="text-[11.5px] font-medium text-[#5E7366] hover:text-[#1F7A4C] underline underline-offset-2 py-1"
        >
          로그인 없이 데모로 먼저 체험하기
        </button>
      </div>

      {/* Social login */}
      <div className="mt-6">
        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-[#E1EFE5]" />
          <span className="text-xs font-medium text-[#7D9184]">또는 간편 로그인</span>
          <div className="h-px flex-1 bg-[#E1EFE5]" />
        </div>

        <div className="mt-5 flex items-center justify-center gap-6">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleUnsupportedSocial('카카오')}
            aria-label="카카오 로그인 안내"
            className="w-12 h-12 rounded-full bg-[#FEE500] text-[#191919] font-extrabold text-[11px] flex items-center justify-center shadow-sm hover:scale-105 active:scale-95 transition disabled:opacity-60"
          >
            TALK
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleUnsupportedSocial('네이버')}
            aria-label="네이버 로그인 안내"
            className="w-12 h-12 rounded-full bg-[#03C75A] text-white font-black text-base flex items-center justify-center shadow-sm hover:scale-105 active:scale-95 transition disabled:opacity-60"
          >
            N
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleGoogleLogin}
            aria-label="Google 계정으로 로그인"
            className="w-12 h-12 rounded-full bg-white border border-[#DCE5DF] text-[#4285F4] font-extrabold text-base flex items-center justify-center shadow-sm hover:scale-105 active:scale-95 transition disabled:opacity-60"
          >
            G
          </button>
        </div>
      </div>

      <div className="mt-auto pt-8 flex items-center justify-center gap-5 text-xs font-medium text-[#6C7F73]">
        <button
          type="button"
          onClick={() => {
            setSignupError('');
            setModalMode('signup');
          }}
          className="py-2 px-2 hover:text-[#1E7C4B] transition"
        >
          회원가입
        </button>
        <span className="text-[#D4E2D8]">|</span>
        <button
          type="button"
          onClick={() => {
            setFindResult('');
            setFindError('');
            setResetEmail(email.trim());
            setModalMode('find');
          }}
          className="py-2 px-2 hover:text-[#1E7C4B] transition"
        >
          아이디/비밀번호 찾기
        </button>
      </div>

      {modalMode && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-[440px] max-h-[85dvh] overflow-y-auto bg-white rounded-3xl p-5 shadow-xl border border-[#DCEDE1]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#1E2B22]">
                {modalMode === 'signup' ? '회원가입' : '비밀번호 재설정'}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100"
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
