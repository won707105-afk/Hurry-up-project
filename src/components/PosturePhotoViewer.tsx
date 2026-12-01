import React, { useEffect, useMemo, useState } from 'react';
import { resolveRecordPhotos } from '../data/samplePhotos';
import {
  extractFrontMetricsMap,
  extractSideMetricsMap,
  isLandmarkUsableForMetric,
} from '../services/poseAnalysisService';
import {
  AllPostureMetricId,
  PoseLandmarkPoint,
  PostureAnalysisRecord,
  PostureItemId,
  PostureStatus,
} from '../types';
import { BodyPostureDiagram } from './BodyPostureDiagram';

interface PosturePhotoViewerProps {
  record: PostureAnalysisRecord;
  mode?: 'both' | 'front' | 'side';
  size?: 'compact' | 'md' | 'lg';
  showOverlay?: boolean;
  highlightItem?: PostureItemId;
  activeMetricId?: AllPostureMetricId;
  singleMetricOnly?: boolean;
  className?: string;
}

function statusHex(status: PostureStatus): string {
  switch (status) {
    case '정상':
      return '#22A058';
    case '주의':
      return '#E6A700';
    case '위험':
      return '#EA580C';
    case '심각':
      return '#DC2626';
    default:
      return '#94A3B8';
  }
}

function getLandmarkPoint(
  landmarks: PoseLandmarkPoint[] | undefined,
  index: number,
  w: number,
  h: number,
  minVis?: number
): { x: number; y: number } | null {
  if (!landmarks || !landmarks[index]) return null;
  const pt = landmarks[index];
  const threshold = minVis ?? ([11, 12, 23, 24].includes(index) ? 0.45 : 0.4);
  if (!isLandmarkUsableForMetric(pt, threshold)) return null;
  return { x: pt.x * w, y: pt.y * h };
}

export const PosturePhotoViewer: React.FC<PosturePhotoViewerProps> = ({
  record,
  mode = 'both',
  size = 'compact',
  showOverlay = true,
  highlightItem,
  activeMetricId,
  singleMetricOnly = false,
  className = '',
}) => {
  const { frontUrl, sideUrl, fallbackFrontUrl, fallbackSideUrl } = resolveRecordPhotos(record);
  const [frontError, setFrontError] = useState(false);
  const [sideError, setSideError] = useState(false);
  const [useFallbackFront, setUseFallbackFront] = useState(false);
  const [useFallbackSide, setUseFallbackSide] = useState(false);

  useEffect(() => {
    setFrontError(false);
    setSideError(false);
    setUseFallbackFront(false);
    setUseFallbackSide(false);
  }, [frontUrl, sideUrl, fallbackFrontUrl, fallbackSideUrl]);

  const activeFrontSrc = useFallbackFront ? fallbackFrontUrl || '' : frontUrl;
  const activeSideSrc = useFallbackSide ? fallbackSideUrl || '' : sideUrl;

  const frontMap = useMemo(() => extractFrontMetricsMap(record), [record]);
  const sideMap = useMemo(() => extractSideMetricsMap(record), [record]);

  const fw = record.frontImageWidth || record.imageDimensions?.front?.width || 300;
  const fh = record.frontImageHeight || record.imageDimensions?.front?.height || 400;
  const sw = record.sideImageWidth || record.imageDimensions?.side?.width || 300;
  const sh = record.sideImageHeight || record.imageDimensions?.side?.height || 400;

  const isCompact = size === 'compact';
  const fScale = fw / 300;
  const sScale = sw / 300;
  const fDot = (isCompact ? 3.6 : 5.0) * fScale;
  const sDot = (isCompact ? 3.6 : 5.0) * sScale;
  const fLine = (isCompact ? 2.0 : 2.8) * fScale;
  const sLine = (isCompact ? 2.0 : 2.8) * sScale;

  const isDemo = record.source === 'demo';
  const isAiEstimatedSide = record.markerSource === 'ai_estimated';

  // Front landmarks in exact image pixel space (strictly matching calculation eligibility)
  const fLEar = getLandmarkPoint(record.frontLandmarks, 7, fw, fh, 0.4) ?? (isDemo ? { x: fw * 0.57, y: fh * 0.16 } : null);
  const fREar = getLandmarkPoint(record.frontLandmarks, 8, fw, fh, 0.4) ?? (isDemo ? { x: fw * 0.43, y: fh * 0.16 } : null);
  const fLSh = getLandmarkPoint(record.frontLandmarks, 11, fw, fh, 0.45) ?? (isDemo ? { x: fw * 0.62, y: fh * 0.26 } : null);
  const fRSh = getLandmarkPoint(record.frontLandmarks, 12, fw, fh, 0.45) ?? (isDemo ? { x: fw * 0.39, y: fh * 0.25 } : null);
  const fLHip = getLandmarkPoint(record.frontLandmarks, 23, fw, fh, 0.45) ?? (isDemo ? { x: fw * 0.59, y: fh * 0.46 } : null);
  const fRHip = getLandmarkPoint(record.frontLandmarks, 24, fw, fh, 0.45) ?? (isDemo ? { x: fw * 0.42, y: fh * 0.46 } : null);
  const fLKnee = getLandmarkPoint(record.frontLandmarks, 25, fw, fh, 0.4) ?? (isDemo ? { x: fw * 0.57, y: fh * 0.68 } : null);
  const fRKnee = getLandmarkPoint(record.frontLandmarks, 26, fw, fh, 0.4) ?? (isDemo ? { x: fw * 0.45, y: fh * 0.68 } : null);
  const fLAnkle = getLandmarkPoint(record.frontLandmarks, 27, fw, fh, 0.4) ?? (isDemo ? { x: fw * 0.56, y: fh * 0.87 } : null);
  const fRAnkle = getLandmarkPoint(record.frontLandmarks, 28, fw, fh, 0.4) ?? (isDemo ? { x: fw * 0.46, y: fh * 0.87 } : null);

  const fMidSh = fLSh && fRSh ? { x: (fLSh.x + fRSh.x) / 2, y: (fLSh.y + fRSh.y) / 2 } : null;
  const fMidHip = fLHip && fRHip ? { x: (fLHip.x + fRHip.x) / 2, y: (fLHip.y + fRHip.y) / 2 } : null;

  // Side landmarks: same-side helpers matching poseAnalysisService per-metric pairing
  const leftUpperSum =
    (record.sideLandmarks?.[7]?.visibility ?? 0) +
    (record.sideLandmarks?.[11]?.visibility ?? 0) +
    (record.sideLandmarks?.[23]?.visibility ?? 0);
  const rightUpperSum =
    (record.sideLandmarks?.[8]?.visibility ?? 0) +
    (record.sideLandmarks?.[12]?.visibility ?? 0) +
    (record.sideLandmarks?.[24]?.visibility ?? 0);
  const preferLeft = leftUpperSum >= rightUpperSum;

  const buildSideSet = (isLeft: boolean) => ({
    ear:
      getLandmarkPoint(record.sideLandmarks, isLeft ? 7 : 8, sw, sh, 0.4) ??
      (isDemo ? { x: sw * 0.5, y: sh * 0.165 } : null),
    shoulder:
      getLandmarkPoint(record.sideLandmarks, isLeft ? 11 : 12, sw, sh, 0.45) ??
      (isDemo ? { x: sw * 0.525, y: sh * 0.27 } : null),
    hip:
      getLandmarkPoint(record.sideLandmarks, isLeft ? 23 : 24, sw, sh, 0.45) ??
      (isDemo ? { x: sw * 0.52, y: sh * 0.505 } : null),
    knee:
      getLandmarkPoint(record.sideLandmarks, isLeft ? 25 : 26, sw, sh, 0.4) ??
      (isDemo ? { x: sw * 0.5, y: sh * 0.695 } : null),
    ankle:
      getLandmarkPoint(record.sideLandmarks, isLeft ? 27 : 28, sw, sh, 0.4) ??
      (isDemo ? { x: sw * 0.523, y: sh * 0.87 } : null),
  });

  const leftSideSet = buildSideSet(true);
  const rightSideSet = buildSideSet(false);
  const orderedSideSets = preferLeft ? [leftSideSet, rightSideSet] : [rightSideSet, leftSideSet];

  const primarySideSet = orderedSideSets[0];
  const sEar = primarySideSet.ear ?? orderedSideSets[1].ear;
  const sShoulder = primarySideSet.shoulder ?? orderedSideSets[1].shoulder;
  const sHip = primarySideSet.hip ?? orderedSideSets[1].hip;
  const sKnee = primarySideSet.knee ?? orderedSideSets[1].knee;
  const sAnkle = primarySideSet.ankle ?? orderedSideSets[1].ankle;

  const headForwardSet = orderedSideSets.find((s) => s.ear && s.shoulder && s.hip);
  const torsoSet = orderedSideSets.find((s) => s.shoulder && s.hip);
  const verticalSet = orderedSideSets.find((s) => s.ear && s.ankle);
  const kneeSet = orderedSideSets.find((s) => s.hip && s.knee && s.ankle);

  // Anatomical markers for CVA / FSA
  const markerTragus = record.anatomicalMarkers?.tragus
    ? { x: record.anatomicalMarkers.tragus.x * sw, y: record.anatomicalMarkers.tragus.y * sh }
    : null;
  const markerC7 = record.anatomicalMarkers?.c7
    ? { x: record.anatomicalMarkers.c7.x * sw, y: record.anatomicalMarkers.c7.y * sh }
    : null;
  const markerAcromion = record.anatomicalMarkers?.acromion
    ? { x: record.anatomicalMarkers.acromion.x * sw, y: record.anatomicalMarkers.acromion.y * sh }
    : null;

  const gridClass =
    mode === 'both'
      ? `grid grid-cols-2 ${size === 'lg' ? 'gap-2.5' : 'gap-1.5'}`
      : 'grid grid-cols-1';

  const resolvedFrontActive: AllPostureMetricId | undefined =
    activeMetricId ??
    (highlightItem === 'shoulderHeight'
      ? 'shoulderTilt'
      : highlightItem === 'pelvisHeight'
      ? 'pelvicTilt'
      : undefined);

  const resolvedSideActive: AllPostureMetricId | undefined =
    activeMetricId ??
    (highlightItem === 'forwardHead'
      ? 'cva'
      : highlightItem === 'roundShoulder'
      ? 'fsa'
      : undefined);

  const showAiCornerBadge =
    isAiEstimatedSide &&
    ((singleMetricOnly && (resolvedSideActive === 'cva' || resolvedSideActive === 'fsa')) ||
      (!singleMetricOnly && (sideMap.cva.isMeasurable || sideMap.fsa.isMeasurable)));

  const renderFrontSvg = () => {
    if (!showOverlay) return null;

    if (singleMetricOnly && resolvedFrontActive) {
      const m = frontMap[resolvedFrontActive as keyof typeof frontMap];
      const color = statusHex(m?.status ?? '측정불가');
      if (resolvedFrontActive === 'headTilt') {
        if (!fLEar || !fREar) return null;
        const avgY = (fLEar.y + fREar.y) / 2;
        return (
          <>
            <line x1={fw * 0.12} y1={avgY} x2={fw * 0.88} y2={avgY} stroke="#FFFFFF" strokeOpacity="0.85" strokeDasharray="4 4" strokeWidth={fLine * 0.7} />
            <line x1={fREar.x} y1={fREar.y} x2={fLEar.x} y2={fLEar.y} stroke={color} strokeWidth={fLine * 1.25} strokeLinecap="round" />
            <circle cx={fREar.x} cy={fREar.y} r={fDot * 1.15} fill={color} stroke="#FFFFFF" strokeWidth={1.6 * fScale} />
            <circle cx={fLEar.x} cy={fLEar.y} r={fDot * 1.15} fill={color} stroke="#FFFFFF" strokeWidth={1.6 * fScale} />
          </>
        );
      }
      if (resolvedFrontActive === 'shoulderTilt') {
        if (!fLSh || !fRSh) return null;
        const avgY = (fLSh.y + fRSh.y) / 2;
        return (
          <>
            <line x1={fw * 0.12} y1={avgY} x2={fw * 0.88} y2={avgY} stroke="#FFFFFF" strokeOpacity="0.85" strokeDasharray="4 4" strokeWidth={fLine * 0.7} />
            <line x1={fRSh.x} y1={fRSh.y} x2={fLSh.x} y2={fLSh.y} stroke={color} strokeWidth={fLine * 1.25} strokeLinecap="round" />
            <circle cx={fRSh.x} cy={fRSh.y} r={fDot * 1.15} fill={color} stroke="#FFFFFF" strokeWidth={1.6 * fScale} />
            <circle cx={fLSh.x} cy={fLSh.y} r={fDot * 1.15} fill={color} stroke="#FFFFFF" strokeWidth={1.6 * fScale} />
          </>
        );
      }
      if (resolvedFrontActive === 'pelvicTilt') {
        if (!fLHip || !fRHip) return null;
        const avgY = (fLHip.y + fRHip.y) / 2;
        return (
          <>
            <line x1={fw * 0.14} y1={avgY} x2={fw * 0.86} y2={avgY} stroke="#FFFFFF" strokeOpacity="0.85" strokeDasharray="4 4" strokeWidth={fLine * 0.7} />
            <line x1={fRHip.x} y1={fRHip.y} x2={fLHip.x} y2={fLHip.y} stroke={color} strokeWidth={fLine * 1.25} strokeLinecap="round" />
            <circle cx={fRHip.x} cy={fRHip.y} r={fDot * 1.15} fill={color} stroke="#FFFFFF" strokeWidth={1.6 * fScale} />
            <circle cx={fLHip.x} cy={fLHip.y} r={fDot * 1.15} fill={color} stroke="#FFFFFF" strokeWidth={1.6 * fScale} />
          </>
        );
      }
      if (resolvedFrontActive === 'trunkTilt') {
        if (!fMidSh || !fMidHip) return null;
        return (
          <>
            <line x1={fMidHip.x} y1={fMidSh.y - fh * 0.08} x2={fMidHip.x} y2={fMidHip.y + fh * 0.08} stroke="#FFFFFF" strokeOpacity="0.85" strokeDasharray="4 4" strokeWidth={fLine * 0.75} />
            <line x1={fMidSh.x} y1={fMidSh.y} x2={fMidHip.x} y2={fMidHip.y} stroke={color} strokeWidth={fLine * 1.25} strokeLinecap="round" />
            <circle cx={fMidSh.x} cy={fMidSh.y} r={fDot * 1.15} fill={color} stroke="#FFFFFF" strokeWidth={1.6 * fScale} />
            <circle cx={fMidHip.x} cy={fMidHip.y} r={fDot * 1.15} fill={color} stroke="#FFFFFF" strokeWidth={1.6 * fScale} />
          </>
        );
      }
      if (resolvedFrontActive === 'kneeDeviation') {
        if (!fRHip || !fRKnee || !fRAnkle || !fLHip || !fLKnee || !fLAnkle) return null;
        return (
          <>
            <line x1={fRHip.x} y1={fRHip.y} x2={fRAnkle.x} y2={fRAnkle.y} stroke="#FFFFFF" strokeOpacity="0.8" strokeDasharray="4 4" strokeWidth={fLine * 0.7} />
            <line x1={fLHip.x} y1={fLHip.y} x2={fLAnkle.x} y2={fLAnkle.y} stroke="#FFFFFF" strokeOpacity="0.8" strokeDasharray="4 4" strokeWidth={fLine * 0.7} />
            <polyline points={`${fRHip.x},${fRHip.y} ${fRKnee.x},${fRKnee.y} ${fRAnkle.x},${fRAnkle.y}`} fill="none" stroke={color} strokeWidth={fLine * 1.15} strokeLinejoin="round" />
            <polyline points={`${fLHip.x},${fLHip.y} ${fLKnee.x},${fLKnee.y} ${fLAnkle.x},${fLAnkle.y}`} fill="none" stroke={color} strokeWidth={fLine * 1.15} strokeLinejoin="round" />
            {[fRHip, fRKnee, fRAnkle, fLHip, fLKnee, fLAnkle].map((pt, idx) => (
              <circle key={idx} cx={pt.x} cy={pt.y} r={fDot} fill={color} stroke="#FFFFFF" strokeWidth={1.4 * fScale} />
            ))}
          </>
        );
      }
    }

    // Overview front overlay — only draw landmarks that actually passed usability check
    const headColor = statusHex(frontMap.headTilt.status);
    const shColor = statusHex(frontMap.shoulderTilt.status);
    const pelColor = statusHex(frontMap.pelvicTilt.status);
    const trColor = statusHex(frontMap.trunkTilt.status);
    const knColor = statusHex(frontMap.kneeDeviation.status);

    const hasAnyFrontPoint = Boolean(
      fLEar || fREar || fLSh || fRSh || fLHip || fRHip || fLKnee || fRKnee
    );
    if (!hasAnyFrontPoint) return null;

    return (
      <>
        {fMidHip && (
          <line
            x1={fMidHip.x}
            y1={fh * 0.06}
            x2={fMidHip.x}
            y2={fh * 0.93}
            stroke="#FFFFFF"
            strokeOpacity="0.82"
            strokeWidth={fLine * 0.7}
            strokeDasharray="5 4"
          />
        )}
        {fREar && fLEar && (
          <line x1={fREar.x} y1={fREar.y} x2={fLEar.x} y2={fLEar.y} stroke={headColor} strokeWidth={fLine * 0.85} strokeLinecap="round" />
        )}
        {fRSh && fLSh && (
          <line
            x1={fRSh.x}
            y1={fRSh.y}
            x2={fLSh.x}
            y2={fLSh.y}
            stroke={shColor}
            strokeWidth={resolvedFrontActive === 'shoulderTilt' ? fLine * 1.35 : fLine}
            strokeLinecap="round"
          />
        )}
        {fMidSh && fMidHip && (
          <line
            x1={fMidSh.x}
            y1={fMidSh.y}
            x2={fMidHip.x}
            y2={fMidHip.y}
            stroke={trColor}
            strokeWidth={fLine * 0.85}
            strokeLinecap="round"
          />
        )}
        {fRHip && fLHip && (
          <line
            x1={fRHip.x}
            y1={fRHip.y}
            x2={fLHip.x}
            y2={fLHip.y}
            stroke={pelColor}
            strokeWidth={resolvedFrontActive === 'pelvicTilt' ? fLine * 1.35 : fLine}
            strokeLinecap="round"
          />
        )}
        {fRKnee && fLKnee && (
          <line x1={fRKnee.x} y1={fRKnee.y} x2={fLKnee.x} y2={fLKnee.y} stroke={knColor} strokeWidth={fLine * 0.85} />
        )}
        {[fREar, fLEar].filter((p): p is { x: number; y: number } => Boolean(p)).map((p, i) => (
          <circle key={`ear-${i}`} cx={p.x} cy={p.y} r={fDot * 0.8} fill={headColor} stroke="#FFFFFF" strokeWidth={1.2 * fScale} />
        ))}
        {[fRSh, fLSh].filter((p): p is { x: number; y: number } => Boolean(p)).map((p, i) => (
          <circle key={`sh-${i}`} cx={p.x} cy={p.y} r={fDot} fill={shColor} stroke="#FFFFFF" strokeWidth={1.4 * fScale} />
        ))}
        {[fRHip, fLHip].filter((p): p is { x: number; y: number } => Boolean(p)).map((p, i) => (
          <circle key={`hip-${i}`} cx={p.x} cy={p.y} r={fDot} fill={pelColor} stroke="#FFFFFF" strokeWidth={1.4 * fScale} />
        ))}
        {[fRKnee, fLKnee].filter((p): p is { x: number; y: number } => Boolean(p)).map((p, i) => (
          <circle key={`kn-${i}`} cx={p.x} cy={p.y} r={fDot * 0.85} fill={knColor} stroke="#FFFFFF" strokeWidth={1.2 * fScale} />
        ))}
      </>
    );
  };

  const renderSideSvg = () => {
    if (!showOverlay) return null;

    if (singleMetricOnly && resolvedSideActive) {
      const m = sideMap[resolvedSideActive as keyof typeof sideMap];
      const color = statusHex(m?.status ?? '측정불가');

      if (resolvedSideActive === 'cva') {
        if (markerC7 && markerTragus) {
          return (
            <>
              <line x1={sw * 0.12} y1={markerC7.y} x2={sw * 0.88} y2={markerC7.y} stroke="#FFFFFF" strokeOpacity="0.9" strokeDasharray="4 4" strokeWidth={sLine * 0.75} />
              <line
                x1={markerC7.x}
                y1={markerC7.y}
                x2={markerTragus.x}
                y2={markerTragus.y}
                stroke={color}
                strokeWidth={sLine * 1.3}
                strokeDasharray={isAiEstimatedSide ? '5 3' : undefined}
                strokeLinecap="round"
              />
              <circle cx={markerC7.x} cy={markerC7.y} r={sDot * 1.15} fill="#EA580C" stroke="#FFFFFF" strokeWidth={1.6 * sScale} />
              <circle cx={markerTragus.x} cy={markerTragus.y} r={sDot * 1.15} fill={color} stroke="#FFFFFF" strokeWidth={1.6 * sScale} />
            </>
          );
        }
        if (!sEar && !sShoulder) return null;
        return (
          <>
            {sShoulder && sEar && (
              <line x1={sShoulder.x} y1={sEar.y - sh * 0.04} x2={sShoulder.x} y2={sShoulder.y + sh * 0.06} stroke="#FFFFFF" strokeOpacity="0.85" strokeDasharray="4 4" strokeWidth={sLine * 0.75} />
            )}
            {sEar && (
              <circle cx={sEar.x} cy={sEar.y} r={sDot} fill="#94A3B8" stroke="#FFFFFF" strokeWidth={1.4 * sScale} />
            )}
          </>
        );
      }

      if (resolvedSideActive === 'fsa') {
        if (markerC7 && markerAcromion) {
          return (
            <>
              <line x1={markerC7.x} y1={sh * 0.08} x2={markerC7.x} y2={sh * 0.55} stroke="#FFFFFF" strokeOpacity="0.9" strokeDasharray="4 4" strokeWidth={sLine * 0.75} />
              <line
                x1={markerC7.x}
                y1={markerC7.y}
                x2={markerAcromion.x}
                y2={markerAcromion.y}
                stroke={color}
                strokeWidth={sLine * 1.3}
                strokeDasharray={isAiEstimatedSide ? '5 3' : undefined}
                strokeLinecap="round"
              />
              <circle cx={markerC7.x} cy={markerC7.y} r={sDot * 1.15} fill="#EA580C" stroke="#FFFFFF" strokeWidth={1.6 * sScale} />
              <circle cx={markerAcromion.x} cy={markerAcromion.y} r={sDot * 1.15} fill={color} stroke="#FFFFFF" strokeWidth={1.6 * sScale} />
            </>
          );
        }
        if (!sShoulder) return null;
        return (
          <circle cx={sShoulder.x} cy={sShoulder.y} r={sDot} fill="#94A3B8" stroke="#FFFFFF" strokeWidth={1.4 * sScale} />
        );
      }

      if (resolvedSideActive === 'headForward') {
        if (!headForwardSet?.ear || !headForwardSet.shoulder || !headForwardSet.hip) return null;
        const { ear, shoulder, hip } = headForwardSet;
        return (
          <>
            <line x1={shoulder.x} y1={ear.y - sh * 0.05} x2={shoulder.x} y2={hip.y} stroke="#FFFFFF" strokeOpacity="0.85" strokeDasharray="4 4" strokeWidth={sLine * 0.75} />
            <line x1={ear.x} y1={ear.y} x2={shoulder.x} y2={ear.y} stroke={color} strokeWidth={sLine * 1.25} strokeLinecap="round" />
            <line x1={ear.x} y1={ear.y} x2={shoulder.x} y2={shoulder.y} stroke={color} strokeWidth={sLine} strokeOpacity="0.65" />
            <circle cx={ear.x} cy={ear.y} r={sDot * 1.15} fill={color} stroke="#FFFFFF" strokeWidth={1.6 * sScale} />
            <circle cx={shoulder.x} cy={shoulder.y} r={sDot * 1.15} fill={color} stroke="#FFFFFF" strokeWidth={1.6 * sScale} />
          </>
        );
      }

      if (resolvedSideActive === 'torsoForward') {
        if (!torsoSet?.shoulder || !torsoSet.hip) return null;
        const { shoulder, hip } = torsoSet;
        return (
          <>
            <line x1={hip.x} y1={shoulder.y - sh * 0.06} x2={hip.x} y2={hip.y + sh * 0.06} stroke="#FFFFFF" strokeOpacity="0.85" strokeDasharray="4 4" strokeWidth={sLine * 0.75} />
            <line x1={shoulder.x} y1={shoulder.y} x2={hip.x} y2={hip.y} stroke={color} strokeWidth={sLine * 1.3} strokeLinecap="round" />
            <circle cx={shoulder.x} cy={shoulder.y} r={sDot * 1.15} fill={color} stroke="#FFFFFF" strokeWidth={1.6 * sScale} />
            <circle cx={hip.x} cy={hip.y} r={sDot * 1.15} fill={color} stroke="#FFFFFF" strokeWidth={1.6 * sScale} />
          </>
        );
      }

      if (resolvedSideActive === 'fullBodyVertical') {
        if (!verticalSet?.ear || !verticalSet.ankle) return null;
        const { ear, ankle } = verticalSet;
        return (
          <>
            <line x1={ankle.x} y1={sh * 0.06} x2={ankle.x} y2={sh * 0.94} stroke="#FFFFFF" strokeOpacity="0.85" strokeDasharray="4 4" strokeWidth={sLine * 0.75} />
            <line x1={ear.x} y1={ear.y} x2={ankle.x} y2={ankle.y} stroke={color} strokeWidth={sLine * 1.25} strokeLinecap="round" />
            <circle cx={ear.x} cy={ear.y} r={sDot * 1.15} fill={color} stroke="#FFFFFF" strokeWidth={1.6 * sScale} />
            <circle cx={ankle.x} cy={ankle.y} r={sDot * 1.15} fill={color} stroke="#FFFFFF" strokeWidth={1.6 * sScale} />
          </>
        );
      }

      if (resolvedSideActive === 'kneeFlexion') {
        if (!kneeSet?.hip || !kneeSet.knee || !kneeSet.ankle) return null;
        const { hip, knee, ankle } = kneeSet;
        return (
          <>
            <line x1={hip.x} y1={hip.y} x2={ankle.x} y2={ankle.y} stroke="#FFFFFF" strokeOpacity="0.8" strokeDasharray="4 4" strokeWidth={sLine * 0.7} />
            <polyline points={`${hip.x},${hip.y} ${knee.x},${knee.y} ${ankle.x},${ankle.y}`} fill="none" stroke={color} strokeWidth={sLine * 1.25} strokeLinejoin="round" />
            {[hip, knee, ankle].map((pt, i) => (
              <circle key={i} cx={pt.x} cy={pt.y} r={sDot * 1.1} fill={color} stroke="#FFFFFF" strokeWidth={1.5 * sScale} />
            ))}
          </>
        );
      }
    }

    // Overview side overlay — only render actual detected landmarks
    const neckColor = statusHex(
      sideMap.cva.isMeasurable ? sideMap.cva.status : sideMap.headForward.status
    );
    const roundColor = statusHex(
      sideMap.fsa.isMeasurable ? sideMap.fsa.status : sideMap.torsoForward.status
    );
    const torsoColor = statusHex(sideMap.torsoForward.status);
    const kneeColor = statusHex(sideMap.kneeFlexion.status);

    const polyPoints = [sEar, sShoulder, sHip, sKnee, sAnkle].filter(
      (pt): pt is { x: number; y: number } => Boolean(pt)
    );

    if (polyPoints.length === 0 && !markerC7) return null;

    return (
      <>
        {sAnkle && (
          <line
            x1={sAnkle.x}
            y1={sh * 0.06}
            x2={sAnkle.x}
            y2={sh * 0.93}
            stroke="#FFFFFF"
            strokeOpacity="0.82"
            strokeWidth={sLine * 0.7}
            strokeDasharray="5 4"
          />
        )}
        {polyPoints.length >= 2 && (
          <polyline
            points={polyPoints.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke={neckColor}
            strokeWidth={sLine}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}
        {markerC7 && markerTragus && (
          <line
            x1={markerC7.x}
            y1={markerC7.y}
            x2={markerTragus.x}
            y2={markerTragus.y}
            stroke={statusHex(sideMap.cva.status)}
            strokeWidth={sLine}
            strokeDasharray={isAiEstimatedSide ? '4 2.5' : undefined}
          />
        )}
        {markerC7 && markerAcromion && (
          <line
            x1={markerC7.x}
            y1={markerC7.y}
            x2={markerAcromion.x}
            y2={markerAcromion.y}
            stroke={statusHex(sideMap.fsa.status)}
            strokeWidth={sLine}
            strokeDasharray={isAiEstimatedSide ? '4 2.5' : undefined}
          />
        )}
        {sEar && (
          <circle cx={sEar.x} cy={sEar.y} r={sDot} fill={neckColor} stroke="#FFFFFF" strokeWidth={1.4 * sScale} />
        )}
        {sShoulder && (
          <circle cx={sShoulder.x} cy={sShoulder.y} r={sDot} fill={roundColor} stroke="#FFFFFF" strokeWidth={1.4 * sScale} />
        )}
        {sHip && (
          <circle cx={sHip.x} cy={sHip.y} r={sDot} fill={torsoColor} stroke="#FFFFFF" strokeWidth={1.4 * sScale} />
        )}
        {sKnee && (
          <circle cx={sKnee.x} cy={sKnee.y} r={sDot * 0.85} fill={kneeColor} stroke="#FFFFFF" strokeWidth={1.2 * sScale} />
        )}
        {sAnkle && (
          <circle cx={sAnkle.x} cy={sAnkle.y} r={sDot * 0.85} fill="#22A058" stroke="#FFFFFF" strokeWidth={1.2 * sScale} />
        )}
      </>
    );
  };

  return (
    <div className={`${gridClass} w-full select-none ${className}`}>
      {(mode === 'both' || mode === 'front') && (
        <div
          className={`relative aspect-[3/4] w-full overflow-hidden bg-[#ECEFED] border border-[#DCEAE0] flex items-center justify-center ${
            size === 'lg' ? 'rounded-2xl' : 'rounded-xl'
          }`}
        >
          {!frontError && activeFrontSrc ? (
            <>
              <div className="relative w-full h-full flex items-center justify-center">
                <div
                  className="relative max-w-full max-h-full"
                  style={{ aspectRatio: `${fw} / ${fh}`, height: fw / fh <= 0.75 ? '100%' : 'auto', width: fw / fh > 0.75 ? '100%' : 'auto' }}
                >
                  <img
                    src={activeFrontSrc}
                    alt="정면 자세 촬영 사진"
                    referrerPolicy="no-referrer"
                    onError={() => {
                      if (!useFallbackFront && fallbackFrontUrl && fallbackFrontUrl !== activeFrontSrc) {
                        setUseFallbackFront(true);
                      } else {
                        setFrontError(true);
                      }
                    }}
                    className="w-full h-full object-fill block"
                  />
                  {showOverlay && (
                    <svg
                      viewBox={`0 0 ${fw} ${fh}`}
                      className="pointer-events-none absolute inset-0 w-full h-full"
                      aria-hidden="true"
                    >
                      {renderFrontSvg()}
                    </svg>
                  )}
                </div>
              </div>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent px-2 py-1.5 flex items-center justify-between">
                <span className="text-[10.5px] font-semibold text-white tracking-tight">
                  {size === 'lg' ? '정면 사진' : '정면'}
                </span>
              </div>
            </>
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[#F6FBF8] p-2">
              <BodyPostureDiagram
                items={record.items}
                kneeStatus={record.kneeAlignment?.status}
                mode="front"
                size={size}
              />
            </div>
          )}
        </div>
      )}

      {(mode === 'both' || mode === 'side') && (
        <div
          className={`relative aspect-[3/4] w-full overflow-hidden bg-[#ECEFED] border border-[#DCEAE0] flex items-center justify-center ${
            size === 'lg' ? 'rounded-2xl' : 'rounded-xl'
          }`}
        >
          {!sideError && activeSideSrc ? (
            <>
              {showAiCornerBadge && (
                <span className="pointer-events-none absolute top-2 left-2 z-10 px-1.5 py-0.5 rounded-full bg-[#FEF3C7]/95 border border-[#F59E0B]/50 text-[9.5px] font-extrabold text-[#92400E] shadow-xs">
                  AI 추정
                </span>
              )}
              <div className="relative w-full h-full flex items-center justify-center">
                <div
                  className="relative max-w-full max-h-full"
                  style={{ aspectRatio: `${sw} / ${sh}`, height: sw / sh <= 0.75 ? '100%' : 'auto', width: sw / sh > 0.75 ? '100%' : 'auto' }}
                >
                  <img
                    src={activeSideSrc}
                    alt="측면 자세 촬영 사진"
                    referrerPolicy="no-referrer"
                    onError={() => {
                      if (!useFallbackSide && fallbackSideUrl && fallbackSideUrl !== activeSideSrc) {
                        setUseFallbackSide(true);
                      } else {
                        setSideError(true);
                      }
                    }}
                    className="w-full h-full object-fill block"
                  />
                  {showOverlay && (
                    <svg
                      viewBox={`0 0 ${sw} ${sh}`}
                      className="pointer-events-none absolute inset-0 w-full h-full"
                      aria-hidden="true"
                    >
                      {renderSideSvg()}
                    </svg>
                  )}
                </div>
              </div>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent px-2 py-1.5 flex items-center justify-between">
                <span className="text-[10.5px] font-semibold text-white tracking-tight">
                  {size === 'lg' ? '측면 사진' : '측면'}
                </span>
              </div>
            </>
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[#F6FBF8] p-2">
              <BodyPostureDiagram
                items={record.items}
                kneeStatus={record.kneeAlignment?.status}
                mode="side"
                size={size}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
