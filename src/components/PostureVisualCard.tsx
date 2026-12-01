import React, { useMemo, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { FRONT_METRIC_ORDER, SIDE_METRIC_ORDER } from '../config/postureCriteria';
import {
  extractFrontMetricsMap,
  extractSideMetricsMap,
} from '../services/poseAnalysisService';
import { AllPostureMetricId, PostureAnalysisRecord } from '../types';
import { getStatusStyles } from '../utils/calculations';
import { StatusBadge } from './CommonUI';
import { PosturePhotoViewer } from './PosturePhotoViewer';

interface PostureVisualCardProps {
  record: PostureAnalysisRecord;
  onSelectMetric?: (metricId: AllPostureMetricId) => void;
}

export const PostureVisualCard: React.FC<PostureVisualCardProps> = ({
  record,
  onSelectMetric,
}) => {
  const [activeMetric, setActiveMetric] = useState<AllPostureMetricId | undefined>(undefined);
  const [viewFilter, setViewFilter] = useState<'front' | 'side'>('front');
  const [showOverlay, setShowOverlay] = useState(true);

  const frontMap = useMemo(() => extractFrontMetricsMap(record), [record]);
  const sideMap = useMemo(() => extractSideMetricsMap(record), [record]);

  const callouts = useMemo(() => {
    if (viewFilter === 'front') {
      return FRONT_METRIC_ORDER.map((id) => frontMap[id]);
    }
    return SIDE_METRIC_ORDER.map((id) => sideMap[id]);
  }, [viewFilter, frontMap, sideMap]);

  const highlightedCallout =
    callouts.find((c) => c.id === activeMetric) ?? callouts[0];

  return (
    <section className="heori-card p-4 space-y-3" aria-label="실제 사진 기반 자세 시각화">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold text-[#1E2B22]">촬영 사진 기반 자세 분석</h3>
          <p className="text-[12px] text-[#5E7366] mt-0.5">
            정면·측면 사진 위 기준선과 11개 관절 지표를 확인하세요
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowOverlay((v) => !v)}
          className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#F2FAF4] border border-[#D4E9DA] text-[11.5px] font-semibold text-[#1F7A4C] inline-flex items-center gap-1 shrink-0 hover:bg-[#E7F5EC] transition"
        >
          {showOverlay ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>{showOverlay ? '기준선 ON' : '기준선 OFF'}</span>
        </button>
      </div>

      {/* Large Side-by-Side Real Posture Photos */}
      <PosturePhotoViewer
        record={record}
        mode="both"
        size="lg"
        showOverlay={showOverlay}
        activeMetricId={activeMetric}
        singleMetricOnly={Boolean(activeMetric)}
      />

      {/* Compact Color Legend (4-tier + unavailable) */}
      <div className="flex items-center justify-between px-1 text-[10.5px] text-[#5A7062] gap-2 flex-wrap">
        <span>항목 선택 시 해당 기준선만 표시돼요</span>
        <div className="flex items-center gap-2 shrink-0 font-semibold">
          <span className="text-[#187A43]">정상</span>
          <span className="text-[#A87100]">주의</span>
          <span className="text-[#C2410C]">위험</span>
          <span className="text-[#B91C1C]">심각</span>
        </div>
      </div>

      {/* Front / Side Sub-toggle */}
      <div className="grid grid-cols-2 p-1 rounded-full bg-[#E9F5EC] border border-[#D4E8DA]">
        <button
          type="button"
          onClick={() => {
            setViewFilter('front');
            setActiveMetric(undefined);
          }}
          className={`min-h-[34px] rounded-full text-[12px] font-bold transition ${
            viewFilter === 'front' ? 'bg-[#1F7A4C] text-white shadow-xs' : 'text-[#546B5D]'
          }`}
        >
          정면 5항목
        </button>
        <button
          type="button"
          onClick={() => {
            setViewFilter('side');
            setActiveMetric(undefined);
          }}
          className={`min-h-[34px] rounded-full text-[12px] font-bold transition ${
            viewFilter === 'side' ? 'bg-[#1F7A4C] text-white shadow-xs' : 'text-[#546B5D]'
          }`}
        >
          측면 6항목
        </button>
      </div>

      {/* Interactive Focus Points */}
      <div className="grid grid-cols-2 gap-2">
        {callouts.map((item) => {
          const st = getStatusStyles(item.status);
          const isSelected = activeMetric === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveMetric(isSelected ? undefined : item.id)}
              className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-left transition flex items-center justify-between gap-1.5 ${
                isSelected
                  ? 'bg-[#EDF8F1] border-[#1F7A4C]'
                  : 'bg-[#FAFDFB] border-[#E7F2EA] hover:border-[#B8DEC5]'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: st.dot }}
                />
                <span className="text-[12px] font-semibold text-[#1E2B22] truncate">
                  {item.tabLabel}
                </span>
              </span>
              <StatusBadge status={item.status} provisional={Boolean(item.isProvisional)} />
            </button>
          );
        })}
      </div>

      {/* Concise 1-line Interpretation + Deep Dive Link */}
      {highlightedCallout && (
        <div className="px-3.5 py-2.5 rounded-xl bg-[#F2FAF4] flex items-center justify-between gap-2 text-[12px]">
          <div className="min-w-0">
            <span className="font-bold text-[#1E2B22]">
              {highlightedCallout.name} ({highlightedCallout.valueText})
            </span>
            <p className="text-[#455C4E] truncate mt-0.5">{highlightedCallout.measurementNote}</p>
          </div>
          {onSelectMetric && (
            <button
              type="button"
              onClick={() => onSelectMetric(highlightedCallout.id)}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-[#CBE4D3] text-[11px] font-bold text-[#1F7A4C] shrink-0"
            >
              상세
            </button>
          )}
        </div>
      )}
    </section>
  );
};
