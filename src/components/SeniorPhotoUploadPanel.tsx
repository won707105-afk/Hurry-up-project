import React, { useRef, useState } from 'react';
import { ImagePlus, Loader2, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useAppStore } from '../hooks/useAppStore';
import { resolveSeniorViewImage } from '../services/seniorSimulationService';
import {
  PostureAnalysisRecord,
  SeniorSimulationRecord,
  SeniorSimulationView,
} from '../types';

interface SeniorPhotoUploadPanelProps {
  record: PostureAnalysisRecord | null;
  simulation: SeniorSimulationRecord | null;
  title?: string;
  compact?: boolean;
}

export const SeniorPhotoUploadPanel: React.FC<SeniorPhotoUploadPanelProps> = ({
  record,
  simulation,
  title = '노년기 가상 이미지 직접 등록',
  compact = false,
}) => {
  const { firebaseUser, uploadSeniorSimulationPhoto, removeSeniorSimulationPhoto } =
    useAppStore();

  const frontInputRef = useRef<HTMLInputElement | null>(null);
  const sideInputRef = useRef<HTMLInputElement | null>(null);

  const [busyView, setBusyView] = useState<SeniorSimulationView | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  if (!record) {
    return (
      <div className="rounded-2xl bg-[#F6FBF8] border border-[#DCEEE1] p-4 text-center space-y-1.5">
        <p className="text-[13px] font-bold text-[#1E2B22]">{title}</p>
        <p className="text-[11.5px] text-[#5E7366] leading-relaxed break-keep">
          먼저 정면·측면 자세 분석을 완료하면 측정 기록에 맞춰 노년기 정면·측면 사진을 등록할 수 있어요.
        </p>
      </div>
    );
  }

  const isDemoRecord = record.source === 'demo';
  const frontImg = resolveSeniorViewImage(simulation, 'front');
  const sideImg = resolveSeniorViewImage(simulation, 'side');

  const handleFileChange = async (
    view: SeniorSimulationView,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusyView(view);
    setFeedback(null);
    try {
      const res = await uploadSeniorSimulationPhoto(record.id, view, file);
      if (res.ok) {
        setFeedback({
          type: 'success',
          text: `${
            view === 'front' ? '노년기 정면 사진' : '노년기 측면 사진'
          }을 등록했어요.${firebaseUser ? ' (저장 완료)' : ''}`,
        });
      } else {
        setFeedback({
          type: 'error',
          text: res.error || '이미지를 등록하지 못했습니다.',
        });
      }
    } finally {
      setBusyView(null);
    }
  };

  const handleRemove = async (view: SeniorSimulationView) => {
    setBusyView(view);
    setFeedback(null);
    try {
      const res = await removeSeniorSimulationPhoto(record.id, view);
      if (res.ok) {
        setFeedback({
          type: 'success',
          text: `${
            view === 'front' ? '노년기 정면 사진' : '노년기 측면 사진'
          }을 삭제했어요.`,
        });
      } else {
        setFeedback({
          type: 'error',
          text: res.error || '이미지를 삭제하지 못했습니다.',
        });
      }
    } finally {
      setBusyView(null);
    }
  };

  const renderSlot = (view: SeniorSimulationView, imgSrc?: string) => {
    const label = view === 'front' ? '노년기 정면 사진' : '노년기 측면 사진';
    const isBusy = busyView === view;
    const inputRef = view === 'front' ? frontInputRef : sideInputRef;

    return (
      <div className="rounded-2xl bg-[#F8FCF9] border border-[#DCEEE1] p-2.5 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11.5px] font-extrabold text-[#1E2B22] truncate">
            {label}
          </span>
          <span
            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0 ${
              imgSrc
                ? 'bg-[#E2F5E8] text-[#1F7A4C]'
                : 'bg-[#F1F5F2] text-[#687D70]'
            }`}
          >
            {imgSrc ? '등록됨' : '미등록'}
          </span>
        </div>

        <div className="relative aspect-[3/4] w-full rounded-xl overflow-hidden bg-[#EEF6F0] border border-[#D8E9DD] flex items-center justify-center">
          {isBusy ? (
            <div className="flex flex-col items-center gap-1.5 text-[#1F7A4C]">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-[10.5px] font-bold">처리 중...</span>
            </div>
          ) : imgSrc ? (
            <img
              src={imgSrc}
              alt={label}
              className="w-full h-full object-contain block"
            />
          ) : (
            <div className="flex flex-col items-center gap-1.5 px-2 text-center text-[#60796A]">
              <ImagePlus className="w-5 h-5 text-[#2E8B57]" />
              <span className="text-[10.5px] font-semibold leading-snug break-keep">
                사전 생성한 이미지를 선택해주세요
              </span>
            </div>
          )}
        </div>

        {!isDemoRecord && (
          <>
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleFileChange(view, e)}
              className="hidden"
              aria-label={`${label} 파일 선택`}
            />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busyView !== null}
                onClick={() => inputRef.current?.click()}
                className="flex-1 min-h-[38px] px-2 rounded-full bg-[#1F7A4C] text-white text-[11px] font-bold hover:bg-[#17613B] inline-flex items-center justify-center gap-1 transition disabled:opacity-60"
              >
                {imgSrc ? (
                  <>
                    <RefreshCw className="w-3 h-3" />
                    <span>교체</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3 h-3" />
                    <span>사진 등록</span>
                  </>
                )}
              </button>
              {imgSrc && (
                <button
                  type="button"
                  disabled={busyView !== null}
                  onClick={() => void handleRemove(view)}
                  aria-label={`${label} 삭제`}
                  className="min-h-[38px] px-2.5 rounded-full bg-white border border-[#F3C5C5] text-[#D93838] hover:bg-[#FFF5F5] inline-flex items-center justify-center transition disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div
      className={`rounded-2xl bg-white border border-[#DCEEE1] ${
        compact ? 'p-3.5 space-y-2.5' : 'p-4 space-y-3'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-extrabold text-[#1E2B22]">{title}</h3>
          <p className="text-[11px] text-[#5B7264] mt-0.5 leading-snug break-keep">
            기준 측정 기록: {record.fullDateLabel} ({record.overallScore ?? '측정필요'}점)
          </p>
        </div>
      </div>

      {isDemoRecord && (
        <div className="rounded-xl bg-[#F2F9F4] border border-[#D4EAD9] px-3 py-2 text-[11px] text-[#355A43] leading-relaxed break-keep">
          시연용 데모 데이터에는 사전 준비된 데모 이미지가 자동으로 표시됩니다. 개인 계정의 실측 기록에서 직접 사진을 등록·교체할 수 있어요.
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        {renderSlot('side', sideImg)}
        {renderSlot('front', frontImg)}
      </div>

      {!isDemoRecord && (
        <p className="text-[10.5px] text-[#637A6C] leading-relaxed break-keep">
          별도 이미지 생성 API 없이 사전에 만든 노년기 이미지를 직접 등록할 수 있어요. 등록한 사진은 무료 데이터베이스 한도에 맞춰 최적화 저장됩니다.
        </p>
      )}

      {feedback && (
        <p
          role="status"
          className={`text-[11.5px] font-semibold px-3 py-2 rounded-xl border leading-relaxed ${
            feedback.type === 'success'
              ? 'bg-[#EEF9F1] border-[#BDE4C9] text-[#1F7A4C]'
              : 'bg-[#FFF5F5] border-[#F8CACA] text-[#C53030]'
          }`}
        >
          {feedback.text}
        </p>
      )}
    </div>
  );
};
