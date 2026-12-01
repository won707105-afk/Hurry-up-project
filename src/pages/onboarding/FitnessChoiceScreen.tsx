import React from 'react';
import { ChevronRight, ClipboardList, FileEdit } from 'lucide-react';
import { MobileHeader } from '../../components/CommonUI';
import { Mascot } from '../../components/Mascot';
import { useAppStore } from '../../hooks/useAppStore';

export const FitnessChoiceScreen: React.FC = () => {
  const { setOnboardingStep, useDemoFitness } = useAppStore();

  return (
    <div className="min-h-dvh flex flex-col bg-gradient-to-b from-[#EFFAF1] to-[#FFFFFF] pb-6">
      <MobileHeader
        title="체력 평가하기"
        showBack
        onBack={() => setOnboardingStep('senior_simulation')}
      />

      <div className="px-6 pt-3 flex-1 flex flex-col">
        <h2 className="text-[18px] font-bold text-[#1E2B22] text-center leading-snug">
          내 체력을 더 정확히 알고
          <br />
          맞춤 운동을 추천받아볼까요? 💪
        </h2>

        <div className="mt-7 space-y-4">
          <button
            type="button"
            onClick={() => setOnboardingStep('fitness_input')}
            className="w-full heori-card p-5 flex items-center justify-between text-left hover:border-[#228B55] active:scale-[0.99] transition"
          >
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-[#E7F6EC] text-[#1F7A4C] flex items-center justify-center shrink-0">
                <ClipboardList className="w-7 h-7" />
              </div>
              <div>
                <p className="text-[16px] font-extrabold text-[#1E2B22]">국민체력100 기록 입력</p>
                <p className="mt-1 text-xs text-[#5E7366]">
                  공식 체력 측정 5종 기록이 있다면 직접 입력해요
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#7C9083] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setOnboardingStep('fitness_survey')}
            className="w-full heori-card p-5 flex items-center justify-between text-left hover:border-[#228B55] active:scale-[0.99] transition"
          >
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-[#EEF8F0] text-[#288B57] flex items-center justify-center shrink-0">
                <FileEdit className="w-7 h-7" />
              </div>
              <div>
                <p className="text-[16px] font-extrabold text-[#1E2B22]">간접 측정 설문지</p>
                <p className="mt-1 text-xs text-[#5E7366]">
                  측정 기록이 없어도 4가지 질문으로 맞춤 추천을 받아요
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#7C9083] shrink-0" />
          </button>
        </div>

        <button
          type="button"
          onClick={useDemoFitness}
          className="mt-4 mx-auto text-xs font-semibold text-[#1F7A4C] underline underline-offset-2 py-2"
        >
          데모 체력 데이터(65점)로 바로 진행하기
        </button>

        <div className="mt-auto pt-6 flex justify-center">
          <Mascot variant="clipboard" size="md" className="w-32 h-32" />
        </div>
      </div>
    </div>
  );
};
