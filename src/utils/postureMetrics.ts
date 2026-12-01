import {
  FRONT_METRIC_ORDER,
  isHigherBetterMetric,
  SIDE_METRIC_ORDER,
} from '../config/postureCriteria';
import {
  extractFrontMetricsMap,
  extractSideMetricsMap,
} from '../services/poseAnalysisService';
import {
  AllPostureMetricId,
  FrontMetricId,
  PostureAnalysisRecord,
  PostureMetricDetail,
  PostureStatus,
  SideMetricId,
} from '../types';

export interface DetailedBodyMetric {
  id: AllPostureMetricId;
  view: 'front' | 'side';
  label: string;
  valueText: string;
  status: PostureStatus;
  deltaText: string;
  deltaTone: 'improved' | 'worsened' | 'neutral';
  helperNote: string;
  methodLabel: string;
  isAiEstimated?: boolean;
  recheckRequired?: boolean;
}

export interface AlignmentBalanceItem {
  id: AllPostureMetricId;
  label: string;
  currentText: string;
  changeText: string;
  changeTone: 'improved' | 'worsened' | 'neutral';
  status: PostureStatus;
}

export interface DetailedAlignmentItem {
  id: string;
  metricId: AllPostureMetricId;
  label: string;
  valueText: string;
  status: PostureStatus;
  score: number;
  interpretation: string;
  isAiEstimated?: boolean;
}

function statusToBarScore(status: PostureStatus): number {
  switch (status) {
    case '정상':
      return 92;
    case '주의':
      return 70;
    case '위험':
      return 46;
    case '심각':
      return 28;
    default:
      return 0;
  }
}

function formatMetricDelta(
  curr: PostureMetricDetail,
  prev: PostureMetricDetail | null
): { text: string; tone: 'improved' | 'worsened' | 'neutral' } {
  if (!prev) {
    return { text: '첫 측정', tone: 'neutral' };
  }
  if (curr.value === null || prev.value === null || curr.unit !== prev.unit) {
    return { text: '비교 불가', tone: 'neutral' };
  }
  const diff = Number((curr.value - prev.value).toFixed(1));
  if (Math.abs(diff) < 0.05) {
    return { text: '유지', tone: 'neutral' };
  }
  const higherIsBetter = isHigherBetterMetric(curr.id);
  const improved = higherIsBetter ? diff > 0 : diff < 0;
  const arrow = diff > 0 ? '↑' : '↓';
  const absStr = Math.abs(diff).toFixed(1).replace(/\.0$/, '');
  return {
    text: `${arrow} ${absStr}${curr.unit}`,
    tone: improved ? 'improved' : 'worsened',
  };
}

function getShortMethodLabel(detail: PostureMetricDetail): string {
  switch (detail.method) {
    case 'anatomical_marker':
      return detail.markerSource === 'ai_estimated' ? 'AI 추정' : '기준점 실측';
    case 'mediapipe_landmark':
      return '관절 실측';
    case 'mediapipe_proxy':
      return '추정 지표';
    case 'demo':
      return '데모';
    default:
      return '미측정';
  }
}

/**
 * Builds either the 5 Front metrics or 6 Side metrics for PostureMetricList.
 */
export function buildViewMetrics(
  record: PostureAnalysisRecord,
  previousRecord: PostureAnalysisRecord | null,
  view: 'front' | 'side'
): DetailedBodyMetric[] {
  const currFront = extractFrontMetricsMap(record);
  const currSide = extractSideMetricsMap(record);
  const prevFront = previousRecord ? extractFrontMetricsMap(previousRecord) : null;
  const prevSide = previousRecord ? extractSideMetricsMap(previousRecord) : null;

  if (view === 'front') {
    return FRONT_METRIC_ORDER.map((id: FrontMetricId) => {
      const curr = currFront[id];
      const prev = prevFront ? prevFront[id] : null;
      const delta = formatMetricDelta(curr, prev);
      const recheckRequired = Boolean(curr.unavailableReason?.recheckRequired);
      return {
        id: curr.id,
        view: 'front',
        label: curr.name,
        valueText: curr.valueText,
        status: curr.status,
        deltaText: curr.status === '측정불가' ? '원인 보기' : delta.text,
        deltaTone: delta.tone,
        helperNote:
          curr.status === '측정불가' && curr.unavailableReason
            ? curr.unavailableReason.label
            : `정상 ${curr.normalRange}`,
        methodLabel:
          curr.status === '측정불가' && curr.unavailableReason
            ? curr.unavailableReason.label
            : getShortMethodLabel(curr),
        recheckRequired,
      };
    });
  }

  return SIDE_METRIC_ORDER.map((id: SideMetricId) => {
    const curr = currSide[id];
    const prev = prevSide ? prevSide[id] : null;
    const delta = formatMetricDelta(curr, prev);
    const recheckRequired = Boolean(curr.unavailableReason?.recheckRequired);
    const isAiEstimated = curr.isMeasurable && curr.markerSource === 'ai_estimated';
    return {
      id: curr.id,
      view: 'side',
      label: curr.name,
      valueText: curr.valueText,
      status: curr.status,
      deltaText: curr.status === '측정불가' ? '원인 보기' : delta.text,
      deltaTone: delta.tone,
      helperNote:
        curr.status === '측정불가' && curr.unavailableReason
          ? curr.unavailableReason.label
          : `정상 ${curr.normalRange}`,
      methodLabel:
        curr.status === '측정불가' && curr.unavailableReason
          ? curr.unavailableReason.label
          : getShortMethodLabel(curr),
      isAiEstimated,
      recheckRequired,
    };
  });
}

/**
 * Replaces artificial "muscle stabilization %" with real measured alignment angles/deviations
 * and previous-measurement delta for "신체 정렬 균형 변화".
 */
export function buildAlignmentBalanceItems(
  record: PostureAnalysisRecord,
  previousRecord: PostureAnalysisRecord | null
): AlignmentBalanceItem[] {
  const f = extractFrontMetricsMap(record);
  const s = extractSideMetricsMap(record);
  const pf = previousRecord ? extractFrontMetricsMap(previousRecord) : null;
  const ps = previousRecord ? extractSideMetricsMap(previousRecord) : null;

  const selected: { curr: PostureMetricDetail; prev: PostureMetricDetail | null }[] = [
    { curr: f.headTilt, prev: pf?.headTilt ?? null },
    { curr: f.shoulderTilt, prev: pf?.shoulderTilt ?? null },
    { curr: f.pelvicTilt, prev: pf?.pelvicTilt ?? null },
    { curr: f.trunkTilt, prev: pf?.trunkTilt ?? null },
    { curr: f.kneeDeviation, prev: pf?.kneeDeviation ?? null },
    {
      curr: s.cva.isMeasurable ? s.cva : s.headForward,
      prev: s.cva.isMeasurable ? ps?.cva ?? null : ps?.headForward ?? null,
    },
    { curr: s.torsoForward, prev: ps?.torsoForward ?? null },
    { curr: s.fullBodyVertical, prev: ps?.fullBodyVertical ?? null },
  ];

  return selected.map(({ curr, prev }) => {
    const delta = formatMetricDelta(curr, prev);
    const changeText =
      curr.status === '측정불가'
        ? curr.unavailableReason?.label ?? '측정불가'
        : !prev
        ? '첫 측정'
        : delta.text === '유지'
        ? '유지'
        : delta.tone === 'improved'
        ? `${delta.text} 개선`
        : delta.tone === 'worsened'
        ? `${delta.text} 증가`
        : delta.text;

    return {
      id: curr.id,
      label: curr.name,
      currentText: curr.valueText,
      changeText,
      changeTone: delta.tone,
      status: curr.status,
    };
  });
}

/**
 * Builds the alignment detail rows across measured Front & Side landmarks for PostureAlignmentDetailCard.
 */
export function buildDetailedAlignmentItems(
  record: PostureAnalysisRecord
): DetailedAlignmentItem[] {
  const f = extractFrontMetricsMap(record);
  const s = extractSideMetricsMap(record);

  const ordered: PostureMetricDetail[] = [
    f.headTilt,
    f.shoulderTilt,
    f.pelvicTilt,
    f.trunkTilt,
    f.kneeDeviation,
    s.cva,
    s.fsa,
    s.headForward,
    s.torsoForward,
    s.fullBodyVertical,
    s.kneeFlexion,
  ];

  return ordered.map((m) => ({
    id: m.id,
    metricId: m.id,
    label: m.name,
    valueText: m.valueText,
    status: m.status,
    score: statusToBarScore(m.status),
    isAiEstimated: m.isMeasurable && m.markerSource === 'ai_estimated',
    interpretation:
      m.status === '측정불가' && m.unavailableReason
        ? `${m.unavailableReason.label} · ${m.unavailableReason.detail}`
        : m.description,
  }));
}

/**
 * Generates concise 2-sentence personalized feedback strictly from valid measurements.
 */
export function buildPostureFeedbackLines(
  record: PostureAnalysisRecord,
  previousRecord: PostureAnalysisRecord | null
): string[] {
  const f = extractFrontMetricsMap(record);
  const s = extractSideMetricsMap(record);
  const all = [...Object.values(f), ...Object.values(s)];
  const measurable = all.filter((m) => m.isMeasurable && m.status !== '측정불가');

  if (measurable.length === 0 || record.overallScore === null) {
    return [
      '유효한 측정 수치가 부족해 점수 산출이 어려워요.',
      '밝은 곳에서 전신이 나오도록 다시 촬영해주세요.',
    ];
  }

  let summaryLine: string;
  if (
    previousRecord &&
    previousRecord.overallScore !== null &&
    record.overallScore !== null
  ) {
    const diff = record.overallScore - previousRecord.overallScore;
    if (diff >= 2) {
      summaryLine = '이전보다 자세 점수가 올라 균형이 좋아졌어요.';
    } else if (diff <= -2) {
      summaryLine = '이전보다 점수가 내려 자세 점검이 필요해요.';
    } else {
      summaryLine = '이전 측정과 비슷한 자세 균형을 보이고 있어요.';
    }
  } else {
    if (record.overallStatus === '정상') {
      summaryLine = '이번 측정에서 전반적인 자세가 안정적이에요.';
    } else if (record.overallStatus === '주의') {
      summaryLine = '이번 측정에서 일부 부위 관리가 필요해요.';
    } else {
      summaryLine = '이번 측정에서 중심 정렬 교정이 필요해요.';
    }
  }

  const verifiedMeasurable = measurable.filter((m) => !m.isProvisional);
  const severe = verifiedMeasurable.filter((m) => m.status === '심각');
  const risk = verifiedMeasurable.filter((m) => m.status === '위험');
  const caution = verifiedMeasurable.filter((m) => m.status === '주의');
  const priority = severe[0] ?? risk[0] ?? caution[0];
  const hasAiProvisional = measurable.some((m) => m.isProvisional && m.status !== '정상');

  let focusLine: string;
  if (priority) {
    focusLine = `${priority.name} 정렬 관리가 가장 먼저 필요해요.`;
  } else if (hasAiProvisional) {
    focusLine = 'AI 추정 기준 목·어깨 정렬을 참고해 가벼운 스트레칭을 챙겨보세요.';
  } else {
    focusLine = '측정된 주요 지표가 모두 정상 범위에 있어요.';
  }

  return [summaryLine, focusLine];
}
