import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { AllPostureMetricId, PostureAnalysisRecord } from '../types';
import { buildViewMetrics, DetailedBodyMetric } from '../utils/postureMetrics';
import { StatusBadge } from './CommonUI';

interface PostureMetricListProps {
  record: PostureAnalysisRecord;
  previousRecord: PostureAnalysisRecord | null;
  dateLabel: string;
  defaultView?: 'front' | 'side' | 'all';
  onSelectMetric?: (metricId: AllPostureMetricId) => void;
}

export const PostureMetricList: React.FC<PostureMetricListProps> = ({
  record,
  previousRecord,
  dateLabel,
  defaultView = 'front',
  onSelectMetric,
}) => {
  const [view, setView] = useState<'front' | 'side' | 'all'>(defaultView);
  const frontMetrics = buildViewMetrics(record, previousRecord, 'front');
  const sideMetrics = buildViewMetrics(record, previousRecord, 'side');

  const renderMetricGrid = (metrics: DetailedBodyMetric[]) => (
    <div className="grid grid-cols-2 gap-2.5">
      {metrics.map((row) => {
        const deltaColor =
          row.deltaTone === 'improved'
            ? 'text-[#187A43]'
            : row.deltaTone === 'worsened'
            ? 'text-[#C2410C]'
            : 'text-[#6E8275]';

        return (
          <button
            key={row.id}
            type="button"
            onClick={() => onSelectMetric?.(row.id)}
            className="p-3 rounded-2xl bg-[#FAFDFB] border border-[#E6F2EA] hover:border-[#B6DEC3] flex flex-col justify-between gap-2 text-left transition"
          >
            <div className="flex items-start justify-between gap-1.5 w-full">
              <div className="min-w-0">
                <span className="text-[12.5px] font-semibold text-[#2E4236] leading-snug block">
                  {row.label}
                </span>
                <span className="text-[10px] font-medium text-[#6C8275] block mt-0.5">
                  {row.methodLabel} · {row.helperNote}
                </span>
                {(row.isAiEstimated || row.recheckRequired) && (
                  <span
                    className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[9.5px] font-bold border ${
                      row.isAiEstimated
                        ? 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {row.isAiEstimated ? 'AI 추정' : '재측정 필요'}
                  </span>
                )}
              </div>
              <StatusBadge status={row.status} provisional={Boolean(row.isAiEstimated)} />
            </div>

            <div className="flex items-baseline justify-between gap-1.5 pt-0.5 w-full">
              <span className="text-[16px] font-extrabold text-[#1E2B22] tabular-nums leading-none">
                {row.valueText}
              </span>
              <span className={`text-[11px] font-semibold tabular-nums shrink-0 flex items-center gap-0.5 ${deltaColor}`}>
                <span>{row.deltaText}</span>
                {onSelectMetric && <ChevronRight className="w-3 h-3 text-[#8AA093]" />}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );

  return (
    <section className="heori-card p-4 space-y-3" aria-label="정면·측면 정량 지표 요약">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold text-[#1E2B22]">정면·측면 지표 요약</h3>
          <p className="text-[12px] text-[#5E7366] mt-0.5">
            항목을 누르면 기준선과 상세 해석을 볼 수 있어요
          </p>
        </div>
        <span className="text-[12px] font-medium text-[#5E7366] tabular-nums shrink-0">
          {dateLabel} 기준
        </span>
      </div>

      {/* View Switcher */}
      <div className="grid grid-cols-3 p-1 rounded-full bg-[#E9F5EC] border border-[#D4E8DA]">
        <button
          type="button"
          onClick={() => setView('all')}
          className={`min-h-[34px] rounded-full text-[12px] font-bold transition ${
            view === 'all'
              ? 'bg-[#1F7A4C] text-white shadow-xs'
              : 'text-[#546B5D]'
          }`}
        >
          전체 11항목
        </button>
        <button
          type="button"
          onClick={() => setView('front')}
          className={`min-h-[34px] rounded-full text-[12px] font-bold transition ${
            view === 'front'
              ? 'bg-[#1F7A4C] text-white shadow-xs'
              : 'text-[#546B5D]'
          }`}
        >
          정면 5항목
        </button>
        <button
          type="button"
          onClick={() => setView('side')}
          className={`min-h-[34px] rounded-full text-[12px] font-bold transition ${
            view === 'side'
              ? 'bg-[#1F7A4C] text-white shadow-xs'
              : 'text-[#546B5D]'
          }`}
        >
          측면 6항목
        </button>
      </div>

      {view === 'all' ? (
        <div className="space-y-3.5">
          <div className="space-y-2">
            <p className="text-[12px] font-bold text-[#2F4B3A] px-0.5">정면 자세 분석 (5항목)</p>
            {renderMetricGrid(frontMetrics)}
          </div>
          <div className="space-y-2">
            <p className="text-[12px] font-bold text-[#2F4B3A] px-0.5">측면 자세 분석 (6항목)</p>
            {renderMetricGrid(sideMetrics)}
          </div>
        </div>
      ) : (
        renderMetricGrid(view === 'front' ? frontMetrics : sideMetrics)
      )}
    </section>
  );
};
