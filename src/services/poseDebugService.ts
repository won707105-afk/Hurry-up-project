import { FRONT_METRIC_ORDER, SIDE_METRIC_ORDER } from '../config/postureCriteria';
import {
  AllPostureMetricId,
  AnatomicalMarkers,
  CaptureValidationResult,
  FrontMetricId,
  PoseLandmarkPoint,
  PostureAnalysisRecord,
  PostureMetricDetail,
  PostureStatus,
  SideMetricId,
} from '../types';
import {
  computeSideCvaAndFsaFromMarkers,
  extractFrontMetricsMap,
  extractSideMetricsMap,
  isLandmarkUsableForMetric,
  POSE_LANDMARK_INDEX,
} from './poseAnalysisService';

export type DiagnosticFailureCategory =
  | '정상 측정'
  | '시범 데모 데이터'
  | '관절점 인식 실패'
  | '관절점 가시성 부족'
  | '해부학적 기준점 부족'
  | '계산 함수 미구현'
  | '계산 오류'
  | '기존 Firebase 데이터 누락'
  | 'Firebase 저장 및 조회 오류';

export const MEDIAPIPE_33_LANDMARK_NAMES: readonly string[] = [
  '코 (Nose)',
  '왼쪽 눈 안쪽 (L_Eye_In)',
  '왼쪽 눈 (L_Eye)',
  '왼쪽 눈 바깥쪽 (L_Eye_Out)',
  '오른쪽 눈 안쪽 (R_Eye_In)',
  '오른쪽 눈 (R_Eye)',
  '오른쪽 눈 바깥쪽 (R_Eye_Out)',
  '왼쪽 귀 (L_Ear)',
  '오른쪽 귀 (R_Ear)',
  '입 왼쪽 (Mouth_L)',
  '입 오른쪽 (Mouth_R)',
  '왼쪽 어깨 (L_Shoulder)',
  '오른쪽 어깨 (R_Shoulder)',
  '왼쪽 팔꿈치 (L_Elbow)',
  '오른쪽 팔꿈치 (R_Elbow)',
  '왼쪽 손목 (L_Wrist)',
  '오른쪽 손목 (R_Wrist)',
  '왼쪽 새끼손가락 (L_Pinky)',
  '오른쪽 새끼손가락 (R_Pinky)',
  '왼쪽 검지 (L_Index)',
  '오른쪽 검지 (R_Index)',
  '왼쪽 엄지 (L_Thumb)',
  '오른쪽 엄지 (R_Thumb)',
  '왼쪽 골반 (L_Hip)',
  '오른쪽 골반 (R_Hip)',
  '왼쪽 무릎 (L_Knee)',
  '오른쪽 무릎 (R_Knee)',
  '왼쪽 발목 (L_Ankle)',
  '오른쪽 발목 (R_Ankle)',
  '왼쪽 발뒤꿈치 (L_Heel)',
  '오른쪽 발뒤꿈치 (R_Heel)',
  '왼쪽 발끝 (L_Foot_Index)',
  '오른쪽 발끝 (R_Foot_Index)',
];

export interface CaptureDebugSnapshot {
  view: 'front' | 'side';
  capturedAt: string;
  imageWidth: number;
  imageHeight: number;
  extractedCount: number;
  isValid: boolean;
  personCount: number;
  headToToeVisible: boolean;
  notClipped: boolean;
  confidenceOk: boolean;
  orientationOk: boolean;
  averageConfidence: number;
  issues: string[];
  mediapipeWarning: string;
  landmarks: PoseLandmarkPoint[];
}

export interface SaveDebugSnapshot {
  recordId: string;
  attemptedAt: string;
  path: string;
  preSavePayload: Record<string, unknown>;
  payloadBytes: number;
  status: 'pending' | 'success' | 'error';
  errorMessage?: string;
}

export interface MarkerUpdateDebugSnapshot {
  recordId: string;
  attemptedAt: string;
  path: string;
  preUpdatePayload: Record<string, unknown>;
  status: 'pending' | 'success' | 'error';
  errorMessage?: string;
}

export interface FirestoreRawDocSnapshot {
  recordId: string;
  fetchedAt: string;
  path: string;
  exists: boolean;
  fromCache: boolean;
  readError?: string;
  rawData: Record<string, unknown> | null;
}

export interface PostureDebugTelemetryState {
  frontCapture: CaptureDebugSnapshot | null;
  sideCapture: CaptureDebugSnapshot | null;
  lastSaveByRecordId: Record<string, SaveDebugSnapshot>;
  lastMarkerUpdateByRecordId: Record<string, MarkerUpdateDebugSnapshot>;
  lastAsyncError: { message: string; at: string } | null;
}

const telemetryState: PostureDebugTelemetryState = {
  frontCapture: null,
  sideCapture: null,
  lastSaveByRecordId: {},
  lastMarkerUpdateByRecordId: {},
  lastAsyncError: null,
};

const listeners = new Set<() => void>();

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeDebugTelemetry(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getDebugTelemetrySnapshot(): PostureDebugTelemetryState {
  return telemetryState;
}

export function recordCaptureDebug(params: {
  view: 'front' | 'side';
  validation: CaptureValidationResult | null;
  imageWidth?: number;
  imageHeight?: number;
  mediapipeWarning?: string;
}): void {
  const snapshot: CaptureDebugSnapshot = {
    view: params.view,
    capturedAt: new Date().toISOString(),
    imageWidth: params.validation?.imageWidth ?? params.imageWidth ?? 0,
    imageHeight: params.validation?.imageHeight ?? params.imageHeight ?? 0,
    extractedCount: params.validation?.landmarks?.length ?? 0,
    isValid: Boolean(params.validation?.isValid),
    personCount: params.validation?.personCount ?? 0,
    headToToeVisible: Boolean(params.validation?.headToToeVisible),
    notClipped: Boolean(params.validation?.notClipped),
    confidenceOk: Boolean(params.validation?.confidenceOk),
    orientationOk: Boolean(params.validation?.orientationOk),
    averageConfidence: params.validation?.averageConfidence ?? 0,
    issues: params.validation?.issues ?? [],
    mediapipeWarning: params.mediapipeWarning ?? '',
    landmarks: params.validation?.landmarks ?? [],
  };

  if (params.view === 'front') {
    telemetryState.frontCapture = snapshot;
  } else {
    telemetryState.sideCapture = snapshot;
  }
  emitChange();
}

export function recordPreSaveDebug(params: {
  recordId: string;
  path: string;
  payload: Record<string, unknown>;
}): void {
  let payloadBytes = 0;
  try {
    payloadBytes = new Blob([JSON.stringify(params.payload)]).size;
  } catch {
    payloadBytes = 0;
  }
  telemetryState.lastSaveByRecordId[params.recordId] = {
    recordId: params.recordId,
    attemptedAt: new Date().toISOString(),
    path: params.path,
    preSavePayload: params.payload,
    payloadBytes,
    status: 'pending',
  };
  emitChange();
}

export function recordSaveResultDebug(params: {
  recordId: string;
  status: 'success' | 'error';
  errorMessage?: string;
}): void {
  const existing = telemetryState.lastSaveByRecordId[params.recordId];
  if (existing) {
    telemetryState.lastSaveByRecordId[params.recordId] = {
      ...existing,
      status: params.status,
      errorMessage: params.errorMessage,
    };
  } else {
    telemetryState.lastSaveByRecordId[params.recordId] = {
      recordId: params.recordId,
      attemptedAt: new Date().toISOString(),
      path: `(unknown)/${params.recordId}`,
      preSavePayload: {},
      payloadBytes: 0,
      status: params.status,
      errorMessage: params.errorMessage,
    };
  }
  emitChange();
}

export function recordMarkerUpdateDebug(params: {
  recordId: string;
  path: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'success' | 'error';
  errorMessage?: string;
}): void {
  telemetryState.lastMarkerUpdateByRecordId[params.recordId] = {
    recordId: params.recordId,
    attemptedAt: new Date().toISOString(),
    path: params.path,
    preUpdatePayload: params.payload,
    status: params.status,
    errorMessage: params.errorMessage,
  };
  emitChange();
}

export function recordAsyncFirestoreErrorDebug(message: string): void {
  telemetryState.lastAsyncError = {
    message,
    at: new Date().toISOString(),
  };
  emitChange();
}

export interface RequiredLandmarkRequirement {
  metricId: AllPostureMetricId;
  view: 'front' | 'side';
  metricName: string;
  requiredLandmarkIndices: number[];
  requiredLandmarkLabels: string[];
  requiredAnatomicalMarkers: ('tragus' | 'c7' | 'acromion')[];
  minVisibilityRule: string;
  calcFunctionName: string;
  formulaText: string;
}

export const METRIC_REQUIREMENT_SPECS: Record<AllPostureMetricId, RequiredLandmarkRequirement> = {
  headTilt: {
    metricId: 'headTilt',
    view: 'front',
    metricName: '머리 좌우 기울기',
    requiredLandmarkIndices: [POSE_LANDMARK_INDEX.LEFT_EAR, POSE_LANDMARK_INDEX.RIGHT_EAR],
    requiredLandmarkLabels: ['7(좌 귀)', '8(우 귀)'],
    requiredAnatomicalMarkers: [],
    minVisibilityRule: '각 점 visibility >= 0.40',
    calcFunctionName: 'horizontalTiltDeg(fLEar, fREar)',
    formulaText: 'atan2(|y8 - y7|, |x8 - x7|) * 180 / π (수평선 대비 기울기 °)',
  },
  shoulderTilt: {
    metricId: 'shoulderTilt',
    view: 'front',
    metricName: '어깨 좌우 기울기',
    requiredLandmarkIndices: [
      POSE_LANDMARK_INDEX.LEFT_SHOULDER,
      POSE_LANDMARK_INDEX.RIGHT_SHOULDER,
    ],
    requiredLandmarkLabels: ['11(좌 어깨)', '12(우 어깨)'],
    requiredAnatomicalMarkers: [],
    minVisibilityRule: '각 점 visibility >= 0.45',
    calcFunctionName: 'horizontalTiltDeg(fLSh, fRSh)',
    formulaText: 'atan2(|y12 - y11|, |x12 - x11|) * 180 / π (수평선 대비 기울기 °)',
  },
  pelvicTilt: {
    metricId: 'pelvicTilt',
    view: 'front',
    metricName: '골반 좌우 기울기',
    requiredLandmarkIndices: [POSE_LANDMARK_INDEX.LEFT_HIP, POSE_LANDMARK_INDEX.RIGHT_HIP],
    requiredLandmarkLabels: ['23(좌 골반)', '24(우 골반)'],
    requiredAnatomicalMarkers: [],
    minVisibilityRule: '각 점 visibility >= 0.45',
    calcFunctionName: 'horizontalTiltDeg(fLHip, fRHip)',
    formulaText: 'atan2(|y24 - y23|, |x24 - x23|) * 180 / π (수평선 대비 기울기 °)',
  },
  trunkTilt: {
    metricId: 'trunkTilt',
    view: 'front',
    metricName: '몸통 좌우 기울기',
    requiredLandmarkIndices: [
      POSE_LANDMARK_INDEX.LEFT_SHOULDER,
      POSE_LANDMARK_INDEX.RIGHT_SHOULDER,
      POSE_LANDMARK_INDEX.LEFT_HIP,
      POSE_LANDMARK_INDEX.RIGHT_HIP,
    ],
    requiredLandmarkLabels: ['11(좌 어깨)', '12(우 어깨)', '23(좌 골반)', '24(우 골반)'],
    requiredAnatomicalMarkers: [],
    minVisibilityRule: '4개 점 모두 visibility >= 0.45',
    calcFunctionName: 'verticalDeviationDeg(midShoulder, midHip)',
    formulaText: 'atan2(|midSh.x - midHip.x|, max(1, |midHip.y - midSh.y|)) * 180 / π (°)',
  },
  kneeDeviation: {
    metricId: 'kneeDeviation',
    view: 'front',
    metricName: '무릎 정면 정렬 편차',
    requiredLandmarkIndices: [
      POSE_LANDMARK_INDEX.LEFT_HIP,
      POSE_LANDMARK_INDEX.RIGHT_HIP,
      POSE_LANDMARK_INDEX.LEFT_KNEE,
      POSE_LANDMARK_INDEX.RIGHT_KNEE,
      POSE_LANDMARK_INDEX.LEFT_ANKLE,
      POSE_LANDMARK_INDEX.RIGHT_ANKLE,
    ],
    requiredLandmarkLabels: [
      '23(좌 골반)',
      '24(우 골반)',
      '25(좌 무릎)',
      '26(우 무릎)',
      '27(좌 발목)',
      '28(우 발목)',
    ],
    requiredAnatomicalMarkers: [],
    minVisibilityRule: '23,24 >= 0.45 / 25~28 >= 0.40',
    calcFunctionName: 'calcLegDev(hip, knee, ankle)',
    formulaText: 'max_LR( |knee.x - expectedX(hip→ankle)| / dist(hip, ankle) * 100 ) (%)',
  },
  cva: {
    metricId: 'cva',
    view: 'side',
    metricName: '거북목 각도 (CVA)',
    requiredLandmarkIndices: [],
    requiredLandmarkLabels: ['MediaPipe 미사용 (귀 이주·C7 기준점 전용)'],
    requiredAnatomicalMarkers: ['tragus', 'c7'],
    minVisibilityRule: 'tragus + c7 좌표 지정 필요',
    calcFunctionName: 'computeSideCvaAndFsaFromMarkers().cvaDeg',
    formulaText: 'atan2(max(0, c7.y - tragus.y), max(1, |tragus.x - c7.x|)) * 180 / π (°)',
  },
  fsa: {
    metricId: 'fsa',
    view: 'side',
    metricName: '라운드숄더 각도 (FSA)',
    requiredLandmarkIndices: [],
    requiredLandmarkLabels: ['MediaPipe 미사용 (C7·견봉 기준점 전용)'],
    requiredAnatomicalMarkers: ['c7', 'acromion'],
    minVisibilityRule: 'c7 + acromion 좌표 지정 필요',
    calcFunctionName: 'computeSideCvaAndFsaFromMarkers().fsaDeg',
    formulaText: 'atan2(|acromion.x - c7.x|, max(1, |acromion.y - c7.y|)) * 180 / π (°)',
  },
  headForward: {
    metricId: 'headForward',
    view: 'side',
    metricName: '머리 전방 변위 (추정)',
    requiredLandmarkIndices: [
      POSE_LANDMARK_INDEX.LEFT_EAR,
      POSE_LANDMARK_INDEX.RIGHT_EAR,
      POSE_LANDMARK_INDEX.LEFT_SHOULDER,
      POSE_LANDMARK_INDEX.RIGHT_SHOULDER,
      POSE_LANDMARK_INDEX.LEFT_HIP,
      POSE_LANDMARK_INDEX.RIGHT_HIP,
    ],
    requiredLandmarkLabels: ['동일측 귀(7/8)', '동일측 어깨(11/12)', '동일측 골반(23/24)'],
    requiredAnatomicalMarkers: [],
    minVisibilityRule: '귀 >= 0.40, 어깨/골반 >= 0.45',
    calcFunctionName: 'abs(ear.x - shoulder.x) / torsoLen * 100',
    formulaText: '|ear.x - shoulder.x| / dist(shoulder, hip) * 100 (%)',
  },
  torsoForward: {
    metricId: 'torsoForward',
    view: 'side',
    metricName: '몸통 전방 기울기',
    requiredLandmarkIndices: [
      POSE_LANDMARK_INDEX.LEFT_SHOULDER,
      POSE_LANDMARK_INDEX.RIGHT_SHOULDER,
      POSE_LANDMARK_INDEX.LEFT_HIP,
      POSE_LANDMARK_INDEX.RIGHT_HIP,
    ],
    requiredLandmarkLabels: ['동일측 어깨(11/12)', '동일측 골반(23/24)'],
    requiredAnatomicalMarkers: [],
    minVisibilityRule: '동일 방향 어깨·골반 >= 0.45',
    calcFunctionName: 'verticalDeviationDeg(sShoulder, sHip)',
    formulaText: 'atan2(|shoulder.x - hip.x|, max(1, |hip.y - shoulder.y|)) * 180 / π (°)',
  },
  fullBodyVertical: {
    metricId: 'fullBodyVertical',
    view: 'side',
    metricName: '전신 수직 정렬 편차',
    requiredLandmarkIndices: [
      POSE_LANDMARK_INDEX.LEFT_EAR,
      POSE_LANDMARK_INDEX.RIGHT_EAR,
      POSE_LANDMARK_INDEX.LEFT_ANKLE,
      POSE_LANDMARK_INDEX.RIGHT_ANKLE,
    ],
    requiredLandmarkLabels: ['동일측 귀(7/8)', '동일측 발목(27/28)'],
    requiredAnatomicalMarkers: [],
    minVisibilityRule: '동일 방향 귀 >= 0.40, 발목 >= 0.40',
    calcFunctionName: 'verticalDeviationDeg(sEar, sAnkle)',
    formulaText: 'atan2(|ear.x - ankle.x|, max(1, |ankle.y - ear.y|)) * 180 / π (°)',
  },
  kneeFlexion: {
    metricId: 'kneeFlexion',
    view: 'side',
    metricName: '무릎 굴곡·신전 편차',
    requiredLandmarkIndices: [
      POSE_LANDMARK_INDEX.LEFT_HIP,
      POSE_LANDMARK_INDEX.RIGHT_HIP,
      POSE_LANDMARK_INDEX.LEFT_KNEE,
      POSE_LANDMARK_INDEX.RIGHT_KNEE,
      POSE_LANDMARK_INDEX.LEFT_ANKLE,
      POSE_LANDMARK_INDEX.RIGHT_ANKLE,
    ],
    requiredLandmarkLabels: ['동일측 골반(23/24)', '동일측 무릎(25/26)', '동일측 발목(27/28)'],
    requiredAnatomicalMarkers: [],
    minVisibilityRule: '동일 방향 골반 >= 0.45, 무릎/발목 >= 0.40',
    calcFunctionName: 'abs(180 - internalKneeAngleDeg)',
    formulaText: '|180° - acos(dot(hip-knee, ankle-knee) / (|v1||v2|)) * 180 / π| (°)',
  },
};

export type FailureStageLabel =
  | '정상 완료'
  | '관절점 추출 단계'
  | '가시성 검증 단계'
  | '기준점 입력 단계'
  | '각도 계산 단계'
  | '기존 데이터 누락 단계'
  | 'Firebase 저장·조회 단계';

export interface LandmarkDebugSample {
  index: number;
  label: string;
  x: number | null;
  y: number | null;
  z: number | null;
  vis: number | null;
  presence: number | null;
  passed: boolean;
  minRequired: number;
}

export interface MetricDiagnosticRow {
  id: AllPostureMetricId;
  view: 'front' | 'side';
  name: string;
  spec: RequiredLandmarkRequirement;
  sideChosen?: 'left' | 'right';
  landmarkVisibilities: LandmarkDebugSample[];
  calcExecuted: boolean;
  recomputedRawValue: number | null;
  preSaveMetric?: PostureMetricDetail | null;
  firestoreMetric?: PostureMetricDetail | null;
  uiMetric: PostureMetricDetail;
  failureStage: FailureStageLabel;
  category: DiagnosticFailureCategory;
  reasonDetail: string;
}

export interface TrunkTiltFocusedReport {
  hasFrontMetricsInRecord: boolean;
  hasFrontMetricsInFirestore: boolean;
  frontLandmarksCount: number;
  shoulderTiltUi: string;
  pelvicTiltUi: string;
  trunkTiltUi: string;
  landmark11Vis: number | null;
  landmark12Vis: number | null;
  landmark23Vis: number | null;
  landmark24Vis: number | null;
  diagnosisHeadline: string;
  diagnosisPoints: string[];
}

export type RecordSchemaTypeLabel =
  | '신규 v2 실측'
  | '재분석 완료'
  | '구버전 기록(v1)'
  | '시범 데모';

export interface FullRecordDiagnosticReport {
  recordId: string;
  source: 'demo' | 'mediapipe';
  recordSchemaType: RecordSchemaTypeLabel;
  schemaVersion?: string;
  analysisVersion?: string;
  markerSource?: string;
  cvaDeg?: number | null;
  fsaDeg?: number | null;
  measurementMethod?: string;
  validationStatus?: string;
  aiConsentAccepted?: boolean;
  hasFrontImageRef: boolean;
  hasSideImageRef: boolean;
  frontLandmarksCount: number;
  sideLandmarksCount: number;
  chosenSideLabel: 'left' | 'right' | 'none';
  hasPreSaveSnapshot: boolean;
  hasFirestoreSnapshot: boolean;
  firestoreReadError?: string;
  preSaveSaveStatus?: string;
  preSaveError?: string;
  rows: MetricDiagnosticRow[];
  trunkReport: TrunkTiltFocusedReport;
}

function getSelectedSide(slm: PoseLandmarkPoint[]): 'left' | 'right' | 'none' {
  if (!slm || slm.length === 0) return 'none';
  const leftSum =
    (slm[POSE_LANDMARK_INDEX.LEFT_EAR]?.visibility ?? 0) +
    (slm[POSE_LANDMARK_INDEX.LEFT_SHOULDER]?.visibility ?? 0) +
    (slm[POSE_LANDMARK_INDEX.LEFT_HIP]?.visibility ?? 0);
  const rightSum =
    (slm[POSE_LANDMARK_INDEX.RIGHT_EAR]?.visibility ?? 0) +
    (slm[POSE_LANDMARK_INDEX.RIGHT_SHOULDER]?.visibility ?? 0) +
    (slm[POSE_LANDMARK_INDEX.RIGHT_HIP]?.visibility ?? 0);
  return leftSum >= rightSum ? 'left' : 'right';
}

function getMetricFromMapObj(
  rawObj: Record<string, unknown> | null | undefined,
  field: 'frontMetrics' | 'sideMetrics',
  metricId: string
): PostureMetricDetail | null {
  if (!rawObj) return null;
  const map = rawObj[field];
  if (!map || typeof map !== 'object') return null;
  const entry = (map as Record<string, unknown>)[metricId];
  if (!entry || typeof entry !== 'object') return null;
  return entry as PostureMetricDetail;
}

function recomputeRawFromLandmarks(
  id: AllPostureMetricId,
  flm: PoseLandmarkPoint[],
  slm: PoseLandmarkPoint[],
  fw: number,
  fh: number,
  sw: number,
  sh: number,
  markers: AnatomicalMarkers | undefined,
  chosenSide: 'left' | 'right' | 'none'
): { executed: boolean; value: number | null; effectiveSide?: 'left' | 'right' } {
  const px = (pts: PoseLandmarkPoint[], idx: number, w: number, h: number, minVis: number) => {
    const p = pts[idx];
    if (!isLandmarkUsableForMetric(p, minVis) || !p) return null;
    return { x: p.x * w, y: p.y * h };
  };
  const hTilt = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    if (Math.hypot(b.x - a.x, b.y - a.y) < 1) return null;
    let deg = Math.abs((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
    if (deg > 90) deg = Math.abs(180 - deg);
    return Number.isFinite(deg) ? Number(deg.toFixed(1)) : null;
  };
  const vDev = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(b.y - a.y);
    if (Math.hypot(dx, dy) < 1) return null;
    const deg = (Math.atan2(dx, Math.max(1, dy)) * 180) / Math.PI;
    return Number.isFinite(deg) ? Number(deg.toFixed(1)) : null;
  };

  if (id === 'headTilt') {
    const a = px(flm, 7, fw, fh, 0.4);
    const b = px(flm, 8, fw, fh, 0.4);
    return a && b ? { executed: true, value: hTilt(a, b) } : { executed: false, value: null };
  }
  if (id === 'shoulderTilt') {
    const a = px(flm, 11, fw, fh, 0.45);
    const b = px(flm, 12, fw, fh, 0.45);
    return a && b ? { executed: true, value: hTilt(a, b) } : { executed: false, value: null };
  }
  if (id === 'pelvicTilt') {
    const a = px(flm, 23, fw, fh, 0.45);
    const b = px(flm, 24, fw, fh, 0.45);
    return a && b ? { executed: true, value: hTilt(a, b) } : { executed: false, value: null };
  }
  if (id === 'trunkTilt') {
    const ls = px(flm, 11, fw, fh, 0.45);
    const rs = px(flm, 12, fw, fh, 0.45);
    const lh = px(flm, 23, fw, fh, 0.45);
    const rh = px(flm, 24, fw, fh, 0.45);
    if (!(ls && rs && lh && rh)) return { executed: false, value: null };
    return {
      executed: true,
      value: vDev(
        { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 },
        { x: (lh.x + rh.x) / 2, y: (lh.y + rh.y) / 2 }
      ),
    };
  }
  if (id === 'kneeDeviation') {
    const lh = px(flm, 23, fw, fh, 0.45);
    const rh = px(flm, 24, fw, fh, 0.45);
    const lk = px(flm, 25, fw, fh, 0.4);
    const rk = px(flm, 26, fw, fh, 0.4);
    const la = px(flm, 27, fw, fh, 0.4);
    const ra = px(flm, 28, fw, fh, 0.4);
    if (!(lh && rh && lk && rk && la && ra)) return { executed: false, value: null };
    const calcLeg = (h: { x: number; y: number }, k: { x: number; y: number }, a: { x: number; y: number }) => {
      const len = Math.hypot(a.x - h.x, a.y - h.y);
      const t = (k.y - h.y) / Math.max(1, a.y - h.y);
      const expX = h.x + (a.x - h.x) * t;
      return len > 5 ? (Math.abs(k.x - expX) / len) * 100 : null;
    };
    const lDev = calcLeg(lh, lk, la);
    const rDev = calcLeg(rh, rk, ra);
    if (lDev === null || rDev === null) return { executed: true, value: null };
    return {
      executed: true,
      value: Number(Math.max(lDev, rDev).toFixed(1)),
    };
  }
  if (id === 'cva') {
    const { cvaDeg } = computeSideCvaAndFsaFromMarkers(markers, sw, sh);
    return { executed: cvaDeg !== null, value: cvaDeg };
  }
  if (id === 'fsa') {
    const { fsaDeg } = computeSideCvaAndFsaFromMarkers(markers, sw, sh);
    return { executed: fsaDeg !== null, value: fsaDeg };
  }

  const getSide = (isLeft: boolean) => ({
    side: (isLeft ? 'left' : 'right') as 'left' | 'right',
    ear: px(slm, isLeft ? 7 : 8, sw, sh, 0.4),
    sh: px(slm, isLeft ? 11 : 12, sw, sh, 0.45),
    hip: px(slm, isLeft ? 23 : 24, sw, sh, 0.45),
    knee: px(slm, isLeft ? 25 : 26, sw, sh, 0.4),
    ankle: px(slm, isLeft ? 27 : 28, sw, sh, 0.4),
  });

  const left = getSide(true);
  const right = getSide(false);
  const ordered = chosenSide === 'right' ? [right, left] : [left, right];

  if (id === 'headForward') {
    const s = ordered.find((o) => o.ear && o.sh && o.hip);
    if (!s?.ear || !s.sh || !s.hip) return { executed: false, value: null };
    const torsoLen = Math.hypot(s.sh.x - s.hip.x, s.sh.y - s.hip.y);
    return torsoLen > 5
      ? { executed: true, value: Number(((Math.abs(s.ear.x - s.sh.x) / torsoLen) * 100).toFixed(1)), effectiveSide: s.side }
      : { executed: true, value: null, effectiveSide: s.side };
  }
  if (id === 'torsoForward') {
    const s = ordered.find((o) => o.sh && o.hip);
    return s?.sh && s.hip
      ? { executed: true, value: vDev(s.sh, s.hip), effectiveSide: s.side }
      : { executed: false, value: null };
  }
  if (id === 'fullBodyVertical') {
    const s = ordered.find((o) => o.ear && o.ankle);
    return s?.ear && s.ankle
      ? { executed: true, value: vDev(s.ear, s.ankle), effectiveSide: s.side }
      : { executed: false, value: null };
  }
  if (id === 'kneeFlexion') {
    const s = ordered.find((o) => o.hip && o.knee && o.ankle);
    if (!s?.hip || !s.knee || !s.ankle) return { executed: false, value: null };
    const v1x = s.hip.x - s.knee.x;
    const v1y = s.hip.y - s.knee.y;
    const v2x = s.ankle.x - s.knee.x;
    const v2y = s.ankle.y - s.knee.y;
    const m1 = Math.hypot(v1x, v1y);
    const m2 = Math.hypot(v2x, v2y);
    if (m1 <= 5 || m2 <= 5) return { executed: true, value: null, effectiveSide: s.side };
    const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (m1 * m2)));
    const diff = Math.abs(180 - (Math.acos(cos) * 180) / Math.PI);
    return {
      executed: true,
      value: Number.isFinite(diff) ? Number(diff.toFixed(1)) : null,
      effectiveSide: s.side,
    };
  }
  return { executed: false, value: null };
}

export function buildRecordDiagnosticReport(params: {
  record: PostureAnalysisRecord;
  saveSnapshot?: SaveDebugSnapshot;
  firestoreSnapshot?: FirestoreRawDocSnapshot | null;
}): FullRecordDiagnosticReport {
  const { record, saveSnapshot, firestoreSnapshot } = params;
  const flm = record.frontLandmarks || [];
  const slm = record.sideLandmarks || [];
  const fw = record.frontImageWidth || 300;
  const fh = record.frontImageHeight || 400;
  const sw = record.sideImageWidth || 300;
  const sh = record.sideImageHeight || 400;
  const chosenSide = getSelectedSide(slm);

  const uiFront = extractFrontMetricsMap(record);
  const uiSide = extractSideMetricsMap(record);
  const rawFs = firestoreSnapshot?.rawData;
  const rawPre = saveSnapshot?.preSavePayload;

  const hasFrontMetricsInRecord = Boolean(record.frontMetrics);
  const hasFrontMetricsInFirestore = Boolean(rawFs && rawFs.frontMetrics);

  const buildSample = (
    pts: PoseLandmarkPoint[],
    idx: number,
    minReq: number
  ): LandmarkDebugSample => {
    const pt = pts[idx];
    const vis = pt?.visibility ?? null;
    const presence = pt?.presence ?? null;
    return {
      index: idx,
      label: MEDIAPIPE_33_LANDMARK_NAMES[idx] || `#${idx}`,
      x: pt && Number.isFinite(pt.x) ? Number(pt.x.toFixed(3)) : null,
      y: pt && Number.isFinite(pt.y) ? Number(pt.y.toFixed(3)) : null,
      z: pt?.z !== undefined && pt.z !== null && Number.isFinite(pt.z) ? Number(pt.z.toFixed(3)) : null,
      vis,
      presence,
      minRequired: minReq,
      passed: isLandmarkUsableForMetric(pt, minReq),
    };
  };

  const allMetricIds: AllPostureMetricId[] = [...FRONT_METRIC_ORDER, ...SIDE_METRIC_ORDER];
  const rows: MetricDiagnosticRow[] = allMetricIds.map((id) => {
    const spec = METRIC_REQUIREMENT_SPECS[id];
    const isFront = spec.view === 'front';
    const uiMetric = isFront ? uiFront[id as FrontMetricId] : uiSide[id as SideMetricId];
    const preSaveMetric = getMetricFromMapObj(rawPre, isFront ? 'frontMetrics' : 'sideMetrics', id);
    const firestoreMetric = getMetricFromMapObj(rawFs, isFront ? 'frontMetrics' : 'sideMetrics', id);

    const recomputed = recomputeRawFromLandmarks(
      id,
      flm,
      slm,
      fw,
      fh,
      sw,
      sh,
      record.anatomicalMarkers,
      chosenSide
    );

    const effectiveSide = recomputed.effectiveSide ?? (chosenSide !== 'none' ? chosenSide : undefined);

    const landmarkVisibilities: LandmarkDebugSample[] = [];
    if (isFront) {
      for (const idx of spec.requiredLandmarkIndices) {
        const minReq = [11, 12, 23, 24].includes(idx) ? 0.45 : 0.4;
        landmarkVisibilities.push(buildSample(flm, idx, minReq));
      }
    } else if (id !== 'cva' && id !== 'fsa') {
      const useL = effectiveSide !== 'right';
      const checkSideIdx = (lIdx: number, rIdx: number, minReq: number) => {
        landmarkVisibilities.push(buildSample(slm, useL ? lIdx : rIdx, minReq));
      };
      if (id === 'headForward') {
        checkSideIdx(7, 8, 0.4);
        checkSideIdx(11, 12, 0.45);
        checkSideIdx(23, 24, 0.45);
      } else if (id === 'torsoForward') {
        checkSideIdx(11, 12, 0.45);
        checkSideIdx(23, 24, 0.45);
      } else if (id === 'fullBodyVertical') {
        checkSideIdx(7, 8, 0.4);
        checkSideIdx(27, 28, 0.4);
      } else if (id === 'kneeFlexion') {
        checkSideIdx(23, 24, 0.45);
        checkSideIdx(25, 26, 0.4);
        checkSideIdx(27, 28, 0.4);
      }
    }

    let category: DiagnosticFailureCategory = '정상 측정';
    let failureStage: FailureStageLabel = '정상 완료';
    let reasonDetail = `정상 산출됨 (${uiMetric.valueText})`;

    if (record.source === 'demo') {
      category = uiMetric.isMeasurable ? '시범 데모 데이터' : '기존 Firebase 데이터 누락';
      failureStage = uiMetric.isMeasurable ? '정상 완료' : '기존 데이터 누락 단계';
      reasonDetail = uiMetric.isMeasurable
        ? `시연용 데모 데이터 (${uiMetric.valueText})`
        : '데모 레코드 내 항목 누락';
    } else if (!uiMetric.isMeasurable || uiMetric.status === '측정불가') {
      if (saveSnapshot?.status === 'error' || firestoreSnapshot?.readError) {
        category = 'Firebase 저장 및 조회 오류';
        failureStage = 'Firebase 저장·조회 단계';
        reasonDetail =
          saveSnapshot?.errorMessage ||
          firestoreSnapshot?.readError ||
          'Firestore 저장 또는 조회 중 오류 발생';
      } else if (id === 'cva' || id === 'fsa') {
        const hasMarkers =
          id === 'cva'
            ? Boolean(record.anatomicalMarkers?.c7 && record.anatomicalMarkers?.tragus)
            : Boolean(record.anatomicalMarkers?.c7 && record.anatomicalMarkers?.acromion);
        if (!hasMarkers) {
          const valIssues = record.markerValidationReport?.issues || [];
          if (record.aiConsentAccepted === false) {
            category = '해부학적 기준점 부족';
            failureStage = '기준점 입력 단계';
            reasonDetail = 'AI 기준점 분석 미동의로 C7/귀 이주/견봉 좌표가 입력되지 않음';
          } else if (valIssues.length > 0) {
            category = '해부학적 기준점 부족';
            failureStage = '기준점 입력 단계';
            reasonDetail = `AI 기준점 추정·좌표 검증 실패: ${valIssues[0]}`;
          } else {
            category = '해부학적 기준점 부족';
            failureStage = '기준점 입력 단계';
            reasonDetail =
              id === 'cva'
                ? '귀 이주(tragus) 또는 제7경추(C7) 기준점이 지정되지 않음'
                : '제7경추(C7) 또는 견봉(acromion) 기준점이 지정되지 않음';
          }
        } else if (recomputed.value !== null) {
          category = 'Firebase 저장 및 조회 오류';
          failureStage = 'Firebase 저장·조회 단계';
          reasonDetail = `기준점은 존재하나 저장값/화면 매핑 누락 (재계산값 ${recomputed.value}°)`;
        } else {
          category = '계산 오류';
          failureStage = '각도 계산 단계';
          reasonDetail = '기준점 좌표 간 픽셀 거리가 1px 이하로 각도 계산 실패';
        }
      } else if (isFront && !record.frontMetrics) {
        category = '기존 Firebase 데이터 누락';
        failureStage = '기존 데이터 누락 단계';
        reasonDetail =
          flm.length === 0
            ? '구버전 Firebase 기록으로 frontMetrics와 frontLandmarks가 없음'
            : 'frontLandmarks는 존재하나 frontMetrics가 저장되지 않음 (재분석 필요)';
      } else if (!isFront && !record.sideMetrics) {
        category = '기존 Firebase 데이터 누락';
        failureStage = '기존 데이터 누락 단계';
        reasonDetail =
          slm.length === 0
            ? '구버전 Firebase 기록으로 sideMetrics와 sideLandmarks가 없음'
            : 'sideLandmarks는 존재하나 sideMetrics가 저장되지 않음 (재분석 필요)';
      } else if ((isFront ? flm.length : slm.length) === 0) {
        category = '관절점 인식 실패';
        failureStage = '관절점 추출 단계';
        reasonDetail = isFront
          ? '정면 MediaPipe 관절점(33개)이 비어 있음'
          : '측면 MediaPipe 관절점(33개)이 비어 있음';
      } else {
        const lowVis = landmarkVisibilities.filter((lv) => !lv.passed);
        if (lowVis.length > 0) {
          category = '관절점 가시성 부족';
          failureStage = '가시성 검증 단계';
          reasonDetail = lowVis
            .map(
              (l) =>
                `${l.label} vis=${l.vis !== null ? l.vis.toFixed(2) : '없음'} (기준 >= ${l.minRequired})`
            )
            .join(', ');
        } else if (recomputed.value === null) {
          category = '계산 오류';
          failureStage = '각도 계산 단계';
          reasonDetail = '관절점은 인식되었으나 두 점 간 픽셀 길이 부족(<=5px) 등으로 null 반환';
        } else {
          category = 'Firebase 저장 및 조회 오류';
          failureStage = 'Firebase 저장·조회 단계';
          reasonDetail = `재계산은 ${recomputed.value}이나 저장/조회 객체에 반영되지 않음`;
        }
      }
    } else if (
      preSaveMetric &&
      firestoreMetric &&
      preSaveMetric.value !== firestoreMetric.value
    ) {
      category = 'Firebase 저장 및 조회 오류';
      failureStage = 'Firebase 저장·조회 단계';
      reasonDetail = `저장 직전(${preSaveMetric.valueText})과 Firestore 저장값(${firestoreMetric.valueText}) 불일치`;
    }

    return {
      id,
      view: spec.view,
      name: spec.metricName,
      spec,
      sideChosen: !isFront ? effectiveSide : undefined,
      landmarkVisibilities,
      calcExecuted: recomputed.executed,
      recomputedRawValue: recomputed.value,
      preSaveMetric,
      firestoreMetric,
      uiMetric,
      failureStage,
      category,
      reasonDetail,
    };
  });

  // Focused Trunk Tilt vs Shoulder & Pelvic Tilt Report
  const l11 = flm[POSE_LANDMARK_INDEX.LEFT_SHOULDER]?.visibility ?? null;
  const l12 = flm[POSE_LANDMARK_INDEX.RIGHT_SHOULDER]?.visibility ?? null;
  const l23 = flm[POSE_LANDMARK_INDEX.LEFT_HIP]?.visibility ?? null;
  const l24 = flm[POSE_LANDMARK_INDEX.RIGHT_HIP]?.visibility ?? null;

  const diagnosisPoints: string[] = [];
  let diagnosisHeadline = '';

  if (record.source === 'demo') {
    diagnosisHeadline = '시연용 데모 데이터 (Mock)';
    diagnosisPoints.push('실측이 아닌 DEMO_POSTURE_HISTORY 값입니다.');
  } else if (!hasFrontMetricsInRecord) {
    diagnosisHeadline =
      '원인 확정: 기존 Firebase 데이터 누락 (frontMetrics / frontLandmarks 없음)';
    diagnosisPoints.push(
      '현재 기록에는 신규 스키마인 frontMetrics와 frontLandmarks(33개)가 없습니다.'
    );
    diagnosisPoints.push(
      '어깨 기울기와 골반 기울기는 구버전 record.items(shoulderHeight, pelvisHeight)에서 값을 읽어 표시됩니다.'
    );
    diagnosisPoints.push(
      '반면 몸통 기울기(trunkTilt)는 구버전 items에 필드가 없어 extractFrontMetricsMap()이 무조건 측정불가(makeUnavailable)로 반환합니다.'
    );
    if (firestoreSnapshot?.exists && !hasFrontMetricsInFirestore) {
      diagnosisPoints.push('실제 Firestore 서버 문서에서도 frontMetrics 필드가 없는 구버전 문서임이 확인되었습니다.');
    }
  } else if (
    uiFront.shoulderTilt.isMeasurable &&
    uiFront.pelvicTilt.isMeasurable &&
    !uiFront.trunkTilt.isMeasurable
  ) {
    diagnosisHeadline = '이상 불일치: 어깨·골반은 측정되었으나 몸통 기울기가 측정불가';
    diagnosisPoints.push(
      `관절점 11, 12, 23, 24 visibility: 11=${l11?.toFixed(2) ?? '없음'}, 12=${l12?.toFixed(2) ?? '없음'}, 23=${l23?.toFixed(2) ?? '없음'}, 24=${l24?.toFixed(2) ?? '없음'}`
    );
    diagnosisPoints.push(
      '어깨(11,12)와 골반(23,24)이 모두 통과했다면 computeFrontAndSideMetrics() 상 trunkTilt도 반드시 계산되어야 하므로 저장/직렬화 오류 여부를 점검해야 합니다.'
    );
  } else if (!uiFront.trunkTilt.isMeasurable) {
    diagnosisHeadline = '몸통 기울기 측정불가: 4개 관절점(11, 12, 23, 24) 중 가시성/인식 미달';
    diagnosisPoints.push(
      '어깨(11,12)는 2점, 골반(23,24)은 2점만 필요하지만 몸통 기울기(trunkTilt)는 4개 관절점 모두 visibility >= 0.45여야 합니다.'
    );
    diagnosisPoints.push(
      `현재 정면 관절점 개수=${flm.length}, 11=${l11?.toFixed(2) ?? '없음'}, 12=${l12?.toFixed(2) ?? '없음'}, 23=${l23?.toFixed(2) ?? '없음'}, 24=${l24?.toFixed(2) ?? '없음'}`
    );
  } else {
    diagnosisHeadline = `정상 계산됨 (${uiFront.trunkTilt.valueText})`;
    diagnosisPoints.push(
      `정면 관절점 11, 12, 23, 24 모두 visibility >= 0.45 통과 (11:${l11?.toFixed(2)}, 12:${l12?.toFixed(2)}, 23:${l23?.toFixed(2)}, 24:${l24?.toFixed(2)})`
    );
    diagnosisPoints.push('어깨 중점과 골반 중점 간 수직 편차(verticalDeviationDeg) 정상 계산 완료.');
  }

  const recordSchemaType: RecordSchemaTypeLabel =
    record.source === 'demo'
      ? '시범 데모'
      : record.reanalyzedAt
      ? '재분석 완료'
      : record.schemaVersion === '2.0.0' && flm.length === 33 && slm.length === 33
      ? '신규 v2 실측'
      : '구버전 기록(v1)';

  return {
    recordId: record.id,
    source: record.source,
    recordSchemaType,
    schemaVersion: record.schemaVersion,
    analysisVersion: record.analysisVersion,
    markerSource: record.markerSource,
    cvaDeg: record.cvaDeg ?? null,
    fsaDeg: record.fsaDeg ?? null,
    measurementMethod: record.measurementMethod,
    validationStatus: record.validationStatus,
    aiConsentAccepted: record.aiConsentAccepted,
    hasFrontImageRef: Boolean(record.frontImageRef || record.photoRefs?.front),
    hasSideImageRef: Boolean(record.sideImageRef || record.photoRefs?.side),
    frontLandmarksCount: flm.length,
    sideLandmarksCount: slm.length,
    chosenSideLabel: chosenSide,
    hasPreSaveSnapshot: Boolean(saveSnapshot),
    hasFirestoreSnapshot: Boolean(firestoreSnapshot?.exists),
    firestoreReadError: firestoreSnapshot?.readError,
    preSaveSaveStatus: saveSnapshot?.status,
    preSaveError: saveSnapshot?.errorMessage,
    rows,
    trunkReport: {
      hasFrontMetricsInRecord,
      hasFrontMetricsInFirestore,
      frontLandmarksCount: flm.length,
      shoulderTiltUi: uiFront.shoulderTilt.valueText,
      pelvicTiltUi: uiFront.pelvicTilt.valueText,
      trunkTiltUi: uiFront.trunkTilt.valueText,
      landmark11Vis: l11,
      landmark12Vis: l12,
      landmark23Vis: l23,
      landmark24Vis: l24,
      diagnosisHeadline,
      diagnosisPoints,
    },
  };
}
