import React from 'react';
import { AlignmentBalanceItem } from '../utils/postureMetrics';
import { StatusBadge } from './CommonUI';

interface MuscleBalanceCardProps {
  items: AlignmentBalanceItem[];
}

export const MuscleBalanceCard: React.FC<MuscleBalanceCardProps> = ({ items }) => {
  return (
    <section className="heori-card p-4 space-y-3" aria-label="신체 정렬 균형 변화">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold text-[#1E2B22]">신체 정렬 균형 변화</h3>
          <p className="text-[12px] text-[#5E7366] mt-0.5">
            실측 각도·편차 수치와 이전 측정 대비 변화를 확인해요
          </p>
        </div>
      </div>

      <div className="divide-y divide-[#EDF5EF]">
        {items.map((item) => {
          const changeColor =
            item.changeTone === 'improved'
              ? 'text-[#187A43] bg-[#EAF7EE]'
              : item.changeTone === 'worsened'
              ? 'text-[#C2410C] bg-[#FFF2E8]'
              : 'text-[#5E7366] bg-[#F2F6F3]';

          return (
            <div
              key={item.id}
              className="py-2.5 first:pt-1 last:pb-1 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[13px] font-semibold text-[#1E2B22] truncate">
                  {item.label}
                </span>
                <StatusBadge status={item.status} />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[14px] font-extrabold text-[#1E2B22] tabular-nums">
                  {item.currentText}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${changeColor}`}
                >
                  {item.changeText}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
