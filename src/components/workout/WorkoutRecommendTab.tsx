import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { resolveSportOption, WORKOUT_CATALOG } from '../../data/demoData';
import { useAppStore } from '../../hooks/useAppStore';
import {
  CustomWorkout,
  MissionWeekdaySchedule,
  WorkoutIntensity,
} from '../../types';
import {
  addDaysSeoul,
  getSeoulTodayStr,
  MONDAY_FIRST_WEEKDAYS,
  parseSeoulDateTimeMs,
  WEEKDAY_LABELS_KO,
} from '../../utils/seoulTime';
import { Mascot } from '../Mascot';
import { WorkoutPhotoCard } from './WorkoutPhotoCard';
import {
  PickerFilterTab,
  SelectedSportResult,
  WorkoutSportPickerModal,
} from './WorkoutSportPickerModal';

interface WorkoutRecommendTabProps {
  onNavigateToProgram: () => void;
  onSelectWorkoutDetail: (workoutId: string) => void;
}

function getDefaultWeekdaysForFrequency(freq: string): number[] {
  if (freq === '주 1~2회') return [1, 4];
  if (freq === '주 5회+') return [1, 2, 3, 4, 5];
  return [1, 3, 5];
}

export const WorkoutRecommendTab: React.FC<WorkoutRecommendTabProps> = ({
  onNavigateToProgram,
  onSelectWorkoutDetail,
}) => {
  const {
    state,
    adaptiveRecommendation,
    activeMission,
    missionMetrics,
    preselectedMissionWorkoutId,
    setPreselectedMissionWorkoutId,
    createWorkoutMission,
  } = useAppStore();

  const top3 = useMemo(() => adaptiveRecommendation.workouts.slice(0, 3), [adaptiveRecommendation.workouts]);
  const [selectedWorkoutId, setSelectedWorkoutId] = useState<string>(
    () => preselectedMissionWorkoutId || top3[0]?.id || WORKOUT_CATALOG[0].id
  );

  // 2주 플랜 설정 state
  const [startDateStr, setStartDateStr] = useState<string>(() => getSeoulTodayStr());
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>(() =>
    getDefaultWeekdaysForFrequency(state.user.weeklyFrequency)
  );
  const [weekdayConfigs, setWeekdayConfigs] = useState<Record<number, MissionWeekdaySchedule>>({});
  const [setupError, setSetupError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Sport picker modal state
  const [pickerState, setPickerState] = useState<{
    open: boolean;
    targetWeekday: number | 'all';
    initialFilter: PickerFilterTab;
    currentWorkoutId?: string;
  }>({ open: false, targetWeekday: 'all', initialFilter: '전체' });

  const selectedWorkout = useMemo(
    () =>
      top3.find((w) => w.id === selectedWorkoutId) ||
      adaptiveRecommendation.workouts.find((w) => w.id === selectedWorkoutId) ||
      top3[0] ||
      adaptiveRecommendation.workouts[0],
    [top3, adaptiveRecommendation.workouts, selectedWorkoutId]
  );

  // Sync preselected workout from detail modal if present
  useEffect(() => {
    if (!preselectedMissionWorkoutId) return;
    const match = adaptiveRecommendation.workouts.find((w) => w.id === preselectedMissionWorkoutId);
    if (match) {
      setSelectedWorkoutId(match.id);
      setWeekdayConfigs((prev) => {
        const next = { ...prev };
        for (const wd of [0, 1, 2, 3, 4, 5, 6]) {
          next[wd] = {
            weekday: wd,
            workoutId: match.id,
            workoutTitle: match.title,
            startTime: prev[wd]?.startTime || '19:00',
            durationMin: match.recommendedDurationMin || match.durationMin,
            intensity: match.recommendedIntensity || match.intensity,
          };
        }
        return next;
      });
    }
    setPreselectedMissionWorkoutId(null);
  }, [preselectedMissionWorkoutId, adaptiveRecommendation.workouts, setPreselectedMissionWorkoutId]);

  const resolvedWeekdayConfigs = useMemo(() => {
    const fallback = selectedWorkout;
    const out: Record<number, MissionWeekdaySchedule> = {};
    for (const wd of [0, 1, 2, 3, 4, 5, 6]) {
      const existing = weekdayConfigs[wd];
      if (existing) {
        const resolved = resolveSportOption(
          existing.workoutId,
          state.customWorkouts,
          existing.workoutTitle
        );
        out[wd] = {
          ...existing,
          workoutTitle: resolved.title,
        };
      } else {
        out[wd] = {
          weekday: wd,
          workoutId: fallback.id,
          workoutTitle: fallback.title,
          startTime: '19:00',
          durationMin: fallback.recommendedDurationMin || fallback.durationMin,
          intensity: fallback.recommendedIntensity || fallback.intensity,
        };
      }
    }
    return out;
  }, [weekdayConfigs, selectedWorkout, state.customWorkouts]);

  // Active Mission Lock View (2주 프로그램 진행 중)
  if (activeMission && missionMetrics) {
    const todayStr = getSeoulTodayStr();
    const diffDays = Math.max(
      0,
      Math.round(
        (parseSeoulDateTimeMs(activeMission.endDateStr, '00:00') -
          parseSeoulDateTimeMs(todayStr, '00:00')) /
          (24 * 60 * 60 * 1000)
      ) + 1
    );

    return (
      <div className="space-y-3.5">
        <div className="heori-card p-6 text-center space-y-4">
          <div className="flex justify-center">
            <Mascot size="md" mood="happy" />
          </div>

          <div className="space-y-1.5">
            <span className="inline-block px-3 py-1 rounded-full bg-[#E5F6EA] text-[#1F7A4C] text-xs font-extrabold">
              2주 운동 미션 중...
            </span>
            <h3 className="text-[19px] font-extrabold text-[#1E2B22]">
              현재 2주 운동 프로그램을 진행하고 있어요!
            </h3>
            <p className="text-[12.5px] text-[#5A7062] leading-relaxed break-keep">
              진행 중인 약속이 끝나면 새로운 맞춤 추천과 다음 2주 플랜을 바로 설정할 수 있어요.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-left">
            <div className="p-3.5 rounded-2xl bg-[#F4FBF6] border border-[#DCEEE1]">
              <p className="text-[11px] font-bold text-[#5A7062]">현재 달성률</p>
              <p className="text-[22px] font-extrabold text-[#1F7A4C] tabular-nums leading-tight mt-0.5">
                {missionMetrics.originalAchievementPct}%
              </p>
              <p className="text-[11px] font-semibold text-[#5A7062] mt-0.5 tabular-nums">
                {missionMetrics.completedCount} / {missionMetrics.originalTargetCount}회 달성
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#F4FBF6] border border-[#DCEEE1]">
              <p className="text-[11px] font-bold text-[#5A7062]">남은 기간</p>
              <p className="text-[22px] font-extrabold text-[#1E2B22] tabular-nums leading-tight mt-0.5">
                {diffDays}일
              </p>
              <p className="text-[11px] font-semibold text-[#5A7062] mt-0.5 tabular-nums">
                ~ {activeMission.endDateStr}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onNavigateToProgram}
            className="w-full min-h-[48px] rounded-full heori-cta text-sm font-extrabold"
          >
            내 프로그램 확인하기
          </button>
        </div>
      </div>
    );
  }

  const toggleWeekday = (wd: number) => {
    setSelectedWeekdays((prev) =>
      prev.includes(wd) ? prev.filter((d) => d !== wd) : [...prev, wd]
    );
  };

  const updateWeekdayField = (wd: number, patch: Partial<MissionWeekdaySchedule>) => {
    setWeekdayConfigs((prev) => {
      const base = prev[wd] || resolvedWeekdayConfigs[wd];
      return { ...prev, [wd]: { ...base, ...patch } };
    });
  };

  const applySelectedWorkoutToAll = (workoutId: string) => {
    const target =
      adaptiveRecommendation.workouts.find((w) => w.id === workoutId) || selectedWorkout;
    setWeekdayConfigs((prev) => {
      const next = { ...prev };
      for (const wd of [0, 1, 2, 3, 4, 5, 6]) {
        const cur = prev[wd] || resolvedWeekdayConfigs[wd];
        next[wd] = {
          ...cur,
          workoutId: target.id,
          workoutTitle: target.title,
          durationMin: target.recommendedDurationMin || target.durationMin,
          intensity: target.recommendedIntensity || target.intensity,
        };
      }
      return next;
    });
  };

  const handleSelectTopWorkout = (workoutId: string) => {
    setSelectedWorkoutId(workoutId);
    applySelectedWorkoutToAll(workoutId);
  };

  const handlePickerSelect = (sport: SelectedSportResult) => {
    if (pickerState.targetWeekday === 'all') {
      setWeekdayConfigs((prev) => {
        const next = { ...prev };
        for (const wd of [0, 1, 2, 3, 4, 5, 6]) {
          const cur = prev[wd] || resolvedWeekdayConfigs[wd];
          next[wd] = {
            ...cur,
            workoutId: sport.id,
            workoutTitle: sport.title,
            durationMin: sport.defaultDurationMin,
            intensity: sport.defaultIntensity,
          };
        }
        return next;
      });
      return;
    }

    updateWeekdayField(pickerState.targetWeekday, {
      workoutId: sport.id,
      workoutTitle: sport.title,
      durationMin: sport.defaultDurationMin,
      intensity: sport.defaultIntensity,
    });
  };

  const handleCustomWorkoutUpdated = (updated: CustomWorkout) => {
    setWeekdayConfigs((prev) => {
      const next = { ...prev };
      for (const wd of [0, 1, 2, 3, 4, 5, 6]) {
        if (next[wd]?.workoutId === updated.id) {
          next[wd] = {
            ...next[wd],
            workoutTitle: updated.title,
          };
        }
      }
      return next;
    });
  };

  const handleCustomWorkoutDeleted = (deletedId: string) => {
    setWeekdayConfigs((prev) => {
      const next = { ...prev };
      for (const wd of [0, 1, 2, 3, 4, 5, 6]) {
        if (next[wd]?.workoutId === deletedId) {
          next[wd] = {
            ...next[wd],
            workoutId: selectedWorkout.id,
            workoutTitle: selectedWorkout.title,
            durationMin: selectedWorkout.recommendedDurationMin || selectedWorkout.durationMin,
            intensity: selectedWorkout.recommendedIntensity || selectedWorkout.intensity,
          };
        }
      }
      return next;
    });
  };

  const orderedSelectedWeekdays = MONDAY_FIRST_WEEKDAYS.filter((wd) =>
    selectedWeekdays.includes(wd)
  );
  const previewEndDate = addDaysSeoul(startDateStr || getSeoulTodayStr(), 13);
  const totalTwoWeekTarget = selectedWeekdays.length * 2;

  const handleCreateMission = async () => {
    setSetupError(null);
    if (orderedSelectedWeekdays.length === 0) {
      setSetupError('일주일에 최소 1개 이상의 운동 요일을 선택해주세요.');
      return;
    }

    setSaving(true);
    try {
      const configs = orderedSelectedWeekdays.map((wd) => resolvedWeekdayConfigs[wd]);
      const uniqueTitles = Array.from(new Set(configs.map((c) => c.workoutTitle)));
      const missionTitle =
        uniqueTitles.length === 1
          ? `2주 ${uniqueTitles[0]} 프로그램`
          : '2주 맞춤 운동 프로그램';

      const res = await createWorkoutMission({
        title: missionTitle,
        startDateStr: startDateStr || getSeoulTodayStr(),
        weekdayConfigs: configs,
      });
      if (!res.saved) {
        setSetupError(res.error || '2주 플랜을 저장하지 못했습니다.');
        return;
      }
      onNavigateToProgram();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* 1. 맞춤 추천 생활체육 카드 (종목명, 대표 이미지, 추천 이유 한 문장, 권장 강도/시간/횟수) */}
      <div className="heori-card p-4 space-y-3">
        <div>
          <label className="block text-xs font-extrabold text-[#1E2B22] mb-1.5">
            맞춤 추천 운동 선택
          </label>
          <select
            value={selectedWorkout.id}
            onChange={(e) => handleSelectTopWorkout(e.target.value)}
            className="w-full h-11 px-3 rounded-xl border border-[#CFE3D5] bg-[#FAFDFB] text-sm font-bold text-[#1E2B22]"
          >
            {top3.map((w) => (
              <option key={w.id} value={w.id}>
                {w.title}
              </option>
            ))}
          </select>
        </div>

        <WorkoutPhotoCard
          type={selectedWorkout.thumbnailType}
          alt={selectedWorkout.title}
          className="w-full aspect-[4/3]"
        />

        <div className="space-y-1.5">
          <h3 className="text-[19px] font-extrabold text-[#1E2B22]">
            {selectedWorkout.title}
          </h3>

          <p className="text-[13px] font-medium text-[#2D4034] leading-snug break-keep">
            {selectedWorkout.recommendationReason}
          </p>

          <p className="text-[12.5px] font-semibold text-[#5A7062] tabular-nums">
            권장 강도 {selectedWorkout.recommendedIntensity} · 권장 주간{' '}
            {selectedWorkout.recommendedFrequency} · 권장 시간{' '}
            {selectedWorkout.recommendedDurationMin}분
          </p>
        </div>

        {adaptiveRecommendation.postureVerificationNote && (
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-900">
            ※ {adaptiveRecommendation.postureVerificationNote}
          </div>
        )}

        <button
          type="button"
          onClick={() => onSelectWorkoutDetail(selectedWorkout.id)}
          className="w-full min-h-[44px] rounded-xl border border-[#CFE3D5] text-xs font-bold text-[#3B5243] hover:bg-[#F3FBF5] transition"
        >
          운동 상세 보기
        </button>
      </div>

      {/* 2. 2주 플랜 설정 */}
      <div className="heori-card p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[16px] font-extrabold text-[#1E2B22]">2주 플랜 설정</h3>
          <span className="text-[11.5px] font-extrabold text-[#1F7A4C] tabular-nums">
            주 {selectedWeekdays.length}회 · 총 {totalTwoWeekTarget}회
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-bold text-[#3B5243] mb-1">
              운동 시작일
            </label>
            <input
              type="date"
              value={startDateStr}
              onChange={(e) => setStartDateStr(e.target.value)}
              className="w-full h-11 px-2.5 rounded-xl border border-[#CFE3D5] bg-white text-xs font-bold tabular-nums"
            />
          </div>
          <div className="flex flex-col justify-end">
            <div className="h-11 px-3 rounded-xl bg-[#F4FBF6] border border-[#DCEEE1] flex flex-col justify-center">
              <span className="text-[10px] font-bold text-[#5A7062]">미션 기간 (14일)</span>
              <span className="text-[11.5px] font-extrabold text-[#1F7A4C] tabular-nums">
                ~ {previewEndDate}
              </span>
            </div>
          </div>
        </div>

        {/* 요일 선택 */}
        <div>
          <p className="text-xs font-bold text-[#3B5243] mb-2">운동 요일</p>
          <div className="grid grid-cols-7 gap-1.5">
            {MONDAY_FIRST_WEEKDAYS.map((wd) => {
              const active = selectedWeekdays.includes(wd);
              return (
                <button
                  key={wd}
                  type="button"
                  onClick={() => toggleWeekday(wd)}
                  className={`h-11 rounded-full text-xs font-extrabold border transition ${
                    active
                      ? 'bg-[#1F7A4C] text-white border-[#1F7A4C] shadow-xs'
                      : 'bg-[#F4FBF6] text-[#5A7062] border-[#DCEEE1]'
                  }`}
                >
                  {WEEKDAY_LABELS_KO[wd]}
                </button>
              );
            })}
          </div>
        </div>

        {/* 요일별 다른 운동·시간·강도 설정 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <p className="text-xs font-bold text-[#3B5243]">요일별 세부 일정</p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setPickerState({
                    open: true,
                    targetWeekday: 'all',
                    initialFilter: '나의 운동',
                  })
                }
                className="min-h-[32px] text-[11px] font-bold text-[#1F7A4C] inline-flex items-center gap-0.5 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>나의 운동</span>
              </button>
              <button
                type="button"
                onClick={() => applySelectedWorkoutToAll(selectedWorkout.id)}
                className="min-h-[32px] text-[11px] font-bold text-[#5A7062] underline"
              >
                추천 운동으로 맞추기
              </button>
            </div>
          </div>

          {orderedSelectedWeekdays.map((wd) => {
            const cfg = resolvedWeekdayConfigs[wd];
            const resolved = resolveSportOption(
              cfg.workoutId,
              state.customWorkouts,
              cfg.workoutTitle
            );
            return (
              <div
                key={wd}
                className="p-3 rounded-2xl bg-[#FAFDFB] border border-[#E2EFE6] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-extrabold text-[#1F7A4C]">
                    {WEEKDAY_LABELS_KO[wd]}요일
                  </span>
                  <select
                    aria-label={`${WEEKDAY_LABELS_KO[wd]}요일 목표 강도`}
                    value={cfg.intensity}
                    onChange={(e) =>
                      updateWeekdayField(wd, {
                        intensity: e.target.value as WorkoutIntensity,
                      })
                    }
                    className="h-9 px-2.5 rounded-lg border border-[#CFE3D5] bg-white text-[11px] font-bold text-[#3B5243]"
                  >
                    <option value="초급">초급</option>
                    <option value="중급">중급</option>
                    <option value="고급">고급</option>
                  </select>
                </div>

                <button
                  type="button"
                  aria-label={`${WEEKDAY_LABELS_KO[wd]}요일 운동 종목 선택`}
                  onClick={() =>
                    setPickerState({
                      open: true,
                      targetWeekday: wd,
                      initialFilter: resolved.isCustom ? '나의 운동' : '전체',
                      currentWorkoutId: cfg.workoutId,
                    })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#CFE3D5] bg-white flex items-center justify-between gap-2 text-left hover:bg-[#F4FBF6] transition"
                >
                  <span className="text-xs font-extrabold text-[#1E2B22] truncate">
                    {cfg.workoutTitle}
                  </span>
                  <span className="flex items-center gap-1 shrink-0 text-[11px] font-semibold text-[#5A7062]">
                    <span>{resolved.category}</span>
                    <ChevronDown className="w-4 h-4 text-[#6E8477]" />
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    aria-label={`${WEEKDAY_LABELS_KO[wd]}요일 시작 시간`}
                    type="time"
                    value={cfg.startTime}
                    onChange={(e) => updateWeekdayField(wd, { startTime: e.target.value })}
                    className="h-10 px-2.5 rounded-xl border border-[#CFE3D5] bg-white text-xs font-bold tabular-nums"
                  />
                  <select
                    aria-label={`${WEEKDAY_LABELS_KO[wd]}요일 목표 운동 시간`}
                    value={cfg.durationMin}
                    onChange={(e) =>
                      updateWeekdayField(wd, { durationMin: Number(e.target.value) })
                    }
                    className="h-10 px-2.5 rounded-xl border border-[#CFE3D5] bg-white text-xs font-bold tabular-nums"
                  >
                    {[10, 15, 20, 25, 30, 40, 45, 50, 60].map((min) => (
                      <option key={min} value={min}>
                        {min}분
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>

        {/* Mascot Quote + Submit CTA */}
        <div className="p-3 rounded-2xl bg-[#F4FBF6] border border-[#DCEEE1] flex items-center gap-3">
          <Mascot size="xs" mood="curious" />
          <p className="text-[13px] font-extrabold text-[#1E2B22] break-keep">
            "우리 일주일에 몇 번 볼까요?"
          </p>
        </div>

        {setupError && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
            {setupError}
          </div>
        )}

        <button
          type="button"
          disabled={saving}
          onClick={handleCreateMission}
          className="w-full min-h-[48px] rounded-full heori-cta text-sm font-extrabold disabled:opacity-60"
        >
          {saving ? '2주 플랜 저장 중...' : '우리 약속하는 거예요 ♡'}
        </button>
      </div>

      {/* 카테고리·검색·나의 운동 선택 모달 */}
      <WorkoutSportPickerModal
        isOpen={pickerState.open}
        selectedWorkoutId={pickerState.currentWorkoutId}
        initialFilter={pickerState.initialFilter}
        title={
          pickerState.targetWeekday === 'all'
            ? '나의 운동 관리 및 전체 적용'
            : `${WEEKDAY_LABELS_KO[pickerState.targetWeekday]}요일 운동 종목 선택`
        }
        onClose={() => setPickerState((prev) => ({ ...prev, open: false }))}
        onSelect={handlePickerSelect}
        onUpdatedCustomWorkout={handleCustomWorkoutUpdated}
        onDeletedCustomWorkout={handleCustomWorkoutDeleted}
      />
    </div>
  );
};
