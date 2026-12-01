import React, { useState } from 'react';
import { Activity, BatteryCharging, ChevronRight, Footprints, Sparkles } from 'lucide-react';
import { MobileHeader } from '../../components/CommonUI';
import { Mascot } from '../../components/Mascot';
import { useAppStore } from '../../hooks/useAppStore';
import { FitnessSurveyResponse } from '../../types';

const QUESTIONS: {
  key: keyof FitnessSurveyResponse;
  title: string;
  options: string[];
  Icon: React.FC<{ className?: string }>;
}[] = [
  {
    key: 'activityLevel',
    title: '평소 활동량은 어느 정도인가요?',
    options: ['낮음', '보통', '높음'],
    Icon: Activity,
  },
  {
    key: 'fatigueFrequency',
    title: '최근 피로감을 자주 느끼나요?',
    options: ['아니요', '가끔', '자주'],
    Icon: BatteryCharging,
  },
  {
    key: 'walkingComfort',
    title: '10분 이상 걷는 게 편안한가요?',
    options: ['힘들어요', '보통', '편해요'],
    Icon: Footprints,
  },
  {
    key: 'flexibility',
    title: '몸이 유연한 편인가요?',
    options: ['아니요', '보통', '네'],
    Icon: Sparkles,
  },
];

export const FitnessSurveyScreen: React.FC = () => {
  const { state, setOnboardingStep, submitFitnessSurvey } = useAppStore();
  const [answers, setAnswers] = useState<FitnessSurveyResponse>(state.surveyResponse);

  const handleSelect = (key: keyof FitnessSurveyResponse, val: string) => {
    setAnswers((prev) => ({ ...prev, [key]: val }));
  };

  return (
    <div className="min-h-dvh flex flex-col bg-gradient-to-b from-[#EFFAF1] to-[#F7FCF8] pb-6">
      <MobileHeader
        title="간접 측정 설문지"
        showBack
        onBack={() => setOnboardingStep('fitness_choice')}
      />

      <div className="px-5 flex-1 flex flex-col">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex-1 bg-white border border-[#D4E9DA] rounded-2xl rounded-br-xs px-4 py-3 shadow-xs">
            <p className="text-[12.5px] font-semibold text-[#1E2B22] leading-snug">
              국민체력100 기록이 없어도 간단한 설문으로 체력 수준을 예측할 수 있어요! 💚
            </p>
          </div>
          <Mascot variant="peek" size="sm" />
        </div>

        <div className="space-y-3">
          {QUESTIONS.map(({ key, title, options, Icon }) => (
            <div key={key} className="heori-card p-4 space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-[#E9F7EE] text-[#1F7A4C] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </span>
                <p className="text-[14px] font-bold text-[#1E2B22]">{title}</p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {options.map((opt) => {
                  const active = answers[key] === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handleSelect(key, opt)}
                      className={`h-10 rounded-xl text-[13px] font-bold transition border ${
                        active
                          ? 'bg-[#1F7A4C] text-white border-[#1F7A4C] shadow-xs'
                          : 'bg-[#F8FBF9] text-[#5B7063] border-[#DCECE1] hover:bg-[#EDF7F0]'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-auto pt-5">
          <button
            type="button"
            onClick={() => submitFitnessSurvey(answers)}
            className="w-full h-13 rounded-full heori-cta text-[15px] font-bold flex items-center justify-center gap-1"
          >
            <span>다음</span>
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
