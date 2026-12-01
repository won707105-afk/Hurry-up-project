import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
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

  useEffect(() => {
    if (!open) return;

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const modalContent =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[120] bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
            onClick={() => setOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pilot-criteria-modal-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[440px] max-h-[85dvh] bg-white rounded-3xl shadow-2xl border border-[#DCEDE1] flex flex-col overflow-hidden"
            >
              {/* Fixed Modal Header (always visible while scrolling) */}
              <div className="shrink-0 px-5 pt-4 pb-3.5 border-b border-[#E7F2EA] bg-white flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3
                    id="pilot-criteria-modal-title"
                    className="text-[16px] font-extrabold text-[#1E2B22] leading-snug"
                  >
                    20~30대 시범 자세 평가 기준표
                  </h3>
                  <p className="text-[11px] text-[#5E7366] mt-0.5 leading-snug">
                    MediaPipe 관절점 기반 · CVA/FSA는 추가 기준점 실측
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="기준표 닫기"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[#455B4D] bg-[#F2F8F4] hover:bg-[#E3F1E8] transition shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Criteria Body */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
                {/* Front Criteria Table (5 metrics) */}
                <div className="space-y-1.5">
                  <p className="text-xs font-extrabold text-[#1E2B22]">
                    정면 자세 평가 기준 (5항목)
                  </p>
                  <div className="rounded-xl border border-[#E2EFE6] overflow-hidden text-[10.5px] sm:text-[11px] tabular-nums">
                    <div className="grid grid-cols-[1.2fr_repeat(4,minmax(0,1fr))] bg-[#F2FBF4] font-bold text-[#1E2B22] px-2.5 py-2 gap-1">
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
                          <div
                            key={id}
                            className="grid grid-cols-[1.2fr_repeat(4,minmax(0,1fr))] px-2.5 py-2 items-center gap-1"
                          >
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
                  <p className="text-xs font-extrabold text-[#1E2B22]">
                    측면 자세 평가 기준 (6항목)
                  </p>
                  <div className="rounded-xl border border-[#E2EFE6] overflow-hidden text-[10.5px] sm:text-[11px] tabular-nums">
                    <div className="grid grid-cols-[1.2fr_repeat(4,minmax(0,1fr))] bg-[#F2FBF4] font-bold text-[#1E2B22] px-2.5 py-2 gap-1">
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
                          <div
                            key={id}
                            className="grid grid-cols-[1.2fr_repeat(4,minmax(0,1fr))] px-2.5 py-2 items-center gap-1"
                          >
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

              {/* Fixed Modal Footer */}
              <div className="shrink-0 px-5 pt-3 pb-4 border-t border-[#E7F2EA] bg-white">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="w-full min-h-[44px] rounded-full heori-cta text-[14px] font-bold"
                >
                  닫기
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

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
          compact
            ? 'px-2 py-1 text-[11px] font-bold min-h-[28px]'
            : 'px-3 py-1.5 text-xs font-bold min-h-[34px]'
        } ${className}`}
      >
        <Info className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </button>

      {modalContent}
    </>
  );
};
