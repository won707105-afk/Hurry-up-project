import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Crosshair,
  Dumbbell,
  Info,
  RefreshCw,
  X,
} from 'lucide-react';
import { AnatomicalMarkerEditor } from '../../components/AnatomicalMarkerEditor';
import { MobileHeader, StatusBadge } from '../../components/CommonUI';
import { PilotCriteriaInfoButton } from '../../components/PilotCriteriaInfoButton';
import { PosturePhotoViewer } from '../../components/PosturePhotoViewer';
import {
  FRONT_METRIC_ORDER,
  isHigherBetterMetric,
  SIDE_METRIC_ORDER,
} from '../../config/postureCriteria';
import { resolveRecordPhotos } from '../../data/samplePhotos';
import { useAppStore } from '../../hooks/useAppStore';
import {
  extractFrontMetricsMap,
  extractSideMetricsMap,
} from '../../services/poseAnalysisService';
import { canReanalyzeRecord } from '../../services/reanalysisService';
import {
  AllPostureMetricId,
  AnatomicalMarkers,
  FrontMetricId,
  MeasurementMethod,
  PostureAnalysisRecord,
  PostureMetricDetail,
  SideMetricId,
} from '../../types';

interface PostureDetailScreenProps {
  onCloseOverride?: () => void;
  record?: PostureAnalysisRecord;
  previousRecord?: PostureAnalysisRecord | null;
}

function isFrontMetric(id: AllPostureMetricId): id is FrontMetricId {
  return (FRONT_METRIC_ORDER as string[]).includes(id);
}

function getMethodBadge(detail: PostureMetricDetail): { label: string; tone: string } {
  const method: MeasurementMethod = detail.method;
  switch (method) {
    case 'anatomical_marker':
      if (detail.markerSource === 'ai_estimated') {
        return { label: 'AI 추정 기준점', tone: 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]' };
      }
      return { label: '해부학 기준점 실측', tone: 'bg-[#E5F6EC] text-[#176E3E] border-[#BCE3CA]' };
    case 'mediapipe_landmark':
      return { label: 'MediaPipe 실측', tone: 'bg-[#EDF8F1] text-[#1F7A4C] border-[#CBE5D4]' };
    case 'mediapipe_proxy':
      return { label: 'MediaPipe 추정 지표', tone: 'bg-[#FFF8E6] text-[#9A6700] border-[#F6DF9C]' };
    case 'demo':
      return { label: '시범 데모 수치', tone: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]' };
    default:
      return { label: '미측정', tone: 'bg-slate-100 text-slate-500 border-slate-200' };
  }
}

export const PostureDetailScreen: React.FC<PostureDetailScreenProps> = ({
  onCloseOverride,
  record,
  previousRecord,
}) => {
  const {
    state,
    latestPosture,
    previousPosture,
    selectedDetailMetric,
    setSelectedDetailMetric,
    setOnboardingStep,
    updateRecordAnatomicalMarkers,
    reanalyzingRecordId,
    reanalyzePostureRecord,
    startRetakeFlow,
  } = useAppStore();

  const [showMarkerEditor, setShowMarkerEditor] = useState(false);
  const [showTechnicalInfoModal, setShowTechnicalInfoModal] = useState(false);
  const [markerFeedback, setMarkerFeedback] = useState<string | null>(null);
  const [reanalysisFeedback, setReanalysisFeedback] = useState<string | null>(null);

  const targetRecord = useMemo(() => {
    if (record) {
      return state.postureHistory.find((r) => r.id === record.id) ?? record;
    }
    return latestPosture;
  }, [record, state.postureHistory, latestPosture]);

  const compareRecord = useMemo(() => {
    if (previousRecord !== undefined) return previousRecord;
    if (!record) return previousPosture;
    const idx = state.postureHistory.findIndex((r) => r.id === record.id);
    return idx > 0 ? state.postureHistory[idx - 1] : null;
  }, [previousRecord, record, previousPosture, state.postureHistory]);

  const handleBack = () => {
    if (onCloseOverride) {
      onCloseOverride();
    } else {
      setOnboardingStep('posture_result');
    }
  };

  const frontMap = useMemo(
    () => (targetRecord ? extractFrontMetricsMap(targetRecord) : null),
    [targetRecord]
  );
  const sideMap = useMemo(
    () => (targetRecord ? extractSideMetricsMap(targetRecord) : null),
    [targetRecord]
  );

  const activeView: 'front' | 'side' = isFrontMetric(selectedDetailMetric) ? 'front' : 'side';
  const activeDetail =
    activeView === 'front'
      ? frontMap?.[selectedDetailMetric as FrontMetricId] ?? null
      : sideMap?.[selectedDetailMetric as SideMetricId] ?? null;

  const prevMetricDetail = useMemo(() => {
    if (!compareRecord) return null;
    if (activeView === 'front') {
      return extractFrontMetricsMap(compareRecord)[selectedDetailMetric as FrontMetricId];
    }
    return extractSideMetricsMap(compareRecord)[selectedDetailMetric as SideMetricId];
  }, [compareRecord, activeView, selectedDetailMetric]);

  const prevDelta = useMemo(() => {
    if (!prevMetricDetail || !activeDetail) {
      return { text: '첫 측정 기록', tone: 'text-[#5E7366]' };
    }
    if (
      activeDetail.value === null ||
      prevMetricDetail.value === null ||
      activeDetail.unit !== prevMetricDetail.unit
    ) {
      return { text: '비교 불가', tone: 'text-[#6E8275]' };
    }
    const diff = Number((activeDetail.value - prevMetricDetail.value).toFixed(1));
    if (Math.abs(diff) < 0.05) {
      return { text: '변동 없음', tone: 'text-[#5E7366]' };
    }
    const higherBetter = isHigherBetterMetric(activeDetail.id);
    const improved = higherBetter ? diff > 0 : diff < 0;
    const sign = diff > 0 ? '+' : '';
    return {
      text: `${sign}${diff}${activeDetail.unit} (${improved ? '개선' : '증가'})`,
      tone: improved ? 'text-[#187A43]' : 'text-[#C2410C]',
    };
  }, [prevMetricDetail, activeDetail]);

  if (!targetRecord || !frontMap || !sideMap || !activeDetail) {
    return (
      <div className="min-h-dvh flex flex-col bg-[#F3FBF5] pb-8">
        <MobileHeader title="문제 부위 상세" showBack onBack={handleBack} />
        <div className="px-5 pt-6">
          <div className="heori-card p-6 text-center space-y-4">
            <p className="text-[15px] font-bold text-[#1E2B22]">
              조회할 자세 측정 기록이 없습니다.
            </p>
            <p className="text-[13px] text-[#5A7062]">
              정면·측면 자세 촬영을 완료하면 11개 정량 분석 항목을 확인할 수 있어요.
            </p>
            <button
              type="button"
              onClick={startRetakeFlow}
              className="w-full min-h-[48px] rounded-full heori-cta text-sm font-bold"
            >
              자세 측정 시작하기
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { sideUrl } = resolveRecordPhotos(targetRecord);
  const canEditMarkers =
    activeView === 'side' && Boolean(sideUrl) && targetRecord.source !== 'demo';
  const isCvaOrFsa = activeDetail.id === 'cva' || activeDetail.id === 'fsa';
  const isProvisionalAi = Boolean(
    isCvaOrFsa && activeDetail.isMeasurable && activeDetail.markerSource === 'ai_estimated'
  );
  const methodBadge = getMethodBadge(activeDetail);

  const handleConfirmAiMarkers = async (markers: AnatomicalMarkers) => {
    const res = await updateRecordAnatomicalMarkers(targetRecord.id, markers, 'user_confirmed');
    if (res.saved) {
      setMarkerFeedback('기준점을 확정 반영했습니다.');
      setShowMarkerEditor(false);
    } else {
      setMarkerFeedback('기준점 저장에 실패했습니다. 잠시 후 다시 시도해주세요.');
    }
  };

  const handleSaveAdjustedMarkers = async (markers: AnatomicalMarkers) => {
    const nextSource =
      targetRecord.aiEstimatedMarkers || targetRecord.markerSource === 'ai_estimated'
        ? 'user_adjusted'
        : 'user_confirmed';
    const res = await updateRecordAnatomicalMarkers(targetRecord.id, markers, nextSource);
    if (res.saved) {
      setMarkerFeedback('지정한 기준점으로 CVA·FSA를 계산했습니다.');
      setShowMarkerEditor(false);
    } else {
      setMarkerFeedback('기준점 저장에 실패했습니다. 잠시 후 다시 시도해주세요.');
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#F3FBF5] pb-8">
      <MobileHeader
        title="문제 부위 상세"
        showBack
        onBack={handleBack}
        rightSlot={<PilotCriteriaInfoButton label="기준표" />}
      />

      <div className="px-4 space-y-3.5">
        {/* View Switcher (정면 5항목 / 측면 6항목) */}
        <div className="grid grid-cols-2 p-1 rounded-full bg-[#E5F2E9] border border-[#D4E8DA]">
          <button
            type="button"
            onClick={() => {
              setShowMarkerEditor(false);
              setMarkerFeedback(null);
              if (activeView !== 'front') {
                setSelectedDetailMetric('headTilt');
              }
            }}
            className={`min-h-[38px] rounded-full text-[13px] font-bold transition ${
              activeView === 'front'
                ? 'bg-[#1F7A4C] text-white shadow-xs'
                : 'text-[#5A7062]'
            }`}
          >
            정면 5항목
          </button>
          <button
            type="button"
            onClick={() => {
              setShowMarkerEditor(false);
              setMarkerFeedback(null);
              if (activeView !== 'side') {
                setSelectedDetailMetric('cva');
              }
            }}
            className={`min-h-[38px] rounded-full text-[13px] font-bold transition ${
              activeView === 'side'
                ? 'bg-[#1F7A4C] text-white shadow-xs'
                : 'text-[#5A7062]'
            }`}
          >
            측면 6항목
          </button>
        </div>

        {/* Horizontal Metric Sub-tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(activeView === 'front' ? FRONT_METRIC_ORDER : SIDE_METRIC_ORDER).map((metricId) => {
            const detail =
              activeView === 'front'
                ? frontMap[metricId as FrontMetricId]
                : sideMap[metricId as SideMetricId];
            const isSelected = selectedDetailMetric === metricId;
            return (
              <button
                key={metricId}
                type="button"
                onClick={() => {
                  setShowMarkerEditor(false);
                  setMarkerFeedback(null);
                  setSelectedDetailMetric(metricId);
                }}
                className={`min-h-[38px] px-3.5 rounded-full text-[12px] font-bold whitespace-nowrap shrink-0 border transition ${
                  isSelected
                    ? 'bg-[#1F7A4C] text-white border-[#1F7A4C] shadow-xs'
                    : 'bg-white text-[#4A6153] border-[#DCECE1] hover:border-[#9FD3B1]'
                }`}
              >
                {detail.tabLabel}
              </button>
            );
          })}
        </div>

        {/* Header Row: Title, Method Badge, (i) Info Button, StatusBadge */}
        <div className="flex items-start justify-between gap-2 px-0.5">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[19px] font-extrabold text-[#1E2B22] leading-tight truncate">
                {activeDetail.name}
              </h2>
              <button
                type="button"
                onClick={() => setShowTechnicalInfoModal(true)}
                aria-label="측정 방법 및 판정 기준 자세히 보기"
                className="w-6 h-6 rounded-full bg-white border border-[#CFE3D5] text-[#4C6456] flex items-center justify-center shrink-0 hover:bg-[#EAF6EE]"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${methodBadge.tone}`}
              >
                {methodBadge.label}
              </span>
              {activeDetail.confidence !== null && (
                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-white border border-[#DCECE1] text-[#4C6456] tabular-nums">
                  인식 신뢰도 {Math.round(activeDetail.confidence * 100)}%
                </span>
              )}
            </div>
          </div>
          <StatusBadge
            status={activeDetail.status}
            size="md"
            provisional={isProvisionalAi}
          />
        </div>

        {/* Single-Metric Visual Photo or Anatomical Marker Editor */}
        <div className="heori-card p-4 space-y-3">
          {showMarkerEditor && canEditMarkers ? (
            <AnatomicalMarkerEditor
              imageUrl={sideUrl}
              imageWidth={
                targetRecord.sideImageWidth || targetRecord.imageDimensions?.side?.width || 300
              }
              imageHeight={
                targetRecord.sideImageHeight || targetRecord.imageDimensions?.side?.height || 400
              }
              initialMarkers={targetRecord.anatomicalMarkers}
              isAiEstimated={targetRecord.markerSource === 'ai_estimated'}
              onConfirmAi={(m) => {
                void handleConfirmAiMarkers(m);
              }}
              onApply={(m) => {
                void handleSaveAdjustedMarkers(m);
              }}
              onSkip={() => setShowMarkerEditor(false)}
              skipLabel="편집 닫기"
              applyLabel="기준점 저장 및 재계산"
            />
          ) : (
            <>
              <div className="flex flex-col items-center gap-3">
                <div className="w-[210px] sm:w-[224px] mx-auto">
                  <PosturePhotoViewer
                    record={targetRecord}
                    mode={activeView}
                    size="lg"
                    activeMetricId={activeDetail.id}
                    singleMetricOnly
                  />
                </div>

                <div className="w-full grid grid-cols-3 gap-2 text-[12px]">
                  <div className="p-2.5 rounded-xl bg-[#FAFDFB] border border-[#E6F2EA] text-center space-y-0.5">
                    <span className="text-[11px] text-[#5E7366] font-medium block">
                      {isProvisionalAi ? 'AI 추정값' : '측정값'}
                    </span>
                    <span className="text-[17px] font-extrabold text-[#1E2B22] tabular-nums block">
                      {activeDetail.valueText}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-[#FAFDFB] border border-[#E6F2EA] text-center space-y-0.5">
                    <span className="text-[11px] text-[#5E7366] font-medium block">정상 범위</span>
                    <span className="text-[13.5px] font-bold text-[#1F7A4C] tabular-nums block pt-0.5">
                      {activeDetail.normalRange}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-[#FAFDFB] border border-[#E6F2EA] text-center space-y-0.5">
                    <span className="text-[11px] text-[#5E7366] font-medium block">이전 대비</span>
                    <span className={`text-[12.5px] font-bold tabular-nums block pt-0.5 ${prevDelta.tone}`}>
                      {prevDelta.text}
                    </span>
                  </div>
                </div>
              </div>

              {/* Compact manual marker fallback ONLY when automatic CVA/FSA could not be measured */}
              {canEditMarkers && isCvaOrFsa && !activeDetail.isMeasurable && (
                <button
                  type="button"
                  onClick={() => setShowMarkerEditor(true)}
                  className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-[#EDF8F1] border border-[#BFE2CB] text-[12px] font-bold text-[#186A3D] flex items-center justify-center gap-1.5 hover:bg-[#E1F3E8] transition"
                >
                  <Crosshair className="w-4 h-4 shrink-0" />
                  <span>기준점 직접 지정하기</span>
                </button>
              )}

              {markerFeedback && (
                <p className="text-[11.5px] font-medium text-[#1F6A44] px-1">{markerFeedback}</p>
              )}
            </>
          )}
        </div>

        {/* Concise Action-Focused Unavailable Guidance (1 concise line) */}
        {activeDetail.status === '측정불가' && activeDetail.unavailableReason && (
          <div className="px-3.5 py-2.5 rounded-2xl bg-[#FFF6F2] border border-[#FAD6C5] space-y-2">
            <p className="text-[12px] text-[#7C2D12] leading-snug flex items-start gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#C2410C]" />
              <span>
                {activeDetail.unavailableReason.solution || activeDetail.unavailableReason.detail}
              </span>
            </p>

            {activeDetail.unavailableReason.category === 'existing_data_missing' && (
              <div className="space-y-1.5">
                {canReanalyzeRecord(targetRecord) ? (
                  <button
                    type="button"
                    disabled={reanalyzingRecordId === targetRecord.id}
                    onClick={async () => {
                      const res = await reanalyzePostureRecord(targetRecord.id);
                      setReanalysisFeedback(res.detail);
                    }}
                    className="w-full min-h-[38px] rounded-xl bg-[#1F7A4C] text-white text-[12px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${reanalyzingRecordId === targetRecord.id ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {reanalyzingRecordId === targetRecord.id
                        ? '기존 기록 재분석 중...'
                        : '저장된 사진으로 다시 분석하기'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startRetakeFlow}
                    className="w-full min-h-[38px] rounded-xl bg-[#1F7A4C] text-white text-[12px] font-bold flex items-center justify-center gap-1.5"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>다시 측정하기</span>
                  </button>
                )}
                {reanalysisFeedback && (
                  <p className="text-[11.5px] text-[#1F6A44] font-medium">{reanalysisFeedback}</p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Fallback MediaPipe Displacement Proxy for CVA / FSA when Markers are Absent or Provisional */}
        {isCvaOrFsa &&
          (!activeDetail.isMeasurable || isProvisionalAi) &&
          activeDetail.proxyEstimate && (
            <div className="p-3 rounded-2xl bg-[#FFFBEB] border border-[#F3E2A2] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11.5px] font-bold text-[#855800] truncate">
                  {activeDetail.proxyEstimate.label}
                </p>
                <p className="text-[10.5px] text-[#7A5D1F]">
                  {activeDetail.proxyEstimate.note}
                </p>
              </div>
              <span className="text-[15px] font-extrabold text-[#6B4600] tabular-nums shrink-0">
                {activeDetail.proxyEstimate.valueText}
              </span>
            </div>
          )}

        {/* Current Condition Card */}
        <div className="heori-card p-4 space-y-2">
          <div className="flex items-center gap-2 text-[14px] font-bold text-[#1E2B22]">
            <Info className="w-4 h-4 text-[#1F7A4C]" />
            <span>현재 상태 해석</span>
          </div>
          <p className="text-[13px] text-[#45594D] leading-relaxed">{activeDetail.description}</p>
        </div>

        {/* Recommended Focus & Exercises Card */}
        <div className="heori-card p-4 space-y-3">
          <div className="flex items-center gap-2 text-[14px] font-bold text-[#1E2B22]">
            <Dumbbell className="w-4 h-4 text-[#1F7A4C]" />
            <span>추천 집중 관리</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {activeDetail.focusAreas.map((area) => (
              <div
                key={area}
                className="py-2 px-1.5 rounded-xl bg-[#EEF8F1] border border-[#D4EBD9] text-center text-[11px] font-bold text-[#1F7A4C]"
              >
                {area}
              </div>
            ))}
          </div>
          <div className="pt-1 space-y-1">
            <p className="text-[12px] font-semibold text-[#5A6E61]">추천 교정 동작</p>
            <p className="text-[13px] font-medium text-[#1E2B22]">
              {activeDetail.recommendedMoves.join(' · ')}
            </p>
          </div>
        </div>

        {!onCloseOverride && (
          <button
            type="button"
            onClick={() => setOnboardingStep('posture_result')}
            className="w-full min-h-[48px] rounded-full heori-cta text-sm font-bold"
          >
            전체 결과로 돌아가기
          </button>
        )}
      </div>

      {/* Technical Formula / Threshold / Validation Info Modal behind (i) icon */}
      {showTechnicalInfoModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowTechnicalInfoModal(false)}
        >
          <div
            className="w-full max-w-[440px] max-h-[85dvh] overflow-y-auto rounded-3xl bg-white border border-[#D5E9DC] p-5 space-y-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-extrabold text-[#1E2B22]">
                {activeDetail.name} 측정 기준 안내
              </h3>
              <button
                type="button"
                onClick={() => setShowTechnicalInfoModal(false)}
                className="w-8 h-8 rounded-full bg-[#F2F8F4] text-[#455E4E] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-[12px] text-[#355141] leading-relaxed">
              <div className="p-3 rounded-xl bg-[#F4FBF6] border border-[#D6ECDD]">
                <p className="font-bold text-[#176E3E] mb-0.5">계산 방식</p>
                <p>{activeDetail.measurementNote}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#F4FBF6] border border-[#D6ECDD]">
                <p className="font-bold text-[#176E3E] mb-0.5">시범 평가 기준 (20~30대 기준)</p>
                <p>{activeDetail.thresholdNote}</p>
              </div>
              {targetRecord.markerValidationReport && isCvaOrFsa && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <p className="font-bold text-slate-700">AI 기준점 검증 상태</p>
                  <p className="text-[11px] text-slate-600">
                    방향: {targetRecord.markerValidationReport.facing} · 이주(
                    {targetRecord.markerValidationReport.tragusValid ? 'O' : 'X'}) · C7(
                    {targetRecord.markerValidationReport.c7Valid ? 'O' : 'X'}) · 견봉(
                    {targetRecord.markerValidationReport.acromionValid ? 'O' : 'X'})
                  </p>
                  {targetRecord.markerValidationReport.issues.length > 0 && (
                    <p className="text-[11px] text-amber-700">
                      참고: {targetRecord.markerValidationReport.issues[0]}
                    </p>
                  )}
                </div>
              )}
              <p className="text-[11px] text-[#647A6C]">
                본 수치는 웰니스 자세 관리용 시범 평가 지표이며 의학적 진단이 아닙니다.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
