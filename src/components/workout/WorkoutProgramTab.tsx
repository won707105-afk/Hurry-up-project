import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  Check,
  ChevronDown,
  Clock,
  Coffee,
  Play,
  PlusCircle,
  RefreshCw,
  Timer,
  X,
} from 'lucide-react';
import { resolveSportOption } from '../../data/demoData';
import { useAppStore } from '../../hooks/useAppStore';
import {
  computeMissionEndSummary,
  computeMissionMetrics,
  getMascotMissionStatus,
  getSessionElapsedMinutes,
  isFutureSeoulDate,
} from '../../services/workoutMissionService';
import { CustomWorkout, MissedWorkoutReason, MissionSession } from '../../types';
import {
  formatSeoulDisplayDate,
  getSeoulTodayStr,
} from '../../utils/seoulTime';
import { Mascot } from '../Mascot';
import { WorkoutReviewModal, WorkoutReviewSubmitPayload } from './WorkoutReviewModal';
import { WorkoutSportPickerModal } from './WorkoutSportPickerModal';

interface WorkoutProgramTabProps {
  onNavigateToRecommend: () => void;
}

const MISSED_REASON_OPTIONS: MissedWorkoutReason[] = [
  '시간 부족',
  '피로',
  '흥미 부족',
  '강도 부담',
  '신체 불편',
  '기타',
];

export const WorkoutProgramTab: React.FC<WorkoutProgramTabProps> = ({
  onNavigateToRecommend,
}) => {
  const {
    state,
    activeMission,
    latestCompletedMission,
    startActiveMissionSession,
    completeActiveMissionSession,
    logExtraWorkoutSession,
    restActiveMissionSession,
    rescheduleActiveMissionSession,
    recordMissedSessionReason,
    finishActiveMission,
    startRetakeFlow,
  } = useAppStore();

  const mission = activeMission ?? latestCompletedMission;
  const metrics = useMemo(() => computeMissionMetrics(mission), [mission]);

  const [selectedDateStr, setSelectedDateStr] = useState<string>(() => getSeoulTodayStr());
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [justSavedReaction, setJustSavedReaction] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  // Review modal state
  const [reviewModalState, setReviewModalState] = useState<{
    open: boolean;
    mode: 'promised' | 'extra';
    dateStr: string;
    session?: MissionSession | null;
  }>({ open: false, mode: 'promised', dateStr: getSeoulTodayStr(), session: null });

  // Reschedule modal state
  const [rescheduleTarget, setRescheduleTarget] = useState<MissionSession | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('19:00');
  const [rescheduleWorkoutId, setRescheduleWorkoutId] = useState('');
  const [rescheduleWorkoutTitle, setRescheduleWorkoutTitle] = useState('');
  const [reschedulePickerOpen, setReschedulePickerOpen] = useState(false);
  const [rescheduleDurationMin, setRescheduleDurationMin] = useState(30);
  const [rescheduleSaving, setRescheduleSaving] = useState(false);
  const [rescheduleErr, setRescheduleErr] = useState<string | null>(null);

  // Default selectedDateStr inside mission 14-day window
  useEffect(() => {
    if (!metrics || metrics.calendarCells.length === 0) return;
    const todayStr = getSeoulTodayStr();
    const hasToday = metrics.calendarCells.some((c) => c.dateStr === todayStr);
    setSelectedDateStr((prev) => {
      if (metrics.calendarCells.some((c) => c.dateStr === prev)) return prev;
      return hasToday ? todayStr : metrics.calendarCells[0].dateStr;
    });
  }, [mission?.id, metrics]);

  // Refresh-safe live timer ticker when a session is in_progress
  const hasInProgress = Boolean(
    mission?.sessions.some((s) => s.status === 'in_progress')
  );
  useEffect(() => {
    if (!hasInProgress) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, [hasInProgress]);

  if (!mission || !metrics) {
    return (
      <div className="heori-card p-6 text-center space-y-4">
        <div className="flex justify-center">
          <Mascot size="md" mood="curious" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-[18px] font-extrabold text-[#1E2B22]">
            아직 시작한 2주 프로그램이 없어요
          </h3>
          <p className="text-[12.5px] text-[#5A7062] leading-relaxed">
            맞춤 추천 탭에서 원하는 운동과 요일을 고르고 2주 약속을 시작해보세요!
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateToRecommend}
          className="w-full min-h-[48px] rounded-full heori-cta text-sm font-extrabold"
        >
          맞춤 추천에서 2주 플랜 만들기
        </button>
      </div>
    );
  }

  const baseDialogue = getMascotMissionStatus(mission, metrics);
  const mascotBubble = justSavedReaction
    ? '하... 이러니까 제가 좋아하죠. 💚'
    : baseDialogue.bubble;
  const mascotMood = justSavedReaction ? 'proud' : baseDialogue.mood;

  const selectedCell =
    metrics.calendarCells.find((c) => c.dateStr === selectedDateStr) ||
    metrics.calendarCells[0];
  const selectedSession = selectedCell.session;
  const isSelectedFuture = isFutureSeoulDate(selectedCell.dateStr);
  const isActive = mission.status === 'active';

  const dayExtraLogs = state.workoutBehaviorLogs.filter(
    (l) =>
      l.outcome === 'completed' &&
      l.dateStr === selectedCell.dateStr &&
      l.isExtraWorkout === true
  );
  const dayPromisedLog = selectedSession
    ? state.workoutBehaviorLogs.find(
        (l) =>
          l.outcome === 'completed' &&
          !l.isExtraWorkout &&
          l.sessionId === selectedSession.id &&
          (!l.missionId || l.missionId === mission.id)
      )
    : undefined;

  const missionExtraLogs = state.workoutBehaviorLogs.filter(
    (l) =>
      l.outcome === 'completed' &&
      l.isExtraWorkout === true &&
      l.dateStr >= mission.startDateStr &&
      l.dateStr <= mission.endDateStr
  );

  const endSummary =
    mission.status === 'completed'
      ? mission.endSummary || computeMissionEndSummary(mission, state.workoutBehaviorLogs)
      : null;

  const handleStart = async (session: MissionSession) => {
    setErrorMsg(null);
    setFeedbackMsg(null);
    const res = await startActiveMissionSession(session.id);
    if (!res.saved) {
      setErrorMsg(res.error || '운동 시작 저장에 실패했습니다.');
      return;
    }
    setNowTick(Date.now());
    setFeedbackMsg('운동 타이머를 시작했어요! 새로고침해도 경과 시간이 유지됩니다.');
  };

  const handleRest = async (session: MissionSession) => {
    setErrorMsg(null);
    setFeedbackMsg(null);
    const res = await restActiveMissionSession(session.id);
    if (!res.saved) {
      setErrorMsg(res.error || '휴식 저장에 실패했습니다.');
      return;
    }
    setFeedbackMsg('오늘은 쉬어요. 회복도 약속의 일부니까요.');
  };

  const handleMissedReason = async (session: MissionSession, reason: MissedWorkoutReason) => {
    setErrorMsg(null);
    setFeedbackMsg(null);
    const res = await recordMissedSessionReason(session.id, reason);
    if (!res.saved) {
      setErrorMsg(res.error || '사유 저장에 실패했습니다.');
      return;
    }
    setFeedbackMsg(`사유(${reason})를 다음 추천 난이도 조절에 반영할게요.`);
  };

  const openReschedule = (session: MissionSession) => {
    setRescheduleTarget(session);
    setRescheduleDate(session.dateStr);
    setRescheduleTime(session.startTime);
    setRescheduleWorkoutId(session.workoutId);
    setRescheduleWorkoutTitle(session.workoutTitle);
    setReschedulePickerOpen(false);
    setRescheduleDurationMin(session.durationMin);
    setRescheduleErr(null);
  };

  const submitReschedule = async () => {
    if (!rescheduleTarget || !rescheduleDate || !rescheduleTime) {
      setRescheduleErr('날짜와 시간을 모두 입력해주세요.');
      return;
    }
    setRescheduleSaving(true);
    setRescheduleErr(null);
    const resolved = resolveSportOption(
      rescheduleWorkoutId,
      state.customWorkouts,
      rescheduleWorkoutTitle || rescheduleTarget.workoutTitle
    );
    const res = await rescheduleActiveMissionSession({
      sessionId: rescheduleTarget.id,
      newDateStr: rescheduleDate,
      newStartTime: rescheduleTime,
      newDurationMin: rescheduleDurationMin,
      newWorkoutId: resolved.id,
      newWorkoutTitle: resolved.title,
    });
    setRescheduleSaving(false);
    if (!res.saved) {
      setRescheduleErr(res.error || '약속 변경에 실패했습니다.');
      return;
    }
    setSelectedDateStr(rescheduleDate);
    setRescheduleTarget(null);
    setFeedbackMsg('약속 일정을 변경했어요. 이미 완료된 다른 기록은 유지됩니다.');
  };

  const handleReviewSubmit = async (payload: WorkoutReviewSubmitPayload) => {
    if (reviewModalState.mode === 'extra') {
      const res = await logExtraWorkoutSession({
        dateStr: reviewModalState.dateStr,
        ...payload,
      });
      if (res.saved) {
        setJustSavedReaction(true);
        setFeedbackMsg('추가 운동을 저장했어요! 약속 달성률은 그대로 유지되고 운동 기록에 반영됩니다.');
        setErrorMsg(null);
      }
      return res;
    }

    if (!reviewModalState.session) {
      return { saved: false, error: '완료할 약속 세션이 없습니다.' };
    }
    const res = await completeActiveMissionSession({
      sessionId: reviewModalState.session.id,
      ...payload,
    });
    if (res.saved) {
      setJustSavedReaction(true);
      setFeedbackMsg(
        res.alreadyCompleted
          ? '이미 완료 체크된 약속입니다.'
          : '운동 완료 & 리뷰를 저장했어요!'
      );
      setErrorMsg(null);
    }
    return res;
  };

  return (
    <div className="space-y-3.5">
      {/* Mascot Emotion & Speech Bubble */}
      <div className="heori-card p-4 flex items-center gap-3">
        <Mascot size="sm" mood={mascotMood} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap mb-1">
            <span className="px-2 py-0.5 rounded-full bg-[#E5F6EA] text-[#1F7A4C] text-[10.5px] font-bold">
              {justSavedReaction ? '완료 칭찬' : baseDialogue.moodLabel}
            </span>
            <span className="text-[11px] font-semibold text-[#6E8477] tabular-nums">
              {mission.startDateStr} ~ {mission.endDateStr}
            </span>
          </div>
          <p className="text-[14px] font-extrabold text-[#1E2B22] leading-snug break-keep">
            "{mascotBubble}"
          </p>
        </div>
      </div>

      {/* 우리의 2주 약속 카드 + 14일 달력 (7열 x 2행) */}
      <div className="heori-card p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[13px] font-bold text-[#3B5243]">우리의 2주 약속</p>
            <p className="text-[32px] font-extrabold text-[#1F7A4C] leading-tight tabular-nums mt-0.5">
              {metrics.originalAchievementPct}%
            </p>
          </div>
          <div className="text-right space-y-1">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#EDF8F1] text-[#1F7A4C] text-[11px] font-extrabold tabular-nums">
              {metrics.completedCount} / {metrics.originalTargetCount}회 달성
            </span>
            {missionExtraLogs.length > 0 && (
              <p className="text-[11px] font-bold text-[#3B5243] tabular-nums">
                + 추가 운동 {missionExtraLogs.length}회
              </p>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-2.5 rounded-full bg-[#E5F2E9] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#1F7A4C] transition-all duration-300"
            style={{ width: `${metrics.originalAchievementPct}%` }}
          />
        </div>

        {/* Dual percentage if any rest days exist */}
        {metrics.restCount > 0 && (
          <p className="text-[11.5px] font-semibold text-[#5A7062] tabular-nums">
            휴식 {metrics.restCount}회 제외 변경 목표 기준: <strong className="text-[#1F7A4C]">{metrics.adjustedAchievementPct}%</strong> ({metrics.completedCount}/{metrics.adjustedTargetCount}회)
          </p>
        )}

        {isActive && (
          <p className="text-[11.5px] font-semibold text-[#5A7062] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#1F7A4C] shrink-0" />
            <span className="truncate">{metrics.remainingTimeText}</span>
          </p>
        )}

        {/* 14-day Interactive Calendar (7 columns x 2 rows) - ALL cells clickable */}
        <div className="grid grid-cols-7 gap-1.5 pt-1">
          {metrics.calendarCells.map((cell) => {
            const isSelected = cell.dateStr === selectedCell.dateStr;
            const dayNum = Number(cell.dateStr.slice(8, 10));

            let tileStyle =
              'bg-[#EDF5EF] text-[#5A7062] border-transparent';
            if (cell.visualStatus === 'completed') {
              tileStyle = 'bg-[#1F7A4C] text-white border-[#1F7A4C]';
            } else if (cell.visualStatus === 'in_progress') {
              tileStyle = 'bg-emerald-100 text-[#1F7A4C] border-emerald-500';
            } else if (cell.visualStatus === 'scheduled') {
              tileStyle = 'bg-[#E1F4E7] text-[#1F7A4C] border-[#B6E1C4]';
            } else if (cell.visualStatus === 'rescheduled') {
              tileStyle = 'bg-sky-50 text-sky-700 border-sky-200';
            } else if (cell.visualStatus === 'rest') {
              tileStyle = 'bg-slate-100 text-slate-600 border-slate-200';
            } else if (cell.visualStatus === 'missed') {
              tileStyle = 'bg-amber-50 text-amber-800 border-amber-200';
            }

            return (
              <button
                key={cell.dateStr}
                type="button"
                onClick={() => {
                  setSelectedDateStr(cell.dateStr);
                  setErrorMsg(null);
                }}
                aria-label={`${cell.monthDayLabel} (${cell.weekdayLabel})`}
                className={`relative h-12 rounded-xl border flex flex-col items-center justify-center transition ${tileStyle} ${
                  isSelected ? 'ring-2 ring-[#1E2B22] ring-offset-1' : ''
                }`}
              >
                <span className="text-[9.5px] font-bold leading-none opacity-80">
                  {cell.weekdayLabel}
                </span>
                <div className="mt-0.5 flex items-center justify-center">
                  {cell.visualStatus === 'completed' ? (
                    <Check className="w-4 h-4 stroke-[2.75]" />
                  ) : cell.visualStatus === 'in_progress' ? (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  ) : cell.visualStatus === 'rest' ? (
                    <Coffee className="w-3.5 h-3.5" />
                  ) : cell.visualStatus === 'missed' ? (
                    <AlertCircle className="w-3.5 h-3.5" />
                  ) : (
                    <span className="text-[12px] font-extrabold tabular-nums leading-none">
                      {dayNum}
                    </span>
                  )}
                </div>
                {cell.isToday && (
                  <span
                    title="오늘"
                    className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
                      cell.visualStatus === 'completed' ? 'bg-white' : 'bg-[#1F7A4C]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback / Error banners */}
      {feedbackMsg && (
        <div className="p-3 rounded-2xl bg-[#E7F7EC] border border-[#B5DFC2] text-xs font-bold text-[#1F7A4C]">
          {feedbackMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* 선택한 날짜 상세 패널 */}
      <div className="heori-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11.5px] font-bold text-[#5A7062]">선택한 날짜</p>
            <h4 className="text-[15px] font-extrabold text-[#1E2B22] tabular-nums">
              {formatSeoulDisplayDate(selectedCell.dateStr)}
              {selectedCell.isToday && (
                <span className="ml-1.5 px-2 py-0.5 rounded-full bg-[#E5F6EA] text-[#1F7A4C] text-[10px] font-extrabold">
                  오늘
                </span>
              )}
            </h4>
          </div>
        </div>

        {selectedSession ? (
          <div className="p-3.5 rounded-2xl bg-[#FAFDFB] border border-[#E2EFE6] space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[17px] font-extrabold text-[#1E2B22]">
                  {selectedSession.workoutTitle}
                </p>
                <p className="text-[12.5px] font-semibold text-[#5A7062] tabular-nums mt-0.5">
                  {selectedSession.startTime} · {selectedSession.durationMin}분 ·{' '}
                  {selectedSession.intensity}
                </p>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-[#E5F6EA] text-[#1F7A4C] text-[11px] font-extrabold shrink-0">
                {selectedSession.status === 'completed'
                  ? '완료'
                  : selectedSession.status === 'in_progress'
                  ? '운동 중'
                  : selectedSession.status === 'rest'
                  ? '휴식'
                  : selectedSession.status === 'missed'
                  ? '미완료'
                  : selectedSession.status === 'rescheduled'
                  ? '일정 변경'
                  : '예정'}
              </span>
            </div>

            {selectedSession.rescheduledFrom && (
              <p className="text-[11px] font-semibold text-sky-700 tabular-nums">
                이전 약속({selectedSession.rescheduledFrom.dateStr}{' '}
                {selectedSession.rescheduledFrom.startTime})에서 변경됨
              </p>
            )}

            {/* Refresh-safe live elapsed timer if in_progress */}
            {selectedSession.status === 'in_progress' && selectedSession.startedAt && (
              <div className="p-2.5 rounded-xl bg-[#E5F6EA] text-[#1F7A4C] flex items-center justify-between text-xs font-extrabold tabular-nums">
                <span className="flex items-center gap-1.5">
                  <Timer className="w-4 h-4" />
                  운동 진행 중
                </span>
                <span>
                  {getSessionElapsedMinutes(selectedSession, new Date(nowTick))}분 경과
                </span>
              </div>
            )}

            {/* Review summary if completed */}
            {dayPromisedLog && (
              <div className="pt-2 border-t border-[#E6F2EA] text-[11.5px] text-[#3B5243] space-y-0.5">
                <p className="font-bold text-[#1F7A4C]">
                  실제 기록: {dayPromisedLog.actualWorkoutTitle} ({dayPromisedLog.actualDurationMin ?? selectedSession.durationMin}분)
                </p>
                <p className="text-[#5A7062]">
                  {typeof dayPromisedLog.rpe === 'number' ? `RPE ${dayPromisedLog.rpe}/10` : 'RPE 미입력'}
                  {dayPromisedLog.enjoymentRating ? ` · ${dayPromisedLog.enjoymentRating}` : ''}
                  {dayPromisedLog.discomfortAreas && dayPromisedLog.discomfortAreas.length > 0
                    ? ` · 불편(${dayPromisedLog.discomfortAreas.join(', ')})`
                    : ''}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-[#FAFDFB] border border-[#E2EFE6] text-center">
            <p className="text-[13px] font-bold text-[#5A7062]">예정된 운동이 없어요.</p>
          </div>
        )}

        {/* List any extra workouts logged on selected date */}
        {dayExtraLogs.length > 0 && (
          <div className="space-y-1.5">
            {dayExtraLogs.map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-2xl bg-[#F4FBF6] border border-[#CFE3D5] text-xs space-y-0.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-[#1F7A4C]">
                    + 추가 운동 · {log.actualWorkoutTitle}
                  </span>
                  <span className="font-bold text-[#3B5243] tabular-nums">
                    {log.actualDurationMin ?? 30}분
                  </span>
                </div>
                <p className="text-[11px] text-[#5A7062]">
                  {typeof log.rpe === 'number' ? `RPE ${log.rpe}/10` : 'RPE 미입력'}
                  {log.enjoymentRating ? ` · ${log.enjoymentRating}` : ''}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Action buttons for Active Mission */}
        {isActive && (
          <div className="space-y-2 pt-1">
            {isSelectedFuture ? (
              <>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11.5px] font-semibold text-slate-600 text-center">
                  미래 날짜는 일정 확인과 약속 변경만 가능해요.
                </div>
                {selectedSession && selectedSession.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => openReschedule(selectedSession)}
                    className="w-full min-h-[44px] rounded-xl border border-[#CFE3D5] text-xs font-bold text-[#1F7A4C] flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>약속 변경하기</span>
                  </button>
                )}
              </>
            ) : (
              <>
                {selectedSession && selectedSession.status === 'in_progress' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setReviewModalState({
                          open: true,
                          mode: 'promised',
                          dateStr: selectedCell.dateStr,
                          session: selectedSession,
                        })
                      }
                      className="w-full min-h-[46px] rounded-xl heori-cta text-xs font-extrabold"
                    >
                      운동 완료 & 간단 리뷰 남기기
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleRest(selectedSession)}
                        className="min-h-[44px] rounded-xl border border-[#DCEEE1] text-xs font-bold text-[#5A7062]"
                      >
                        오늘은 쉬어갈래요
                      </button>
                      <button
                        type="button"
                        onClick={() => openReschedule(selectedSession)}
                        className="min-h-[44px] rounded-xl border border-[#CFE3D5] text-xs font-bold text-[#1F7A4C]"
                      >
                        약속 변경하기
                      </button>
                    </div>
                  </>
                )}

                {selectedSession &&
                  (selectedSession.status === 'scheduled' ||
                    selectedSession.status === 'rescheduled') && (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleStart(selectedSession)}
                          className="min-h-[46px] rounded-xl heori-cta text-xs font-extrabold"
                        >
                          지금 운동할게요
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setReviewModalState({
                              open: true,
                              mode: 'promised',
                              dateStr: selectedCell.dateStr,
                              session: selectedSession,
                            })
                          }
                          className="min-h-[46px] rounded-xl bg-[#E5F6EA] text-[#1F7A4C] border border-[#B5DFC2] text-xs font-extrabold"
                        >
                          이미 운동했어요
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleRest(selectedSession)}
                          className="min-h-[44px] rounded-xl border border-[#DCEEE1] text-xs font-bold text-[#5A7062]"
                        >
                          오늘은 쉬어갈래요
                        </button>
                        <button
                          type="button"
                          onClick={() => openReschedule(selectedSession)}
                          className="min-h-[44px] rounded-xl border border-[#CFE3D5] text-xs font-bold text-[#1F7A4C]"
                        >
                          약속 변경하기
                        </button>
                      </div>
                    </>
                  )}

                {selectedSession && selectedSession.status === 'missed' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setReviewModalState({
                            open: true,
                            mode: 'promised',
                            dateStr: selectedCell.dateStr,
                            session: selectedSession,
                          })
                        }
                        className="min-h-[44px] rounded-xl heori-cta text-xs font-extrabold"
                      >
                        이미 운동했어요
                      </button>
                      <button
                        type="button"
                        onClick={() => openReschedule(selectedSession)}
                        className="min-h-[44px] rounded-xl border border-[#CFE3D5] text-xs font-bold text-[#1F7A4C]"
                      >
                        약속 변경하기
                      </button>
                    </div>
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
                      <p className="text-[11px] font-bold text-amber-900">
                        미수행 사유 체크 (다음 추천에 반영)
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {MISSED_REASON_OPTIONS.map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => handleMissedReason(selectedSession, r)}
                            className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border ${
                              selectedSession.missedReason === r
                                ? 'bg-amber-700 text-white border-amber-700'
                                : 'bg-white text-amber-900 border-amber-300'
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Extra Workout button always available on today/past dates */}
                <button
                  type="button"
                  onClick={() =>
                    setReviewModalState({
                      open: true,
                      mode: 'extra',
                      dateStr: selectedCell.dateStr,
                      session: null,
                    })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-dashed border-[#8CC9A2] bg-[#F7FCF9] text-xs font-extrabold text-[#1F7A4C] flex items-center justify-center gap-1.5"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>추가 운동 기록하기</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* 2-Week Completion Report (when mission ended/completed) */}
      {mission.status === 'completed' && endSummary && (
        <div className="heori-card p-4 space-y-3 border-2 border-[#1F7A4C]/25">
          <div className="flex items-center justify-between">
            <h3 className="text-[16px] font-extrabold text-[#1E2B22]">
              2주 프로그램 완주 리포트
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-[#1F7A4C] text-white text-[11px] font-extrabold">
              완료
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-[#F4FBF6]">
              <p className="text-[#5A7062] font-semibold">약속 완료 / 총 목표</p>
              <p className="text-sm font-extrabold text-[#1E2B22] tabular-nums mt-0.5">
                {endSummary.completedPromisedCount} / {endSummary.totalTargetCount}회 ({endSummary.finalAchievementPct}%)
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F4FBF6]">
              <p className="text-[#5A7062] font-semibold">추가 운동 / 총 시간</p>
              <p className="text-sm font-extrabold text-[#1E2B22] tabular-nums mt-0.5">
                +{endSummary.extraWorkoutCount}회 · {endSummary.totalWorkoutMinutes}분
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F4FBF6]">
              <p className="text-[#5A7062] font-semibold">평균 강도(RPE)</p>
              <p className="text-sm font-extrabold text-[#1E2B22] tabular-nums mt-0.5">
                {endSummary.avgRpe !== null ? `${endSummary.avgRpe} / 10` : '-'}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F4FBF6]">
              <p className="text-[#5A7062] font-semibold">가장 많이 한 운동</p>
              <p className="text-sm font-extrabold text-[#1E2B22] truncate mt-0.5">
                {endSummary.mostPerformedWorkout || '-'}
              </p>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#FAFDFB] border border-[#E2EFE6] text-xs space-y-1">
            <p className="font-bold text-[#3B5243]">
              만족도 최고 운동: <span className="text-[#1F7A4C]">{endSummary.highestSatisfactionWorkout || '미집계'}</span>
            </p>
            <p className="font-bold text-[#3B5243]">
              자가 보고 불편 요약:{' '}
              <span className="font-semibold text-[#5A7062]">
                {endSummary.discomfortRecordsSummary.length > 0
                  ? endSummary.discomfortRecordsSummary.join(', ')
                  : '불편 기록 없음'}
              </span>
            </p>
            <p className="text-[#2D4034] pt-1 border-t border-[#E6F2EA] leading-relaxed">
              <strong>다음 개선 방향:</strong> {endSummary.nextImprovementDirection}
            </p>
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={startRetakeFlow}
              className="w-full min-h-[46px] rounded-full heori-cta text-sm font-extrabold"
            >
              자세 다시 측정하기
            </button>
            <button
              type="button"
              onClick={onNavigateToRecommend}
              className="w-full min-h-[44px] rounded-full border border-[#1F7A4C] text-[#1F7A4C] text-xs font-extrabold flex items-center justify-center gap-1.5"
            >
              <CalendarPlus className="w-4 h-4" />
              <span>새로운 2주 프로그램 작성하기</span>
            </button>
          </div>
        </div>
      )}

      {/* Optional program cancel link when active */}
      {isActive && (
        <div className="text-center pt-1">
          {!confirmCancel ? (
            <button
              type="button"
              onClick={() => setConfirmCancel(true)}
              className="text-[11.5px] font-semibold text-[#6E8477] underline"
            >
              이번 2주 프로그램 중단하기
            </button>
          ) : (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 space-y-2">
              <p className="text-xs font-bold text-rose-900">
                현재 2주 프로그램을 중단할까요? 완료된 운동 기록은 계속 남아요.
              </p>
              <div className="flex gap-2 justify-center">
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  className="px-3 h-9 rounded-lg bg-white border border-rose-200 text-xs font-bold text-slate-600"
                >
                  유지하기
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await finishActiveMission('canceled');
                    setConfirmCancel(false);
                  }}
                  className="px-3 h-9 rounded-lg bg-rose-600 text-white text-xs font-bold"
                >
                  중단하기
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Post-Workout 7-Item Review Modal */}
      <WorkoutReviewModal
        isOpen={reviewModalState.open}
        mode={reviewModalState.mode}
        dateStr={reviewModalState.dateStr}
        plannedSession={reviewModalState.session}
        onClose={() => setReviewModalState((prev) => ({ ...prev, open: false }))}
        onSubmit={handleReviewSubmit}
      />

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full max-w-[460px] md:max-w-[468px] max-h-[85dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-[#D4E6DA] space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-extrabold text-[#1E2B22]">약속 일정 변경</h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                aria-label="닫기"
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-[#3B5243] mb-1">날짜</label>
                <input
                  type="date"
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  className="w-full h-11 px-2.5 rounded-xl border border-[#CFE3D5] text-xs font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#3B5243] mb-1">시간</label>
                <input
                  type="time"
                  value={rescheduleTime}
                  onChange={(e) => setRescheduleTime(e.target.value)}
                  className="w-full h-11 px-2.5 rounded-xl border border-[#CFE3D5] text-xs font-bold tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-[#3B5243] mb-1">운동 종목</label>
                <button
                  type="button"
                  onClick={() => setReschedulePickerOpen(true)}
                  className="w-full min-h-[44px] px-2.5 rounded-xl border border-[#CFE3D5] bg-white flex items-center justify-between gap-1 text-left hover:bg-[#F4FBF6] transition"
                >
                  <span className="text-xs font-bold text-[#1E2B22] truncate">
                    {
                      resolveSportOption(
                        rescheduleWorkoutId,
                        state.customWorkouts,
                        rescheduleWorkoutTitle || rescheduleTarget.workoutTitle
                      ).title
                    }
                  </span>
                  <ChevronDown className="w-4 h-4 text-[#6E8477] shrink-0" />
                </button>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#3B5243] mb-1">목표 시간</label>
                <select
                  value={rescheduleDurationMin}
                  onChange={(e) => setRescheduleDurationMin(Number(e.target.value))}
                  className="w-full h-11 px-2 rounded-xl border border-[#CFE3D5] text-xs font-bold tabular-nums"
                >
                  {[10, 15, 20, 25, 30, 40, 45, 50, 60].map((m) => (
                    <option key={m} value={m}>
                      {m}분
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {rescheduleErr && (
              <p className="text-xs font-bold text-rose-600">{rescheduleErr}</p>
            )}

            <button
              type="button"
              disabled={rescheduleSaving}
              onClick={submitReschedule}
              className="w-full min-h-[46px] rounded-full heori-cta text-sm font-extrabold disabled:opacity-60"
            >
              {rescheduleSaving ? '변경 저장 중...' : '변경 내용 저장하기'}
            </button>
          </div>
        </div>
      )}

      <WorkoutSportPickerModal
        isOpen={reschedulePickerOpen}
        selectedWorkoutId={rescheduleWorkoutId}
        initialFilter={
          resolveSportOption(
            rescheduleWorkoutId,
            state.customWorkouts,
            rescheduleWorkoutTitle
          ).isCustom
            ? '나의 운동'
            : '전체'
        }
        title="변경할 운동 종목 선택"
        onClose={() => setReschedulePickerOpen(false)}
        onSelect={(sport) => {
          setRescheduleWorkoutId(sport.id);
          setRescheduleWorkoutTitle(sport.title);
          setRescheduleDurationMin(sport.defaultDurationMin);
        }}
        onUpdatedCustomWorkout={(updated: CustomWorkout) => {
          if (rescheduleWorkoutId === updated.id) {
            setRescheduleWorkoutTitle(updated.title);
          }
        }}
        onDeletedCustomWorkout={(deletedId: string) => {
          if (rescheduleWorkoutId === deletedId && rescheduleTarget) {
            const fallback = resolveSportOption(
              rescheduleTarget.workoutId === deletedId ? 'pilates' : rescheduleTarget.workoutId,
              state.customWorkouts.filter((w) => w.id !== deletedId),
              rescheduleTarget.workoutId === deletedId ? '필라테스' : rescheduleTarget.workoutTitle
            );
            setRescheduleWorkoutId(fallback.id);
            setRescheduleWorkoutTitle(fallback.title);
          }
        }}
      />
    </div>
  );
};
