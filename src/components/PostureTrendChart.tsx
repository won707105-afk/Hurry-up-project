import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import {
  FRONT_CRITERIA_SPECS,
  FRONT_METRIC_ORDER,
  isHigherBetterMetric,
  SIDE_CRITERIA_SPECS,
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
  SideMetricId,
} from '../types';

interface PostureTrendChartProps {
  records: PostureAnalysisRecord[];
  selectedRecordId: string;
  onSelectDate: (recordId: string) => void;
}

type TrendMetricKey = 'overall' | AllPostureMetricId;

const TREND_OPTIONS: { id: TrendMetricKey; label: string; unit: string }[] = [
  { id: 'overall', label: '종합 점수', unit: '점' },
  ...FRONT_METRIC_ORDER.map((id) => ({
    id,
    label: FRONT_CRITERIA_SPECS[id].tabLabel === '머리' || FRONT_CRITERIA_SPECS[id].tabLabel === '무릎'
      ? `정면 ${FRONT_CRITERIA_SPECS[id].tabLabel}`
      : FRONT_CRITERIA_SPECS[id].name.replace(' 좌우 기울기', ''),
    unit: FRONT_CRITERIA_SPECS[id].unit,
  })),
  ...SIDE_METRIC_ORDER.map((id) => ({
    id,
    label: SIDE_CRITERIA_SPECS[id].tabLabel === '몸통'
      ? '측면 몸통'
      : SIDE_CRITERIA_SPECS[id].tabLabel === '무릎'
      ? '측면 무릎'
      : SIDE_CRITERIA_SPECS[id].tabLabel,
    unit: SIDE_CRITERIA_SPECS[id].unit,
  })),
];

export const PostureTrendChart: React.FC<PostureTrendChartProps> = ({
  records,
  selectedRecordId,
  onSelectDate,
}) => {
  const [selectedMetric, setSelectedMetric] = useState<TrendMetricKey>('overall');

  const activeOption =
    TREND_OPTIONS.find((o) => o.id === selectedMetric) ?? TREND_OPTIONS[0];

  const hasDuplicateDates = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of records) {
      counts.set(r.dateLabel, (counts.get(r.dateLabel) || 0) + 1);
    }
    return Array.from(counts.values()).some((c) => c > 1);
  }, [records]);

  const getMetricNumericValue = (
    rec: PostureAnalysisRecord,
    metric: TrendMetricKey
  ): number | null => {
    if (metric === 'overall') return rec.overallScore;
    if ((FRONT_METRIC_ORDER as string[]).includes(metric)) {
      return extractFrontMetricsMap(rec)[metric as FrontMetricId].value;
    }
    return extractSideMetricsMap(rec)[metric as SideMetricId].value;
  };

  // Show recent 4~6 measurable records in chronological order, skipping nulls cleanly
  const recentMeasurable = useMemo(() => {
    const valid = records.filter((r) => getMetricNumericValue(r, selectedMetric) !== null);
    if (valid.length <= 6) return valid;

    const tail = valid.slice(-6);
    if (tail.some((r) => r.id === selectedRecordId)) {
      return tail;
    }
    const selectedItem = valid.find((r) => r.id === selectedRecordId);
    if (!selectedItem) return tail;
    return [selectedItem, ...valid.slice(-5)].sort((a, b) => a.timestamp - b.timestamp);
  }, [records, selectedRecordId, selectedMetric]);

  const chartData = useMemo(
    () =>
      recentMeasurable.map((rec) => {
        const val = getMetricNumericValue(rec, selectedMetric) as number;
        const axisDate =
          hasDuplicateDates && rec.timeLabel
            ? `${rec.dateLabel} ${rec.timeLabel}`
            : rec.dateLabel;
        return {
          id: rec.id,
          date: axisDate,
          score: val,
        };
      }),
    [recentMeasurable, selectedMetric, hasDuplicateDates]
  );

  const yDomain = useMemo<[number, number]>(() => {
    if (selectedMetric === 'overall') return [30, 100];
    if (chartData.length === 0) return [0, 30];
    const vals = chartData.map((d) => d.score);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const pad = Math.max(2, Math.round((max - min) * 0.25));
    return [Math.max(0, Math.floor(min - pad)), Math.ceil(max + pad)];
  }, [chartData, selectedMetric]);

  const selectedRec = records.find((r) => r.id === selectedRecordId);

  const trendSummary = useMemo(() => {
    if (chartData.length < 2) {
      return `${activeOption.label} 항목의 비교 가능한 기록이 2회 미만이에요. 측정이 쌓이면 변화 그래프가 표시돼요.`;
    }
    const first = chartData[0];
    const last = chartData[chartData.length - 1];
    const netDiff = Number((last.score - first.score).toFixed(1));
    const absStr = Math.abs(netDiff).toFixed(1).replace(/\.0$/, '');

    if (selectedMetric === 'overall') {
      if (netDiff >= 3) {
        return `최근 ${chartData.length}회 측정 동안 자세 점수가 ${absStr}점 개선되고 있어요.`;
      }
      if (netDiff <= -3) {
        return `최근 측정 점수가 ${absStr}점 낮아져 집중 교정 운동을 추천해요.`;
      }
      return `최근 ${chartData.length}회 측정 동안 자세 점수가 비슷한 범위에서 유지되고 있어요.`;
    }

    const higherBetter = isHigherBetterMetric(selectedMetric);
    if (Math.abs(netDiff) < 0.3) {
      return `최근 ${chartData.length}회 동안 ${activeOption.label} 수치가 비슷한 범위에서 유지되고 있어요.`;
    }
    const improved = higherBetter ? netDiff > 0 : netDiff < 0;
    return improved
      ? `최근 ${chartData.length}회 동안 ${activeOption.label} 수치가 ${absStr}${activeOption.unit} 개선 방향을 보이고 있어요.`
      : `최근 ${chartData.length}회 동안 ${activeOption.label} 편차가 ${absStr}${activeOption.unit} 변해 꾸준한 스트레칭이 도움이 돼요.`;
  }, [chartData, activeOption, selectedMetric]);

  return (
    <section className="heori-card p-4 space-y-2.5" aria-label="자세 지표 변화 추이">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[15px] font-bold text-[#1E2B22]">자세 지표 변화</h3>
        {selectedRec && (
          <span className="text-[12px] font-medium text-[#5E7366] tabular-nums">
            선택: {selectedRec.dateLabel}
            {selectedRec.timeLabel ? ` ${selectedRec.timeLabel}` : ''}
          </span>
        )}
      </div>

      {/* Scrollable Metric Selector Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {TREND_OPTIONS.map((opt) => {
          const active = selectedMetric === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSelectedMetric(opt.id)}
              className={`min-h-[32px] px-3 rounded-full text-[11.5px] font-bold whitespace-nowrap shrink-0 border transition ${
                active
                  ? 'bg-[#1F7A4C] text-white border-[#1F7A4C]'
                  : 'bg-[#FAFDFB] text-[#4C6456] border-[#DCECE1] hover:border-[#9FD3B1]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {chartData.length < 2 ? (
        <div className="rounded-2xl bg-[#F7FCF8] border border-[#E5F2E9] py-7 px-4 text-center space-y-1.5">
          {chartData.length === 1 && (
            <p className="text-[22px] font-extrabold text-[#1F7A4C] tabular-nums">
              {chartData[0].score}
              <span className="text-[14px] font-bold ml-0.5">{activeOption.unit}</span>
            </p>
          )}
          <p className="text-[13px] font-semibold text-[#1E2B22]">
            {chartData.length === 1
              ? '첫 번째 실측 값이 기록되었어요'
              : '해당 항목의 측정 기록이 아직 부족해요'}
          </p>
          <p className="text-[12px] text-[#64796C]">
            2회 이상 실측되면 날짜별 {activeOption.label} 추이를 확인할 수 있어요.
          </p>
        </div>
      ) : (
        <div className="h-[168px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={chartData}
              margin={{ top: 24, right: 20, left: 20, bottom: 4 }}
            >
              <defs>
                <linearGradient id="postureScoreTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22A058" stopOpacity={0.26} />
                  <stop offset="95%" stopColor="#22A058" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E8F3EB" />
              <XAxis
                dataKey="date"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 10.5, fill: '#5F7467', fontWeight: 600 }}
              />
              <YAxis hide domain={yDomain} />
              <Area
                type="monotone"
                dataKey="score"
                stroke="#1F7A4C"
                strokeWidth={2.5}
                fill="url(#postureScoreTrendFill)"
                isAnimationActive={false}
                dot={(dotProps) => {
                  const { cx, cy, payload } = dotProps;
                  if (typeof cx !== 'number' || typeof cy !== 'number') return <g />;
                  const isSelected = payload?.id === selectedRecordId;
                  return (
                    <g
                      key={payload?.id ?? `${cx}-${cy}`}
                      onClick={() => payload?.id && onSelectDate(payload.id)}
                      className="cursor-pointer"
                    >
                      {isSelected && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={10}
                          fill="#1F7A4C"
                          fillOpacity={0.18}
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isSelected ? 6 : 4}
                        fill={isSelected ? '#1F7A4C' : '#7BC995'}
                        stroke="#FFFFFF"
                        strokeWidth={isSelected ? 2.5 : 2}
                      />
                    </g>
                  );
                }}
              >
                <LabelList
                  dataKey="score"
                  position="top"
                  offset={10}
                  formatter={(v: unknown) => `${v}${activeOption.unit}`}
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    fill: '#1F7A4C',
                  }}
                />
              </Area>
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      <p className="text-[12.5px] text-[#455C4E] bg-[#F2FAF4] px-3.5 py-2.5 rounded-xl leading-relaxed">
        {trendSummary}
      </p>
    </section>
  );
};
