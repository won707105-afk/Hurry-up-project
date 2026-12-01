import React, { useMemo, useRef } from 'react';
import { ChevronRight, Dumbbell, Info } from 'lucide-react';
import { MobileHeader, StatusBadge } from '../components/CommonUI';
import { Mascot } from '../components/Mascot';
import { SeniorComparisonView } from '../components/SeniorComparisonView';
import { SeniorPhotoUploadPanel } from '../components/SeniorPhotoUploadPanel';
import { useAppStore } from '../hooks/useAppStore';
import {
  extractFrontMetricsMap,
  extractSideMetricsMap,
} from '../services/poseAnalysisService';
import {
  buildMetricSeniorWhyText,
  buildSeniorFocusRecommendations,
  resolveSeniorViewImage,
  SENIOR_DISCLAIMER_LONG,
  SENIOR_MASCOT_BUBBLES,
} from '../services/seniorSimulationService';
import { PostureMetricDetail } from '../types';

interface SeniorSimulationScreenProps {
  mode: 'onboarding' | 'home';
  onClose?: () => void;
}

export const SeniorSimulationScreen: React.FC<SeniorSimulationScreenProps> = ({
  mode,
  onClose,
}) => {
  const {
    state,
    latestPosture,
    latestSeniorSimulation,
    seniorCompareView,
    setSeniorCompareView,
    setOnboardingStep,
    setActiveTab,
    setWorkoutSubTab,
    startRetakeFlow,
    recommendedWorkouts,
  } = useAppStore();

  const uploadSectionRef = useRef<HTMLDivElement | null>(null);

  const activeMetrics = useMemo<PostureMetricDetail[]>(() => {
    if (!latestPosture) return [];
    if (seniorCompareView === 'side') {
      const side = extractSideMetricsMap(latestPosture);
      return [
        side.cva,
        side.fsa,
        side.headForward,
        side.torsoForward,
        side.fullBodyVertical,
        side.kneeFlexion,
      ];
    }
    const front = extractFrontMetricsMap(latestPosture);
    return [
      front.headTilt,
      front.shoulderTilt,
      front.pelvicTilt,
      front.trunkTilt,
      front.kneeDeviation,
    ];
  }, [latestPosture, seniorCompareView]);

  const focusRecommendations = useMemo(() => {
    if (!latestPosture) return null;
    return buildSeniorFocusRecommendations(latestPosture, seniorCompareView);
  }, [latestPosture, seniorCompareView]);

  const hasAnySeniorImage = Boolean(
    resolveSeniorViewImage(latestSeniorSimulation, 'front') ||
      resolveSeniorViewImage(latestSeniorSimulation, 'side')
  );

  const hasWarningMetrics = useMemo(
    () =>
      activeMetrics.some(
        (m) =>
          m.isMeasurable &&
          (m.status === '주의' || m.status === '위험' || m.status === '심각')
      ),
    [activeMetrics]
  );

  const mascotSpeech = useMemo(() => {
    if (!hasAnySeniorImage && latestPosture?.source !== 'demo') {
      return SENIOR_MASCOT_BUBBLES.empty;
    }
    if (hasWarningMetrics) {
      return SENIOR_MASCOT_BUBBLES.serious;
    }
    if (mode === 'home') {
      return SENIOR_MASCOT_BUBBLES.together;
    }
    return SENIOR_MASCOT_BUBBLES.intro;
  }, [hasAnySeniorImage, hasWarningMetrics, latestPosture?.source, mode]);

  const handleBack = () => {
    if (mode === 'onboarding') {
      setOnboardingStep('posture_result');
    } else {
      onClose?.();
    }
  };

  const scrollToUploadPanel = () => {
    uploadSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const topWorkout =
    state.fitnessResult.overallStatus !== '측정불가' && recommendedWorkouts.length > 0
      ? recommendedWorkouts[0]
      : null;

  if (!latestPosture) {
    return (
      <div className="min-h-dvh flex flex-col bg-gradient-to-b from-[#EFFAF1] to-[#F4FBF6] pb-6">
        <MobileHeader title="미래의 내 자세" showBack onBack={handleBack} />
        <div className="px-4 pt-6 flex-1 flex flex-col">
          <div className="heori-card p-6 text-center space-y-4">
            <Mascot size="sm" mood="curious" className="mx-auto" />
            <p className="text-[15px] font-bold text-[#1E2B22]">
              비교할 자세 측정 기록이 아직 없어요.
            </p>
            <p className="text-[12.5px] text-[#5E7366] leading-relaxed">
              정면·측면 사진을 먼저 촬영하면 현재 자세와 70세 가상 이미지를 비교할 수 있어요.
            </p>
            <button
              type="button"
              onClick={mode === 'onboarding' ? () => setOnboardingStep('capture_front') : startRetakeFlow}
              className="w-full min-h-[48px] rounded-full heori-cta text-[14px] font-bold"
            >
              자세 촬영하기
            </button>
          </div>
          {mode === 'onboarding' && (
            <div className="mt-auto pt-4">
              <button
                type="button"
                onClick={() => setOnboardingStep('fitness_choice')}
                className="w-full min-h-[50px] rounded-full heori-cta text-[15px] font-bold flex items-center justify-center gap-1"
              >
                <span>다음으로</span>
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-gradient-to-b from-[#EFFAF1] via-[#F7FCF8] to-[#F4FBF6] pb-6">
      <MobileHeader title="미래의 내 자세" showBack onBack={handleBack} />

      <div className="px-4 space-y-3.5 flex-1 flex flex-col">
        {/* Compact Mascot + Speech Bubble (never overlaps photos) */}
        <div className="rounded-2xl bg-white border border-[#DCEEE1] p-3 shadow-xs flex items-center gap-3">
          <Mascot
            size="sm"
            mood={hasWarningMetrics ? 'concerned' : 'happy'}
            className="!w-14 !h-14 shrink-0"
          />
          <div className="flex-1 min-w-0">
            <div className="relative rounded-2xl bg-[#EFFAF2] border border-[#CDE7D5] px-3.5 py-2.5">
              <p className="text-[13px] font-bold text-[#1B3A26] leading-snug break-keep">
                "{mascotSpeech}"
              </p>
              <p className="text-[11px] font-medium text-[#557461] mt-1">
                현재와 70세 가상 모습을 나란히 비교해요
              </p>
            </div>
          </div>
        </div>

        {/* Front / Side Segmented Switcher */}
        <div
          className="grid grid-cols-2 p-1 rounded-full bg-[#E7F4EB] border border-[#D2E8D8]"
          role="tablist"
          aria-label="자세 비교 방향 선택"
        >
          <button
            type="button"
            role="tab"
            aria-selected={seniorCompareView === 'side'}
            onClick={() => setSeniorCompareView('side')}
            className={`min-h-[44px] rounded-full text-[13px] font-bold transition ${
              seniorCompareView === 'side'
                ? 'bg-[#1F7A4C] text-white shadow-xs'
                : 'text-[#4D6657] hover:text-[#1E2B22]'
            }`}
          >
            측면
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={seniorCompareView === 'front'}
            onClick={() => setSeniorCompareView('front')}
            className={`min-h-[44px] rounded-full text-[13px] font-bold transition ${
              seniorCompareView === 'front'
                ? 'bg-[#1F7A4C] text-white shadow-xs'
                : 'text-[#4D6657] hover:text-[#1E2B22]'
            }`}
          >
            정면
          </button>
        </div>

        {/* Side-by-side Current vs 70yo Comparison Card */}
        <section className="heori-card p-3.5 space-y-3" aria-label="현재와 70세 자세 비교">
          <SeniorComparisonView
            record={latestPosture}
            simulation={latestSeniorSimulation}
            view={seniorCompareView}
            variant="detail"
            showUserOverlay={true}
            onOpenUpload={
              latestPosture.source !== 'demo' ? scrollToUploadPanel : undefined
            }
          />

          {/* Required Long Disclaimer directly below comparison */}
          <div className="rounded-xl bg-[#F4F9F5] border border-[#DFECE3] px-3 py-2.5 flex items-start gap-2">
            <Info className="w-4 h-4 text-[#4B6E58] shrink-0 mt-0.5" />
            <p className="text-[11.5px] text-[#455F4E] leading-relaxed break-keep">
              {SENIOR_DISCLAIMER_LONG}
            </p>
          </div>
        </section>

        {/* Direct Manual Senior Photo Upload / Replace / Delete Panel (for non-demo records) */}
        {latestPosture.source !== 'demo' && (
          <div ref={uploadSectionRef}>
            <SeniorPhotoUploadPanel
              record={latestPosture}
              simulation={latestSeniorSimulation}
              title="노년기 정면·측면 사진 등록 및 관리"
              compact
            />
          </div>
        )}

        {/* Card: Current Posture Interpretation + Why it looks like this in 70s */}
        <section className="heori-card p-4 space-y-3" aria-label="현재 상태 해석">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-extrabold text-[#1E2B22]">현재 상태 해석</h2>
            <span className="text-[11.5px] font-semibold text-[#5A7363]">
              {seniorCompareView === 'side' ? '측면 6항목' : '정면 5항목'}
            </span>
          </div>

          <div className="space-y-2.5">
            {activeMetrics.map((metric) => (
              <div
                key={metric.id}
                className="rounded-2xl bg-[#F8FCF9] border border-[#E3EFE7] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[13.5px] font-extrabold text-[#1E2B22] truncate">
                      {metric.name}
                    </span>
                    <StatusBadge
                      status={metric.status}
                      provisional={Boolean(metric.isProvisional)}
                    />
                  </div>
                  <span className="text-[14px] font-extrabold text-[#1E2B22] tabular-nums shrink-0">
                    {metric.valueText}
                  </span>
                </div>

                <p className="text-[12px] text-[#4C6254] leading-relaxed break-keep">
                  {metric.description}
                </p>

                <div className="rounded-xl bg-[#EFF8F2] border border-[#D4EAD9] px-3 py-2">
                  <p className="text-[11px] font-extrabold text-[#1F7A4C]">
                    노년기에는 왜 이렇게 보이나요?
                  </p>
                  <p className="text-[11.5px] text-[#32513E] mt-0.5 leading-relaxed break-keep">
                    {buildMetricSeniorWhyText(metric)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Card: Recommended Focus Management */}
        {focusRecommendations && (
          <section className="heori-card p-4 space-y-3" aria-label="추천 집중 관리">
            <div className="flex items-center gap-2">
              <Dumbbell className="w-4.5 h-4.5 text-[#1F7A4C]" />
              <h2 className="text-[15px] font-extrabold text-[#1E2B22]">추천 집중 관리</h2>
            </div>

            <p className="text-[12.5px] text-[#455F4E] leading-relaxed break-keep">
              {focusRecommendations.summaryNote}
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-[#F6FBF8] border border-[#E1EFE5] p-3">
                <p className="text-[11px] font-extrabold text-[#1F7A4C] mb-1.5">
                  집중 관리 부위
                </p>
                <ul className="space-y-1 text-[12px] font-semibold text-[#1E2B22]">
                  {focusRecommendations.focusAreas.map((area) => (
                    <li key={area} className="truncate">
                      · {area}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl bg-[#F6FBF8] border border-[#E1EFE5] p-3">
                <p className="text-[11px] font-extrabold text-[#1F7A4C] mb-1.5">
                  가벼운 시작 동작
                </p>
                <ul className="space-y-1 text-[12px] font-semibold text-[#1E2B22]">
                  {focusRecommendations.recommendedMoves.map((move) => (
                    <li key={move} className="truncate">
                      · {move}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {topWorkout && (
              <div className="rounded-xl bg-[#ECF8F0] border border-[#C7E6D1] px-3 py-2.5 flex items-center justify-between gap-2">
                <span className="text-[12px] font-bold text-[#214B32] truncate">
                  내 체력·자세 기준 1순위 추천 종목
                </span>
                <span className="text-[12.5px] font-extrabold text-[#1F7A4C] shrink-0">
                  {topWorkout.title}
                </span>
              </div>
            )}
          </section>
        )}

        {/* Bottom Primary CTA */}
        <div className="mt-auto pt-2">
          {mode === 'home' ? (
            <button
              type="button"
              onClick={() => {
                onClose?.();
                setWorkoutSubTab('recommend');
                setActiveTab('workout');
              }}
              className="w-full min-h-[48px] rounded-full heori-cta text-[15px] font-bold flex items-center justify-center gap-1"
            >
              <span>맞춤 운동 확인하기</span>
              <ChevronRight className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setOnboardingStep('fitness_choice')}
              className="w-full min-h-[50px] rounded-full heori-cta text-[15px] font-bold flex items-center justify-center gap-1"
            >
              <span>다음으로</span>
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
