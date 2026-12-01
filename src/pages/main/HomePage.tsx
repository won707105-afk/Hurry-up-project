import React, { useState } from 'react';
import { Camera, Bell, CalendarCheck2, CheckCheck, ChevronRight, Dumbbell, Heart, Info, X } from 'lucide-react';
import {
  BellActionButton,
  HeoriLogo,
  MobileHeader,
  StatusBadge,
} from '../../components/CommonUI';
import { GuidanceBanner } from '../../components/GuidanceBanner';
import { Mascot } from '../../components/Mascot';
import { PilotCriteriaInfoButton } from '../../components/PilotCriteriaInfoButton';
import { SeniorComparisonView } from '../../components/SeniorComparisonView';
import { useAppStore } from '../../hooks/useAppStore';
import { SENIOR_DISCLAIMER_SHORT } from '../../services/seniorSimulationService';
import { formatSeoulDisplayDate } from '../../utils/seoulTime';
import { SeniorSimulationScreen } from '../SeniorSimulationScreen';
import { PostureDetailScreen } from '../onboarding/PostureDetailScreen';

export const HomePage: React.FC = () => {
  const {
    state,
    latestPosture,
    latestSeniorSimulation,
    activeMission,
    missionMetrics,
    mascotDialogue,
    latestLiveAlert,
    dismissLiveAlert,
    setWorkoutSubTab,
    navigateToWorkoutMissionSetup,
    setActiveTab,
    setSelectedDetailItem,
    setSelectedDetailMetric,
    showPostureDetailModal,
    setShowPostureDetailModal,
    showFitnessDetailModal,
    setShowFitnessDetailModal,
    showSeniorSimulationModal,
    setShowSeniorSimulationModal,
    seniorCompareView,
    setSeniorCompareView,
    markNotificationRead,
    markAllNotificationsRead,
    startRetakeFlow,
  } = useAppStore();

  const hasPostureHistory = state.postureHistory.length > 0 && Boolean(latestPosture);

  const [showNotifDrawer, setShowNotifDrawer] = useState(false);

  const unreadCount = state.notifications.filter((n) => !n.read).length;
  const { user, fitnessResult } = state;

  const openPostureDetail = (
    itemKey?: 'forwardHead' | 'roundShoulder' | 'shoulderHeight' | 'pelvisHeight'
  ) => {
    if (itemKey) {
      setSelectedDetailItem(itemKey);
      if (itemKey === 'forwardHead' && latestPosture?.sideMetrics && !latestPosture.sideMetrics.cva.isMeasurable) {
        setSelectedDetailMetric('headForward');
      }
    }
    setShowPostureDetailModal(true);
  };

  if (showSeniorSimulationModal) {
    return (
      <SeniorSimulationScreen
        mode="home"
        onClose={() => setShowSeniorSimulationModal(false)}
      />
    );
  }

  if (showPostureDetailModal) {
    return <PostureDetailScreen onCloseOverride={() => setShowPostureDetailModal(false)} />;
  }

  const healthScore = fitnessResult.healthFitnessScore;
  const athleticScore = fitnessResult.athleticFitnessScore;

  return (
    <div className="flex flex-col bg-gradient-to-b from-[#EFFAF1] via-[#F7FCF8] to-[#F4FBF6] pb-5">
      <MobileHeader
        leftSlot={<HeoriLogo size="md" />}
        rightSlot={
          <BellActionButton
            unreadCount={unreadCount}
            onClick={() => setShowNotifDrawer(true)}
          />
        }
      />

      <div className="px-4 space-y-3.5">
        {/* Live In-App Alert Toast/Banner */}
        {latestLiveAlert && (
          <div className="rounded-2xl bg-[#1F7A4C] text-white p-3.5 shadow-md flex items-start gap-2.5">
            <Bell className="w-4.5 h-4.5 shrink-0 mt-0.5 text-[#C7F3D4]" />
            <button
              type="button"
              onClick={() => {
                markNotificationRead(latestLiveAlert.id);
                dismissLiveAlert();
                if (latestLiveAlert.targetTab === 'workout') {
                  setWorkoutSubTab('program');
                }
                if (latestLiveAlert.targetTab) {
                  setActiveTab(latestLiveAlert.targetTab);
                }
              }}
              className="flex-1 text-left min-w-0"
            >
              <p className="text-[12.5px] font-extrabold leading-tight">{latestLiveAlert.title}</p>
              <p className="text-[11.5px] text-[#E6FAEC] mt-0.5 leading-snug">
                {latestLiveAlert.body}
              </p>
            </button>
            <button
              type="button"
              onClick={dismissLiveAlert}
              aria-label="알림 배너 닫기"
              className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/15 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Greeting */}
        <div className="flex items-center justify-between pt-1 px-0.5">
          <h2 className="text-[19px] font-extrabold text-[#1E2B22]">
            {user.nickname}님, 오늘도 허리UP! 💚
          </h2>
        </div>

        {/* Card 1: Future Posture Simulation Card */}
        <section className="heori-card p-4 space-y-3" aria-label="미래의 내 자세">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-extrabold text-[#1E2B22]">미래의 내 자세</h3>
            <div
              className="inline-flex items-center p-0.5 rounded-xl bg-[#EAF6EE] border border-[#D3E9DA]"
              role="tablist"
              aria-label="홈 자세 비교 방향"
            >
              <button
                type="button"
                role="tab"
                aria-selected={seniorCompareView === 'side'}
                onClick={(e) => {
                  e.stopPropagation();
                  setSeniorCompareView('side');
                }}
                className={`min-h-[36px] px-3 rounded-[10px] text-[12px] font-bold transition ${
                  seniorCompareView === 'side'
                    ? 'bg-[#1F7A4C] text-white shadow-xs'
                    : 'text-[#4D6657]'
                }`}
              >
                측면
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={seniorCompareView === 'front'}
                onClick={(e) => {
                  e.stopPropagation();
                  setSeniorCompareView('front');
                }}
                className={`min-h-[36px] px-3 rounded-[10px] text-[12px] font-bold transition ${
                  seniorCompareView === 'front'
                    ? 'bg-[#1F7A4C] text-white shadow-xs'
                    : 'text-[#4D6657]'
                }`}
              >
                정면
              </button>
            </div>
          </div>

          {!hasPostureHistory || !latestPosture ? (
            <div className="rounded-2xl bg-[#F6FBF8] border border-[#E2EFE6] p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-[13.5px] font-bold text-[#1E2B22]">
                  사진 촬영 후 비교할 수 있어요
                </p>
                <p className="text-[11.5px] text-[#5E7366] mt-0.5">
                  현재와 노년기(70세) 가상 자세를 나란히 확인해보세요.
                </p>
              </div>
              <button
                type="button"
                onClick={startRetakeFlow}
                className="min-h-[44px] px-3.5 rounded-full heori-cta text-[12px] font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                <Camera className="w-4 h-4" />
                <span>촬영하기</span>
              </button>
            </div>
          ) : (
            <>
              <SeniorComparisonView
                record={latestPosture}
                simulation={latestSeniorSimulation}
                view={seniorCompareView}
                variant="home"
                showUserOverlay={false}
                onPhotoClick={() => setShowSeniorSimulationModal(true)}
                onOpenUpload={() => setShowSeniorSimulationModal(true)}
              />

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <p className="text-[12.5px] font-semibold text-[#3C5344]">
                  현재와 노년기 자세를 비교해보세요.
                </p>
                <button
                  type="button"
                  onClick={() => setShowSeniorSimulationModal(true)}
                  className="min-h-[44px] px-3.5 rounded-full bg-[#EAF7EE] border border-[#C6E4D0] text-[12px] font-extrabold text-[#1F7A4C] hover:bg-[#DCF1E3] transition inline-flex items-center gap-1 shrink-0"
                >
                  <span>자세히 비교하기 →</span>
                </button>
              </div>

              <p className="text-[11px] text-[#667D6F] leading-snug border-t border-[#EDF5EF] pt-2">
                {SENIOR_DISCLAIMER_SHORT}
              </p>
            </>
          )}
        </section>

        {/* Card 2: Standalone Posture Score Card */}
        {!hasPostureHistory || !latestPosture ? (
          <div className="heori-card p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[14px] font-bold text-[#1E2B22]">아직 촬영된 사진이 없어요</p>
              <p className="text-[12px] text-[#5E7366] mt-0.5">
                정면·측면 사진으로 내 자세 점수를 확인해보세요.
              </p>
            </div>
            <button
              type="button"
              onClick={startRetakeFlow}
              className="min-h-[44px] px-4 rounded-full heori-cta text-[12.5px] font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              <Camera className="w-4 h-4" />
              <span>촬영하기</span>
            </button>
          </div>
        ) : (
          <div
            onClick={() => openPostureDetail('forwardHead')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && openPostureDetail('forwardHead')}
            className="w-full heori-card p-4 cursor-pointer hover:border-[#B5DEC2] transition space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#3B5243]">
                <span>나의 자세 점수</span>
                <PilotCriteriaInfoButton
                  label="기준"
                  className="!min-h-[22px] !px-1.5 !py-0.5 !text-[10px]"
                />
              </div>
              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#5A7062]">
                <span>상세 보기</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-[30px] font-extrabold text-[#1E2B22] tabular-nums leading-none">
                {latestPosture.overallScore !== null ? (
                  <>
                    {latestPosture.overallScore}
                    <span className="text-[16px] font-bold ml-0.5">점</span>
                  </>
                ) : (
                  <span className="text-base">측정필요</span>
                )}
              </span>
              <StatusBadge status={latestPosture.overallStatus} size="md" />
            </div>

            <div className="space-y-1.5">
              {(['forwardHead', 'roundShoulder', 'pelvisHeight'] as const).map((key) => {
                const item = latestPosture.items[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openPostureDetail(key);
                    }}
                    className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F9FDFA] border border-[#E8F3EC] hover:bg-[#EDF8F0] transition text-left"
                  >
                    <span className="text-[12.5px] font-semibold text-[#1E2B22] truncate">
                      {key === 'pelvisHeight' ? '골반 정렬' : item.name.replace(/\s*\(.*\)/, '')}
                    </span>
                    <StatusBadge status={item.status} provisional={Boolean(item.isProvisional)} />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Card 2: Fitness Score Card */}
        <button
          type="button"
          onClick={() => setShowFitnessDetailModal(true)}
          className="w-full heori-card p-4 text-left hover:border-[#B5DEC2] transition"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1 text-[13px] font-bold text-[#3B5243]">
              <span>나의 체력 점수</span>
              <Info className="w-3.5 h-3.5 text-[#889B8F]" />
            </div>
            {fitnessResult.source === 'demo' && (
              <span className="text-[10px] font-semibold text-[#6E8477]">데모 데이터</span>
            )}
          </div>

          <div className="mt-1.5 flex items-center gap-2.5">
            <span className="text-[30px] font-extrabold text-[#1E2B22] tabular-nums leading-none">
              {fitnessResult.totalScore !== null ? (
                <>
                  {fitnessResult.totalScore}
                  <span className="text-[16px] font-bold ml-0.5">점</span>
                </>
              ) : (
                <span className="text-lg">설문 기반 평가</span>
              )}
            </span>
            <StatusBadge status={fitnessResult.overallStatus} size="md" />
          </div>

          <div className="mt-3.5 space-y-2.5">
            <div className="flex items-center gap-2">
              <Heart className="w-4 h-4 text-[#289A5B] shrink-0" />
              <span className="w-13 text-[12px] font-bold text-[#3C5244] shrink-0">
                건강체력
              </span>
              <div className="flex-1 h-2.5 rounded-full bg-[#E8EFEA] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#5EC47D] to-[#238D56]"
                  style={{ width: `${healthScore ?? 65}%` }}
                />
              </div>
              <span className="w-10 text-right text-[12.5px] font-bold text-[#1E2B22] tabular-nums">
                {healthScore !== null ? `${healthScore}점` : '설문'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Dumbbell className="w-4 h-4 text-[#289A5B] shrink-0" />
              <span className="w-13 text-[12px] font-bold text-[#3C5244] shrink-0">
                운동체력
              </span>
              <div className="flex-1 h-2.5 rounded-full bg-[#E8EFEA] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#72D18E] to-[#34A166]"
                  style={{ width: `${athleticScore ?? 60}%` }}
                />
              </div>
              <span className="w-10 text-right text-[12.5px] font-bold text-[#1E2B22] tabular-nums">
                {athleticScore !== null ? `${athleticScore}점` : '설문'}
              </span>
            </div>
          </div>
        </button>

        {/* Card 3: 2-Week Workout Mission Summary Card */}
        {activeMission && missionMetrics ? (
          <button
            type="button"
            onClick={() => {
              setWorkoutSubTab('program');
              setActiveTab('workout');
            }}
            className="w-full heori-card p-3.5 text-left hover:border-[#B5DEC2] transition"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5 text-[12.5px] font-extrabold text-[#1F7A4C]">
                <CalendarCheck2 className="w-4 h-4" />
                <span>2주 운동 약속</span>
                <span className="px-2 py-0.5 rounded-full bg-[#EAF7EE] text-[10.5px] font-bold">
                  {mascotDialogue.moodLabel}
                </span>
              </div>
              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#5A7062]">
                <span>자세히</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>

            <div className="flex items-center gap-3">
              <Mascot size="xs" mood={mascotDialogue.mood} />
              <div className="flex-1 min-w-0">
                <p className="text-[12.5px] font-bold text-[#1E2B22] leading-snug break-keep">
                  "{mascotDialogue.bubble}"
                </p>
                <p className="text-[11.5px] font-medium text-[#5A7062] mt-1 truncate tabular-nums">
                  {missionMetrics.nextSession
                    ? `다음: ${formatSeoulDisplayDate(missionMetrics.nextSession.dateStr)} ${missionMetrics.nextSession.startTime} · ${missionMetrics.nextSession.workoutTitle}`
                    : missionMetrics.remainingTimeText}
                </p>
              </div>
            </div>

            <div className="mt-2.5 pt-2.5 border-t border-[#EBF5EE]">
              <div className="flex items-center justify-between text-[11px] font-bold mb-1 tabular-nums">
                <span className="text-[#3B5243]">
                  원래 목표 기준 {missionMetrics.originalAchievementPct}% ({missionMetrics.completedCount}/{missionMetrics.originalTargetCount}회)
                </span>
                {missionMetrics.restCount > 0 && (
                  <span className="text-[#1F7A4C]">
                    휴식 제외 {missionMetrics.adjustedAchievementPct}%
                  </span>
                )}
              </div>
              <div className="h-2 rounded-full bg-[#E8EFEA] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#5EC47D] to-[#1F7A4C] transition-all"
                  style={{ width: `${missionMetrics.originalAchievementPct}%` }}
                />
              </div>
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => navigateToWorkoutMissionSetup()}
            className="w-full heori-card p-3.5 flex items-center gap-3 text-left hover:border-[#B5DEC2] transition"
          >
            <Mascot size="xs" mood="curious" />
            <div className="flex-1 min-w-0">
              <p className="text-[12.5px] font-extrabold text-[#1F7A4C]">
                "우리 일주일에 몇 번 볼까요?"
              </p>
              <p className="text-[11.5px] text-[#5A7062] mt-0.5 leading-snug">
                2주 운동 약속을 정하면 시간 맞춰 제가 챙겨드릴게요!
              </p>
            </div>
            <span className="px-2.5 py-1.5 rounded-full bg-[#1F7A4C] text-white text-[11px] font-bold shrink-0">
              약속 잡기
            </span>
          </button>
        )}

        {/* Bottom Mascot Guidance Card */}
        <GuidanceBanner
          title="오늘도 가볍게 시작해요!"
          description="내 몸에 맞는 추천 운동을 확인해보세요."
          onClick={() => {
            setWorkoutSubTab('recommend');
            setActiveTab('workout');
          }}
          className="!py-3 !px-4"
          mascotClassName="!w-[78px] !h-[78px] min-[375px]:!w-[84px] min-[375px]:!h-[84px]"
        />
      </div>

      {/* Fitness Detail Modal */}
      {showFitnessDetailModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full max-w-[460px] md:max-w-[468px] max-h-[85dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-[#DCEDE1]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-extrabold text-[#1E2B22]">체력 분석 상세</h3>
              <button
                type="button"
                onClick={() => setShowFitnessDetailModal(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#3C664C] bg-[#ECF8F0] p-3 rounded-xl mb-3">
              {fitnessResult.note}
            </p>

            <div className="space-y-2.5">
              {fitnessResult.weaknesses.map((w, idx) => (
                <div key={idx} className="p-3 rounded-xl border border-[#E2EFE6] bg-[#FAFDFB]">
                  <p className="text-sm font-bold text-[#1E2B22]">{w.title}</p>
                  <p className="text-xs text-[#5A6F62] mt-0.5">{w.description}</p>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowFitnessDetailModal(false);
                setActiveTab('workout');
              }}
              className="w-full h-12 mt-4 rounded-full heori-cta text-sm font-bold"
            >
              부족한 체력 보완 운동 보러가기
            </button>
          </div>
        </div>
      )}

      {/* Notification Drawer */}
      {showNotifDrawer && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full max-w-[460px] md:max-w-[468px] max-h-[85dvh] bg-white rounded-t-3xl sm:rounded-3xl p-5 overflow-y-auto shadow-2xl border border-[#DCEDE1]">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-[#1F7A4C]" />
                <h3 className="text-base font-extrabold text-[#1E2B22]">알림 목록</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="text-xs font-semibold text-[#1F7A4C] flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[#EEF8F1]"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>모두 읽음</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowNotifDrawer(false)}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {state.notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    markNotificationRead(n.id);
                    setShowNotifDrawer(false);
                    if (n.targetTab) setActiveTab(n.targetTab);
                  }}
                  className={`w-full text-left p-3.5 rounded-2xl border transition ${
                    n.read
                      ? 'bg-[#FAFDFB] border-[#E7F2EA]'
                      : 'bg-[#EDF9F1] border-[#BCE4C9]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-bold text-[#1E2B22]">{n.title}</p>
                    <span className="text-[10.5px] text-[#6E8477] shrink-0">{n.timeLabel}</span>
                  </div>
                  <p className="text-xs text-[#4C6254] mt-1 leading-relaxed">{n.body}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
