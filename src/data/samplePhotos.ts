import sampleFrontPhoto from '../assets/images/posture_sample_front_1795790831052.jpg';
import sampleSidePhoto from '../assets/images/posture_sample_side_1795790832198.jpg';
import demoSeniorFrontPhoto from '../assets/images/senior_demo_front_1796041545647.jpg';
import demoSeniorSidePhoto from '../assets/images/senior_demo_side_1796041546480.jpg';
import { PostureAnalysisRecord, SeniorSimulationView } from '../types';

export function resolvePublicAssetPath(relativePath: string): string {
  const rawBase = import.meta.env.BASE_URL || './';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const cleanRel = relativePath.replace(/^\/+/, '');
  return `${normalizedBase}${cleanRel}`;
}

export const DEMO_POSTURE_PUBLIC_FILES = {
  currentFront: 'demo/posture/current-front.webp',
  currentSide: 'demo/posture/current-side.webp',
  seniorFront: 'demo/posture/senior-front.webp',
  seniorSide: 'demo/posture/senior-side.webp',
} as const;

export const DEMO_POSTURE_PUBLIC_PATHS = {
  currentFront: resolvePublicAssetPath(DEMO_POSTURE_PUBLIC_FILES.currentFront),
  currentSide: resolvePublicAssetPath(DEMO_POSTURE_PUBLIC_FILES.currentSide),
  seniorFront: resolvePublicAssetPath(DEMO_POSTURE_PUBLIC_FILES.seniorFront),
  seniorSide: resolvePublicAssetPath(DEMO_POSTURE_PUBLIC_FILES.seniorSide),
} as const;

export type DemoPostureFileKey = keyof typeof DEMO_POSTURE_PUBLIC_FILES;

export interface DemoPostureFileStatus {
  key: DemoPostureFileKey;
  label: string;
  repoPath: string;
  publicUrl: string;
  exists: boolean;
}

export const DEMO_POSTURE_ASSET_SPECS: {
  key: DemoPostureFileKey;
  label: string;
  repoPath: string;
  publicUrl: string;
}[] = [
  {
    key: 'currentFront',
    label: '현재 정면 사진',
    repoPath: 'public/demo/posture/current-front.webp',
    publicUrl: DEMO_POSTURE_PUBLIC_PATHS.currentFront,
  },
  {
    key: 'currentSide',
    label: '현재 측면 사진',
    repoPath: 'public/demo/posture/current-side.webp',
    publicUrl: DEMO_POSTURE_PUBLIC_PATHS.currentSide,
  },
  {
    key: 'seniorFront',
    label: '노년기 정면 사진',
    repoPath: 'public/demo/posture/senior-front.webp',
    publicUrl: DEMO_POSTURE_PUBLIC_PATHS.seniorFront,
  },
  {
    key: 'seniorSide',
    label: '노년기 측면 사진',
    repoPath: 'public/demo/posture/senior-side.webp',
    publicUrl: DEMO_POSTURE_PUBLIC_PATHS.seniorSide,
  },
];

// Legacy bundled sample images retained strictly as compatibility fallback for demo mode
export const LEGACY_SAMPLE_FRONT_PHOTO_URL = sampleFrontPhoto;
export const LEGACY_SAMPLE_SIDE_PHOTO_URL = sampleSidePhoto;
export const LEGACY_DEMO_SENIOR_FRONT_URL = demoSeniorFrontPhoto;
export const LEGACY_DEMO_SENIOR_SIDE_URL = demoSeniorSidePhoto;

export const SAMPLE_FRONT_PHOTO_URL = DEMO_POSTURE_PUBLIC_PATHS.currentFront;
export const SAMPLE_SIDE_PHOTO_URL = DEMO_POSTURE_PUBLIC_PATHS.currentSide;
export const DEMO_SENIOR_FRONT_PHOTO_URL = DEMO_POSTURE_PUBLIC_PATHS.seniorFront;
export const DEMO_SENIOR_SIDE_PHOTO_URL = DEMO_POSTURE_PUBLIC_PATHS.seniorSide;

export function getDemoSeniorPhotoUrl(view: SeniorSimulationView): string {
  return view === 'front' ? DEMO_SENIOR_FRONT_PHOTO_URL : DEMO_SENIOR_SIDE_PHOTO_URL;
}

export function getLegacyDemoSeniorPhotoUrl(view: SeniorSimulationView): string {
  return view === 'front' ? LEGACY_DEMO_SENIOR_FRONT_URL : LEGACY_DEMO_SENIOR_SIDE_URL;
}

export function getLegacyDemoCurrentPhotoUrl(view: SeniorSimulationView): string {
  return view === 'front' ? LEGACY_SAMPLE_FRONT_PHOTO_URL : LEGACY_SAMPLE_SIDE_PHOTO_URL;
}

async function probeImageAssetExists(url: string): Promise<boolean> {
  try {
    const resp = await fetch(url, { method: 'GET', cache: 'no-store' });
    if (!resp.ok) return false;
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    // Guard against SPA index.html fallback returning 200 text/html for missing static files
    if (!ct.startsWith('image/')) return false;
    return true;
  } catch {
    return false;
  }
}

export async function checkDemoPostureFilesAvailability(): Promise<DemoPostureFileStatus[]> {
  const results = await Promise.all(
    DEMO_POSTURE_ASSET_SPECS.map(async (spec) => ({
      ...spec,
      exists: await probeImageAssetExists(spec.publicUrl),
    }))
  );
  return results;
}

export interface ResolvedRecordPhotos {
  frontUrl: string;
  sideUrl: string;
  fallbackFrontUrl?: string;
  fallbackSideUrl?: string;
  isRealCapture: boolean;
}

function isUsableImageUrl(url?: string): url is string {
  return Boolean(url && !url.startsWith('demo://'));
}

export function resolveRecordPhotos(record: PostureAnalysisRecord): ResolvedRecordPhotos {
  const isDemo = record.source === 'demo';
  const customFront = isUsableImageUrl(record.frontPreviewUrl)
    ? record.frontPreviewUrl
    : isUsableImageUrl(record.frontImageUrl)
    ? record.frontImageUrl
    : isUsableImageUrl(record.frontImageRef)
    ? record.frontImageRef
    : isUsableImageUrl(record.photoRefs?.front)
    ? record.photoRefs?.front
    : null;

  const customSide = isUsableImageUrl(record.sidePreviewUrl)
    ? record.sidePreviewUrl
    : isUsableImageUrl(record.sideImageUrl)
    ? record.sideImageUrl
    : isUsableImageUrl(record.sideImageRef)
    ? record.sideImageRef
    : isUsableImageUrl(record.photoRefs?.side)
    ? record.photoRefs?.side
    : null;

  if (isDemo) {
    return {
      frontUrl: SAMPLE_FRONT_PHOTO_URL,
      sideUrl: SAMPLE_SIDE_PHOTO_URL,
      fallbackFrontUrl: LEGACY_SAMPLE_FRONT_PHOTO_URL,
      fallbackSideUrl: LEGACY_SAMPLE_SIDE_PHOTO_URL,
      isRealCapture: false,
    };
  }

  return {
    frontUrl: customFront ?? '',
    sideUrl: customSide ?? '',
    isRealCapture: Boolean(customFront && customSide),
  };
}
