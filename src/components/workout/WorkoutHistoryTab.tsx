import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coffee,
} from 'lucide-react';
import { useAppStore } from '../../hooks/useAppStore';
import {
  BodyDiscomfortCountItem,
  computeCumulativeWorkoutStats,
  computeMonthlyWorkoutStats,
  computeWorkoutBehaviorAnalytics,
} from '../../services/workoutAnalyticsService';
import {
  formatSeoulDisplayDate,
  getSeoulTodayStr,
} from '../../utils/seoulTime';
import { Mascot } from '../Mascot';

const WEEKDAY_HEADERS = ['월', '화', '수', '목', '금', '토', '일'] as const;

function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1 + deltaMonths, 15));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

const BodyPainDiagram: React.FC<{ items: BodyDiscomfortCountItem[] }> = ({ items }) => {
  const countMap = new Map(items.map((item) => [item.part, item.count]));
  const getCount = (part: BodyDiscomfortCountItem['part']) => countMap.get(part) || 0;
  const getFill = (cnt: number) =>
    cnt >= 3 ? '#DC2626' : cnt === 2 ? '#EA580C' : cnt === 1 ? '#F59E0B' : '#CFE3D5';

  return (
    <div className="p-3 rounded-2xl bg-[#FAFDFB] border border-[#E2EFE6] space-y-2.5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-extrabold text-[#1E2B22]">
          신체 부위별 불편 보고 분포
        </p>
        <span className="text-[10.5px] font-bold text-[#5A7062]">자가 보고 건수</span>
      </div>

      <div className="grid grid-cols-[120px_1fr] gap-3 items-center">
        <svg
          viewBox="0 0 120 210"
          className="w-[116px] h-[200px] mx-auto"
          role="img"
          aria-label="신체 부위별 불편 보고 분포도"
        >
          {/* Head */}
          <circle cx="60" cy="22" r="14" fill="#E6F2EA" stroke="#9CC2AA" strokeWidth="1.5" />
          {/* Neck (목) */}
          <rect
            x="53"
            y="36"
            width="14"
            height="12"
            rx="4"
            fill={getFill(getCount('목'))}
          />
          {/* Shoulders (어깨) */}
          <rect
            x="28"
            y="48"
            width="64"
            height="16"
            rx="8"
            fill={getFill(getCount('어깨'))}
          />
          {/* Torso / Lower back (허리) */}
          <rect
            x="38"
            y="64"
            width="44"
            height="36"
            rx="6"
            fill={getFill(getCount('허리'))}
          />
          {/* Arms */}
          <rect x="20" y="54" width="12" height="54" rx="6" fill="#E6F2EA" />
          <rect x="88" y="54" width="12" height="54" rx="6" fill="#E6F2EA" />
          {/* Pelvis (골반) */}
          <rect
            x="36"
            y="101"
            width="48"
            height="20"
            rx="8"
            fill={getFill(getCount('골반'))}
          />
          {/* Thighs */}
          <rect x="38" y="123" width="18" height="32" rx="6" fill="#E6F2EA" />
          <rect x="64" y="123" width="18" height="32" rx="6" fill="#E6F2EA" />
          {/* Knees (무릎) */}
          <circle cx="47" cy="159" r="9" fill={getFill(getCount('무릎'))} />
          <circle cx="73" cy="159" r="9" fill={getFill(getCount('무릎'))} />
          {/* Shins */}
          <rect x="40" y="169" width="14" height="22" rx="5" fill="#E6F2EA" />
          <rect x="66" y="169" width="14" height="22" rx="5" fill="#E6F2EA" />
          {/* Ankles (발목) */}
          <rect
            x="38"
            y="192"
            width="18"
            height="10"
            rx="4"
            fill={getFill(getCount('발목'))}
          />
          <rect
            x="64"
            y="192"
            width="18"
            height="10"
            rx="4"
            fill={getFill(getCount('발목'))}
          />
        </svg>

        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
          {items.map((item) => (
            <div
              key={item.part}
              className={`px-2 py-1.5 rounded-xl border flex items-center justify-between ${
                item.count > 0
                  ? 'bg-amber-50 border-amber-200 text-amber-900 font-bold'
                  : 'bg-white border-[#E5F2EA] text-[#5A7062] font-semibold'
              }`}
            >
              <span>{item.part}</span>
              <span className="tabular-nums">{item.count}회</span>
            </div>
          ))}
        </div>
      </div>

      <p className="text-[10.5px] font-medium text-[#5A7062]">
        ※ 사용자 자가 보고 기록이며 AI 의료 진단이 아닙니다.
      </p>
    </div>
  );
};

export const WorkoutHistoryTab: React.FC = () => {
  const { state } = useAppStore();
  const todayStr = getSeoulTodayStr();
  const [yearMonth, setYearMonth] = useState<string>(() => todayStr.slice(0, 7));
  const [selectedDayStr, setSelectedDayStr] = useState<string>(() => todayStr);
  const [showDetailedCharts, setShowDetailedCharts] = useState(false);

  const cumulative = useMemo(
    () =>
      computeCumulativeWorkoutStats(
        state.workoutMissions,
        state.workoutBehaviorLogs
      ),
    [state.workoutMissions, state.workoutBehaviorLogs]
  );

  const monthly = useMemo(
    () =>
      computeMonthlyWorkoutStats(
        yearMonth,
        state.workoutMissions,
        state.workoutBehaviorLogs
      ),
    [yearMonth, state.workoutMissions, state.workoutBehaviorLogs]
  );

  const analytics = useMemo(
    () =>
      computeWorkoutBehaviorAnalytics(
        state.workoutMissions,
        state.workoutBehaviorLogs
      ),
    [state.workoutMissions, state.workoutBehaviorLogs]
  );

  const selectedDayCell = useMemo(
    () =>
      monthly.calendarDays.find(
        (d) => d.isCurrentMonth && d.dateStr === selectedDayStr
      ) || null,
    [monthly.calendarDays, selectedDayStr]
  );

  const mascotSummaryLine =
    cumulative.totalWorkoutCount === 0
      ? '첫 운동을 완료하면 여기에서 흐름을 하나씩 모아 보여드릴게요!'
      : cumulative.completedProgramCount > 0
      ? `벌써 2주 프로그램 ${cumulative.completedProgramCount}개를 완주했어요. 꾸준함이 대단해요!`
      : `지금까지 총 ${cumulative.totalWorkoutCount}회(${cumulative.totalWorkoutMinutes}분) 움직였어요!`;

  const topFrequency = analytics.frequencyByWorkout.slice(0, 3);
  const maxFreqCount = Math.max(1, ...topFrequency.map((f) => f.count));

  return (
    <div className="space-y-3.5">
      {/* 1. 누적 운동 기록 요약 카드 */}
      <div className="heori-card p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[12.5px] font-bold text-[#3B5243]">누적 약속 달성률</p>
            <p className="text-[32px] font-extrabold text-[#1F7A4C] tabular-nums leading-tight mt-0.5">
              {cumulative.cumulativeMissionAchievementPct !== null
                ? `${cumulative.cumulativeMissionAchievementPct}%`
                : '-'}
            </p>
            <p className="text-[11px] font-semibold text-[#5A7062] mt-0.5">
              종료된 2주 프로그램 {cumulative.completedProgramCount}개 기준
            </p>
          </div>

          <div className="text-right space-y-1">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#E5F6EA] text-[#1F7A4C] text-[11px] font-extrabold tabular-nums">
              총 {cumulative.totalWorkoutCount}회 운동
            </span>
            <p className="text-[12px] font-bold text-[#3B5243] tabular-nums">
              누적 {cumulative.totalWorkoutMinutes}분
            </p>
          </div>
        </div>

        <div className="p-2.5 rounded-2xl bg-[#F4FBF6] border border-[#DCEEE1] flex items-center gap-2.5">
          <Mascot size="xs" mood={cumulative.totalWorkoutCount > 0 ? 'proud' : 'curious'} />
          <p className="text-[12px] font-bold text-[#1E2B22] leading-snug break-keep">
            {mascotSummaryLine}
          </p>
        </div>
      </div>

      {/* 2. 월별 운동 달력 + 날짜별 기록 */}
      <div className="heori-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setYearMonth((ym) => shiftYearMonth(ym, -1))}
            aria-label="이전 달"
            className="w-11 h-11 rounded-full flex items-center justify-center text-[#3B5243] hover:bg-[#F0F8F2]"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h3 className="text-[16px] font-extrabold text-[#1E2B22] tabular-nums">
            {monthly.year}년 {monthly.month}월
          </h3>
          <button
            type="button"
            onClick={() => setYearMonth((ym) => shiftYearMonth(ym, 1))}
            aria-label="다음 달"
            className="w-11 h-11 rounded-full flex items-center justify-center text-[#3B5243] hover:bg-[#F0F8F2]"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Monthly KPI Row */}
        <div className="grid grid-cols-4 gap-1.5 text-center">
          <div className="p-2 rounded-xl bg-[#FAFDFB] border border-[#E2EFE6]">
            <p className="text-[10px] font-semibold text-[#5A7062]">운동 횟수</p>
            <p className="text-xs font-extrabold text-[#1E2B22] tabular-nums mt-0.5">
              {monthly.workoutCount}회
            </p>
          </div>
          <div className="p-2 rounded-xl bg-[#FAFDFB] border border-[#E2EFE6]">
            <p className="text-[10px] font-semibold text-[#5A7062]">월간 달성률</p>
            <p className="text-xs font-extrabold text-[#1F7A4C] tabular-nums mt-0.5">
              {monthly.monthlyAchievementPct !== null
                ? `${monthly.monthlyAchievementPct}%`
                : '-'}
            </p>
          </div>
          <div className="p-2 rounded-xl bg-[#FAFDFB] border border-[#E2EFE6]">
            <p className="text-[10px] font-semibold text-[#5A7062]">총 시간</p>
            <p className="text-xs font-extrabold text-[#1E2B22] tabular-nums mt-0.5">
              {monthly.totalMinutes}분
            </p>
          </div>
          <div className="p-2 rounded-xl bg-[#FAFDFB] border border-[#E2EFE6]">
            <p className="text-[10px] font-semibold text-[#5A7062]">평균 RPE</p>
            <p className="text-xs font-extrabold text-[#1E2B22] tabular-nums mt-0.5">
              {monthly.avgRpe !== null ? `${monthly.avgRpe}` : '-'}
            </p>
          </div>
        </div>

        {/* Calendar Grid */}
        <div className="space-y-1.5">
          <div className="grid grid-cols-7 gap-1 text-center text-[10.5px] font-bold text-[#6E8477]">
            {WEEKDAY_HEADERS.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {monthly.calendarDays.map((cell) => {
              if (!cell.isCurrentMonth) {
                return <div key={cell.dateStr} className="h-10" />;
              }
              const isSelected = cell.dateStr === selectedDayStr;
              let tileClass = 'bg-[#EDF5EF] text-[#5A7062] border-transparent';
              if (cell.hasCompletedWorkout) {
                tileClass = 'bg-[#1F7A4C] text-white border-[#1F7A4C]';
              } else if (cell.hasRestSession) {
                tileClass = 'bg-slate-100 text-slate-600 border-slate-200';
              }

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDayStr(cell.dateStr)}
                  aria-label={`${cell.dateStr}`}
                  className={`relative h-10 rounded-xl border flex items-center justify-center text-xs font-extrabold tabular-nums transition ${tileClass} ${
                    isSelected ? 'ring-2 ring-[#1E2B22] ring-offset-1' : ''
                  } ${cell.isToday && !isSelected ? 'ring-1 ring-[#1F7A4C]' : ''}`}
                >
                  {cell.hasCompletedWorkout ? (
                    <span className="flex items-center gap-0.5">
                      <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                      {cell.completedCount > 1 && (
                        <span className="text-[9px] font-extrabold">
                          {cell.completedCount}
                        </span>
                      )}
                    </span>
                  ) : cell.hasRestSession ? (
                    <Coffee className="w-3.5 h-3.5" />
                  ) : (
                    <span>{cell.dayNum}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-[11.5px] font-bold text-[#3B5243] tabular-nums">
          월간 운동 {monthly.workoutCount}회 · 마감된 약속 기준 달성률{' '}
          {monthly.monthlyAchievementPct !== null
            ? `${monthly.monthlyAchievementPct}%`
            : '해당 없음'}
        </p>

        {/* Selected Calendar Date Detail */}
        {selectedDayCell && (
          <div className="p-3 rounded-2xl bg-[#FAFDFB] border border-[#E2EFE6] space-y-2">
            <p className="text-xs font-extrabold text-[#1E2B22]">
              {formatSeoulDisplayDate(selectedDayCell.dateStr)} 기록
            </p>
            {selectedDayCell.logs.filter((l) => l.outcome === 'completed').length === 0 &&
            selectedDayCell.sessions.length === 0 ? (
              <p className="text-[11.5px] text-[#5A7062]">
                이 날짜에는 기록된 운동이 없어요.
              </p>
            ) : (
              <div className="space-y-1.5">
                {selectedDayCell.logs
                  .filter((l) => l.outcome === 'completed')
                  .map((log) => (
                    <div
                      key={log.id}
                      className="p-2.5 rounded-xl bg-white border border-[#DCEEE1] text-xs space-y-0.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-[#1E2B22]">
                          {log.isExtraWorkout ? '[추가] ' : ''}
                          {log.actualWorkoutTitle || '운동'}
                        </span>
                        <span className="font-bold text-[#1F7A4C] tabular-nums">
                          {log.actualDurationMin ?? 30}분
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5A7062]">
                        {typeof log.rpe === 'number' ? `RPE ${log.rpe}/10` : 'RPE 미입력'}
                        {log.enjoymentRating ? ` · ${log.enjoymentRating}` : ''}
                        {log.discomfortAreas && log.discomfortAreas.length > 0
                          ? ` · 불편(${log.discomfortAreas.join(', ')})`
                          : ''}
                      </p>
                    </div>
                  ))}
                {selectedDayCell.hasRestSession && (
                  <p className="text-[11px] font-semibold text-slate-600">
                    • 이날은 휴식(쉬어가기)을 선택했어요.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. 운동 패턴 분석 (목업 바 + 상세 그래프 펼침) */}
      <div className="heori-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[16px] font-extrabold text-[#1E2B22]">운동 패턴 분석</h3>
          <span className="text-[11px] font-bold text-[#5A7062] tabular-nums">
            완료 리뷰 {analytics.totalCompletedLogs}건
          </span>
        </div>

        {topFrequency.length > 0 ? (
          <div className="space-y-2.5">
            {topFrequency.map((item) => {
              const pct = Math.max(12, Math.round((item.count / maxFreqCount) * 100));
              return (
                <div key={item.workoutTitle} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold text-[#1E2B22]">
                    <span>{item.workoutTitle}</span>
                    <span className="text-[#1F7A4C] tabular-nums">
                      {item.count}회 · {item.totalMinutes}분
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[#E5F2E9] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#1F7A4C]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[#5A7062]">
            아직 완료된 운동 기록이 없어 빈도 그래프가 비어 있어요.
          </p>
        )}

        <button
          type="button"
          onClick={() => setShowDetailedCharts((v) => !v)}
          className="w-full min-h-[44px] rounded-xl bg-[#F4FBF6] border border-[#DCEEE1] px-3 text-xs font-extrabold text-[#1F7A4C] flex items-center justify-between"
        >
          <span>행동 데이터 상세 그래프 보기</span>
          {showDetailedCharts ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>

        {showDetailedCharts && (
          <div className="space-y-3.5 pt-1">
            {/* (a) 종목별 운동 빈도 가로 막대그래프 */}
            {analytics.frequencyByWorkout.length > 0 && (
              <div className="p-3 rounded-2xl bg-[#FAFDFB] border border-[#E2EFE6] space-y-2">
                <p className="text-xs font-extrabold text-[#1E2B22]">
                  종목별 운동 빈도
                </p>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={analytics.frequencyByWorkout}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5F2EA" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                      <YAxis
                        type="category"
                        dataKey="workoutTitle"
                        width={85}
                        tick={{ fontSize: 10, fill: '#1E2B22' }}
                      />
                      <Tooltip />
                      <Bar dataKey="count" name="운동 횟수" fill="#1F7A4C" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* (b) 주간 운동 시간 추이 막대그래프 */}
            {analytics.weeklyDurationTrend.length > 0 && (
              <div className="p-3 rounded-2xl bg-[#FAFDFB] border border-[#E2EFE6] space-y-2">
                <p className="text-xs font-extrabold text-[#1E2B22]">
                  주간 운동 시간 추이 (분)
                </p>
                <div className="h-40 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={analytics.weeklyDurationTrend}
                      margin={{ top: 4, right: 8, left: -16, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5F2EA" />
                      <XAxis dataKey="weekLabel" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="minutes" name="운동 시간(분)" fill="#2E8B57" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* (c) 운동 강도(RPE) 변화 선그래프 */}
            {analytics.rpeTrend.length > 0 && (
              <div className="p-3 rounded-2xl bg-[#FAFDFB] border border-[#E2EFE6] space-y-2">
                <p className="text-xs font-extrabold text-[#1E2B22]">
                  운동 강도(RPE) 변화 추이
                </p>
                <div className="h-40 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={analytics.rpeTrend}
                      margin={{ top: 8, right: 12, left: -18, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5F2EA" />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                      <YAxis domain={[0, 10]} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="rpe"
                        name="RPE"
                        stroke="#1F7A4C"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#1F7A4C' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* (d) 운동별 만족도 비교 & 체감 상대 강도 비율 */}
            {(analytics.satisfactionByWorkout.length > 0 ||
              analytics.relativeIntensityBreakdown.some((r) => r.count > 0)) && (
              <div className="p-3 rounded-2xl bg-[#FAFDFB] border border-[#E2EFE6] space-y-3">
                {analytics.satisfactionByWorkout.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-extrabold text-[#1E2B22]">
                      운동별 평균 만족도 (5점 만점)
                    </p>
                    {analytics.satisfactionByWorkout.map((s) => (
                      <div key={s.workoutTitle} className="space-y-0.5">
                        <div className="flex justify-between text-[11px] font-bold">
                          <span>{s.workoutTitle}</span>
                          <span className="text-[#1F7A4C] tabular-nums">
                            {s.avgSatisfaction}점 ({s.count}회)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[#E5F2E9]">
                          <div
                            className="h-full rounded-full bg-[#1F7A4C]"
                            style={{ width: `${Math.round((s.avgSatisfaction / 5) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {analytics.relativeIntensityBreakdown.some((r) => r.count > 0) && (
                  <div className="space-y-1.5 pt-2 border-t border-[#E6F2EA]">
                    <p className="text-xs font-extrabold text-[#1E2B22]">
                      체감 상대 강도 비율
                    </p>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                      {analytics.relativeIntensityBreakdown.map((item) => (
                        <div
                          key={item.label}
                          className="p-2 rounded-xl bg-white border border-[#DCEEE1] flex items-center justify-between"
                        >
                          <span className="truncate font-semibold text-[#3B5243]">
                            {item.label}
                          </span>
                          <span className="font-extrabold text-[#1F7A4C] tabular-nums shrink-0 ml-1">
                            {item.pct}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* (e) 신체 부위별 불편도 분포 SVG 바디맵 */}
            <BodyPainDiagram items={analytics.bodyDiscomfortCounts} />

            {/* (f) 선호 운동 & 요일·시간대별 완료율 */}
            <div className="p-3 rounded-2xl bg-[#FAFDFB] border border-[#E2EFE6] space-y-2.5">
              <p className="text-xs font-extrabold text-[#1E2B22]">
                선호 운동 & 요일/시간대별 완료율
              </p>

              {analytics.preferredWorkouts.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {analytics.preferredWorkouts.map((w, i) => (
                    <span
                      key={w.workoutTitle}
                      className="px-2.5 py-1 rounded-full bg-[#E5F6EA] text-[#1F7A4C] text-[11px] font-extrabold"
                    >
                      {i + 1}. {w.workoutTitle}
                      {w.avgSatisfaction !== null ? ` (${w.avgSatisfaction}점)` : ''}
                    </span>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-7 gap-1 text-center pt-1">
                {analytics.weekdayCompletionRates.map((wd) => (
                  <div
                    key={wd.label}
                    className="p-1.5 rounded-lg bg-white border border-[#E5F2EA]"
                  >
                    <p className="text-[10px] font-bold text-[#5A7062]">{wd.label}</p>
                    <p className="text-[11px] font-extrabold text-[#1F7A4C] tabular-nums mt-0.5">
                      {wd.total > 0 ? `${wd.ratePct}%` : '-'}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {analytics.timeSlotCompletionRates.map((slot) => (
                  <div
                    key={slot.label}
                    className="p-2 rounded-xl bg-white border border-[#E5F2EA] flex items-center justify-between"
                  >
                    <span className="font-semibold text-[#3B5243]">{slot.label}</span>
                    <span className="font-extrabold text-[#1F7A4C] tabular-nums">
                      {slot.total > 0 ? `${slot.ratePct}%` : '-'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
