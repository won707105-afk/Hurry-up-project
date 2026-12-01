import React, { useState } from 'react';
import {
  Activity,
  Check,
  ChevronRight,
  Dumbbell,
  Flower2,
  Heart,
  Sparkles,
} from 'lucide-react';
import { MobileHeader } from '../../components/CommonUI';
import { GOAL_OPTIONS } from '../../data/demoData';
import { useAppStore } from '../../hooks/useAppStore';
import { ExerciseGoalType, WeeklyFrequency } from '../../types';

const FREQUENCIES: WeeklyFrequency[] = ['주 1~2회', '주 3~4회', '주 5회+'];

export const GoalSettingScreen: React.FC = () => {
  const { state, setOnboardingStep, updateGoal } = useAppStore();
  const [selectedGoal, setSelectedGoal] = useState<ExerciseGoalType>(state.user.goalType);
  const [selectedFreq, setSelectedFreq] = useState<WeeklyFrequency>(state.user.weeklyFrequency);

  const renderIcon = (name: string) => {
    switch (name) {
      case 'activity':
        return <Activity className="w-5 h-5 text-[#1F7A4C]" />;
      case 'heart':
        return <Heart className="w-5 h-5 text-[#E11D48]" />;
      case 'dumbbell':
        return <Dumbbell className="w-5 h-5 text-[#2563EB]" />;
      case 'sparkles':
        return <Sparkles className="w-5 h-5 text-[#D97706]" />;
      default:
        return <Flower2 className="w-5 h-5 text-[#9333EA]" />;
    }
  };

  const handleNext = () => {
    updateGoal(selectedGoal, selectedFreq);
    setOnboardingStep('fitness_result');
  };

  return (
    <div className="min-h-dvh flex flex-col bg-gradient-to-b from-[#EFFAF1] to-[#F7FCF8] pb-6">
      <MobileHeader
        title="운동 목표 설정"
        showBack
        onBack={() => setOnboardingStep('fitness_choice')}
      />

      <div className="px-5 flex-1 flex flex-col">
        <h2 className="text-[18px] font-bold text-[#1E2B22] text-center leading-snug mt-1">
          지금, 어떤 목표로
          <br />
          운동을 시작하고 싶나요? 🎯
        </h2>

        <div className="mt-5 space-y-2.5">
          {GOAL_OPTIONS.map((item) => {
            const active = selectedGoal === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedGoal(item.id)}
                className={`w-full px-4 py-3.5 rounded-2xl border flex items-center justify-between text-left transition ${
                  active
                    ? 'bg-[#EAF7EE] border-[#1F7A4C] shadow-xs'
                    : 'bg-white border-[#DCEDE1] hover:bg-[#F9FDFA]'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-white border border-[#E2EFE6] flex items-center justify-center shrink-0">
                    {renderIcon(item.iconName)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-[#1E2B22]">{item.title}</p>
                    <p className="text-[12px] text-[#607568] truncate">({item.subtitle})</p>
                  </div>
                </div>

                <span
                  className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition ${
                    active
                      ? 'bg-[#1F7A4C] border-[#1F7A4C] text-white'
                      : 'border-[#C6DACD] bg-white'
                  }`}
                >
                  {active && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-6">
          <p className="text-[14px] font-bold text-[#1E2B22] text-center mb-3">
            운동 빈도는 어느 정도가 좋을까요?
          </p>
          <div className="grid grid-cols-3 gap-2">
            {FREQUENCIES.map((freq) => {
              const active = selectedFreq === freq;
              return (
                <button
                  key={freq}
                  type="button"
                  onClick={() => setSelectedFreq(freq)}
                  className={`h-11 rounded-full text-[13px] font-bold border transition ${
                    active
                      ? 'bg-[#1F7A4C] text-white border-[#1F7A4C] shadow-xs'
                      : 'bg-white text-[#4E6457] border-[#D5E6DB] hover:bg-[#F0FAF3]'
                  }`}
                >
                  {freq}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-auto pt-5">
          <button
            type="button"
            onClick={handleNext}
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
