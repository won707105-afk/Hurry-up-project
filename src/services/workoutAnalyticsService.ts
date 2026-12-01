import { ENJOYMENT_TO_SATISFACTION_SCORE } from '../config/workoutRecommendationConfig';
import {
  DiscomfortArea,
  MissionSession,
  RelativeIntensityRating,
  WorkoutBehaviorLog,
  WorkoutMission,
} from '../types';
import {
  getSeoulTodayStr,
  getSeoulWeekday,
  getTimeSlotBucketLabel,
  MONDAY_FIRST_WEEKDAYS,
  parseSeoulDateTimeMs,
  WEEKDAY_LABELS_KO,
} from '../utils/seoulTime';

export interface CumulativeWorkoutStats {
  completedProgramCount: number;
  cumulativeMissionAchievementPct: number | null;
  totalCompletedPromisedEnded: number;
  totalValidTargetEnded: number;
  totalWorkoutCount: number;
  totalWorkoutMinutes: number;
}

export interface MonthlyCalendarDayCell {
  dateStr: string;
  dayNum: number;
  weekday: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  hasCompletedWorkout: boolean;
  hasRestSession: boolean;
  completedCount: number;
  sessions: MissionSession[];
  logs: WorkoutBehaviorLog[];
}

export interface MonthlyWorkoutStats {
  yearMonth: string; // "YYYY-MM"
  year: number;
  month: number; // 1..12
  workoutCount: number;
  duePromisedTargetCount: number;
  duePromisedCompletedCount: number;
  monthlyAchievementPct: number | null;
  totalMinutes: number;
  avgRpe: number | null;
  calendarDays: MonthlyCalendarDayCell[];
}

export interface WorkoutTypeFrequencyItem {
  workoutTitle: string;
  count: number;
  totalMinutes: number;
  avgSatisfaction: number | null;
}

export interface WeeklyDurationPoint {
  weekLabel: string;
  minutes: number;
  count: number;
}

export interface RpeTrendPoint {
  label: string;
  dateStr: string;
  rpe: number;
  workoutTitle: string;
}

export interface RelativeIntensityBreakdownItem {
  label: RelativeIntensityRating;
  count: number;
  pct: number;
}

export type BodyMapPart = '목' | '어깨' | '허리' | '골반' | '무릎' | '발목' | '기타';

export interface BodyDiscomfortCountItem {
  part: BodyMapPart;
  count: number;
}

export interface ConsistencySlotRateItem {
  label: string;
  completed: number;
  total: number;
  ratePct: number;
}

export interface WorkoutBehaviorAnalyticsData {
  hasEnoughReviewData: boolean;
  totalCompletedLogs: number;
  frequencyByWorkout: WorkoutTypeFrequencyItem[];
  weeklyDurationTrend: WeeklyDurationPoint[];
  rpeTrend: RpeTrendPoint[];
  satisfactionByWorkout: { workoutTitle: string; avgSatisfaction: number; count: number }[];
  relativeIntensityBreakdown: RelativeIntensityBreakdownItem[];
  bodyDiscomfortCounts: BodyDiscomfortCountItem[];
  preferredWorkouts: WorkoutTypeFrequencyItem[];
  weekdayCompletionRates: ConsistencySlotRateItem[];
  timeSlotCompletionRates: ConsistencySlotRateItem[];
  feedbackSentences: string[];
}

function resolveLogSatisfaction(l: WorkoutBehaviorLog): number | null {
  if (typeof l.satisfaction === 'number' && Number.isFinite(l.satisfaction)) {
    return l.satisfaction;
  }
  if (l.enjoymentRating && l.enjoymentRating in ENJOYMENT_TO_SATISFACTION_SCORE) {
    return ENJOYMENT_TO_SATISFACTION_SCORE[l.enjoymentRating];
  }
  return null;
}

function normalizeDiscomfortPart(raw: DiscomfortArea): BodyMapPart | null {
  if (raw === '없음') return null;
  if (raw === '목/어깨') return '어깨';
  if (raw === '목' || raw === '어깨' || raw === '허리' || raw === '골반' || raw === '무릎' || raw === '발목' || raw === '기타') {
    return raw;
  }
  return '기타';
}

function getNormalizedDiscomfortParts(log: WorkoutBehaviorLog): BodyMapPart[] {
  const rawList: DiscomfortArea[] =
    Array.isArray(log.discomfortAreas) && log.discomfortAreas.length > 0
      ? log.discomfortAreas
      : log.discomfortArea
      ? [log.discomfortArea]
      : [];
  const mapped = rawList
    .map(normalizeDiscomfortPart)
    .filter((p): p is BodyMapPart => p !== null);
  return Array.from(new Set(mapped));
}

export function computeCumulativeWorkoutStats(
  missions: WorkoutMission[],
  behaviorLogs: WorkoutBehaviorLog[]
): CumulativeWorkoutStats {
  const completedMissions = missions.filter((m) => m.status === 'completed');
  let totalCompletedPromisedEnded = 0;
  let totalValidTargetEnded = 0;

  for (const m of completedMissions) {
    const completedCnt = m.sessions.filter((s) => s.status === 'completed').length;
    const validTarget = m.sessions.filter((s) => s.status !== 'rest').length;
    totalCompletedPromisedEnded += completedCnt;
    totalValidTargetEnded += validTarget;
  }

  const cumulativeMissionAchievementPct =
    totalValidTargetEnded > 0
      ? Math.min(100, Math.round((totalCompletedPromisedEnded / totalValidTargetEnded) * 100))
      : null;

  const completedLogs = behaviorLogs.filter((l) => l.outcome === 'completed');
  const loggedSessionKeys = new Set(
    completedLogs
      .filter((l) => !l.isExtraWorkout && l.missionId && l.sessionId)
      .map((l) => `${l.missionId}::${l.sessionId}`)
  );

  let unloggedSessionCount = 0;
  let unloggedSessionMinutes = 0;
  for (const m of missions) {
    for (const s of m.sessions) {
      if (s.status === 'completed' && !loggedSessionKeys.has(`${m.id}::${s.id}`)) {
        unloggedSessionCount += 1;
        unloggedSessionMinutes += s.durationMin || 0;
      }
    }
  }

  const logMinutes = completedLogs.reduce(
    (sum, l) => sum + (typeof l.actualDurationMin === 'number' ? l.actualDurationMin : 0),
    0
  );

  return {
    completedProgramCount: completedMissions.length,
    cumulativeMissionAchievementPct,
    totalCompletedPromisedEnded,
    totalValidTargetEnded,
    totalWorkoutCount: completedLogs.length + unloggedSessionCount,
    totalWorkoutMinutes: logMinutes + unloggedSessionMinutes,
  };
}

export function computeMonthlyWorkoutStats(
  yearMonth: string,
  missions: WorkoutMission[],
  behaviorLogs: WorkoutBehaviorLog[],
  now: Date = new Date()
): MonthlyWorkoutStats {
  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr) || 2026;
  const month = Number(mStr) || 1;
  const todayStr = getSeoulTodayStr(now);
  const nowMs = now.getTime();

  const monthLogs = behaviorLogs.filter(
    (l) => l.outcome === 'completed' && l.dateStr.startsWith(yearMonth)
  );
  const loggedSessionKeys = new Set(
    monthLogs
      .filter((l) => !l.isExtraWorkout && l.missionId && l.sessionId)
      .map((l) => `${l.missionId}::${l.sessionId}`)
  );

  const monthSessions: { missionId: string; session: MissionSession }[] = [];
  for (const m of missions) {
    if (m.status === 'canceled') continue;
    for (const s of m.sessions) {
      if (s.dateStr.startsWith(yearMonth)) {
        monthSessions.push({ missionId: m.id, session: s });
      }
    }
  }

  // Monthly mission achievement % counts ONLY due/past appointments in that month (never future!)
  let duePromisedTargetCount = 0;
  let duePromisedCompletedCount = 0;
  let unloggedCompletedCount = 0;
  let unloggedMinutes = 0;

  for (const { missionId, session } of monthSessions) {
    if (session.status === 'completed') {
      duePromisedTargetCount += 1;
      duePromisedCompletedCount += 1;
      if (!loggedSessionKeys.has(`${missionId}::${session.id}`)) {
        unloggedCompletedCount += 1;
        unloggedMinutes += session.durationMin || 0;
      }
      continue;
    }
    if (session.status === 'rest') {
      continue;
    }
    if (session.status === 'missed') {
      duePromisedTargetCount += 1;
      continue;
    }
    // scheduled / rescheduled / in_progress: only count if due/past in Asia/Seoul
    const endMs =
      parseSeoulDateTimeMs(session.dateStr, session.startTime) +
      Math.max(10, session.durationMin) * 60000;
    if (session.dateStr < todayStr || (session.dateStr === todayStr && nowMs >= endMs)) {
      duePromisedTargetCount += 1;
    }
  }

  const monthlyAchievementPct =
    duePromisedTargetCount > 0
      ? Math.min(100, Math.round((duePromisedCompletedCount / duePromisedTargetCount) * 100))
      : null;

  const logMinutes = monthLogs.reduce(
    (sum, l) => sum + (typeof l.actualDurationMin === 'number' ? l.actualDurationMin : 0),
    0
  );
  const rpeVals = monthLogs
    .map((l) => l.rpe)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const avgRpe =
    rpeVals.length > 0
      ? Number((rpeVals.reduce((a, b) => a + b, 0) / rpeVals.length).toFixed(1))
      : null;

  // Build Monday-first monthly calendar grid
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const firstDateStr = `${yearMonth}-01`;
  const firstWeekday = getSeoulWeekday(firstDateStr); // 0=Sun..6=Sat
  const leadingEmpty = (firstWeekday + 6) % 7; // Mon=0..Sun=6

  const calendarDays: MonthlyCalendarDayCell[] = [];
  for (let i = 0; i < leadingEmpty; i++) {
    calendarDays.push({
      dateStr: `pad-start-${i}`,
      dayNum: 0,
      weekday: (i + 1) % 7,
      isCurrentMonth: false,
      isToday: false,
      hasCompletedWorkout: false,
      hasRestSession: false,
      completedCount: 0,
      sessions: [],
      logs: [],
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${yearMonth}-${String(day).padStart(2, '0')}`;
    const daySessions = monthSessions
      .filter((entry) => entry.session.dateStr === dateStr)
      .map((entry) => entry.session);
    const dayLogs = behaviorLogs.filter((l) => l.dateStr === dateStr);
    const completedDayLogs = dayLogs.filter((l) => l.outcome === 'completed');
    const unloggedCompletedSessions = daySessions.filter(
      (s) =>
        s.status === 'completed' &&
        !completedDayLogs.some((l) => !l.isExtraWorkout && l.sessionId === s.id)
    );
    const completedCount = completedDayLogs.length + unloggedCompletedSessions.length;
    const hasRestSession =
      daySessions.some((s) => s.status === 'rest') ||
      dayLogs.some((l) => l.outcome === 'rest');

    calendarDays.push({
      dateStr,
      dayNum: day,
      weekday: getSeoulWeekday(dateStr),
      isCurrentMonth: true,
      isToday: dateStr === todayStr,
      hasCompletedWorkout: completedCount > 0,
      hasRestSession,
      completedCount,
      sessions: daySessions,
      logs: dayLogs,
    });
  }

  return {
    yearMonth,
    year,
    month,
    workoutCount: monthLogs.length + unloggedCompletedCount,
    duePromisedTargetCount,
    duePromisedCompletedCount,
    monthlyAchievementPct,
    totalMinutes: logMinutes + unloggedMinutes,
    avgRpe,
    calendarDays,
  };
}

export function computeWorkoutBehaviorAnalytics(
  missions: WorkoutMission[],
  behaviorLogs: WorkoutBehaviorLog[]
): WorkoutBehaviorAnalyticsData {
  const completedLogs = behaviorLogs
    .filter((l) => l.outcome === 'completed')
    .sort((a, b) => a.dateStr.localeCompare(b.dateStr));

  // 1. Frequency & satisfaction by workout title
  const byTitle = new Map<
    string,
    { count: number; minutes: number; satValues: number[] }
  >();
  for (const l of completedLogs) {
    const title = l.actualWorkoutTitle || l.plannedWorkoutId || '운동';
    const entry = byTitle.get(title) || { count: 0, minutes: 0, satValues: [] };
    entry.count += 1;
    entry.minutes += typeof l.actualDurationMin === 'number' ? l.actualDurationMin : 0;
    const sat = resolveLogSatisfaction(l);
    if (sat !== null) entry.satValues.push(sat);
    byTitle.set(title, entry);
  }

  const frequencyByWorkout: WorkoutTypeFrequencyItem[] = Array.from(byTitle.entries())
    .map(([workoutTitle, stat]) => ({
      workoutTitle,
      count: stat.count,
      totalMinutes: stat.minutes,
      avgSatisfaction:
        stat.satValues.length > 0
          ? Number((stat.satValues.reduce((a, b) => a + b, 0) / stat.satValues.length).toFixed(1))
          : null,
    }))
    .sort((a, b) => b.count - a.count);

  // 2. Weekly duration trend (ISO-week style bucket by Monday of dateStr)
  const weekMap = new Map<string, { minutes: number; count: number }>();
  for (const l of completedLogs) {
    const [y, m, d] = l.dateStr.split('-').map(Number);
    if (!y || !m || !d) continue;
    const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    const day = dt.getUTCDay();
    const diffToMon = (day + 6) % 7;
    dt.setUTCDate(dt.getUTCDate() - diffToMon);
    const wkKey = `${dt.getUTCMonth() + 1}/${dt.getUTCDate()}주`;
    const cur = weekMap.get(wkKey) || { minutes: 0, count: 0 };
    cur.minutes += typeof l.actualDurationMin === 'number' ? l.actualDurationMin : 0;
    cur.count += 1;
    weekMap.set(wkKey, cur);
  }
  const weeklyDurationTrend: WeeklyDurationPoint[] = Array.from(weekMap.entries())
    .slice(-6)
    .map(([weekLabel, stat]) => ({
      weekLabel,
      minutes: stat.minutes,
      count: stat.count,
    }));

  // 3. RPE trend (last 10 completed logs that recorded RPE)
  const rpeTrend: RpeTrendPoint[] = completedLogs
    .filter((l) => typeof l.rpe === 'number')
    .slice(-10)
    .map((l) => ({
      label: `${Number(l.dateStr.slice(5, 7))}.${Number(l.dateStr.slice(8, 10))}`,
      dateStr: l.dateStr,
      rpe: l.rpe as number,
      workoutTitle: l.actualWorkoutTitle || '운동',
    }));

  // 4. Satisfaction by workout
  const satisfactionByWorkout = frequencyByWorkout
    .filter((item) => item.avgSatisfaction !== null)
    .map((item) => ({
      workoutTitle: item.workoutTitle,
      avgSatisfaction: item.avgSatisfaction as number,
      count: item.count,
    }))
    .sort((a, b) => b.avgSatisfaction - a.avgSatisfaction);

  // 5. Relative intensity distribution
  const relOrder: RelativeIntensityRating[] = [
    '평소보다 쉬웠어요',
    '평소와 비슷했어요',
    '평소보다 힘들었어요',
    '처음 하는 운동이에요',
  ];
  const relCounts = new Map<RelativeIntensityRating, number>();
  let relTotal = 0;
  for (const l of completedLogs) {
    if (l.relativeIntensity && relOrder.includes(l.relativeIntensity)) {
      relCounts.set(l.relativeIntensity, (relCounts.get(l.relativeIntensity) || 0) + 1);
      relTotal += 1;
    }
  }
  const relativeIntensityBreakdown: RelativeIntensityBreakdownItem[] = relOrder.map((label) => {
    const count = relCounts.get(label) || 0;
    return {
      label,
      count,
      pct: relTotal > 0 ? Math.round((count / relTotal) * 100) : 0,
    };
  });

  // 6. Body discomfort self-reported counts
  const bodyParts: BodyMapPart[] = ['목', '어깨', '허리', '골반', '무릎', '발목', '기타'];
  const painMap = new Map<BodyMapPart, number>();
  for (const l of completedLogs) {
    for (const part of getNormalizedDiscomfortParts(l)) {
      painMap.set(part, (painMap.get(part) || 0) + 1);
    }
  }
  const bodyDiscomfortCounts: BodyDiscomfortCountItem[] = bodyParts.map((part) => ({
    part,
    count: painMap.get(part) || 0,
  }));

  // 7. Preferred workouts (top by high satisfaction & count)
  const preferredWorkouts = [...frequencyByWorkout]
    .sort((a, b) => {
      const satDiff = (b.avgSatisfaction ?? 0) - (a.avgSatisfaction ?? 0);
      return satDiff !== 0 ? satDiff : b.count - a.count;
    })
    .slice(0, 3);

  // 8. Weekday & Time-slot completion consistency from mission sessions (excluding rest & future)
  const todayStr = getSeoulTodayStr();
  const weekdayMap = new Map<number, { completed: number; total: number }>();
  const slotMap = new Map<string, { completed: number; total: number }>();

  for (const m of missions) {
    if (m.status === 'canceled') continue;
    for (const s of m.sessions) {
      if (s.status === 'rest') continue;
      if (s.dateStr > todayStr && s.status !== 'completed') continue;
      const wdCur = weekdayMap.get(s.weekday) || { completed: 0, total: 0 };
      wdCur.total += 1;
      if (s.status === 'completed') wdCur.completed += 1;
      weekdayMap.set(s.weekday, wdCur);

      const slotLabel = getTimeSlotBucketLabel(s.startTime);
      const slCur = slotMap.get(slotLabel) || { completed: 0, total: 0 };
      slCur.total += 1;
      if (s.status === 'completed') slCur.completed += 1;
      slotMap.set(slotLabel, slCur);
    }
  }

  const weekdayCompletionRates: ConsistencySlotRateItem[] = MONDAY_FIRST_WEEKDAYS.map((wd) => {
    const stat = weekdayMap.get(wd) || { completed: 0, total: 0 };
    return {
      label: WEEKDAY_LABELS_KO[wd],
      completed: stat.completed,
      total: stat.total,
      ratePct: stat.total > 0 ? Math.round((stat.completed / stat.total) * 100) : 0,
    };
  });

  const timeSlotCompletionRates: ConsistencySlotRateItem[] = [
    '오전 (06~11시)',
    '점심 (11~14시)',
    '오후 (14~18시)',
    '저녁 (18~22시)',
  ].map((slot) => {
    const stat = slotMap.get(slot) || { completed: 0, total: 0 };
    return {
      label: slot,
      completed: stat.completed,
      total: stat.total,
      ratePct: stat.total > 0 ? Math.round((stat.completed / stat.total) * 100) : 0,
    };
  });

  const hasEnoughReviewData = completedLogs.length >= 2;
  const feedbackSentences = generateBehaviorFeedback({
    completedLogs,
    satisfactionByWorkout,
    bodyDiscomfortCounts,
    timeSlotCompletionRates,
    rpeTrend,
  });

  return {
    hasEnoughReviewData,
    totalCompletedLogs: completedLogs.length,
    frequencyByWorkout,
    weeklyDurationTrend,
    rpeTrend,
    satisfactionByWorkout,
    relativeIntensityBreakdown,
    bodyDiscomfortCounts,
    preferredWorkouts,
    weekdayCompletionRates,
    timeSlotCompletionRates,
    feedbackSentences,
  };
}

function generateBehaviorFeedback(input: {
  completedLogs: WorkoutBehaviorLog[];
  satisfactionByWorkout: { workoutTitle: string; avgSatisfaction: number; count: number }[];
  bodyDiscomfortCounts: BodyDiscomfortCountItem[];
  timeSlotCompletionRates: ConsistencySlotRateItem[];
  rpeTrend: RpeTrendPoint[];
}): string[] {
  if (input.completedLogs.length < 2) {
    return [
      '아직 분석할 운동 리뷰 데이터가 충분하지 않아요.',
      '2회 이상 운동 완료 후 간단 리뷰를 남기면 나만의 패턴 피드백이 채워집니다.',
    ];
  }

  const lines: string[] = [];

  if (input.satisfactionByWorkout.length > 0) {
    const topSat = input.satisfactionByWorkout[0];
    lines.push(`${topSat.workoutTitle}의 평균 만족도가 ${topSat.avgSatisfaction}점(5점 만점)으로 가장 높아요.`);
  }

  const reportedPain = input.bodyDiscomfortCounts
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count);
  if (reportedPain.length > 0) {
    lines.push(
      `자가 보고 기준 ${reportedPain[0].part} 부위 불편이 ${reportedPain[0].count}회 기록되어 해당 부위 부담이 적은 운동을 우선 배치하는 편이 좋아요.`
    );
  } else if (input.rpeTrend.length >= 2) {
    const avg =
      input.rpeTrend.reduce((sum, p) => sum + p.rpe, 0) / input.rpeTrend.length;
    lines.push(`최근 평균 자각도(RPE)는 ${avg.toFixed(1)}/10으로 기록되어 있어요.`);
  }

  const activeSlots = input.timeSlotCompletionRates
    .filter((s) => s.total >= 2)
    .sort((a, b) => b.ratePct - a.ratePct);
  if (activeSlots.length > 0 && lines.length < 3) {
    lines.push(
      `${activeSlots[0].label} 시간대의 약속 완료율이 ${activeSlots[0].ratePct}%로 가장 꾸준했어요.`
    );
  }

  return lines.slice(0, 3);
}
