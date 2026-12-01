import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Loader2, RefreshCw } from 'lucide-react';
import { MobileHeader } from '../../components/CommonUI';
import { Mascot } from '../../components/Mascot';
import { DEMO_POSTURE_HISTORY } from '../../data/demoData';
import { SAMPLE_FRONT_PHOTO_URL, SAMPLE_SIDE_PHOTO_URL } from '../../data/samplePhotos';
import { useAppStore } from '../../hooks/useAppStore';
import { estimateSideMarkersWithGemini } from '../../services/geminiSideMarkerService';
import {
  buildMeasuredPostureRecord,
  detectLandmarksFromStoredImage,
} from '../../services/poseAnalysisService';
import {
  AnatomicalMarkers,
  MarkerSource,
  MarkerValidationReport,
  PostureAnalysisRecord,
} from '../../types';
import {
  formatKoreanDateFull,
  formatKoreanDateShort,
  formatKoreanTimeShort,
} from '../../utils/calculations';

export const AnalyzingScreen: React.FC = () => {
  const {
    pendingCapture,
    aiSideMarkerConsent,
    completePostureAnalysis,
    setOnboardingStep,
  } = useAppStore();

  const [completedStep, setCompletedStep] = useState(0);
  const [aiStatusText, setAiStatusText] = useState('신체 관절점을 찾고 있어요.');
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [pendingSaveRecord, setPendingSaveRecord] = useState<PostureAnalysisRecord | null>(null);
  const [isRetryingSave, setIsRetryingSave] = useState(false);

  const lastRunSignatureRef = useRef<string | null>(null);
  const isRunningRef = useRef(false);

  const isExplicitDemo =
    Boolean(pendingCapture.frontImageUrl?.startsWith('demo://')) ||
    Boolean(pendingCapture.sideImageUrl?.startsWith('demo://'));

  const consentAccepted = Boolean(
    pendingCapture.aiSideMarkerConsent ?? aiSideMarkerConsent
  );

  const captureSignature = [
    pendingCapture.frontImageUrl?.slice(0, 64) || 'none',
    pendingCapture.frontImageUrl?.length || 0,
    pendingCapture.sideImageUrl?.slice(0, 64) || 'none',
    pendingCapture.sideImageUrl?.length || 0,
    consentAccepted ? '1' : '0',
    pendingCapture.anatomicalMarkers ? 'manual' : 'auto',
  ].join('|');

  const steps = [
    '신체 관절점을 찾고 있어요.',
    '목과 어깨의 정렬을 확인하고 있어요.',
    '자세 점수를 계산하고 있어요.',
    '분석 결과를 정리하고 있어요.',
  ];

  const runAnalysisPipeline = useCallback(async () => {
    if (isRunningRef.current) return;
    isRunningRef.current = true;
    setFatalError(null);
    setPendingSaveRecord(null);
    setCompletedStep(0);
    setAiStatusText('신체 관절점을 찾고 있어요.');

    try {
      if (isExplicitDemo) {
        await new Promise((r) => setTimeout(r, 350));
        setCompletedStep(1);
        setAiStatusText('목과 어깨의 정렬을 확인하고 있어요.');
        await new Promise((r) => setTimeout(r, 350));
        setCompletedStep(2);
        setAiStatusText('자세 점수를 계산하고 있어요.');
        await new Promise((r) => setTimeout(r, 350));
        setCompletedStep(3);
        setAiStatusText('분석 결과를 정리하고 있어요.');
        const now = new Date();
        const baseDemo = DEMO_POSTURE_HISTORY[DEMO_POSTURE_HISTORY.length - 1];
        const demoRecord: PostureAnalysisRecord = {
          ...baseDemo,
          id: `demo-run-${now.getTime()}`,
          dateLabel: formatKoreanDateShort(now),
          timeLabel: formatKoreanTimeShort(now),
          fullDateLabel: formatKoreanDateFull(now),
          measuredAt: now.toISOString(),
          timestamp: now.getTime(),
          source: 'demo',
          frontImageUrl: SAMPLE_FRONT_PHOTO_URL,
          sideImageUrl: SAMPLE_SIDE_PHOTO_URL,
          summaryTip: '시연용 데모 데이터로 생성된 자세 분석 결과입니다.',
        };
        const res = await completePostureAnalysis(demoRecord);
        if (!res.saved) {
          setPendingSaveRecord(demoRecord);
          setFatalError(res.error || '데모 결과를 저장하는 중 오류가 발생했습니다.');
          return;
        }
        setCompletedStep(4);
        return;
      }

      // Step 1: Verify / extract 33 landmarks on front & side photos
      let frontLandmarks = pendingCapture.frontLandmarks || [];
      let sideLandmarks = pendingCapture.sideLandmarks || [];
      let fw = pendingCapture.frontImageWidth;
      let fh = pendingCapture.frontImageHeight;
      let sw = pendingCapture.sideImageWidth;
      let sh = pendingCapture.sideImageHeight;

      if (
        pendingCapture.frontImageUrl &&
        !pendingCapture.frontImageUrl.startsWith('demo://') &&
        frontLandmarks.length !== 33
      ) {
        try {
          const detected = await detectLandmarksFromStoredImage(pendingCapture.frontImageUrl);
          frontLandmarks = detected.landmarks;
          fw = fw || detected.imageWidth;
          fh = fh || detected.imageHeight;
        } catch {
          // handled below if still empty
        }
      }

      if (
        pendingCapture.sideImageUrl &&
        !pendingCapture.sideImageUrl.startsWith('demo://') &&
        sideLandmarks.length !== 33
      ) {
        try {
          const detected = await detectLandmarksFromStoredImage(pendingCapture.sideImageUrl);
          sideLandmarks = detected.landmarks;
          sw = sw || detected.imageWidth;
          sh = sh || detected.imageHeight;
        } catch {
          // handled below if still empty
        }
      }

      if (frontLandmarks.length === 0 && sideLandmarks.length === 0) {
        setFatalError(
          '밝은 곳에서 전신이 모두 나오도록 다시 촬영해주세요.'
        );
        return;
      }

      setCompletedStep(1);
      setAiStatusText('목과 어깨의 정렬을 확인하고 있어요.');

      // Step 2: Automatic Gemini Vision anatomical marker estimation (ONLY when consented)
      let anatomicalMarkers: AnatomicalMarkers | undefined = pendingCapture.anatomicalMarkers;
      let aiEstimatedMarkers: AnatomicalMarkers | undefined;
      let markerSource: MarkerSource = anatomicalMarkers ? 'user_confirmed' : 'none';
      let markerValidationReport: MarkerValidationReport | undefined;

      if (
        !anatomicalMarkers &&
        consentAccepted &&
        pendingCapture.sideImageUrl &&
        !pendingCapture.sideImageUrl.startsWith('demo://')
      ) {
        const aiResult = await estimateSideMarkersWithGemini({
          sideImageUrl: pendingCapture.sideImageUrl,
          imageWidth: sw,
          imageHeight: sh,
          sideLandmarks,
          userConsented: true,
        });
        markerValidationReport = aiResult.validationReport;
        if (aiResult.ok && aiResult.markers) {
          anatomicalMarkers = aiResult.markers;
          aiEstimatedMarkers = aiResult.markers;
          markerSource = 'ai_estimated';
        }
      }

      setCompletedStep(2);
      setAiStatusText('자세 점수를 계산하고 있어요.');

      // Step 3: Compute all 11 quantitative posture metrics (Front 5 + Side 6) in TypeScript
      const measuredRecord = buildMeasuredPostureRecord({
        frontLandmarks,
        sideLandmarks,
        frontPreviewUrl: pendingCapture.frontImageUrl,
        sidePreviewUrl: pendingCapture.sideImageUrl,
        frontThumbUrl: pendingCapture.frontThumbUrl,
        sideThumbUrl: pendingCapture.sideThumbUrl,
        frontImageWidth: fw,
        frontImageHeight: fh,
        sideImageWidth: sw,
        sideImageHeight: sh,
        anatomicalMarkers,
        aiEstimatedMarkers,
        markerSource,
        markerValidationReport,
        aiConsentAccepted: consentAccepted,
      });

      setCompletedStep(3);
      setAiStatusText('분석 결과를 정리하고 있어요.');

      // Step 4: Save single integrated posture record to Firestore before navigating
      const saveRes = await completePostureAnalysis(measuredRecord);
      if (!saveRes.saved) {
        setPendingSaveRecord(measuredRecord);
        setFatalError(
          saveRes.error || '결과를 저장하는 중 오류가 발생했습니다. 아래 버튼으로 다시 시도해 주세요.'
        );
        return;
      }

      setCompletedStep(4);
    } catch (err) {
      setFatalError(
        err instanceof Error
          ? err.message
          : '자세 분석 중 문제가 발생했습니다. 다시 촬영해주세요.'
      );
    } finally {
      isRunningRef.current = false;
    }
  }, [
    consentAccepted,
    completePostureAnalysis,
    isExplicitDemo,
    pendingCapture,
  ]);

  useEffect(() => {
    if (lastRunSignatureRef.current === captureSignature) return;
    lastRunSignatureRef.current = captureSignature;
    void runAnalysisPipeline();
  }, [captureSignature, runAnalysisPipeline]);

  const handleRetrySave = async () => {
    if (!pendingSaveRecord) {
      lastRunSignatureRef.current = null;
      void runAnalysisPipeline();
      return;
    }
    setIsRetryingSave(true);
    setFatalError(null);
    try {
      const res = await completePostureAnalysis(pendingSaveRecord);
      if (!res.saved) {
        setFatalError(res.error || '저장에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      } else {
        setCompletedStep(4);
      }
    } finally {
      setIsRetryingSave(false);
    }
  };

  const progressPct = Math.min(100, completedStep * 25);

  return (
    <div className="min-h-dvh flex flex-col bg-gradient-to-b from-[#EFFAF1] to-[#FFFFFF] pb-8">
      <MobileHeader title="자세 분석 중" />

      <div className="flex-1 px-6 flex flex-col items-center justify-center">
        <div className="relative my-3">
          <div className="absolute inset-0 bg-[#9CE3B0]/35 blur-2xl rounded-full" />
          <Mascot variant="laptop" size="lg" className="relative z-10 w-36 h-36" />
        </div>

        <h2 className="mt-3 text-[18px] font-bold text-[#1E2B22] text-center leading-snug">
          허리UP!이 자세를
          <br />
          꼼꼼히 살펴보고 있어요
        </h2>

        <p className="mt-1.5 text-xs font-medium text-[#5A7062] text-center">
          {aiStatusText}
        </p>

        <div className="w-full mt-6 space-y-2.5">
          {steps.map((label, idx) => {
            const done = completedStep > idx;
            const active = !fatalError && completedStep === idx;
            return (
              <div
                key={label}
                className={`flex items-center gap-3 px-4 py-3.5 rounded-2xl border transition-all ${
                  done
                    ? 'bg-white border-[#C8E6D2] shadow-xs'
                    : active
                    ? 'bg-[#F3FBF5] border-[#228B55]'
                    : 'bg-[#F8FAF9] border-[#E7EFEA] opacity-65'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                    done
                      ? 'bg-[#228B55] text-white'
                      : active
                      ? 'bg-[#DDF3E4] text-[#1F7A4C]'
                      : 'bg-slate-200 text-slate-400'
                  }`}
                >
                  {done ? (
                    <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                  ) : active ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-slate-400" />
                  )}
                </span>
                <span className="text-[14px] font-semibold text-[#1E2B22]">{label}</span>
              </div>
            );
          })}
        </div>

        {fatalError ? (
          <div className="w-full mt-6 p-4 rounded-2xl bg-[#FFF2F2] border border-[#F8C8C8] space-y-3">
            <div className="flex items-start gap-2 text-xs text-[#991B1B]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed font-medium">{fatalError}</p>
            </div>
            <div className="flex items-center gap-2">
              {pendingSaveRecord && (
                <button
                  type="button"
                  disabled={isRetryingSave}
                  onClick={handleRetrySave}
                  className="flex-1 min-h-[42px] rounded-full heori-cta text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRetryingSave ? 'animate-spin' : ''}`} />
                  <span>저장 다시 시도</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOnboardingStep('capture_front')}
                className="flex-1 min-h-[42px] rounded-full bg-white border border-[#D4E6DA] text-xs font-bold text-[#2D4637]"
              >
                다시 촬영하기
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full mt-8">
            <div className="h-2.5 w-full rounded-full bg-[#E1EFE5] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#5EC47D] to-[#1F7A4C] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="mt-2.5 text-center text-xs font-semibold text-[#4B6153]">
              잠시만 기다려주세요 ({progressPct}%)
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
