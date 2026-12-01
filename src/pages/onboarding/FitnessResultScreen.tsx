import React from 'react';
import { AlertCircle, ChevronRight, Info } from 'lucide-react';
import { CircularScoreRing, MobileHeader, StatusBadge } from '../../components/CommonUI';
import { Mascot } from '../../components/Mascot';
import { useAppStore } from '../../hooks/useAppStore';

export const FitnessResultScreen: React.FC = () => {
  const { state, setOnboardingStep } = useAppStore();
  const { fitnessResult } = state;

  return (
    <div className="min-h-dvh flex flex-col bg-gradient-to-b from-[#EFFAF1] to-[#F7FCF8] pb-6">
      <MobileHeader
        title="체력 분석 결과"
        showBack
        onBack={() => setOnboardingStep('goal_setting')}
      />

      <div className="px-5 space-y-3.5 flex-1 flex flex-col">
        <p className="text-[16px] font-bold text-[#1E2B22] text-center">
          내 체력 수준을 분석했어요! 💚
        </p>

        {/* Source notice */}
        <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-[#EAF6EE] border border-[#CBE7D3] text-[11px] text-[#285E3F]">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{fitnessResult.note}</span>
        </div>

        {/* Two circular gauges */}
        <div className="grid grid-cols-2 gap-3">
          <div className="heori-card p-3.5 flex flex-col items-center">
            <span className="text-[13px] font-bold text-[#1E2B22] mb-2">건강체력</span>
            <CircularScoreRing
              score={fitnessResult.healthFitnessScore}
              size={104}
              strokeWidth={10}
              ringColor="#2E9E5B"
            />
          </div>
          <div className="heori-card p-3.5 flex flex-col items-center">
            <span className="text-[13px] font-bold text-[#1E2B22] mb-2">운동체력</span>
            <CircularScoreRing
              score={fitnessResult.athleticFitnessScore}
              size={104}
              strokeWidth={10}
              ringColor="#74C687"
            />
          </div>
        </div>

        {/* Total Fitness Score Card + Mascot */}
        <div className="heori-card p-4 flex items-center justify-between">
          <div>
            <p className="text-[13px] font-bold text-[#53685B]">종합 체력 점수</p>
            {fitnessResult.totalScore !== null ? (
              <div className="mt-1 flex items-center gap-2.5">
                <span className="text-[32px] font-extrabold text-[#1E2B22] tabular-nums leading-none">
                  {fitnessResult.totalScore}
                  <span className="text-lg font-bold ml-0.5">점</span>
                </span>
                <StatusBadge status={fitnessResult.overallStatus} size="md" />
              </div>
            ) : (
              <div className="mt-1.5 flex items-center gap-2">
                <span className="text-base font-bold text-[#1E2B22]">설문 기반 경향 평가</span>
                <StatusBadge status={fitnessResult.overallStatus} size="md" />
              </div>
            )}
          </div>
          <Mascot variant="dumbbell" size="sm" className="w-20 h-20" />
        </div>

        {/* Weaknesses / Recommendations */}
        <div className="heori-card p-4 space-y-3">
          <h3 className="text-[14px] font-bold text-[#1E2B22]">보완이 필요한 체력 요인</h3>
          <div className="space-y-2.5">
            {fitnessResult.weaknesses.map((w, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F9FCFA] border border-[#E7F2EA]"
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                    w.level === 'warning'
                      ? 'bg-[#FFE5E5] text-[#D93838]'
                      : 'bg-[#FFF5CC] text-[#B27B00]'
                  }`}
                >
                  <AlertCircle className="w-3.5 h-3.5" />
                </span>
                <div>
                  <p className="text-[13px] font-bold text-[#1E2B22]">{w.title}</p>
                  <p className="text-[11.5px] text-[#5D7265] mt-0.5">({w.description})</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-auto pt-3">
          <button
            type="button"
            onClick={() => setOnboardingStep('workout_recommend')}
            className="w-full h-13 rounded-full heori-cta text-[15px] font-bold flex items-center justify-center gap-1"
          >
            <span>맞춤 운동 추천 보기</span>
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
