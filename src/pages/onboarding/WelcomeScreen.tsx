import React from 'react';
import { ChevronRight } from 'lucide-react';
import { HeoriLogo } from '../../components/CommonUI';
import { Mascot } from '../../components/Mascot';
import { useAppStore } from '../../hooks/useAppStore';

export const WelcomeScreen: React.FC = () => {
  const { state, setOnboardingStep } = useAppStore();

  return (
    <div className="min-h-dvh flex flex-col justify-between px-6 pt-12 pb-8 bg-gradient-to-b from-[#EFFAF1] via-[#F7FCF8] to-[#E6F7EA]">
      <div className="flex flex-col items-center text-center mt-4">
        <HeoriLogo size="lg" />
        <h2 className="mt-5 text-[21px] font-bold text-[#1E2B22] leading-snug">
          지금, 내 자세
          <br />
          출석 체크할 시간! 👀
        </h2>
      </div>

      <div className="flex flex-col items-center justify-center my-6">
        <div className="relative flex items-center justify-center">
          <div className="absolute w-52 h-52 rounded-full bg-[#C8F0D2]/45 blur-2xl" />
          <Mascot variant="clipboard" size="lg" className="relative z-10 w-52 h-52" />
        </div>
      </div>

      <div className="space-y-3">
        <button
          type="button"
          onClick={() => setOnboardingStep(state.isAuthenticated ? 'capture_front' : 'login')}
          className="w-full h-14 rounded-full heori-cta text-[17px] font-bold flex items-center justify-center gap-1.5"
        >
          <span>Start</span>
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
