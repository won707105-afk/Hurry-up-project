import { RecommendationFactorId } from '../types';

/**
 * 허리UP! 행동 반영형 맞춤 운동 추천 알고리즘 설정 파일 (Pure TypeScript · Gemini API 미사용)
 * 가중치와 전환 기준은 이 파일에서 바로 조정할 수 있습니다.
 */
export const WORKOUT_ALGORITHM_VERSION = 'adaptive-ts-v1.0.0';

/** 초기 사용자(유효 완료 기록 5회 미만) 기본 가중치 합계 = 1.00 */
export const INITIAL_RECOMMENDATION_WEIGHTS: Record<RecommendationFactorId, number> = {
  postureFit: 0.4,
  fitnessFit: 0.35,
  goalFit: 0.25,
  preference: 0,
  intensityFit: 0,
  sustainability: 0,
};

/** 행동 누적 사용자(유효 완료 기록 10회 이상) 100% 반영 가중치 합계 = 1.00 */
export const BEHAVIOR_RECOMMENDATION_WEIGHTS: Record<RecommendationFactorId, number> = {
  postureFit: 0.25,
  fitnessFit: 0.2,
  goalFit: 0.15,
  preference: 0.2,
  intensityFit: 0.1,
  sustainability: 0.1,
};

/**
 * 행동 반영 전환 임계값:
 * - validCompletedCount < 5: 초기 가중치 100%
 * - validCompletedCount === 5: 행동 가중치 전환 시작
 * - validCompletedCount >= 10: 행동 가중치 100%
 */
export const BEHAVIOR_TRANSITION_CONFIG = {
  startAtValidCompletions: 5,
  fullAtValidCompletions: 10,
} as const;

export const BEHAVIOR_RULE_THRESHOLDS = {
  highSatisfactionMin: 4.0,
  lowSatisfactionMax: 2.5,
  highRpeThreshold: 7.5,
  highRpeMinOccurrences: 2,
  longDurationMinThreshold: 40,
  longDurationMissRateThreshold: 0.4,
  minLogsForTimeSlotBoost: 2,
  comfortableRpeForUpgradeMax: 5.0,
  minCompletionsForUpgradeProposal: 4,
} as const;

export const FACTOR_LABELS: Record<RecommendationFactorId, string> = {
  postureFit: '자세 개선 적합도',
  fitnessFit: '체력 수준 적합도',
  goalFit: '운동 목표 일치도',
  preference: '운동 선호도',
  intensityFit: '운동 강도 적합도',
  sustainability: '운동 지속 가능성',
};

export const RECOMMENDATION_CONFIG_NOTICE =
  '현재 추천 가중치(초기 40/35/25 → 누적 25/20/15/20/10/10)와 행동 전환 기준(5회 시작·10회 완료)은 임상 검증이 완료된 의학 기준이 아닌 개발 설정값입니다.';

export const ENJOYMENT_TO_SATISFACTION_SCORE = {
  '완전 재밌어요': 5,
  '나쁘지 않았어요': 4,
  '그냥 그래요': 3,
  '좀 지루해요': 2,
  '다시 하고 싶지 않아요': 1,
} as const;
