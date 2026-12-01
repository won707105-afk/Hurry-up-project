import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  FirestoreRawDocSnapshot,
  recordMarkerUpdateDebug,
  recordPreSaveDebug,
  recordSaveResultDebug,
} from './poseDebugService';
import { buildEmptyFitnessResult } from '../config/postureCriteria';
import {
  DEFAULT_FITNESS_INPUT,
  DEFAULT_NOTIFICATIONS,
  DEFAULT_SURVEY_RESPONSE,
  DEFAULT_USER_PROFILE,
  DEFAULT_WEEKLY_PLAN,
} from '../data/demoData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  CustomWorkout,
  FitnessAssessmentResult,
  FitnessSurveyResponse,
  NationalFitness100Input,
  NotificationItem,
  NotificationSettings,
  OnboardingStep,
  PoseLandmarkPoint,
  PostureAnalysisRecord,
  RecommendationSnapshot,
  SeniorSimulationRecord,
  UserProfile,
  WeeklyPlanDay,
  WorkoutBehaviorLog,
  WorkoutIntensity,
  WorkoutLogEntry,
  WorkoutMission,
} from '../types';
import { DEFAULT_NOTIFICATION_SETTINGS } from './workoutNotificationService';

export interface FirestoreUserDoc {
  uid: string;
  email: string;
  nickname: string;
  level: number;
  age: number;
  gender: '여성' | '남성';
  heightCm: number;
  weightKg: number;
  skeletalMuscleKg: number;
  bodyFatPct: number;
  goalType: UserProfile['goalType'];
  goalLabel: string;
  weeklyFrequency: UserProfile['weeklyFrequency'];
  hasCompletedOnboarding: boolean;
  onboardingStep: OnboardingStep;
  fitnessResult: FitnessAssessmentResult;
  fitnessInput: NationalFitness100Input;
  surveyResponse: FitnessSurveyResponse;
  weeklyPlan: WeeklyPlanDay[];
  bookmarkedWorkouts: string[];
  notifications: NotificationItem[];
  notificationSettings: NotificationSettings;
  dispatchedAlertKeys: string[];
  latestRecommendationSnapshot?: RecommendationSnapshot;
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

function stripUndefined<T>(value: T): T {
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : null) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function clampString(value: string, maxLen: number, fallback = ''): string {
  const trimmed = (value || fallback).trim();
  return (trimmed || fallback).slice(0, maxLen);
}

function clampFiniteOrNull(
  value: number | null | undefined,
  min: number,
  max: number
): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.max(min, Math.min(max, value));
}

function clampDimension(value: number | undefined): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return undefined;
  return Math.max(1, Math.min(10000, Math.round(value)));
}

const VALID_ONBOARDING_STEPS: ReadonlySet<OnboardingStep> = new Set<OnboardingStep>([
  'welcome',
  'login',
  'capture_front',
  'capture_side',
  'analyzing',
  'posture_result',
  'posture_detail',
  'senior_simulation',
  'fitness_choice',
  'fitness_input',
  'fitness_survey',
  'goal_setting',
  'fitness_result',
  'workout_recommend',
  'onboarding_done',
]);

const VALID_GOAL_TYPES = new Set<UserProfile['goalType']>([
  'posture',
  'health',
  'athletic',
  'body',
  'stress',
]);

const VALID_FREQUENCIES = new Set<UserProfile['weeklyFrequency']>([
  '주 1~2회',
  '주 3~4회',
  '주 5회+',
]);

function buildDefaultUserDoc(
  firebaseUser: User,
  overrides?: { nickname?: string; email?: string; hasCompletedOnboarding?: boolean }
): FirestoreUserDoc {
  const uid = firebaseUser.uid;
  const email = clampString(
    overrides?.email || firebaseUser.email || `${uid.slice(0, 8)}@heoriup.kr`,
    200,
    'user@heoriup.kr'
  );
  const defaultNickFromEmail = email.includes('@') ? email.split('@')[0] : '회원';
  const nickname = clampString(
    overrides?.nickname || firebaseUser.displayName || defaultNickFromEmail,
    40,
    DEFAULT_USER_PROFILE.nickname
  );
  const completed = Boolean(overrides?.hasCompletedOnboarding);

  return {
    uid,
    email,
    nickname,
    level: DEFAULT_USER_PROFILE.level,
    age: DEFAULT_USER_PROFILE.age,
    gender: DEFAULT_USER_PROFILE.gender,
    heightCm: DEFAULT_USER_PROFILE.heightCm,
    weightKg: DEFAULT_USER_PROFILE.weightKg,
    skeletalMuscleKg: DEFAULT_USER_PROFILE.skeletalMuscleKg,
    bodyFatPct: DEFAULT_USER_PROFILE.bodyFatPct,
    goalType: DEFAULT_USER_PROFILE.goalType,
    goalLabel: DEFAULT_USER_PROFILE.goalLabel,
    weeklyFrequency: DEFAULT_USER_PROFILE.weeklyFrequency,
    hasCompletedOnboarding: completed,
    onboardingStep: completed ? 'onboarding_done' : 'capture_front',
    fitnessResult: buildEmptyFitnessResult(),
    fitnessInput: DEFAULT_FITNESS_INPUT,
    surveyResponse: DEFAULT_SURVEY_RESPONSE,
    weeklyPlan: DEFAULT_WEEKLY_PLAN,
    bookmarkedWorkouts: ['pilates', 'chin_tuck'],
    notifications: DEFAULT_NOTIFICATIONS,
    notificationSettings: { ...DEFAULT_NOTIFICATION_SETTINGS },
    dispatchedAlertKeys: [],
  };
}

function normalizeUserDoc(
  raw: Record<string, unknown>,
  firebaseUser: User,
  overrides?: { nickname?: string; email?: string }
): FirestoreUserDoc {
  const base = buildDefaultUserDoc(firebaseUser, overrides);
  const rawStep = typeof raw.onboardingStep === 'string' ? (raw.onboardingStep as OnboardingStep) : base.onboardingStep;
  const safeStep: OnboardingStep = VALID_ONBOARDING_STEPS.has(rawStep) ? rawStep : base.onboardingStep;

  return {
    uid: firebaseUser.uid,
    email: typeof raw.email === 'string' && raw.email.trim().length >= 3 ? clampString(raw.email, 200, base.email) : base.email,
    nickname: typeof raw.nickname === 'string' && raw.nickname.trim().length >= 1 ? clampString(raw.nickname, 40, base.nickname) : base.nickname,
    level: typeof raw.level === 'number' && raw.level >= 1 ? raw.level : base.level,
    age: typeof raw.age === 'number' && raw.age >= 10 && raw.age <= 120 ? raw.age : base.age,
    gender: raw.gender === '여성' || raw.gender === '남성' ? raw.gender : base.gender,
    heightCm: typeof raw.heightCm === 'number' && raw.heightCm >= 100 && raw.heightCm <= 250 ? raw.heightCm : base.heightCm,
    weightKg: typeof raw.weightKg === 'number' && raw.weightKg >= 20 && raw.weightKg <= 300 ? raw.weightKg : base.weightKg,
    skeletalMuscleKg:
      typeof raw.skeletalMuscleKg === 'number' && raw.skeletalMuscleKg >= 5 && raw.skeletalMuscleKg <= 150
        ? raw.skeletalMuscleKg
        : base.skeletalMuscleKg,
    bodyFatPct:
      typeof raw.bodyFatPct === 'number' && raw.bodyFatPct >= 2 && raw.bodyFatPct <= 80
        ? raw.bodyFatPct
        : base.bodyFatPct,
    goalType:
      typeof raw.goalType === 'string' && VALID_GOAL_TYPES.has(raw.goalType as UserProfile['goalType'])
        ? (raw.goalType as UserProfile['goalType'])
        : base.goalType,
    goalLabel:
      typeof raw.goalLabel === 'string' && raw.goalLabel.trim().length >= 1
        ? clampString(raw.goalLabel, 100, base.goalLabel)
        : base.goalLabel,
    weeklyFrequency:
      typeof raw.weeklyFrequency === 'string' && VALID_FREQUENCIES.has(raw.weeklyFrequency as UserProfile['weeklyFrequency'])
        ? (raw.weeklyFrequency as UserProfile['weeklyFrequency'])
        : base.weeklyFrequency,
    hasCompletedOnboarding:
      typeof raw.hasCompletedOnboarding === 'boolean' ? raw.hasCompletedOnboarding : base.hasCompletedOnboarding,
    onboardingStep: safeStep,
    fitnessResult:
      raw.fitnessResult && typeof raw.fitnessResult === 'object'
        ? (raw.fitnessResult as FitnessAssessmentResult)
        : base.fitnessResult,
    fitnessInput:
      raw.fitnessInput && typeof raw.fitnessInput === 'object'
        ? (raw.fitnessInput as NationalFitness100Input)
        : base.fitnessInput,
    surveyResponse:
      raw.surveyResponse && typeof raw.surveyResponse === 'object'
        ? (raw.surveyResponse as FitnessSurveyResponse)
        : base.surveyResponse,
    weeklyPlan:
      Array.isArray(raw.weeklyPlan) && raw.weeklyPlan.length === 7
        ? (raw.weeklyPlan as WeeklyPlanDay[])
        : base.weeklyPlan,
    bookmarkedWorkouts: Array.isArray(raw.bookmarkedWorkouts)
      ? (raw.bookmarkedWorkouts.filter((x): x is string => typeof x === 'string').slice(0, 30))
      : base.bookmarkedWorkouts,
    notifications: Array.isArray(raw.notifications)
      ? (raw.notifications.slice(0, 20) as NotificationItem[])
      : base.notifications,
    notificationSettings:
      raw.notificationSettings && typeof raw.notificationSettings === 'object'
        ? {
            ...DEFAULT_NOTIFICATION_SETTINGS,
            ...(raw.notificationSettings as Partial<NotificationSettings>),
          }
        : base.notificationSettings,
    dispatchedAlertKeys: Array.isArray(raw.dispatchedAlertKeys)
      ? raw.dispatchedAlertKeys.filter((x): x is string => typeof x === 'string').slice(-60)
      : base.dispatchedAlertKeys,
    latestRecommendationSnapshot:
      raw.latestRecommendationSnapshot && typeof raw.latestRecommendationSnapshot === 'object'
        ? (raw.latestRecommendationSnapshot as RecommendationSnapshot)
        : undefined,
  };
}

function hasAllRequiredRuleFields(raw: Record<string, unknown>, uid: string): boolean {
  return (
    raw.uid === uid &&
    typeof raw.email === 'string' &&
    raw.email.length >= 3 &&
    typeof raw.nickname === 'string' &&
    raw.nickname.length >= 1 &&
    typeof raw.level === 'number' &&
    typeof raw.age === 'number' &&
    (raw.gender === '여성' || raw.gender === '남성') &&
    typeof raw.heightCm === 'number' &&
    typeof raw.weightKg === 'number' &&
    typeof raw.skeletalMuscleKg === 'number' &&
    typeof raw.bodyFatPct === 'number' &&
    typeof raw.goalType === 'string' &&
    VALID_GOAL_TYPES.has(raw.goalType as UserProfile['goalType']) &&
    typeof raw.goalLabel === 'string' &&
    raw.goalLabel.length >= 1 &&
    typeof raw.weeklyFrequency === 'string' &&
    VALID_FREQUENCIES.has(raw.weeklyFrequency as UserProfile['weeklyFrequency']) &&
    typeof raw.hasCompletedOnboarding === 'boolean' &&
    typeof raw.onboardingStep === 'string' &&
    raw.onboardingStep.length >= 1 &&
    Boolean(raw.createdAt) &&
    Boolean(raw.updatedAt)
  );
}

async function seedInitialSampleDataSafely(_uid: string): Promise<void> {
  // Real authenticated users must only see their own actual posture & workout measurements.
  // Demo posture records are strictly isolated to guest demo mode.
}

const inFlightEnsureMap = new Map<
  string,
  Promise<{ docData: FirestoreUserDoc; isNew: boolean; recovered: boolean }>
>();

export async function ensureUserAccountDoc(
  firebaseUser: User,
  overrides?: { nickname?: string; email?: string; hasCompletedOnboarding?: boolean }
): Promise<{ docData: FirestoreUserDoc; isNew: boolean; recovered: boolean }> {
  const uid = firebaseUser.uid;
  const existingPromise = inFlightEnsureMap.get(uid);
  if (existingPromise) {
    return existingPromise;
  }

  const run = async (): Promise<{ docData: FirestoreUserDoc; isNew: boolean; recovered: boolean }> => {
    const userPath = `users/${uid}`;
    const ref = doc(db, 'users', uid);

    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const raw = snap.data() as Record<string, unknown>;
        const normalized = normalizeUserDoc(raw, firebaseUser, overrides);

        // If existing document was incomplete/missing required fields (e.g. created outside schema),
        // safely rebuild it so all future rule-validated updates succeed.
        if (!hasAllRequiredRuleFields(raw, uid)) {
          await deleteDoc(ref);
          await setDoc(ref, {
            ...stripUndefined(normalized),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await seedInitialSampleDataSafely(uid);
          return { docData: normalized, isNew: false, recovered: true };
        }

        return { docData: normalized, isNew: false, recovered: false };
      }

      const newDoc = buildDefaultUserDoc(firebaseUser, overrides);

      await setDoc(ref, {
        ...stripUndefined(newDoc),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Seed initial posture history & sample workout log non-blockingly after user doc exists
      await seedInitialSampleDataSafely(uid);

      return { docData: newDoc, isNew: true, recovered: true };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
  };

  const promise = run().finally(() => {
    inFlightEnsureMap.delete(uid);
  });
  inFlightEnsureMap.set(uid, promise);
  return promise;
}

export function subscribeUserAccount(
  firebaseUser: User,
  onData: (data: FirestoreUserDoc) => void,
  onError?: (error: Error) => void
): () => void {
  const uid = firebaseUser.uid;
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  return onSnapshot(
    ref,
    (snapshot) => {
      if (snapshot.exists()) {
        onData(normalizeUserDoc(snapshot.data() as Record<string, unknown>, firebaseUser));
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export function subscribePostureRecords(
  uid: string,
  onData: (records: PostureAnalysisRecord[]) => void,
  onError?: (error: Error) => void
): () => void {
  const path = `users/${uid}/postureRecords`;
  const q = query(
    collection(db, 'users', uid, 'postureRecords'),
    where('uid', '==', uid)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => {
          const data = d.data() as PostureAnalysisRecord;
          const frontRef = data.frontImageRef || data.photoRefs?.front;
          const sideRef = data.sideImageRef || data.photoRefs?.side;
          return {
            ...data,
            frontImageUrl: data.frontImageUrl || frontRef,
            sideImageUrl: data.sideImageUrl || sideRef,
            frontImageWidth: data.frontImageWidth ?? data.imageDimensions?.front?.width,
            frontImageHeight: data.frontImageHeight ?? data.imageDimensions?.front?.height,
            sideImageWidth: data.sideImageWidth ?? data.imageDimensions?.side?.width,
            sideImageHeight: data.sideImageHeight ?? data.imageDimensions?.side?.height,
          };
        })
        .sort((a, b) => a.timestamp - b.timestamp);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export function subscribeWorkoutLogs(
  uid: string,
  onData: (logs: WorkoutLogEntry[]) => void,
  onError?: (error: Error) => void
): () => void {
  const path = `users/${uid}/workoutLogs`;
  const q = query(
    collection(db, 'users', uid, 'workoutLogs'),
    where('uid', '==', uid)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as WorkoutLogEntry)
        .sort((a, b) => (b.id > a.id ? 1 : -1));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function updateUserProfileInFirestore(
  uid: string,
  patch: Partial<
    Pick<
      UserProfile,
      'nickname' | 'age' | 'gender' | 'heightCm' | 'weightKg' | 'skeletalMuscleKg' | 'bodyFatPct'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  const sanitized: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.nickname !== undefined) sanitized.nickname = clampString(patch.nickname, 40, '회원');
  if (patch.age !== undefined) sanitized.age = Math.max(10, Math.min(120, Number(patch.age)));
  if (patch.gender !== undefined) sanitized.gender = patch.gender;
  if (patch.heightCm !== undefined) sanitized.heightCm = Math.max(100, Math.min(250, Number(patch.heightCm)));
  if (patch.weightKg !== undefined) sanitized.weightKg = Math.max(20, Math.min(300, Number(patch.weightKg)));
  if (patch.skeletalMuscleKg !== undefined) {
    sanitized.skeletalMuscleKg = Math.max(5, Math.min(150, Number(patch.skeletalMuscleKg)));
  }
  if (patch.bodyFatPct !== undefined) sanitized.bodyFatPct = Math.max(2, Math.min(80, Number(patch.bodyFatPct)));

  try {
    await updateDoc(doc(db, 'users', uid), sanitized);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserGoalInFirestore(
  uid: string,
  patch: Pick<UserProfile, 'goalType' | 'goalLabel' | 'weeklyFrequency'>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      goalType: patch.goalType,
      goalLabel: clampString(patch.goalLabel, 100, '바른 자세와 체력 향상'),
      weeklyFrequency: patch.weeklyFrequency,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOnboardingAndFitnessInFirestore(
  uid: string,
  patch: Partial<{
    hasCompletedOnboarding: boolean;
    onboardingStep: OnboardingStep;
    fitnessResult: FitnessAssessmentResult;
    fitnessInput: NationalFitness100Input;
    surveyResponse: FitnessSurveyResponse;
  }>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...stripUndefined(patch),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateWorkoutPlanAndBookmarksInFirestore(
  uid: string,
  patch: Partial<{
    weeklyPlan: WeeklyPlanDay[];
    bookmarkedWorkouts: string[];
  }>
): Promise<void> {
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.weeklyPlan !== undefined) {
    payload.weeklyPlan = stripUndefined(patch.weeklyPlan.slice(0, 7));
  }
  if (patch.bookmarkedWorkouts !== undefined) {
    payload.bookmarkedWorkouts = patch.bookmarkedWorkouts.slice(0, 30);
  }
  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateNotificationsInFirestore(
  uid: string,
  patch: Partial<{
    notifications: NotificationItem[];
    notificationSettings: NotificationSettings;
    dispatchedAlertKeys: string[];
  }>
): Promise<void> {
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.notifications !== undefined) {
    payload.notifications = stripUndefined(patch.notifications.slice(0, 20));
  }
  if (patch.notificationSettings !== undefined) {
    payload.notificationSettings = stripUndefined(patch.notificationSettings);
  }
  if (patch.dispatchedAlertKeys !== undefined) {
    payload.dispatchedAlertKeys = patch.dispatchedAlertKeys
      .filter((k) => typeof k === 'string')
      .slice(-60);
  }
  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveRecommendationSnapshotToFirestore(
  uid: string,
  snapshot: RecommendationSnapshot
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      latestRecommendationSnapshot: stripUndefined(snapshot),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function sanitizePhotoRef(raw?: string): string | undefined {
  if (!raw || raw.startsWith('demo://')) return undefined;
  if (raw.length > 115000) return undefined;
  return raw;
}

function sanitizeLandmarks(pts?: PoseLandmarkPoint[]): PoseLandmarkPoint[] | undefined {
  if (!pts || pts.length === 0) return undefined;
  return pts.slice(0, 33).map((p) => ({
    x: Number(Number(p.x || 0).toFixed(5)),
    y: Number(Number(p.y || 0).toFixed(5)),
    z: typeof p.z === 'number' && Number.isFinite(p.z) ? Number(p.z.toFixed(5)) : null,
    visibility:
      typeof p.visibility === 'number' && Number.isFinite(p.visibility)
        ? Number(p.visibility.toFixed(3))
        : 0,
    presence:
      typeof p.presence === 'number' && Number.isFinite(p.presence)
        ? Number(p.presence.toFixed(3))
        : null,
  }));
}

export async function savePostureRecordToFirestore(
  uid: string,
  record: PostureAnalysisRecord
): Promise<void> {
  const safeId = sanitizeId(record.id);
  const path = `users/${uid}/postureRecords/${safeId}`;
  const frontRef = sanitizePhotoRef(record.frontImageRef ?? record.photoRefs?.front ?? record.frontImageUrl);
  const sideRef = sanitizePhotoRef(record.sideImageRef ?? record.photoRefs?.side ?? record.sideImageUrl);
  const photoRefs =
    frontRef || sideRef
      ? {
          ...(frontRef ? { front: frontRef } : {}),
          ...(sideRef ? { side: sideRef } : {}),
        }
      : undefined;

  const imageDimensions =
    record.imageDimensions ??
    (record.frontImageWidth || record.sideImageWidth
      ? {
          ...(record.frontImageWidth && record.frontImageHeight
            ? { front: { width: record.frontImageWidth, height: record.frontImageHeight } }
            : {}),
          ...(record.sideImageWidth && record.sideImageHeight
            ? { side: { width: record.sideImageWidth, height: record.sideImageHeight } }
            : {}),
        }
      : undefined);

  const preSaveWithoutSentinel = stripUndefined({
    id: safeId,
    uid,
    dateLabel: clampString(record.dateLabel, 20, '오늘'),
    timeLabel: record.timeLabel ? clampString(record.timeLabel, 20, '') : undefined,
    fullDateLabel: clampString(record.fullDateLabel, 40, record.dateLabel),
    measuredAt: record.measuredAt ? clampString(record.measuredAt, 40, '') : undefined,
    timestamp: Number(record.timestamp) || Date.now(),
    overallScore: clampFiniteOrNull(record.overallScore, 0, 100),
    overallStatus: record.overallStatus,
    source: record.source,
    criteriaVersion: record.criteriaVersion ? clampString(record.criteriaVersion, 40, '') : undefined,
    analysisVersion: record.analysisVersion ? clampString(record.analysisVersion, 40, '') : undefined,
    schemaVersion: record.schemaVersion ? clampString(record.schemaVersion, 40, '') : undefined,
    photoRefs,
    frontImageRef: frontRef,
    sideImageRef: sideRef,
    imageDimensions,
    frontImageWidth: clampDimension(record.frontImageWidth),
    frontImageHeight: clampDimension(record.frontImageHeight),
    sideImageWidth: clampDimension(record.sideImageWidth),
    sideImageHeight: clampDimension(record.sideImageHeight),
    frontLandmarks: sanitizeLandmarks(record.frontLandmarks),
    sideLandmarks: sanitizeLandmarks(record.sideLandmarks),
    anatomicalMarkers: record.anatomicalMarkers,
    aiEstimatedMarkers: record.aiEstimatedMarkers,
    markerSource: record.markerSource,
    cvaDeg: clampFiniteOrNull(record.cvaDeg, 0, 180),
    fsaDeg: clampFiniteOrNull(record.fsaDeg, 0, 180),
    measurementMethod: record.measurementMethod ? clampString(record.measurementMethod, 60, '') : undefined,
    validationStatus: record.validationStatus,
    markerValidationReport: record.markerValidationReport,
    aiConsentAccepted: record.aiConsentAccepted,
    frontMetrics: record.frontMetrics,
    sideMetrics: record.sideMetrics,
    items: record.items,
    kneeAlignment: record.kneeAlignment,
    fitnessSnapshot: record.fitnessSnapshot,
    summaryTip: clampString(record.summaryTip, 300, ''),
  });

  recordPreSaveDebug({
    recordId: safeId,
    path,
    payload: {
      ...preSaveWithoutSentinel,
      createdAt: '[serverTimestamp()]',
    } as Record<string, unknown>,
  });

  const payload = {
    ...preSaveWithoutSentinel,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'postureRecords', safeId), payload);
    recordSaveResultDebug({ recordId: safeId, status: 'success' });
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    recordSaveResultDebug({ recordId: safeId, status: 'error', errorMessage: errMsg });
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePostureRecordMarkersInFirestore(
  uid: string,
  record: PostureAnalysisRecord
): Promise<void> {
  const safeId = sanitizeId(record.id);
  const path = `users/${uid}/postureRecords/${safeId}`;
  const preUpdateWithoutSentinel = stripUndefined({
    anatomicalMarkers: record.anatomicalMarkers,
    aiEstimatedMarkers: record.aiEstimatedMarkers,
    markerSource: record.markerSource,
    cvaDeg: clampFiniteOrNull(record.cvaDeg, 0, 180),
    fsaDeg: clampFiniteOrNull(record.fsaDeg, 0, 180),
    measurementMethod: record.measurementMethod ? clampString(record.measurementMethod, 60, '') : undefined,
    validationStatus: record.validationStatus,
    markerValidationReport: record.markerValidationReport,
    aiConsentAccepted: record.aiConsentAccepted,
    sideMetrics: record.sideMetrics,
    items: record.items,
    overallScore: clampFiniteOrNull(record.overallScore, 0, 100),
    overallStatus: record.overallStatus,
    summaryTip: clampString(record.summaryTip, 300, ''),
    criteriaVersion: record.criteriaVersion ? clampString(record.criteriaVersion, 40, '') : undefined,
    analysisVersion: record.analysisVersion ? clampString(record.analysisVersion, 40, '') : undefined,
    schemaVersion: record.schemaVersion ? clampString(record.schemaVersion, 40, '') : undefined,
  });

  recordMarkerUpdateDebug({
    recordId: safeId,
    path,
    payload: { ...preUpdateWithoutSentinel, updatedAt: '[serverTimestamp()]' },
    status: 'pending',
  });

  const payload = {
    ...preUpdateWithoutSentinel,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'users', uid, 'postureRecords', safeId), payload);
    recordMarkerUpdateDebug({
      recordId: safeId,
      path,
      payload: { ...preUpdateWithoutSentinel, updatedAt: '[serverTimestamp()]' },
      status: 'success',
    });
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    recordMarkerUpdateDebug({
      recordId: safeId,
      path,
      payload: { ...preUpdateWithoutSentinel, updatedAt: '[serverTimestamp()]' },
      status: 'error',
      errorMessage: errMsg,
    });
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateReanalyzedPostureRecordInFirestore(
  uid: string,
  record: PostureAnalysisRecord
): Promise<void> {
  const safeId = sanitizeId(record.id);
  const path = `users/${uid}/postureRecords/${safeId}`;
  const frontRef = sanitizePhotoRef(record.frontImageRef ?? record.photoRefs?.front);
  const sideRef = sanitizePhotoRef(record.sideImageRef ?? record.photoRefs?.side);
  const preUpdateWithoutSentinel = stripUndefined({
    frontLandmarks: sanitizeLandmarks(record.frontLandmarks),
    sideLandmarks: sanitizeLandmarks(record.sideLandmarks),
    frontImageRef: frontRef,
    sideImageRef: sideRef,
    imageDimensions: record.imageDimensions,
    frontImageWidth: clampDimension(record.frontImageWidth),
    frontImageHeight: clampDimension(record.frontImageHeight),
    sideImageWidth: clampDimension(record.sideImageWidth),
    sideImageHeight: clampDimension(record.sideImageHeight),
    anatomicalMarkers: record.anatomicalMarkers,
    aiEstimatedMarkers: record.aiEstimatedMarkers,
    markerSource: record.markerSource,
    cvaDeg: clampFiniteOrNull(record.cvaDeg, 0, 180),
    fsaDeg: clampFiniteOrNull(record.fsaDeg, 0, 180),
    measurementMethod: record.measurementMethod ? clampString(record.measurementMethod, 60, '') : undefined,
    validationStatus: record.validationStatus,
    markerValidationReport: record.markerValidationReport,
    aiConsentAccepted: record.aiConsentAccepted,
    frontMetrics: record.frontMetrics,
    sideMetrics: record.sideMetrics,
    originalItems: record.originalItems,
    items: record.items,
    kneeAlignment: record.kneeAlignment,
    overallScore: clampFiniteOrNull(record.overallScore, 0, 100),
    overallStatus: record.overallStatus,
    summaryTip: clampString(record.summaryTip, 300, ''),
    criteriaVersion: record.criteriaVersion ? clampString(record.criteriaVersion, 40, '') : undefined,
    analysisVersion: record.analysisVersion ? clampString(record.analysisVersion, 40, '') : undefined,
    schemaVersion: record.schemaVersion ? clampString(record.schemaVersion, 40, '') : undefined,
    reanalyzedAt: record.reanalyzedAt ? clampString(record.reanalyzedAt, 40, '') : undefined,
  });

  recordMarkerUpdateDebug({
    recordId: safeId,
    path,
    payload: { ...preUpdateWithoutSentinel, updatedAt: '[serverTimestamp()]' },
    status: 'pending',
  });

  const payload = {
    ...preUpdateWithoutSentinel,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'users', uid, 'postureRecords', safeId), payload);
    recordMarkerUpdateDebug({
      recordId: safeId,
      path,
      payload: { ...preUpdateWithoutSentinel, updatedAt: '[serverTimestamp()]' },
      status: 'success',
    });
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    recordMarkerUpdateDebug({
      recordId: safeId,
      path,
      payload: { ...preUpdateWithoutSentinel, updatedAt: '[serverTimestamp()]' },
      status: 'error',
      errorMessage: errMsg,
    });
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchRawPostureRecordFromFirestore(
  uid: string,
  recordId: string
): Promise<FirestoreRawDocSnapshot> {
  const safeId = sanitizeId(recordId);
  const path = `users/${uid}/postureRecords/${safeId}`;
  const ref = doc(db, 'users', uid, 'postureRecords', safeId);

  try {
    const snap = await getDocFromServer(ref);
    return {
      recordId: safeId,
      fetchedAt: new Date().toISOString(),
      path,
      exists: snap.exists(),
      fromCache: snap.metadata.fromCache,
      rawData: snap.exists() ? (snap.data() as Record<string, unknown>) : null,
    };
  } catch (serverErr) {
    try {
      const cacheSnap = await getDoc(ref);
      return {
        recordId: safeId,
        fetchedAt: new Date().toISOString(),
        path,
        exists: cacheSnap.exists(),
        fromCache: cacheSnap.metadata.fromCache,
        readError:
          serverErr instanceof Error
            ? `서버 조회 실패(캐시 폴백): ${serverErr.message}`
            : String(serverErr),
        rawData: cacheSnap.exists() ? (cacheSnap.data() as Record<string, unknown>) : null,
      };
    } catch (cacheErr) {
      return {
        recordId: safeId,
        fetchedAt: new Date().toISOString(),
        path,
        exists: false,
        fromCache: false,
        readError:
          cacheErr instanceof Error
            ? cacheErr.message
            : serverErr instanceof Error
            ? serverErr.message
            : String(serverErr),
        rawData: null,
      };
    }
  }
}

export async function deletePostureRecordFromFirestore(
  uid: string,
  recordId: string
): Promise<void> {
  const safeId = sanitizeId(recordId);
  const path = `users/${uid}/postureRecords/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'postureRecords', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWorkoutLogToFirestore(
  uid: string,
  log: WorkoutLogEntry
): Promise<void> {
  const safeId = sanitizeId(log.id);
  const path = `users/${uid}/workoutLogs/${safeId}`;
  const payload = {
    id: safeId,
    uid,
    workoutId: clampString(log.workoutId, 64, 'workout'),
    workoutTitle: clampString(log.workoutTitle, 80, '운동'),
    dateLabel: clampString(log.dateLabel, 20, '오늘'),
    durationMin: Math.max(0, Math.min(600, Number(log.durationMin) || 0)),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'workoutLogs', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function seedDemoHistoryToFirestore(
  uid: string,
  records: PostureAnalysisRecord[]
): Promise<void> {
  const path = `users/${uid}/postureRecords`;
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'users', uid, 'postureRecords'), where('uid', '==', uid))
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));

    const batch = writeBatch(db);
    let writeCount = 0;
    for (const record of records) {
      const safeId = sanitizeId(record.id);
      if (existingIds.has(safeId)) continue;
      writeCount += 1;
      batch.set(
        doc(db, 'users', uid, 'postureRecords', safeId),
        {
          ...stripUndefined({
            id: safeId,
            uid,
            dateLabel: clampString(record.dateLabel, 20, '오늘'),
            fullDateLabel: clampString(record.fullDateLabel, 40, record.dateLabel),
            timestamp: Number(record.timestamp) || Date.now(),
            overallScore: record.overallScore ?? null,
            overallStatus: record.overallStatus,
            source: record.source,
            items: record.items,
            kneeAlignment: record.kneeAlignment,
            fitnessSnapshot: record.fitnessSnapshot,
            summaryTip: clampString(record.summaryTip, 300, ''),
          }),
          createdAt: serverTimestamp(),
        }
      );
    }
    if (writeCount > 0) {
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function tsToIsoString(val: unknown): string {
  if (typeof val === 'string') return val;
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export function subscribeWorkoutMissions(
  uid: string,
  onData: (missions: WorkoutMission[]) => void,
  onError?: (error: Error) => void
): () => void {
  const path = `users/${uid}/workoutMissions`;
  const q = query(collection(db, 'users', uid, 'workoutMissions'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            ...(data as unknown as WorkoutMission),
            createdAt: tsToIsoString(data.createdAt),
            updatedAt: tsToIsoString(data.updatedAt),
          };
        })
        .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function saveWorkoutMissionToFirestore(
  uid: string,
  mission: WorkoutMission
): Promise<void> {
  const safeId = sanitizeId(mission.id);
  const path = `users/${uid}/workoutMissions/${safeId}`;
  const payload = {
    ...stripUndefined({
      id: safeId,
      uid,
      title: clampString(mission.title, 80, '2주 운동 약속'),
      startDateStr: clampString(mission.startDateStr, 20, ''),
      endDateStr: clampString(mission.endDateStr, 20, ''),
      status: mission.status,
      originalTargetCount: Math.max(0, Math.min(20, Number(mission.originalTargetCount) || 0)),
      weekdayConfigs: mission.weekdayConfigs.slice(0, 7),
      sessions: mission.sessions.slice(0, 20),
      endSummary: mission.endSummary,
    }),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'workoutMissions', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWorkoutMissionInFirestore(
  uid: string,
  mission: WorkoutMission
): Promise<void> {
  const safeId = sanitizeId(mission.id);
  const path = `users/${uid}/workoutMissions/${safeId}`;
  const payload = {
    ...stripUndefined({
      title: clampString(mission.title, 80, '2주 운동 약속'),
      endDateStr: clampString(mission.endDateStr, 20, ''),
      status: mission.status,
      weekdayConfigs: mission.weekdayConfigs.slice(0, 7),
      sessions: mission.sessions.slice(0, 20),
      endSummary: mission.endSummary,
    }),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'users', uid, 'workoutMissions', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeWorkoutBehaviorLogs(
  uid: string,
  onData: (logs: WorkoutBehaviorLog[]) => void,
  onError?: (error: Error) => void
): () => void {
  const path = `users/${uid}/workoutBehaviorLogs`;
  const q = query(collection(db, 'users', uid, 'workoutBehaviorLogs'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            ...(data as unknown as WorkoutBehaviorLog),
            createdAt: tsToIsoString(data.createdAt),
          };
        })
        .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function saveWorkoutBehaviorLogToFirestore(
  uid: string,
  log: WorkoutBehaviorLog
): Promise<void> {
  const safeId = sanitizeId(log.id);
  const path = `users/${uid}/workoutBehaviorLogs/${safeId}`;
  const sanitizedAreas = Array.isArray(log.discomfortAreas)
    ? log.discomfortAreas
        .filter((a): a is NonNullable<WorkoutBehaviorLog['discomfortArea']> => typeof a === 'string' && a.trim().length > 0)
        .slice(0, 8)
    : undefined;

  const payload = {
    ...stripUndefined({
      id: safeId,
      uid,
      missionId: log.missionId ? clampString(log.missionId, 128, '') : undefined,
      sessionId: log.sessionId ? clampString(log.sessionId, 64, '') : undefined,
      isExtraWorkout: typeof log.isExtraWorkout === 'boolean' ? log.isExtraWorkout : undefined,
      dateStr: clampString(log.dateStr, 20, ''),
      plannedTimeSlot: log.plannedTimeSlot ? clampString(log.plannedTimeSlot, 10, '') : undefined,
      completedTimeSlot: log.completedTimeSlot ? clampString(log.completedTimeSlot, 10, '') : undefined,
      outcome: log.outcome,
      plannedWorkoutId: log.plannedWorkoutId ? clampString(log.plannedWorkoutId, 64, '') : undefined,
      actualWorkoutId: log.actualWorkoutId ? clampString(log.actualWorkoutId, 64, '') : undefined,
      actualWorkoutTitle: log.actualWorkoutTitle ? clampString(log.actualWorkoutTitle, 80, '') : undefined,
      actualDurationMin:
        typeof log.actualDurationMin === 'number' && Number.isFinite(log.actualDurationMin)
          ? Math.max(0, Math.min(600, Math.round(log.actualDurationMin)))
          : undefined,
      rpe:
        typeof log.rpe === 'number' && Number.isFinite(log.rpe)
          ? Math.max(0, Math.min(10, Number(log.rpe)))
          : undefined,
      relativeIntensity: log.relativeIntensity,
      satisfaction:
        typeof log.satisfaction === 'number' && Number.isFinite(log.satisfaction)
          ? Math.max(1, Math.min(5, Math.round(log.satisfaction)))
          : undefined,
      enjoymentRating: log.enjoymentRating,
      hasDiscomfort: typeof log.hasDiscomfort === 'boolean' ? log.hasDiscomfort : undefined,
      discomfortArea: log.discomfortArea ? clampString(log.discomfortArea, 40, '') : undefined,
      discomfortAreas: sanitizedAreas && sanitizedAreas.length > 0 ? sanitizedAreas : undefined,
      discomfortSeverity: log.discomfortSeverity,
      reparticipationIntent:
        typeof log.reparticipationIntent === 'boolean' ? log.reparticipationIntent : undefined,
      reparticipationPreference: log.reparticipationPreference,
      missedReason: log.missedReason ? clampString(log.missedReason, 40, '') : undefined,
    }),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'workoutBehaviorLogs', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

const VALID_INTENSITIES = new Set<WorkoutIntensity>(['초급', '중급', '고급']);

export function subscribeCustomWorkouts(
  uid: string,
  onData: (workouts: CustomWorkout[]) => void,
  onError?: (error: Error) => void
): () => void {
  const path = `users/${uid}/customWorkouts`;
  const q = query(collection(db, 'users', uid, 'customWorkouts'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: typeof data.id === 'string' ? data.id : d.id,
            uid: typeof data.uid === 'string' ? data.uid : uid,
            title: typeof data.title === 'string' ? data.title : '직접 입력 운동',
            category: '나의 운동' as const,
            ...(typeof data.defaultDurationMin === 'number'
              ? { defaultDurationMin: data.defaultDurationMin }
              : {}),
            ...(typeof data.defaultIntensity === 'string' &&
            VALID_INTENSITIES.has(data.defaultIntensity as WorkoutIntensity)
              ? { defaultIntensity: data.defaultIntensity as WorkoutIntensity }
              : {}),
            createdAt: tsToIsoString(data.createdAt),
            updatedAt: tsToIsoString(data.updatedAt),
          };
        })
        .sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : -1));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function saveCustomWorkoutToFirestore(
  uid: string,
  workout: CustomWorkout
): Promise<void> {
  const safeId = sanitizeId(workout.id);
  const path = `users/${uid}/customWorkouts/${safeId}`;
  const cleanTitle = clampString(workout.title, 50, '직접 입력 운동');
  const payload = {
    ...stripUndefined({
      id: safeId,
      uid,
      title: cleanTitle,
      category: '나의 운동' as const,
      defaultDurationMin:
        typeof workout.defaultDurationMin === 'number' &&
        Number.isFinite(workout.defaultDurationMin)
          ? Math.max(5, Math.min(600, Math.round(workout.defaultDurationMin)))
          : undefined,
      defaultIntensity:
        workout.defaultIntensity && VALID_INTENSITIES.has(workout.defaultIntensity)
          ? workout.defaultIntensity
          : undefined,
    }),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'customWorkouts', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCustomWorkoutInFirestore(
  uid: string,
  workoutId: string,
  patch: Partial<Pick<CustomWorkout, 'title' | 'defaultDurationMin' | 'defaultIntensity'>>
): Promise<void> {
  const safeId = sanitizeId(workoutId);
  const path = `users/${uid}/customWorkouts/${safeId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.title !== undefined) {
    payload.title = clampString(patch.title, 50, '직접 입력 운동');
  }
  if (patch.defaultDurationMin !== undefined && Number.isFinite(patch.defaultDurationMin)) {
    payload.defaultDurationMin = Math.max(5, Math.min(600, Math.round(patch.defaultDurationMin)));
  }
  if (patch.defaultIntensity !== undefined && VALID_INTENSITIES.has(patch.defaultIntensity)) {
    payload.defaultIntensity = patch.defaultIntensity;
  }

  try {
    await updateDoc(doc(db, 'users', uid, 'customWorkouts', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCustomWorkoutFromFirestore(
  uid: string,
  workoutId: string
): Promise<void> {
  const safeId = sanitizeId(workoutId);
  const path = `users/${uid}/customWorkouts/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'customWorkouts', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeSeniorSimulations(
  uid: string,
  onData: (simulations: Record<string, SeniorSimulationRecord>) => void,
  onError?: (error: Error) => void
): () => void {
  const path = `users/${uid}/seniorSimulations`;
  const q = query(
    collection(db, 'users', uid, 'seniorSimulations'),
    where('uid', '==', uid)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, SeniorSimulationRecord> = {};
      for (const d of snapshot.docs) {
        const data = d.data() as Record<string, unknown>;
        const recId = typeof data.measurementId === 'string' ? data.measurementId : d.id;
        const frontRef =
          typeof data.frontImageRef === 'string' && data.frontImageRef.trim().length > 0
            ? data.frontImageRef
            : undefined;
        const sideRef =
          typeof data.sideImageRef === 'string' && data.sideImageRef.trim().length > 0
            ? data.sideImageRef
            : undefined;
        map[recId] = {
          ...(data as unknown as SeniorSimulationRecord),
          id: typeof data.id === 'string' ? data.id : d.id,
          measurementId: recId,
          sourceMeasurementId:
            typeof data.sourceMeasurementId === 'string' ? data.sourceMeasurementId : recId,
          frontImageRef: frontRef,
          sideImageRef: sideRef,
          frontImageUrl: frontRef,
          sideImageUrl: sideRef,
          createdAt: tsToIsoString(data.createdAt),
          updatedAt: tsToIsoString(data.updatedAt),
        };
      }
      onData(map);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function upsertSeniorSimulationInFirestore(
  uid: string,
  simulation: SeniorSimulationRecord
): Promise<void> {
  const safeId = sanitizeId(simulation.measurementId || simulation.id);
  const path = `users/${uid}/seniorSimulations/${safeId}`;
  const docRef = doc(db, 'users', uid, 'seniorSimulations', safeId);

  const frontRef =
    simulation.frontImageRef === ''
      ? ''
      : sanitizePhotoRef(simulation.frontImageRef ?? simulation.frontImageUrl);
  const sideRef =
    simulation.sideImageRef === ''
      ? ''
      : sanitizePhotoRef(simulation.sideImageRef ?? simulation.sideImageUrl);

  const mutableFields = stripUndefined({
    scenarioVersion: clampString(simulation.scenarioVersion, 40, 'senior-70-v2'),
    consentAccepted: Boolean(simulation.consentAccepted),
    generationStatus: simulation.generationStatus,
    frontGenerationStatus: simulation.frontGenerationStatus,
    sideGenerationStatus: simulation.sideGenerationStatus,
    frontImageRef: frontRef,
    sideImageRef: sideRef,
    frontErrorCode: clampString(simulation.frontErrorCode ?? '', 64, ''),
    frontErrorMessage: clampString(simulation.frontErrorMessage ?? '', 240, ''),
    sideErrorCode: clampString(simulation.sideErrorCode ?? '', 64, ''),
    sideErrorMessage: clampString(simulation.sideErrorMessage ?? '', 240, ''),
    model: simulation.model ? clampString(simulation.model, 64, '') : undefined,
    modelName: simulation.modelName ? clampString(simulation.modelName, 64, '') : undefined,
    demoModeUsed:
      typeof simulation.demoModeUsed === 'boolean' ? simulation.demoModeUsed : undefined,
    fallbackUsed:
      typeof simulation.fallbackUsed === 'boolean' ? simulation.fallbackUsed : undefined,
    frontSourceMode: simulation.frontSourceMode,
    sideSourceMode: simulation.sideSourceMode,
    fallbackReason: clampString(simulation.fallbackReason ?? '', 240, ''),
    generatedAt: simulation.generatedAt ? clampString(simulation.generatedAt, 40, '') : undefined,
  });

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        id: safeId,
        uid,
        userId: uid,
        measurementId: safeId,
        sourceMeasurementId: safeId,
        targetAge: 70,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

