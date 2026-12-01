import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronRight,
  ImagePlus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { MobileHeader } from '../../components/CommonUI';
import { Mascot } from '../../components/Mascot';
import { PilotCriteriaInfoButton } from '../../components/PilotCriteriaInfoButton';
import { useAppStore } from '../../hooks/useAppStore';
import {
  createCompactPhotoThumbnail,
  drawPoseOverlay,
  loadImageElement,
  validateAndDetectPose,
} from '../../services/poseAnalysisService';
import { recordCaptureDebug } from '../../services/poseDebugService';
import { CaptureValidationResult } from '../../types';

interface PostureCaptureScreenProps {
  view: 'front' | 'side';
}

export const PostureCaptureScreen: React.FC<PostureCaptureScreenProps> = ({ view }) => {
  const {
    pendingCapture,
    aiSideMarkerConsent,
    setAiSideMarkerConsent,
    setFrontCapture,
    setSideCapture,
    setSideAnatomicalMarkers,
    setOnboardingStep,
    cancelRetakeFlow,
  } = useAppStore();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [validation, setValidation] = useState<CaptureValidationResult | null>(null);
  const [mediapipeWarning, setMediapipeWarning] = useState('');

  const currentImageUrl =
    view === 'front' ? pendingCapture.frontImageUrl : pendingCapture.sideImageUrl;

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    setValidation(null);
    setMediapipeWarning('');
    setCameraError('');
  }, [view]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Re-draw canvas overlay whenever currentImageUrl or validation landmarks change
  useEffect(() => {
    if (!currentImageUrl || currentImageUrl.startsWith('demo://') || !previewCanvasRef.current) {
      return;
    }
    let cancelled = false;
    loadImageElement(currentImageUrl)
      .then((img) => {
        if (cancelled || !previewCanvasRef.current) return;
        const fallbackLandmarks =
          view === 'front' ? pendingCapture.frontLandmarks : pendingCapture.sideLandmarks;
        drawPoseOverlay(
          previewCanvasRef.current,
          img,
          validation?.landmarks || fallbackLandmarks || []
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [
    currentImageUrl,
    validation,
    view,
    pendingCapture.frontLandmarks,
    pendingCapture.sideLandmarks,
  ]);

  const handleBack = () => {
    stopCamera();
    if (view === 'front') {
      if (pendingCapture.isRetakeFromMain) {
        cancelRetakeFlow();
      } else {
        setOnboardingStep('login');
      }
    } else {
      setOnboardingStep('capture_front');
    }
  };

  const runPoseCheck = async (dataUrl: string) => {
    setIsValidating(true);
    setMediapipeWarning('');
    setValidation(null);
    try {
      const [res, thumbUrl] = await Promise.all([
        validateAndDetectPose(dataUrl, view),
        createCompactPhotoThumbnail(dataUrl),
      ]);
      setValidation(res);
      recordCaptureDebug({
        view,
        validation: res,
        imageWidth: res.imageWidth,
        imageHeight: res.imageHeight,
      });
      const meta = {
        landmarks: res.landmarks,
        width: res.imageWidth,
        height: res.imageHeight,
        thumbUrl,
      };
      if (view === 'front') {
        setFrontCapture(dataUrl, meta);
      } else {
        setSideCapture(dataUrl, meta);
        setSideAnatomicalMarkers(undefined);
      }
    } catch (err) {
      const thumbUrl = await createCompactPhotoThumbnail(dataUrl);
      let width = 300;
      let height = 400;
      try {
        const img = await loadImageElement(dataUrl);
        width = img.naturalWidth || img.width || 300;
        height = img.naturalHeight || img.height || 400;
      } catch {
        // ignore
      }
      if (view === 'front') {
        setFrontCapture(dataUrl, { width, height, thumbUrl });
      } else {
        setSideCapture(dataUrl, { width, height, thumbUrl });
        setSideAnatomicalMarkers(undefined);
      }
      const warningMsg =
        '관절점 인식 모델을 불러오지 못했습니다. 관절점 추출을 다시 시도하거나 아래 데모 샘플로 체험해 주세요.';
      setMediapipeWarning(warningMsg);
      recordCaptureDebug({
        view,
        validation: null,
        imageWidth: width,
        imageHeight: height,
        mediapipeWarning: `${warningMsg} (${err instanceof Error ? err.message : String(err)})`,
      });
    } finally {
      setIsValidating(false);
    }
  };

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('이 브라우저에서는 카메라 직접 촬영이 지원되지 않습니다. 사진 업로드를 이용해주세요.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError('카메라 접근 권한이 거부되었거나 장치를 찾을 수 없습니다. 아래 사진 업로드 또는 데모 체험을 이용해주세요.');
    }
  };

  const captureFromVideo = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 480;
    canvas.height = video.videoHeight || 640;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    runPoseCheck(dataUrl);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        stopCamera();
        runPoseCheck(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRetake = () => {
    setValidation(null);
    setMediapipeWarning('');
    if (view === 'front') {
      setFrontCapture('', undefined);
    } else {
      setSideCapture('', undefined);
      setSideAnatomicalMarkers(undefined);
    }
  };

  const handleUseDemoSample = () => {
    stopCamera();
    setValidation(null);
    setMediapipeWarning('');
    if (view === 'front') {
      setFrontCapture('demo://front', undefined);
      setOnboardingStep('capture_side');
    } else {
      setSideCapture('demo://side', undefined);
      setSideAnatomicalMarkers(undefined);
      setOnboardingStep('analyzing');
    }
  };

  const handleNext = () => {
    stopCamera();
    if (view === 'front') {
      setOnboardingStep('capture_side');
    } else {
      setOnboardingStep('analyzing');
    }
  };

  const isDemoPlaceholder = currentImageUrl?.startsWith('demo://');
  const existingLandmarks =
    view === 'front' ? pendingCapture.frontLandmarks : pendingCapture.sideLandmarks;
  const hasRealLandmarks = Boolean(existingLandmarks && existingLandmarks.length === 33);

  const checklist =
    view === 'front'
      ? [
          '머리부터 발끝까지 모두 보이기',
          '카메라 수평 맞추기 (기울어지지 않게)',
          '발은 자연스럽게 모으고 밝은 곳에서 촬영하기',
        ]
      : [
          '몸의 옆모습이 잘 보이게 서기',
          '팔은 몸 옆으로 편하게 내려주기',
          '과하게 힘주지 않고 편안한 자세 유지하기',
        ];

  // Do NOT allow real photo with 0 landmarks / mediapipeWarning to silently proceed into fake demo mode
  const canProceed =
    Boolean(currentImageUrl) &&
    !isValidating &&
    (isDemoPlaceholder || Boolean(validation?.isValid) || (hasRealLandmarks && !validation));

  const effectiveAiConsent = pendingCapture.aiSideMarkerConsent ?? aiSideMarkerConsent;

  return (
    <div className="min-h-dvh flex flex-col bg-gradient-to-b from-[#EFFAF1] to-[#F7FCF8] pb-6">
      <MobileHeader
        title={view === 'front' ? '자세 촬영 1/2' : '자세 촬영 2/2'}
        showBack
        onBack={handleBack}
        rightSlot={<PilotCriteriaInfoButton label="기준" />}
      />

      {/* Progress bar */}
      <div className="px-6 mt-1">
        <div className="h-2 w-full rounded-full bg-[#DCEEE1] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#228B55] transition-all duration-300"
            style={{ width: view === 'front' ? '50%' : '100%' }}
          />
        </div>
      </div>

      <div className="px-5 mt-4 flex-1 flex flex-col">
        <>
            <h2 className="text-[18px] font-bold text-[#1E2B22] text-center">
              {view === 'front'
                ? '먼저, 정면 사진을 찍어볼게요! 📸'
                : '이제, 측면 사진도 찍어볼까요? 📸'}
            </h2>

            {/* Frame box */}
            <div className="mt-4 relative mx-auto w-full max-w-[300px] aspect-[3/4] rounded-3xl bg-[#E3EFE6] border-2 border-[#C7E2CF] overflow-hidden flex items-center justify-center shadow-inner">
              {/* Corner guide brackets */}
              <span className="pointer-events-none absolute top-3 left-3 w-6 h-6 border-t-4 border-l-4 border-white/90 rounded-tl-lg z-20" />
              <span className="pointer-events-none absolute top-3 right-3 w-6 h-6 border-t-4 border-r-4 border-white/90 rounded-tr-lg z-20" />
              <span className="pointer-events-none absolute bottom-3 left-3 w-6 h-6 border-b-4 border-l-4 border-white/90 rounded-bl-lg z-20" />
              <span className="pointer-events-none absolute bottom-3 right-3 w-6 h-6 border-b-4 border-r-4 border-white/90 rounded-br-lg z-20" />

              {cameraActive ? (
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              ) : currentImageUrl && !isDemoPlaceholder ? (
                <canvas
                  ref={previewCanvasRef}
                  className="w-full h-full object-contain bg-black/5"
                />
              ) : (
                <div className="flex flex-col items-center justify-center p-4 text-center">
                  {view === 'front' ? (
                    <svg viewBox="0 0 120 230" className="w-36 h-56 opacity-85" aria-label="정면 자세 가이드">
                      <line x1="60" y1="8" x2="60" y2="222" stroke="#1F7A4C" strokeDasharray="4 4" strokeWidth="1.5" opacity="0.4" />
                      <circle cx="60" cy="26" r="14" fill="#9AC5A8" />
                      <path d="M36 52 C36 46, 84 46, 84 52 L80 112 L40 112 Z" fill="#467A59" />
                      <path d="M36 52 L24 100 L31 102 L40 62" fill="#9AC5A8" />
                      <path d="M84 52 L96 100 L89 102 L80 62" fill="#9AC5A8" />
                      <path d="M40 112 L80 112 L78 148 L62 148 L60 128 L58 148 L42 148 Z" fill="#2F593F" />
                      <rect x="44" y="148" width="12" height="64" rx="5" fill="#9AC5A8" />
                      <rect x="64" y="148" width="12" height="64" rx="5" fill="#9AC5A8" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 110 230" className="w-36 h-56 opacity-85" aria-label="측면 자세 가이드">
                      <line x1="56" y1="8" x2="56" y2="222" stroke="#1F7A4C" strokeDasharray="4 4" strokeWidth="1.5" opacity="0.4" />
                      <circle cx="55" cy="26" r="13.5" fill="#9AC5A8" />
                      <path d="M44 48 C42 70, 44 96, 47 114 L67 114 C69 90, 68 62, 64 48 Z" fill="#467A59" />
                      <path d="M51 52 L48 100 L56 100 L58 55" fill="#82B392" />
                      <path d="M46 114 L67 114 L65 148 L47 148 Z" fill="#2F593F" />
                      <rect x="50" y="148" width="13" height="64" rx="5" fill="#9AC5A8" />
                    </svg>
                  )}
                  <span className="mt-1 text-xs font-semibold text-[#3C664C]">
                    {isDemoPlaceholder
                      ? '데모 샘플 이미지 선택됨'
                      : view === 'front'
                      ? '가이드에 맞춰 정면을 촬영하세요'
                      : '가이드에 맞춰 옆모습을 촬영하세요'}
                  </span>
                </div>
              )}

              {isValidating && (
                <div className="absolute inset-0 bg-black/45 backdrop-blur-xs flex flex-col items-center justify-center text-white z-30 p-4 text-center">
                  <RefreshCw className="w-7 h-7 animate-spin mb-2" />
                  <p className="text-sm font-bold">관절점 및 촬영 조건 확인 중...</p>
                </div>
              )}
            </div>

            {/* Validation feedback */}
            {cameraError && (
              <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{cameraError}</span>
              </div>
            )}

            {validation && !validation.isValid && (
              <div className="mt-3 p-3 rounded-xl bg-[#FFF0F0] border border-[#FBCACA] text-xs text-[#B91C1C] space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  촬영 조건을 다시 확인해주세요
                </p>
                <ul className="list-disc pl-5 space-y-0.5">
                  {validation.issues.map((issue, idx) => (
                    <li key={idx}>{issue}</li>
                  ))}
                </ul>
              </div>
            )}

            {validation && validation.isValid && (
              <div className="mt-3 p-3 rounded-xl bg-[#E5F7EC] border border-[#B5E5C8] text-xs text-[#156B3E] space-y-1">
                <p className="font-bold flex items-center justify-between gap-1.5">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    관절점 인식 및 촬영 조건 확인 완료!
                  </span>
                  {typeof validation.averageConfidence === 'number' && (
                    <span className="text-[11px] font-extrabold tabular-nums">
                      신뢰도 {Math.round(validation.averageConfidence * 100)}%
                    </span>
                  )}
                </p>
                {validation.uncertaintyNote && (
                  <p className="text-[11px] text-[#2F6A4A]">{validation.uncertaintyNote}</p>
                )}
              </div>
            )}

            {mediapipeWarning && currentImageUrl && !isDemoPlaceholder && (
              <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <p>{mediapipeWarning}</p>
                <button
                  type="button"
                  onClick={() => runPoseCheck(currentImageUrl)}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-[11px] font-bold flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>관절점 다시 인식하기</span>
                </button>
              </div>
            )}

            {/* Upfront AI Privacy Consent Card (Asked once on initial capture/upload step, reflected concisely on side step) */}
            {view === 'front' ? (
              <label className="mt-3 block p-3 rounded-2xl bg-white border border-[#CBE5D4] cursor-pointer hover:bg-[#F7FCF9] transition">
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={effectiveAiConsent}
                    onChange={(e) => setAiSideMarkerConsent(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#1F7A4C] rounded shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#1F7A4C] shrink-0" />
                      <span className="text-[12.5px] font-bold text-[#1E2B22]">
                        거북목(CVA)·라운드숄더(FSA) AI 자동 분석 동의 (선택)
                      </span>
                    </div>
                    <p className="text-[11px] text-[#556E5E] leading-snug">
                      동의 시 촬영한 측면 사진과 관절점 좌표를 서버로 안전하게 전달해 귀 이주·C7·견봉 위치를 자동으로 함께 분석합니다. 동의하지 않으면 9개 관절 지표만 측정됩니다.
                    </p>
                  </div>
                </div>
              </label>
            ) : (
              <div className="mt-3 px-3.5 py-2.5 rounded-2xl bg-white border border-[#D4E9DC] flex items-center justify-between gap-2 text-[11.5px]">
                <span className="flex items-center gap-1.5 text-[#2F4B3A] font-medium min-w-0">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1F7A4C] shrink-0" />
                  <span className="truncate">
                    {effectiveAiConsent
                      ? '측면 촬영 후 CVA·FSA까지 한 번에 자동 분석해요.'
                      : 'AI 분석 미동의 · MediaPipe 9개 지표만 분석해요.'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setAiSideMarkerConsent(!effectiveAiConsent)}
                  className="text-[11px] font-bold text-[#1F7A4C] underline underline-offset-2 shrink-0"
                >
                  {effectiveAiConsent ? '해제' : '동의하기'}
                </button>
              </div>
            )}

            {/* Checklist */}
            <div className="mt-4 space-y-2 px-1">
              {checklist.map((text, idx) => (
                <div key={idx} className="flex items-center gap-2.5 text-[13px] text-[#2B3E32] font-medium">
                  <span className="w-5 h-5 rounded-full bg-[#228B55] text-white flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </span>
                  <span>{text}</span>
                </div>
              ))}
            </div>

            {/* Bottom controls + Mascot */}
            <div className="mt-auto pt-4 space-y-2">
              {cameraActive ? (
                <div className="flex gap-2 items-center">
                  <button
                    type="button"
                    onClick={captureFromVideo}
                    className="flex-1 h-12 rounded-full heori-cta text-sm font-bold flex items-center justify-center gap-2"
                  >
                    <Camera className="w-4 h-4" />
                    <span>사진 찍기</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="px-4 h-12 rounded-full bg-white border border-[#D4E6DA] text-xs font-semibold text-[#4D6355]"
                  >
                    취소
                  </button>
                </div>
              ) : currentImageUrl ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRetake}
                    className="px-4 h-12 rounded-full bg-white border border-[#CBE0D2] text-xs font-bold text-[#2D4637] flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>다시 촬영</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canProceed}
                    onClick={handleNext}
                    className={`flex-1 h-12 rounded-full text-sm font-bold flex items-center justify-center gap-1 ${
                      canProceed
                        ? 'heori-cta'
                        : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <span>{view === 'front' ? '다음(측면)' : '분석 시작'}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <Mascot variant="camera" size="sm" />
                </div>
              ) : (
                <div className="flex items-end justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-10 px-3 rounded-full bg-white border border-[#CBE0D2] text-[11.5px] font-bold text-[#1E2B22] flex items-center justify-center gap-1 hover:bg-[#F0FAF3] shrink-0"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-[#1F7A4C]" />
                    <span>업로드</span>
                  </button>

                  <button
                    type="button"
                    onClick={startCamera}
                    aria-label="카메라 촬영"
                    className="w-16 h-16 rounded-full heori-cta flex items-center justify-center shrink-0"
                  >
                    <Camera className="w-7 h-7" />
                  </button>

                  <Mascot variant="camera" size="sm" />
                </div>
              )}

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={handleUseDemoSample}
                  className="text-[11px] font-semibold text-[#1F7A4C] underline underline-offset-2 flex items-center gap-1 py-1"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>카메라 없이 데모 샘플로 체험하기</span>
                </button>
              </div>
            </div>
          </>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />
    </div>
  );
};
