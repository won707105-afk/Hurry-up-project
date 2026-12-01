import React from 'react';
import { MobileHeader } from '../../components/CommonUI';
import { WorkoutDetailModal } from '../../components/WorkoutDetailModal';
import { WorkoutHistoryTab } from '../../components/workout/WorkoutHistoryTab';
import { WorkoutProgramTab } from '../../components/workout/WorkoutProgramTab';
import { WorkoutRecommendTab } from '../../components/workout/WorkoutRecommendTab';
import { useAppStore } from '../../hooks/useAppStore';

export const WorkoutPage: React.FC = () => {
  const {
    workoutSubTab,
    setWorkoutSubTab,
    selectedWorkoutId,
    setSelectedWorkoutId,
    setActiveTab,
  } = useAppStore();

  return (
    <div className="flex flex-col bg-[#F4FBF6] pb-6">
      <MobileHeader title="운동" showBack onBack={() => setActiveTab('home')} />

      <div className="px-4 space-y-4">
        {/* 3 Rounded Top Tabs matching mockup: 맞춤 추천 / 프로그램 / 운동 기록 */}
        <div className="grid grid-cols-3 p-1 rounded-full bg-[#E5F2E9] border border-[#D4E8DA]">
          {(
            [
              { id: 'recommend', label: '맞춤 추천' },
              { id: 'program', label: '프로그램' },
              { id: 'history', label: '운동 기록' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setWorkoutSubTab(t.id)}
              className={`min-h-[40px] rounded-full text-[12.5px] font-bold transition whitespace-nowrap ${
                workoutSubTab === t.id
                  ? 'bg-[#1F7A4C] text-white shadow-xs'
                  : 'text-[#5A7062]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {workoutSubTab === 'recommend' && (
          <WorkoutRecommendTab
            onNavigateToProgram={() => setWorkoutSubTab('program')}
            onSelectWorkoutDetail={(id) => setSelectedWorkoutId(id)}
          />
        )}

        {workoutSubTab === 'program' && (
          <WorkoutProgramTab
            onNavigateToRecommend={() => setWorkoutSubTab('recommend')}
          />
        )}

        {workoutSubTab === 'history' && <WorkoutHistoryTab />}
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
