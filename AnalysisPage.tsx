import React, { useMemo, useState } from 'react';
import { Activity, Camera, Info, ShieldCheck, User } from 'lucide-react';
import { MobileHeader } from '../../components/CommonUI';
import { GuidanceBanner } from '../../components/GuidanceBanner';
import { PilotCriteriaInfoButton } from '../../components/PilotCriteriaInfoButton';
import { useAppStore } from '../../hooks/useAppStore';
import { PostureStatus } from '../../types';
import {
  buildFitnessComparisonSummary,
  buildGaussianSvgPaths,
  buildNational100ItemComparisons,
  buildPostureComparisonSummary,
  gaussianDensity,
  PILOT_CURVE_SD,
} from '../../utils/comparisonUtils';

function statusComparisonStyle(
  status: PostureStatus,
  provisional?: boolean
): { badge: string; tone: string } {
  if (provisional && status !== '측정불가') {
    return { badge: 'AI 추정 · 참고', tone: 'bg-[#FEF3C7] text-[#92400E]' };
  }
  switch (status) {
    case '정상':
      return { badge: '정상 범위', tone: 'bg-[#E3F5E9] text-[#187A43]' };
    case '주의':
      return { badge: '주의 필요', tone: 'bg-[#FFF7D6] text-[#B27B00]' };
    case '위험':
      return { badge: '위험 수준', tone: 'bg-[#FFEDD5] text-[#C2410C]' };
    case '심각':
      return { badge: '집중 관리', tone: 'bg-[#FFE4E6] text-[#B91C1C]' };
    default:
      return { badge: '미측정', tone: 'bg-slate-100 text-slate-600' };
  }
}

export const AnalysisPage: React.FC = () => {
  const { state, latestPosture, setActiveTab, startRetakeFlow } = useAppStore();
  const [subTab, setSubTab] = useState<'posture' | 'fitness'>('posture');

  const { user, fitnessResult, fitnessInput } = state;

  const myPostureScore = latestPosture?.overallScore ?? null;

  const comparisonSummary = useMemo(() => {
    if (subTab === 'posture') {
      return buildPostureComparisonSummary(myPostureScore, latestPosture?.overallStatus);
    }
    return buildFitnessComparisonSummary(fitnessResult, user);
  }, [subTab, myPostureScore, latestPosture?.overallStatus, fitnessResult, user]);

  const gaussianPaths = useMemo(
    () => buildGaussianSvgPaths(comparisonSummary.referenceScore, PILOT_CURVE_SD),
    [comparisonSummary.referenceScore]
  );

  const userDotBottomPct = useMemo(() => {
    if (!comparisonSummary.hasNumericScore || comparisonSummary.score === null) return null;
    const density = gaussianDensity(
      comparisonSummary.score,
      comparisonSummary.referenceScore,
      PILOT_CURVE_SD
    );
    // Curve max amplitude in 1000x300 viewBox is 270/300 = 90% of container height
    return Number((density * 90).toFixed(2));
  }, [
    comparisonSummary.hasNumericScore,
    comparisonSummary.score,
    comparisonSummary.referenceScore,
  ]);

  const national100Items = useMemo(() => {
    if (subTab !== 'fitness') return [];
    return buildNational100ItemComparisons(fitnessInput, user.gender, fitnessResult.source);
  }, [subTab, fitnessInput, user.gender, fitnessResult.source]);

  const itemComparisons = useMemo(() => {
    if (subTab === 'posture') {
      if (!latestPosture) return [];
      const fh = statusComparisonStyle(
        latestPosture.items.forwardHead.status,
        latestPosture.items.forwardHead.isProvisional
      );
      const rs = statusComparisonStyle(
        latestPosture.items.roundShoulder.status,
        latestPosture.items.roundShoulder.isProvisional
      );
      const ph = statusComparisonStyle(latestPosture.items.pelvisHeight.status);
      return [
        {
          label: latestPosture.items.forwardHead.name,
          badge: `${latestPosture.items.forwardHead.valueText} · ${fh.badge}`,
          tone: fh.tone,
          Icon: User,
        },
        {
          label: latestPosture.items.roundShoulder.name,
          badge: `${latestPosture.items.roundShoulder.valueText} · ${rs.badge}`,
          tone: rs.tone,
          Icon: Activity,
        },
        {
          label: '골반 좌우 기울기',
          badge: `${latestPosture.items.pelvisHeight.valueText} · ${ph.badge}`,
          tone: ph.tone,
          Icon: ShieldCheck,
        },
      ];
    }

    if (fitnessResult.source === 'survey') {
      return [
        {
          label: '평가 방식',
          badge: '간접 체력 설문',
          tone: 'bg-[#ECF7EF] text-[#286842]',
          Icon: Activity,
        },
        {
          label: '주관적 컨디션',
          badge: fitnessResult.overallStatus,
          tone:
            fitnessResult.overallStatus === '정상'
              ? 'bg-[#E3F5E9] text-[#187A43]'
              : 'bg-[#FFF7D6] text-[#B27B00]',
          Icon: ShieldCheck,
        },
      ];
    }

    return [
      {
        label: '건강체력',
        badge:
          fitnessResult.healthFitnessScore !== null
            ? `${fitnessResult.healthFitnessScore}점`
            : '미측정',
        tone:
          fitnessResult.healthFitnessScore !== null
            ? 'bg-[#E3F5E9] text-[#187A43]'
            : 'bg-slate-100 text-slate-600',
        Icon: Activity,
      },
      {
        label: '운동체력',
        badge:
          fitnessResult.athleticFitnessScore !== null
            ? `${fitnessResult.athleticFitnessScore}점`
            : '미측정',
        tone:
          fitnessResult.athleticFitnessScore !== null
            ? 'bg-[#FFF7D6] text-[#B27B00]'
            : 'bg-slate-100 text-slate-600',
        Icon: ShieldCheck,
      },
    ];
  }, [subTab, latestPosture, fitnessResult]);

  const showEmptyPosturePrompt = subTab === 'posture' && (!latestPosture || myPostureScore === null);

  return (
    <div className="flex flex-col bg-[#F4FBF6] pb-6">
      <MobileHeader
        title="나의 위치 비교"
        showBack
        onBack={() => setActiveTab('home')}
        rightSlot={<PilotCriteriaInfoButton label="기준표" />}
      />

      <div className="px-4 space-y-3.5">
        {/* Segmented Control */}
        <div className="grid grid-cols-2 p-1 rounded-full bg-[#E5F2E9] border border-[#D4E8DA]">
          <button
            type="button"
            onClick={() => setSubTab('posture')}
            className={`h-9 rounded-full text-[13px] font-bold transition ${
              subTab === 'posture'
                ? 'bg-[#1F7A4C] text-white shadow-xs'
                : 'text-[#5A7062]'
            }`}
          >
            자세
          </button>
          <button
            type="button"
            onClick={() => setSubTab('fitness')}
            className={`h-9 rounded-full text-[13px] font-bold transition ${
              subTab === 'fitness'
                ? 'bg-[#1F7A4C] text-white shadow-xs'
                : 'text-[#5A7062]'
            }`}
          >
            체력
          </button>
        </div>

        {showEmptyPosturePrompt ? (
          <div className="heori-card p-6 text-center space-y-4">
            <h2 className="text-[16px] font-extrabold text-[#1E2B22]">
              아직 측정된 자세 기록이 없어요
            </h2>
            <p className="text-[13px] text-[#5A7062] leading-relaxed">
              정면·측면 촬영을 통해 내 실측 점수를 얻으면 시범 참고 기준 대비 위치와 항목별 상태를 확인할 수 있어요.
            </p>
            <button
              type="button"
              onClick={startRetakeFlow}
              className="w-full min-h-[48px] rounded-full heori-cta text-sm font-bold inline-flex items-center justify-center gap-2"
            >
              <Camera className="w-4.5 h-4.5" />
              <span>자세 측정 시작하기</span>
            </button>
          </div>
        ) : (
          <>
            {/* Normal Distribution (Bell Curve) Position Card */}
            <div className="heori-card p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[14px] font-extrabold text-[#1E2B22]">
                  {subTab === 'posture' ? '내 자세는 어느 정도일까?' : '시범 기준 대비 체력 위치'}
                </h2>
                <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[#ECF7EF] text-[#286842] shrink-0">
                  {subTab === 'posture' ? '참고 분포' : '시범 정규분포 참고'}
                </span>
              </div>

              <div className="mt-2.5 text-center">
                <p className="text-[22px] font-extrabold text-[#1E2B22] tabular-nums leading-tight">
                  {comparisonSummary.headlineText}
                </p>
                <p className="text-[11.5px] text-[#667B6E] mt-1 tabular-nums">
                  {comparisonSummary.sublineText}
                </p>
              </div>

              {/* Unified 0..100 Normal Distribution Coordinate Frame */}
              <div className="mt-3 px-2">
                {/* Floating Bubble + Exact Pointer Triangle aligned to score% */}
                <div className="relative h-9 w-full">
                  {comparisonSummary.hasNumericScore &&
                    comparisonSummary.axisPercent !== null &&
                    comparisonSummary.bubbleCenterPercent !== null && (
                      <>
                        <div
                          style={{ left: `${comparisonSummary.bubbleCenterPercent}%` }}
                          className="absolute top-0 -translate-x-1/2 z-20 pointer-events-none"
                        >
                          <span className="inline-block whitespace-nowrap px-2.5 py-1 rounded-xl bg-[#1B7A46] text-white text-[11.5px] font-extrabold tabular-nums shadow-xs">
                            {subTab === 'posture'
                              ? `내 점수 ${comparisonSummary.score}점`
                              : `나 ${comparisonSummary.score}점`}
                          </span>
                        </div>
                        <span
                          style={{ left: `${comparisonSummary.axisPercent}%` }}
                          className="absolute bottom-0.5 -translate-x-1/2 w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-t-[6px] border-t-[#1B7A46] z-20 pointer-events-none"
                        />
                      </>
                    )}
                </div>

                {/* Responsive Gaussian Bell Curve SVG + Overlaid Crisp Markers */}
                <div className="relative h-[126px] w-full border-b border-[#DCECE1]">
                  <svg
                    viewBox="0 0 1000 300"
                    preserveAspectRatio="none"
                    className="w-full h-full block overflow-visible"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="heoriGaussianFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#65C67E" stopOpacity="0.55" />
                        <stop offset="95%" stopColor="#D7F2DF" stopOpacity="0.12" />
                      </linearGradient>
                    </defs>
                    <path d={gaussianPaths.areaPath} fill="url(#heoriGaussianFill)" />
                    <path
                      d={gaussianPaths.linePath}
                      fill="none"
                      stroke="#3DA865"
                      strokeWidth="2.4"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>

                  {/* Reference Score Vertical Dashed Line at referenceAxisPercent% */}
                  <div
                    style={{ left: `${comparisonSummary.referenceAxisPercent}%` }}
                    aria-label={
                      subTab === 'posture'
                        ? `참고 평균 ${comparisonSummary.referenceScore}점`
                        : `참고 기준 ${comparisonSummary.referenceScore}점`
                    }
                    className="absolute bottom-0 h-[90%] -translate-x-1/2 border-l-[1.5px] border-dashed border-[#2D4737]/55 pointer-events-none z-10"
                  />

                  {/* User Score Vertical Guide + Marker Dot locked on exact curve (x%, y%) */}
                  {comparisonSummary.hasNumericScore &&
                    comparisonSummary.axisPercent !== null &&
                    userDotBottomPct !== null && (
                      <>
                        <div
                          style={{
                            left: `${comparisonSummary.axisPercent}%`,
                            height: `${userDotBottomPct}%`,
                          }}
                          className="absolute bottom-0 -translate-x-1/2 border-l-[1.5px] border-dotted border-[#1B7A46]/65 pointer-events-none z-10"
                        />
                        <div
                          style={{
                            left: `${comparisonSummary.axisPercent}%`,
                            bottom: `${userDotBottomPct}%`,
                          }}
                          aria-label={`내 점수 ${comparisonSummary.score}점`}
                          className="absolute -translate-x-1/2 translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#1B7A46] border-[2.5px] border-white shadow-md z-20 pointer-events-none"
                        />
                      </>
                    )}
                </div>

                {/* Linear Score Axis Ticks (0 ~ 100) */}
                <div className="relative h-4 mt-1 text-[10.5px] text-[#607568] tabular-nums select-none">
                  <span className="absolute left-0">0</span>
                  <span className="absolute left-[25%] -translate-x-1/2">25</span>
                  <span className="absolute left-[50%] -translate-x-1/2">50</span>
                  <span className="absolute left-[75%] -translate-x-1/2">75</span>
                  <span className="absolute right-0">100</span>
                </div>

                {/* Reference Score Pill Positioned at Exact Reference X */}
                <div className="relative h-6 mt-0.5">
                  <div
                    style={{ left: `${comparisonSummary.referenceAxisPercent}%` }}
                    className="absolute top-0 -translate-x-1/2 flex flex-col items-center"
                  >
                    <span className="w-[1.5px] h-1.5 bg-[#2D4737]/70" />
                    <span className="whitespace-nowrap px-2 py-0.5 rounded-full bg-[#EFF7F1] border border-[#D3E7D9] text-[10.5px] font-bold text-[#1E2B22] tabular-nums">
                      {subTab === 'posture'
                        ? `참고 평균 ${comparisonSummary.referenceScore}점`
                        : `참고값 ${comparisonSummary.referenceScore}점`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Transparent Source Disclaimer */}
              <div className="mt-3 p-2.5 rounded-xl bg-[#FAFDFB] border border-[#E6F2EA] flex items-start gap-2">
                <Info className="w-3.5 h-3.5 text-[#5A7062] shrink-0 mt-0.5" />
                <p className="text-[11px] text-[#52685B] leading-relaxed">
                  {comparisonSummary.sourceNotice}
                </p>
              </div>
            </div>

            {/* Item-by-Item Status Card */}
            <div className="heori-card p-4 space-y-2.5">
              <div className="flex items-center justify-between mb-1">
                <h3 className="text-[14px] font-extrabold text-[#1E2B22]">항목별 상태 요약</h3>
                <span className="text-[10px] font-medium text-[#708577]">시범 기준 적용</span>
              </div>

              {itemComparisons.map(({ label, badge, tone, Icon }) => (
                <div
                  key={label}
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#FAFDFB] border border-[#EBF4EE] gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="w-4 h-4 text-[#5E7366] shrink-0" />
                    <span className="text-[13px] font-semibold text-[#1E2B22] truncate">{label}</span>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${tone}`}
                  >
                    {badge}
                  </span>
                </div>
              ))}
            </div>

            {/* National Fitness 100 Item-by-Item Reference Comparison (only when direct inputs exist) */}
            {subTab === 'fitness' && national100Items.length > 0 && (
              <div className="heori-card p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[14px] font-extrabold text-[#1E2B22]">
                    국민체력100 항목별 참고 비교
                  </h3>
                  <span className="text-[10px] font-medium text-[#708577] shrink-0">
                    20~30대 {user.gender} 참고값
                  </span>
                </div>

                {national100Items.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#FAFDFB] border border-[#EBF4EE] gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#1E2B22] truncate">
                        {item.label}
                      </p>
                      <p className="text-[11px] text-[#607568] tabular-nums">
                        내 기록 {item.measuredValue}
                        {item.unit} · 참고값 {item.referenceValue}
                        {item.unit}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
                        item.meetsReference
                          ? 'bg-[#E3F5E9] text-[#187A43]'
                          : 'bg-[#FFF7D6] text-[#B27B00]'
                      }`}
                    >
                      {item.diffText}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* Unified Character Guidance Banner */}
        <GuidanceBanner
          title={
            subTab === 'posture'
              ? '자세 정렬을 꾸준히 챙겨봐요!'
              : '꾸준히 체력을 키워봐요.'
          }
          description={
            subTab === 'posture'
              ? '맞춤 스트레칭으로 균형 잡힌 자세를 만들 수 있어요.'
              : '주 3회 루틴을 이어가면 체력이 올라가요.'
          }
        />
      </div>
    </div>
  );
};
