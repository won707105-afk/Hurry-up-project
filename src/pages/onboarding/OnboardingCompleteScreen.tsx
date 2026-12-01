import React from 'react';
import { Calendar, ChevronRight, Dumbbell } from 'lucide-react';
import { BellActionButton, HeoriLogo, MobileHeader, StatusBadge } from '../../components/CommonUI';
import { Mascot } from '../../components/Mascot';
import { useAppStore } from '../../hooks/useAppStore';

export const OnboardingCompleteScreen: React.FC = () => {
  const {
    state,
    latestPosture,
    recommendedWorkouts,
    setOnboardingStep,
    finishOnboarding,
  } = useAppStore();

  const { user, fitnessResult, weeklyPlan } = state;
  const completedCount = weeklyPlan.filter((d) => d.completed).length;
  const targetCount =
    user.weeklyFrequency === '주 1~2회' ? 2 : user.weeklyFrequency === '주 5회+' ? 5 : 3;
  const topWorkout = recommendedWorkouts[0];

  return (
    <div className="min-h-dvh flex flex-col bg-gradient-to-b from-[#EFFAF1] to-[#F7FCF8] pb-6">
      <MobileHeader
        showBack
        onBack={() => setOnboardingStep('workout_recommend')}
        rightSlot={<BellActionButton unreadCount={0} onClick={finishOnboarding} />}
      />

      <div className="px-5 flex-1 flex flex-col">
        {/* Greeting + Mascot */}
        <div className="flex items-center justify-between gap-2 mt-1">
          <div>
            <div className="flex items-center gap-1.5">
              <HeoriLogo size="sm" />
              <span className="text-[19px] font-extrabold text-[#1E2B22]">에</span>
            </div>
            <h2 className="text-[19px] font-extrabold text-[#1E2B22] mt-0.5">
              오신 걸 환영해요! 🎉
            </h2>
          </div>
          <Mascot variant="celebrate" size="md" className="w-24 h-24" />
        </div>

        {/* 3 Summary Cards */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <div className="heori-card p-3 flex flex-col items-center text-center">
            <span className="text-[11px] font-bold text-[#5E7366]">자세 점수</span>
            <span className="mt-1 text-[20px] font-extrabold text-[#1E2B22] tabular-nums">
              {latestPosture?.overallScore !== null && latestPosture?.overallScore !== undefined
                ? `${latestPosture.overallScore}점`
                : '측정필요'}
            </span>
            <div className="mt-1.5">
              <StatusBadge status={latestPosture?.overallStatus ?? '측정불가'} />
            </div>
          </div>

          <div className="heori-card p-3 flex flex-col items-center text-center">
            <span className="text-[11px] font-bold text-[#5E7366]">체력 점수</span>
            <span className="mt-1 text-[20px] font-extrabold text-[#1E2B22] tabular-nums">
              {fitnessResult.totalScore !== null ? `${fitnessResult.totalScore}점` : '설문완료'}
            </span>
            <div className="mt-1.5">
              <StatusBadge status={fitnessResult.overallStatus} />
            </div>
          </div>

          <div className="heori-card p-3 flex flex-col items-center text-center">
            <span className="text-[11px] font-bold text-[#5E7366]">신체 밸런스</span>
            <span className="mt-1 text-[17px] font-extrabold text-[#1F7A4C]">
              {latestPosture?.overallStatus === '정상' ? '양호' : latestPosture ? '보통' : '미측정'}
            </span>
            <span className="mt-2 text-[10px] font-semibold text-[#667B6E]">
              {user.goalType === 'posture' ? '교정 집중' : '균형 관리'}
            </span>
          </div>
        </div>

        {/* Body Info Card */}
        <div className="mt-3.5 heori-card p-4">
          <p className="text-[13px] font-bold text-[#1E2B22] mb-3">신체 정보</p>
          <div className="grid grid-cols-3 gap-2 text-center divide-x divide-[#E8F3EB]">
            <div>
              <p className="text-[11px] text-[#667B6E]">체중</p>
              <p className="mt-1 text-[15px] font-extrabold text-[#1E2B22] tabular-nums">
                {user.weightKg} kg
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#667B6E]">골격근량</p>
              <p className="mt-1 text-[15px] font-extrabold text-[#1E2B22] tabular-nums">
                {user.skeletalMuscleKg} kg
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#667B6E]">체지방률</p>
              <p className="mt-1 text-[15px] font-extrabold text-[#1E2B22] tabular-nums">
                {user.bodyFatPct} %
              </p>
            </div>
          </div>
        </div>

        {/* Weekly plan & Recommended workout */}
        <div className="mt-3.5 grid grid-cols-2 gap-2.5">
          <div className="heori-card p-3.5">
            <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#1E2B22]">
              <Calendar className="w-4 h-4 text-[#1F7A4C]" />
              <span>주간 운동</span>
            </div>
            <p className="mt-2 text-[17px] font-extrabold text-[#1E2B22] tabular-nums">
              {completedCount} / {targetCount}회
            </p>
          </div>

          <div className="heori-card p-3.5">
            <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#1E2B22]">
              <Dumbbell className="w-4 h-4 text-[#1F7A4C]" />
              <span>추천 운동</span>
            </div>
            <p className="mt-2 text-[13px] font-bold text-[#1F7A4C] truncate flex items-center justify-between">
              <span className="truncate">{topWorkout?.title || '필라테스'} 외 2개</span>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </p>
          </div>
        </div>

        <div className="mt-auto pt-6">
          <button
            type="button"
            onClick={finishOnboarding}
            className="w-full h-13 rounded-full heori-cta text-[15px] font-bold flex items-center justify-center gap-1"
          >
            <span>맞춤 운동 시작하기</span>
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
