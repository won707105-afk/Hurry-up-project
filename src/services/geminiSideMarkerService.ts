import { AIErrorCode, getGenerativeModel, Schema, type Part } from 'firebase/ai';
import { getFirebaseAI } from '../firebase';
import {
  AnatomicalMarkers,
  AnatomicalPoint,
  MarkerValidationReport,
  PoseLandmarkPoint,
} from '../types';
import {
  isLandmarkUsableForMetric,
  loadImageElement,
  POSE_LANDMARK_INDEX,
} from './poseAnalysisService';

const DEFAULT_FIREBASE_AI_MODEL = 'gemini-2.5-flash';

function getFirebaseAiModelName(): string {
  const configured = (
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_FIREBASE_AI_MODEL || ''
  ).trim();
  return configured || DEFAULT_FIREBASE_AI_MODEL;
}

function buildSideMarkerPrompt(params: {
  imageWidth: number;
  imageHeight: number;
  hints: ReturnType<typeof getPreferredSideHints>;
}): string {
  const { imageWidth, imageHeight, hints } = params;
  return [
    'You are an anatomical landmark locator for standing lateral (side-view) posture photographs.',
    `Image dimensions: ${Math.round(imageWidth)}x${Math.round(imageHeight)} pixels.`,
    'Normalized image coordinate system: x in [0, 1] from left edge to right edge, y in [0, 1] from top edge to bottom edge.',
    '',
    'MediaPipe reference landmarks detected on this side photo (use ONLY as approximate spatial context; verify visually on the photo):',
    `- Dominant detected side: ${hints.side}`,
    `- Ear landmark: ${hints.ear ? `x=${hints.ear.x}, y=${hints.ear.y}, vis=${hints.ear.visibility ?? 'n/a'}` : 'not detected'}`,
    `- Shoulder landmark: ${hints.shoulder ? `x=${hints.shoulder.x}, y=${hints.shoulder.y}, vis=${hints.shoulder.visibility ?? 'n/a'}` : 'not detected'}`,
    `- Hip landmark: ${hints.hip ? `x=${hints.hip.x}, y=${hints.hip.y}, vis=${hints.hip.visibility ?? 'n/a'}` : 'not detected'}`,
    '',
    'Task: Locate ONLY these three anatomical landmarks in normalized [0..1] image coordinates:',
    '1. tragus (귀 이주): The small cartilaginous prominence immediately anterior to the external ear canal opening. Do NOT place on the top of the head, cheek, or hair.',
    '2. c7 (제7경추 극돌기): The cervicothoracic junction at the base of the back of the neck (posterior neck-upper back transition contour). If wearing a normal fitted shirt/top where the neck-back silhouette is clear, locate the C7 point on that posterior neck-base contour.',
    '3. acromion (견봉): The lateral-superior bony tip at the top-outer cap of the shoulder directly above the upper arm/deltoid (use the visible shoulder contour even through a fitted shirt/sleeve).',
    '',
    'Strict truthfulness rules:',
    '- Determine facing direction ("left" if nose/face points toward the left edge, "right" if toward the right edge, or "unknown").',
    '- Set *Visible to true and return normalized coordinates whenever the region and body contour are clearly visible (including through normal fitted clothing/t-shirts).',
    '- ONLY set *Visible to false and coordinate to null if the landmark is genuinely obscured/unreadable (e.g., hair completely covering ear/neck, bulky hoodie/scarf/thick collar hiding neck contour, cropped out of frame, or extreme darkness). NEVER guess when genuinely hidden.',
    '- Do NOT calculate posture angles or clinical grades.',
  ].join('\n');
}

function parseDataUrlParts(dataUrl: string): { mimeType: string; base64Data: string } | null {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  return { mimeType: match[1], base64Data: match[2] };
}

function buildFirebaseSideMarkerSchema() {
  const pointSchema = Schema.object({
    nullable: true,
    properties: {
      x: Schema.number(),
      y: Schema.number(),
    },
  });

  return Schema.object({
    properties: {
      facing: Schema.enumString({ enum: ['left', 'right', 'unknown'] }),
      tragusVisible: Schema.boolean(),
      c7Visible: Schema.boolean(),
      acromionVisible: Schema.boolean(),
      tragus: pointSchema,
      c7: pointSchema,
      acromion: pointSchema,
      occlusionNote: Schema.string({ nullable: true }),
    },
    optionalProperties: ['tragus', 'c7', 'acromion', 'occlusionNote'],
  });
}

async function estimateViaFirebaseAiLogic(params: {
  dataUrl: string;
  imageWidth: number;
  imageHeight: number;
  sideLandmarks: PoseLandmarkPoint[];
}): Promise<GeminiMarkerApiResult> {
  const parsedUrl = parseDataUrlParts(params.dataUrl);
  if (!parsedUrl) {
    return {
      ok: false,
      code: 'INVALID_IMAGE',
      errorMessage: '측면 사진 이미지 형식을 해석할 수 없습니다.',
      validationReport: {
        isValid: false,
        tragusValid: false,
        c7Valid: false,
        acromionValid: false,
        facing: 'unknown',
        issues: ['유효하지 않은 이미지 데이터'],
      },
    };
  }

  const hints = getPreferredSideHints(params.sideLandmarks);
  const modelName = getFirebaseAiModelName();
  const promptText = buildSideMarkerPrompt({
    imageWidth: params.imageWidth,
    imageHeight: params.imageHeight,
    hints,
  });

  try {
    const ai = getFirebaseAI();
    const model = getGenerativeModel(ai, {
      model: modelName,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: buildFirebaseSideMarkerSchema(),
      },
    });

    const imagePart: Part = {
      type: 'inlineData',
      inlineData: {
        mimeType: parsedUrl.mimeType,
        data: parsedUrl.base64Data,
      },
    };

    const result = await model.generateContent([promptText, imagePart]);
    const rawText = result.response.text().trim();
    if (!rawText) {
      return {
        ok: false,
        code: 'EMPTY_GEMINI_RESPONSE',
        errorMessage: 'Firebase AI Logic 응답이 비어 있어 기준점을 추정하지 못했습니다.',
        validationReport: {
          isValid: false,
          tragusValid: false,
          c7Valid: false,
          acromionValid: false,
          facing: 'unknown',
          issues: ['빈 AI 응답'],
        },
      };
    }

    const parsed = JSON.parse(rawText) as {
      facing?: 'left' | 'right' | 'unknown';
      tragusVisible?: boolean;
      c7Visible?: boolean;
      acromionVisible?: boolean;
      tragus?: AnatomicalPoint | null;
      c7?: AnatomicalPoint | null;
      acromion?: AnatomicalPoint | null;
      occlusionNote?: string | null;
    };

    const validated = validateEstimatedSideMarkers({
      raw: {
        facing: parsed.facing,
        tragusVisible: parsed.tragusVisible,
        c7Visible: parsed.c7Visible,
        acromionVisible: parsed.acromionVisible,
        tragus: parsed.tragus,
        c7: parsed.c7,
        acromion: parsed.acromion,
        occlusionNote: parsed.occlusionNote ?? undefined,
        model: modelName,
        estimatedAt: new Date().toISOString(),
      },
      imageWidth: params.imageWidth,
      imageHeight: params.imageHeight,
      sideLandmarks: params.sideLandmarks,
    });

    if (!validated.markers) {
      return {
        ok: false,
        code: 'ANATOMICAL_VALIDATION_FAILED',
        errorMessage:
          validated.report.issues[0] ||
          '측면 사진에서 기준점이 가려져 자동 추정을 완료하지 못했습니다.',
        validationReport: validated.report,
      };
    }

    return {
      ok: true,
      markers: validated.markers,
      validationReport: validated.report,
    };
  } catch (err) {
    const rawCode =
      typeof (err as { code?: unknown })?.code === 'string'
        ? (err as { code: string }).code
        : '';
    const msgText = err instanceof Error ? err.message : String(err);
    const isApiNotEnabled =
      rawCode === AIErrorCode.API_NOT_ENABLED ||
      msgText.toLowerCase().includes('api has not been used') ||
      msgText.toLowerCase().includes('ai logic') ||
      msgText.toLowerCase().includes('firebasevertexai');
    const isQuota = msgText.includes('429') || msgText.toLowerCase().includes('quota');
    const isAppCheck =
      msgText.toLowerCase().includes('app check') || msgText.toLowerCase().includes('appcheck');

    const friendlyMsg = isApiNotEnabled
      ? 'Firebase 콘솔에서 Firebase AI Logic API를 활성화한 뒤 다시 시도하거나, 직접 기준점을 지정해주세요.'
      : isAppCheck
      ? 'Firebase App Check 인증이 확인되지 않았습니다. 직접 기준점을 지정하거나 App Check 설정을 확인해주세요.'
      : isQuota
      ? 'AI 분석 요청이 일시적으로 많습니다. 잠시 후 다시 시도하거나 직접 기준점을 지정해주세요.'
      : `AI 기준점 추정 중 오류가 발생했습니다. 직접 기준점을 지정해주세요. (${msgText.slice(0, 120)})`;

    return {
      ok: false,
      code: isApiNotEnabled
        ? 'FIREBASE_AI_NOT_ENABLED'
        : isAppCheck
        ? 'FIREBASE_APP_CHECK_REQUIRED'
        : isQuota
        ? 'GEMINI_QUOTA_EXCEEDED'
        : 'FIREBASE_AI_ERROR',
      errorMessage: friendlyMsg,
      validationReport: {
        isValid: false,
        tragusValid: false,
        c7Valid: false,
        acromionValid: false,
        facing: 'unknown',
        issues: [friendlyMsg],
      },
    };
  }
}

export interface GeminiMarkerApiResult {
  ok: boolean;
  code?: string;
  errorMessage?: string;
  markers?: AnatomicalMarkers;
  validationReport: MarkerValidationReport;
}

interface ServerMarkerResponse {
  ok?: boolean;
  code?: string;
  error?: string;
  model?: string;
  estimatedAt?: string;
  facing?: 'left' | 'right' | 'unknown';
  tragusVisible?: boolean;
  c7Visible?: boolean;
  acromionVisible?: boolean;
  tragus?: AnatomicalPoint | null;
  c7?: AnatomicalPoint | null;
  acromion?: AnatomicalPoint | null;
  occlusionNote?: string;
}

function getPreferredSideHints(sideLandmarks: PoseLandmarkPoint[]): {
  side: 'left' | 'right' | 'none';
  ear: PoseLandmarkPoint | null;
  shoulder: PoseLandmarkPoint | null;
  hip: PoseLandmarkPoint | null;
} {
  if (!sideLandmarks || sideLandmarks.length === 0) {
    return { side: 'none', ear: null, shoulder: null, hip: null };
  }
  const LM = POSE_LANDMARK_INDEX;
  const leftSum =
    (sideLandmarks[LM.LEFT_EAR]?.visibility ?? 0) +
    (sideLandmarks[LM.LEFT_SHOULDER]?.visibility ?? 0) +
    (sideLandmarks[LM.LEFT_HIP]?.visibility ?? 0);
  const rightSum =
    (sideLandmarks[LM.RIGHT_EAR]?.visibility ?? 0) +
    (sideLandmarks[LM.RIGHT_SHOULDER]?.visibility ?? 0) +
    (sideLandmarks[LM.RIGHT_HIP]?.visibility ?? 0);
  const useLeft = leftSum >= rightSum;
  const side: 'left' | 'right' = useLeft ? 'left' : 'right';

  const earCandidate = sideLandmarks[useLeft ? LM.LEFT_EAR : LM.RIGHT_EAR];
  const shCandidate = sideLandmarks[useLeft ? LM.LEFT_SHOULDER : LM.RIGHT_SHOULDER];
  const hipCandidate = sideLandmarks[useLeft ? LM.LEFT_HIP : LM.RIGHT_HIP];

  return {
    side,
    ear: isLandmarkUsableForMetric(earCandidate, 0.3) ? earCandidate : null,
    shoulder: isLandmarkUsableForMetric(shCandidate, 0.3) ? shCandidate : null,
    hip: isLandmarkUsableForMetric(hipCandidate, 0.3) ? hipCandidate : null,
  };
}

function inSafeBounds(pt: AnatomicalPoint | null | undefined): pt is AnatomicalPoint {
  if (!pt) return false;
  return (
    typeof pt.x === 'number' &&
    typeof pt.y === 'number' &&
    Number.isFinite(pt.x) &&
    Number.isFinite(pt.y) &&
    pt.x >= 0.02 &&
    pt.x <= 0.98 &&
    pt.y >= 0.02 &&
    pt.y <= 0.98
  );
}

/**
 * Validates Gemini-estimated side anatomical coordinates purely geometrically/anatomically in TypeScript.
 * Rejects occluded, out-of-bounds, collapsed, or anatomically inverted coordinates.
 */
export function validateEstimatedSideMarkers(params: {
  raw: {
    facing?: 'left' | 'right' | 'unknown';
    tragusVisible?: boolean;
    c7Visible?: boolean;
    acromionVisible?: boolean;
    tragus?: AnatomicalPoint | null;
    c7?: AnatomicalPoint | null;
    acromion?: AnatomicalPoint | null;
    occlusionNote?: string;
    model?: string;
    estimatedAt?: string;
  };
  imageWidth: number;
  imageHeight: number;
  sideLandmarks: PoseLandmarkPoint[];
}): {
  markers: AnatomicalMarkers | undefined;
  report: MarkerValidationReport;
} {
  const { raw, imageWidth, imageHeight, sideLandmarks } = params;
  const w = imageWidth > 0 ? imageWidth : 300;
  const h = imageHeight > 0 ? imageHeight : 400;
  const hints = getPreferredSideHints(sideLandmarks);
  const facing: 'left' | 'right' | 'unknown' =
    raw.facing === 'left' || raw.facing === 'right' ? raw.facing : 'unknown';

  const issues: string[] = [];
  let tragus = raw.tragusVisible && inSafeBounds(raw.tragus) ? { ...raw.tragus } : undefined;
  let c7 = raw.c7Visible && inSafeBounds(raw.c7) ? { ...raw.c7 } : undefined;
  let acromion = raw.acromionVisible && inSafeBounds(raw.acromion) ? { ...raw.acromion } : undefined;

  if (!tragus) issues.push('귀 이주(Tragus) 위치가 가려졌거나 인식되지 않았습니다.');
  if (!c7) issues.push('제7경추(C7) 위치가 가려졌거나 인식되지 않았습니다.');
  if (!acromion) issues.push('견봉(Acromion) 위치가 가려졌거나 인식되지 않았습니다.');

  // Cross-check against MediaPipe ear & shoulder coordinates when available
  if (tragus && hints.ear) {
    const distEar = Math.hypot(tragus.x - hints.ear.x, tragus.y - hints.ear.y);
    if (distEar > 0.18) {
      issues.push('추정된 귀 이주 좌표가 MediaPipe 귀 관절점과 크게 벗어나 제외되었습니다.');
      tragus = undefined;
    }
  }

  if (acromion && hints.shoulder) {
    const distSh = Math.hypot(acromion.x - hints.shoulder.x, acromion.y - hints.shoulder.y);
    if (distSh > 0.2) {
      issues.push('추정된 견봉 좌표가 MediaPipe 어깨 관절점과 크게 벗어나 제외되었습니다.');
      acromion = undefined;
    }
  }

  if (c7 && hints.shoulder) {
    const distC7Sh = Math.hypot(c7.x - hints.shoulder.x, c7.y - hints.shoulder.y);
    if (distC7Sh > 0.26) {
      issues.push('추정된 C7 좌표가 상체 목·어깨 범위에서 벗어나 제외되었습니다.');
      c7 = undefined;
    }
  }

  // Vertical anatomical ordering: Tragus must be above C7
  if (tragus && c7) {
    if (tragus.y >= c7.y - 0.005) {
      issues.push('귀 이주(Tragus)가 제7경추(C7)보다 높지 않아 비정상 좌표로 판정되었습니다.');
      tragus = undefined;
    } else {
      const pxDist = Math.hypot((tragus.x - c7.x) * w, (tragus.y - c7.y) * h);
      if (pxDist < 8) {
        issues.push('귀 이주와 C7 간 거리가 너무 가까워 각도 계산에서 제외되었습니다.');
        tragus = undefined;
      }
    }
  }

  // Posterior-anterior directional sanity check given facing direction
  if (facing !== 'unknown' && c7) {
    if (tragus) {
      const anteriorOk = facing === 'left' ? tragus.x <= c7.x + 0.04 : tragus.x >= c7.x - 0.04;
      if (!anteriorOk) {
        issues.push('측면 방향 대비 귀 이주-C7 전후 위치가 반전되어 제외되었습니다.');
        tragus = undefined;
      }
    }
    if (acromion) {
      const pxDistFsa = Math.hypot((acromion.x - c7.x) * w, (acromion.y - c7.y) * h);
      if (pxDistFsa < 6) {
        issues.push('C7과 견봉 간 거리가 너무 가까워 각도 계산에서 제외되었습니다.');
        acromion = undefined;
      }
    }
  }

  const tragusValid = Boolean(tragus);
  const c7Valid = Boolean(c7);
  const acromionValid = Boolean(acromion);
  const hasAnyUsablePair = (c7Valid && tragusValid) || (c7Valid && acromionValid);

  const markers: AnatomicalMarkers | undefined = hasAnyUsablePair
    ? {
        ...(tragus ? { tragus } : {}),
        ...(c7 ? { c7 } : {}),
        ...(acromion ? { acromion } : {}),
        facing,
        source: 'ai_estimated',
        aiModel: raw.model,
        estimatedAt: raw.estimatedAt,
        occlusionNote: raw.occlusionNote,
      }
    : undefined;

  return {
    markers,
    report: {
      isValid: hasAnyUsablePair,
      tragusValid,
      c7Valid,
      acromionValid,
      facing,
      issues,
      occlusionNote: raw.occlusionNote,
      model: raw.model,
      estimatedAt: raw.estimatedAt,
    },
  };
}

async function prepareUploadSideImageDataUrl(src: string): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  const img = await loadImageElement(src);
  const naturalW = img.naturalWidth || img.width || 300;
  const naturalH = img.naturalHeight || img.height || 400;
  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
  const w = Math.max(50, Math.round(naturalW * scale));
  const h = Math.max(50, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: src, width: naturalW, height: naturalH };
  }
  ctx.drawImage(img, 0, 0, w, h);
  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.85),
    width: naturalW,
    height: naturalH,
  };
}

const inFlightEstimateMap = new Map<string, Promise<GeminiMarkerApiResult>>();
const recentEstimateCache = new Map<string, GeminiMarkerApiResult>();
const MAX_CACHE_ENTRIES = 24;

export function createCaptureDedupeKey(
  sideImageUrl: string,
  sideLandmarks: PoseLandmarkPoint[]
): string {
  const len = sideImageUrl.length;
  const head = sideImageUrl.slice(0, 64);
  const tail = sideImageUrl.slice(Math.max(0, len - 64));
  const ear = sideLandmarks[POSE_LANDMARK_INDEX.LEFT_EAR] ?? sideLandmarks[POSE_LANDMARK_INDEX.RIGHT_EAR];
  const lmSig = ear ? `${ear.x.toFixed(3)},${ear.y.toFixed(3)}` : 'none';
  return `cap:${len}:${head}:${tail}:lm${sideLandmarks.length}:${lmSig}`;
}

export function clearGeminiMarkerCacheForTesting(): void {
  inFlightEstimateMap.clear();
  recentEstimateCache.clear();
}

function cacheEstimateResult(key: string, result: GeminiMarkerApiResult): void {
  if (!result.ok && (result.code === 'NETWORK_ERROR' || result.code?.startsWith('HTTP_5'))) {
    // Do not cache transient network/server errors so a future manual or fresh capture retry can run
    return;
  }
  if (recentEstimateCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = recentEstimateCache.keys().next().value;
    if (firstKey) recentEstimateCache.delete(firstKey);
  }
  recentEstimateCache.set(key, result);
}

export async function estimateSideMarkersWithGemini(params: {
  sideImageUrl: string;
  imageWidth?: number;
  imageHeight?: number;
  sideLandmarks: PoseLandmarkPoint[];
  userConsented: boolean;
  dedupeKey?: string;
}): Promise<GeminiMarkerApiResult> {
  if (!params.userConsented) {
    return {
      ok: false,
      code: 'CONSENT_REQUIRED',
      errorMessage: 'AI 기준점 분석을 위해 측면 사진 전송 동의가 필요합니다.',
      validationReport: {
        isValid: false,
        tragusValid: false,
        c7Valid: false,
        acromionValid: false,
        facing: 'unknown',
        issues: ['사용자 동의 없음'],
      },
    };
  }

  if (!params.sideImageUrl || params.sideImageUrl.startsWith('demo://')) {
    return {
      ok: false,
      code: 'NO_REAL_SIDE_IMAGE',
      errorMessage: '실제 촬영된 측면 사진이 없어 AI 기준점 추정을 실행할 수 없습니다.',
      validationReport: {
        isValid: false,
        tragusValid: false,
        c7Valid: false,
        acromionValid: false,
        facing: 'unknown',
        issues: ['측면 사진 없음'],
      },
    };
  }

  const effectiveKey =
    params.dedupeKey || createCaptureDedupeKey(params.sideImageUrl, params.sideLandmarks);

  const cached = recentEstimateCache.get(effectiveKey);
  if (cached) {
    return cached;
  }

  const existingInFlight = inFlightEstimateMap.get(effectiveKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const runWithBoundedRetry = async (): Promise<GeminiMarkerApiResult> => {
    const prepared = await prepareUploadSideImageDataUrl(params.sideImageUrl);
    const width = params.imageWidth || prepared.width;
    const height = params.imageHeight || prepared.height;
    const hints = getPreferredSideHints(params.sideLandmarks);

    const requestBody = JSON.stringify({
      userConsented: true,
      imageDataUrl: prepared.dataUrl,
      imageWidth: width,
      imageHeight: height,
      mediapipeSideLandmarks: {
        side: hints.side,
        ear: hints.ear
          ? { x: hints.ear.x, y: hints.ear.y, visibility: hints.ear.visibility ?? null }
          : null,
        shoulder: hints.shoulder
          ? {
              x: hints.shoulder.x,
              y: hints.shoulder.y,
              visibility: hints.shoulder.visibility ?? null,
            }
          : null,
        hip: hints.hip
          ? { x: hints.hip.x, y: hints.hip.y, visibility: hints.hip.visibility ?? null }
          : null,
      },
    });

    const MAX_CLIENT_ATTEMPTS = 2;
    let lastFailure: GeminiMarkerApiResult | null = null;

    const envObj = (
      import.meta as { env?: { DEV?: boolean; VITE_API_BASE_URL?: string } }
    ).env;
    const isDev = Boolean(envObj?.DEV);
    const apiBase = (envObj?.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
    const shouldTryBackendApi = isDev || Boolean(apiBase);

    if (!shouldTryBackendApi) {
      return estimateViaFirebaseAiLogic({
        dataUrl: prepared.dataUrl,
        imageWidth: width,
        imageHeight: height,
        sideLandmarks: params.sideLandmarks,
      });
    }

    const endpointUrl = `${apiBase}/api/posture/estimate-side-markers`;

    for (let attempt = 1; attempt <= MAX_CLIENT_ATTEMPTS; attempt++) {
      try {
        const resp = await fetch(endpointUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: requestBody,
        });

        const payload = (await resp.json().catch(() => ({}))) as ServerMarkerResponse;

        if (!resp.ok || !payload.ok) {
          // On static hosting or when server lacks GEMINI_API_KEY, fall back to Firebase AI Logic
          const canUseFirebaseAiFallback =
            !apiBase &&
            (resp.status === 404 ||
              resp.status === 405 ||
              payload.code === 'MISSING_GEMINI_API_KEY');
          if (canUseFirebaseAiFallback) {
            return estimateViaFirebaseAiLogic({
              dataUrl: prepared.dataUrl,
              imageWidth: width,
              imageHeight: height,
              sideLandmarks: params.sideLandmarks,
            });
          }

          const msg =
            payload.error ||
            'AI 기준점 추정에 실패했습니다. 직접 기준점을 지정하거나 참고 지표를 확인해주세요.';
          const code = payload.code || `HTTP_${resp.status}`;
          lastFailure = {
            ok: false,
            code,
            errorMessage: msg,
            validationReport: {
              isValid: false,
              tragusValid: false,
              c7Valid: false,
              acromionValid: false,
              facing: 'unknown',
              issues: [msg],
            },
          };

          const isRetryableHttp = resp.status >= 500 || resp.status === 429;
          if (isRetryableHttp && attempt < MAX_CLIENT_ATTEMPTS) {
            await new Promise((r) => setTimeout(r, 600));
            continue;
          }
          return lastFailure;
        }

        const validated = validateEstimatedSideMarkers({
          raw: {
            facing: payload.facing,
            tragusVisible: payload.tragusVisible,
            c7Visible: payload.c7Visible,
            acromionVisible: payload.acromionVisible,
            tragus: payload.tragus,
            c7: payload.c7,
            acromion: payload.acromion,
            occlusionNote: payload.occlusionNote,
            model: payload.model,
            estimatedAt: payload.estimatedAt,
          },
          imageWidth: width,
          imageHeight: height,
          sideLandmarks: params.sideLandmarks,
        });

        if (!validated.markers) {
          return {
            ok: false,
            code: 'ANATOMICAL_VALIDATION_FAILED',
            errorMessage:
              validated.report.issues[0] ||
              '측면 사진에서 기준점이 가려져 자동 추정을 완료하지 못했습니다.',
            validationReport: validated.report,
          };
        }

        return {
          ok: true,
          markers: validated.markers,
          validationReport: validated.report,
        };
      } catch (err) {
        if (!apiBase) {
          return estimateViaFirebaseAiLogic({
            dataUrl: prepared.dataUrl,
            imageWidth: width,
            imageHeight: height,
            sideLandmarks: params.sideLandmarks,
          });
        }

        const msg =
          err instanceof Error
            ? `AI 분석 서버 연결 오류: ${err.message}`
            : 'AI 분석 서버에 연결하지 못했습니다.';
        lastFailure = {
          ok: false,
          code: 'NETWORK_ERROR',
          errorMessage: msg,
          validationReport: {
            isValid: false,
            tragusValid: false,
            c7Valid: false,
            acromionValid: false,
            facing: 'unknown',
            issues: [msg],
          },
        };
        if (attempt < MAX_CLIENT_ATTEMPTS) {
          await new Promise((r) => setTimeout(r, 600));
          continue;
        }
        return lastFailure;
      }
    }

    return (
      lastFailure ?? {
        ok: false,
        code: 'UNKNOWN_ERROR',
        errorMessage: 'AI 기준점 추정에 실패했습니다.',
        validationReport: {
          isValid: false,
          tragusValid: false,
          c7Valid: false,
          acromionValid: false,
          facing: 'unknown',
          issues: ['추정 실패'],
        },
      }
    );
  };

  const promise = runWithBoundedRetry()
    .then((result) => {
      cacheEstimateResult(effectiveKey, result);
      return result;
    })
    .finally(() => {
      inFlightEstimateMap.delete(effectiveKey);
    });

  inFlightEstimateMap.set(effectiveKey, promise);
  return promise;
}
