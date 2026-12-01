import React, { useEffect, useMemo, useState } from 'react';
import { ImagePlus, Upload } from 'lucide-react';
import {
  getLegacyDemoSeniorPhotoUrl,
  resolveRecordPhotos,
} from '../data/samplePhotos';
import { resolveSeniorViewImage } from '../services/seniorSimulationService';
import {
  PostureAnalysisRecord,
  SeniorSimulationRecord,
  SeniorSimulationView,
} from '../types';
import { BodyPostureDiagram } from './BodyPostureDiagram';
import { PosturePhotoViewer } from './PosturePhotoViewer';

interface SeniorComparisonViewProps {
  record: PostureAnalysisRecord;
  simulation: SeniorSimulationRecord | null;
  view: SeniorSimulationView;
  variant: 'home' | 'detail';
  showUserOverlay?: boolean;
  onOpenUpload?: () => void;
  onPhotoClick?: () => void;
}

export const SeniorComparisonView: React.FC<SeniorComparisonViewProps> = ({
  record,
  simulation,
  view,
  variant,
  showUserOverlay = true,
  onOpenUpload,
  onPhotoClick,
}) => {
  const { frontUrl, sideUrl, fallbackFrontUrl, fallbackSideUrl } = useMemo(
    () => resolveRecordPhotos(record),
    [record]
  );
  const currentUrl = view === 'front' ? frontUrl : sideUrl;
  const fallbackCurrentUrl = view === 'front' ? fallbackFrontUrl : fallbackSideUrl;
  const seniorUrl = resolveSeniorViewImage(simulation, view);

  const activeSourceMode =
    view === 'front' ? simulation?.frontSourceMode : simulation?.sideSourceMode;
  const isDemoRecord =
    record.source === 'demo' ||
    activeSourceMode === 'demo' ||
    Boolean(simulation?.demoModeUsed);

  const [useFallbackCurrent, setUseFallbackCurrent] = useState(false);
  const [currentImgError, setCurrentImgError] = useState(false);
  const [useFallbackSenior, setUseFallbackSenior] = useState(false);
  const [seniorImgError, setSeniorImgError] = useState(false);

  useEffect(() => {
    setUseFallbackCurrent(false);
    setCurrentImgError(false);
  }, [currentUrl, fallbackCurrentUrl, view]);

  useEffect(() => {
    setUseFallbackSenior(false);
    setSeniorImgError(false);
  }, [seniorUrl, view, isDemoRecord]);

  const activeCurrentSrc = useFallbackCurrent ? fallbackCurrentUrl || '' : currentUrl;
  const legacyDemoSeniorUrl = isDemoRecord ? getLegacyDemoSeniorPhotoUrl(view) : '';
  const activeSeniorSrc =
    useFallbackSenior && isDemoRecord ? legacyDemoSeniorUrl : seniorUrl;

  const isHome = variant === 'home';

  const renderLeftPhoto = () => {
    if (!isHome) {
      return (
        <PosturePhotoViewer
          record={record}
          mode={view}
          size="lg"
          showOverlay={showUserOverlay}
        />
      );
    }

    const inner = (
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl bg-[#F4F9F5] border border-[#DCEAE0] flex items-center justify-center">
        {!currentImgError && activeCurrentSrc ? (
          <img
            src={activeCurrentSrc}
            alt={view === 'front' ? '현재 정면 자세 사진' : '현재 측면 자세 사진'}
            referrerPolicy="no-referrer"
            onError={() => {
              if (
                !useFallbackCurrent &&
                fallbackCurrentUrl &&
                fallbackCurrentUrl !== activeCurrentSrc
              ) {
                setUseFallbackCurrent(true);
              } else {
                setCurrentImgError(true);
              }
            }}
            className="w-full h-full object-contain block"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center p-2">
            <BodyPostureDiagram
              items={record.items}
              kneeStatus={record.kneeAlignment?.status}
              mode={view}
              size="compact"
            />
          </div>
        )}
      </div>
    );

    if (onPhotoClick) {
      return (
        <button
          type="button"
          onClick={onPhotoClick}
          className="w-full block text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F7A4C] rounded-2xl"
          aria-label="현재 자세 자세히 비교하기"
        >
          {inner}
        </button>
      );
    }

    return inner;
  };

  const renderRightContent = () => {
    if (!activeSeniorSrc || seniorImgError) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center text-center p-3 gap-2.5 bg-[#F6FBF8]">
          <div className="w-9 h-9 rounded-full bg-[#E5F4EA] text-[#1F7A4C] flex items-center justify-center">
            <ImagePlus className="w-4.5 h-4.5" />
          </div>
          <p className="text-[11px] font-semibold text-[#3C5344] leading-snug break-keep">
            노년기 가상 이미지를 등록하면 현재 자세와 비교할 수 있어요.
          </p>
          {onOpenUpload && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenUpload();
              }}
              className="min-h-[38px] px-3 rounded-full bg-[#1F7A4C] text-white text-[11px] font-bold hover:bg-[#17613B] inline-flex items-center gap-1 transition shadow-xs"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>노년기 사진 등록하기</span>
            </button>
          )}
        </div>
      );
    }

    const imgNode = (
      <img
        src={activeSeniorSrc}
        alt={view === 'front' ? '노년기 70세 정면 가상 이미지' : '노년기 70세 측면 가상 이미지'}
        referrerPolicy="no-referrer"
        onError={() => {
          if (
            isDemoRecord &&
            !useFallbackSenior &&
            legacyDemoSeniorUrl &&
            legacyDemoSeniorUrl !== activeSeniorSrc
          ) {
            setUseFallbackSenior(true);
          } else {
            setSeniorImgError(true);
          }
        }}
        className="w-full h-full object-contain block"
      />
    );

    if (isHome && onPhotoClick) {
      return (
        <button
          type="button"
          onClick={onPhotoClick}
          className="w-full h-full flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F7A4C]"
          aria-label="노년기 자세 자세히 비교하기"
        >
          {imgNode}
        </button>
      );
    }

    return imgNode;
  };

  return (
    <div className="w-full space-y-2">
      <div className="grid grid-cols-2 gap-2.5 w-full">
        {/* Left: Current User Photo */}
        <div className="min-w-0">{renderLeftPhoto()}</div>

        {/* Right: 70yo Senior Virtual Image (clean frame, no overlaid posture badges) */}
        <div className="min-w-0">
          <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl bg-[#F4F9F5] border border-[#DCEAE0] flex items-center justify-center">
            {renderRightContent()}
          </div>
        </div>
      </div>

      {/* Balanced outside captions below frames */}
      <div className="grid grid-cols-2 gap-2.5 px-1">
        <p className="text-center text-[12px] font-bold text-[#3B5243]">현재</p>
        <p className="text-center text-[12px] font-bold text-[#1F7A4C]">노년기(70세)</p>
      </div>

      {/* Clear external indicator for demo preset data */}
      {isDemoRecord && activeSeniorSrc && !seniorImgError && (
        <div className="px-2.5 py-1.5 rounded-xl bg-[#F2F9F4] border border-[#DCECE1] text-[11px] font-medium text-[#456351] text-center">
          시연용 데모 데이터로 현재와 노년기(70세) 모습을 비교하고 있어요.
        </div>
      )}
    </div>
  );
};
