import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';

interface NormalizedPointInput {
  x: number;
  y: number;
  visibility?: number | null;
}

interface EstimateMarkersRequestBody {
  userConsented?: boolean;
  imageDataUrl?: string;
  imageWidth?: number;
  imageHeight?: number;
  mediapipeSideLandmarks?: {
    side?: 'left' | 'right' | 'none';
    ear?: NormalizedPointInput | null;
    shoulder?: NormalizedPointInput | null;
    hip?: NormalizedPointInput | null;
  };
}

interface RawGeminiMarkerPayload {
  facing?: string;
  tragusVisible?: boolean;
  c7Visible?: boolean;
  acromionVisible?: boolean;
  tragus?: { x?: number; y?: number } | null;
  c7?: { x?: number; y?: number } | null;
  acromion?: { x?: number; y?: number } | null;
  occlusionNote?: string | null;
}

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-4-hydrogen';
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

function isFiniteUnitCoord(pt: unknown): pt is { x: number; y: number } {
  if (!pt || typeof pt !== 'object') return false;
  const candidate = pt as Record<string, unknown>;
  const x = candidate.x;
  const y = candidate.y;
  return (
    typeof x === 'number' &&
    Number.isFinite(x) &&
    x >= 0.01 &&
    x <= 0.99 &&
    typeof y === 'number' &&
    Number.isFinite(y) &&
    y >= 0.01 &&
    y <= 0.99
  );
}

function sanitizeMpHint(pt: unknown): NormalizedPointInput | null {
  if (!pt || typeof pt !== 'object') return null;
  const candidate = pt as Record<string, unknown>;
  const x = candidate.x;
  const y = candidate.y;
  if (
    typeof x !== 'number' ||
    !Number.isFinite(x) ||
    x < 0 ||
    x > 1 ||
    typeof y !== 'number' ||
    !Number.isFinite(y) ||
    y < 0 ||
    y > 1
  ) {
    return null;
  }
  const vis =
    typeof candidate.visibility === 'number' && Number.isFinite(candidate.visibility)
      ? Number(candidate.visibility.toFixed(3))
      : null;
  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    visibility: vis,
  };
}

function parseDataUrl(raw: unknown): { mimeType: string; base64Data: string } | null {
  if (typeof raw !== 'string') return null;
  const match = raw.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const mimeType = match[1];
  const base64Data = match[2];
  if (!ALLOWED_IMAGE_MIME.has(mimeType)) return null;
  const approxBytes = Math.floor((base64Data.length * 3) / 4);
  if (approxBytes <= 0 || approxBytes > MAX_IMAGE_BYTES) return null;
  return { mimeType, base64Data };
}

function getConfiguredGeminiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return key;
}

function getAllowedCorsOrigins(): Set<string> {
  const origins = new Set<string>();
  const addOrigin = (raw?: string) => {
    const trimmed = raw?.trim();
    if (!trimmed) return;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        origins.add(parsed.origin);
      }
    } catch {
      // Ignore malformed origin entries
    }
  };

  addOrigin(process.env.APP_URL);
  const extra = process.env.ALLOWED_ORIGINS || '';
  for (const part of extra.split(',')) {
    addOrigin(part);
  }
  return origins;
}

async function startServer(): Promise<void> {
  const app = express();
  const allowedCorsOrigins = getAllowedCorsOrigins();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    // Allow Firebase Google signInWithPopup while protecting opener isolation
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    // Explicitly permit camera on own HTTPS origin for posture capture
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=()');
    next();
  });

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const reqOrigin = req.headers.origin;
    if (reqOrigin && allowedCorsOrigins.has(reqOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(getConfiguredGeminiKey()),
      model: GEMINI_MODEL,
    });
  });

  app.post('/api/posture/estimate-side-markers', async (req: Request, res: Response) => {
    const body = (req.body || {}) as EstimateMarkersRequestBody;

    if (body.userConsented !== true) {
      res.status(400).json({
        ok: false,
        code: 'CONSENT_REQUIRED',
        error: '측면 사진의 AI 기준점 추정에는 사용자 동의가 필요합니다.',
      });
      return;
    }

    const parsedImage = parseDataUrl(body.imageDataUrl);
    if (!parsedImage) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_IMAGE',
        error: '유효한 측면 JPEG/PNG/WebP 이미지 데이터(6MB 이하)가 필요합니다.',
      });
      return;
    }

    const imageWidth = Number(body.imageWidth);
    const imageHeight = Number(body.imageHeight);
    if (
      !Number.isFinite(imageWidth) ||
      !Number.isFinite(imageHeight) ||
      imageWidth < 50 ||
      imageHeight < 50 ||
      imageWidth > 10000 ||
      imageHeight > 10000
    ) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_DIMENSIONS',
        error: '유효한 이미지 가로·세로 크기 정보가 필요합니다.',
      });
      return;
    }

    const apiKey = getConfiguredGeminiKey();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        code: 'MISSING_GEMINI_API_KEY',
        error: '서버 환경에 GEMINI_API_KEY가 설정되어 있지 않아 AI 기준점 추정을 실행할 수 없습니다.',
      });
      return;
    }

    const mpSide =
      body.mediapipeSideLandmarks?.side === 'left' || body.mediapipeSideLandmarks?.side === 'right'
        ? body.mediapipeSideLandmarks.side
        : 'none';
    const mpEar = sanitizeMpHint(body.mediapipeSideLandmarks?.ear);
    const mpShoulder = sanitizeMpHint(body.mediapipeSideLandmarks?.shoulder);
    const mpHip = sanitizeMpHint(body.mediapipeSideLandmarks?.hip);

    const promptText = [
      'You are an anatomical landmark locator for standing lateral (side-view) posture photographs.',
      `Image dimensions: ${Math.round(imageWidth)}x${Math.round(imageHeight)} pixels.`,
      'Normalized image coordinate system: x in [0, 1] from left edge to right edge, y in [0, 1] from top edge to bottom edge.',
      '',
      'MediaPipe reference landmarks detected on this side photo (use ONLY as approximate spatial context; verify visually on the photo):',
      `- Dominant detected side: ${mpSide}`,
      `- Ear landmark: ${mpEar ? `x=${mpEar.x}, y=${mpEar.y}, vis=${mpEar.visibility ?? 'n/a'}` : 'not detected'}`,
      `- Shoulder landmark: ${mpShoulder ? `x=${mpShoulder.x}, y=${mpShoulder.y}, vis=${mpShoulder.visibility ?? 'n/a'}` : 'not detected'}`,
      `- Hip landmark: ${mpHip ? `x=${mpHip.x}, y=${mpHip.y}, vis=${mpHip.visibility ?? 'n/a'}` : 'not detected'}`,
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

    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const MAX_GEMINI_ATTEMPTS = 2; // 1 initial attempt + 1 bounded automatic retry
    let lastError: unknown = null;
    let lastCode = 'GEMINI_REQUEST_FAILED';

    for (let attempt = 1; attempt <= MAX_GEMINI_ATTEMPTS; attempt++) {
      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });

        const response = await ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: [
            {
              role: 'user',
              parts: [
                { text: promptText },
                {
                  inlineData: {
                    mimeType: parsedImage.mimeType,
                    data: parsedImage.base64Data,
                  },
                },
              ],
            },
          ],
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                facing: {
                  type: Type.STRING,
                  enum: ['left', 'right', 'unknown'],
                },
                tragusVisible: { type: Type.BOOLEAN },
                c7Visible: { type: Type.BOOLEAN },
                acromionVisible: { type: Type.BOOLEAN },
                tragus: {
                  type: Type.OBJECT,
                  nullable: true,
                  properties: {
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                  },
                },
                c7: {
                  type: Type.OBJECT,
                  nullable: true,
                  properties: {
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                  },
                },
                acromion: {
                  type: Type.OBJECT,
                  nullable: true,
                  properties: {
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                  },
                },
                occlusionNote: {
                  type: Type.STRING,
                  nullable: true,
                },
              },
              required: ['facing', 'tragusVisible', 'c7Visible', 'acromionVisible'],
            },
          },
        });

        const rawText = response.text?.trim();
        if (!rawText) {
          lastCode = 'EMPTY_GEMINI_RESPONSE';
          lastError = new Error('Empty response text from Gemini');
          if (attempt < MAX_GEMINI_ATTEMPTS) {
            await sleep(650);
            continue;
          }
          res.status(502).json({
            ok: false,
            code: 'EMPTY_GEMINI_RESPONSE',
            attemptsUsed: attempt,
            error: 'AI 응답이 비어 있어 기준점을 추정하지 못했습니다.',
          });
          return;
        }

        const parsed = JSON.parse(rawText) as RawGeminiMarkerPayload;
        const facing: 'left' | 'right' | 'unknown' =
          parsed.facing === 'left' || parsed.facing === 'right' ? parsed.facing : 'unknown';

        const tragus =
          parsed.tragusVisible === true && isFiniteUnitCoord(parsed.tragus)
            ? { x: Number(parsed.tragus.x.toFixed(4)), y: Number(parsed.tragus.y.toFixed(4)) }
            : null;
        const c7 =
          parsed.c7Visible === true && isFiniteUnitCoord(parsed.c7)
            ? { x: Number(parsed.c7.x.toFixed(4)), y: Number(parsed.c7.y.toFixed(4)) }
            : null;
        const acromion =
          parsed.acromionVisible === true && isFiniteUnitCoord(parsed.acromion)
            ? { x: Number(parsed.acromion.x.toFixed(4)), y: Number(parsed.acromion.y.toFixed(4)) }
            : null;

        const recaptureRecommended = !c7 || (!tragus && !acromion);

        res.json({
          ok: true,
          model: GEMINI_MODEL,
          estimatedAt: new Date().toISOString(),
          attemptsUsed: attempt,
          recaptureRecommended,
          facing,
          tragusVisible: Boolean(tragus),
          c7Visible: Boolean(c7),
          acromionVisible: Boolean(acromion),
          tragus,
          c7,
          acromion,
          occlusionNote:
            typeof parsed.occlusionNote === 'string' && parsed.occlusionNote.trim()
              ? parsed.occlusionNote.trim().slice(0, 220)
              : undefined,
        });
        return;
      } catch (error) {
        lastError = error;
        const message = error instanceof Error ? error.message : String(error);
        const status =
          typeof (error as { status?: unknown })?.status === 'number'
            ? (error as { status: number }).status
            : undefined;
        console.error(
          `[estimate-side-markers] Gemini error (attempt ${attempt}/${MAX_GEMINI_ATTEMPTS}):`,
          status ?? 'unknown',
          message.slice(0, 300)
        );
        const isQuota =
          status === 429 || message.includes('429') || message.toLowerCase().includes('quota');
        const isAuth =
          status === 401 ||
          status === 403 ||
          message.includes('401') ||
          message.includes('403') ||
          message.toLowerCase().includes('api key') ||
          message.toLowerCase().includes('permission_denied');

        lastCode = isQuota
          ? 'GEMINI_QUOTA_EXCEEDED'
          : isAuth
          ? 'GEMINI_AUTH_ERROR'
          : 'GEMINI_REQUEST_FAILED';

        if (!isAuth && attempt < MAX_GEMINI_ATTEMPTS) {
          await sleep(isQuota ? 900 : 650);
          continue;
        }

        const safeDetail = message
          .replace(/AIza[0-9A-Za-z_-]+/g, '[REDACTED]')
          .slice(0, 220);

        res.status(isQuota ? 429 : isAuth ? 403 : 502).json({
          ok: false,
          code: lastCode,
          attemptsUsed: attempt,
          upstreamStatus: status ?? null,
          detail: safeDetail,
          error: isQuota
            ? 'AI 분석 요청이 일시적으로 많습니다. 잠시 후 다시 시도하거나 직접 기준점을 지정해주세요.'
            : isAuth
            ? 'Gemini API 키 인증에 실패했습니다. 직접 기준점을 지정해주세요.'
            : '측면 사진 AI 기준점 추정 중 일시적인 오류가 발생했습니다.',
        });
        return;
      }
    }

    res.status(502).json({
      ok: false,
      code: lastCode,
      error:
        lastError instanceof Error
          ? '측면 사진 AI 기준점 추정 중 일시적인 오류가 발생했습니다.'
          : 'AI 기준점 추정 요청을 완료하지 못했습니다.',
    });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({
      ok: false,
      code: 'API_NOT_FOUND',
      error: '요청한 API 경로를 찾을 수 없습니다.',
    });
  });

  const httpServer = http.createServer(app);
  httpServer.requestTimeout = 135_000;
  httpServer.headersTimeout = 136_000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          maxAge: '30d',
          setHeaders: (res, filePath) => {
            const base = path.basename(filePath);
            if (
              base === 'index.html' ||
              base === 'sw.js' ||
              base === 'registerSW.js' ||
              base === 'manifest.webmanifest'
            ) {
              res.setHeader('Cache-Control', 'no-cache');
            }
          },
        })
      );
      app.use((req: Request, res: Response, next: NextFunction) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          next();
          return;
        }
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(path.join(distDir, 'index.html'));
      });
    } else {
      console.warn('[server] dist directory not found. Run "npm run build" before starting in production.');
      app.use((_req: Request, res: Response) => {
        res.status(503).send('Production build not found. Run "npm run build" first.');
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
