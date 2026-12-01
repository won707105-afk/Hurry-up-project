import {
  BEHAVIOR_RECOMMENDATION_WEIGHTS,
  BEHAVIOR_RULE_THRESHOLDS,
  BEHAVIOR_TRANSITION_CONFIG,
  ENJOYMENT_TO_SATISFACTION_SCORE,
  FACTOR_LABELS,
  INITIAL_RECOMMENDATION_WEIGHTS,
  WORKOUT_ALGORITHM_VERSION,
} from '../config/workoutRecommendationConfig';
import { SCHEDULE_SPORT_CATALOG, WORKOUT_CATALOG } from '../data/demoData';
import {
  ExerciseGoalType,
  FitnessAssessmentResult,
  NextMissionProposal,
  PostureAnalysisRecord,
  PostureItemId,
  RecommendationFactorId,
  RecommendationFactorScore,
  RecommendationSnapshot,
  WeeklyFrequency,
  WorkoutBehaviorLog,
  WorkoutIntensity,
  WorkoutItem,
  WorkoutMission,
} from '../types';
import { getTimeSlotBucketLabel } from '../utils/seoulTime';

export interface RecommendationContext {
  posture: PostureAnalysisRecord | null;
  fitness: FitnessAssessmentResult;
  goalType: ExerciseGoalType;
  weeklyFrequency: WeeklyFrequency;
  behaviorLogs?: WorkoutBehaviorLog[];
  activeMission?: WorkoutMission | null;
  completedWorkoutIds?: string[];
}

export interface ScoredWorkout extends WorkoutItem {
  matchScore: number; // 0..100
  recommendedIntensity: WorkoutIntensity;
  recommendedDurationMin: number;
  recommendedFrequency: string;
  factorBreakdown: RecommendationFactorScore[];
  appliedRules: string[];
  rationaleSummary: string;
  algorithmVersion: string;
  behaviorBlendRatio: number;
  safetyHoldNote?: string;
}

export interface AdaptiveRecommendationResult {
  workouts: ScoredWorkout[];
  validCompletedLogCount: number;
  behaviorBlendRatio: number;
  appliedRules: string[];
  preferredTimeSlot: string | null;
  postureVerificationNote?: string;
  nextMissionProposal: NextMissionProposal | null;
  snapshot: RecommendationSnapshot;
}

const GOAL_CATEGORY_AFFINITY: Record<ExerciseGoalType, WorkoutItem['category'][]> = {
  posture: ['자세 교정', '유연성'],
  health: ['유산소', '자세 교정'],
  athletic: ['근력', '유산소'],
  body: ['근력', '유산소', '자세 교정'],
  stress: ['유연성', '유산소'],
};

const INTENSITY_ORDER: WorkoutIntensity[] = ['초급', '중급', '고급'];

function stepIntensityDown(level: WorkoutIntensity): WorkoutIntensity {
  const idx = INTENSITY_ORDER.indexOf(level);
  return idx > 0 ? INTENSITY_ORDER[idx - 1] : '초급';
}

function stepIntensityUp(level: WorkoutIntensity): WorkoutIntensity {
  const idx = INTENSITY_ORDER.indexOf(level);
  return idx >= 0 && idx < INTENSITY_ORDER.length - 1 ? INTENSITY_ORDER[idx + 1] : level;
}

function clampScore(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

/**
 * 유효 완료 기록 5회 미만 -> 0
 * 5회부터 전환 시작 -> 10회 도달 시 1.0 (100% 행동 가중치)
 */
export function computeBehaviorBlendRatio(validCompletedCount: number): number {
  const { startAtValidCompletions, fullAtValidCompletions } = BEHAVIOR_TRANSITION_CONFIG;
  if (validCompletedCount < startAtValidCompletions) return 0;
  if (validCompletedCount >= fullAtValidCompletions) return 1;
  // At 5 completions: starts > 0 (~16.7%), ramping smoothly to 1.0 at 10 completions
  const span = Math.max(1, fullAtValidCompletions - (startAtValidCompletions - 1));
  return Number(((validCompletedCount - (startAtValidCompletions - 1)) / span).toFixed(4));
}

function hasPostureUnverifiedStatus(posture: PostureAnalysisRecord | null): boolean {
  if (!posture) return false;
  if (posture.validationStatus === 'ai_unverified' || posture.markerSource === 'ai_estimated') {
    return true;
  }
  return Object.values(posture.items || {}).some((item) => item?.isProvisional);
}

function computePostureFitScore(
  workout: WorkoutItem,
  posture: PostureAnalysisRecord | null
): { score: number | null; matchedIssues: string[]; note: string } {
  if (!posture || !posture.items) {
    return { score: null, matchedIssues: [], note: '자세 측정 기록이 없어 가중치에서 제외됨' };
  }

  const allItems = Object.entries(posture.items) as [PostureItemId, PostureAnalysisRecord['items'][PostureItemId]][];
  const measurableItems = allItems.filter(
    ([, item]) => item && item.isMeasurable && item.status !== '측정불가'
  );

  if (measurableItems.length === 0) {
    return { score: null, matchedIssues: [], note: '측정 가능한 자세 지표가 없어 제외됨' };
  }

  const priorityIssues = measurableItems.filter(
    ([, item]) => item.status === '위험' || item.status === '심각' || item.status === '주의'
  );

  if (priorityIssues.length === 0) {
    // All measurable posture items are normal; maintenance alignment score
    const baseScore = workout.category === '자세 교정' || workout.category === '유연성' ? 84 : 74;
    return {
      score: baseScore,
      matchedIssues: [],
      note: '전반적으로 균형이 양호해 유지 루틴으로 반영됨',
    };
  }

  let earnedWeight = 0;
  let totalIssueWeight = 0;
  const matchedIssues: string[] = [];

  for (const [id, item] of priorityIssues) {
    // Provisional (unverified AI) posture contributes conservatively without inflating severity
    const severityWeight =
      item.isProvisional
        ? 1.0
        : item.status === '심각'
        ? 1.6
        : item.status === '위험'
        ? 1.35
        : 1.0;
    totalIssueWeight += severityWeight;
    if (workout.targetPostures.includes(id)) {
      earnedWeight += severityWeight;
      matchedIssues.push(item.name.replace(/\s*\(.*\)/, ''));
    }
  }

  const ratio = totalIssueWeight > 0 ? earnedWeight / totalIssueWeight : 0;
  const raw = 42 + ratio * 56;
  return {
    score: clampScore(raw),
    matchedIssues,
    note:
      matchedIssues.length > 0
        ? `${matchedIssues.join('·')} 개선 부위와 직접 일치`
        : '전신 밸런스 보조 적합도 반영',
  };
}

function computeFitnessFitScore(
  workout: WorkoutItem,
  fitness: FitnessAssessmentResult
): { score: number | null; matchedFitness: string[]; note: string } {
  const hasScore = fitness.totalScore !== null && Number.isFinite(fitness.totalScore);
  const hasWeaknesses = Array.isArray(fitness.weaknesses) && fitness.weaknesses.length > 0;

  if (!hasScore && !hasWeaknesses) {
    return { score: null, matchedFitness: [], note: '체력 평가 기록이 없어 가중치에서 제외됨' };
  }

  const weaknessText = fitness.weaknesses.map((w) => w.title).join(' ');
  let score = 58;
  const matches: string[] = [];

  if (weaknessText.includes('심폐') || weaknessText.includes('활동량')) {
    if (workout.targetFitness.includes('심폐지구력')) {
      score += 24;
      matches.push('심폐지구력');
    }
  }
  if (weaknessText.includes('코어') || weaknessText.includes('근지구력')) {
    if (workout.targetFitness.includes('근지구력') || workout.targetFitness.includes('전신근력')) {
      score += 24;
      matches.push('근지구력');
    }
  }
  if (weaknessText.includes('유연성') || weaknessText.includes('가동성')) {
    if (workout.targetFitness.includes('유연성')) {
      score += 22;
      matches.push('유연성');
    }
  }

  if (hasScore && (fitness.totalScore as number) < 65) {
    if (workout.intensity === '초급') score += 12;
    else if (workout.intensity === '고급') score -= 18;
  }

  return {
    score: clampScore(score),
    matchedFitness: matches,
    note:
      matches.length > 0
        ? `보완 필요 체력(${matches.join('·')})과 일치`
        : '현재 체력 수준에 무리 없는 구성',
  };
}

function computeGoalFitScore(
  workout: WorkoutItem,
  goalType: ExerciseGoalType
): { score: number | null; note: string } {
  if (!goalType) {
    return { score: null, note: '운동 목표 미입력으로 제외됨' };
  }
  const preferredCats = GOAL_CATEGORY_AFFINITY[goalType] || [];
  const idx = preferredCats.indexOf(workout.category);
  const score = idx === 0 ? 94 : idx === 1 ? 78 : idx >= 2 ? 66 : 48;
  return {
    score,
    note: idx === 0 ? '설정한 최우선 운동 목표와 일치' : '보조 목표 달성에 기여',
  };
}

function buildConciseSportReason(input: {
  workout: WorkoutItem;
  matchedPostures: string[];
  matchedFitness: string[];
  goalType: ExerciseGoalType;
  isHighSat: boolean;
  hasPainHold: boolean;
}): string {
  if (input.hasPainHold) {
    return '최근 불편 보고 기록이 있어 이번 추천에서는 가볍게 보류했어요.';
  }

  const cleanPostures = input.matchedPostures
    .map((p) => p.replace(/\s*차이$/, '').trim())
    .filter(Boolean)
    .slice(0, 2);
  const posturePhrase = cleanPostures.join('·');
  const fitnessPhrase = input.matchedFitness.slice(0, 2).join('·');

  switch (input.workout.id) {
    case 'pilates':
      if (posturePhrase) {
        return `${posturePhrase} 정렬 관리와 코어 안정성 향상에 도움이 돼요.`;
      }
      return fitnessPhrase
        ? `전신 정렬을 유지하면서 부족한 ${fitnessPhrase}을 보완하는 데 도움이 돼요.`
        : '척추 중립 정렬과 심부 코어 지지력을 기르는 데 도움이 돼요.';
    case 'yoga':
      if (posturePhrase && input.matchedFitness.includes('유연성')) {
        return `${posturePhrase} 균형과 부족한 유연성을 부드럽게 보완할 수 있어요.`;
      }
      if (posturePhrase) {
        return `굳은 근육을 이완해 ${posturePhrase} 균형과 관절 가동성을 돕습니다.`;
      }
      return '전신 유연성과 호흡 균형을 부드럽게 회복하는 데 도움이 돼요.';
    case 'swimming':
      if (posturePhrase && input.matchedFitness.includes('심폐지구력')) {
        return `관절 부담을 줄이면서 ${posturePhrase} 관리와 심폐지구력을 함께 기를 수 있어요.`;
      }
      if (input.matchedFitness.includes('심폐지구력')) {
        return '물의 부력으로 관절 부담을 줄이며 부족한 심폐지구력을 보완할 수 있어요.';
      }
      return posturePhrase
        ? `${posturePhrase} 움직임과 전신 순환을 고르게 개선하는 데 도움이 돼요.`
        : '관절 부담 없이 전신 근지구력과 심폐지구력을 기를 수 있어요.';
    case 'gym_weight':
      if (fitnessPhrase) {
        return `부족한 ${fitnessPhrase}을 체계적으로 보완해 자세 지지력을 높이는 데 도움이 돼요.`;
      }
      return posturePhrase
        ? `등과 하체 근력을 강화해 ${posturePhrase} 지지력을 보완할 수 있어요.`
        : '전신 근력과 기초 체력을 균형 있게 끌어올리는 데 도움이 돼요.';
    case 'running':
      return input.matchedFitness.includes('심폐지구력')
        ? '부족한 심폐지구력과 기초 활동량을 꾸준히 높이는 데 도움이 돼요.'
        : '규칙적인 호흡 리듬으로 심폐 체력과 활력을 기를 수 있어요.';
    case 'badminton':
      return posturePhrase
        ? `어깨와 상체 움직임을 넓혀 ${posturePhrase} 관리와 심폐지구력에 도움이 돼요.`
        : '순발력과 심폐지구력을 즐겁게 기르는 데 도움이 돼요.';
    case 'climbing':
      return posturePhrase
        ? `등·어깨 당기기 근력을 길러 ${posturePhrase} 지지력을 보완하는 데 도움이 돼요.`
        : '상체 근지구력과 전신 협응력을 고르게 기를 수 있어요.';
    case 'cycling':
      return input.matchedFitness.includes('심폐지구력')
        ? '무릎 부담을 낮추며 부족한 심폐지구력과 하체 지구력을 보완할 수 있어요.'
        : '하체 근지구력과 심폐 순환을 편안한 리듬으로 기르는 데 도움이 돼요.';
    case 'tennis':
      return '전신 협응력과 심폐지구력을 함께 기르며 활동적인 리듬을 만들 수 있어요.';
    case 'crossfit_intro':
      return fitnessPhrase
        ? `부족한 ${fitnessPhrase}을 전신 움직임으로 균형 있게 보완하는 데 도움이 돼요.`
        : '전신 근력과 체력을 다방면으로 끌어올리는 데 도움이 돼요.';
    case 'dance':
      return input.goalType === 'stress'
        ? '음악에 맞춰 전신을 움직이며 컨디션 회복과 유연성 향상에 도움이 돼요.'
        : '리듬감과 유연성, 유산소 체력을 즐겁게 기를 수 있어요.';
    case 'power_walking':
      return input.matchedFitness.includes('심폐지구력')
        ? '일상 속 부담 없이 기초 심폐지구력과 보행 리듬을 보완하는 데 도움이 돼요.'
        : '가벼운 강도로 바른 보행 습관과 기초 체력을 유지할 수 있어요.';
    case 'hiking':
      return '하체 지지력과 심폐지구력을 자연 속에서 꾸준히 기르는 데 도움이 돼요.';
    default:
      if (input.isHighSat) {
        return '이전 기록에서 만족도가 높아 꾸준히 이어가기 좋은 운동이에요.';
      }
      return `${input.workout.improveTags[0] || '전신 균형'}과 기초 체력 관리에 도움이 돼요.`;
  }
}

export function generateAdaptiveRecommendations(
  ctx: RecommendationContext
): AdaptiveRecommendationResult {
  const logs = ctx.behaviorLogs || [];
  const completedLogs = logs.filter((l) => l.outcome === 'completed');
  const validCompletedLogCount = completedLogs.length;
  const behaviorBlendRatio = computeBehaviorBlendRatio(validCompletedLogCount);
  const postureUnverified = hasPostureUnverifiedStatus(ctx.posture);

  // Aggregate global behavioral signals
  const longLogs = logs.filter((l) => {
    const id = l.actualWorkoutId || l.plannedWorkoutId;
    const knownDuration =
      WORKOUT_CATALOG.find((w) => w.id === id)?.durationMin ??
      SCHEDULE_SPORT_CATALOG.find((s) => s.id === id)?.defaultDurationMin ??
      0;
    return (
      (l.actualDurationMin ?? 0) >= BEHAVIOR_RULE_THRESHOLDS.longDurationMinThreshold ||
      knownDuration >= BEHAVIOR_RULE_THRESHOLDS.longDurationMinThreshold
    );
  });
  const longMissedCount = longLogs.filter((l) => l.outcome === 'missed').length;
  const longDurationMissRate = longLogs.length >= 2 ? longMissedCount / longLogs.length : 0;
  const preferShortDuration =
    longDurationMissRate >= BEHAVIOR_RULE_THRESHOLDS.longDurationMissRateThreshold;

  // High-completion time slot detection
  const timeSlotStats = new Map<string, { completed: number; total: number }>();
  for (const log of logs) {
    const slot = log.completedTimeSlot || log.plannedTimeSlot;
    if (!slot) continue;
    const bucket = getTimeSlotBucketLabel(slot);
    const cur = timeSlotStats.get(bucket) || { completed: 0, total: 0 };
    cur.total += 1;
    if (log.outcome === 'completed') cur.completed += 1;
    timeSlotStats.set(bucket, cur);
  }
  let preferredTimeSlot: string | null = null;
  let bestSlotScore = 0;
  for (const [bucket, stat] of timeSlotStats.entries()) {
    if (stat.completed >= BEHAVIOR_RULE_THRESHOLDS.minLogsForTimeSlotBoost) {
      const rate = stat.completed / Math.max(1, stat.total);
      const weighted = rate * 100 + stat.completed * 4;
      if (weighted > bestSlotScore) {
        bestSlotScore = weighted;
        preferredTimeSlot = bucket;
      }
    }
  }

  // Global repeated high RPE across recent logs
  const rpeLogs = completedLogs.filter((l) => typeof l.rpe === 'number');
  const highRpeTotal = rpeLogs.filter(
    (l) => (l.rpe as number) >= BEHAVIOR_RULE_THRESHOLDS.highRpeThreshold
  ).length;
  const globalHighRpeFatigue = highRpeTotal >= BEHAVIOR_RULE_THRESHOLDS.highRpeMinOccurrences;

  // Detect disliked categories / target postures for alternative suggestion
  const lowSatTargetPostures = new Set<PostureItemId>();
  const lowSatWorkoutIds = new Set<string>();
  const highSatWorkoutIds = new Set<string>();
  const discomfortWorkoutIds = new Set<string>();

  const resolveSatisfaction = (l: WorkoutBehaviorLog): number | null => {
    if (typeof l.satisfaction === 'number' && Number.isFinite(l.satisfaction)) {
      return l.satisfaction;
    }
    if (l.enjoymentRating && l.enjoymentRating in ENJOYMENT_TO_SATISFACTION_SCORE) {
      return ENJOYMENT_TO_SATISFACTION_SCORE[l.enjoymentRating];
    }
    return null;
  };

  const resolveDiscomfortReported = (l: WorkoutBehaviorLog): boolean => {
    if (l.hasDiscomfort === true) return true;
    if (Array.isArray(l.discomfortAreas) && l.discomfortAreas.some((a) => a && a !== '없음')) {
      return true;
    }
    return Boolean(l.discomfortArea && l.discomfortArea !== '없음');
  };

  for (const w of WORKOUT_CATALOG) {
    const wLogs = logs.filter((l) => (l.actualWorkoutId || l.plannedWorkoutId) === w.id);
    const satVals = wLogs.map(resolveSatisfaction).filter((v): v is number => v !== null);
    if (satVals.length > 0) {
      const avgSat = satVals.reduce((acc, v) => acc + v, 0) / satVals.length;
      if (avgSat <= BEHAVIOR_RULE_THRESHOLDS.lowSatisfactionMax) {
        lowSatWorkoutIds.add(w.id);
        w.targetPostures.forEach((p) => lowSatTargetPostures.add(p));
      } else if (avgSat >= BEHAVIOR_RULE_THRESHOLDS.highSatisfactionMin) {
        highSatWorkoutIds.add(w.id);
      }
    }
    if (wLogs.some(resolveDiscomfortReported)) {
      discomfortWorkoutIds.add(w.id);
    }
  }

  const globalAppliedRules = new Set<string>();
  if (validCompletedLogCount < BEHAVIOR_TRANSITION_CONFIG.startAtValidCompletions) {
    globalAppliedRules.add('행동 기록 5회 미만 · 자세/체력/목표 초기 가중치 적용');
  } else if (validCompletedLogCount < BEHAVIOR_TRANSITION_CONFIG.fullAtValidCompletions) {
    globalAppliedRules.add(
      `행동 전환 구간 (${validCompletedLogCount}/10회) · 행동 가중치 ${Math.round(behaviorBlendRatio * 100)}% 반영`
    );
  } else {
    globalAppliedRules.add('행동 데이터 충분히 누적(10회+) · 행동 반영 가중치 100% 적용');
  }
  if (postureUnverified) {
    globalAppliedRules.add('미검증 AI 자세(CVA/FSA)는 강도 상향 근거로 단독 사용하지 않음');
  }
  if (preferShortDuration) {
    globalAppliedRules.add('장시간 운동 미완료율 상승 감지 · 15~25분 짧은 루틴 우선');
  }
  if (globalHighRpeFatigue) {
    globalAppliedRules.add('반복 고강도(RPE 7.5+) 기록 감지 · 추천 강도/시간 하향 조절');
  }
  if (preferredTimeSlot) {
    globalAppliedRules.add(`완료율 높은 시간대 감지: ${preferredTimeSlot}`);
  }
  if (discomfortWorkoutIds.size > 0) {
    globalAppliedRules.add('통증/불편 보고 운동은 추천에서 일시 보류');
  }

  // Blended target weights before missing-value renormalization
  const baseWeights: Record<RecommendationFactorId, number> = {
    postureFit:
      INITIAL_RECOMMENDATION_WEIGHTS.postureFit * (1 - behaviorBlendRatio) +
      BEHAVIOR_RECOMMENDATION_WEIGHTS.postureFit * behaviorBlendRatio,
    fitnessFit:
      INITIAL_RECOMMENDATION_WEIGHTS.fitnessFit * (1 - behaviorBlendRatio) +
      BEHAVIOR_RECOMMENDATION_WEIGHTS.fitnessFit * behaviorBlendRatio,
    goalFit:
      INITIAL_RECOMMENDATION_WEIGHTS.goalFit * (1 - behaviorBlendRatio) +
      BEHAVIOR_RECOMMENDATION_WEIGHTS.goalFit * behaviorBlendRatio,
    preference: BEHAVIOR_RECOMMENDATION_WEIGHTS.preference * behaviorBlendRatio,
    intensityFit: BEHAVIOR_RECOMMENDATION_WEIGHTS.intensityFit * behaviorBlendRatio,
    sustainability: BEHAVIOR_RECOMMENDATION_WEIGHTS.sustainability * behaviorBlendRatio,
  };

  const scored: ScoredWorkout[] = WORKOUT_CATALOG.map((workout) => {
    const wLogs = logs.filter((l) => (l.actualWorkoutId || l.plannedWorkoutId) === workout.id);
    const wCompleted = wLogs.filter((l) => l.outcome === 'completed');
    const wRpeLogs = wCompleted.filter((l) => typeof l.rpe === 'number');
    const wSatVals = wCompleted.map(resolveSatisfaction).filter((v): v is number => v !== null);
    const wReIntentVals = wCompleted
      .map((l): boolean | null => {
        if (typeof l.reparticipationIntent === 'boolean') return l.reparticipationIntent;
        if (l.reparticipationPreference === '또 하고 싶어요') return true;
        if (l.reparticipationPreference === '다른 운동을 해보고 싶어요') return false;
        return null;
      })
      .filter((v): v is boolean => v !== null);
    const hasPainHold = discomfortWorkoutIds.has(workout.id);
    const isLowSat = lowSatWorkoutIds.has(workout.id);
    const isHighSat = highSatWorkoutIds.has(workout.id);

    const workoutRules: string[] = [];

    // 1~3. Core physical factors
    const postureEval = computePostureFitScore(workout, ctx.posture);
    const fitnessEval = computeFitnessFitScore(workout, ctx.fitness);
    const goalEval = computeGoalFitScore(workout, ctx.goalType);

    // 4. Preference factor (ONLY included if user actually left satisfaction or re-intent; skipped fields never become 0)
    let prefScore: number | null = null;
    let prefNote = '선호도 피드백 미입력으로 가중치에서 제외됨';
    if (wSatVals.length > 0 || wReIntentVals.length > 0) {
      const satNorm =
        wSatVals.length > 0
          ? ((wSatVals.reduce((a, b) => a + b, 0) / wSatVals.length - 1) / 4) * 100
          : null;
      const intentNorm =
        wReIntentVals.length > 0
          ? (wReIntentVals.filter(Boolean).length / wReIntentVals.length) * 100
          : null;
      const parts = [satNorm, intentNorm].filter((x): x is number => x !== null);
      prefScore = clampScore(parts.reduce((a, b) => a + b, 0) / parts.length);
      if (isHighSat) {
        prefNote = '높은 만족도·재참여 의사로 우선순위 상향';
        workoutRules.push('만족도 우수 운동 상향');
      } else if (isLowSat) {
        prefNote = '낮은 만족도로 대체 운동을 우선 제안';
        workoutRules.push('저만족 운동 하향 · 유사 효과 운동 대체');
      } else {
        prefNote = '직접 남긴 만족도·재참여 의사 반영';
      }
    } else if (
      lowSatTargetPostures.size > 0 &&
      !isLowSat &&
      workout.targetPostures.some((p) => lowSatTargetPostures.has(p))
    ) {
      // Alternative workout sharing target posture with a disliked workout
      prefScore = 88;
      prefNote = '만족도가 낮았던 운동과 같은 부위를 보완하는 대체 추천';
      workoutRules.push('유사 효과 대체 운동 가산');
    }

    // 5. Intensity Fit factor (ONLY if RPE logs exist)
    let intensityFitScore: number | null = null;
    let intensityNote = '자각도(RPE) 데이터 미입력으로 가중치에서 제외됨';
    let recIntensity: WorkoutIntensity = workout.intensity;
    let recDuration = workout.durationMin;

    const workoutHighRpeCount = wRpeLogs.filter(
      (l) => (l.rpe as number) >= BEHAVIOR_RULE_THRESHOLDS.highRpeThreshold
    ).length;

    if (wRpeLogs.length > 0 || (rpeLogs.length > 0 && behaviorBlendRatio > 0)) {
      const avgRpe =
        wRpeLogs.length > 0
          ? wRpeLogs.reduce((a, b) => a + (b.rpe as number), 0) / wRpeLogs.length
          : rpeLogs.reduce((a, b) => a + (b.rpe as number), 0) / rpeLogs.length;

      // Ideal sustainable RPE sits around 4.0 ~ 6.5
      const distFromSweetSpot = Math.abs(avgRpe - 5.2);
      intensityFitScore = clampScore(95 - distFromSweetSpot * 14);
      intensityNote = `평균 RPE ${avgRpe.toFixed(1)} 기준 적정 강도 반영`;

      if (workoutHighRpeCount >= BEHAVIOR_RULE_THRESHOLDS.highRpeMinOccurrences || (globalHighRpeFatigue && workout.intensity !== '초급')) {
        recIntensity = stepIntensityDown(workout.intensity);
        recDuration = Math.max(15, Math.round((workout.durationMin * 0.75) / 5) * 5);
        intensityFitScore = clampScore((intensityFitScore ?? 70) - 18);
        intensityNote = '반복 높은 RPE 감지로 강도·시간 하향 제안';
        workoutRules.push('고강도 RPE 반복으로 강도·시간 조정');
      } else if (
        // Upgrade intensity proposal ONLY when RPE is comfortable AND high satisfaction AND posture is not unverified
        !postureUnverified &&
        wCompleted.length >= BEHAVIOR_RULE_THRESHOLDS.minCompletionsForUpgradeProposal &&
        wRpeLogs.length >= 2 &&
        avgRpe <= BEHAVIOR_RULE_THRESHOLDS.comfortableRpeForUpgradeMax &&
        wSatVals.length > 0 &&
        wSatVals.every((v) => v >= 4) &&
        !hasPainHold
      ) {
        recIntensity = stepIntensityUp(workout.intensity);
        intensityNote = '낮은 자각도(RPE≤5)+고만족 지속으로 단계적 상향 가능';
        workoutRules.push('적정 RPE+고만족 충족 시 소폭 강도 상향');
      }
    }

    // Never raise intensity purely on high completion rate or unverified posture
    if (postureUnverified && recIntensity !== workout.intensity && INTENSITY_ORDER.indexOf(recIntensity) > INTENSITY_ORDER.indexOf(workout.intensity)) {
      recIntensity = workout.intensity;
    }

    // 6. Sustainability factor
    let sustainabilityScore: number | null = null;
    let sustainabilityNote = '지속 가능성 데이터 부족으로 제외됨';
    if (wLogs.length > 0 || (logs.length >= 2 && behaviorBlendRatio > 0)) {
      const targetList = wLogs.length > 0 ? wLogs : logs;
      const doneRate =
        targetList.filter((l) => l.outcome === 'completed').length / Math.max(1, targetList.length);
      let sScore = 40 + doneRate * 55;
      if (preferShortDuration) {
        if (workout.durationMin <= 25) {
          sScore = Math.min(100, sScore + 18);
          sustainabilityNote = '짧은 시간(≤25분)으로 완주 가능성이 높음';
          workoutRules.push('짧은 시간 루틴 가산');
        } else if (workout.durationMin >= BEHAVIOR_RULE_THRESHOLDS.longDurationMinThreshold) {
          sScore = Math.max(15, sScore - 22);
          recDuration = Math.min(recDuration, 30);
          sustainabilityNote = '긴 운동 시간 미완료 이력 반영 · 시간 단축 권장';
          workoutRules.push('장시간 미완료 반영 · 시간 단축 제안');
        } else {
          sustainabilityNote = `완료율 ${Math.round(doneRate * 100)}% 반영`;
        }
      } else {
        sustainabilityNote = `완료율 ${Math.round(doneRate * 100)}% 기반 지속성 반영`;
      }
      sustainabilityScore = clampScore(sScore);
    }

    const rawFactors: {
      id: RecommendationFactorId;
      rawScore: number | null;
      note: string;
    }[] = [
      { id: 'postureFit', rawScore: postureEval.score, note: postureEval.note },
      { id: 'fitnessFit', rawScore: fitnessEval.score, note: fitnessEval.note },
      { id: 'goalFit', rawScore: goalEval.score, note: goalEval.note },
      { id: 'preference', rawScore: prefScore, note: prefNote },
      { id: 'intensityFit', rawScore: intensityFitScore, note: intensityNote },
      { id: 'sustainability', rawScore: sustainabilityScore, note: sustainabilityNote },
    ];

    // Missing optional items are omitted & active weights renormalized to sum to 1.0
    const activeWeightSum = rawFactors.reduce(
      (sum, f) => sum + (f.rawScore !== null && baseWeights[f.id] > 0 ? baseWeights[f.id] : 0),
      0
    );

    const factorBreakdown: RecommendationFactorScore[] = rawFactors.map((f) => {
      const bw = baseWeights[f.id];
      const included = f.rawScore !== null && bw > 0 && activeWeightSum > 0;
      const effectiveWeight = included ? bw / activeWeightSum : 0;
      return {
        id: f.id,
        label: FACTOR_LABELS[f.id],
        rawScore: f.rawScore,
        baseWeight: Number(bw.toFixed(3)),
        effectiveWeight: Number(effectiveWeight.toFixed(3)),
        included,
        note: f.note,
      };
    });

    let finalScore =
      activeWeightSum > 0
        ? factorBreakdown.reduce(
            (sum, fb) => sum + (fb.included && fb.rawScore !== null ? fb.rawScore * fb.effectiveWeight : 0),
            0
          )
        : 60;

    // Gentle deterministic tie-breaker aligned with initial posture goal experience
    if (behaviorBlendRatio === 0 && ctx.goalType === 'posture') {
      if (workout.id === 'pilates') finalScore += 6;
      else if (workout.id === 'swimming') finalScore += 3;
      else if (workout.id === 'crossfit_intro') finalScore += 1;
    }

    // Pain / discomfort safety hold: heavily demote from top picks and mark hold note
    let safetyHoldNote: string | undefined;
    if (hasPainHold) {
      finalScore = Math.min(finalScore, 28);
      safetyHoldNote = '최근 통증·불편 보고로 이번 추천에서 일시 보류되었어요.';
      workoutRules.push('신체 불편 보고로 추천 일시 보류');
    }

    const reasonText = buildConciseSportReason({
      workout,
      matchedPostures: postureEval.matchedIssues,
      matchedFitness: fitnessEval.matchedFitness,
      goalType: ctx.goalType,
      isHighSat,
      hasPainHold,
    });

    const rationaleSummary = factorBreakdown
      .filter((f) => f.included)
      .map((f) => `${f.label} ${Math.round(f.effectiveWeight * 100)}%`)
      .join(' · ');

    return {
      ...workout,
      matchScore: clampScore(finalScore),
      recommendedIntensity: recIntensity,
      recommendedDurationMin: recDuration,
      recommendedFrequency: ctx.weeklyFrequency,
      factorBreakdown,
      appliedRules: Array.from(new Set([...globalAppliedRules, ...workoutRules])),
      rationaleSummary,
      algorithmVersion: WORKOUT_ALGORITHM_VERSION,
      behaviorBlendRatio,
      safetyHoldNote,
      recommendationReason: reasonText,
    };
  });

  const sorted = scored.sort((a, b) => b.matchScore - a.matchScore);
  const top3 = sorted.slice(0, 3);
  const appliedRules = Array.from(globalAppliedRules);

  // Never auto-modify an active mission; emit an optional proposal for the NEXT mission
  let nextMissionProposal: NextMissionProposal | null = null;
  if (ctx.activeMission && ctx.activeMission.status === 'active') {
    if (globalHighRpeFatigue || preferShortDuration || discomfortWorkoutIds.size > 0) {
      nextMissionProposal = {
        shouldPropose: true,
        title: '다음 2주 약속에는 루틴을 살짝 가볍게 조정해볼까요?',
        reason: globalHighRpeFatigue
          ? '최근 운동 강도(RPE)가 높게 누적되어 다음 약속에서는 초급 강도나 짧은 시간으로 조절하는 것을 제안해요.'
          : preferShortDuration
          ? '40분 이상 긴 약속의 미완료율이 높아 다음 약속은 20~25분 루틴을 추천해요.'
          : '불편이 보고된 동작은 제외하고 회복 중심 운동으로 다음 약속을 제안할게요.',
        suggestedDurationMin: preferShortDuration ? 20 : 30,
        suggestedIntensity: globalHighRpeFatigue ? '초급' : undefined,
        suggestedTimeSlot: preferredTimeSlot || undefined,
      };
    }
  }

  const postureVerificationNote = postureUnverified
    ? '현재 CVA·FSA는 AI 참고치로, 이를 근거로 운동 강도를 상향하지 않았습니다.'
    : undefined;

  const snapshot: RecommendationSnapshot = {
    id: `rec-${Date.now()}`,
    algorithmVersion: WORKOUT_ALGORITHM_VERSION,
    generatedAt: new Date().toISOString(),
    validCompletedLogCount,
    behaviorBlendRatio,
    ...(postureVerificationNote ? { postureVerificationNote } : {}),
    appliedRules,
    top3: top3.map((w) => ({
      workoutId: w.id,
      workoutTitle: w.title,
      score: w.matchScore,
      recommendedIntensity: w.recommendedIntensity,
      recommendedDurationMin: w.recommendedDurationMin,
      recommendedWeeklyFrequency: w.recommendedFrequency,
      reason: w.recommendationReason || '',
      factorBreakdown: w.factorBreakdown,
    })),
  };

  return {
    workouts: sorted,
    validCompletedLogCount,
    behaviorBlendRatio,
    appliedRules,
    preferredTimeSlot,
    postureVerificationNote,
    nextMissionProposal,
    snapshot,
  };
}

export function generateRuleBasedRecommendations(ctx: RecommendationContext): ScoredWorkout[] {
  return generateAdaptiveRecommendations(ctx).workouts;
}

export async function getPersonalizedWorkouts(ctx: RecommendationContext): Promise<ScoredWorkout[]> {
  return generateAdaptiveRecommendations(ctx).workouts;
}
