import React from 'react';
import { ChevronRight } from 'lucide-react';
import { MobileHeader } from '../../components/CommonUI';
import { ExerciseThumbnail } from '../../components/ExerciseThumbnail';
import { GuidanceBanner } from '../../components/GuidanceBanner';
import { WorkoutDetailModal } from '../../components/WorkoutDetailModal';
import { useAppStore } from '../../hooks/useAppStore';

export const WorkoutRecommendScreen: React.FC = () => {
  const {
    state,
    latestPosture,
    recommendedWorkouts,
    selectedWorkoutId,
    setSelectedWorkoutId,
    setOnboardingStep,
  } = useAppStore();

  const top3 = recommendedWorkouts.slice(0, 3);
  const postureLabel =
    latestPosture?.overallScore !== null && latestPosture?.overallScore !== undefined
      ? `${latestPosture.overallScore}점`
      : '자세 분석';
  const fitnessLabel =
    state.fitnessResult.totalScore !== null ? `${state.fitnessResult.totalScore}점` : '설문 분석';

  return (
    <div className="min-h-dvh flex flex-col bg-[#F4FBF6] pb-6">
      <MobileHeader
        title="맞춤 운동 추천"
        showBack
        onBack={() => setOnboardingStep('fitness_result')}
      />

      <div className="px-4 space-y-3.5 flex-1 flex flex-col">
        {/* Unified Top Guidance Banner */}
        <GuidanceBanner
          title="나에게 맞는 운동을 찾아봤어요!"
          description={`자세 ${postureLabel} · 체력 ${fitnessLabel} 결과를 반영했어요.`}
        />

        {/* TOP 3 Workout Cards */}
        <div className="space-y-2.5">
          {top3.map((workout, idx) => (
            <button
              key={workout.id}
              type="button"
              onClick={() => setSelectedWorkoutId(workout.id)}
              className="w-full heori-card p-3.5 flex items-center gap-3 text-left hover:bg-[#FAFDFB] active:scale-[0.99] transition"
            >
              <div className="relative shrink-0">
                <ExerciseThumbnail
                  type={workout.thumbnailType}
                  className="w-[72px] h-[54px] min-[375px]:w-[76px] min-[375px]:h-[57px]"
                />
                <span className="absolute top-1 left-1 w-5 h-5 rounded-full bg-[#1F7A4C] text-white text-[10.5px] font-semibold flex items-center justify-center shadow-xs">
                  {idx + 1}
                </span>
              </div>

              <div className="flex-1 min-w-0 text-left">
                <p className="text-[15px] font-semibold text-[#1E2B22] leading-[1.4] line-clamp-2 break-keep">
                  {workout.title}
                </p>
                <p className="text-[12.5px] font-normal text-[#5A7062] leading-[1.45] mt-[5px] break-keep">
                  {workout.subtitle}
                </p>
              </div>

              <ChevronRight className="w-4.5 h-4.5 text-[#91A498] shrink-0" />
            </button>
          ))}
        </div>

        <p className="text-[12px] font-normal text-[#667B6E] text-center px-2">
          카드를 누르면 추천 이유와 주의 사항을 자세히 확인할 수 있어요.
        </p>

        <div className="mt-auto pt-2">
          <button
            type="button"
            onClick={() => setOnboardingStep('onboarding_done')}
            className="w-full h-13 rounded-full heori-cta text-[15px] font-bold flex items-center justify-center gap-1"
          >
            <span>맞춤 운동 시작하기</span>
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {selectedWorkoutId && (
        <WorkoutDetailModal
          workoutId={selectedWorkoutId}
          onClose={() => setSelectedWorkoutId(null)}
        />
      )}
    </div>
  );
};
