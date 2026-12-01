import React, { useState } from 'react';
import { AlertTriangle, CalendarPlus, Check, Clock, Flame, Heart, Target, X } from 'lucide-react';
import { findWorkoutCatalogEntryById } from '../data/demoData';
import { useAppStore } from '../hooks/useAppStore';
import { WorkoutPhotoCard } from './workout/WorkoutPhotoCard';

interface WorkoutDetailModalProps {
  workoutId: string;
  onClose: () => void;
}

export const WorkoutDetailModal: React.FC<WorkoutDetailModalProps> = ({ workoutId, onClose }) => {
  const {
    state,
    recommendedWorkouts,
    assignWorkoutToNextEmptyDay,
    navigateToWorkoutMissionSetup,
    toggleBookmarkWorkout,
  } = useAppStore();

  const [addedFeedback, setAddedFeedback] = useState(false);

  const workout =
    recommendedWorkouts.find((w) => w.id === workoutId) ||
    findWorkoutCatalogEntryById(workoutId);
  if (!workout) return null;

  const isBookmarked = state.bookmarkedWorkouts.includes(workout.id);

  const handleBookMission = () => {
    navigateToWorkoutMissionSetup(workout.id);
    onClose();
  };

  const handleSelectWorkout = () => {
    assignWorkoutToNextEmptyDay(workout.id, workout.title, workout.durationMin);
    setAddedFeedback(true);
    setTimeout(() => {
      setAddedFeedback(false);
      onClose();
    }, 900);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-[460px] md:max-w-[468px] max-h-[85dvh] bg-white rounded-t-3xl sm:rounded-3xl overflow-y-auto p-5 shadow-2xl border border-[#DCEDE1]">
        <div className="flex items-center justify-between mb-4">
          <span className="text-xs font-bold text-[#1F7A4C]">
            {workout.category}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => toggleBookmarkWorkout(workout.id)}
              aria-label="관심 운동 저장"
              className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-rose-50 transition"
            >
              <Heart
                className={`w-5 h-5 ${
                  isBookmarked ? 'fill-rose-500 text-rose-500' : 'text-slate-400'
                }`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="w-10 h-10 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <WorkoutPhotoCard
          type={workout.thumbnailType}
          alt={workout.title}
          className="w-full aspect-[4/3]"
        />

        <div className="mt-4">
          <h3 className="text-[20px] font-extrabold text-[#1E2B22]">{workout.title}</h3>
          <p className="text-[13px] font-medium text-[#5A7062] mt-0.5">{workout.subtitle}</p>
        </div>

        <div className="mt-3 flex items-center gap-3 text-xs font-semibold text-[#3C5446]">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F4FAF6] border border-[#DCEEE1]">
            <Flame className="w-3.5 h-3.5 text-[#1F7A4C]" />
            강도: {workout.intensity}
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F4FAF6] border border-[#DCEEE1] tabular-nums">
            <Clock className="w-3.5 h-3.5 text-[#1F7A4C]" />
            {workout.durationMin}분
          </span>
        </div>

        <div className="mt-4 space-y-3 text-[13px]">
          <div className="p-3.5 rounded-2xl bg-[#F4FBF6] border border-[#DCEEE1]">
            <p className="font-bold text-[#1F7A4C] mb-1">추천 이유</p>
            <p className="text-[#2D4034] leading-relaxed">
              {workout.recommendationReason || `${workout.improveTags.join(', ')} 개선에 효과적입니다.`}
            </p>
          </div>

          <div>
            <p className="font-bold text-[#1E2B22] mb-1">운동 설명</p>
            <p className="text-[#4D6155] leading-relaxed">{workout.description}</p>
          </div>

          <div>
            <p className="font-bold text-[#1E2B22] mb-1.5 flex items-center gap-1.5">
              <Target className="w-4 h-4 text-[#1F7A4C]" />
              <span>주요 운동 부위</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {workout.targetBodyParts.map((part) => (
                <span
                  key={part}
                  className="px-2.5 py-1 rounded-lg bg-[#EEF7F1] text-[#1F7A4C] text-xs font-semibold"
                >
                  {part}
                </span>
              ))}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200/80">
            <p className="font-bold text-amber-900 mb-1 flex items-center gap-1.5 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>주의 사항</span>
            </p>
            <ul className="list-disc pl-4 space-y-1 text-xs text-amber-800">
              {workout.cautions.map((c, idx) => (
                <li key={idx}>{c}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-5 space-y-2">
          <button
            type="button"
            onClick={handleBookMission}
            className="w-full h-12 rounded-full heori-cta text-sm font-bold flex items-center justify-center gap-1.5"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>이 운동으로 2주 약속 잡기</span>
          </button>

          <button
            type="button"
            onClick={handleSelectWorkout}
            className="w-full h-10 rounded-full border border-[#CBE0D2] text-[#1F7A4C] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#F3FBF5]"
          >
            {addedFeedback ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>주간 목록에 추가되었어요!</span>
              </>
            ) : (
              <span>기존 주간 목록에 간단히 추가하기</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
