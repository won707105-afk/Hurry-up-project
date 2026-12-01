import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import {
  classifyFullBodyVerticalDeg,
  classifyHeadForwardPct,
  classifyHeadTiltDeg,
  classifyKneeDeviationPct,
  classifyKneeFlexionDeg,
  classifyPelvicTiltDeg,
  classifyShoulderTiltDeg,
  classifySideCvaDeg,
  classifySideFsaDeg,
  classifyTorsoForwardDeg,
  classifyTrunkTiltDeg,
  FRONT_CRITERIA_SPECS,
  POSTURE_ANALYSIS_VERSION,
  POSTURE_CRITERIA_VERSION,
  POSTURE_SCHEMA_VERSION,
  SIDE_CRITERIA_SPECS,
} from '../config/postureCriteria';
import {
  AnatomicalMarkers,
  CaptureValidationResult,
  FrontMetricId,
  MarkerSource,
  MarkerValidationReport,
  PoseLandmarkPoint,
  PostureAnalysisRecord,
  PostureItemId,
  PostureItemResult,
  PostureMetricDetail,
  PostureStatus,
  ProxyMetricEstimate,
  SideMetricId,
  UnavailableReasonInfo,
  ValidationStatus,
} from '../types';
import {
  formatKoreanDateFull,
  formatKoreanDateShort,
  formatKoreanTimeShort,
} from '../utils/calculations';

// MediaPipe Pose Landmark Indices
export const POSE_LANDMARK_INDEX = {
  NOSE: 0,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
} as const;

const LM = POSE_LANDMARK_INDEX;

const POSE_CONNECTIONS: [number, number][] = [
  [7, 11], [8, 12],
  [11, 12],
  [11, 13], [13, 15],
  [12, 14], [14, 16],
  [11, 23], [12, 24],
  [23, 24],
  [23, 25], [25, 27], [27, 29],
  [24, 26], [26, 28], [28, 30],
];

let landmarkerInstance: PoseLandmarker | null = null;
let landmarkerPromise: Promise<PoseLandmarker> | null = null;

export async function getPoseLandmarker(): Promise<PoseLandmarker> {
  if (landmarkerInstance) return landmarkerInstance;
  if (landmarkerPromise) return landmarkerPromise;

  landmarkerPromise = (async () => {
    const vision = await FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm'
    );
    const landmarker = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
        delegate: 'GPU',
      },
      runningMode: 'IMAGE',
      numPoses: 2,
      minPoseDetectionConfidence: 0.45,
      minPosePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
    landmarkerInstance = landmarker;
    return landmarker;
  })().catch(async (err) => {
    try {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm'
      );
      const landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        numPoses: 2,
        minPoseDetectionConfidence: 0.45,
        minPosePresenceConfidence: 0.45,
      });
      landmarkerInstance = landmarker;
      return landmarker;
    } catch {
      landmarkerPromise = null;
      throw err;
    }
  });

  return landmarkerPromise;
}

export async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('이미지를 불러올 수 없습니다.'));
    img.src = src;
  });
}

/**
 * Generates a compact JPEG thumbnail (<= ~35KB) safe for Firestore persistence.
 */
export async function createCompactPhotoThumbnail(
  src: string,
  maxWidth = 270,
  quality = 0.68
): Promise<string | undefined> {
  if (!src || src.startsWith('demo://')) return undefined;
  try {
    const img = await loadImageElement(src);
    const naturalW = img.naturalWidth || img.width || 300;
    const naturalH = img.naturalHeight || img.height || 400;
    const attempts: [number, number][] = [
      [maxWidth, quality],
      [240, 0.55],
      [200, 0.44],
      [160, 0.35],
    ];
    let lastCandidate: string | undefined;
    for (const [targetW, targetQ] of attempts) {
      const scale = Math.min(1, targetW / naturalW);
      const w = Math.max(1, Math.round(naturalW * scale));
      const h = Math.max(1, Math.round(naturalH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return undefined;
      ctx.drawImage(img, 0, 0, w, h);
      const out = canvas.toDataURL('image/jpeg', targetQ);
      lastCandidate = out;
      if (out.length <= 95000) return out;
    }
    return lastCandidate && lastCandidate.length <= 115000 ? lastCandidate : undefined;
  } catch {
    return undefined;
  }
}

export async function validateAndDetectPose(
  imageDataUrl: string,
  expectedView: 'front' | 'side'
): Promise<CaptureValidationResult> {
  const img = await loadImageElement(imageDataUrl);
  const imageWidth = img.naturalWidth || img.width || 300;
  const imageHeight = img.naturalHeight || img.height || 400;
  const landmarker = await getPoseLandmarker();
  const result = landmarker.detect(img);

  const poses = result.landmarks || [];
  if (poses.length === 0) {
    return {
      isValid: false,
      personCount: 0,
      headToToeVisible: false,
      notClipped: false,
      confidenceOk: false,
      orientationOk: false,
      issues: ['사진에서 사람이 인식되지 않았습니다. 전신이 밝고 선명하게 나오도록 다시 촬영해주세요.'],
      landmarks: [],
      imageWidth,
      imageHeight,
      averageConfidence: 0,
    };
  }

  const serializeLandmarks = (pts: { x: number; y: number; z?: number; visibility?: number; presence?: number }[]): PoseLandmarkPoint[] =>
    pts.slice(0, 33).map((p) => ({
      x: p.x,
      y: p.y,
      z: typeof p.z === 'number' && Number.isFinite(p.z) ? p.z : null,
      visibility: typeof p.visibility === 'number' && Number.isFinite(p.visibility) ? p.visibility : 0,
      presence: typeof p.presence === 'number' && Number.isFinite(p.presence) ? p.presence : null,
    }));

  if (poses.length > 1) {
    return {
      isValid: false,
      personCount: poses.length,
      headToToeVisible: false,
      notClipped: false,
      confidenceOk: false,
      orientationOk: false,
      issues: [`${poses.length}명이 감지되었습니다. 정확한 측정을 위해 1명만 프레임 안에 들어오도록 촬영해주세요.`],
      landmarks: serializeLandmarks(poses[0]),
      imageWidth,
      imageHeight,
      averageConfidence: 0,
    };
  }

  const lm = poses[0];
  const issues: string[] = [];

  const nose = lm[LM.NOSE];
  const lShoulder = lm[LM.LEFT_SHOULDER];
  const rShoulder = lm[LM.RIGHT_SHOULDER];
  const lHip = lm[LM.LEFT_HIP];
  const rHip = lm[LM.RIGHT_HIP];
  const lAnkle = lm[LM.LEFT_ANKLE];
  const rAnkle = lm[LM.RIGHT_ANKLE];

  const keyPoints = [nose, lShoulder, rShoulder, lHip, rHip, lAnkle, rAnkle];
  const visibleCount = keyPoints.filter((p) => p && (p.visibility ?? 1) >= 0.45).length;
  const averageConfidence = Number(
    (
      keyPoints.reduce((acc, p) => acc + (p?.visibility ?? 0), 0) /
      Math.max(1, keyPoints.length)
    ).toFixed(2)
  );
  const confidenceOk = visibleCount >= 5;
  if (!confidenceOk) {
    issues.push('주요 신체 관절점 인식 신뢰도가 낮습니다. 밝은 곳에서 몸에 붙는 복장으로 다시 촬영해주세요.');
  }

  const headVisible = Boolean(nose && (nose.visibility ?? 1) >= 0.4);
  const footVisible = Boolean(
    (lAnkle && (lAnkle.visibility ?? 1) >= 0.35) ||
    (rAnkle && (rAnkle.visibility ?? 1) >= 0.35)
  );
  const headToToeVisible = headVisible && footVisible;
  if (!headToToeVisible) {
    issues.push('머리부터 발끝까지 모두 화면 안에 들어와야 합니다.');
  }

  const xs = lm.map((p) => p.x);
  const ys = lm.map((p) => p.y);
  const notClipped =
    Math.min(...xs) > 0.02 &&
    Math.max(...xs) < 0.98 &&
    Math.min(...ys) > 0.02 &&
    Math.max(...ys) < 0.98;
  if (!notClipped) {
    issues.push('신체 일부가 화면 가장자리 밖으로 잘렸습니다. 조금 더 뒤로 물러서서 촬영해주세요.');
  }

  // Orientation check using aspect-corrected pixel proportions
  const shoulderDx = Math.abs(lShoulder.x - rShoulder.x) * imageWidth;
  const torsoDy = Math.abs((lHip.y + rHip.y) / 2 - (lShoulder.y + rShoulder.y) / 2) * imageHeight;
  const ratio = torsoDy > 5 ? shoulderDx / torsoDy : 0;

  let orientationOk = true;
  if (expectedView === 'front' && ratio < 0.25) {
    orientationOk = false;
    issues.push('정면 자세가 아닙니다. 카메라를 정면으로 바라보고 서주세요.');
  } else if (expectedView === 'side' && ratio > 0.48) {
    orientationOk = false;
    issues.push('측면 자세가 잘 보이지 않습니다. 몸을 옆으로 90도 돌려 측면이 보이게 서주세요.');
  }

  return {
    isValid: issues.length === 0,
    personCount: 1,
    headToToeVisible,
    notClipped,
    confidenceOk,
    orientationOk,
    issues,
    uncertaintyNote:
      '카메라 수평 및 조명 상태는 자동 판단이 제한적이므로, 가이드선에 맞춰 수평으로 촬영되었는지 확인해주세요.',
    landmarks: serializeLandmarks(lm),
    imageWidth,
    imageHeight,
    averageConfidence,
  };
}

export async function detectLandmarksFromStoredImage(imageSrc: string): Promise<{
  landmarks: PoseLandmarkPoint[];
  imageWidth: number;
  imageHeight: number;
}> {
  const img = await loadImageElement(imageSrc);
  const imageWidth = img.naturalWidth || img.width || 300;
  const imageHeight = img.naturalHeight || img.height || 400;
  const landmarker = await getPoseLandmarker();
  const result = landmarker.detect(img);
  const firstPose = result.landmarks?.[0] || [];
  return {
    landmarks: firstPose.slice(0, 33).map((p) => ({
      x: p.x,
      y: p.y,
      z: typeof p.z === 'number' && Number.isFinite(p.z) ? p.z : null,
      visibility: typeof p.visibility === 'number' && Number.isFinite(p.visibility) ? p.visibility : 0,
      presence: typeof p.presence === 'number' && Number.isFinite(p.presence) ? p.presence : null,
    })),
    imageWidth,
    imageHeight,
  };
}

export function getRequiredMinVisibility(index: number): number {
  return [11, 12, 23, 24].includes(index) ? 0.45 : 0.4;
}

export function isLandmarkUsableForMetric(
  pt: PoseLandmarkPoint | undefined,
  minVis?: number
): boolean {
  if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return false;
  const vis = pt.visibility;
  if (typeof vis !== 'number' || !Number.isFinite(vis)) return false;
  return vis >= (minVis ?? 0.4);
}

export function drawPoseOverlay(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  landmarks: PoseLandmarkPoint[]
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  if (!landmarks.length) return;

  ctx.lineWidth = Math.max(2, canvas.width * 0.006);
  ctx.strokeStyle = '#34D399';

  for (const [a, b] of POSE_CONNECTIONS) {
    const pa = landmarks[a];
    const pb = landmarks[b];
    if (
      !isLandmarkUsableForMetric(pa, getRequiredMinVisibility(a)) ||
      !isLandmarkUsableForMetric(pb, getRequiredMinVisibility(b))
    ) {
      continue;
    }

    ctx.beginPath();
    ctx.moveTo(pa.x * canvas.width, pa.y * canvas.height);
    ctx.lineTo(pb.x * canvas.width, pb.y * canvas.height);
    ctx.stroke();
  }

  for (let i = 0; i < landmarks.length; i++) {
    const p = landmarks[i];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    const minVis = getRequiredMinVisibility(i);
    const usable = isLandmarkUsableForMetric(p, minVis);
    const vis = typeof p.visibility === 'number' ? p.visibility : 0;
    const cx = p.x * canvas.width;
    const cy = p.y * canvas.height;
    const r = Math.max(4, canvas.width * 0.012);

    if (!usable) {
      // Draw failed-visibility landmarks as dashed red rings so preview matches actual calculation eligibility
      if (vis >= 0.15 && [7, 8, 11, 12, 23, 24, 25, 26, 27, 28].includes(i)) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([2, 2]);
        ctx.stroke();
        ctx.restore();
      }
      continue;
    }

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = [7, 8, 11, 12, 23, 24].includes(i) ? '#FBBF24' : '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#15803D';
    ctx.stroke();
  }
}

interface PxPoint {
  x: number;
  y: number;
  visibility: number;
}

function toPx(
  pt: PoseLandmarkPoint | undefined,
  width: number,
  height: number,
  minVis = 0.45
): PxPoint | null {
  if (!isLandmarkUsableForMetric(pt, minVis) || !pt) return null;
  const vis = pt.visibility as number;
  return {
    x: pt.x * width,
    y: pt.y * height,
    visibility: vis,
  };
}

function avgConf(...pts: (PxPoint | null)[]): number | null {
  const valid = pts.filter((p): p is PxPoint => p !== null);
  if (valid.length === 0) return null;
  return Number(
    (valid.reduce((sum, p) => sum + p.visibility, 0) / valid.length).toFixed(2)
  );
}

function horizontalTiltDeg(a: PxPoint, b: PxPoint): number | null {
  if (Math.hypot(b.x - a.x, b.y - a.y) < 1) return null;
  const rawRad = Math.atan2(b.y - a.y, b.x - a.x);
  let deg = Math.abs((rawRad * 180) / Math.PI);
  if (deg > 90) deg = Math.abs(180 - deg);
  return Number.isFinite(deg) ? Number(deg.toFixed(1)) : null;
}

function verticalDeviationDeg(a: PxPoint, b: PxPoint): number | null {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(b.y - a.y);
  if (Math.hypot(dx, dy) < 1) return null;
  const deg = (Math.atan2(dx, Math.max(1, dy)) * 180) / Math.PI;
  return Number.isFinite(deg) ? Number(deg.toFixed(1)) : null;
}

function buildLandmarkUnavailableReason(params: {
  landmarks: PoseLandmarkPoint[];
  required: { index: number; label: string; minVis: number }[];
  viewLabel: '정면' | '측면';
  allPointsPresentButCalcFailed: boolean;
}): UnavailableReasonInfo {
  const { landmarks, required, viewLabel, allPointsPresentButCalcFailed } = params;
  if (!landmarks || landmarks.length === 0) {
    return {
      category: 'landmark_not_detected',
      label: '관절점 인식 실패',
      detail: `${viewLabel} 사진에서 필요한 ${required.map((r) => r.label).join('·')} 관절점이 인식되지 않았어요.`,
      solution: `${viewLabel} 전신이 밝고 선명하게 보이도록 다시 촬영하거나, 저장된 사진이 있다면 재분석을 실행해주세요.`,
    };
  }

  const missingPts = required.filter((r) => !landmarks[r.index]);
  if (missingPts.length > 0) {
    return {
      category: 'landmark_not_detected',
      label: '관절점 인식 실패',
      detail: `필요한 ${missingPts.map((m) => `${m.label}(${m.index})`).join(', ')} 관절점이 추출되지 않았어요.`,
      solution: `프레임 안에 전신이 모두 들어오도록 거리를 두고 다시 촬영해주세요.`,
    };
  }

  const lowVisPts = required.filter(
    (r) => (landmarks[r.index]?.visibility ?? 1) < r.minVis
  );
  if (lowVisPts.length > 0) {
    const detailList = lowVisPts
      .map((l) => `${l.label}(${l.index}) ${(landmarks[l.index]?.visibility ?? 0).toFixed(2)}<${l.minVis}`)
      .join(', ');
    return {
      category: 'low_visibility',
      label: '가시성 부족',
      detail: `관절점이 가려져 정확한 측정이 어려워요. (${detailList})`,
      solution: '몸 윤곽이 드러나는 복장으로 밝은 곳에서 촬영하고, 머리카락·팔에 관절이 가려지지 않게 서주세요.',
    };
  }

  if (allPointsPresentButCalcFailed) {
    return {
      category: 'calculation_error',
      label: '계산 오류',
      detail: '관절점은 인식되었지만 각도 계산에 실패했어요. (기준선 길이 부족)',
      solution: '신체가 프레임에 너무 작게 찍히지 않도록 가까이서 다시 촬영해주세요.',
    };
  }

  return {
    category: 'calculation_error',
    label: '계산 오류',
    detail: '측정값 산출 조건을 충족하지 못했어요.',
    solution: '자세 촬영 가이드를 참고해 다시 촬영해주세요.',
  };
}

/**
 * Computes CVA and FSA directly from user-confirmed anatomical markers on the side image.
 * - CVA: angle above horizontal of line C7 -> Tragus (higher = better, normal >= 50°)
 * - FSA: forward angle from vertical plumb line of C7 -> Acromion (lower = better, normal < 52°)
 */
export function computeSideCvaAndFsaFromMarkers(
  markers: AnatomicalMarkers | undefined,
  imageWidth = 300,
  imageHeight = 400
): { cvaDeg: number | null; fsaDeg: number | null } {
  if (!markers?.c7) return { cvaDeg: null, fsaDeg: null };
  const c7x = markers.c7.x * imageWidth;
  const c7y = markers.c7.y * imageHeight;

  let cvaDeg: number | null = null;
  if (markers.tragus) {
    const tx = markers.tragus.x * imageWidth;
    const ty = markers.tragus.y * imageHeight;
    const dx = Math.abs(tx - c7x);
    const dy = c7y - ty; // tragus must be vertically above C7
    if (dy > 1 && (dx > 1 || dy > 4)) {
      const deg = (Math.atan2(dy, Math.max(1, dx)) * 180) / Math.PI;
      cvaDeg = Number(Math.max(5, Math.min(89, deg)).toFixed(1));
    }
  }

  let fsaDeg: number | null = null;
  if (markers.acromion) {
    const ax = markers.acromion.x * imageWidth;
    const ay = markers.acromion.y * imageHeight;
    const dxForward = Math.abs(ax - c7x);
    const dyVertical = Math.abs(ay - c7y);
    if (dxForward > 1 || dyVertical > 1) {
      const deg = (Math.atan2(dxForward, Math.max(1, dyVertical)) * 180) / Math.PI;
      fsaDeg = Number(Math.max(5, Math.min(89, deg)).toFixed(1));
    }
  }

  return { cvaDeg, fsaDeg };
}

function resolveMarkerSourceFromParams(
  markers: AnatomicalMarkers | undefined,
  explicitSource?: MarkerSource
): MarkerSource {
  if (explicitSource) return explicitSource;
  if (markers?.source) return markers.source;
  if (markers?.c7 && (markers.tragus || markers.acromion)) return 'user_confirmed';
  return 'none';
}

export function computeFrontAndSideMetrics(params: {
  frontLandmarks: PoseLandmarkPoint[];
  sideLandmarks: PoseLandmarkPoint[];
  frontImageWidth?: number;
  frontImageHeight?: number;
  sideImageWidth?: number;
  sideImageHeight?: number;
  anatomicalMarkers?: AnatomicalMarkers;
  markerSource?: MarkerSource;
  markerValidationReport?: MarkerValidationReport;
}): {
  frontMetrics: Record<FrontMetricId, PostureMetricDetail>;
  sideMetrics: Record<SideMetricId, PostureMetricDetail>;
  items: Record<PostureItemId, PostureItemResult>;
  kneeAlignment: NonNullable<PostureAnalysisRecord['kneeAlignment']>;
  overallScore: number | null;
  overallStatus: PostureStatus;
  summaryTip: string;
  cvaDeg: number | null;
  fsaDeg: number | null;
  markerSource: MarkerSource;
  measurementMethod: string;
  validationStatus: ValidationStatus;
} {
  const fw = params.frontImageWidth || 300;
  const fh = params.frontImageHeight || 400;
  const sw = params.sideImageWidth || 300;
  const sh = params.sideImageHeight || 400;

  const flm = params.frontLandmarks || [];
  const slm = params.sideLandmarks || [];

  // ---------------- FRONT 5 METRICS ----------------
  const fLEar = toPx(flm[LM.LEFT_EAR], fw, fh, 0.4);
  const fREar = toPx(flm[LM.RIGHT_EAR], fw, fh, 0.4);
  const headTiltVal = fLEar && fREar ? horizontalTiltDeg(fLEar, fREar) : null;
  const headTiltStatus = classifyHeadTiltDeg(headTiltVal);

  const fLSh = toPx(flm[LM.LEFT_SHOULDER], fw, fh, 0.45);
  const fRSh = toPx(flm[LM.RIGHT_SHOULDER], fw, fh, 0.45);
  const shoulderTiltVal = fLSh && fRSh ? horizontalTiltDeg(fLSh, fRSh) : null;
  const shoulderTiltStatus = classifyShoulderTiltDeg(shoulderTiltVal);

  const fLHip = toPx(flm[LM.LEFT_HIP], fw, fh, 0.45);
  const fRHip = toPx(flm[LM.RIGHT_HIP], fw, fh, 0.45);
  const pelvicTiltVal = fLHip && fRHip ? horizontalTiltDeg(fLHip, fRHip) : null;
  const pelvicTiltStatus = classifyPelvicTiltDeg(pelvicTiltVal);

  let trunkTiltVal: number | null = null;
  if (fLSh && fRSh && fLHip && fRHip) {
    const midSh: PxPoint = {
      x: (fLSh.x + fRSh.x) / 2,
      y: (fLSh.y + fRSh.y) / 2,
      visibility: (fLSh.visibility + fRSh.visibility) / 2,
    };
    const midHip: PxPoint = {
      x: (fLHip.x + fRHip.x) / 2,
      y: (fLHip.y + fRHip.y) / 2,
      visibility: (fLHip.visibility + fRHip.visibility) / 2,
    };
    trunkTiltVal = verticalDeviationDeg(midSh, midHip);
  }
  const trunkTiltStatus = classifyTrunkTiltDeg(trunkTiltVal);

  const fLKnee = toPx(flm[LM.LEFT_KNEE], fw, fh, 0.4);
  const fRKnee = toPx(flm[LM.RIGHT_KNEE], fw, fh, 0.4);
  const fLAnkle = toPx(flm[LM.LEFT_ANKLE], fw, fh, 0.4);
  const fRAnkle = toPx(flm[LM.RIGHT_ANKLE], fw, fh, 0.4);

  let kneeDevVal: number | null = null;
  if (fLHip && fRHip && fLKnee && fRKnee && fLAnkle && fRAnkle) {
    const calcLegDev = (hip: PxPoint, knee: PxPoint, ankle: PxPoint) => {
      const len = Math.hypot(ankle.x - hip.x, ankle.y - hip.y);
      const t = (knee.y - hip.y) / Math.max(1, ankle.y - hip.y);
      const expectedX = hip.x + (ankle.x - hip.x) * t;
      return len > 5 ? (Math.abs(knee.x - expectedX) / len) * 100 : null;
    };
    const leftDev = calcLegDev(fLHip, fLKnee, fLAnkle);
    const rightDev = calcLegDev(fRHip, fRKnee, fRAnkle);
    if (leftDev !== null && rightDev !== null) {
      kneeDevVal = Number(Math.max(leftDev, rightDev).toFixed(1));
    }
  }
  const kneeDevStatus = classifyKneeDeviationPct(kneeDevVal);

  const frontMetrics: Record<FrontMetricId, PostureMetricDetail> = {
    headTilt: {
      id: 'headTilt',
      view: 'front',
      name: FRONT_CRITERIA_SPECS.headTilt.name,
      tabLabel: FRONT_CRITERIA_SPECS.headTilt.tabLabel,
      value: headTiltVal,
      unit: '°',
      valueText: headTiltVal !== null ? `${headTiltVal}°` : '측정 불가',
      status: headTiltStatus,
      method: headTiltVal !== null ? 'mediapipe_landmark' : 'unavailable',
      confidence: avgConf(fLEar, fREar),
      isMeasurable: headTiltVal !== null,
      normalRange: FRONT_CRITERIA_SPECS.headTilt.normalRange,
      thresholdNote: '정상 ≤3.4°, 주의 >3.4°~4.8°, 위험 >4.8°~6.2°, 심각 >6.2° (20~30대 시범 기준)',
      description:
        headTiltVal !== null
          ? `정면 양쪽 귀 관절점(7, 8) 연결선의 수평 기울기가 ${headTiltVal}°로 측정되었습니다.`
          : '정면 사진에서 양쪽 귀 관절점이 선명하게 인식되지 않아 측정하지 못했습니다.',
      focusAreas: ['목 측면 스트레칭', '상부 승모근 이완', '시선 수평 유지'],
      recommendedMoves: ['측면 목 스트레칭', '턱 당기기(친턱)', '어깨 으쓱 내리기'],
      measurementNote: 'MediaPipe 정면 귀(7, 8) 관절점 실측',
      unavailableReason:
        headTiltVal === null
          ? buildLandmarkUnavailableReason({
              landmarks: flm,
              required: [
                { index: LM.LEFT_EAR, label: '좌 귀', minVis: 0.4 },
                { index: LM.RIGHT_EAR, label: '우 귀', minVis: 0.4 },
              ],
              viewLabel: '정면',
              allPointsPresentButCalcFailed: Boolean(fLEar && fREar),
            })
          : undefined,
    },
    shoulderTilt: {
      id: 'shoulderTilt',
      view: 'front',
      name: FRONT_CRITERIA_SPECS.shoulderTilt.name,
      tabLabel: FRONT_CRITERIA_SPECS.shoulderTilt.tabLabel,
      value: shoulderTiltVal,
      unit: '°',
      valueText: shoulderTiltVal !== null ? `${shoulderTiltVal}°` : '측정 불가',
      status: shoulderTiltStatus,
      method: shoulderTiltVal !== null ? 'mediapipe_landmark' : 'unavailable',
      confidence: avgConf(fLSh, fRSh),
      isMeasurable: shoulderTiltVal !== null,
      normalRange: FRONT_CRITERIA_SPECS.shoulderTilt.normalRange,
      thresholdNote: '정상 ≤2.3°, 주의 >2.3°~3.3°, 위험 >3.3°~4.3°, 심각 >4.3° (20~30대 시범 기준)',
      description:
        shoulderTiltVal !== null
          ? `정면 좌·우 어깨 관절점(11, 12)의 수평 기울기가 ${shoulderTiltVal}°로 측정되었습니다.`
          : '정면 양쪽 어깨 관절점 신뢰도가 부족해 측정하지 못했습니다.',
      focusAreas: ['좌우 어깨 대칭', '상부 승모근 이완', '견갑골 안정화'],
      recommendedMoves: ['원암 밴드 로우', '사이드 플랭크', '세라밴드 풀 어파트'],
      measurementNote: 'MediaPipe 정면 어깨(11, 12) 관절점 실측',
      unavailableReason:
        shoulderTiltVal === null
          ? buildLandmarkUnavailableReason({
              landmarks: flm,
              required: [
                { index: LM.LEFT_SHOULDER, label: '좌 어깨', minVis: 0.45 },
                { index: LM.RIGHT_SHOULDER, label: '우 어깨', minVis: 0.45 },
              ],
              viewLabel: '정면',
              allPointsPresentButCalcFailed: Boolean(fLSh && fRSh),
            })
          : undefined,
    },
    pelvicTilt: {
      id: 'pelvicTilt',
      view: 'front',
      name: FRONT_CRITERIA_SPECS.pelvicTilt.name,
      tabLabel: FRONT_CRITERIA_SPECS.pelvicTilt.tabLabel,
      value: pelvicTiltVal,
      unit: '°',
      valueText: pelvicTiltVal !== null ? `${pelvicTiltVal}°` : '측정 불가',
      status: pelvicTiltStatus,
      method: pelvicTiltVal !== null ? 'mediapipe_landmark' : 'unavailable',
      confidence: avgConf(fLHip, fRHip),
      isMeasurable: pelvicTiltVal !== null,
      normalRange: FRONT_CRITERIA_SPECS.pelvicTilt.normalRange,
      thresholdNote: '정상 ≤3.9°, 주의 >3.9°~5.5°, 위험 >5.5°~7.1°, 심각 >7.1° (장골능 추정점 참고 검증 필요)',
      description:
        pelvicTiltVal !== null
          ? `정면 좌·우 골반 관절점(23, 24) 기울기가 ${pelvicTiltVal}°로 측정되었습니다.`
          : '정면 골반 관절점 신뢰도가 부족해 측정하지 못했습니다.',
      focusAreas: ['골반 중립', '중둔근 강화', '코어 안정화'],
      recommendedMoves: ['클램쉘', '힙 브릿지', '데드버그'],
      measurementNote: 'MediaPipe 정면 고관절(23, 24) 관절점 기반 추정',
      unavailableReason:
        pelvicTiltVal === null
          ? buildLandmarkUnavailableReason({
              landmarks: flm,
              required: [
                { index: LM.LEFT_HIP, label: '좌 골반', minVis: 0.45 },
                { index: LM.RIGHT_HIP, label: '우 골반', minVis: 0.45 },
              ],
              viewLabel: '정면',
              allPointsPresentButCalcFailed: Boolean(fLHip && fRHip),
            })
          : undefined,
    },
    trunkTilt: {
      id: 'trunkTilt',
      view: 'front',
      name: FRONT_CRITERIA_SPECS.trunkTilt.name,
      tabLabel: FRONT_CRITERIA_SPECS.trunkTilt.tabLabel,
      value: trunkTiltVal,
      unit: '°',
      valueText: trunkTiltVal !== null ? `${trunkTiltVal}°` : '측정 불가',
      status: trunkTiltStatus,
      method: trunkTiltVal !== null ? 'mediapipe_landmark' : 'unavailable',
      confidence: avgConf(fLSh, fRSh, fLHip, fRHip),
      isMeasurable: trunkTiltVal !== null,
      normalRange: FRONT_CRITERIA_SPECS.trunkTilt.normalRange,
      thresholdNote: '정상 ≤2.8°, 주의 >2.8°~4.0°, 위험 >4.0°~5.2°, 심각 >5.2° (20~30대 시범 기준)',
      description:
        trunkTiltVal !== null
          ? `어깨 중점과 골반 중점을 잇는 몸통 중심선이 수직선 대비 ${trunkTiltVal}° 기울어져 있습니다.`
          : '정면 어깨 또는 골반 관절점이 불분명해 몸통 기울기를 측정하지 못했습니다.',
      focusAreas: ['체간 코어 정렬', '좌우 측면 균형', '척추 중립 유지'],
      recommendedMoves: ['버드독', '사이드 플랭크', '필라테스 코어 루틴'],
      measurementNote: 'MediaPipe 정면 어깨·골반 중점 수직 편차 실측',
      unavailableReason:
        trunkTiltVal === null
          ? buildLandmarkUnavailableReason({
              landmarks: flm,
              required: [
                { index: LM.LEFT_SHOULDER, label: '좌 어깨', minVis: 0.45 },
                { index: LM.RIGHT_SHOULDER, label: '우 어깨', minVis: 0.45 },
                { index: LM.LEFT_HIP, label: '좌 골반', minVis: 0.45 },
                { index: LM.RIGHT_HIP, label: '우 골반', minVis: 0.45 },
              ],
              viewLabel: '정면',
              allPointsPresentButCalcFailed: Boolean(fLSh && fRSh && fLHip && fRHip),
            })
          : undefined,
    },
    kneeDeviation: {
      id: 'kneeDeviation',
      view: 'front',
      name: FRONT_CRITERIA_SPECS.kneeDeviation.name,
      tabLabel: FRONT_CRITERIA_SPECS.kneeDeviation.tabLabel,
      value: kneeDevVal,
      unit: '%',
      valueText: kneeDevVal !== null ? `${kneeDevVal}%` : '측정 불가',
      status: kneeDevStatus,
      method: kneeDevVal !== null ? 'mediapipe_landmark' : 'unavailable',
      confidence: avgConf(fLHip, fRHip, fLKnee, fRKnee, fLAnkle, fRAnkle),
      isMeasurable: kneeDevVal !== null,
      normalRange: FRONT_CRITERIA_SPECS.kneeDeviation.normalRange,
      thresholdNote: '정상 ≤3%, 주의 >3%~6%, 위험 >6%~9%, 심각 >9% (자체 시범 기준)',
      description:
        kneeDevVal !== null
          ? `고관절-발목 직선 대비 무릎 중심의 수평 편차가 다리 길이의 ${kneeDevVal}%로 측정되었습니다.`
          : '정면 무릎 또는 발목 관절점 신뢰도가 낮아 측정하지 못했습니다.',
      focusAreas: ['하체 정렬', '고관절 외회전근', '발목 안정성'],
      recommendedMoves: ['클램쉘', '스쿼트 정렬 연습', '싱글 레그 밸런스'],
      measurementNote: 'MediaPipe 정면 고관절·무릎·발목 실측 비율',
      unavailableReason:
        kneeDevVal === null
          ? buildLandmarkUnavailableReason({
              landmarks: flm,
              required: [
                { index: LM.LEFT_HIP, label: '좌 골반', minVis: 0.45 },
                { index: LM.RIGHT_HIP, label: '우 골반', minVis: 0.45 },
                { index: LM.LEFT_KNEE, label: '좌 무릎', minVis: 0.4 },
                { index: LM.RIGHT_KNEE, label: '우 무릎', minVis: 0.4 },
                { index: LM.LEFT_ANKLE, label: '좌 발목', minVis: 0.4 },
                { index: LM.RIGHT_ANKLE, label: '우 발목', minVis: 0.4 },
              ],
              viewLabel: '정면',
              allPointsPresentButCalcFailed: Boolean(
                fLHip && fRHip && fLKnee && fRKnee && fLAnkle && fRAnkle
              ),
            })
          : undefined,
    },
  };

  // ---------------- SIDE 6 METRICS (Same-side pairing per metric) ----------------
  const leftUpperSum =
    (slm[LM.LEFT_EAR]?.visibility ?? 0) +
    (slm[LM.LEFT_SHOULDER]?.visibility ?? 0) +
    (slm[LM.LEFT_HIP]?.visibility ?? 0);
  const rightUpperSum =
    (slm[LM.RIGHT_EAR]?.visibility ?? 0) +
    (slm[LM.RIGHT_SHOULDER]?.visibility ?? 0) +
    (slm[LM.RIGHT_HIP]?.visibility ?? 0);
  const preferLeft = leftUpperSum >= rightUpperSum;

  const getSidePoints = (isLeft: boolean) => ({
    ear: toPx(slm[isLeft ? LM.LEFT_EAR : LM.RIGHT_EAR], sw, sh, 0.4),
    shoulder: toPx(slm[isLeft ? LM.LEFT_SHOULDER : LM.RIGHT_SHOULDER], sw, sh, 0.45),
    hip: toPx(slm[isLeft ? LM.LEFT_HIP : LM.RIGHT_HIP], sw, sh, 0.45),
    knee: toPx(slm[isLeft ? LM.LEFT_KNEE : LM.RIGHT_KNEE], sw, sh, 0.4),
    ankle: toPx(slm[isLeft ? LM.LEFT_ANKLE : LM.RIGHT_ANKLE], sw, sh, 0.4),
    side: (isLeft ? 'left' : 'right') as 'left' | 'right',
  });

  const leftPts = getSidePoints(true);
  const rightPts = getSidePoints(false);
  const orderedSides = preferLeft ? [leftPts, rightPts] : [rightPts, leftPts];

  const dominantPts = orderedSides[0];

  // Mode A: Anatomical Markers for CVA & FSA (AI-estimated or user-confirmed)
  const resolvedMarkerSource = resolveMarkerSourceFromParams(
    params.anatomicalMarkers,
    params.markerSource
  );
  const { cvaDeg, fsaDeg } = computeSideCvaAndFsaFromMarkers(params.anatomicalMarkers, sw, sh);
  const cvaStatus = classifySideCvaDeg(cvaDeg);
  const fsaStatus = classifySideFsaDeg(fsaDeg);
  const isAiEstimatedMarker = resolvedMarkerSource === 'ai_estimated';

  // Mode B / MediaPipe Same-Side Metrics
  const headForwardSide = orderedSides.find((s) => s.ear && s.shoulder && s.hip) ?? null;
  let headForwardVal: number | null = null;
  if (headForwardSide?.ear && headForwardSide.shoulder && headForwardSide.hip) {
    const torsoLen = Math.hypot(
      headForwardSide.shoulder.x - headForwardSide.hip.x,
      headForwardSide.shoulder.y - headForwardSide.hip.y
    );
    const dx = Math.abs(headForwardSide.ear.x - headForwardSide.shoulder.x);
    headForwardVal = torsoLen > 5 ? Number(((dx / torsoLen) * 100).toFixed(1)) : null;
  }
  const headForwardStatus = classifyHeadForwardPct(headForwardVal);

  // Same-side shoulder + hip for torsoForward (and FSA shoulder-forward proxy)
  const torsoSide = orderedSides.find((s) => s.shoulder && s.hip) ?? null;
  const torsoForwardVal =
    torsoSide?.shoulder && torsoSide.hip
      ? verticalDeviationDeg(torsoSide.shoulder, torsoSide.hip)
      : null;
  const torsoForwardStatus = classifyTorsoForwardDeg(torsoForwardVal);

  let shoulderForwardProxyPct: number | null = null;
  if (torsoSide?.shoulder && torsoSide.hip) {
    const torsoLen = Math.hypot(
      torsoSide.shoulder.x - torsoSide.hip.x,
      torsoSide.shoulder.y - torsoSide.hip.y
    );
    const dx = Math.abs(torsoSide.shoulder.x - torsoSide.hip.x);
    shoulderForwardProxyPct = torsoLen > 5 ? Number(((dx / torsoLen) * 100).toFixed(1)) : null;
  }

  // Same-side ear + ankle matching SIDE_CRITERIA_SPECS.fullBodyVertical
  const verticalSide = orderedSides.find((s) => s.ear && s.ankle) ?? null;
  const fullBodyVerticalVal =
    verticalSide?.ear && verticalSide.ankle
      ? verticalDeviationDeg(verticalSide.ear, verticalSide.ankle)
      : null;
  const fullBodyVerticalStatus = classifyFullBodyVerticalDeg(fullBodyVerticalVal);

  // Same-side hip + knee + ankle for kneeFlexion
  const kneeSide = orderedSides.find((s) => s.hip && s.knee && s.ankle) ?? null;
  let kneeFlexionVal: number | null = null;
  if (kneeSide?.hip && kneeSide.knee && kneeSide.ankle) {
    const v1x = kneeSide.hip.x - kneeSide.knee.x;
    const v1y = kneeSide.hip.y - kneeSide.knee.y;
    const v2x = kneeSide.ankle.x - kneeSide.knee.x;
    const v2y = kneeSide.ankle.y - kneeSide.knee.y;
    const mag1 = Math.hypot(v1x, v1y);
    const mag2 = Math.hypot(v2x, v2y);
    if (mag1 > 5 && mag2 > 5) {
      const cosTheta = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (mag1 * mag2)));
      const internalDeg = (Math.acos(cosTheta) * 180) / Math.PI;
      const diff = Math.abs(180 - internalDeg);
      kneeFlexionVal = Number.isFinite(diff) ? Number(diff.toFixed(1)) : null;
    }
  }
  const kneeFlexionStatus = classifyKneeFlexionDeg(kneeFlexionVal);

  const sideReq = (lIdx: number, rIdx: number, lLabel: string, rLabel: string, minVis: number) =>
    dominantPts.side === 'left'
      ? { index: lIdx, label: lLabel, minVis }
      : { index: rIdx, label: rLabel, minVis };

  const cvaProxy: ProxyMetricEstimate | undefined =
    (cvaDeg === null || isAiEstimatedMarker) && headForwardVal !== null
      ? {
          label: '머리 전방 변위 (MediaPipe 참고 추정 · CVA 아님)',
          valueText: `${headForwardVal}%`,
          note: 'MediaPipe 귀-어깨 수평 변위 비율을 함께 제공합니다.',
        }
      : undefined;

  const fsaProxy: ProxyMetricEstimate | undefined =
    (fsaDeg === null || isAiEstimatedMarker) && shoulderForwardProxyPct !== null
      ? {
          label: '어깨 전방 변위 (MediaPipe 참고 추정 · FSA 아님)',
          valueText: `${shoulderForwardProxyPct}%`,
          note: 'MediaPipe 어깨-골반 수평 변위 비율을 함께 제공합니다.',
        }
      : undefined;

  const cvaValidationStatus: ValidationStatus =
    cvaDeg !== null
      ? isAiEstimatedMarker
        ? 'ai_unverified'
        : 'verified_manual'
      : params.markerValidationReport && !params.markerValidationReport.isValid
      ? 'ai_rejected'
      : headForwardVal !== null
      ? 'proxy_fallback'
      : 'insufficient_markers';

  const fsaValidationStatus: ValidationStatus =
    fsaDeg !== null
      ? isAiEstimatedMarker
        ? 'ai_unverified'
        : 'verified_manual'
      : params.markerValidationReport && !params.markerValidationReport.isValid
      ? 'ai_rejected'
      : shoulderForwardProxyPct !== null
      ? 'proxy_fallback'
      : 'insufficient_markers';

  const occlusionSuffix = params.markerValidationReport?.occlusionNote
    ? ` (${params.markerValidationReport.occlusionNote})`
    : '';

  const sideMetrics: Record<SideMetricId, PostureMetricDetail> = {
    cva: {
      id: 'cva',
      view: 'side',
      name: SIDE_CRITERIA_SPECS.cva.name,
      tabLabel: SIDE_CRITERIA_SPECS.cva.tabLabel,
      value: cvaDeg,
      unit: '°',
      valueText: cvaDeg !== null ? `${cvaDeg}°` : '측정 불가',
      status: cvaStatus,
      method: cvaDeg !== null ? 'anatomical_marker' : 'unavailable',
      markerSource: cvaDeg !== null ? resolvedMarkerSource : 'none',
      validationStatus: cvaValidationStatus,
      isProvisional: cvaDeg !== null && isAiEstimatedMarker,
      confidence: cvaDeg !== null ? (isAiEstimatedMarker ? 0.75 : 0.95) : null,
      isMeasurable: cvaDeg !== null,
      normalRange: SIDE_CRITERIA_SPECS.cva.normalRange,
      thresholdNote:
        cvaDeg !== null && isAiEstimatedMarker
          ? 'AI 추정 기준점 기반 참고 수치입니다. 확정 임상 판정이 아닙니다.'
          : '정상 ≥50°, 주의 45.5°~<50°, 위험 43°~<45.5°, 심각 <43° (시범 기준)',
      description:
        cvaDeg !== null
          ? isAiEstimatedMarker
            ? `AI가 추정한 귀 이주·C7 기준점 기반 CVA 참고 각도는 ${cvaDeg}°입니다. (임상 확정 판정이 아닌 참고치)`
            : `확인된 귀 이주(Tragus)와 제7경추(C7) 기준점으로 계산한 CVA 각도가 ${cvaDeg}°입니다.`
          : '귀 이주와 C7 기준점이 확인되지 않아 CVA 각도를 산출하지 못했습니다.',
      focusAreas: ['심부 경추 굴곡근', '흉추 가동성', '거북목 교정'],
      recommendedMoves: ['턱 당기기(친턱)', '흉추 폼롤러 신전', '벽 천사 스트레칭'],
      measurementNote:
        cvaDeg !== null
          ? isAiEstimatedMarker
            ? 'AI 추정 기준점(귀 이주·C7) 기반 참고치'
            : '확인된 해부학 기준점(귀 이주·C7) 기반 CVA 실측'
          : 'C7·귀 이주 기준점 미지정 (측정 불가)',
      proxyEstimate: cvaProxy,
      unavailableReason:
        cvaDeg === null
          ? !params.anatomicalMarkers?.c7 || !params.anatomicalMarkers?.tragus
            ? {
                category: 'missing_anatomical_marker',
                label: '기준점 부족',
                detail: `측면 사진에서 귀 이주·C7이 가려져 측정하지 못했어요.${occlusionSuffix}`,
                solution: '직접 기준점을 지정하거나 밝은 곳에서 다시 촬영해주세요.',
              }
            : {
                category: 'calculation_error',
                label: '계산 오류',
                detail: '기준점 거리가 너무 가까워 CVA 각도를 계산하지 못했어요.',
                solution: '직접 기준점을 다시 지정하거나 재촬영해 주세요.',
              }
          : undefined,
    },
    fsa: {
      id: 'fsa',
      view: 'side',
      name: SIDE_CRITERIA_SPECS.fsa.name,
      tabLabel: SIDE_CRITERIA_SPECS.fsa.tabLabel,
      value: fsaDeg,
      unit: '°',
      valueText: fsaDeg !== null ? `${fsaDeg}°` : '측정 불가',
      status: fsaStatus,
      method: fsaDeg !== null ? 'anatomical_marker' : 'unavailable',
      markerSource: fsaDeg !== null ? resolvedMarkerSource : 'none',
      validationStatus: fsaValidationStatus,
      isProvisional: fsaDeg !== null && isAiEstimatedMarker,
      confidence: fsaDeg !== null ? (isAiEstimatedMarker ? 0.75 : 0.95) : null,
      isMeasurable: fsaDeg !== null,
      normalRange: SIDE_CRITERIA_SPECS.fsa.normalRange,
      thresholdNote:
        fsaDeg !== null && isAiEstimatedMarker
          ? 'AI 추정 기준점 기반 참고 수치입니다. 확정 임상 판정이 아닙니다.'
          : '정상 <52°, 주의 52°~<57.4°, 위험 57.4°~<60.1°, 심각 ≥60.1° (시범 기준)',
      description:
        fsaDeg !== null
          ? isAiEstimatedMarker
            ? `AI가 추정한 C7·견봉 기준점 기반 FSA 참고 각도는 ${fsaDeg}°입니다. (임상 확정 판정이 아닌 참고치)`
            : `확인된 제7경추(C7)와 견봉(Acromion) 기준점으로 계산한 FSA 각도가 ${fsaDeg}°입니다.`
          : '제7경추(C7)와 견봉 기준점이 확인되지 않아 FSA 각도를 산출하지 못했습니다.',
      focusAreas: ['소흉근 이완', '견갑골 후인', '등 상부 강화'],
      recommendedMoves: ['도어웨이 가슴 스트레칭', '세라밴드 풀 어파트', 'Y-T-W 운동'],
      measurementNote:
        fsaDeg !== null
          ? isAiEstimatedMarker
            ? 'AI 추정 기준점(C7·견봉) 기반 참고치'
            : '확인된 해부학 기준점(C7·견봉) 기반 FSA 실측'
          : 'C7·견봉 기준점 미지정 (측정 불가)',
      proxyEstimate: fsaProxy,
      unavailableReason:
        fsaDeg === null
          ? !params.anatomicalMarkers?.c7 || !params.anatomicalMarkers?.acromion
            ? {
                category: 'missing_anatomical_marker',
                label: '기준점 부족',
                detail: `측면 사진에서 C7·견봉이 가려져 측정하지 못했어요.${occlusionSuffix}`,
                solution: '직접 기준점을 지정하거나 밝은 곳에서 다시 촬영해주세요.',
              }
            : {
                category: 'calculation_error',
                label: '계산 오류',
                detail: 'C7과 견봉 위치가 너무 가까워 FSA 각도를 계산하지 못했어요.',
                solution: '직접 기준점을 다시 지정하거나 재촬영해 주세요.',
              }
          : undefined,
    },
    headForward: {
      id: 'headForward',
      view: 'side',
      name: SIDE_CRITERIA_SPECS.headForward.name,
      tabLabel: SIDE_CRITERIA_SPECS.headForward.tabLabel,
      value: headForwardVal,
      unit: '%',
      valueText: headForwardVal !== null ? `${headForwardVal}%` : '측정 불가',
      status: headForwardStatus,
      method: headForwardVal !== null ? 'mediapipe_proxy' : 'unavailable',
      confidence: headForwardSide
        ? avgConf(headForwardSide.ear, headForwardSide.shoulder, headForwardSide.hip)
        : null,
      isMeasurable: headForwardVal !== null,
      normalRange: SIDE_CRITERIA_SPECS.headForward.normalRange,
      thresholdNote: '정상 ≤10%, 주의 >10%~20%, 위험 >20%~30%, 심각 >30% (MediaPipe 추정 지표)',
      description:
        headForwardVal !== null
          ? `측면 귀-어깨 수평 거리가 상체 길이(어깨-골반) 대비 ${headForwardVal}%로 측정되었습니다. (CVA 대체용 관절점 추정 지표)`
          : '측면 귀·어깨·골반 관절점 신뢰도가 낮아 머리 전방 변위를 측정하지 못했습니다.',
      focusAreas: ['목 안정화', '흉추 펴기', '어깨 정렬'],
      recommendedMoves: ['턱 당기기(친턱)', '벽 천사 스트레칭', '흉추 폼롤러 신전'],
      measurementNote: 'MediaPipe 측면 귀-어깨 수평 변위 비율 (임상 CVA 아님)',
      unavailableReason:
        headForwardVal === null
          ? buildLandmarkUnavailableReason({
              landmarks: slm,
              required: [
                sideReq(LM.LEFT_EAR, LM.RIGHT_EAR, '좌 귀', '우 귀', 0.4),
                sideReq(LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, '좌 어깨', '우 어깨', 0.45),
                sideReq(LM.LEFT_HIP, LM.RIGHT_HIP, '좌 골반', '우 골반', 0.45),
              ],
              viewLabel: '측면',
              allPointsPresentButCalcFailed: Boolean(headForwardSide),
            })
          : undefined,
    },
    torsoForward: {
      id: 'torsoForward',
      view: 'side',
      name: SIDE_CRITERIA_SPECS.torsoForward.name,
      tabLabel: SIDE_CRITERIA_SPECS.torsoForward.tabLabel,
      value: torsoForwardVal,
      unit: '°',
      valueText: torsoForwardVal !== null ? `${torsoForwardVal}°` : '측정 불가',
      status: torsoForwardStatus,
      method: torsoForwardVal !== null ? 'mediapipe_landmark' : 'unavailable',
      confidence: torsoSide ? avgConf(torsoSide.shoulder, torsoSide.hip) : null,
      isMeasurable: torsoForwardVal !== null,
      normalRange: SIDE_CRITERIA_SPECS.torsoForward.normalRange,
      thresholdNote: '정상 ≤3°, 주의 >3°~6°, 위험 >6°~9°, 심각 >9° (20~30대 시범 기준)',
      description:
        torsoForwardVal !== null
          ? `측면 동일 방향(${torsoSide?.side === 'left' ? '좌' : '우'}) 어깨와 골반 연결선이 수직선 대비 ${torsoForwardVal}° 기울어져 있습니다.`
          : '측면 동일 방향의 어깨 또는 골반 관절점이 명확하지 않아 측정하지 못했습니다.',
      focusAreas: ['복부·기립근 균형', '척추 중립', '코어 지지력'],
      recommendedMoves: ['데드버그', '힙 브릿지', '플랭크'],
      measurementNote: 'MediaPipe 측면 동일 방향 어깨-골반 수직 편차 실측',
      unavailableReason:
        torsoForwardVal === null
          ? buildLandmarkUnavailableReason({
              landmarks: slm,
              required: [
                sideReq(LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, '좌 어깨', '우 어깨', 0.45),
                sideReq(LM.LEFT_HIP, LM.RIGHT_HIP, '좌 골반', '우 골반', 0.45),
              ],
              viewLabel: '측면',
              allPointsPresentButCalcFailed: Boolean(torsoSide),
            })
          : undefined,
    },
    fullBodyVertical: {
      id: 'fullBodyVertical',
      view: 'side',
      name: SIDE_CRITERIA_SPECS.fullBodyVertical.name,
      tabLabel: SIDE_CRITERIA_SPECS.fullBodyVertical.tabLabel,
      value: fullBodyVerticalVal,
      unit: '°',
      valueText: fullBodyVerticalVal !== null ? `${fullBodyVerticalVal}°` : '측정 불가',
      status: fullBodyVerticalStatus,
      method: fullBodyVerticalVal !== null ? 'mediapipe_landmark' : 'unavailable',
      confidence: verticalSide ? avgConf(verticalSide.ear, verticalSide.ankle) : null,
      isMeasurable: fullBodyVerticalVal !== null,
      normalRange: SIDE_CRITERIA_SPECS.fullBodyVertical.normalRange,
      thresholdNote: '정상 ≤3.8°, 주의 >3.8°~5.0°, 위험 >5.0°~6.2°, 심각 >6.2° (20~30대 시범 기준)',
      description:
        fullBodyVerticalVal !== null
          ? `측면 동일 방향(${verticalSide?.side === 'left' ? '좌' : '우'}) 귀에서 발목으로 이어지는 전신 중심축이 수직선 대비 ${fullBodyVerticalVal}° 편차를 보입니다.`
          : '측면 동일 방향의 귀 또는 발목 관절점이 선명하지 않아 측정하지 못했습니다.',
      focusAreas: ['전신 수직 중심선', '발목·코어 균형', '바른 기립 자세'],
      recommendedMoves: ['벽 서기 정렬 연습', '파워 워킹', '코어 안정화 루틴'],
      measurementNote: 'MediaPipe 측면 귀-발목 수직 정렬 각도 실측',
      unavailableReason:
        fullBodyVerticalVal === null
          ? buildLandmarkUnavailableReason({
              landmarks: slm,
              required: [
                sideReq(LM.LEFT_EAR, LM.RIGHT_EAR, '좌 귀', '우 귀', 0.4),
                sideReq(LM.LEFT_ANKLE, LM.RIGHT_ANKLE, '좌 발목', '우 발목', 0.4),
              ],
              viewLabel: '측면',
              allPointsPresentButCalcFailed: Boolean(verticalSide),
            })
          : undefined,
    },
    kneeFlexion: {
      id: 'kneeFlexion',
      view: 'side',
      name: SIDE_CRITERIA_SPECS.kneeFlexion.name,
      tabLabel: SIDE_CRITERIA_SPECS.kneeFlexion.tabLabel,
      value: kneeFlexionVal,
      unit: '°',
      valueText: kneeFlexionVal !== null ? `${kneeFlexionVal}°` : '측정 불가',
      status: kneeFlexionStatus,
      method: kneeFlexionVal !== null ? 'mediapipe_landmark' : 'unavailable',
      confidence: kneeSide ? avgConf(kneeSide.hip, kneeSide.knee, kneeSide.ankle) : null,
      isMeasurable: kneeFlexionVal !== null,
      normalRange: SIDE_CRITERIA_SPECS.kneeFlexion.normalRange,
      thresholdNote: '정상 ≤5°, 주의 >5°~10°, 위험 >10°~15°, 심각 >15° (20~30대 시범 기준)',
      description:
        kneeFlexionVal !== null
          ? `측면 동일 방향(${kneeSide?.side === 'left' ? '좌' : '우'}) 고관절-무릎-발목 각도가 180° 기준에서 ${kneeFlexionVal}° 차이를 보입니다.`
          : '측면 동일 방향의 하체 관절점(고관절·무릎·발목) 신뢰도가 부족해 측정하지 못했습니다.',
      focusAreas: ['대퇴사두근·햄스트링 균형', '무릎 과신전 예방', '하지 정렬'],
      recommendedMoves: ['폼롤러 이완 스트레칭', '힙 브릿지', '바른 기립 자세'],
      measurementNote: 'MediaPipe 측면 동일 방향 고관절-무릎-발목 내각 편차 실측',
      unavailableReason:
        kneeFlexionVal === null
          ? buildLandmarkUnavailableReason({
              landmarks: slm,
              required: [
                sideReq(LM.LEFT_HIP, LM.RIGHT_HIP, '좌 골반', '우 골반', 0.45),
                sideReq(LM.LEFT_KNEE, LM.RIGHT_KNEE, '좌 무릎', '우 무릎', 0.4),
                sideReq(LM.LEFT_ANKLE, LM.RIGHT_ANKLE, '좌 발목', '우 발목', 0.4),
              ],
              viewLabel: '측면',
              allPointsPresentButCalcFailed: Boolean(kneeSide),
            })
          : undefined,
    },
  };

  // ---------------- OVERALL SCORE ----------------
  const allDetails = [...Object.values(frontMetrics), ...Object.values(sideMetrics)];
  const measurableDetails = allDetails.filter((m) => m.isMeasurable && m.status !== '측정불가');

  const statusToPoint = (st: PostureStatus): number => {
    switch (st) {
      case '정상':
        return 96;
      case '주의':
        return 74;
      case '위험':
        return 52;
      case '심각':
        return 34;
      default:
        return 0;
    }
  };

  const overallScore =
    measurableDetails.length >= 3
      ? Math.max(
          30,
          Math.min(
            98,
            Math.round(
              measurableDetails.reduce((acc, m) => acc + statusToPoint(m.status), 0) /
                measurableDetails.length
            )
          )
        )
      : null;

  const overallStatus: PostureStatus =
    overallScore === null
      ? '측정불가'
      : overallScore >= 82
      ? '정상'
      : overallScore >= 65
      ? '주의'
      : overallScore >= 48
      ? '위험'
      : '심각';

  // ---------------- BACKWARD-COMPAT ITEMS ----------------
  const primaryHeadMetric = sideMetrics.cva.isMeasurable ? sideMetrics.cva : sideMetrics.headForward;
  const items: Record<PostureItemId, PostureItemResult> = {
    forwardHead: {
      id: 'forwardHead',
      name: sideMetrics.cva.isMeasurable ? '거북목 (CVA)' : '머리 전방 변위',
      tabLabel: sideMetrics.cva.isMeasurable ? '거북목(CVA)' : '머리 변위',
      status: primaryHeadMetric.status,
      valueText: primaryHeadMetric.valueText,
      numericValue: primaryHeadMetric.value,
      unit: primaryHeadMetric.unit,
      normalRange: primaryHeadMetric.normalRange,
      thresholdNote: primaryHeadMetric.thresholdNote,
      description: primaryHeadMetric.description,
      focusAreas: primaryHeadMetric.focusAreas,
      recommendedMoves: primaryHeadMetric.recommendedMoves,
      isMeasurable: primaryHeadMetric.isMeasurable,
      isProvisional: primaryHeadMetric.isProvisional,
      measurementNote: primaryHeadMetric.measurementNote,
    },
    roundShoulder: {
      id: 'roundShoulder',
      name: '라운드숄더 (FSA)',
      tabLabel: '라운드숄더',
      status: sideMetrics.fsa.status,
      valueText: sideMetrics.fsa.valueText,
      numericValue: sideMetrics.fsa.value,
      unit: sideMetrics.fsa.unit,
      normalRange: sideMetrics.fsa.normalRange,
      thresholdNote: sideMetrics.fsa.thresholdNote,
      description: sideMetrics.fsa.description,
      focusAreas: sideMetrics.fsa.focusAreas,
      recommendedMoves: sideMetrics.fsa.recommendedMoves,
      isMeasurable: sideMetrics.fsa.isMeasurable,
      isProvisional: sideMetrics.fsa.isProvisional,
      measurementNote: sideMetrics.fsa.measurementNote,
    },
    shoulderHeight: {
      id: 'shoulderHeight',
      name: '어깨 좌우 기울기',
      tabLabel: '어깨',
      status: frontMetrics.shoulderTilt.status,
      valueText: frontMetrics.shoulderTilt.valueText,
      numericValue: frontMetrics.shoulderTilt.value,
      unit: frontMetrics.shoulderTilt.unit,
      normalRange: frontMetrics.shoulderTilt.normalRange,
      thresholdNote: frontMetrics.shoulderTilt.thresholdNote,
      description: frontMetrics.shoulderTilt.description,
      focusAreas: frontMetrics.shoulderTilt.focusAreas,
      recommendedMoves: frontMetrics.shoulderTilt.recommendedMoves,
      isMeasurable: frontMetrics.shoulderTilt.isMeasurable,
      measurementNote: frontMetrics.shoulderTilt.measurementNote,
    },
    pelvisHeight: {
      id: 'pelvisHeight',
      name: '골반 좌우 기울기',
      tabLabel: '골반',
      status: frontMetrics.pelvicTilt.status,
      valueText: frontMetrics.pelvicTilt.valueText,
      numericValue: frontMetrics.pelvicTilt.value,
      unit: frontMetrics.pelvicTilt.unit,
      normalRange: frontMetrics.pelvicTilt.normalRange,
      thresholdNote: frontMetrics.pelvicTilt.thresholdNote,
      description: frontMetrics.pelvicTilt.description,
      focusAreas: frontMetrics.pelvicTilt.focusAreas,
      recommendedMoves: frontMetrics.pelvicTilt.recommendedMoves,
      isMeasurable: frontMetrics.pelvicTilt.isMeasurable,
      measurementNote: frontMetrics.pelvicTilt.measurementNote,
    },
  };

  const kneeAlignment: NonNullable<PostureAnalysisRecord['kneeAlignment']> = {
    status: frontMetrics.kneeDeviation.status,
    valueText: frontMetrics.kneeDeviation.value !== null ? `편차 ${frontMetrics.kneeDeviation.value}%` : '측정 불가',
    description: frontMetrics.kneeDeviation.description,
  };

  const riskyNames = allDetails
    .filter((m) => !m.isProvisional && (m.status === '위험' || m.status === '심각'))
    .map((m) => m.name)
    .slice(0, 2);

  const hasProvisionalAttention = allDetails.some(
    (m) => m.isProvisional && m.status !== '정상' && m.status !== '측정불가'
  );

  const summaryTip =
    overallScore === null
      ? '인식된 관절점이 부족해 종합 점수를 계산할 수 없습니다. 밝은 환경에서 다시 촬영해주세요.'
      : riskyNames.length > 0
      ? `${riskyNames.join('·')} 수치가 높아 집중 교정 루틴을 추천해요.`
      : hasProvisionalAttention
      ? 'AI 추정 기준 목·어깨 정렬을 참고해 가벼운 스트레칭 루틴을 함께 챙겨보세요.'
      : overallStatus === '정상'
      ? '전반적인 정면·측면 정렬이 시범 정상 범위로 안정적이에요.'
      : '일부 주의 항목을 중심으로 가벼운 교정 스트레칭을 이어가세요.';

  const combinedValidationStatus: ValidationStatus =
    cvaDeg !== null || fsaDeg !== null
      ? isAiEstimatedMarker
        ? 'ai_unverified'
        : 'verified_manual'
      : params.markerValidationReport && !params.markerValidationReport.isValid
      ? 'ai_rejected'
      : headForwardVal !== null || shoulderForwardProxyPct !== null
      ? 'proxy_fallback'
      : 'insufficient_markers';

  const measurementMethod =
    cvaDeg !== null || fsaDeg !== null
      ? isAiEstimatedMarker
        ? 'ai_anatomical_marker_estimated'
        : resolvedMarkerSource === 'user_adjusted'
        ? 'user_adjusted_marker'
        : 'user_confirmed_marker'
      : 'mediapipe_landmark_only';

  return {
    frontMetrics,
    sideMetrics,
    items,
    kneeAlignment,
    overallScore,
    overallStatus,
    summaryTip,
    cvaDeg,
    fsaDeg,
    markerSource: cvaDeg !== null || fsaDeg !== null ? resolvedMarkerSource : 'none',
    measurementMethod,
    validationStatus: combinedValidationStatus,
  };
}

export function buildMeasuredPostureRecord(params: {
  frontLandmarks: PoseLandmarkPoint[];
  sideLandmarks: PoseLandmarkPoint[];
  frontPreviewUrl?: string;
  sidePreviewUrl?: string;
  frontThumbUrl?: string;
  sideThumbUrl?: string;
  frontImageWidth?: number;
  frontImageHeight?: number;
  sideImageWidth?: number;
  sideImageHeight?: number;
  anatomicalMarkers?: AnatomicalMarkers;
  aiEstimatedMarkers?: AnatomicalMarkers;
  markerSource?: MarkerSource;
  markerValidationReport?: MarkerValidationReport;
  aiConsentAccepted?: boolean;
}): PostureAnalysisRecord {
  const now = new Date();
  const computed = computeFrontAndSideMetrics({
    frontLandmarks: params.frontLandmarks,
    sideLandmarks: params.sideLandmarks,
    frontImageWidth: params.frontImageWidth,
    frontImageHeight: params.frontImageHeight,
    sideImageWidth: params.sideImageWidth,
    sideImageHeight: params.sideImageHeight,
    anatomicalMarkers: params.anatomicalMarkers,
    markerSource: params.markerSource,
    markerValidationReport: params.markerValidationReport,
  });

  const frontStored = params.frontThumbUrl ?? params.frontPreviewUrl;
  const sideStored = params.sideThumbUrl ?? params.sidePreviewUrl;
  const frontRef =
    params.frontThumbUrl ??
    (params.frontPreviewUrl && !params.frontPreviewUrl.startsWith('demo://') && params.frontPreviewUrl.length <= 115000
      ? params.frontPreviewUrl
      : undefined);
  const sideRef =
    params.sideThumbUrl ??
    (params.sidePreviewUrl && !params.sidePreviewUrl.startsWith('demo://') && params.sidePreviewUrl.length <= 115000
      ? params.sidePreviewUrl
      : undefined);

  const imageDimensions = {
    ...(params.frontImageWidth && params.frontImageHeight
      ? { front: { width: params.frontImageWidth, height: params.frontImageHeight } }
      : {}),
    ...(params.sideImageWidth && params.sideImageHeight
      ? { side: { width: params.sideImageWidth, height: params.sideImageHeight } }
      : {}),
  };

  return {
    id: `mp-${now.getTime()}`,
    dateLabel: formatKoreanDateShort(now),
    timeLabel: formatKoreanTimeShort(now),
    fullDateLabel: formatKoreanDateFull(now),
    measuredAt: now.toISOString(),
    timestamp: now.getTime(),
    overallScore: computed.overallScore,
    overallStatus: computed.overallStatus,
    source: 'mediapipe',
    criteriaVersion: POSTURE_CRITERIA_VERSION,
    analysisVersion: POSTURE_ANALYSIS_VERSION,
    schemaVersion: POSTURE_SCHEMA_VERSION,
    frontImageUrl: frontStored,
    sideImageUrl: sideStored,
    frontImageRef: frontRef,
    sideImageRef: sideRef,
    frontPreviewUrl: params.frontPreviewUrl,
    sidePreviewUrl: params.sidePreviewUrl,
    photoRefs: {
      front: frontRef,
      side: sideRef,
    },
    imageDimensions:
      imageDimensions.front || imageDimensions.side ? imageDimensions : undefined,
    frontImageWidth: params.frontImageWidth,
    frontImageHeight: params.frontImageHeight,
    sideImageWidth: params.sideImageWidth,
    sideImageHeight: params.sideImageHeight,
    frontLandmarks: params.frontLandmarks,
    sideLandmarks: params.sideLandmarks,
    anatomicalMarkers: params.anatomicalMarkers,
    aiEstimatedMarkers: params.aiEstimatedMarkers,
    markerSource: computed.markerSource,
    cvaDeg: computed.cvaDeg,
    fsaDeg: computed.fsaDeg,
    measurementMethod: computed.measurementMethod,
    validationStatus: computed.validationStatus,
    markerValidationReport: params.markerValidationReport,
    aiConsentAccepted: params.aiConsentAccepted,
    frontMetrics: computed.frontMetrics,
    sideMetrics: computed.sideMetrics,
    items: computed.items,
    kneeAlignment: computed.kneeAlignment,
    summaryTip: computed.summaryTip,
  };
}

export function recalculateRecordWithAnatomicalMarkers(
  record: PostureAnalysisRecord,
  markers: AnatomicalMarkers,
  options?: {
    markerSource?: MarkerSource;
    aiEstimatedMarkers?: AnatomicalMarkers;
    markerValidationReport?: MarkerValidationReport;
    aiConsentAccepted?: boolean;
  }
): PostureAnalysisRecord {
  const nextSource: MarkerSource =
    options?.markerSource ??
    markers.source ??
    (record.aiEstimatedMarkers || record.markerSource === 'ai_estimated'
      ? 'user_adjusted'
      : 'user_confirmed');

  const normalizedMarkers: AnatomicalMarkers = {
    ...markers,
    source: nextSource,
  };

  const computed = computeFrontAndSideMetrics({
    frontLandmarks: record.frontLandmarks || [],
    sideLandmarks: record.sideLandmarks || [],
    frontImageWidth: record.frontImageWidth,
    frontImageHeight: record.frontImageHeight,
    sideImageWidth: record.sideImageWidth,
    sideImageHeight: record.sideImageHeight,
    anatomicalMarkers: normalizedMarkers,
    markerSource: nextSource,
    markerValidationReport: options?.markerValidationReport ?? record.markerValidationReport,
  });

  // Preserve original MediaPipe metrics if landmarks weren't stored on legacy records
  const mergedFrontMetrics = record.frontLandmarks?.length
    ? computed.frontMetrics
    : record.frontMetrics;

  const baseSide = record.sideLandmarks?.length
    ? computed.sideMetrics
    : {
        ...extractSideMetricsMap(record),
        cva: computed.sideMetrics.cva,
        fsa: computed.sideMetrics.fsa,
      };

  const allDetails = [
    ...Object.values(mergedFrontMetrics || extractFrontMetricsMap(record)),
    ...Object.values(baseSide),
  ];
  const measurableDetails = allDetails.filter((m) => m.isMeasurable && m.status !== '측정불가');
  const statusPoint = (st: PostureStatus) =>
    st === '정상' ? 96 : st === '주의' ? 74 : st === '위험' ? 52 : st === '심각' ? 34 : 0;

  const overallScore =
    measurableDetails.length >= 3
      ? Math.max(
          30,
          Math.min(
            98,
            Math.round(
              measurableDetails.reduce((acc, m) => acc + statusPoint(m.status), 0) /
                measurableDetails.length
            )
          )
        )
      : record.overallScore;

  const overallStatus: PostureStatus =
    overallScore === null
      ? '측정불가'
      : overallScore >= 82
      ? '정상'
      : overallScore >= 65
      ? '주의'
      : overallScore >= 48
      ? '위험'
      : '심각';

  const items: Record<PostureItemId, PostureItemResult> = {
    ...record.items,
    forwardHead: baseSide.cva.isMeasurable
      ? {
          ...record.items.forwardHead,
          name: '거북목 (CVA)',
          tabLabel: '거북목(CVA)',
          status: baseSide.cva.status,
          valueText: baseSide.cva.valueText,
          numericValue: baseSide.cva.value,
          unit: '°',
          normalRange: baseSide.cva.normalRange,
          thresholdNote: baseSide.cva.thresholdNote,
          description: baseSide.cva.description,
          isMeasurable: true,
          isProvisional: baseSide.cva.isProvisional,
          measurementNote: baseSide.cva.measurementNote,
        }
      : record.items.forwardHead,
    roundShoulder: baseSide.fsa.isMeasurable
      ? {
          ...record.items.roundShoulder,
          name: '라운드숄더 (FSA)',
          tabLabel: '라운드숄더',
          status: baseSide.fsa.status,
          valueText: baseSide.fsa.valueText,
          numericValue: baseSide.fsa.value,
          unit: '°',
          normalRange: baseSide.fsa.normalRange,
          thresholdNote: baseSide.fsa.thresholdNote,
          description: baseSide.fsa.description,
          isMeasurable: true,
          isProvisional: baseSide.fsa.isProvisional,
          measurementNote: baseSide.fsa.measurementNote,
        }
      : record.items.roundShoulder,
  };

  const preservedAiMarkers =
    options?.aiEstimatedMarkers ??
    record.aiEstimatedMarkers ??
    (nextSource === 'ai_estimated' ? normalizedMarkers : undefined);

  return {
    ...record,
    criteriaVersion: POSTURE_CRITERIA_VERSION,
    analysisVersion: POSTURE_ANALYSIS_VERSION,
    schemaVersion: POSTURE_SCHEMA_VERSION,
    anatomicalMarkers: normalizedMarkers,
    aiEstimatedMarkers: preservedAiMarkers,
    markerSource: computed.markerSource,
    cvaDeg: computed.cvaDeg,
    fsaDeg: computed.fsaDeg,
    measurementMethod: computed.measurementMethod,
    validationStatus: computed.validationStatus,
    markerValidationReport: options?.markerValidationReport ?? record.markerValidationReport,
    aiConsentAccepted: options?.aiConsentAccepted ?? record.aiConsentAccepted,
    frontMetrics: mergedFrontMetrics,
    sideMetrics: baseSide,
    items,
    overallScore,
    overallStatus,
    summaryTip: computed.summaryTip,
  };
}

/**
 * Normalizes any record (including older demo/stored records) into the full 5 Front metrics.
 */
export function extractFrontMetricsMap(
  record: PostureAnalysisRecord
): Record<FrontMetricId, PostureMetricDetail> {
  if (record.frontMetrics) {
    // Ensure unavailable metrics carry accurate landmark-derived unavailableReason
    if (record.frontLandmarks?.length) {
      const recomputed = computeFrontAndSideMetrics({
        frontLandmarks: record.frontLandmarks,
        sideLandmarks: record.sideLandmarks || [],
        frontImageWidth: record.frontImageWidth,
        frontImageHeight: record.frontImageHeight,
        sideImageWidth: record.sideImageWidth,
        sideImageHeight: record.sideImageHeight,
        anatomicalMarkers: record.anatomicalMarkers,
      }).frontMetrics;
      const merged = { ...record.frontMetrics };
      for (const id of Object.keys(merged) as FrontMetricId[]) {
        if (!merged[id].isMeasurable && !merged[id].unavailableReason) {
          merged[id] = {
            ...merged[id],
            unavailableReason: recomputed[id].unavailableReason,
          };
        }
      }
      return merged;
    }
    return record.frontMetrics;
  }

  // If record lacks frontMetrics but has stored frontLandmarks, compute immediately instead of showing unavailable
  if (record.source !== 'demo' && record.frontLandmarks && record.frontLandmarks.length > 0) {
    return computeFrontAndSideMetrics({
      frontLandmarks: record.frontLandmarks,
      sideLandmarks: record.sideLandmarks || [],
      frontImageWidth: record.frontImageWidth,
      frontImageHeight: record.frontImageHeight,
      sideImageWidth: record.sideImageWidth,
      sideImageHeight: record.sideImageHeight,
      anatomicalMarkers: record.anatomicalMarkers,
    }).frontMetrics;
  }

  const isDemo = record.source === 'demo';
  const shoulderItem = record.items.shoulderHeight;
  const pelvisItem = record.items.pelvisHeight;
  const kneePctMatch = record.kneeAlignment?.valueText?.match(/-?\d+(\.\d+)?/);
  const kneeNum = kneePctMatch ? Number(kneePctMatch[0]) : null;
  const hasFrontSourcePhoto = Boolean(
    !isDemo &&
      [record.photoRefs?.front, record.frontImageRef, record.frontImageUrl].some(
        (u) => u && !u.startsWith('demo://')
      )
  );

  const makeUnavailable = (id: FrontMetricId): PostureMetricDetail => {
    const spec = FRONT_CRITERIA_SPECS[id];
    const recheckRequired = !isDemo && !hasFrontSourcePhoto;
    return {
      id,
      view: 'front',
      name: spec.name,
      tabLabel: spec.tabLabel,
      value: null,
      unit: spec.unit,
      valueText: '측정 불가',
      status: '측정불가',
      method: 'unavailable',
      confidence: null,
      isMeasurable: false,
      normalRange: spec.normalRange,
      thresholdNote: `${spec.thresholds.normal} 정상`,
      description: recheckRequired
        ? '원본 사진과 관절점 데이터가 모두 저장되지 않아 재측정이 필요합니다.'
        : '이전 측정 기록에 해당 항목의 상세 관절점 데이터가 저장되지 않았습니다.',
      focusAreas: ['자세 정렬'],
      recommendedMoves: ['바른 자세 스트레칭'],
      measurementNote: recheckRequired ? '재측정 필요 (원본 사진·관절점 없음)' : '기존 기록 (누락 항목)',
      unavailableReason: {
        category: 'existing_data_missing',
        label: recheckRequired ? '재측정 필요' : '기존 데이터 누락',
        detail: recheckRequired
          ? '이 기록에는 원본 정면 사진과 33개 관절점이 모두 저장되어 있지 않아 재측정이 필요해요.'
          : '이전 측정 기록에 해당 항목이 저장되지 않았어요.',
        solution: recheckRequired
          ? '기존에 저장된 다른 수치는 그대로 보존됩니다. 누락된 항목을 확인하려면 새로 촬영해주세요.'
          : '저장된 사진으로 기존 기록을 다시 분석하거나, 사진이 없다면 새로 측정해주세요.',
        recheckRequired,
      },
    };
  };

  return {
    headTilt: isDemo
      ? {
          id: 'headTilt',
          view: 'front',
          name: FRONT_CRITERIA_SPECS.headTilt.name,
          tabLabel: FRONT_CRITERIA_SPECS.headTilt.tabLabel,
          value: 2.1,
          unit: '°',
          valueText: '2.1°',
          status: classifyHeadTiltDeg(2.1),
          method: 'demo',
          confidence: null,
          isMeasurable: true,
          normalRange: FRONT_CRITERIA_SPECS.headTilt.normalRange,
          thresholdNote: '정상 ≤3.4° (데모 기준)',
          description: '양쪽 귀 높이가 대체로 수평에 가깝게 유지되고 있습니다.',
          focusAreas: ['목 측면 균형'],
          recommendedMoves: ['측면 목 스트레칭'],
          measurementNote: '시연용 데모 데이터',
        }
      : makeUnavailable('headTilt'),
    shoulderTilt: {
      id: 'shoulderTilt',
      view: 'front',
      name: FRONT_CRITERIA_SPECS.shoulderTilt.name,
      tabLabel: FRONT_CRITERIA_SPECS.shoulderTilt.tabLabel,
      value: shoulderItem.numericValue,
      unit: '°',
      valueText: shoulderItem.valueText,
      status: classifyShoulderTiltDeg(shoulderItem.numericValue),
      method: isDemo ? 'demo' : shoulderItem.isMeasurable ? 'mediapipe_landmark' : 'unavailable',
      confidence: null,
      isMeasurable: shoulderItem.isMeasurable,
      normalRange: FRONT_CRITERIA_SPECS.shoulderTilt.normalRange,
      thresholdNote: shoulderItem.thresholdNote,
      description: shoulderItem.description,
      focusAreas: shoulderItem.focusAreas,
      recommendedMoves: shoulderItem.recommendedMoves,
      measurementNote: shoulderItem.measurementNote,
      unavailableReason: !shoulderItem.isMeasurable
        ? makeUnavailable('shoulderTilt').unavailableReason
        : undefined,
    },
    pelvicTilt: {
      id: 'pelvicTilt',
      view: 'front',
      name: FRONT_CRITERIA_SPECS.pelvicTilt.name,
      tabLabel: FRONT_CRITERIA_SPECS.pelvicTilt.tabLabel,
      value: pelvisItem.numericValue,
      unit: '°',
      valueText: pelvisItem.valueText,
      status: classifyPelvicTiltDeg(pelvisItem.numericValue),
      method: isDemo ? 'demo' : pelvisItem.isMeasurable ? 'mediapipe_landmark' : 'unavailable',
      confidence: null,
      isMeasurable: pelvisItem.isMeasurable,
      normalRange: FRONT_CRITERIA_SPECS.pelvicTilt.normalRange,
      thresholdNote: pelvisItem.thresholdNote,
      description: pelvisItem.description,
      focusAreas: pelvisItem.focusAreas,
      recommendedMoves: pelvisItem.recommendedMoves,
      measurementNote: pelvisItem.measurementNote,
      unavailableReason: !pelvisItem.isMeasurable
        ? makeUnavailable('pelvicTilt').unavailableReason
        : undefined,
    },
    trunkTilt: isDemo
      ? {
          id: 'trunkTilt',
          view: 'front',
          name: FRONT_CRITERIA_SPECS.trunkTilt.name,
          tabLabel: FRONT_CRITERIA_SPECS.trunkTilt.tabLabel,
          value: 1.9,
          unit: '°',
          valueText: '1.9°',
          status: classifyTrunkTiltDeg(1.9),
          method: 'demo',
          confidence: null,
          isMeasurable: true,
          normalRange: FRONT_CRITERIA_SPECS.trunkTilt.normalRange,
          thresholdNote: '정상 ≤2.8° (데모 기준)',
          description: '상체 중심선이 수직 기준선에 비교적 가깝게 유지되고 있습니다.',
          focusAreas: ['체간 안정성'],
          recommendedMoves: ['사이드 플랭크', '버드독'],
          measurementNote: '시연용 데모 데이터',
        }
      : makeUnavailable('trunkTilt'),
    kneeDeviation: kneeNum !== null
      ? {
          id: 'kneeDeviation',
          view: 'front',
          name: FRONT_CRITERIA_SPECS.kneeDeviation.name,
          tabLabel: FRONT_CRITERIA_SPECS.kneeDeviation.tabLabel,
          value: kneeNum,
          unit: '%',
          valueText: `${kneeNum}%`,
          status: classifyKneeDeviationPct(kneeNum),
          method: isDemo ? 'demo' : 'mediapipe_landmark',
          confidence: null,
          isMeasurable: true,
          normalRange: FRONT_CRITERIA_SPECS.kneeDeviation.normalRange,
          thresholdNote: '정상 ≤3% (자체 시범 기준)',
          description: record.kneeAlignment?.description || '정면 무릎 정렬 편차입니다.',
          focusAreas: ['하체 정렬', '중둔근 강화'],
          recommendedMoves: ['클램쉘', '스쿼트 정렬 연습'],
          measurementNote: isDemo ? '시연용 데모 데이터' : 'MediaPipe 정면 무릎 정렬',
        }
      : makeUnavailable('kneeDeviation'),
  };
}

/**
 * Normalizes any record (including older demo/stored records) into the full 6 Side metrics.
 */
export function extractSideMetricsMap(
  record: PostureAnalysisRecord
): Record<SideMetricId, PostureMetricDetail> {
  if (record.sideMetrics) {
    if (record.sideLandmarks?.length) {
      const recomputed = computeFrontAndSideMetrics({
        frontLandmarks: record.frontLandmarks || [],
        sideLandmarks: record.sideLandmarks,
        frontImageWidth: record.frontImageWidth,
        frontImageHeight: record.frontImageHeight,
        sideImageWidth: record.sideImageWidth,
        sideImageHeight: record.sideImageHeight,
        anatomicalMarkers: record.anatomicalMarkers,
      }).sideMetrics;
      const merged = { ...record.sideMetrics };
      for (const id of Object.keys(merged) as SideMetricId[]) {
        if (!merged[id].isMeasurable && !merged[id].unavailableReason) {
          merged[id] = {
            ...merged[id],
            unavailableReason: recomputed[id].unavailableReason,
          };
        }
        if ((id === 'cva' || id === 'fsa') && !merged[id].isMeasurable && !merged[id].proxyEstimate) {
          merged[id] = {
            ...merged[id],
            proxyEstimate: recomputed[id].proxyEstimate,
          };
        }
      }
      return merged;
    }
    return record.sideMetrics;
  }

  if (record.source !== 'demo' && record.sideLandmarks && record.sideLandmarks.length > 0) {
    return computeFrontAndSideMetrics({
      frontLandmarks: record.frontLandmarks || [],
      sideLandmarks: record.sideLandmarks,
      frontImageWidth: record.frontImageWidth,
      frontImageHeight: record.frontImageHeight,
      sideImageWidth: record.sideImageWidth,
      sideImageHeight: record.sideImageHeight,
      anatomicalMarkers: record.anatomicalMarkers,
    }).sideMetrics;
  }

  const isDemo = record.source === 'demo';
  const fh = record.items.forwardHead;
  const rs = record.items.roundShoulder;
  const hasSideSourcePhoto = Boolean(
    !isDemo &&
      [record.photoRefs?.side, record.sideImageRef, record.sideImageUrl].some(
        (u) => u && !u.startsWith('demo://')
      )
  );
  const mentionsLegacy26 =
    record.summaryTip?.includes('2.6') ||
    fh.description?.includes('2.6') ||
    rs.description?.includes('2.6');

  const makeUnavailable = (id: SideMetricId): PostureMetricDetail => {
    const spec = SIDE_CRITERIA_SPECS[id];
    const isMarkerMetric = id === 'cva' || id === 'fsa';
    const recheckRequired = !isDemo && !hasSideSourcePhoto;
    const legacyTorsoRef =
      !isDemo && id === 'torsoForward' && mentionsLegacy26
        ? '기존 설명문에 표기된 2.6°는 시연용(demo) 고정 참고값으로 확인되며, 실제 MediaPipe 관절점 계산값이 아니므로 새 실측값으로 반영하지 않았습니다.'
        : undefined;

    return {
      id,
      view: 'side',
      name: spec.name,
      tabLabel: spec.tabLabel,
      value: null,
      unit: spec.unit,
      valueText: '측정 불가',
      status: '측정불가',
      method: 'unavailable',
      confidence: null,
      isMeasurable: false,
      normalRange: spec.normalRange,
      thresholdNote: `${spec.thresholds.normal} 정상`,
      description: isMarkerMetric
        ? '추가 해부학 기준점(C7·귀 이주·견봉)이 지정되지 않아 측정 불가 상태입니다.'
        : recheckRequired
        ? '원본 측면 사진과 관절점 데이터가 모두 저장되지 않아 재측정이 필요합니다.'
        : '이전 측정 기록에 해당 항목의 상세 관절점 데이터가 포함되어 있지 않습니다.',
      focusAreas: ['자세 정렬'],
      recommendedMoves: ['바른 자세 스트레칭'],
      measurementNote: isMarkerMetric
        ? '기준점 미지정 (측정 불가)'
        : recheckRequired
        ? '재측정 필요 (원본 사진·관절점 없음)'
        : '기존 기록 (누락 항목)',
      legacyReferenceText: legacyTorsoRef,
      unavailableReason: isMarkerMetric
        ? {
            category: 'missing_anatomical_marker',
            label: hasSideSourcePhoto ? '기준점 부족' : '기준점 부족 · 재측정 필요',
            detail:
              id === 'cva'
                ? '귀 이주(Tragus) 또는 제7경추(C7) 기준점이 필요해요. (기존 데이터 누락과 별개)'
                : 'C7 또는 견봉 기준점이 필요해요. (기존 데이터 누락과 별개)',
            solution: hasSideSourcePhoto
              ? '측면 사진에 C7·귀 이주·견봉 기준점을 지정하면 실측 각도를 계산할 수 있어요.'
              : '원본 측면 사진이 없어 기준점을 찍으려면 새로 측면 촬영을 진행해주세요.',
            recheckRequired: !hasSideSourcePhoto,
          }
        : {
            category: 'existing_data_missing',
            label: recheckRequired ? '재측정 필요' : '기존 데이터 누락',
            detail: recheckRequired
              ? '이 기록에는 원본 측면 사진과 33개 관절점이 모두 저장되어 있지 않아 재측정이 필요해요.'
              : '이전 측정 기록에 해당 항목이 저장되지 않았어요.',
            solution: recheckRequired
              ? '기존에 저장된 다른 수치는 그대로 보존됩니다. 누락된 항목만 재측정하려면 새로 촬영해주세요.'
              : '저장된 사진으로 기존 기록을 다시 분석하거나, 사진이 없다면 새로 측정해주세요.',
            recheckRequired,
          },
    };
  };

  const cvaDetail: PostureMetricDetail =
    fh.unit === '°' && fh.numericValue !== null
      ? {
          id: 'cva',
          view: 'side',
          name: SIDE_CRITERIA_SPECS.cva.name,
          tabLabel: SIDE_CRITERIA_SPECS.cva.tabLabel,
          value: fh.numericValue,
          unit: '°',
          valueText: `${fh.numericValue}°`,
          status: classifySideCvaDeg(fh.numericValue),
          method: isDemo ? 'demo' : 'anatomical_marker',
          markerSource: record.markerSource,
          validationStatus: record.validationStatus,
          isProvisional: !isDemo && record.markerSource === 'ai_estimated',
          confidence: null,
          isMeasurable: true,
          normalRange: SIDE_CRITERIA_SPECS.cva.normalRange,
          thresholdNote: fh.thresholdNote,
          description: fh.description,
          focusAreas: fh.focusAreas,
          recommendedMoves: fh.recommendedMoves,
          measurementNote: fh.measurementNote,
        }
      : {
          ...makeUnavailable('cva'),
          proxyEstimate:
            fh.unit === '%' && fh.numericValue !== null
              ? {
                  label: '머리 전방 변위 (MediaPipe 참고 추정 · CVA 아님)',
                  valueText: `${fh.numericValue}%`,
                  note: '이전 기록의 머리 전방 변위(%) 수치를 참고 지표로 표시합니다. (CVA 기준 미적용)',
                }
              : undefined,
        };

  const fsaDetail: PostureMetricDetail =
    rs.unit === '°' && rs.numericValue !== null
      ? {
          id: 'fsa',
          view: 'side',
          name: SIDE_CRITERIA_SPECS.fsa.name,
          tabLabel: SIDE_CRITERIA_SPECS.fsa.tabLabel,
          value: rs.numericValue,
          unit: '°',
          valueText: `${rs.numericValue}°`,
          status: classifySideFsaDeg(rs.numericValue),
          method: isDemo ? 'demo' : 'anatomical_marker',
          markerSource: record.markerSource,
          validationStatus: record.validationStatus,
          isProvisional: !isDemo && record.markerSource === 'ai_estimated',
          confidence: null,
          isMeasurable: true,
          normalRange: SIDE_CRITERIA_SPECS.fsa.normalRange,
          thresholdNote: rs.thresholdNote,
          description: rs.description,
          focusAreas: rs.focusAreas,
          recommendedMoves: rs.recommendedMoves,
          measurementNote: rs.measurementNote,
        }
      : makeUnavailable('fsa');

  const headForwardDetail: PostureMetricDetail =
    fh.unit === '%' && fh.numericValue !== null
      ? {
          id: 'headForward',
          view: 'side',
          name: SIDE_CRITERIA_SPECS.headForward.name,
          tabLabel: SIDE_CRITERIA_SPECS.headForward.tabLabel,
          value: fh.numericValue,
          unit: '%',
          valueText: `${fh.numericValue}%`,
          status: classifyHeadForwardPct(fh.numericValue),
          method: 'mediapipe_proxy',
          confidence: null,
          isMeasurable: true,
          normalRange: SIDE_CRITERIA_SPECS.headForward.normalRange,
          thresholdNote: fh.thresholdNote,
          description: fh.description,
          focusAreas: fh.focusAreas,
          recommendedMoves: fh.recommendedMoves,
          measurementNote: fh.measurementNote,
        }
      : isDemo
      ? {
          id: 'headForward',
          view: 'side',
          name: SIDE_CRITERIA_SPECS.headForward.name,
          tabLabel: SIDE_CRITERIA_SPECS.headForward.tabLabel,
          value: 14.5,
          unit: '%',
          valueText: '14.5%',
          status: classifyHeadForwardPct(14.5),
          method: 'demo',
          confidence: null,
          isMeasurable: true,
          normalRange: SIDE_CRITERIA_SPECS.headForward.normalRange,
          thresholdNote: '정상 ≤10% (데모 기준)',
          description: '상체 길이 대비 귀-어깨 수평 변위가 14.5%로 측정되었습니다.',
          focusAreas: ['목 안정화'],
          recommendedMoves: ['턱 당기기(친턱)'],
          measurementNote: '시연용 데모 데이터',
        }
      : makeUnavailable('headForward');

  return {
    cva: cvaDetail,
    fsa: fsaDetail,
    headForward: headForwardDetail,
    torsoForward: isDemo
      ? {
          id: 'torsoForward',
          view: 'side',
          name: SIDE_CRITERIA_SPECS.torsoForward.name,
          tabLabel: SIDE_CRITERIA_SPECS.torsoForward.tabLabel,
          value: 2.6,
          unit: '°',
          valueText: '2.6°',
          status: classifyTorsoForwardDeg(2.6),
          method: 'demo',
          confidence: null,
          isMeasurable: true,
          normalRange: SIDE_CRITERIA_SPECS.torsoForward.normalRange,
          thresholdNote: '정상 ≤3° (데모 고정 참고값)',
          description: '시연용 데모 데이터에 포함된 고정 참고 수치(2.6°)입니다.',
          focusAreas: ['코어 지지'],
          recommendedMoves: ['데드버그', '플랭크'],
          measurementNote: '기존 데모 참고값 (MediaPipe 계산값 아님)',
          legacyReferenceText: '출처 확인: 시연용 데모 데이터 고정값(2.6°)으로 실제 촬영 계산 결과가 아닙니다.',
        }
      : makeUnavailable('torsoForward'),
    fullBodyVertical: isDemo
      ? {
          id: 'fullBodyVertical',
          view: 'side',
          name: SIDE_CRITERIA_SPECS.fullBodyVertical.name,
          tabLabel: SIDE_CRITERIA_SPECS.fullBodyVertical.tabLabel,
          value: 3.4,
          unit: '°',
          valueText: '3.4°',
          status: classifyFullBodyVerticalDeg(3.4),
          method: 'demo',
          confidence: null,
          isMeasurable: true,
          normalRange: SIDE_CRITERIA_SPECS.fullBodyVertical.normalRange,
          thresholdNote: '정상 ≤3.8° (데모 기준)',
          description: '전신 수직 정렬 편차가 비교적 안정적인 범위입니다.',
          focusAreas: ['전신 중심선'],
          recommendedMoves: ['벽 서기 정렬 연습'],
          measurementNote: '시연용 데모 데이터',
        }
      : makeUnavailable('fullBodyVertical'),
    kneeFlexion: isDemo
      ? {
          id: 'kneeFlexion',
          view: 'side',
          name: SIDE_CRITERIA_SPECS.kneeFlexion.name,
          tabLabel: SIDE_CRITERIA_SPECS.kneeFlexion.tabLabel,
          value: 4.1,
          unit: '°',
          valueText: '4.1°',
          status: classifyKneeFlexionDeg(4.1),
          method: 'demo',
          confidence: null,
          isMeasurable: true,
          normalRange: SIDE_CRITERIA_SPECS.kneeFlexion.normalRange,
          thresholdNote: '정상 ≤5° (데모 기준)',
          description: '무릎 굴곡·신전 편차가 정상 범위에 있습니다.',
          focusAreas: ['하체 균형'],
          recommendedMoves: ['폼롤러 이완 스트레칭'],
          measurementNote: '시연용 데모 데이터',
        }
      : makeUnavailable('kneeFlexion'),
  };
}
