import {
  DiscomfortArea,
  MascotMood,
  MissedWorkoutReason,
  MissionEndSummary,
  MissionSession,
  MissionSessionStatus,
  MissionWeekdaySchedule,
  WorkoutBehaviorLog,
  WorkoutMission,
} from '../types';
import { ENJOYMENT_TO_SATISFACTION_SCORE } from '../config/workoutRecommendationConfig';
import {
  addDaysSeoul,
  formatRemainingTimeKorean,
  formatSeoulDisplayDate,
  formatSeoulMonthDay,
  getSeoulPartsFromDate,
  getSeoulTodayStr,
  getSeoulWeekday,
  parseSeoulDateTimeMs,
  WEEKDAY_LABELS_KO,
} from '../utils/seoulTime';

export interface MissionCalendarCell {
  dayIndex: number; // 0..13
  dateStr: string;
  monthDayLabel: string;
  weekday: number;
  weekdayLabel: string;
  isToday: boolean;
  session: MissionSession | null;
  visualStatus: MissionSessionStatus | 'empty';
}

export interface MissionProgressMetrics {
  completedCount: number;
  restCount: number;
  missedCount: number;
  remainingScheduledCount: number;
  originalTargetCount: number;
  adjustedTargetCount: number;
  originalAchievementPct: number;
  adjustedAchievementPct: number;
  nextSession: MissionSession | null;
  remainingTimeText: string;
  calendarCells: MissionCalendarCell[];
  isMissionPeriodEnded: boolean;
}

export interface CreateMissionParams {
  title?: string;
  startDateStr: string;
  weekdayConfigs: MissionWeekdaySchedule[];
  now?: Date;
}

/**
 * 14일(7열 × 2행) 운동 약속 미션 생성.
 * - 요일마다 다른 운동/시간/목표시간/강도 설정 가능
 * - 선택한 요일에만 세션 생성 (14일 연속 강제 없음)
 */
export function createTwoWeekMission(params: CreateMissionParams): WorkoutMission {
  const nowIso = (params.now ?? new Date()).toISOString();
  const startDateStr = params.startDateStr;
  const endDateStr = addDaysSeoul(startDateStr, 13);

  const configByWeekday = new Map<number, MissionWeekdaySchedule>();
  for (const cfg of params.weekdayConfigs) {
    configByWeekday.set(cfg.weekday, cfg);
  }

  const sessions: MissionSession[] = [];
  for (let i = 0; i < 14; i++) {
    const dateStr = addDaysSeoul(startDateStr, i);
    const weekday = getSeoulWeekday(dateStr);
    const cfg = configByWeekday.get(weekday);
    if (!cfg) continue;
    sessions.push({
      id: dateStr,
      dayIndex: i,
      dateStr,
      weekday,
      workoutId: cfg.workoutId,
      workoutTitle: cfg.workoutTitle,
      startTime: cfg.startTime,
      durationMin: cfg.durationMin,
      intensity: cfg.intensity,
      status: 'scheduled',
    });
  }

  const id = `mission_${startDateStr.replace(/-/g, '')}_${(params.now ?? new Date()).getTime()}`;
  return {
    id,
    title: params.title?.trim() || '2주 운동 약속',
    startDateStr,
    endDateStr,
    status: 'active',
    originalTargetCount: sessions.length,
    weekdayConfigs: Array.from(configByWeekday.values()),
    sessions,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * 시작 전 약속 중 예정 종료 시각이 지난 항목을 'missed'로 정리 (운동 중/완료/휴식 제외)
 */
export function reconcilePastDueSessions(
  mission: WorkoutMission,
  now: Date = new Date()
): { mission: WorkoutMission; newlyMissedSessions: MissionSession[] } {
  if (mission.status !== 'active') {
    return { mission, newlyMissedSessions: [] };
  }
  const nowMs = now.getTime();
  const newlyMissedSessions: MissionSession[] = [];

  const updatedSessions = mission.sessions.map((s) => {
    if (s.status !== 'scheduled' && s.status !== 'rescheduled') {
      return s;
    }
    const endMs =
      parseSeoulDateTimeMs(s.dateStr, s.startTime) + Math.max(10, s.durationMin) * 60 * 1000;
    // Give 30m grace past scheduled end before marking missed
    if (nowMs > endMs + 30 * 60 * 1000) {
      const missed: MissionSession = { ...s, status: 'missed' };
      newlyMissedSessions.push(missed);
      return missed;
    }
    return s;
  });

  if (newlyMissedSessions.length === 0) {
    return { mission, newlyMissedSessions: [] };
  }

  return {
    mission: {
      ...mission,
      sessions: updatedSessions,
      updatedAt: now.toISOString(),
    },
    newlyMissedSessions,
  };
}

export function startMissionSession(
  mission: WorkoutMission,
  sessionId: string,
  now: Date = new Date()
): WorkoutMission {
  const nowIso = now.toISOString();
  return {
    ...mission,
    sessions: mission.sessions.map((s) =>
      s.id === sessionId && (s.status === 'scheduled' || s.status === 'rescheduled')
        ? { ...s, status: 'in_progress', startedAt: nowIso }
        : s
    ),
    updatedAt: nowIso,
  };
}

export function completeMissionSession(
  mission: WorkoutMission,
  sessionId: string,
  feedbackId?: string,
  now: Date = new Date()
): { mission: WorkoutMission; alreadyCompleted: boolean; targetSession: MissionSession | null } {
  const target = mission.sessions.find((s) => s.id === sessionId) ?? null;
  if (!target) {
    return { mission, alreadyCompleted: false, targetSession: null };
  }
  if (target.status === 'completed') {
    return { mission, alreadyCompleted: true, targetSession: target };
  }

  const nowIso = now.toISOString();
  const updatedSessions = mission.sessions.map((s) =>
    s.id === sessionId
      ? {
          ...s,
          status: 'completed' as const,
          completedAt: nowIso,
          ...(feedbackId ? { feedbackId } : {}),
        }
      : s
  );

  return {
    mission: {
      ...mission,
      sessions: updatedSessions,
      updatedAt: nowIso,
    },
    alreadyCompleted: false,
    targetSession: updatedSessions.find((s) => s.id === sessionId) ?? null,
  };
}

export function markMissionSessionRest(
  mission: WorkoutMission,
  sessionId: string,
  restReason = '컨디션 조절을 위해 쉬어가기',
  now: Date = new Date()
): WorkoutMission {
  const nowIso = now.toISOString();
  return {
    ...mission,
    sessions: mission.sessions.map((s) =>
      s.id === sessionId && s.status !== 'completed'
        ? { ...s, status: 'rest', restReason }
        : s
    ),
    updatedAt: nowIso,
  };
}

export function markMissionSessionMissedReason(
  mission: WorkoutMission,
  sessionId: string,
  missedReason: MissedWorkoutReason,
  now: Date = new Date()
): WorkoutMission {
  const nowIso = now.toISOString();
  return {
    ...mission,
    sessions: mission.sessions.map((s) =>
      s.id === sessionId ? { ...s, status: 'missed', missedReason } : s
    ),
    updatedAt: nowIso,
  };
}

/**
 * 약속 일정 변경:
 * - 이미 완료된 세션(completed)은 절대 훼손하지 않고 그대로 유지
 * - 같은 날 시간 변경 또는 새 날짜로 이동 시 기존 날짜/시간 이력을 rescheduledFrom에 남김
 */
export function rescheduleMissionSession(
  mission: WorkoutMission,
  sessionId: string,
  newDateStr: string,
  newStartTime: string,
  options?: {
    newDurationMin?: number;
    newWorkoutId?: string;
    newWorkoutTitle?: string;
    now?: Date;
  }
): { mission: WorkoutMission; updatedSession: MissionSession | null; error?: string } {
  const target = mission.sessions.find((s) => s.id === sessionId);
  if (!target) {
    return { mission, updatedSession: null, error: '변경할 약속 세션을 찾을 수 없습니다.' };
  }
  if (target.status === 'completed') {
    return {
      mission,
      updatedSession: null,
      error: '이미 완료한 운동 기록은 유지되며 변경할 수 없습니다.',
    };
  }

  // Prevent overwriting a completed session on target date
  const conflict = mission.sessions.find(
    (s) => s.id !== sessionId && s.dateStr === newDateStr && s.status === 'completed'
  );
  if (conflict) {
    return {
      mission,
      updatedSession: null,
      error: '해당 날짜에는 이미 완료된 운동 기록이 있어 이동할 수 없어요.',
    };
  }

  const nowIso = (options?.now ?? new Date()).toISOString();
  const startMs = parseSeoulDateTimeMs(mission.startDateStr, '00:00');
  const newMs = parseSeoulDateTimeMs(newDateStr, '00:00');
  const dayIndex = Math.round((newMs - startMs) / (24 * 60 * 60 * 1000));

  const updatedSession: MissionSession = {
    ...target,
    dateStr: newDateStr,
    dayIndex: dayIndex >= 0 && dayIndex < 14 ? dayIndex : target.dayIndex,
    weekday: getSeoulWeekday(newDateStr),
    startTime: newStartTime,
    durationMin: options?.newDurationMin ?? target.durationMin,
    workoutId: options?.newWorkoutId ?? target.workoutId,
    workoutTitle: options?.newWorkoutTitle ?? target.workoutTitle,
    status: 'rescheduled',
    rescheduledFrom: {
      dateStr: target.dateStr,
      startTime: target.startTime,
    },
  };

  // Replace target session; if another non-completed session exists on newDateStr, replace only if needed or keep distinct id
  const updatedSessions = mission.sessions
    .map((s) => (s.id === sessionId ? updatedSession : s))
    .sort((a, b) => (a.dateStr === b.dateStr ? a.startTime.localeCompare(b.startTime) : a.dateStr.localeCompare(b.dateStr)));

  // Expand endDateStr if rescheduled past current endDateStr so it remains visible
  const endDateStr = newDateStr > mission.endDateStr ? newDateStr : mission.endDateStr;

  return {
    mission: {
      ...mission,
      endDateStr,
      sessions: updatedSessions,
      updatedAt: nowIso,
    },
    updatedSession,
  };
}

export function finishOrCancelMission(
  mission: WorkoutMission,
  newStatus: 'completed' | 'canceled',
  now: Date = new Date()
): WorkoutMission {
  return {
    ...mission,
    status: newStatus,
    updatedAt: now.toISOString(),
  };
}

export function computeMissionMetrics(
  mission: WorkoutMission | null | undefined,
  now: Date = new Date()
): MissionProgressMetrics | null {
  if (!mission) return null;

  const seoulNow = getSeoulPartsFromDate(now);
  const completedCount = mission.sessions.filter((s) => s.status === 'completed').length;
  const restCount = mission.sessions.filter((s) => s.status === 'rest').length;
  const missedCount = mission.sessions.filter((s) => s.status === 'missed').length;
  const remainingScheduledCount = mission.sessions.filter(
    (s) => s.status === 'scheduled' || s.status === 'rescheduled' || s.status === 'in_progress'
  ).length;

  const originalTargetCount = Math.max(mission.originalTargetCount || 0, 0);
  const adjustedTargetCount = Math.max(
    mission.sessions.filter((s) => s.status !== 'rest').length,
    0
  );

  const originalAchievementPct =
    originalTargetCount > 0
      ? Math.min(100, Math.round((completedCount / originalTargetCount) * 100))
      : 0;
  const adjustedAchievementPct =
    adjustedTargetCount > 0
      ? Math.min(100, Math.round((completedCount / adjustedTargetCount) * 100))
      : 0;

  // Next actionable session (in_progress first, then earliest upcoming scheduled/rescheduled)
  const inProgress = mission.sessions.find((s) => s.status === 'in_progress') ?? null;
  const upcoming = mission.sessions
    .filter((s) => s.status === 'scheduled' || s.status === 'rescheduled')
    .sort((a, b) =>
      a.dateStr === b.dateStr
        ? a.startTime.localeCompare(b.startTime)
        : a.dateStr.localeCompare(b.dateStr)
    );
  const nextSession = inProgress ?? upcoming[0] ?? null;

  let remainingTimeText = '모든 예정 일정이 마무리되었어요';
  if (nextSession) {
    if (nextSession.status === 'in_progress') {
      remainingTimeText = '지금 운동 진행 중이에요!';
    } else {
      const targetMs = parseSeoulDateTimeMs(nextSession.dateStr, nextSession.startTime);
      remainingTimeText = `${formatSeoulDisplayDate(nextSession.dateStr)} ${nextSession.startTime} · ${formatRemainingTimeKorean(targetMs, seoulNow.nowMs)}`;
    }
  }

  // Build strict 14-day calendar cells (7 cols x 2 rows)
  const calendarCells: MissionCalendarCell[] = [];
  for (let i = 0; i < 14; i++) {
    const dateStr = addDaysSeoul(mission.startDateStr, i);
    const weekday = getSeoulWeekday(dateStr);
    // Pick session matching this dateStr (if multiple due to reschedule onto same day, prioritize active/completed)
    const daySessions = mission.sessions.filter((s) => s.dateStr === dateStr);
    const session =
      daySessions.find((s) => s.status === 'in_progress') ||
      daySessions.find((s) => s.status === 'scheduled') ||
      daySessions.find((s) => s.status === 'rescheduled') ||
      daySessions.find((s) => s.status === 'completed') ||
      daySessions[0] ||
      null;

    calendarCells.push({
      dayIndex: i,
      dateStr,
      monthDayLabel: formatSeoulMonthDay(dateStr),
      weekday,
      weekdayLabel: WEEKDAY_LABELS_KO[weekday],
      isToday: dateStr === seoulNow.dateStr,
      session,
      visualStatus: session ? session.status : 'empty',
    });
  }

  const isMissionPeriodEnded = seoulNow.dateStr > mission.endDateStr;

  return {
    completedCount,
    restCount,
    missedCount,
    remainingScheduledCount,
    originalTargetCount,
    adjustedTargetCount,
    originalAchievementPct,
    adjustedAchievementPct,
    nextSession,
    remainingTimeText,
    calendarCells,
    isMissionPeriodEnded,
  };
}

export function isFutureSeoulDate(dateStr: string, now: Date = new Date()): boolean {
  const todayStr = getSeoulTodayStr(now);
  return dateStr > todayStr;
}

export function getSessionElapsedMinutes(
  session: MissionSession | null | undefined,
  now: Date = new Date()
): number {
  if (!session) return 30;
  if (session.startedAt) {
    const startMs = Date.parse(session.startedAt);
    if (Number.isFinite(startMs)) {
      const diffMin = Math.round((now.getTime() - startMs) / 60000);
      return Math.max(1, Math.min(600, diffMin));
    }
  }
  return session.durationMin;
}

export function computeMissionEndSummary(
  mission: WorkoutMission,
  behaviorLogs: WorkoutBehaviorLog[] = [],
  now: Date = new Date()
): MissionEndSummary {
  const completedSessions = mission.sessions.filter((s) => s.status === 'completed');
  const completedPromisedCount = completedSessions.length;
  const totalTargetCount = Math.max(mission.originalTargetCount || 0, 0);
  const adjustedTarget = Math.max(mission.sessions.filter((s) => s.status !== 'rest').length, 0);

  const finalAchievementPct =
    totalTargetCount > 0 ? Math.min(100, Math.round((completedPromisedCount / totalTargetCount) * 100)) : 0;
  const adjustedAchievementPct =
    adjustedTarget > 0 ? Math.min(100, Math.round((completedPromisedCount / adjustedTarget) * 100)) : 0;

  const missionCompletedLogs = behaviorLogs.filter(
    (l) => l.outcome === 'completed' && l.missionId === mission.id
  );
  const extraLogs = missionCompletedLogs.filter((l) => l.isExtraWorkout === true);
  const extraWorkoutCount = extraLogs.length;

  // Avoid double counting promised sessions if both missionCompletedLogs and completedSessions exist
  const loggedSessionIds = new Set(
    missionCompletedLogs.filter((l) => !l.isExtraWorkout && l.sessionId).map((l) => l.sessionId as string)
  );
  const minutesFromLogs = missionCompletedLogs.reduce(
    (sum, l) => sum + (typeof l.actualDurationMin === 'number' ? l.actualDurationMin : 0),
    0
  );
  const minutesFromUnloggedSessions = completedSessions
    .filter((s) => !loggedSessionIds.has(s.id))
    .reduce((sum, s) => sum + (s.durationMin || 0), 0);
  const totalWorkoutMinutes = minutesFromLogs + minutesFromUnloggedSessions;

  const rpeValues = missionCompletedLogs
    .map((l) => l.rpe)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const avgRpe =
    rpeValues.length > 0
      ? Number((rpeValues.reduce((a, b) => a + b, 0) / rpeValues.length).toFixed(1))
      : null;

  // Most performed workout (promised + extra)
  const countByTitle = new Map<string, number>();
  for (const l of missionCompletedLogs) {
    const title = l.actualWorkoutTitle || l.plannedWorkoutId;
    if (!title) continue;
    countByTitle.set(title, (countByTitle.get(title) || 0) + 1);
  }
  for (const s of completedSessions) {
    if (!loggedSessionIds.has(s.id)) {
      countByTitle.set(s.workoutTitle, (countByTitle.get(s.workoutTitle) || 0) + 1);
    }
  }
  let mostPerformedWorkout: string | null = null;
  let maxCount = 0;
  for (const [title, cnt] of countByTitle.entries()) {
    if (cnt > maxCount) {
      maxCount = cnt;
      mostPerformedWorkout = title;
    }
  }

  // Highest satisfaction workout
  const satByTitle = new Map<string, number[]>();
  for (const l of missionCompletedLogs) {
    const title = l.actualWorkoutTitle;
    const sat =
      typeof l.satisfaction === 'number'
        ? l.satisfaction
        : l.enjoymentRating && l.enjoymentRating in ENJOYMENT_TO_SATISFACTION_SCORE
        ? ENJOYMENT_TO_SATISFACTION_SCORE[l.enjoymentRating]
        : null;
    if (title && sat !== null) {
      const list = satByTitle.get(title) || [];
      list.push(sat);
      satByTitle.set(title, list);
    }
  }
  let highestSatisfactionWorkout: string | null = null;
  let bestAvgSat = 0;
  for (const [title, list] of satByTitle.entries()) {
    const avg = list.reduce((a, b) => a + b, 0) / list.length;
    if (avg > bestAvgSat) {
      bestAvgSat = avg;
      highestSatisfactionWorkout = title;
    }
  }

  // Discomfort records summary (user self-reported)
  const areaCounts = new Map<string, number>();
  for (const l of missionCompletedLogs) {
    const areas: DiscomfortArea[] = Array.isArray(l.discomfortAreas) && l.discomfortAreas.length > 0
      ? l.discomfortAreas
      : l.discomfortArea && l.discomfortArea !== '없음'
      ? [l.discomfortArea]
      : [];
    for (const a of areas) {
      if (a && a !== '없음') {
        areaCounts.set(a, (areaCounts.get(a) || 0) + 1);
      }
    }
  }
  const discomfortRecordsSummary = Array.from(areaCounts.entries()).map(
    ([area, count]) => `${area} (${count}회)`
  );

  let nextImprovementDirection =
    '지금의 주간 빈도와 강도를 유지하면서 새로운 2주 루틴을 이어가보세요.';
  if (discomfortRecordsSummary.length > 0) {
    nextImprovementDirection = `${Array.from(areaCounts.keys()).join('·')} 불편 기록이 있어 다음 2주에는 해당 부위 부담이 적은 대체 운동을 우선 배치하는 편이 좋아요.`;
  } else if (avgRpe !== null && avgRpe >= 7.5) {
    nextImprovementDirection =
      '평균 체감 강도(RPE)가 다소 높게 누적되어 다음 2주에는 강도를 한 단계 낮추거나 운동 시간을 20~30분대로 조절해보세요.';
  } else if (finalAchievementPct < 60 && totalTargetCount >= 3) {
    nextImprovementDirection =
      '주간 목표 횟수를 1회 정도 줄이거나 짧은 홈트 루틴을 섞으면 완주율을 훨씬 높일 수 있어요.';
  } else if (finalAchievementPct >= 80 && avgRpe !== null && avgRpe <= 5.0) {
    nextImprovementDirection =
      '목표 달성률과 회복 컨디션이 모두 안정적이에요. 다음 프로그램에서는 자세 점검 후 소폭 단계 상향을 고려할 수 있어요.';
  }

  return {
    totalTargetCount,
    completedPromisedCount,
    extraWorkoutCount,
    finalAchievementPct,
    adjustedAchievementPct,
    totalWorkoutMinutes,
    avgRpe,
    mostPerformedWorkout,
    highestSatisfactionWorkout,
    discomfortRecordsSummary,
    nextImprovementDirection,
    endedAt: now.toISOString(),
  };
}

export function autoCompleteExpiredMissionIfNeeded(
  mission: WorkoutMission,
  behaviorLogs: WorkoutBehaviorLog[] = [],
  now: Date = new Date()
): { mission: WorkoutMission; didAutoComplete: boolean } {
  if (mission.status !== 'active') {
    return { mission, didAutoComplete: false };
  }
  const todayStr = getSeoulTodayStr(now);
  if (todayStr <= mission.endDateStr) {
    return { mission, didAutoComplete: false };
  }

  const reconciled = reconcilePastDueSessions(mission, now).mission;
  const endSummary = computeMissionEndSummary(reconciled, behaviorLogs, now);
  return {
    mission: {
      ...reconciled,
      status: 'completed',
      endSummary,
      updatedAt: now.toISOString(),
    },
    didAutoComplete: true,
  };
}

export interface MascotMissionDialogue {
  mood: MascotMood;
  moodLabel: string;
  bubble: string;
}

export function getMascotMissionStatus(
  mission: WorkoutMission | null | undefined,
  metrics: MissionProgressMetrics | null,
  now: Date = new Date()
): MascotMissionDialogue {
  if (!mission || !metrics) {
    return {
      mood: 'curious',
      moodLabel: '약속 대기 중',
      bubble: '우리 일주일에 몇 번 볼까요?',
    };
  }

  if (mission.status === 'completed' || metrics.isMissionPeriodEnded) {
    return {
      mood: 'proud',
      moodLabel: '2주 완주 기념',
      bubble: '우리 벌써 2주 됐어요. 기념일인데 자세 한번 볼까요?',
    };
  }

  const seoulNow = getSeoulPartsFromDate(now);
  const todaySessions = mission.sessions.filter((s) => s.dateStr === seoulNow.dateStr);
  const todaySession =
    todaySessions.find((s) => s.status === 'in_progress') ||
    todaySessions.find((s) => s.status === 'scheduled' || s.status === 'rescheduled') ||
    todaySessions.find((s) => s.status === 'completed') ||
    todaySessions[0];

  if (todaySession?.status === 'in_progress') {
    const startMs = parseSeoulDateTimeMs(todaySession.dateStr, todaySession.startTime);
    const endMs = startMs + Math.max(10, todaySession.durationMin) * 60000;
    if (seoulNow.nowMs > endMs) {
      return {
        mood: 'waiting',
        moodLabel: '완료 체크 대기',
        bubble: '운동 끝났어요? 아직 체크가 없어서요.',
      };
    }
    return {
      mood: 'happy',
      moodLabel: '운동 중',
      bubble: '지금 멋지게 운동 중이죠? 끝나고 완료 체크 꼭 남겨주세요!',
    };
  }

  if (todaySession?.status === 'completed') {
    return {
      mood: 'proud',
      moodLabel: '약속 완료',
      bubble: '오늘도 약속 지켰네요. 제법 멋있어요.',
    };
  }

  if (todaySession?.status === 'rest') {
    return {
      mood: 'resting',
      moodLabel: '휴식 존중',
      bubble: '오늘은 쉬어요. 회복도 약속의 일부니까요.',
    };
  }

  if (todaySession && (todaySession.status === 'scheduled' || todaySession.status === 'rescheduled')) {
    const startMs = parseSeoulDateTimeMs(todaySession.dateStr, todaySession.startTime);
    const endMs = startMs + Math.max(10, todaySession.durationMin) * 60000;
    if (seoulNow.nowMs > endMs) {
      return {
        mood: 'waiting',
        moodLabel: '체크 대기',
        bubble: '운동 끝났어요? 아직 체크가 없어서요.',
      };
    }
    return {
      mood: 'happy',
      moodLabel: '오늘 약속',
      bubble: '오늘 저랑 운동하기로 한 거 기억하죠?',
    };
  }

  const hasPastUnchecked = mission.sessions.some((s) => {
    if (s.status !== 'scheduled' && s.status !== 'rescheduled') return false;
    const endMs = parseSeoulDateTimeMs(s.dateStr, s.startTime) + Math.max(10, s.durationMin) * 60000;
    return seoulNow.nowMs > endMs;
  });

  if (hasPastUnchecked || metrics.missedCount > 0) {
    return {
      mood: 'concerned',
      moodLabel: '기록 확인',
      bubble: '운동 끝났어요? 아직 체크가 없어서요.',
    };
  }

  return {
    mood: 'happy',
    moodLabel: '2주 프로그램',
    bubble: '오늘 저랑 운동하기로 한 거 기억하죠?',
  };
}
