import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bug, CalendarDays, Camera, ChevronDown, ChevronUp, Loader2, RefreshCw } from 'lucide-react';
import { MobileHeader, StatusBadge } from '../../components/CommonUI';
import { Mascot } from '../../components/Mascot';
import { PilotCriteriaInfoButton } from '../../components/PilotCriteriaInfoButton';
import { PostureDebugModal } from '../../components/PostureDebugModal';
import { PostureMetricList } from '../../components/PostureMetricList';
import { PostureTrendChart } from '../../components/PostureTrendChart';
import { PostureVisualCard } from '../../components/PostureVisualCard';
import { ENABLE_POSTURE_DEBUG_DIAGNOSTICS } from '../../config/devFlags';
import { useAppStore } from '../../hooks/useAppStore';
import { canReanalyzeRecord, needsReanalysis } from '../../services/reanalysisService';
import { AllPostureMetricId } from '../../types';
import { buildPostureFeedbackLines } from '../../utils/postureMetrics';
import { PostureDetailScreen } from '../onboarding/PostureDetailScreen';

export const PostureCheckPage: React.FC = () => {
  const {
    state,
    latestPosture,
    setActiveTab,
    setSelectedDetailMetric,
    startRetakeFlow,
    reanalyzingRecordId,
    reanalyzePostureRecord,
  } = useAppStore();

  const [selectedRecordId, setSelectedRecordId] = useState<string>(latestPosture?.id ?? '');
  const [showSelectedDetailModal, setShowSelectedDetailModal] = useState(false);
  const [reanalysisMessage, setReanalysisMessage] = useState<string | null>(null);
  const [debugSectionOpen, setDebugSectionOpen] = useState(false);
  const [showDebugModal, setShowDebugModal] = useState(false);

  const prevHistoryLengthRef = useRef(state.postureHistory.length);
  const attemptedAutoReanalysisRef = useRef<Set<string>>(new Set());

  // Automatically focus newly captured record when a new measurement is added
  useEffect(() => {
    if (
      state.postureHistory.length > prevHistoryLengthRef.current &&
      latestPosture
    ) {
      setSelectedRecordId(latestPosture.id);
    }
    prevHistoryLengthRef.current = state.postureHistory.length;
  }, [state.postureHistory.length, latestPosture]);

  const hasHistory = state.postureHistory.length > 0;

  // Fallback safely if selected record was removed
  const selectedIndex = useMemo(() => {
    if (state.postureHistory.length === 0) return -1;
    const idx = state.postureHistory.findIndex((r) => r.id === selectedRecordId);
    return idx >= 0 ? idx : state.postureHistory.length - 1;
  }, [state.postureHistory, selectedRecordId]);

  const selectedRecord =
    selectedIndex >= 0 ? state.postureHistory[selectedIndex] : latestPosture;
  const previousForSelected =
    selectedIndex > 0 ? state.postureHistory[selectedIndex - 1] : null;

  // Automatically re-analyze legacy records once when real stored photos or landmarks exist
  useEffect(() => {
    setReanalysisMessage(null);
    if (!selectedRecord) return;
    if (attemptedAutoReanalysisRef.current.has(selectedRecord.id)) return;
    if (!needsReanalysis(selectedRecord) || !canReanalyzeRecord(selectedRecord)) return;

    attemptedAutoReanalysisRef.current.add(selectedRecord.id);
    let cancelled = false;
    void reanalyzePostureRecord(selectedRecord.id).then((outcome) => {
      if (cancelled) return;
      if (outcome.status === 'reanalyzed') {
        setReanalysisMessage(outcome.detail);
      } else if (outcome.status === 'mediapipe_failed') {
        setReanalysisMessage(outcome.detail);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedRecord, reanalyzePostureRecord]);

  const hasDuplicateDates = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of state.postureHistory) {
      counts.set(r.dateLabel, (counts.get(r.dateLabel) || 0) + 1);
    }
    return Array.from(counts.values()).some((c) => c > 1);
  }, [state.postureHistory]);

  const prevScore = previousForSelected?.overallScore ?? null;
  const currScore = selectedRecord?.overallScore ?? null;
  const scoreDelta = prevScore !== null && currScore !== null ? currScore - prevScore : null;

  const feedbackLines = useMemo(
    () =>
      selectedRecord
        ? buildPostureFeedbackLines(selectedRecord, previousForSelected)
        : [],
    [selectedRecord, previousForSelected]
  );

  const deltaSummaryText = useMemo(() => {
    if (scoreDelta === null) return '첫 측정 기록';
    if (scoreDelta > 0) return `지난 측정 대비 +${scoreDelta}점`;
    if (scoreDelta < 0) return `지난 측정 대비 ${scoreDelta}점`;
    return '지난 측정과 동일';
  }, [scoreDelta]);

  const deltaBadgeStyle =
    scoreDelta === null
      ? 'bg-[#EDF5EF] text-[#4E6858]'
      : scoreDelta > 0
      ? 'bg-[#E3F5E9] text-[#187A43]'
      : scoreDelta < 0
      ? 'bg-[#FFEDD5] text-[#C2410C]'
      : 'bg-[#EDF5EF] text-[#4E6858]';

  const handleOpenDetailModal = (metricId?: AllPostureMetricId) => {
    if (metricId) setSelectedDetailMetric(metricId);
    setShowSelectedDetailModal(true);
  };

  const handleManualReanalyze = async () => {
    if (!selectedRecord) return;
    const outcome = await reanalyzePostureRecord(selectedRecord.id);
    setReanalysisMessage(outcome.detail);
  };

  const isLegacyMissingSources =
    Boolean(selectedRecord) &&
    selectedRecord!.source !== 'demo' &&
    needsReanalysis(selectedRecord!) &&
    !canReanalyzeRecord(selectedRecord!);

  const isReanalyzingSelected = Boolean(
    selectedRecord && reanalyzingRecordId === selectedRecord.id
  );

  if (hasHistory && selectedRecord && showSelectedDetailModal) {
    return (
      <PostureDetailScreen
        record={selectedRecord}
        previousRecord={previousForSelected}
        onCloseOverride={() => setShowSelectedDetailModal(false)}
      />
    );
  }

  return (
    <div className="flex flex-col bg-[#F4FBF6] pb-5">
      <MobileHeader
        title="자세 체크"
        showBack
        onBack={() => setActiveTab('home')}
        rightSlot={<PilotCriteriaInfoButton label="기준표" />}
      />

      <div className="px-4 space-y-3.5">
        {!hasHistory || !selectedRecord ? (
          /* Empty State: 0 posture records */
          <div className="heori-card px-6 py-8 text-center space-y-5 mt-2">
            <div className="flex justify-center">
              <Mascot size="lg" className="w-36 h-36" />
            </div>

            <div className="space-y-1.5">
              <h2 className="text-[17px] font-bold text-[#1E2B22] leading-[1.4]">
                아직 측정된 자세 기록이 없어요.
              </h2>
              <p className="text-[13px] text-[#5A7062] leading-[1.5]">
                정면·측면 사진으로 내 자세 점수와 11개 정량 지표를 바로 확인해보세요.
              </p>
            </div>

            <button
              type="button"
              onClick={startRetakeFlow}
              className="w-full min-h-[48px] rounded-full heori-cta text-[15px] font-bold flex items-center justify-center gap-2"
            >
              <Camera className="w-5 h-5" />
              <span>첫 자세 체크 시작하기</span>
            </button>
          </div>
        ) : (
          <>
            {/* Horizontal Date Selector Bar */}
            <div className="space-y-2 pt-0.5">
              <div className="flex items-center justify-between px-0.5">
                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#2A4033]">
                  <CalendarDays className="w-4 h-4 text-[#1F7A4C]" />
                  <span>측정 날짜 선택</span>
                </div>
                <span className="text-[11.5px] font-medium text-[#667B6E] tabular-nums">
                  총 {state.postureHistory.length}회 기록
                </span>
              </div>

              <div
                role="tablist"
                aria-label="측정 날짜 선택"
                className="flex items-center gap-2 overflow-x-auto pb-1"
              >
                {state.postureHistory.map((rec) => {
                  const isSelected = rec.id === selectedRecord.id;
                  const pillLabel =
                    rec.timeLabel && (hasDuplicateDates || rec.source === 'mediapipe')
                      ? `${rec.dateLabel} ${rec.timeLabel}`
                      : rec.dateLabel;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setSelectedRecordId(rec.id)}
                      className={`min-h-[44px] px-4 rounded-full text-[13px] whitespace-nowrap shrink-0 tabular-nums transition border flex items-center justify-center ${
                        isSelected
                          ? 'bg-[#1F7A4C] text-white border-[#1F7A4C] font-bold shadow-xs'
                          : 'bg-white text-[#4A6153] border-[#DCECE1] font-medium hover:border-[#9FD3B1]'
                      }`}
                    >
                      {pillLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section A: 측정 요약 카드 */}
            <section className="heori-card p-4 space-y-3" aria-label="선택 날짜 측정 요약">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="text-[12px] font-medium text-[#5E7366]">
                      {selectedRecord.source === 'mediapipe' ? 'AI 실측 기록' : '시범 데모 기록'}
                    </p>
                    {selectedRecord.reanalyzedAt && (
                      <span className="px-2 py-0.5 rounded-full bg-[#E8F6EC] text-[#1A7344] text-[10px] font-semibold">
                        재분석 반영 · 날짜 유지
                      </span>
                    )}
                  </div>
                  <p className="text-[15px] font-bold text-[#1E2B22] tabular-nums mt-0.5">
                    {selectedRecord.fullDateLabel}
                    {selectedRecord.timeLabel ? ` · ${selectedRecord.timeLabel}` : ''}
                  </p>
                </div>

                <span
                  className={`px-3 py-1 rounded-full text-[11.5px] font-semibold tabular-nums shrink-0 ${deltaBadgeStyle}`}
                >
                  {deltaSummaryText}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-1">
                <div className="flex items-center gap-2.5">
                  <span className="text-[34px] font-extrabold text-[#1E2B22] tabular-nums leading-none">
                    {currScore !== null ? (
                      <>
                        {currScore}
                        <span className="text-[17px] font-bold ml-0.5">점</span>
                      </>
                    ) : (
                      <span className="text-lg">측정불가</span>
                    )}
                  </span>
                  <StatusBadge status={selectedRecord.overallStatus} size="md" />
                </div>

                {prevScore !== null && (
                  <div className="text-right">
                    <p className="text-[11px] text-[#667B6E]">이전 측정</p>
                    <p className="text-[14px] font-bold text-[#5E7366] tabular-nums">
                      {prevScore}점
                    </p>
                  </div>
                )}
              </div>

              <p className="text-[13px] text-[#455C4E] bg-[#F2FAF4] px-3.5 py-2.5 rounded-xl leading-[1.45]">
                {selectedRecord.summaryTip}
              </p>

              {/* Legacy Re-analysis Status / Trigger */}
              {isReanalyzingSelected && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#EDF8F1] text-[12px] font-medium text-[#1F7A4C]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>저장된 사진·관절점으로 기존 기록을 재분석하고 있어요...</span>
                </div>
              )}

              {!isReanalyzingSelected &&
                selectedRecord.source !== 'demo' &&
                canReanalyzeRecord(selectedRecord) &&
                needsReanalysis(selectedRecord) && (
                  <button
                    type="button"
                    onClick={() => void handleManualReanalyze()}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#EDF8F1] border border-[#C6E5D0] text-[12px] font-bold text-[#1B6E43] flex items-center justify-center gap-1.5 hover:bg-[#E1F3E8] transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>저장된 사진으로 기존 기록 다시 분석하기</span>
                  </button>
                )}

              {!isReanalyzingSelected && isLegacyMissingSources && (
                <p className="text-[11.5px] text-[#8A5A00] bg-[#FFF8E8] border border-[#F3DFB1] px-3 py-2 rounded-xl leading-snug">
                  이 기록은 저장된 실측 사진과 관절점 데이터가 없어 누락 항목을 계산하려면 다시 측정이 필요해요.
                </p>
              )}

              {reanalysisMessage && (
                <p className="text-[11.5px] text-[#1F6A44] bg-[#EAF6EE] px-3 py-2 rounded-xl leading-snug">
                  {reanalysisMessage}
                </p>
              )}
            </section>

            {/* Section B: 실제 사진 기반 자세 시각화 */}
            <PostureVisualCard
              record={selectedRecord}
              onSelectMetric={handleOpenDetailModal}
            />

            {/* Section C: 정면·측면 정량 지표 요약 */}
            <PostureMetricList
              record={selectedRecord}
              previousRecord={previousForSelected}
              dateLabel={
                selectedRecord.timeLabel
                  ? `${selectedRecord.dateLabel} ${selectedRecord.timeLabel}`
                  : selectedRecord.dateLabel
              }
              onSelectMetric={handleOpenDetailModal}
            />

            {/* Section E: 자세 지표 변화 */}
            <PostureTrendChart
              records={state.postureHistory}
              selectedRecordId={selectedRecord.id}
              onSelectDate={setSelectedRecordId}
            />

            {/* Section G: AI 피드백 카드 (2문장 간결형 · 컴팩트 여백) */}
            <section className="heori-card p-3.5 space-y-2" aria-label="AI 자세 피드백">
              <div className="flex items-center gap-2.5">
                <Mascot size="xs" className="w-10 h-10 shrink-0" />
                <div>
                  <h3 className="text-[14.5px] font-bold text-[#1E2B22] leading-tight">
                    AI 자세 피드백
                  </h3>
                  <p className="text-[11.5px] text-[#5E7366]">
                    {selectedRecord.dateLabel} 유효 측정 기준 요약
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-[#F6FBF8] border border-[#E6F2EA] px-3 py-2.5 space-y-1">
                {feedbackLines.map((line, idx) => (
                  <p
                    key={idx}
                    className="text-[12.5px] text-[#32473B] leading-[1.45]"
                  >
                    • {line}
                  </p>
                ))}
              </div>
            </section>

            {/* Bottom CTA Button (추천 운동 보기 제거, 다시 측정하기만 유지) */}
            <div className="pt-0.5">
              <button
                type="button"
                onClick={startRetakeFlow}
                className="w-full min-h-[48px] rounded-full heori-cta text-[15px] font-bold flex items-center justify-center gap-2"
              >
                <Camera className="w-5 h-5" />
                <span>다시 측정하기</span>
              </button>
            </div>

            {/* Collapsible Developer-Only Diagnostics (Collapsed by default, gated by dev flag) */}
            {ENABLE_POSTURE_DEBUG_DIAGNOSTICS && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setDebugSectionOpen((prev) => !prev)}
                  className="w-full py-2 px-3 rounded-xl border border-dashed border-[#CBE0D2] bg-white/70 text-[11.5px] font-semibold text-[#5C7265] flex items-center justify-between hover:bg-white transition"
                >
                  <span className="flex items-center gap-1.5">
                    <Bug className="w-3.5 h-3.5 text-[#1F7A4C]" />
                    <span>분석 오류 확인 (개발자 진단)</span>
                  </span>
                  {debugSectionOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>

                {debugSectionOpen && (
                  <div className="mt-1.5 p-3 rounded-xl bg-white border border-[#D8E9DD] space-y-2">
                    <p className="text-[11px] text-[#556B5E] leading-snug">
                      현재 선택한 기록({selectedRecord.dateLabel})의 관절점 좌표·가시성·각도 계산식·Firebase 저장값을 항목별로 대조합니다.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowDebugModal(true)}
                      className="w-full min-h-[38px] rounded-lg bg-[#16231C] text-emerald-300 text-[12px] font-bold flex items-center justify-center gap-1.5 hover:bg-[#1E2F26] transition"
                    >
                      <Bug className="w-3.5 h-3.5" />
                      <span>분석 오류 확인 상세 열기</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {ENABLE_POSTURE_DEBUG_DIAGNOSTICS && showDebugModal && (
        <PostureDebugModal
          initialRecordId={selectedRecord?.id}
          onClose={() => setShowDebugModal(false)}
        />
      )}
    </div>
  );
};
