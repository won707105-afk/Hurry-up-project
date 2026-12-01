import { SENIOR_SIMULATION_CONFIG } from '../config/seniorSimulationConfig';
import { getDemoSeniorPhotoUrl } from '../data/samplePhotos';
import {
  FitnessAssessmentResult,
  FrontMetricId,
  PostureAnalysisRecord,
  PostureMetricDetail,
  SeniorSimulationRecord,
  SeniorSimulationView,
  SideMetricId,
} from '../types';
import {
  createCompactPhotoThumbnail,
  extractFrontMetricsMap,
  extractSideMetricsMap,
  loadImageElement,
} from './poseAnalysisService';

export const SENIOR_SCENARIO_VERSION = SENIOR_SIMULATION_CONFIG.scenarioVersion;
export const SENIOR_TARGET_AGE = SENIOR_SIMULATION_CONFIG.targetAge;

export const SENIOR_DISCLAIMER_SHORT =
  '운동 동기부여를 위한 노년기 가상 이미지입니다.';

export const SENIOR_DISCLAIMER_LONG =
  '현재 자세 데이터를 참고하여 사전에 생성한 운동 동기부여용 가상 이미지입니다. 실제 노년기 자세를 예측하거나 의학적으로 진단하는 결과가 아닙니다.';

export const SENIOR_MASCOT_BUBBLES = {
  intro: '우리 70살까지 같이 가야 하는데...',
  serious: '지금부터 자세 관리 좀 해요. 저 진지해요.',
  together: '나중에도 같이 운동해야죠.',
  empty: '노년기 가상 이미지를 등록하면 현재 자세와 나란히 비교할 수 있어요.',
  demoNotice: '시연용 데모 데이터로 현재와 70세 모습을 비교해드리고 있어요.',
} as const;

export interface SimulationEligibility {
  hasFrontPhoto: boolean;
  hasSidePhoto: boolean;
  hasFrontMetrics: boolean;
  hasSideMetrics: boolean;
  isEligibleFront: boolean;
  isEligibleSide: boolean;
  isEligibleAny: boolean;
  reason?: string;
}

function isUsableCustomPhoto(url?: string): url is string {
  return Boolean(url && url.trim().length > 0 && !url.startsWith('demo://'));
}

export function evaluateSimulationEligibility(
  record: PostureAnalysisRecord | null
): SimulationEligibility {
  if (!record) {
    return {
      hasFrontPhoto: false,
      hasSidePhoto: false,
      hasFrontMetrics: false,
      hasSideMetrics: false,
      isEligibleFront: false,
      isEligibleSide: false,
      isEligibleAny: false,
      reason: '자세 측정 기록이 아직 없어요. 먼저 전신 자세를 촬영해주세요.',
    };
  }

  const isDemo = record.source === 'demo';
  const customFront =
    isUsableCustomPhoto(record.frontPreviewUrl) ||
    isUsableCustomPhoto(record.frontImageUrl) ||
    isUsableCustomPhoto(record.frontImageRef) ||
    isUsableCustomPhoto(record.photoRefs?.front);
  const customSide =
    isUsableCustomPhoto(record.sidePreviewUrl) ||
    isUsableCustomPhoto(record.sideImageUrl) ||
    isUsableCustomPhoto(record.sideImageRef) ||
    isUsableCustomPhoto(record.photoRefs?.side);

  const hasFrontPhoto = isDemo || customFront;
  const hasSidePhoto = isDemo || customSide;

  const frontMap = extractFrontMetricsMap(record);
  const sideMap = extractSideMetricsMap(record);

  const hasFrontMetrics = (Object.values(frontMap) as PostureMetricDetail[]).some(
    (m) => m.isMeasurable
  );
  const hasSideMetrics = (Object.values(sideMap) as PostureMetricDetail[]).some(
    (m) => m.isMeasurable
  );

  const isEligibleFront = hasFrontPhoto && hasFrontMetrics;
  const isEligibleSide = hasSidePhoto && hasSideMetrics;
  const isEligibleAny = isEligibleFront || isEligibleSide;

  return {
    hasFrontPhoto,
    hasSidePhoto,
    hasFrontMetrics,
    hasSideMetrics,
    isEligibleFront,
    isEligibleSide,
    isEligibleAny,
  };
}

export function resolveSeniorViewImage(
  sim: SeniorSimulationRecord | null | undefined,
  view: SeniorSimulationView
): string | undefined {
  if (!sim) return undefined;
  const raw =
    view === 'front'
      ? sim.frontImageUrl || sim.frontImageRef
      : sim.sideImageUrl || sim.sideImageRef;
  return raw && raw.trim().length > 0 ? raw : undefined;
}

export function buildDemoSeniorSimulationRecord(
  recordId: string,
  existing?: SeniorSimulationRecord
): SeniorSimulationRecord {
  const nowIso = new Date().toISOString();
  const frontStaticUrl = getDemoSeniorPhotoUrl('front');
  const sideStaticUrl = getDemoSeniorPhotoUrl('side');

  return {
    id: recordId,
    uid: existing?.uid,
    userId: existing?.userId || 'demo',
    measurementId: recordId,
    sourceMeasurementId: recordId,
    targetAge: SENIOR_TARGET_AGE,
    scenarioVersion: SENIOR_SCENARIO_VERSION,
    consentAccepted: true,
    generationStatus: 'completed',
    frontGenerationStatus: 'completed',
    sideGenerationStatus: 'completed',
    frontImageUrl: frontStaticUrl,
    sideImageUrl: sideStaticUrl,
    frontImageRef: frontStaticUrl,
    sideImageRef: sideStaticUrl,
    model: 'demo-static',
    modelName: 'demo-static',
    demoModeUsed: true,
    fallbackUsed: false,
    frontSourceMode: 'demo',
    sideSourceMode: 'demo',
    fallbackReason: '시연용 데모 데이터',
    generatedAt: existing?.generatedAt || nowIso,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('이미지 데이터를 읽지 못했습니다.'));
      }
    };
    reader.onerror = () => reject(new Error('이미지 파일을 읽는 중 오류가 발생했습니다.'));
    reader.readAsDataURL(file);
  });
}

async function createCrispSessionDataUrl(src: string): Promise<string> {
  const img = await loadImageElement(src);
  const naturalW = img.naturalWidth || img.width || 480;
  const naturalH = img.naturalHeight || img.height || 640;
  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
  const w = Math.max(50, Math.round(naturalW * scale));
  const h = Math.max(50, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return src;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.88);
}

export async function prepareUploadedSeniorPhoto(
  file: File
): Promise<
  | { ok: true; fullDataUrl: string; compactRef: string }
  | { ok: false; error: string }
> {
  if (!file.type.startsWith('image/')) {
    return {
      ok: false,
      error: '이미지 파일(JPG, PNG, WEBP 등)만 등록할 수 있습니다.',
    };
  }

  if (file.size <= 0 || file.size > SENIOR_SIMULATION_CONFIG.maxUploadFileBytes) {
    return {
      ok: false,
      error: '10MB 이하의 이미지 파일을 선택해 주세요.',
    };
  }

  try {
    const rawDataUrl = await readFileAsDataUrl(file);
    const fullDataUrl = await createCrispSessionDataUrl(rawDataUrl);

    let compactRef = await createCompactPhotoThumbnail(fullDataUrl, 360, 0.78);
    if (!compactRef || compactRef.length > SENIOR_SIMULATION_CONFIG.maxUploadDataUrlLength) {
      compactRef = await createCompactPhotoThumbnail(fullDataUrl, 300, 0.65);
    }
    if (!compactRef || compactRef.length > SENIOR_SIMULATION_CONFIG.maxUploadDataUrlLength) {
      compactRef = await createCompactPhotoThumbnail(fullDataUrl, 240, 0.55);
    }

    if (!compactRef || compactRef.length > SENIOR_SIMULATION_CONFIG.maxUploadDataUrlLength) {
      return {
        ok: false,
        error: '이미지 용량을 저장 가능한 크기(약 115KB)로 압축하지 못했습니다. 다른 사진으로 시도해 주세요.',
      };
    }

    return {
      ok: true,
      fullDataUrl,
      compactRef,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : '이미지를 불러오는 중 오류가 발생했습니다.',
    };
  }
}

const METRIC_WHY_MAP: Record<FrontMetricId | SideMetricId, string> = {
  cva: '고개가 앞으로 향하는 자세 습관이 오래 이어지면 목과 위쪽 등의 부담이 누적될 수 있어, 가상 이미지에서도 목선 전방 기울기를 조금 더 강조해 표현했어요.',
  headForward: '머리가 어깨 중심선보다 앞으로 나간 상태가 지속되면 상부 승모근 긴장이 쌓이기 쉬워, 운동 동기부여를 위해 고개 위치 변화를 반영했어요.',
  fsa: '어깨가 안쪽으로 말린 라운드숄더 경향이 유지되면 등 상부가 둥글게 보일 수 있어, 가상 70세 이미지에 부드럽게 반영했어요.',
  torsoForward: '상체가 앞쪽으로 기우는 습관이 반복되면 허리와 코어 지지 부담이 커질 수 있어, 상체 기울기 특성을 가상으로 표현했어요.',
  fullBodyVertical: '전신 무게 중심이 앞뒤로 치우쳐 서는 습관은 노년기 균형 유지에도 영향을 줄 수 있어 중심선 이동을 참고해 반영했어요.',
  kneeFlexion: '서 있을 때 무릎이 미세하게 굽혀지는 경향이 이어지면 하체 근육 피로가 쌓이기 쉬워, 가상 이미지의 다리 각도에 반영했어요.',
  headTilt: '고개가 한쪽으로 기우는 습관이 오래 지속되면 목 주변 좌우 균형 차이가 커질 수 있어, 가상 이미지에서 좌우 기울기를 참고해 표현했어요.',
  shoulderTilt: '양쪽 어깨 높이 차이가 지속되면 상체 좌우 사용 편차가 누적될 수 있어, 측정된 기울기 방향을 가볍게 반영했어요.',
  pelvicTilt: '골반 좌우 높낮이 차이가 계속되면 허리와 하체 정렬 균형에 영향을 줄 수 있어, 측정된 기울기 방향을 가상으로 반영했어요.',
  trunkTilt: '몸통 중심선이 한쪽으로 치우친 자세가 반복되면 코어 지지 균형이 흐트러질 수 있어, 측면 기울기를 참고해 반영했어요.',
  kneeDeviation: '무릎 정렬 편차가 지속되면 하체 관절 부담이 한쪽으로 쏠릴 수 있어, 측정된 다리 정렬 특성을 참고해 표현했어요.',
};

export function buildMetricSeniorWhyText(metric: PostureMetricDetail): string {
  if (!metric.isMeasurable || metric.status === '측정불가') {
    return '이번 측정에서 해당 부위가 충분히 확인되지 않아 70세 가상 이미지에도 임의의 비대칭이나 변형을 넣지 않았어요. 의학적 예측이 아닌 참고용 시각화입니다.';
  }
  if (metric.status === '정상') {
    return '현재 측정 수치가 정상 범위로 확인되어 70세 가상 이미지에서도 인위적인 비대칭이나 쏠림을 추가하지 않았어요. 지금의 바른 정렬을 꾸준히 유지해 보세요.';
  }
  const detail = METRIC_WHY_MAP[metric.id] || '현재 측정된 정렬 특성을 참고해 운동 동기부여를 위해 가상으로 표현했어요.';
  return `${detail} (실제 미래가 확정된 결과가 아닌 운동 동기부여용 가상 시뮬레이션입니다.)`;
}

export function buildSeniorFocusRecommendations(
  record: PostureAnalysisRecord,
  view: SeniorSimulationView
): {
  focusAreas: string[];
  recommendedMoves: string[];
  summaryNote: string;
} {
  const frontMap = extractFrontMetricsMap(record);
  const sideMap = extractSideMetricsMap(record);

  const primaryList: PostureMetricDetail[] =
    view === 'side'
      ? [
          sideMap.cva,
          sideMap.fsa,
          sideMap.headForward,
          sideMap.torsoForward,
          sideMap.fullBodyVertical,
          sideMap.kneeFlexion,
        ]
      : [
          frontMap.headTilt,
          frontMap.shoulderTilt,
          frontMap.pelvicTilt,
          frontMap.trunkTilt,
          frontMap.kneeDeviation,
        ];

  const flagged = primaryList.filter(
    (m) => m.isMeasurable && (m.status === '주의' || m.status === '위험' || m.status === '심각')
  );

  const fallbackAllFlagged = [
    ...(Object.values(sideMap) as PostureMetricDetail[]),
    ...(Object.values(frontMap) as PostureMetricDetail[]),
  ].filter(
    (m) => m.isMeasurable && (m.status === '주의' || m.status === '위험' || m.status === '심각')
  );

  const sourceMetrics = flagged.length > 0 ? flagged : fallbackAllFlagged;
  const focusSet = new Set<string>();
  const moveSet = new Set<string>();

  for (const m of sourceMetrics) {
    for (const a of m.focusAreas) focusSet.add(a);
    for (const mv of m.recommendedMoves) moveSet.add(mv);
  }

  if (focusSet.size === 0) {
    return {
      focusAreas: ['척추 중립 유지', '코어 안정화', '전신 균형 운동'],
      recommendedMoves: ['턱 당기기(친턱)', '버드독', '가벼운 전신 스트레칭'],
      summaryNote:
        '현재 측정된 항목들이 전반적으로 안정적이에요. 지금의 바른 정렬을 오래 유지하는 코어·가동성 루틴을 추천해요.',
    };
  }

  return {
    focusAreas: Array.from(focusSet).slice(0, 3),
    recommendedMoves: Array.from(moveSet).slice(0, 3),
    summaryNote: `${sourceMetrics
      .slice(0, 2)
      .map((m) => m.name)
      .join('·')} 관리에 도움이 되는 맞춤 운동부터 가볍게 시작해 보세요.`,
  };
}

export interface DemoReadinessChecklist {
  hasCurrentFrontPhoto: boolean;
  hasCurrentSidePhoto: boolean;
  hasSeniorFrontImage: boolean;
  hasSeniorSideImage: boolean;
  isSavedInFirebase: boolean;
  hasPostureScoreData: boolean;
  hasFitnessScoreData: boolean;
  isReadyForDemo: boolean;
  readyCount: number;
  totalCount: number;
}

export function evaluateDemoReadinessCheck(params: {
  latestPosture: PostureAnalysisRecord | null;
  latestSimulation: SeniorSimulationRecord | null;
  fitnessResult: FitnessAssessmentResult;
  isFirebaseUser: boolean;
}): DemoReadinessChecklist {
  const { latestPosture, latestSimulation, fitnessResult, isFirebaseUser } = params;
  const eligibility = evaluateSimulationEligibility(latestPosture);
  const hasCurrentFrontPhoto = eligibility.hasFrontPhoto;
  const hasCurrentSidePhoto = eligibility.hasSidePhoto;
  const hasSeniorFrontImage = Boolean(resolveSeniorViewImage(latestSimulation, 'front'));
  const hasSeniorSideImage = Boolean(resolveSeniorViewImage(latestSimulation, 'side'));
  const isSavedInFirebase = isFirebaseUser
    ? Boolean(
        latestPosture &&
          latestSimulation &&
          hasSeniorFrontImage &&
          hasSeniorSideImage &&
          latestSimulation.updatedAt
      )
    : Boolean(latestPosture && hasSeniorFrontImage && hasSeniorSideImage);
  const hasPostureScoreData = Boolean(
    latestPosture &&
      (latestPosture.overallScore !== null || latestPosture.overallStatus !== '측정불가')
  );
  const hasFitnessScoreData = Boolean(
    fitnessResult && fitnessResult.overallStatus !== '측정불가'
  );

  const checks = [
    hasCurrentFrontPhoto && hasCurrentSidePhoto,
    hasSeniorFrontImage,
    hasSeniorSideImage,
    isSavedInFirebase,
    hasPostureScoreData,
    hasFitnessScoreData,
  ];
  const readyCount = checks.filter(Boolean).length;

  return {
    hasCurrentFrontPhoto,
    hasCurrentSidePhoto,
    hasSeniorFrontImage,
    hasSeniorSideImage,
    isSavedInFirebase,
    hasPostureScoreData,
    hasFitnessScoreData,
    isReadyForDemo: readyCount === checks.length,
    readyCount,
    totalCount: checks.length,
  };
}
