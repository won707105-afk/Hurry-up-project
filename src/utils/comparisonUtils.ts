import {
  FitnessAssessmentResult,
  NationalFitness100Input,
  PostureStatus,
  UserProfile,
} from '../types';

export const SCORE_AXIS_MIN = 0;
export const SCORE_AXIS_MAX = 100;

/**
 * Pilot reference scores (not epidemiological population means).
 * - Posture: pilot demo baseline 66 pts
 * - Fitness: matches normScore(ref, ref) = 70 in evaluateNationalFitness100()
 */
export const POSTURE_PILOT_REFERENCE_SCORE = 66;
export const FITNESS_PILOT_REFERENCE_SCORE = 70;
export const PILOT_CURVE_SD = 14;

/**
 * Computes normalized Gaussian bell height in [0, 1] at score x for N(mean, sd^2).
 */
export function gaussianDensity(
  score: number,
  mean: number,
  sd: number = PILOT_CURVE_SD
): number {
  if (!Number.isFinite(score) || !Number.isFinite(mean) || sd <= 0) return 0;
  const z = (score - mean) / sd;
  return Math.exp(-0.5 * z * z);
}

/**
 * Generates SVG area and stroke paths in a 1000x300 viewBox for x in [0, 100].
 * Peak height reaches 90% from bottom (y = 30 in 0..300 viewBox).
 */
export function buildGaussianSvgPaths(
  mean: number,
  sd: number = PILOT_CURVE_SD
): { linePath: string; areaPath: string } {
  const width = 1000;
  const height = 300;
  const maxAmplitude = 270; // 90% of 300
  const points: Array<{ x: number; y: number }> = [];

  for (let score = 0; score <= 100; score += 1) {
    const x = (score / 100) * width;
    const d = gaussianDensity(score, mean, sd);
    const y = Number((height - d * maxAmplitude).toFixed(2));
    points.push({ x, y });
  }

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  return { linePath, areaPath };
}

export interface ScoreZoneBand {
  label: string;
  from: number;
  to: number;
  barColor: string;
  textColor: string;
}

export interface ScoreComparisonSummary {
  hasNumericScore: boolean;
  score: number | null;
  referenceScore: number;
  referenceLabel: string;
  diffFromReference: number | null;
  axisPercent: number | null;
  referenceAxisPercent: number;
  bubbleCenterPercent: number | null;
  hasVerifiedCohortPercentile: false;
  headlineText: string;
  sublineText: string;
  sourceNotice: string;
  zones: ScoreZoneBand[];
}

export interface National100ItemComparison {
  key: keyof NationalFitness100Input;
  label: string;
  unit: string;
  measuredValue: number;
  referenceValue: number;
  diff: number;
  diffText: string;
  meetsReference: boolean;
}

/**
 * Converts a bottom-up percentile (e.g. 95th percentile = better than 95% of peers)
 * into a top-ratio percentage ("상위 N%"):
 *   상위 비율 = 100 - 백분위
 * Examples:
 *   95백분위 -> 상위 5%
 *   90백분위 -> 상위 10%
 *   75백분위 -> 상위 25%
 *   50백분위 -> 상위 50%
 */
export function percentileToTopPercent(percentile: number): number {
  if (!Number.isFinite(percentile)) return 50;
  const clamped = Math.max(0, Math.min(100, percentile));
  return Math.round(100 - clamped);
}

/**
 * Inverse helper: top-ratio percentage -> percentile.
 */
export function topPercentToPercentile(topPercent: number): number {
  if (!Number.isFinite(topPercent)) return 50;
  const clamped = Math.max(0, Math.min(100, topPercent));
  return Math.round(100 - clamped);
}

/**
 * Maps a score linearly onto [0, 100]% along the horizontal axis [min, max].
 * Ensures scores higher than reference render to the right, and lower to the left.
 */
export function computeScoreAxisPercent(
  score: number,
  min: number = SCORE_AXIS_MIN,
  max: number = SCORE_AXIS_MAX
): number {
  if (!Number.isFinite(score) || max <= min) return 0;
  const clamped = Math.max(min, Math.min(max, score));
  return Number((((clamped - min) / (max - min)) * 100).toFixed(2));
}

/**
 * Clamps only the floating label pill center so it never overflows the card horizontally,
 * while the triangle pointer and plotted marker dot remain locked at exact axisPercent%.
 */
export function clampBubbleCenterPercent(
  axisPercent: number,
  minEdgePct: number = 13,
  maxEdgePct: number = 87
): number {
  if (!Number.isFinite(axisPercent)) return 50;
  return Math.max(minEdgePct, Math.min(maxEdgePct, axisPercent));
}

export function formatScoreDiffText(diff: number, referenceLabel = '시범 참고값'): string {
  if (diff > 0) return `${referenceLabel} 대비 +${diff}점`;
  if (diff < 0) return `${referenceLabel} 대비 ${diff}점`;
  return `${referenceLabel}과 동일`;
}

export function buildPostureComparisonSummary(
  score: number | null,
  overallStatus?: PostureStatus
): ScoreComparisonSummary {
  const referenceScore = POSTURE_PILOT_REFERENCE_SCORE;
  const referenceAxisPercent = computeScoreAxisPercent(referenceScore);
  const zones: ScoreZoneBand[] = [
    { label: '심각', from: 0, to: 48, barColor: '#FECDD3', textColor: '#B91C1C' },
    { label: '위험', from: 48, to: 65, barColor: '#FED7AA', textColor: '#C2410C' },
    { label: '주의', from: 65, to: 82, barColor: '#FEF08A', textColor: '#A87100' },
    { label: '정상', from: 82, to: 100, barColor: '#A7F3D0', textColor: '#187A43' },
  ];

  if (score === null || !Number.isFinite(score)) {
    return {
      hasNumericScore: false,
      score: null,
      referenceScore,
      referenceLabel: '시범 참고값',
      diffFromReference: null,
      axisPercent: null,
      referenceAxisPercent,
      bubbleCenterPercent: null,
      hasVerifiedCohortPercentile: false,
      headlineText: '측정 필요',
      sublineText: '정면·측면 자세 촬영 후 점수를 비교할 수 있어요',
      sourceNotice:
        '허리UP! 종합 자세 점수(0~100점)는 실측 표본 분포가 구축되지 않아 참고값(66점) 기준 시범 정규분포 모형만 표시하며, 임의의 "상위 %"는 표시하지 않습니다.',
      zones,
    };
  }

  const diff = Math.round(score - referenceScore);
  const axisPercent = computeScoreAxisPercent(score);

  return {
    hasNumericScore: true,
    score,
    referenceScore,
    referenceLabel: '시범 참고값',
    diffFromReference: diff,
    axisPercent,
    referenceAxisPercent,
    bubbleCenterPercent: clampBubbleCenterPercent(axisPercent),
    hasVerifiedCohortPercentile: false,
    headlineText: formatScoreDiffText(diff, '시범 참고값'),
    sublineText: `내 점수 ${score}점 · 상태 '${overallStatus ?? '확인'}' · 참고 기준 ${referenceScore}점`,
    sourceNotice:
      '참고 기준 66점을 중심으로 그린 시범 정규분포 참고 곡선(가정 표준편차 14)입니다. 실측 또래 표본 통계가 아니므로 임의의 "상위 %"는 표시하지 않습니다.',
    zones,
  };
}

export function buildFitnessComparisonSummary(
  fitnessResult: FitnessAssessmentResult,
  user: UserProfile
): ScoreComparisonSummary {
  const referenceScore = FITNESS_PILOT_REFERENCE_SCORE;
  const referenceAxisPercent = computeScoreAxisPercent(referenceScore);
  const zones: ScoreZoneBand[] = [
    { label: '보완(위험)', from: 0, to: 60, barColor: '#FED7AA', textColor: '#C2410C' },
    { label: '주의', from: 60, to: 80, barColor: '#FEF08A', textColor: '#A87100' },
    { label: '양호(정상)', from: 80, to: 100, barColor: '#A7F3D0', textColor: '#187A43' },
  ];

  const isSurvey = fitnessResult.source === 'survey';
  const score = fitnessResult.totalScore;

  if (score === null || !Number.isFinite(score) || isSurvey) {
    return {
      hasNumericScore: false,
      score: null,
      referenceScore,
      referenceLabel: '시범 참고값',
      diffFromReference: null,
      axisPercent: null,
      referenceAxisPercent,
      bubbleCenterPercent: null,
      hasVerifiedCohortPercentile: false,
      headlineText: isSurvey ? '설문 기반 평가 (정량 점수 없음)' : '체력 측정 필요',
      sublineText: isSurvey
        ? `주관적 컨디션 '${fitnessResult.overallStatus}' · 국민체력100 직접 입력 시 점수 비교가 가능합니다`
        : '국민체력100 기록을 입력하면 참고 기준 대비 위치를 확인할 수 있어요',
      sourceNotice:
        '간접 설문 평가는 주관적 활동량·컨디션만 반영하며 정량 점수나 또래 백분위를 임의로 생성하지 않습니다.',
      zones,
    };
  }

  const diff = Math.round(score - referenceScore);
  const axisPercent = computeScoreAxisPercent(score);
  const ageNote =
    user.age >= 20 && user.age < 40
      ? `${user.gender} · 20~30대 참고 기준`
      : `${user.gender} · 현재 20~30대 시범 참고 기준 환산 적용`;

  return {
    hasNumericScore: true,
    score,
    referenceScore,
    referenceLabel: '시범 참고값',
    diffFromReference: diff,
    axisPercent,
    referenceAxisPercent,
    bubbleCenterPercent: clampBubbleCenterPercent(axisPercent),
    hasVerifiedCohortPercentile: false,
    headlineText: formatScoreDiffText(diff, '시범 참고값'),
    sublineText: `내 점수 ${score}점 (${ageNote} ${referenceScore}점 기준)`,
    sourceNotice:
      '국민체력100 입력값을 앱 내 20~30대 시범 참고값(환산 중심 70점)과 비교한 결과입니다. 공식 국민체력100 인증 등급 및 전 국민 백분위 표와는 별개이므로 임의의 "상위 %"를 표시하지 않습니다.',
    zones,
  };
}

export function buildNational100ItemComparisons(
  input: NationalFitness100Input,
  gender: '여성' | '남성',
  source: FitnessAssessmentResult['source']
): National100ItemComparison[] {
  if (source !== 'national100') return [];

  const specs: Array<{
    key: keyof NationalFitness100Input;
    label: string;
    unit: string;
    ref: number;
  }> = [
    { key: 'gripStrengthKg', label: '악력', unit: 'kg', ref: gender === '여성' ? 27 : 44 },
    { key: 'sitUpsCount', label: '윗몸말아올리기', unit: '회', ref: gender === '여성' ? 32 : 42 },
    { key: 'standingLongJumpCm', label: '제자리멀리뛰기', unit: 'cm', ref: gender === '여성' ? 165 : 220 },
    { key: 'sitAndReachCm', label: '앉아윗몸앞으로굽히기', unit: 'cm', ref: gender === '여성' ? 15 : 10 },
    { key: 'shuttleRunCount', label: '왕복오래달리기', unit: '회', ref: gender === '여성' ? 34 : 52 },
  ];

  const results: National100ItemComparison[] = [];
  for (const spec of specs) {
    const raw = input[spec.key]?.trim();
    if (!raw) continue;
    const val = Number(raw);
    if (!Number.isFinite(val)) continue;
    const diff = Number((val - spec.ref).toFixed(1));
    const sign = diff > 0 ? '+' : '';
    results.push({
      key: spec.key,
      label: spec.label,
      unit: spec.unit,
      measuredValue: val,
      referenceValue: spec.ref,
      diff,
      diffText: diff === 0 ? '기준 동일' : `참고 기준 ${sign}${diff}${spec.unit}`,
      meetsReference: diff >= 0,
    });
  }
  return results;
}
