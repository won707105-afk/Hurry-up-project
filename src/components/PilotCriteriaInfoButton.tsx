import React, { useState } from 'react';
import { Info, X } from 'lucide-react';
import {
  FRONT_CRITERIA_SPECS,
  FRONT_METRIC_ORDER,
  PILOT_CRITERIA_DISCLAIMER,
  PILOT_CRITERIA_SUBNOTE,
  SIDE_CRITERIA_SPECS,
  SIDE_METRIC_ORDER,
} from '../config/postureCriteria';

interface PilotCriteriaInfoButtonProps {
  label?: string;
  compact?: boolean;
  className?: string;
}

export const PilotCriteriaInfoButton: React.FC<PilotCriteriaInfoButtonProps> = ({
  label = '평가 기준',
  compact = true,
  className = '',
}) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        aria-label="자세 평가 기준표 보기"
        className={`inline-flex items-center justify-center gap-1 rounded-full bg-[#EDF8F1] border border-[#CBE6D4] text-[#1F7A4C] hover:bg-[#E1F3E7] transition shrink-0 ${
          compact ? 'px-2 py-1 text-[11px] font-bold min-h-[28px]' : 'px-3 py-1.5 text-xs font-bold min-h-[34px]'
        } ${className}`}
      >
        <Info className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center"
          onClick={() => setOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[390px] max-h-[86dvh] bg-white rounded-t-3xl sm:rounded-3xl p-5 overflow-y-auto shadow-2xl border border-[#DCEDE1] space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-extrabold text-[#1E2B22]">
                  20~30대 시범 자세 평가 기준표
                </h3>
                <p className="text-[11px] text-[#5E7366] mt-0.5">
                  MediaPipe 관절점 기반 · CVA/FSA는 추가 기준점 실측
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="닫기"
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Front Criteria Table (5 metrics) */}
            <div className="space-y-1.5">
              <p className="text-xs font-extrabold text-[#1E2B22]">정면 자세 평가 기준 (5항목)</p>
              <div className="rounded-xl border border-[#E2EFE6] overflow-hidden text-[10.5px] tabular-nums">
                <div className="grid grid-cols-5 bg-[#F2FBF4] font-bold text-[#1E2B22] px-2 py-1.5">
                  <span>항목</span>
                  <span className="text-[#187A43]">정상</span>
                  <span className="text-[#A87100]">주의</span>
                  <span className="text-[#C2410C]">위험</span>
                  <span className="text-[#B91C1C]">심각</span>
                </div>
                <div className="divide-y divide-[#EDF5EF] bg-white">
                  {FRONT_METRIC_ORDER.map((id) => {
                    const spec = FRONT_CRITERIA_SPECS[id];
                    return (
                      <div key={id} className="grid grid-cols-5 px-2 py-1.5 items-center gap-0.5">
                        <span className="font-semibold text-[#1E2B22] leading-tight">
                          {spec.name}
                        </span>
                        <span>{spec.thresholds.normal}</span>
                        <span>{spec.thresholds.caution}</span>
                        <span>{spec.thresholds.risk}</span>
                        <span>{spec.thresholds.severe}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Side Criteria Table (6 metrics) */}
            <div className="space-y-1.5">
              <p className="text-xs font-extrabold text-[#1E2B22]">측면 자세 평가 기준 (6항목)</p>
              <div className="rounded-xl border border-[#E2EFE6] overflow-hidden text-[10.5px] tabular-nums">
                <div className="grid grid-cols-5 bg-[#F2FBF4] font-bold text-[#1E2B22] px-2 py-1.5">
                  <span>항목</span>
                  <span className="text-[#187A43]">정상</span>
                  <span className="text-[#A87100]">주의</span>
                  <span className="text-[#C2410C]">위험</span>
                  <span className="text-[#B91C1C]">심각</span>
                </div>
                <div className="divide-y divide-[#EDF5EF] bg-white">
                  {SIDE_METRIC_ORDER.map((id) => {
                    const spec = SIDE_CRITERIA_SPECS[id];
                    return (
                      <div key={id} className="grid grid-cols-5 px-2 py-1.5 items-center gap-0.5">
                        <span className="font-semibold text-[#1E2B22] leading-tight">
                          {spec.name}
                        </span>
                        <span>{spec.thresholds.normal}</span>
                        <span>{spec.thresholds.caution}</span>
                        <span>{spec.thresholds.risk}</span>
                        <span>{spec.thresholds.severe}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#FAFDFB] border border-[#E6F2EA] text-[11px] text-[#4C6254] space-y-1 leading-relaxed">
              <p className="font-semibold text-[#1E2B22]">※ {PILOT_CRITERIA_DISCLAIMER}</p>
              <p>※ {PILOT_CRITERIA_SUBNOTE}</p>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
