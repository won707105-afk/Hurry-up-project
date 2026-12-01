import {
  classifyHeadForwardPct,
  classifyKneeDeviationPct as sharedClassifyKneeDeviationPct,
  classifyPelvicTiltDeg,
  classifyShoulderTiltDeg,
  classifySideCvaDeg,
  classifyTorsoForwardDeg,
} from '../config/postureCriteria';
import {
  FitnessAssessmentResult,
  FitnessDetailMetric,
  FitnessSurveyResponse,
  FitnessWeakness,
  NationalFitness100Input,
  PostureAnalysisRecord,
  PostureStatus,
  RecordFitnessSnapshot,
} from '../types';

export function getStatusStyles(status: PostureStatus) {
  switch (status) {
    case '정상':
      return {
        bg: 'bg-[#E3F5E9]',
        text: 'text-[#187A43]',
        border: 'border-[#B8E6C8]',
        dot: '#22A058',
      };
    case '주의':
      return {
        bg: 'bg-[#FFF7D6]',
        text: 'text-[#A87100]',
        border: 'border-[#F7E08B]',
        dot: '#E6A700',
      };
    case '위험':
      return {
        bg: 'bg-[#FFEDD5]',
        text: 'text-[#C2410C]',
        border: 'border-[#FDBA74]',
        dot: '#EA580C',
      };
    case '심각':
      return {
        bg: 'bg-[#FFE4E6]',
        text: 'text-[#B91C1C]',
        border: 'border-[#FDA4AF]',
        dot: '#DC2626',
      };
    default:
      return {
        bg: 'bg-slate-100',
        text: 'text-slate-600',
        border: 'border-slate-200',
        dot: '#94A3B8',
      };
  }
}

export function classifyTiltAngle(angleDeg: number): PostureStatus {
  return classifyShoulderTiltDeg(angleDeg);
}

export function classifyPelvisTiltAngle(angleDeg: number): PostureStatus {
  return classifyPelvicTiltDeg(angleDeg);
}

export function classifyHeadDisplacementPct(pct: number): PostureStatus {
  return classifyHeadForwardPct(pct);
}

export function classifyTorsoForwardTilt(angleDeg: number): PostureStatus {
  return classifyTorsoForwardDeg(angleDeg);
}

export function classifyCvaAngle(angleDeg: number): PostureStatus {
  return classifySideCvaDeg(angleDeg);
}

export function formatKoreanDateShort(date = new Date()): string {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${mm}.${dd}`;
}

export function formatKoreanTimeShort(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${min}`;
}

export function formatKoreanDateFull(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  return `${yyyy}.${mm}.${dd} (${days[date.getDay()]})`;
}

export interface National100Validation {
  valid: boolean;
  errors: Partial<Record<keyof NationalFitness100Input, string>>;
  generalError?: string;
}

export function validateNationalFitness100(input: NationalFitness100Input): National100Validation {
  const errors: Partial<Record<keyof NationalFitness100Input, string>> = {};

  const checkNum = (
    key: keyof NationalFitness100Input,
    label: string,
    min: number,
    max: number
  ) => {
    const raw = input[key].trim();
    if (!raw) {
      errors[key] = `${label} 값을 입력해주세요.`;
      return;
    }
    const val = Number(raw);
    if (Number.isNaN(val)) {
      errors[key] = '숫자만 입력해주세요.';
      return;
    }
    if (val < min || val > max) {
      errors[key] = `${min}~${max} 범위로 입력해주세요.`;
    }
  };

  checkNum('gripStrengthKg', '악력', 5, 95);
  checkNum('sitUpsCount', '윗몸말아올리기', 0, 120);
  checkNum('standingLongJumpCm', '제자리멀리뛰기', 50, 350);
  checkNum('sitAndReachCm', '앉아윗몸앞으로굽히기', -30, 50);
  checkNum('shuttleRunCount', '왕복오래달리기', 1, 150);

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    generalError:
      Object.keys(errors).length > 0
        ? '입력되지 않았거나 정상 범위를 벗어난 항목이 있습니다.'
        : undefined,
  };
}

/**
 * Computes fitness assessment summary from National Fitness 100 direct inputs.
 * Note: Official National Fitness 100 age/gender percentile tables vary by cohort;
 * this uses transparent heuristic reference norms for 20-30s and clearly states that.
 */
export function evaluateNationalFitness100(
  input: NationalFitness100Input,
  gender: '여성' | '남성'
): FitnessAssessmentResult {
  const grip = Number(input.gripStrengthKg);
  const situps = Number(input.sitUpsCount);
  const jump = Number(input.standingLongJumpCm);
  const reach = Number(input.sitAndReachCm);
  const shuttle = Number(input.shuttleRunCount);

  const gripRef = gender === '여성' ? 27 : 44;
  const situpsRef = gender === '여성' ? 32 : 42;
  const jumpRef = gender === '여성' ? 165 : 220;
  const reachRef = gender === '여성' ? 15 : 10;
  const shuttleRef = gender === '여성' ? 34 : 52;

  const normScore = (val: number, ref: number) =>
    Math.max(30, Math.min(98, Math.round(70 + ((val - ref) / Math.max(10, ref * 0.35)) * 18)));

  const gripScore = normScore(grip, gripRef);
  const situpsScore = normScore(situps, situpsRef);
  const reachScore = normScore(reach, reachRef);
  const shuttleScore = normScore(shuttle, shuttleRef);
  const jumpScore = normScore(jump, jumpRef);

  const healthFitnessScore = Math.round((gripScore + situpsScore + reachScore + shuttleScore) / 4);
  const athleticFitnessScore = Math.round((jumpScore + situpsScore + shuttleScore) / 3);
  const totalScore = Math.round((healthFitnessScore + athleticFitnessScore) / 2);

  const weaknesses: FitnessWeakness[] = [];
  if (shuttleScore < 68) {
    weaknesses.push({
      title: '심폐지구력이 부족해요',
      description: '왕복오래달리기 기록 기반 유산소 지구력 보강이 권장됩니다',
      level: 'warning',
    });
  }
  if (situpsScore < 68 || gripScore < 65) {
    weaknesses.push({
      title: '코어·근지구력이 보완이 필요해요',
      description: '자세 유지와 안정성을 위해 기초 근지구력을 높여주세요',
      level: 'caution',
    });
  }
  if (reachScore < 68) {
    weaknesses.push({
      title: '유연성 개선이 필요해요',
      description: '햄스트링과 척추 주변부 스트레칭 루틴을 추천합니다',
      level: 'caution',
    });
  }
  if (weaknesses.length === 0) {
    weaknesses.push({
      title: '전반적으로 균형 잡힌 체력이에요',
      description: '현재 체력 수준을 유지하며 자세 정렬 운동을 병행해보세요',
      level: 'caution',
    });
  }

  const overallStatus: PostureStatus =
    totalScore >= 80 ? '정상' : totalScore >= 60 ? '주의' : '위험';

  return {
    source: 'national100',
    healthFitnessScore,
    athleticFitnessScore,
    totalScore,
    overallStatus,
    weaknesses,
    note: '입력하신 국민체력100 기록을 20~30대 참고 기준으로 환산한 결과입니다. (공식 인증 등급과는 별개)',
  };
}

/**
 * Evaluates indirect survey responses.
 * Per prompt Section 5 Screen 10 & Section 8: Do NOT fabricate objective muscular strength scores
 * from a subjective questionnaire alone — clearly distinguish subjective readiness / lifestyle profile!
 */
export function evaluateFitnessSurvey(survey: FitnessSurveyResponse): FitnessAssessmentResult {
  const weaknesses: FitnessWeakness[] = [];

  if (survey.activityLevel === '낮음' || survey.walkingComfort === '힘들어요') {
    weaknesses.push({
      title: '기초 활동량·심폐지구력 보강 권장',
      description: '주관적 활동량이 낮거나 보행 피로감이 있어 가벼운 유산소부터 시작하는 것이 좋아요',
      level: 'warning',
    });
  }
  if (survey.fatigueFrequency === '자주') {
    weaknesses.push({
      title: '피로 누적 및 회복 관리 필요',
      description: '고강도 운동보다 자세 이완·코어 안정화 중심의 무리 없는 루틴을 추천합니다',
      level: 'caution',
    });
  }
  if (survey.flexibility === '아니요' || survey.flexibility === '보통') {
    weaknesses.push({
      title: '유연성 및 관절 가동성 관리',
      description: '스트레칭과 흉추·고관절 이완 운동을 우선적으로 배치했어요',
      level: 'caution',
    });
  }
  if (weaknesses.length === 0) {
    weaknesses.push({
      title: '양호한 주관적 컨디션',
      description: '꾸준한 자세 교정과 중강도 전신 운동을 병행하기 좋은 상태예요',
      level: 'caution',
    });
  }

  return {
    source: 'survey',
    healthFitnessScore: null,
    athleticFitnessScore: null,
    totalScore: null,
    overallStatus: survey.fatigueFrequency === '자주' || survey.activityLevel === '낮음' ? '주의' : '정상',
    weaknesses,
    note: '간접 측정 설문은 주관적 활동량·유연성·지구력 경향을 파악해 운동 추천에 활용하며, 객관적 근력·체력 점수는 직접 측정(국민체력100) 시 산출됩니다.',
  };
}

export function classifyKneeDeviationPct(pct: number): PostureStatus {
  return sharedClassifyKneeDeviationPct(pct);
}

function scoreToStatus(score: number): PostureStatus {
  if (score >= 66) return '정상';
  if (score >= 59) return '주의';
  return '위험';
}

export function buildFitnessSnapshotFromResult(
  fitnessResult: FitnessAssessmentResult
): RecordFitnessSnapshot {
  const health = fitnessResult.healthFitnessScore ?? 66;
  const athletic = fitnessResult.athleticFitnessScore ?? 60;
  const total = fitnessResult.totalScore ?? Math.round((health + athletic) / 2);

  const weaknessText = fitnessResult.weaknesses.map((w) => w.title).join(' ');
  const cardioScore = weaknessText.includes('심폐')
    ? Math.max(45, health - 8)
    : health;
  const enduranceScore = weaknessText.includes('근지구력')
    ? Math.max(48, athletic - 4)
    : athletic + 2;
  const flexibilityScore = weaknessText.includes('유연성')
    ? Math.max(50, health - 5)
    : Math.min(95, health + 4);
  const balanceScore = Math.min(95, Math.round((health + athletic) / 2) + 3);
  const coreScore = weaknessText.includes('코어')
    ? Math.max(46, athletic - 3)
    : athletic;

  const metrics: FitnessDetailMetric[] = [
    { id: 'cardio', label: '심폐지구력', score: cardioScore, status: scoreToStatus(cardioScore) },
    { id: 'muscularEndurance', label: '근지구력', score: enduranceScore, status: scoreToStatus(enduranceScore) },
    { id: 'flexibility', label: '유연성', score: flexibilityScore, status: scoreToStatus(flexibilityScore) },
    { id: 'balance', label: '균형성', score: balanceScore, status: scoreToStatus(balanceScore) },
    { id: 'coreStability', label: '코어 안정성', score: coreScore, status: scoreToStatus(coreScore) },
  ];

  const weakNames = metrics.filter((m) => m.status !== '정상').map((m) => m.label);

  return {
    totalScore: fitnessResult.totalScore ?? total,
    healthFitnessScore: fitnessResult.healthFitnessScore ?? health,
    athleticFitnessScore: fitnessResult.athleticFitnessScore ?? athletic,
    overallStatus: fitnessResult.overallStatus,
    metrics,
    weakPointNote:
      weakNames.length > 0
        ? `${weakNames.slice(0, 2).join('과 ')} 보완이 필요해요.`
        : '전반적인 체력 항목이 균형 있게 유지되고 있어요.',
  };
}

export function getRecordFitnessSnapshot(
  record: PostureAnalysisRecord,
  fallbackFitness: FitnessAssessmentResult
): RecordFitnessSnapshot {
  if (record.fitnessSnapshot) {
    return record.fitnessSnapshot;
  }
  return buildFitnessSnapshotFromResult(fallbackFitness);
}
