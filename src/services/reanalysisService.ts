import {
  POSTURE_ANALYSIS_VERSION,
  POSTURE_CRITERIA_VERSION,
  POSTURE_SCHEMA_VERSION,
} from '../config/postureCriteria';
import {
  FrontMetricId,
  PoseLandmarkPoint,
  PostureAnalysisRecord,
  PostureItemId,
  PostureItemResult,
  PostureMetricDetail,
  PostureStatus,
  SideMetricId,
} from '../types';
import {
  computeFrontAndSideMetrics,
  detectLandmarksFromStoredImage,
  extractFrontMetricsMap,
  extractSideMetricsMap,
} from './poseAnalysisService';

export interface ReanalysisOutcome {
  status: 'reanalyzed' | 'not_needed' | 'no_source_data' | 'mediapipe_failed';
  updatedRecord: PostureAnalysisRecord | null;
  detail: string;
}

function isUsableRealPhoto(url?: string): url is string {
  return Boolean(url && !url.startsWith('demo://'));
}

export function getStoredRealPhotos(record: PostureAnalysisRecord): {
  frontPhoto?: string;
  sidePhoto?: string;
} {
  if (record.source === 'demo') return {};
  const frontPhoto = [
    record.frontImageRef,
    record.photoRefs?.front,
    record.frontImageUrl,
    record.frontPreviewUrl,
  ].find(isUsableRealPhoto);
  const sidePhoto = [
    record.sideImageRef,
    record.photoRefs?.side,
    record.sideImageUrl,
    record.sidePreviewUrl,
  ].find(isUsableRealPhoto);
  return { frontPhoto, sidePhoto };
}

export function canReanalyzeFromPhoto(record: PostureAnalysisRecord): boolean {
  if (record.source === 'demo') return false;
  const { frontPhoto, sidePhoto } = getStoredRealPhotos(record);
  return Boolean(frontPhoto || sidePhoto);
}

export function canReanalyzeRecord(record: PostureAnalysisRecord): boolean {
  if (record.source === 'demo') return false;
  const hasLandmarks =
    Boolean(record.frontLandmarks && record.frontLandmarks.length > 0) ||
    Boolean(record.sideLandmarks && record.sideLandmarks.length > 0);
  return hasLandmarks || canReanalyzeFromPhoto(record);
}

export function needsReanalysis(record: PostureAnalysisRecord): boolean {
  if (record.source === 'demo') return false;
  if (!record.frontMetrics || !record.sideMetrics) return true;
  if (record.criteriaVersion !== POSTURE_CRITERIA_VERSION) return true;
  if (
    (!record.frontLandmarks?.length || !record.sideLandmarks?.length) &&
    canReanalyzeFromPhoto(record) &&
    !record.reanalyzedAt
  ) {
    return true;
  }
  return false;
}

function scoreFromDetails(
  frontMetrics: Record<FrontMetricId, PostureMetricDetail>,
  sideMetrics: Record<SideMetricId, PostureMetricDetail>,
  fallbackScore: number | null
): { overallScore: number | null; overallStatus: PostureStatus } {
  const all = [...Object.values(frontMetrics), ...Object.values(sideMetrics)];
  const measurable = all.filter((m) => m.isMeasurable && m.status !== '측정불가');
  const statusPoint = (st: PostureStatus): number => {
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
    measurable.length >= 3
      ? Math.max(
          30,
          Math.min(
            98,
            Math.round(measurable.reduce((acc, m) => acc + statusPoint(m.status), 0) / measurable.length)
          )
        )
      : fallbackScore;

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

  return { overallScore, overallStatus };
}

export async function reanalyzeExistingPostureRecord(
  record: PostureAnalysisRecord
): Promise<ReanalysisOutcome> {
  if (record.source === 'demo') {
    return {
      status: 'not_needed',
      updatedRecord: null,
      detail: '시범 데모 데이터는 재분석 대상이 아닙니다.',
    };
  }

  const { frontPhoto, sidePhoto } = getStoredRealPhotos(record);
  let frontLandmarks: PoseLandmarkPoint[] = record.frontLandmarks ? [...record.frontLandmarks] : [];
  let sideLandmarks: PoseLandmarkPoint[] = record.sideLandmarks ? [...record.sideLandmarks] : [];
  let frontWidth = record.frontImageWidth;
  let frontHeight = record.frontImageHeight;
  let sideWidth = record.sideImageWidth;
  let sideHeight = record.sideImageHeight;

  let attemptedPhotoExtraction = false;
  let extractionErrorCount = 0;

  if (frontLandmarks.length === 0 && frontPhoto) {
    attemptedPhotoExtraction = true;
    try {
      const detected = await detectLandmarksFromStoredImage(frontPhoto);
      frontLandmarks = detected.landmarks;
      frontWidth = frontWidth || detected.imageWidth;
      frontHeight = frontHeight || detected.imageHeight;
    } catch {
      extractionErrorCount += 1;
    }
  }

  if (sideLandmarks.length === 0 && sidePhoto) {
    attemptedPhotoExtraction = true;
    try {
      const detected = await detectLandmarksFromStoredImage(sidePhoto);
      sideLandmarks = detected.landmarks;
      sideWidth = sideWidth || detected.imageWidth;
      sideHeight = sideHeight || detected.imageHeight;
    } catch {
      extractionErrorCount += 1;
    }
  }

  if (frontLandmarks.length === 0 && sideLandmarks.length === 0) {
    if (attemptedPhotoExtraction && (extractionErrorCount > 0 || frontPhoto || sidePhoto)) {
      return {
        status: 'mediapipe_failed',
        updatedRecord: null,
        detail:
          '저장된 사진에서 MediaPipe 관절점을 추출하지 못했습니다. 조명이 밝은 정면·측면 사진으로 다시 측정해주세요.',
      };
    }
    return {
      status: 'no_source_data',
      updatedRecord: null,
      detail:
        '기존 기록에 저장된 실측 사진과 관절점 데이터가 모두 없어 재분석할 수 없습니다. 다시 측정해주세요.',
    };
  }

  const computed = computeFrontAndSideMetrics({
    frontLandmarks,
    sideLandmarks,
    frontImageWidth: frontWidth,
    frontImageHeight: frontHeight,
    sideImageWidth: sideWidth,
    sideImageHeight: sideHeight,
    anatomicalMarkers: record.anatomicalMarkers,
    markerSource: record.markerSource,
    markerValidationReport: record.markerValidationReport,
  });

  // Preserve legacy measurements for any view that had neither landmarks nor a stored photo
  const mergedFrontMetrics =
    frontLandmarks.length > 0 ? computed.frontMetrics : extractFrontMetricsMap(record);
  const mergedSideMetrics =
    sideLandmarks.length > 0 ? computed.sideMetrics : extractSideMetricsMap(record);

  const { overallScore, overallStatus } = scoreFromDetails(
    mergedFrontMetrics,
    mergedSideMetrics,
    record.overallScore
  );

  const items: Record<PostureItemId, PostureItemResult> = {
    forwardHead:
      sideLandmarks.length > 0 || mergedSideMetrics.cva.isMeasurable
        ? computed.items.forwardHead
        : record.items.forwardHead,
    roundShoulder:
      sideLandmarks.length > 0 || mergedSideMetrics.fsa.isMeasurable
        ? computed.items.roundShoulder
        : record.items.roundShoulder,
    shoulderHeight:
      frontLandmarks.length > 0 ? computed.items.shoulderHeight : record.items.shoulderHeight,
    pelvisHeight:
      frontLandmarks.length > 0 ? computed.items.pelvisHeight : record.items.pelvisHeight,
  };

  const kneeAlignment =
    frontLandmarks.length > 0 ? computed.kneeAlignment : record.kneeAlignment;

  const imageDimensions = {
    ...(frontWidth && frontHeight ? { front: { width: frontWidth, height: frontHeight } } : {}),
    ...(sideWidth && sideHeight ? { side: { width: sideWidth, height: sideHeight } } : {}),
  };

  const updatedRecord: PostureAnalysisRecord = {
    ...record,
    criteriaVersion: POSTURE_CRITERIA_VERSION,
    analysisVersion: POSTURE_ANALYSIS_VERSION,
    schemaVersion: POSTURE_SCHEMA_VERSION,
    frontImageRef: record.frontImageRef ?? (frontPhoto && frontPhoto.length <= 115000 ? frontPhoto : undefined),
    sideImageRef: record.sideImageRef ?? (sidePhoto && sidePhoto.length <= 115000 ? sidePhoto : undefined),
    imageDimensions: imageDimensions.front || imageDimensions.side ? imageDimensions : record.imageDimensions,
    frontImageWidth: frontWidth,
    frontImageHeight: frontHeight,
    sideImageWidth: sideWidth,
    sideImageHeight: sideHeight,
    frontLandmarks: frontLandmarks.length > 0 ? frontLandmarks : record.frontLandmarks,
    sideLandmarks: sideLandmarks.length > 0 ? sideLandmarks : record.sideLandmarks,
    cvaDeg: computed.cvaDeg,
    fsaDeg: computed.fsaDeg,
    markerSource: computed.markerSource,
    measurementMethod: computed.measurementMethod,
    validationStatus: computed.validationStatus,
    frontMetrics: mergedFrontMetrics,
    sideMetrics: mergedSideMetrics,
    originalItems: record.originalItems ?? record.items,
    items,
    kneeAlignment,
    overallScore,
    overallStatus,
    summaryTip: computed.summaryTip || record.summaryTip,
    reanalyzedAt: new Date().toISOString(),
  };

  return {
    status: 'reanalyzed',
    updatedRecord,
    detail: '기존 측정 날짜와 원본 요약은 유지하고, 최신 알고리즘으로 지표를 다시 계산해 저장했습니다.',
  };
}
