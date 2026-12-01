import React, { useMemo, useRef, useState } from 'react';
import { Check, CheckCircle2, Crosshair, HelpCircle, RotateCcw } from 'lucide-react';
import {
  classifySideCvaDeg,
  classifySideFsaDeg,
} from '../config/postureCriteria';
import { computeSideCvaAndFsaFromMarkers } from '../services/poseAnalysisService';
import { AnatomicalMarkers, AnatomicalPoint } from '../types';
import { StatusBadge } from './CommonUI';

type MarkerKey = 'tragus' | 'c7' | 'acromion';

interface MarkerSpec {
  key: MarkerKey;
  label: string;
  shortLabel: string;
  hint: string;
  color: string;
}

const MARKER_SPECS: MarkerSpec[] = [
  {
    key: 'tragus',
    label: '귀 이주 (Tragus)',
    shortLabel: '귀 이주',
    hint: '귓구멍 바로 앞 작은 연골 돌기 중앙을 눌러주세요',
    color: '#22A058',
  },
  {
    key: 'c7',
    label: '제7경추 (C7)',
    shortLabel: '제7경추 C7',
    hint: '목 뒤 아래쪽, 고개를 숙일 때 가장 튀어나오는 뼈 위치예요',
    color: '#EA580C',
  },
  {
    key: 'acromion',
    label: '견봉 (Acromion)',
    shortLabel: '견봉',
    hint: '어깨 바깥쪽 위 모서리 끝(삼각근 시작점)을 눌러주세요',
    color: '#2563EB',
  },
];

interface AnatomicalMarkerEditorProps {
  imageUrl: string;
  imageWidth?: number;
  imageHeight?: number;
  initialMarkers?: AnatomicalMarkers;
  isAiEstimated?: boolean;
  onConfirmAi?: (markers: AnatomicalMarkers) => void;
  onApply: (markers: AnatomicalMarkers) => void;
  onSkip?: () => void;
  skipLabel?: string;
  applyLabel?: string;
}

export const AnatomicalMarkerEditor: React.FC<AnatomicalMarkerEditorProps> = ({
  imageUrl,
  imageWidth = 300,
  imageHeight = 400,
  initialMarkers,
  isAiEstimated = false,
  onConfirmAi,
  onApply,
  onSkip,
  skipLabel = '기준점 없이 MediaPipe로 분석',
  applyLabel = '기준점 적용하기',
}) => {
  const [markers, setMarkers] = useState<AnatomicalMarkers>(initialMarkers ?? {});
  const [hasUserAdjusted, setHasUserAdjusted] = useState(false);
  const [showSvgGuide, setShowSvgGuide] = useState(false);
  const [activeKey, setActiveKey] = useState<MarkerKey>(() => {
    if (!initialMarkers?.tragus) return 'tragus';
    if (!initialMarkers?.c7) return 'c7';
    if (!initialMarkers?.acromion) return 'acromion';
    return 'tragus';
  });
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const liveAngles = useMemo(
    () => computeSideCvaAndFsaFromMarkers(markers, imageWidth, imageHeight),
    [markers, imageWidth, imageHeight]
  );

  const placePointFromClient = (clientX: number, clientY: number, advanceOnPlace: boolean) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = Math.max(0.02, Math.min(0.98, (clientX - rect.left) / rect.width));
    const ny = Math.max(0.02, Math.min(0.98, (clientY - rect.top) / rect.height));
    const point: AnatomicalPoint = {
      x: Number(nx.toFixed(4)),
      y: Number(ny.toFixed(4)),
    };

    setHasUserAdjusted(true);
    setMarkers((prev) => {
      const next: AnatomicalMarkers = {
        ...prev,
        [activeKey]: point,
      };
      if (advanceOnPlace) {
        if (activeKey === 'tragus' && !prev.c7) setActiveKey('c7');
        else if (activeKey === 'c7' && !prev.acromion) setActiveKey('acromion');
      }
      return next;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    placePointFromClient(e.clientX, e.clientY, true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    placePointFromClient(e.clientX, e.clientY, false);
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const activeSpec = MARKER_SPECS.find((m) => m.key === activeKey)!;
  const hasCva = liveAngles.cvaDeg !== null;
  const hasFsa = liveAngles.fsaDeg !== null;
  const showingAiUnconfirmed = isAiEstimated && !hasUserAdjusted && (hasCva || hasFsa);

  return (
    <div className="space-y-2.5">
      {/* AI Banner if prefilled by Gemini */}
      {isAiEstimated && (
        <div className="px-3 py-2 rounded-xl bg-[#FFFBEB] border border-[#F3DF9B] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] border border-[#F59E0B]/40 text-[10px] font-extrabold text-[#92400E]">
                AI 추정
              </span>
              <span className="text-[11.5px] font-bold text-[#78350F] truncate">
                {hasUserAdjusted ? '사용자가 위치를 보정했어요' : 'AI 추정 위치 확인 필요'}
              </span>
            </div>
            <p className="text-[11px] text-[#854D0E] mt-0.5 leading-snug">
              {hasUserAdjusted
                ? '보정된 위치로 저장하면 최종 판정으로 확정됩니다.'
                : '사진 위 점이 맞다면 확정하고, 다르면 해당 점을 눌러 옮겨주세요.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowSvgGuide((prev) => !prev)}
            className="shrink-0 px-2 py-1 rounded-lg bg-white border border-[#E8D595] text-[10.5px] font-bold text-[#78350F] flex items-center gap-1"
          >
            <HelpCircle className="w-3 h-3" />
            <span>{showSvgGuide ? '가이드 닫기' : '위치 가이드'}</span>
          </button>
        </div>
      )}

      {/* Simple Anatomical Guide Toggle (when not AI or clicked) */}
      {!isAiEstimated && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowSvgGuide((prev) => !prev)}
            className="text-[11px] font-bold text-[#1F7A4C] flex items-center gap-1"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>{showSvgGuide ? '기준점 위치 가이드 닫기' : '귀 이주·C7·견봉 위치 가이드 보기'}</span>
          </button>
        </div>
      )}

      {showSvgGuide && (
        <div className="p-3 rounded-2xl bg-[#F4FBF6] border border-[#CBE7D5] flex items-center gap-3">
          <svg
            viewBox="0 0 120 130"
            className="w-24 h-24 shrink-0 rounded-xl bg-white border border-[#DCECE1]"
            aria-label="측면 해부학 기준점 위치 예시"
          >
            {/* Simple side head-neck-shoulder outline facing left */}
            <path
              d="M46 18 C34 18, 28 30, 31 44 C33 52, 37 56, 37 64 C37 72, 31 82, 29 94 L30 124 L82 124 L80 86 C78 72, 74 62, 70 50 C72 34, 65 18, 46 18 Z"
              fill="#E5F3EA"
              stroke="#467A59"
              strokeWidth="1.6"
            />
            {/* Reference vertical/horizontal thin dashed lines from C7 */}
            <line x1="20" y1="68" x2="105" y2="68" stroke="#94A3B8" strokeWidth="1" strokeDasharray="3 2" />
            <line x1="72" y1="20" x2="72" y2="115" stroke="#94A3B8" strokeWidth="1" strokeDasharray="3 2" />
            {/* CVA & FSA vectors */}
            <line x1="72" y1="68" x2="53" y2="41" stroke="#22A058" strokeWidth="2" />
            <line x1="72" y1="68" x2="52" y2="85" stroke="#2563EB" strokeWidth="2" />
            {/* 3 points */}
            <circle cx="53" cy="41" r="4.5" fill="#22A058" stroke="#FFFFFF" strokeWidth="1.4" />
            <circle cx="72" cy="68" r="4.5" fill="#EA580C" stroke="#FFFFFF" strokeWidth="1.4" />
            <circle cx="52" cy="85" r="4.5" fill="#2563EB" stroke="#FFFFFF" strokeWidth="1.4" />
            <text x="59" y="39" fontSize="8" fontWeight="700" fill="#156B3E">이주</text>
            <text x="78" y="67" fontSize="8" fontWeight="700" fill="#C2410C">C7</text>
            <text x="58" y="92" fontSize="8" fontWeight="700" fill="#1D4ED8">견봉</text>
          </svg>
          <div className="space-y-1 text-[11px] text-[#355141] leading-snug">
            <p><strong className="text-[#187A43]">1. 귀 이주:</strong> 귓구멍 바로 앞 연골 돌기</p>
            <p><strong className="text-[#C2410C]">2. C7:</strong> 목 뒤 아래 가장 도드라진 뼈</p>
            <p><strong className="text-[#1D4ED8]">3. 견봉:</strong> 어깨 바깥 위 모서리 뼈 끝</p>
          </div>
        </div>
      )}

      {/* Step / Marker Pills */}
      <div className="grid grid-cols-3 gap-1.5">
        {MARKER_SPECS.map((spec) => {
          const placed = Boolean(markers[spec.key]);
          const isActive = activeKey === spec.key;
          return (
            <button
              key={spec.key}
              type="button"
              onClick={() => setActiveKey(spec.key)}
              className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-[11.5px] font-bold flex items-center justify-center gap-1 transition ${
                isActive
                  ? 'bg-[#1F7A4C] text-white border-[#1F7A4C] shadow-xs'
                  : placed
                  ? 'bg-[#EAF7EE] text-[#187A43] border-[#B6E2C5]'
                  : 'bg-white text-[#4A6153] border-[#DCECE1]'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: isActive ? '#FFFFFF' : spec.color }}
              />
              <span className="truncate">{spec.shortLabel}</span>
              {placed && <Check className="w-3 h-3 shrink-0" />}
            </button>
          );
        })}
      </div>

      {/* Active Hint */}
      <div className="px-3 py-2 rounded-xl bg-[#EDF8F1] border border-[#CDE7D6] flex items-center gap-2 text-[11.5px] text-[#215C3B]">
        <Crosshair className="w-4 h-4 shrink-0 text-[#1F7A4C]" />
        <span className="leading-snug">{activeSpec.hint}</span>
      </div>

      {/* Interactive Side Photo */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ aspectRatio: `${imageWidth} / ${imageHeight}` }}
        className="relative mx-auto w-full max-w-[300px] max-h-[420px] rounded-2xl overflow-hidden bg-[#ECEFED] border-2 border-[#BCE0C9] touch-none select-none cursor-crosshair shadow-inner"
      >
        <img
          src={imageUrl}
          alt="측면 해부학적 기준점 지정"
          draggable={false}
          className="w-full h-full object-fill pointer-events-none"
        />

        <svg
          viewBox={`0 0 ${imageWidth} ${imageHeight}`}
          className="pointer-events-none absolute inset-0 w-full h-full"
          aria-hidden="true"
        >
          {/* C7 reference horizontal & vertical guides */}
          {markers.c7 && (
            <>
              <line
                x1={imageWidth * 0.05}
                y1={markers.c7.y * imageHeight}
                x2={imageWidth * 0.95}
                y2={markers.c7.y * imageHeight}
                stroke="#FFFFFF"
                strokeOpacity="0.82"
                strokeWidth={Math.max(1.4, imageWidth * 0.005)}
                strokeDasharray="4 4"
              />
              <line
                x1={markers.c7.x * imageWidth}
                y1={imageHeight * 0.06}
                x2={markers.c7.x * imageWidth}
                y2={imageHeight * 0.94}
                stroke="#FFFFFF"
                strokeOpacity="0.82"
                strokeWidth={Math.max(1.4, imageWidth * 0.005)}
                strokeDasharray="4 4"
              />
            </>
          )}

          {/* CVA vector: C7 -> Tragus */}
          {markers.c7 && markers.tragus && (
            <line
              x1={markers.c7.x * imageWidth}
              y1={markers.c7.y * imageHeight}
              x2={markers.tragus.x * imageWidth}
              y2={markers.tragus.y * imageHeight}
              stroke="#22A058"
              strokeWidth={Math.max(2.4, imageWidth * 0.009)}
              strokeDasharray={showingAiUnconfirmed ? '5 3' : undefined}
              strokeLinecap="round"
            />
          )}

          {/* FSA vector: C7 -> Acromion */}
          {markers.c7 && markers.acromion && (
            <line
              x1={markers.c7.x * imageWidth}
              y1={markers.c7.y * imageHeight}
              x2={markers.acromion.x * imageWidth}
              y2={markers.acromion.y * imageHeight}
              stroke="#2563EB"
              strokeWidth={Math.max(2.4, imageWidth * 0.009)}
              strokeDasharray={showingAiUnconfirmed ? '5 3' : undefined}
              strokeLinecap="round"
            />
          )}

          {/* Points */}
          {MARKER_SPECS.map((spec) => {
            const pt = markers[spec.key];
            if (!pt) return null;
            const cx = pt.x * imageWidth;
            const cy = pt.y * imageHeight;
            const isActive = activeKey === spec.key;
            const scale = imageWidth / 300;
            const labelW = 58 * scale;
            const labelH = 16 * scale;
            const labelX = Math.min(imageWidth - labelW - 4 * scale, Math.max(4 * scale, cx + 8 * scale));
            const labelY = Math.max(8 * scale, cy - 10 * scale);
            return (
              <g key={spec.key}>
                {isActive && (
                  <circle cx={cx} cy={cy} r={11 * scale} fill={spec.color} fillOpacity="0.24" />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={(isActive ? 6.5 : 5.5) * scale}
                  fill={spec.color}
                  stroke="#FFFFFF"
                  strokeWidth={2 * scale}
                />
                <rect
                  x={labelX}
                  y={labelY}
                  width={labelW}
                  height={labelH}
                  rx={6 * scale}
                  fill="rgba(20, 35, 26, 0.78)"
                />
                <text
                  x={labelX + labelW / 2}
                  y={labelY + labelH * 0.72}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize={9 * scale}
                  fontWeight="700"
                >
                  {spec.shortLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Live Preview Values */}
      <div className="grid grid-cols-2 gap-2">
        <div className="p-2.5 rounded-xl bg-[#FAFDFB] border border-[#E4F1E8] space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold text-[#5E7366] flex items-center gap-1">
              <span>거북목 CVA</span>
              {showingAiUnconfirmed && hasCva && (
                <span className="px-1 py-0.2 rounded bg-[#FEF3C7] text-[9px] font-bold text-[#92400E]">
                  AI 추정
                </span>
              )}
            </span>
            <StatusBadge
              status={hasCva ? classifySideCvaDeg(liveAngles.cvaDeg) : '측정불가'}
            />
          </div>
          <p className="text-[15px] font-extrabold text-[#1E2B22] tabular-nums">
            {hasCva ? `${liveAngles.cvaDeg}°` : '기준점 필요'}
          </p>
        </div>

        <div className="p-2.5 rounded-xl bg-[#FAFDFB] border border-[#E4F1E8] space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold text-[#5E7366] flex items-center gap-1">
              <span>라운드숄더 FSA</span>
              {showingAiUnconfirmed && hasFsa && (
                <span className="px-1 py-0.2 rounded bg-[#FEF3C7] text-[9px] font-bold text-[#92400E]">
                  AI 추정
                </span>
              )}
            </span>
            <StatusBadge
              status={hasFsa ? classifySideFsaDeg(liveAngles.fsaDeg) : '측정불가'}
            />
          </div>
          <p className="text-[15px] font-extrabold text-[#1E2B22] tabular-nums">
            {hasFsa ? `${liveAngles.fsaDeg}°` : '기준점 필요'}
          </p>
        </div>
      </div>

      {/* Actions */}
      {showingAiUnconfirmed && onConfirmAi && (
        <button
          type="button"
          onClick={() => onConfirmAi(markers)}
          className="w-full min-h-[42px] rounded-full bg-[#1F7A4C] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>현재 AI 추정 위치 그대로 확정하기</span>
        </button>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setMarkers({});
            setHasUserAdjusted(true);
            setActiveKey('tragus');
          }}
          className="min-h-[44px] px-3.5 rounded-full bg-white border border-[#CFE3D5] text-xs font-bold text-[#42594B] flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>초기화</span>
        </button>

        <button
          type="button"
          disabled={!hasCva && !hasFsa}
          onClick={() => onApply(markers)}
          className={`flex-1 min-h-[44px] rounded-full text-xs font-bold transition ${
            hasCva || hasFsa
              ? 'heori-cta'
              : 'bg-slate-200 text-slate-500 cursor-not-allowed'
          }`}
        >
          {showingAiUnconfirmed ? '수정 위치로 저장' : applyLabel}
        </button>
      </div>

      {onSkip && (
        <button
          type="button"
          onClick={onSkip}
          className="w-full py-1.5 text-[11.5px] font-semibold text-[#5A7062] underline underline-offset-2"
        >
          {skipLabel}
        </button>
      )}
    </div>
  );
};
