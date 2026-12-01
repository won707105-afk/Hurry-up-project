import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { ENJOYMENT_TO_SATISFACTION_SCORE } from '../../config/workoutRecommendationConfig';
import { resolveSportOption } from '../../data/demoData';
import { useAppStore } from '../../hooks/useAppStore';
import { getSessionElapsedMinutes } from '../../services/workoutMissionService';
import {
  CustomWorkout,
  DiscomfortArea,
  DiscomfortSeverity,
  EnjoymentRating,
  MissionSession,
  RelativeIntensityRating,
  ReparticipationChoice,
} from '../../types';
import { WorkoutSportPickerModal } from './WorkoutSportPickerModal';

const RELATIVE_INTENSITY_OPTIONS: RelativeIntensityRating[] = [
  '평소보다 쉬웠어요',
  '평소와 비슷했어요',
  '평소보다 힘들었어요',
  '처음 하는 운동이에요',
];

const PAIN_PART_OPTIONS: Exclude<DiscomfortArea, '없음' | '목/어깨'>[] = [
  '목',
  '어깨',
  '허리',
  '골반',
  '무릎',
  '발목',
  '기타',
];

const PAIN_SEVERITY_OPTIONS: DiscomfortSeverity[] = ['약함', '보통', '심함'];

const ENJOYMENT_OPTIONS: EnjoymentRating[] = [
  '완전 재밌어요',
  '나쁘지 않았어요',
  '그냥 그래요',
  '좀 지루해요',
  '다시 하고 싶지 않아요',
];

const REPARTICIPATION_OPTIONS: ReparticipationChoice[] = [
  '또 하고 싶어요',
  '다른 운동을 해보고 싶어요',
];

export interface WorkoutReviewSubmitPayload {
  actualWorkoutId: string;
  actualWorkoutTitle: string;
  actualDurationMin?: number;
  rpe?: number;
  relativeIntensity?: RelativeIntensityRating;
  satisfaction?: number;
  enjoymentRating?: EnjoymentRating;
  hasDiscomfort?: boolean;
  discomfortAreas?: DiscomfortArea[];
  discomfortSeverity?: DiscomfortSeverity;
  reparticipationIntent?: boolean;
  reparticipationPreference?: ReparticipationChoice;
}

interface WorkoutReviewModalProps {
  isOpen: boolean;
  mode: 'promised' | 'extra';
  dateStr: string;
  plannedSession?: MissionSession | null;
  defaultWorkoutId?: string;
  onClose: () => void;
  onSubmit: (
    payload: WorkoutReviewSubmitPayload
  ) => Promise<{ saved: boolean; error?: string; alreadyCompleted?: boolean }>;
}

export const WorkoutReviewModal: React.FC<WorkoutReviewModalProps> = ({
  isOpen,
  mode,
  dateStr,
  plannedSession,
  defaultWorkoutId,
  onClose,
  onSubmit,
}) => {
  const { state } = useAppStore();
  const initialWorkoutId =
    plannedSession?.workoutId || defaultWorkoutId || 'pilates';
  const initialWorkoutObj = resolveSportOption(
    initialWorkoutId,
    state.customWorkouts,
    plannedSession?.workoutTitle
  );

  const [workoutId, setWorkoutId] = useState<string>(initialWorkoutObj.id);
  const [workoutTitle, setWorkoutTitle] = useState<string>(initialWorkoutObj.title);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [durationMin, setDurationMin] = useState<number>(
    plannedSession
      ? plannedSession.status === 'in_progress'
        ? getSessionElapsedMinutes(plannedSession)
        : plannedSession.durationMin
      : initialWorkoutObj.defaultDurationMin
  );
  const [rpe, setRpe] = useState<number | undefined>(undefined);
  const [relativeIntensity, setRelativeIntensity] = useState<
    RelativeIntensityRating | undefined
  >(undefined);
  const [painChoice, setPainChoice] = useState<'none' | 'yes' | undefined>(undefined);
  const [painAreas, setPainAreas] = useState<DiscomfortArea[]>([]);
  const [painSeverity, setPainSeverity] = useState<DiscomfortSeverity | undefined>(undefined);
  const [enjoymentRating, setEnjoymentRating] = useState<EnjoymentRating | undefined>(
    undefined
  );
  const [reparticipationChoice, setReparticipationChoice] = useState<
    ReparticipationChoice | undefined
  >(undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const wId = plannedSession?.workoutId || defaultWorkoutId || 'pilates';
    const wObj = resolveSportOption(
      wId,
      state.customWorkouts,
      plannedSession?.workoutTitle
    );
    setWorkoutId(wObj.id);
    setWorkoutTitle(wObj.title);
    setPickerOpen(false);
    setDurationMin(
      plannedSession
        ? plannedSession.status === 'in_progress'
          ? getSessionElapsedMinutes(plannedSession)
          : plannedSession.durationMin
        : wObj.defaultDurationMin
    );
    setRpe(undefined);
    setRelativeIntensity(undefined);
    setPainChoice(undefined);
    setPainAreas([]);
    setPainSeverity(undefined);
    setEnjoymentRating(undefined);
    setReparticipationChoice(undefined);
    setError(null);
  }, [isOpen, plannedSession, defaultWorkoutId, dateStr, mode, state.customWorkouts]);

  if (!isOpen) return null;

  const resolvedSelected = resolveSportOption(
    workoutId,
    state.customWorkouts,
    workoutTitle
  );

  const togglePainArea = (area: DiscomfortArea) => {
    setPainAreas((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area]
    );
  };

  const handleSave = async () => {
    if (painChoice === 'yes' && painAreas.length === 0) {
      setError('불편했던 부위를 최소 1곳 선택해주세요.');
      return;
    }

    setSaving(true);
    setError(null);

    const safeDuration =
      Number.isFinite(durationMin) && durationMin > 0
        ? Math.min(600, Math.round(durationMin))
        : undefined;

    const payload: WorkoutReviewSubmitPayload = {
      actualWorkoutId: resolvedSelected.id,
      actualWorkoutTitle: resolvedSelected.title,
      ...(typeof safeDuration === 'number' ? { actualDurationMin: safeDuration } : {}),
      ...(typeof rpe === 'number' ? { rpe } : {}),
      ...(relativeIntensity ? { relativeIntensity } : {}),
      ...(enjoymentRating
        ? {
            enjoymentRating,
            satisfaction: ENJOYMENT_TO_SATISFACTION_SCORE[enjoymentRating],
          }
        : {}),
      ...(painChoice === 'none'
        ? { hasDiscomfort: false }
        : painChoice === 'yes'
        ? {
            hasDiscomfort: true,
            discomfortAreas: painAreas,
            ...(painSeverity ? { discomfortSeverity: painSeverity } : {}),
          }
        : {}),
      ...(reparticipationChoice
        ? {
            reparticipationPreference: reparticipationChoice,
            reparticipationIntent: reparticipationChoice === '또 하고 싶어요',
          }
        : {}),
    };

    const res = await onSubmit(payload);
    setSaving(false);
    if (!res.saved) {
      setError(res.error || '운동 기록 저장에 실패했습니다.');
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-[460px] md:max-w-[468px] max-h-[85dvh] bg-white rounded-t-3xl sm:rounded-3xl overflow-y-auto p-5 shadow-2xl border border-[#D4E6DA] space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#E5F6EA] text-[#1F7A4C] text-[11px] font-bold mb-1">
              {mode === 'extra' ? '추가 운동 기록' : '약속 완료 간단 리뷰'} · {dateStr}
            </span>
            <h3 className="text-[17px] font-extrabold text-[#1E2B22]">
              오늘 운동은 어땠나요?
            </h3>
            <p className="text-[11.5px] text-[#5A7062] mt-0.5">
              원하는 항목만 가볍게 체크해도 저장돼요 (선택 항목 건너뛰기 가능).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 1. 실제 수행한 운동 종목 */}
        <div>
          <label className="block text-xs font-extrabold text-[#1E2B22] mb-1.5">
            1. 실제 수행한 운동
          </label>
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-[#CFE3D5] bg-white flex items-center justify-between gap-2 text-left hover:bg-[#F4FBF6] transition"
          >
            <span className="text-sm font-bold text-[#1E2B22] truncate">
              {resolvedSelected.title}
            </span>
            <span className="flex items-center gap-1 shrink-0 text-[11.5px] font-semibold text-[#5A7062]">
              <span>{resolvedSelected.category}</span>
              <ChevronDown className="w-4 h-4 text-[#6E8477]" />
            </span>
          </button>
        </div>

        {/* 2. 실제 운동 시간 (분) */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-extrabold text-[#1E2B22]">
              2. 실제 운동 시간 (분)
            </label>
            {plannedSession?.status === 'in_progress' && plannedSession.startedAt && (
              <span className="text-[11px] font-bold text-[#1F7A4C]">
                타이머 경과 자동 반영
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={600}
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value))}
              className="w-24 h-11 px-3 rounded-xl border border-[#CFE3D5] text-sm font-extrabold text-center tabular-nums"
            />
            <span className="text-xs font-bold text-[#5A7062]">분</span>
            <div className="flex gap-1.5 ml-auto">
              {[15, 30, 45, 60].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDurationMin(preset)}
                  className={`px-2.5 h-9 rounded-lg text-[11px] font-bold border transition ${
                    durationMin === preset
                      ? 'bg-[#1F7A4C] text-white border-[#1F7A4C]'
                      : 'bg-[#FAFDFB] text-[#5A7062] border-[#DCEEE1]'
                  }`}
                >
                  {preset}분
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 3. 자각 운동 강도 (RPE 0~10, 건너뛰기 가능) */}
        <div className="p-3 rounded-2xl bg-[#FAFDFB] border border-[#E2EFE6] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#1E2B22]">
              3. 운동 강도 자각도 (RPE 0~10)
            </span>
            {typeof rpe === 'number' ? (
              <button
                type="button"
                onClick={() => setRpe(undefined)}
                className="text-[11px] font-bold text-[#5A7062] underline"
              >
                건너뛰기 ({rpe}/10)
              </button>
            ) : (
              <span className="text-[11px] font-semibold text-[#6E8477]">미선택</span>
            )}
          </div>
          <input
            type="range"
            min={0}
            max={10}
            step={1}
            value={typeof rpe === 'number' ? rpe : 5}
            onChange={(e) => setRpe(Number(e.target.value))}
            className="w-full accent-[#1F7A4C]"
          />
          <div className="flex justify-between text-[10px] font-semibold text-[#5A7062]">
            <span>0 전혀 힘들지 않음</span>
            <span>5 다소 힘듦</span>
            <span>10 최대 노력</span>
          </div>
        </div>

        {/* 4. 체감 상대 강도 (선택) */}
        <div>
          <p className="text-xs font-extrabold text-[#1E2B22] mb-1.5">
            4. 체감 상대 강도 (선택)
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {RELATIVE_INTENSITY_OPTIONS.map((opt) => {
              const active = relativeIntensity === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setRelativeIntensity(active ? undefined : opt)}
                  className={`min-h-[40px] px-2.5 py-1.5 rounded-xl text-[11.5px] font-bold border transition ${
                    active
                      ? 'bg-[#1F7A4C] text-white border-[#1F7A4C]'
                      : 'bg-[#FAFDFB] text-[#3B5243] border-[#DCEEE1]'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>

        {/* 5. 통증 / 불편감 유무 (있음 선택 시에만 부위·정도 표시) */}
        <div className="space-y-2">
          <p className="text-xs font-extrabold text-[#1E2B22]">
            5. 통증 또는 불편감 (선택)
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                if (painChoice === 'none') {
                  setPainChoice(undefined);
                } else {
                  setPainChoice('none');
                  setPainAreas([]);
                  setPainSeverity(undefined);
                }
              }}
              className={`min-h-[42px] rounded-xl text-xs font-bold border transition ${
                painChoice === 'none'
                  ? 'bg-[#1F7A4C] text-white border-[#1F7A4C]'
                  : 'bg-[#FAFDFB] text-[#3B5243] border-[#DCEEE1]'
              }`}
            >
              없음 (편안했어요)
            </button>
            <button
              type="button"
              onClick={() => setPainChoice(painChoice === 'yes' ? undefined : 'yes')}
              className={`min-h-[42px] rounded-xl text-xs font-bold border transition ${
                painChoice === 'yes'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-[#FAFDFB] text-[#3B5243] border-[#DCEEE1]'
              }`}
            >
              있음 (부위 체크)
            </button>
          </div>

          {painChoice === 'yes' && (
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 space-y-2.5">
              <div>
                <p className="text-[11px] font-extrabold text-amber-900 mb-1.5">
                  불편했던 부위 (복수 선택)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {PAIN_PART_OPTIONS.map((part) => {
                    const checked = painAreas.includes(part);
                    return (
                      <button
                        key={part}
                        type="button"
                        onClick={() => togglePainArea(part)}
                        className={`px-2.5 h-8 rounded-lg text-[11px] font-bold border transition ${
                          checked
                            ? 'bg-amber-700 text-white border-amber-700'
                            : 'bg-white text-amber-900 border-amber-300'
                        }`}
                      >
                        {part}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-extrabold text-amber-900 mb-1.5">
                  불편 정도
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {PAIN_SEVERITY_OPTIONS.map((sev) => {
                    const active = painSeverity === sev;
                    return (
                      <button
                        key={sev}
                        type="button"
                        onClick={() => setPainSeverity(active ? undefined : sev)}
                        className={`h-8 rounded-lg text-[11px] font-bold border transition ${
                          active
                            ? 'bg-amber-700 text-white border-amber-700'
                            : 'bg-white text-amber-900 border-amber-300'
                        }`}
                      >
                        {sev}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 6. 운동 재미 및 만족도 (선택) */}
        <div>
          <p className="text-xs font-extrabold text-[#1E2B22] mb-1.5">
            6. 재미 및 만족도 (선택)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {ENJOYMENT_OPTIONS.map((opt) => {
              const active = enjoymentRating === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setEnjoymentRating(active ? undefined : opt)}
                  className={`px-3 min-h-[38px] rounded-xl text-[11.5px] font-bold border transition ${
                    active
                      ? 'bg-[#1F7A4C] text-white border-[#1F7A4C]'
                      : 'bg-[#FAFDFB] text-[#3B5243] border-[#DCEEE1]'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>

        {/* 7. 재참여 의사 (선택) */}
        <div>
          <p className="text-xs font-extrabold text-[#1E2B22] mb-1.5">
            7. 재참여 의사 (선택)
          </p>
          <div className="grid grid-cols-2 gap-2">
            {REPARTICIPATION_OPTIONS.map((opt) => {
              const active = reparticipationChoice === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setReparticipationChoice(active ? undefined : opt)}
                  className={`min-h-[42px] px-2 rounded-xl text-[11.5px] font-bold border transition ${
                    active
                      ? 'bg-[#1F7A4C] text-white border-[#1F7A4C]'
                      : 'bg-[#FAFDFB] text-[#3B5243] border-[#DCEEE1]'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="w-full min-h-[48px] rounded-full heori-cta text-sm font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-60"
        >
          <Check className="w-4 h-4" />
          <span>{saving ? '저장하는 중...' : '운동 기록 저장하기'}</span>
        </button>
      </div>

      <WorkoutSportPickerModal
        isOpen={pickerOpen}
        selectedWorkoutId={resolvedSelected.id}
        initialFilter={resolvedSelected.isCustom ? '나의 운동' : '전체'}
        title="실제 수행한 운동 선택"
        onClose={() => setPickerOpen(false)}
        onSelect={(sport) => {
          setWorkoutId(sport.id);
          setWorkoutTitle(sport.title);
          if (mode === 'extra') {
            setDurationMin(sport.defaultDurationMin);
          }
        }}
        onUpdatedCustomWorkout={(updated: CustomWorkout) => {
          if (workoutId === updated.id) {
            setWorkoutTitle(updated.title);
          }
        }}
        onDeletedCustomWorkout={(deletedId: string) => {
          if (workoutId === deletedId) {
            const fallback = resolveSportOption(
              plannedSession?.workoutId || defaultWorkoutId || 'pilates',
              state.customWorkouts.filter((w) => w.id !== deletedId),
              plannedSession?.workoutTitle
            );
            setWorkoutId(fallback.id);
            setWorkoutTitle(fallback.title);
          }
        }}
      />
    </div>
  );
};
