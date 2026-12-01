import {
  AnatomicalMarkers,
  FitnessAssessmentResult,
  FitnessDetailMetric,
  FitnessSurveyResponse,
  FrontMetricId,
  NationalFitness100Input,
  PostureItemId,
  PostureMetricDetail,
  PostureStatus,
  SideMetricId,
} from '../types';

export const POSTURE_CRITERIA_VERSION = 'pilot-2030-v1.0';
export const POSTURE_ANALYSIS_VERSION = 'pose-analysis-v2.1';
export const POSTURE_SCHEMA_VERSION = '2.0.0';

export const PILOT_CRITERIA_DISCLAIMER =
  '20~30대 대상 연구 참고값과 개발용 임시 경계값을 결합한 시범 평가 기준입니다. 임상적 진단 기준이 아닙니다.';

export const PILOT_CRITERIA_SUBNOTE =
  '골반·몸통은 연구의 해부학적 기준점과 MediaPipe 추정점이 달라 검증이 필요하며, CVA·FSA는 귀 이주·제7경추(C7)·견봉 추가 기준점 지정 시에만 실측값으로 판정됩니다.';

export interface CriteriaRowSpec {
  id: FrontMetricId | SideMetricId;
  view: 'front' | 'side';
  name: string;
  tabLabel: string;
  unit: string;
  normalRange: string;
  thresholds: {
    normal: string;
    caution: string;
    risk: string;
    severe: string;
  };
  landmarksDesc: string;
  formulaDesc: string;
  note?: string;
}

export const FRONT_CRITERIA_SPECS: Record<FrontMetricId, CriteriaRowSpec> = {
  headTilt: {
    id: 'headTilt',
    view: 'front',
    name: '머리 좌우 기울기',
    tabLabel: '머리',
    unit: '°',
    normalRange: '3.4° 이하',
    thresholds: {
      normal: '≤3.4°',
      caution: '>3.4°~4.8°',
      risk: '>4.8°~6.2°',
      severe: '>6.2°',
    },
    landmarksDesc: '양쪽 귀(7, 8)',
    formulaDesc: '좌·우 귀 연결선과 수평선 사이의 절대 각도(°)',
  },
  shoulderTilt: {
    id: 'shoulderTilt',
    view: 'front',
    name: '어깨 좌우 기울기',
    tabLabel: '어깨',
    unit: '°',
    normalRange: '2.3° 이하',
    thresholds: {
      normal: '≤2.3°',
      caution: '>2.3°~3.3°',
      risk: '>3.3°~4.3°',
      severe: '>4.3°',
    },
    landmarksDesc: '양쪽 어깨(11, 12)',
    formulaDesc: '좌·우 어깨 관절점 연결선과 수평선 사이의 절대 각도(°)',
  },
  pelvicTilt: {
    id: 'pelvicTilt',
    view: 'front',
    name: '골반 좌우 기울기',
    tabLabel: '골반',
    unit: '°',
    normalRange: '3.9° 이하',
    thresholds: {
      normal: '≤3.9°',
      caution: '>3.9°~5.5°',
      risk: '>5.5°~7.1°',
      severe: '>7.1°',
    },
    landmarksDesc: '양쪽 엉덩이/골반(23, 24)',
    formulaDesc: '좌·우 골반 추정 관절점 연결선과 수평선 사이의 절대 각도(°)',
    note: '해부학적 장골능과 MediaPipe 추정 고관절 위치 차이로 참고 검증이 필요합니다.',
  },
  trunkTilt: {
    id: 'trunkTilt',
    view: 'front',
    name: '몸통 좌우 기울기',
    tabLabel: '몸통',
    unit: '°',
    normalRange: '2.8° 이하',
    thresholds: {
      normal: '≤2.8°',
      caution: '>2.8°~4.0°',
      risk: '>4.0°~5.2°',
      severe: '>5.2°',
    },
    landmarksDesc: '어깨 중점(11-12) · 골반 중점(23-24)',
    formulaDesc: '어깨 중점과 골반 중점을 잇는 몸통 중심선과 수직선 사이의 각도(°)',
  },
  kneeDeviation: {
    id: 'kneeDeviation',
    view: 'front',
    name: '무릎 정렬 편차',
    tabLabel: '무릎',
    unit: '%',
    normalRange: '3% 이하',
    thresholds: {
      normal: '≤3%',
      caution: '>3%~6%',
      risk: '>6%~9%',
      severe: '>9%',
    },
    landmarksDesc: '고관절(23,24) · 무릎(25,26) · 발목(27,28)',
    formulaDesc: '고관절-발목 직선 대비 무릎 수평 이탈 거리의 다리 길이 비율(%)',
    note: '표의 무릎(%) 경계는 개발용 자체 시범 설정값입니다.',
  },
};

export const SIDE_CRITERIA_SPECS: Record<SideMetricId, CriteriaRowSpec> = {
  cva: {
    id: 'cva',
    view: 'side',
    name: '거북목 CVA',
    tabLabel: '거북목',
    unit: '°',
    normalRange: '50° 이상',
    thresholds: {
      normal: '≥50°',
      caution: '45.5°~<50°',
      risk: '43°~<45.5°',
      severe: '<43°',
    },
    landmarksDesc: '추가 기준점: 귀 이주(Tragus) · 제7경추(C7)',
    formulaDesc: 'C7을 지나는 수평선과 C7-귀 이주 연결선이 이루는 각도(°)',
    note: '추가 기준점(귀 이주·C7)이 지정된 경우에만 CVA로 판정하며, 미지정 시 측정 불가로 표시됩니다.',
  },
  fsa: {
    id: 'fsa',
    view: 'side',
    name: '라운드숄더 FSA',
    tabLabel: '라운드숄더',
    unit: '°',
    normalRange: '52° 미만',
    thresholds: {
      normal: '<52°',
      caution: '52°~<57.4°',
      risk: '57.4°~<60.1°',
      severe: '≥60.1°',
    },
    landmarksDesc: '추가 기준점: 제7경추(C7) · 견봉(Acromion)',
    formulaDesc: 'C7 수직 기준선 대비 C7-견봉 연결선의 전방 각도(°)',
    note: '추가 기준점(C7·견봉)이 지정된 경우에만 FSA로 판정하며, 미지정 시 측정 불가로 표시됩니다.',
  },
  headForward: {
    id: 'headForward',
    view: 'side',
    name: '머리 전방 변위',
    tabLabel: '머리 변위',
    unit: '%',
    normalRange: '10% 이하',
    thresholds: {
      normal: '≤10%',
      caution: '>10%~20%',
      risk: '>20%~30%',
      severe: '>30%',
    },
    landmarksDesc: '측면 귀(7/8) · 어깨(11/12) · 골반(23/24)',
    formulaDesc: '상체 길이(어깨-골반) 대비 귀-어깨 수평 거리 비율(%)',
    note: 'CVA 기준점 없이 MediaPipe 관절점으로 산출하는 전방 변위 지표입니다.',
  },
  torsoForward: {
    id: 'torsoForward',
    view: 'side',
    name: '몸통 전방 기울기',
    tabLabel: '몸통',
    unit: '°',
    normalRange: '3° 이하',
    thresholds: {
      normal: '≤3°',
      caution: '>3°~6°',
      risk: '>6°~9°',
      severe: '>9°',
    },
    landmarksDesc: '측면 어깨(11/12) · 골반(23/24)',
    formulaDesc: '어깨-골반 연결선과 수직 기준선 사이의 전·후방 기울기 각도(°)',
  },
  fullBodyVertical: {
    id: 'fullBodyVertical',
    view: 'side',
    name: '전신 수직 정렬 편차',
    tabLabel: '전신 정렬',
    unit: '°',
    normalRange: '3.8° 이하',
    thresholds: {
      normal: '≤3.8°',
      caution: '>3.8°~5.0°',
      risk: '>5.0°~6.2°',
      severe: '>6.2°',
    },
    landmarksDesc: '측면 귀(7/8) · 발목(27/28)',
    formulaDesc: '발목 수직 기준선과 귀-발목 중심축 사이의 전신 편차 각도(°)',
  },
  kneeFlexion: {
    id: 'kneeFlexion',
    view: 'side',
    name: '무릎 굴곡·신전 편차',
    tabLabel: '무릎',
    unit: '°',
    normalRange: '5° 이하',
    thresholds: {
      normal: '≤5°',
      caution: '>5°~10°',
      risk: '>10°~15°',
      severe: '>15°',
    },
    landmarksDesc: '측면 고관절(23/24) · 무릎(25/26) · 발목(27/28)',
    formulaDesc: '|180° - 고관절-무릎-발목 관절 각도(°)|',
  },
};

export const FRONT_METRIC_ORDER: FrontMetricId[] = [
  'headTilt',
  'shoulderTilt',
  'pelvicTilt',
  'trunkTilt',
  'kneeDeviation',
];

export const SIDE_METRIC_ORDER: SideMetricId[] = [
  'cva',
  'fsa',
  'headForward',
  'torsoForward',
  'fullBodyVertical',
  'kneeFlexion',
];

export function classifyHeadTiltDeg(deg: number | null): PostureStatus {
  if (deg === null || !Number.isFinite(deg)) return '측정불가';
  const v = Math.abs(deg);
  if (v <= 3.4) return '정상';
  if (v <= 4.8) return '주의';
  if (v <= 6.2) return '위험';
  return '심각';
}

export function classifyShoulderTiltDeg(deg: number | null): PostureStatus {
  if (deg === null || !Number.isFinite(deg)) return '측정불가';
  const v = Math.abs(deg);
  if (v <= 2.3) return '정상';
  if (v <= 3.3) return '주의';
  if (v <= 4.3) return '위험';
  return '심각';
}

export function classifyPelvicTiltDeg(deg: number | null): PostureStatus {
  if (deg === null || !Number.isFinite(deg)) return '측정불가';
  const v = Math.abs(deg);
  if (v <= 3.9) return '정상';
  if (v <= 5.5) return '주의';
  if (v <= 7.1) return '위험';
  return '심각';
}

export function classifyTrunkTiltDeg(deg: number | null): PostureStatus {
  if (deg === null || !Number.isFinite(deg)) return '측정불가';
  const v = Math.abs(deg);
  if (v <= 2.8) return '정상';
  if (v <= 4.0) return '주의';
  if (v <= 5.2) return '위험';
  return '심각';
}

export function classifyKneeDeviationPct(pct: number | null): PostureStatus {
  if (pct === null || !Number.isFinite(pct)) return '측정불가';
  const v = Math.abs(pct);
  if (v <= 3) return '정상';
  if (v <= 6) return '주의';
  if (v <= 9) return '위험';
  return '심각';
}

export function classifySideCvaDeg(deg: number | null): PostureStatus {
  if (deg === null || !Number.isFinite(deg)) return '측정불가';
  if (deg >= 50) return '정상';
  if (deg >= 45.5) return '주의';
  if (deg >= 43) return '위험';
  return '심각';
}

export function classifySideFsaDeg(deg: number | null): PostureStatus {
  if (deg === null || !Number.isFinite(deg)) return '측정불가';
  if (deg < 52) return '정상';
  if (deg < 57.4) return '주의';
  if (deg < 60.1) return '위험';
  return '심각';
}

export function classifyHeadForwardPct(pct: number | null): PostureStatus {
  if (pct === null || !Number.isFinite(pct)) return '측정불가';
  const v = Math.abs(pct);
  if (v <= 10) return '정상';
  if (v <= 20) return '주의';
  if (v <= 30) return '위험';
  return '심각';
}

export function classifyTorsoForwardDeg(deg: number | null): PostureStatus {
  if (deg === null || !Number.isFinite(deg)) return '측정불가';
  const v = Math.abs(deg);
  if (v <= 3) return '정상';
  if (v <= 6) return '주의';
  if (v <= 9) return '위험';
  return '심각';
}

export function classifyFullBodyVerticalDeg(deg: number | null): PostureStatus {
  if (deg === null || !Number.isFinite(deg)) return '측정불가';
  const v = Math.abs(deg);
  if (v <= 3.8) return '정상';
  if (v <= 5.0) return '주의';
  if (v <= 6.2) return '위험';
  return '심각';
}

export function classifyKneeFlexionDeg(deg: number | null): PostureStatus {
  if (deg === null || !Number.isFinite(deg)) return '측정불가';
  const v = Math.abs(deg);
  if (v <= 5) return '정상';
  if (v <= 10) return '주의';
  if (v <= 15) return '위험';
  return '심각';
}

export function classifyMetricById(
  id: FrontMetricId | SideMetricId,
  value: number | null
): PostureStatus {
  switch (id) {
    case 'headTilt':
      return classifyHeadTiltDeg(value);
    case 'shoulderTilt':
      return classifyShoulderTiltDeg(value);
    case 'pelvicTilt':
      return classifyPelvicTiltDeg(value);
    case 'trunkTilt':
      return classifyTrunkTiltDeg(value);
    case 'kneeDeviation':
      return classifyKneeDeviationPct(value);
    case 'cva':
      return classifySideCvaDeg(value);
    case 'fsa':
      return classifySideFsaDeg(value);
    case 'headForward':
      return classifyHeadForwardPct(value);
    case 'torsoForward':
      return classifyTorsoForwardDeg(value);
    case 'fullBodyVertical':
      return classifyFullBodyVerticalDeg(value);
    case 'kneeFlexion':
      return classifyKneeFlexionDeg(value);
  }
}

export function isHigherBetterMetric(id: FrontMetricId | SideMetricId): boolean {
  return id === 'cva';
}

export function getMetricSpec(id: FrontMetricId | SideMetricId): CriteriaRowSpec {
  if (id in FRONT_CRITERIA_SPECS) {
    return FRONT_CRITERIA_SPECS[id as FrontMetricId];
  }
  return SIDE_CRITERIA_SPECS[id as SideMetricId];
}

export function buildEmptyFitnessResult(): FitnessAssessmentResult {
  return {
    source: 'survey',
    healthFitnessScore: null,
    athleticFitnessScore: null,
    totalScore: null,
    overallStatus: '측정불가',
    weaknesses: [
      {
        title: '아직 체력 측정을 진행하지 않았어요',
        description: '체력 입력 또는 설문을 완료하면 맞춤형 체력 분석과 추천 운동이 제공됩니다.',
        level: 'caution',
      },
    ],
    note: '국민체력100 직접 입력 또는 간접 설문 완료 시 체력 분석이 업데이트됩니다.',
  };
}

// Re-export helper types for convenience
export type {
  AnatomicalMarkers,
  FitnessDetailMetric,
  FitnessSurveyResponse,
  NationalFitness100Input,
  PostureItemId,
  PostureMetricDetail,
};
