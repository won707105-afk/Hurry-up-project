import React from 'react';
import { ChevronRight, Info } from 'lucide-react';
import { CircularScoreRing, MobileHeader } from '../../components/CommonUI';
import { GuidanceBanner } from '../../components/GuidanceBanner';
import { PilotCriteriaInfoButton } from '../../components/PilotCriteriaInfoButton';
import { PostureMetricList } from '../../components/PostureMetricList';
import { PosturePhotoViewer } from '../../components/PosturePhotoViewer';
import { useAppStore } from '../../hooks/useAppStore';

export const PostureResultScreen: React.FC = () => {
  const {
    latestPosture,
    previousPosture,
    setSelectedDetailMetric,
    setOnboardingStep,
  } = useAppStore();

  if (!latestPosture) {
    return (
      <div className="min-h-dvh flex flex-col bg-gradient-to-b from-[#EFFAF1] to-[#F4FBF6] pb-6">
        <MobileHeader
          title="자세 분석 결과"
          showBack
          onBack={() => setOnboardingStep('capture_front')}
        />
        <div className="px-5 pt-6">
          <div className="heori-card p-6 text-center space-y-4">
            <p className="text-[15px] font-bold text-[#1E2B22]">분석 결과가 아직 없습니다.</p>
            <button
              type="button"
              onClick={() => setOnboardingStep('capture_front')}
              className="w-full h-12 rounded-full heori-cta text-sm font-bold"
            >
              자세 촬영하기
            </button>
          </div>
        </div>
      </div>
    );
  }

  const ringColor =
    latestPosture.overallStatus === '정상'
      ? '#22A058'
      : latestPosture.overallStatus === '주의'
      ? '#E6A700'
      : latestPosture.overallStatus === '위험'
      ? '#EA580C'
      : latestPosture.overallStatus === '심각'
      ? '#DC2626'
      : '#94A3B8';

  const hasAiProvisional =
    latestPosture.validationStatus === 'ai_unverified' ||
    latestPosture.markerSource === 'ai_estimated';

  return (
    <div className="min-h-dvh flex flex-col bg-gradient-to-b from-[#EFFAF1] to-[#F4FBF6] pb-6">
      <MobileHeader
        title="자세 분석 결과"
        showBack
        onBack={() => setOnboardingStep('capture_side')}
        rightSlot={<PilotCriteriaInfoButton label="기준표" />}
      />

      <div className="px-4 space-y-3 flex-1 flex flex-col">
        {latestPosture.source === 'demo' && (
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#E8F6EC] border border-[#C6E6D0] text-[11px] font-medium text-[#2A6844]">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>현재 시연용 데모 데이터입니다. 직접 촬영 시 실측 결과가 반영됩니다.</span>
          </div>
        )}

        {hasAiProvisional && (
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FFFBEB] border border-[#F3DF9B] text-[11px] font-medium text-[#854D0E]">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>CVA·FSA 수치는 AI 추정 기준점 참고치이며 확정 임상 판정이 아닙니다.</span>
          </div>
        )}

        {/* Top Score + Captured Front/Side Photo & Landmark Overlay Card */}
        <div className="heori-card p-3.5 flex items-center justify-between gap-2">
          <CircularScoreRing
            score={latestPosture.overallScore}
            label="나의 자세 점수"
            status={latestPosture.overallStatus}
            size={128}
            ringColor={ringColor}
          />
          <div className="flex-1 flex justify-center">
            <PosturePhotoViewer record={latestPosture} mode="both" size="compact" />
          </div>
        </div>

        {/* Unified 11 Posture Metrics (Front 5 + Side 6) */}
        <PostureMetricList
          record={latestPosture}
          previousRecord={previousPosture}
          dateLabel={
            latestPosture.timeLabel
              ? `${latestPosture.dateLabel} ${latestPosture.timeLabel}`
              : latestPosture.dateLabel
          }
          defaultView="all"
          onSelectMetric={(metricId) => {
            setSelectedDetailMetric(metricId);
            setOnboardingStep('posture_detail');
          }}
        />

        {/* Unified Character Feedback Banner */}
        <GuidanceBanner
          title={
            latestPosture.overallStatus === '정상'
              ? '자세 균형이 아주 좋아요.'
              : '집중 관리 부위를 확인해요.'
          }
          description={latestPosture.summaryTip}
        />

        <div className="mt-auto pt-3">
          <button
            type="button"
            onClick={() => setOnboardingStep('senior_simulation')}
            className="w-full h-13 rounded-full heori-cta text-[15px] font-bold flex items-center justify-center gap-1"
          >
            <span>미래의 내 자세 확인하기</span>
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
