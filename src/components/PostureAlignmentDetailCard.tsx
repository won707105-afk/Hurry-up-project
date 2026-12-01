import React from 'react';
import { ChevronRight } from 'lucide-react';
import { AllPostureMetricId } from '../types';
import { DetailedAlignmentItem } from '../utils/postureMetrics';
import { StatusBadge } from './CommonUI';

interface PostureAlignmentDetailCardProps {
  items: DetailedAlignmentItem[];
  onOpenDetailModal: (metricId?: AllPostureMetricId) => void;
}

export const PostureAlignmentDetailCard: React.FC<PostureAlignmentDetailCardProps> = ({
  items,
  onOpenDetailModal,
}) => {
  return (
    <section className="heori-card p-4 space-y-3" aria-label="상세 신체 정렬 보기">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold text-[#1E2B22]">상세 신체 정렬</h3>
          <p className="text-[12px] text-[#5E7366] mt-0.5">
            정면·측면 각 부위별 정량 수치와 해석을 확인해요
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenDetailModal('headTilt')}
          className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#EDF8F1] text-[12px] font-semibold text-[#1F7A4C] inline-flex items-center gap-0.5 shrink-0 hover:bg-[#E1F4E8] transition"
        >
          <span>문제 부위 상세</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="divide-y divide-[#EDF5EF]">
        {items.map((item) => {
          const barGradient =
            item.status === '정상'
              ? 'from-[#5EC47D] to-[#1F7A4C]'
              : item.status === '주의'
              ? 'from-[#F4C84D] to-[#DFA000]'
              : item.status === '위험'
              ? 'from-[#FB923C] to-[#EA580C]'
              : item.status === '심각'
              ? 'from-[#F87171] to-[#DC2626]'
              : 'from-[#CBD5E1] to-[#94A3B8]';

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpenDetailModal(item.metricId)}
              className="w-full text-left py-3 first:pt-1 last:pb-1 space-y-1.5 hover:bg-[#FAFDFB] rounded-lg transition"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[13.5px] font-semibold text-[#1E2B22] truncate">
                    {item.label}
                  </span>
                  {item.isAiEstimated && (
                    <span className="px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D] text-[9.5px] font-bold shrink-0">
                      AI 추정
                    </span>
                  )}
                  <StatusBadge status={item.status} provisional={Boolean(item.isAiEstimated)} />
                </div>
                <span className="text-[13px] font-extrabold text-[#3D5748] tabular-nums shrink-0 flex items-center gap-0.5">
                  <span>{item.valueText}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#8CA194]" />
                </span>
              </div>

              <div className="h-1.5 w-full rounded-full bg-[#E8EFEA] overflow-hidden">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${barGradient} transition-all duration-300`}
                  style={{ width: `${item.score}%` }}
                />
              </div>

              <p className="text-[12px] text-[#566C5F] leading-relaxed">
                {item.interpretation}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
};
