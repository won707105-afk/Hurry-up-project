import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { buildEmptyFitnessResult } from '../config/postureCriteria';
import {
  DEFAULT_FITNESS_INPUT,
  DEFAULT_NOTIFICATIONS,
  DEFAULT_SURVEY_RESPONSE,
  DEFAULT_USER_PROFILE,
  DEFAULT_WEEKLY_PLAN,
  DEMO_FITNESS_RESULT,
  DEMO_POSTURE_HISTORY,
  GOAL_OPTIONS,
} from '../data/demoData';
import { auth, googleProvider } from '../firebase';
import {
  deleteCustomWorkoutFromFirestore,
  deletePostureRecordFromFirestore,
  ensureUserAccountDoc,
  FirestoreUserDoc,
  saveCustomWorkoutToFirestore,
  savePostureRecordToFirestore,
  saveRecommendationSnapshotToFirestore,
  saveWorkoutBehaviorLogToFirestore,
  saveWorkoutLogToFirestore,
  saveWorkoutMissionToFirestore,
  subscribeCustomWorkouts,
  subscribePostureRecords,
  subscribeSeniorSimulations,
  subscribeUserAccount,
  subscribeWorkoutBehaviorLogs,
  subscribeWorkoutLogs,
  subscribeWorkoutMissions,
  updateCustomWorkoutInFirestore,
  updateNotificationsInFirestore,
  updateOnboardingAndFitnessInFirestore,
  updatePostureRecordMarkersInFirestore,
  updateReanalyzedPostureRecordInFirestore,
  updateUserGoalInFirestore,
  updateUserProfileInFirestore,
  updateWorkoutMissionInFirestore,
  updateWorkoutPlanAndBookmarksInFirestore,
  upsertSeniorSimulationInFirestore,
} from '../services/firestoreService';
import {
  estimateSideMarkersWithGemini,
  GeminiMarkerApiResult,
} from '../services/geminiSideMarkerService';
import { recalculateRecordWithAnatomicalMarkers } from '../services/poseAnalysisService';
import { recordAsyncFirestoreErrorDebug } from '../services/poseDebugService';
import {
  ReanalysisOutcome,
  reanalyzeExistingPostureRecord,
} from '../services/reanalysisService';
import {
  AdaptiveRecommendationResult,
  generateAdaptiveRecommendations,
  ScoredWorkout,
} from '../services/recommendationService';
import {
  buildDemoSeniorSimulationRecord,
  DemoReadinessChecklist,
  evaluateDemoReadinessCheck,
  prepareUploadedSeniorPhoto,
  SENIOR_SCENARIO_VERSION,
  SENIOR_TARGET_AGE,
} from '../services/seniorSimulationService';
import {
  createTwoWeekMission,
  CreateMissionParams,
  autoCompleteExpiredMissionIfNeeded,
  completeMissionSession,
  computeMissionMetrics,
  finishOrCancelMission,
  getMascotMissionStatus,
  isFutureSeoulDate,
  markMissionSessionMissedReason,
  markMissionSessionRest,
  MascotMissionDialogue,
  MissionProgressMetrics,
  reconcilePastDueSessions,
  rescheduleMissionSession,
  startMissionSession,
} from '../services/workoutMissionService';
import { DEFAULT_NOTIFICATION_SETTINGS } from '../services/workoutNotificationService';
import {
  AllPostureMetricId,
  AnatomicalMarkers,
  CustomWorkout,
  DiscomfortArea,
  DiscomfortSeverity,
  EnjoymentRating,
  ExerciseGoalType,
  FitnessAssessmentResult,
  FitnessSurveyResponse,
  MainTab,
  MarkerSource,
  MissedWorkoutReason,
  NationalFitness100Input,
  NotificationItem,
  NotificationSettings,
  OnboardingStep,
  PoseLandmarkPoint,
  PostureAnalysisRecord,
  PostureItemId,
  RecommendationSnapshot,
  RelativeIntensityRating,
  ReparticipationChoice,
  SeniorSimulationGenerationStatus,
  SeniorSimulationRecord,
  SeniorSimulationView,
  SeniorViewGenerationStatus,
  UserProfile,
  WeeklyFrequency,
  WeeklyPlanDay,
  WorkoutBehaviorLog,
  WorkoutIntensity,
  WorkoutLogEntry,
  WorkoutMission,
  WorkoutSubTab,
} from '../types';
import { getSeoulPartsFromDate } from '../utils/seoulTime';
import {
  buildFitnessSnapshotFromResult,
  evaluateFitnessSurvey,
  evaluateNationalFitness100,
  formatKoreanDateFull,
} from '../utils/calculations';

const STORAGE_KEY = 'heoriup_guest_demo_v1';

interface CaptureMeta {
  landmarks?: PoseLandmarkPoint[];
  width?: number;
  height?: number;
  thumbUrl?: string;
}

interface PendingCapture {
  frontImageUrl?: string;
  sideImageUrl?: string;
  frontThumbUrl?: string;
  sideThumbUrl?: string;
  frontLandmarks?: PoseLandmarkPoint[];
  sideLandmarks?: PoseLandmarkPoint[];
  frontImageWidth?: number;
  frontImageHeight?: number;
  sideImageWidth?: number;
  sideImageHeight?: number;
  anatomicalMarkers?: AnatomicalMarkers;
  aiSideMarkerConsent?: boolean;
  isRetakeFromMain?: boolean;
}

interface SessionMediaEntry {
  frontImageUrl?: string;
  sideImageUrl?: string;
  frontPreviewUrl?: string;
  sidePreviewUrl?: string;
  frontLandmarks?: PoseLandmarkPoint[];
  sideLandmarks?: PoseLandmarkPoint[];
}

interface PersistedState {
  isAuthenticated: boolean;
  hasCompletedOnboarding: boolean;
  onboardingStep: OnboardingStep;
  activeTab: MainTab;
  user: UserProfile;
  postureHistory: PostureAnalysisRecord[];
  fitnessInput: NationalFitness100Input;
  surveyResponse: FitnessSurveyResponse;
  fitnessResult: FitnessAssessmentResult;
  weeklyPlan: WeeklyPlanDay[];
  workoutLogs: WorkoutLogEntry[];
  workoutMissions: WorkoutMission[];
  workoutBehaviorLogs: WorkoutBehaviorLog[];
  customWorkouts: CustomWorkout[];
  seniorSimulations: Record<string, SeniorSimulationRecord>;
  latestRecommendationSnapshot?: RecommendationSnapshot;
  bookmarkedWorkouts: string[];
  notifications: NotificationItem[];
  notificationSettings: NotificationSettings;
  dispatchedAlertKeys: string[];
}

const INITIAL_WORKOUT_LOGS: WorkoutLogEntry[] = [];

const INITIAL_STATE: PersistedState = {
  isAuthenticated: false,
  hasCompletedOnboarding: false,
  onboardingStep: 'welcome',
  activeTab: 'home',
  user: DEFAULT_USER_PROFILE,
  postureHistory: [],
  fitnessInput: DEFAULT_FITNESS_INPUT,
  surveyResponse: DEFAULT_SURVEY_RESPONSE,
  fitnessResult: buildEmptyFitnessResult(),
  weeklyPlan: DEFAULT_WEEKLY_PLAN,
  workoutLogs: INITIAL_WORKOUT_LOGS,
  workoutMissions: [],
  workoutBehaviorLogs: [],
  customWorkouts: [],
  seniorSimulations: {},
  bookmarkedWorkouts: ['pilates', 'yoga'],
  notifications: DEFAULT_NOTIFICATIONS,
  notificationSettings: { ...DEFAULT_NOTIFICATION_SETTINGS },
  dispatchedAlertKeys: [],
};

function loadGuestDemoState(): { state: PersistedState; isGuestDemo: boolean } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { state: INITIAL_STATE, isGuestDemo: false };
    const parsed = JSON.parse(raw) as Partial<PersistedState> & { isGuestDemo?: boolean };
    if (!parsed.isGuestDemo || !parsed.isAuthenticated) {
      return { state: INITIAL_STATE, isGuestDemo: false };
    }
    return {
      isGuestDemo: true,
      state: {
        ...INITIAL_STATE,
        ...parsed,
        user: { ...DEFAULT_USER_PROFILE, ...(parsed.user || {}) },
        postureHistory:
          parsed.postureHistory && parsed.postureHistory.length > 0
            ? parsed.postureHistory
            : DEMO_POSTURE_HISTORY,
        seniorSimulations:
          parsed.seniorSimulations && typeof parsed.seniorSimulations === 'object'
            ? parsed.seniorSimulations
            : {},
        weeklyPlan:
          parsed.weeklyPlan && parsed.weeklyPlan.length === 7
            ? parsed.weeklyPlan
            : DEFAULT_WEEKLY_PLAN,
      },
    };
  } catch {
    return { state: INITIAL_STATE, isGuestDemo: false };
  }
}

interface AppContextValue {
  state: PersistedState;
  authReady: boolean;
  authError: string | null;
  clearAuthError: () => void;
  firebaseUser: User | null;
  isGuestDemo: boolean;
  pendingCapture: PendingCapture;
  selectedDetailItem: PostureItemId;
  setSelectedDetailItem: (id: PostureItemId) => void;
  selectedDetailMetric: AllPostureMetricId;
  setSelectedDetailMetric: (id: AllPostureMetricId) => void;
  selectedWorkoutId: string | null;
  setSelectedWorkoutId: (id: string | null) => void;
  showPostureDetailModal: boolean;
  setShowPostureDetailModal: (open: boolean) => void;
  showFitnessDetailModal: boolean;
  setShowFitnessDetailModal: (open: boolean) => void;
  showSeniorSimulationModal: boolean;
  setShowSeniorSimulationModal: (open: boolean) => void;
  seniorCompareView: SeniorSimulationView;
  setSeniorCompareView: (view: SeniorSimulationView) => void;
  recommendedWorkouts: ScoredWorkout[];
  adaptiveRecommendation: AdaptiveRecommendationResult;
  activeMission: WorkoutMission | null;
  latestCompletedMission: WorkoutMission | null;
  missionMetrics: MissionProgressMetrics | null;
  mascotDialogue: MascotMissionDialogue;
  workoutSubTab: WorkoutSubTab;
  setWorkoutSubTab: (tab: WorkoutSubTab) => void;
  preselectedMissionWorkoutId: string | null;
  setPreselectedMissionWorkoutId: (id: string | null) => void;
  navigateToWorkoutMissionSetup: (workoutId?: string) => void;
  latestLiveAlert: NotificationItem | null;
  dismissLiveAlert: () => void;
  latestPosture: PostureAnalysisRecord | null;
  previousPosture: PostureAnalysisRecord | null;
  latestSeniorSimulation: SeniorSimulationRecord | null;
  demoReadiness: DemoReadinessChecklist;
  uploadSeniorSimulationPhoto: (
    recordId: string,
    view: SeniorSimulationView,
    file: File
  ) => Promise<{ ok: boolean; error?: string }>;
  removeSeniorSimulationPhoto: (
    recordId: string,
    view: SeniorSimulationView
  ) => Promise<{ ok: boolean; error?: string }>;
  // Firebase Auth Actions
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (
    nickname: string,
    email: string,
    password: string
  ) => Promise<{ verificationSent: boolean }>;
  signInWithGoogle: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  // Navigation & Flow Actions
  setOnboardingStep: (step: OnboardingStep) => void;
  setActiveTab: (tab: MainTab) => void;
  loginDemo: (email?: string, nickname?: string) => void;
  logout: () => Promise<void>;
  resetOnboarding: () => void;
  startRetakeFlow: () => void;
  cancelRetakeFlow: () => void;
  aiSideMarkerConsent: boolean;
  setAiSideMarkerConsent: (accepted: boolean) => void;
  setFrontCapture: (url: string, meta?: CaptureMeta) => void;
  setSideCapture: (url: string, meta?: CaptureMeta) => void;
  setSideAnatomicalMarkers: (markers?: AnatomicalMarkers) => void;
  clearCaptures: () => void;
  completePostureAnalysis: (
    newRecord: PostureAnalysisRecord
  ) => Promise<{ saved: boolean; error?: string }>;
  updateRecordAnatomicalMarkers: (
    recordId: string,
    markers: AnatomicalMarkers,
    markerSource?: MarkerSource
  ) => Promise<{ saved: boolean; error?: string }>;
  estimateSideMarkersForRecord: (
    recordId: string,
    userConsented?: boolean
  ) => Promise<GeminiMarkerApiResult>;
  reanalyzingRecordId: string | null;
  reanalyzePostureRecord: (recordId: string) => Promise<ReanalysisOutcome>;
  submitNationalFitness100: (input: NationalFitness100Input) => void;
  submitFitnessSurvey: (survey: FitnessSurveyResponse) => void;
  useDemoFitness: () => void;
  updateGoal: (goalType: ExerciseGoalType, weeklyFrequency: WeeklyFrequency) => void;
  finishOnboarding: () => void;
  updateUserProfile: (patch: Partial<UserProfile>) => void;
  toggleWeeklyDayComplete: (dayIndex: number) => void;
  assignWorkoutToNextEmptyDay: (workoutId: string, workoutTitle: string, durationMin: number) => void;
  createWorkoutMission: (
    params: CreateMissionParams
  ) => Promise<{ saved: boolean; error?: string; mission?: WorkoutMission }>;
  startActiveMissionSession: (sessionId: string) => Promise<{ saved: boolean; error?: string }>;
  completeActiveMissionSession: (params: {
    sessionId: string;
    actualWorkoutId?: string;
    actualWorkoutTitle?: string;
    actualDurationMin?: number;
    rpe?: number;
    relativeIntensity?: RelativeIntensityRating;
    satisfaction?: number;
    enjoymentRating?: EnjoymentRating;
    hasDiscomfort?: boolean;
    discomfortArea?: DiscomfortArea;
    discomfortAreas?: DiscomfortArea[];
    discomfortSeverity?: DiscomfortSeverity;
    reparticipationIntent?: boolean;
    reparticipationPreference?: ReparticipationChoice;
  }) => Promise<{ saved: boolean; alreadyCompleted?: boolean; error?: string }>;
  logExtraWorkoutSession: (params: {
    dateStr: string;
    actualWorkoutId: string;
    actualWorkoutTitle: string;
    actualDurationMin?: number;
    rpe?: number;
    relativeIntensity?: RelativeIntensityRating;
    satisfaction?: number;
    enjoymentRating?: EnjoymentRating;
    hasDiscomfort?: boolean;
    discomfortAreas?: DiscomfortArea[];
    discomfortSeverity?: DiscomfortSeverity;
    reparticipationIntent?: boolean;
    reparticipationPreference?: ReparticipationChoice;
  }) => Promise<{ saved: boolean; error?: string }>;
  restActiveMissionSession: (
    sessionId: string,
    reason?: string
  ) => Promise<{ saved: boolean; error?: string }>;
  rescheduleActiveMissionSession: (params: {
    sessionId: string;
    newDateStr: string;
    newStartTime: string;
    newDurationMin?: number;
    newWorkoutId?: string;
    newWorkoutTitle?: string;
  }) => Promise<{ saved: boolean; error?: string }>;
  recordMissedSessionReason: (
    sessionId: string,
    reason: MissedWorkoutReason
  ) => Promise<{ saved: boolean; error?: string }>;
  finishActiveMission: (
    status: 'completed' | 'canceled'
  ) => Promise<{ saved: boolean; error?: string }>;
  addCustomWorkout: (params: {
    title: string;
    defaultDurationMin?: number;
    defaultIntensity?: WorkoutIntensity;
  }) => Promise<{ saved: boolean; error?: string; workout?: CustomWorkout }>;
  updateCustomWorkout: (
    workoutId: string,
    patch: {
      title?: string;
      defaultDurationMin?: number;
      defaultIntensity?: WorkoutIntensity;
    }
  ) => Promise<{ saved: boolean; error?: string }>;
  deleteCustomWorkout: (workoutId: string) => Promise<{ deleted: boolean; error?: string }>;
  toggleBookmarkWorkout: (workoutId: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  updateNotificationSettings: (patch: Partial<NotificationSettings>) => void;
  deletePostureRecord: (id: string) => void;
  resetDemoHistory: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialGuest = useMemo(() => loadGuestDemoState(), []);
  const [state, setState] = useState<PersistedState>(initialGuest.state);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isGuestDemo, setIsGuestDemo] = useState<boolean>(initialGuest.isGuestDemo);
  const [syncFatalError, setSyncFatalError] = useState<Error | null>(null);

  const [pendingCapture, setPendingCapture] = useState<PendingCapture>({});
  const [selectedDetailItem, setSelectedDetailItemState] = useState<PostureItemId>('forwardHead');
  const [selectedDetailMetric, setSelectedDetailMetric] = useState<AllPostureMetricId>('headTilt');
  const [selectedWorkoutId, setSelectedWorkoutId] = useState<string | null>(null);
  const [showPostureDetailModal, setShowPostureDetailModal] = useState(false);
  const [showFitnessDetailModal, setShowFitnessDetailModal] = useState(false);
  const [showSeniorSimulationModal, setShowSeniorSimulationModal] = useState(false);
  const [seniorCompareView, setSeniorCompareView] = useState<SeniorSimulationView>('side');
  const [reanalyzingRecordId, setReanalyzingRecordId] = useState<string | null>(null);
  const [aiSideMarkerConsent, setAiSideMarkerConsentState] = useState(false);
  const [workoutSubTab, setWorkoutSubTab] = useState<WorkoutSubTab>('recommend');
  const [preselectedMissionWorkoutId, setPreselectedMissionWorkoutId] = useState<string | null>(null);
  const [latestLiveAlert, setLatestLiveAlert] = useState<NotificationItem | null>(null);

  const setSelectedDetailItem = useCallback((id: PostureItemId) => {
    setSelectedDetailItemState(id);
    if (id === 'forwardHead') setSelectedDetailMetric('cva');
    else if (id === 'roundShoulder') setSelectedDetailMetric('fsa');
    else if (id === 'shoulderHeight') setSelectedDetailMetric('shoulderTilt');
    else if (id === 'pelvisHeight') setSelectedDetailMetric('pelvicTilt');
  }, []);

  const stateRef = useRef(state);
  stateRef.current = state;

  const pendingCaptureRef = useRef(pendingCapture);
  pendingCaptureRef.current = pendingCapture;

  const isGuestDemoRef = useRef(isGuestDemo);
  isGuestDemoRef.current = isGuestDemo;

  const pendingSignupRef = useRef<{ nickname?: string; email?: string } | null>(null);
  const activeAuthActionRef = useRef<'login' | 'signup' | 'google' | null>(null);
  const sessionMediaMapRef = useRef<Record<string, SessionMediaEntry>>({});
  const sessionSeniorMediaRef = useRef<Record<string, { frontImageUrl?: string; sideImageUrl?: string }>>({});

  const subscribedUidRef = useRef<string | null>(null);
  const unsubUserDocRef = useRef<(() => void) | null>(null);
  const unsubRecordsRef = useRef<(() => void) | null>(null);
  const unsubLogsRef = useRef<(() => void) | null>(null);
  const unsubMissionsRef = useRef<(() => void) | null>(null);
  const unsubBehaviorLogsRef = useRef<(() => void) | null>(null);
  const unsubCustomWorkoutsRef = useRef<(() => void) | null>(null);
  const unsubSeniorSimsRef = useRef<(() => void) | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Trigger ErrorBoundary if a fatal Firestore permission/rules error occurs after sign-in
  if (syncFatalError) {
    throw syncFatalError;
  }

  const cleanupSubscriptions = useCallback(() => {
    subscribedUidRef.current = null;
    if (unsubUserDocRef.current) {
      unsubUserDocRef.current();
      unsubUserDocRef.current = null;
    }
    if (unsubRecordsRef.current) {
      unsubRecordsRef.current();
      unsubRecordsRef.current = null;
    }
    if (unsubLogsRef.current) {
      unsubLogsRef.current();
      unsubLogsRef.current = null;
    }
    if (unsubMissionsRef.current) {
      unsubMissionsRef.current();
      unsubMissionsRef.current = null;
    }
    if (unsubBehaviorLogsRef.current) {
      unsubBehaviorLogsRef.current();
      unsubBehaviorLogsRef.current = null;
    }
    if (unsubCustomWorkoutsRef.current) {
      unsubCustomWorkoutsRef.current();
      unsubCustomWorkoutsRef.current = null;
    }
    if (unsubSeniorSimsRef.current) {
      unsubSeniorSimsRef.current();
      unsubSeniorSimsRef.current = null;
    }
  }, []);

  const handleAsyncFirestoreError = useCallback((err: unknown) => {
    // Ignore errors triggered during/after sign-out
    if (!auth.currentUser) return;
    console.error('Firestore sync error:', err);
    const msg = err instanceof Error ? err.message : String(err);
    recordAsyncFirestoreErrorDebug(msg);
    if (err instanceof Error) {
      if (
        err.message.includes('permission-denied') ||
        err.message.includes('Missing or insufficient permissions')
      ) {
        setSyncFatalError(err);
      }
    }
  }, []);

  const applyUserDoc = useCallback((docData: FirestoreUserDoc, options?: { navigateHome?: boolean }) => {
    const safeStep: OnboardingStep =
      docData.onboardingStep === 'welcome' || docData.onboardingStep === 'login'
        ? 'capture_front'
        : docData.onboardingStep;
    const isRetake = Boolean(pendingCaptureRef.current.isRetakeFromMain);
    const shouldBeCompleted = isRetake
      ? false
      : Boolean(options?.navigateHome || docData.hasCompletedOnboarding);

    setState((prev) => ({
      ...prev,
      isAuthenticated: true,
      hasCompletedOnboarding: shouldBeCompleted,
      onboardingStep: isRetake
        ? prev.onboardingStep
        : shouldBeCompleted
        ? 'onboarding_done'
        : safeStep,
      activeTab: options?.navigateHome ? 'home' : prev.activeTab,
      user: {
        nickname: docData.nickname,
        email: docData.email,
        level: docData.level,
        age: docData.age,
        gender: docData.gender,
        heightCm: docData.heightCm,
        weightKg: docData.weightKg,
        skeletalMuscleKg: docData.skeletalMuscleKg,
        bodyFatPct: docData.bodyFatPct,
        goalType: docData.goalType,
        goalLabel: docData.goalLabel,
        weeklyFrequency: docData.weeklyFrequency,
      },
      fitnessResult: docData.fitnessResult || buildEmptyFitnessResult(),
      fitnessInput: docData.fitnessInput || DEFAULT_FITNESS_INPUT,
      surveyResponse: docData.surveyResponse || DEFAULT_SURVEY_RESPONSE,
      weeklyPlan:
        docData.weeklyPlan && docData.weeklyPlan.length === 7
          ? docData.weeklyPlan
          : DEFAULT_WEEKLY_PLAN,
      bookmarkedWorkouts: docData.bookmarkedWorkouts || ['pilates', 'chin_tuck'],
      notifications: docData.notifications || DEFAULT_NOTIFICATIONS,
      notificationSettings: docData.notificationSettings || { ...DEFAULT_NOTIFICATION_SETTINGS },
      dispatchedAlertKeys: docData.dispatchedAlertKeys || [],
      latestRecommendationSnapshot: docData.latestRecommendationSnapshot,
    }));
  }, []);

  const attachUserSubscriptions = useCallback(
    (user: User) => {
      if (subscribedUidRef.current === user.uid) {
        return;
      }
      cleanupSubscriptions();
      subscribedUidRef.current = user.uid;

      unsubUserDocRef.current = subscribeUserAccount(
        user,
        (latestDoc) => {
          if (!isMountedRef.current || !auth.currentUser) return;
          applyUserDoc(latestDoc);
        },
        (err) => handleAsyncFirestoreError(err)
      );

      unsubRecordsRef.current = subscribePostureRecords(
        user.uid,
        (records) => {
          if (!isMountedRef.current || !auth.currentUser) return;
          const enriched = records.map((rec) => {
            const sessionMedia = sessionMediaMapRef.current[rec.id];
            return sessionMedia ? { ...rec, ...sessionMedia } : rec;
          });
          setState((prev) => ({
            ...prev,
            postureHistory: enriched,
          }));
        },
        (err) => handleAsyncFirestoreError(err)
      );

      unsubLogsRef.current = subscribeWorkoutLogs(
        user.uid,
        (logs) => {
          if (!isMountedRef.current || !auth.currentUser) return;
          setState((prev) => ({
            ...prev,
            workoutLogs: logs,
          }));
        },
        (err) => handleAsyncFirestoreError(err)
      );

      unsubMissionsRef.current = subscribeWorkoutMissions(
        user.uid,
        (missions) => {
          if (!isMountedRef.current || !auth.currentUser) return;
          setState((prev) => ({
            ...prev,
            workoutMissions: missions,
          }));
        },
        (err) => handleAsyncFirestoreError(err)
      );

      unsubBehaviorLogsRef.current = subscribeWorkoutBehaviorLogs(
        user.uid,
        (bLogs) => {
          if (!isMountedRef.current || !auth.currentUser) return;
          setState((prev) => ({
            ...prev,
            workoutBehaviorLogs: bLogs,
          }));
        },
        (err) => handleAsyncFirestoreError(err)
      );

      unsubCustomWorkoutsRef.current = subscribeCustomWorkouts(
        user.uid,
        (customList) => {
          if (!isMountedRef.current || !auth.currentUser) return;
          setState((prev) => ({
            ...prev,
            customWorkouts: customList,
          }));
        },
        (err) => handleAsyncFirestoreError(err)
      );

      unsubSeniorSimsRef.current = subscribeSeniorSimulations(
        user.uid,
        (simsMap) => {
          if (!isMountedRef.current || !auth.currentUser) return;
          const mergedMap: Record<string, SeniorSimulationRecord> = {};
          for (const [recId, rec] of Object.entries(simsMap)) {
            const cachedMedia = sessionSeniorMediaRef.current[recId];
            const resolvedFrontUrl = cachedMedia?.frontImageUrl || rec.frontImageUrl || rec.frontImageRef;
            const resolvedSideUrl = cachedMedia?.sideImageUrl || rec.sideImageUrl || rec.sideImageRef;
            const safeFrontStatus: SeniorViewGenerationStatus =
              rec.frontGenerationStatus === 'generating'
                ? resolvedFrontUrl
                  ? 'completed'
                  : 'idle'
                : rec.frontGenerationStatus;
            const safeSideStatus: SeniorViewGenerationStatus =
              rec.sideGenerationStatus === 'generating'
                ? resolvedSideUrl
                  ? 'completed'
                  : 'idle'
                : rec.sideGenerationStatus;
            mergedMap[recId] = {
              ...rec,
              frontGenerationStatus: safeFrontStatus,
              sideGenerationStatus: safeSideStatus,
              generationStatus:
                safeFrontStatus === 'completed' && safeSideStatus === 'completed'
                  ? 'completed'
                  : safeFrontStatus === 'completed' || safeSideStatus === 'completed'
                  ? 'partial'
                  : safeFrontStatus === 'failed' || safeSideStatus === 'failed'
                  ? 'failed'
                  : rec.generationStatus === 'generating'
                  ? 'idle'
                  : rec.generationStatus,
              frontImageUrl: resolvedFrontUrl,
              sideImageUrl: resolvedSideUrl,
            };
          }
          setState((prev) => ({
            ...prev,
            seniorSimulations: { ...prev.seniorSimulations, ...mergedMap },
          }));
        },
        (err) => handleAsyncFirestoreError(err)
      );
    },
    [applyUserDoc, cleanupSubscriptions, handleAsyncFirestoreError]
  );

  const hydrateAuthenticatedUser = useCallback(
    async (
      user: User,
      options?: {
        forceHomeOnLogin?: boolean;
        overrides?: { nickname?: string; email?: string; hasCompletedOnboarding?: boolean };
      }
    ): Promise<{ isNew: boolean }> => {
      setIsGuestDemo(false);
      setAuthError(null);
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }

      const { docData, isNew } = await ensureUserAccountDoc(user, options?.overrides);
      let finalDoc = docData;

      if (options?.forceHomeOnLogin && !docData.hasCompletedOnboarding) {
        await updateOnboardingAndFitnessInFirestore(user.uid, {
          hasCompletedOnboarding: true,
          onboardingStep: 'onboarding_done',
        });
        finalDoc = {
          ...docData,
          hasCompletedOnboarding: true,
          onboardingStep: 'onboarding_done',
        };
      }

      if (!isMountedRef.current) return { isNew };

      setFirebaseUser(user);
      applyUserDoc(finalDoc, {
        navigateHome: Boolean(options?.forceHomeOnLogin || finalDoc.hasCompletedOnboarding),
      });
      attachUserSubscriptions(user);
      setAuthReady(true);

      return { isNew };
    },
    [applyUserDoc, attachUserSubscriptions]
  );

  // Subscribe to Firebase Auth state & prevent infinite loading with a safety timer
  useEffect(() => {
    let cancelled = false;
    const readyTimeout = window.setTimeout(() => {
      if (!cancelled) {
        setAuthReady(true);
      }
    }, 8000);

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      window.clearTimeout(readyTimeout);

      if (!user) {
        cleanupSubscriptions();
        if (!cancelled) {
          setFirebaseUser(null);
          if (!isGuestDemoRef.current) {
            setState((prev) =>
              prev.isAuthenticated
                ? { ...INITIAL_STATE, onboardingStep: 'login' }
                : prev
            );
          }
          setAuthReady(true);
        }
        return;
      }

      // If an explicit login/signup/google flow is actively handling hydration,
      // let that caller await and surface any errors directly on LoginScreen.
      if (activeAuthActionRef.current) {
        return;
      }

      try {
        const overrides = pendingSignupRef.current ?? undefined;
        await hydrateAuthenticatedUser(user, { overrides });
        pendingSignupRef.current = null;
      } catch (err) {
        pendingSignupRef.current = null;
        console.error('Auth hydration failed:', err);
        if (!cancelled) {
          setFirebaseUser(user);
          setAuthError(
            err instanceof Error
              ? err.message
              : '회원정보를 불러오는 중 문제가 발생했습니다. 다시 로그인해 주세요.'
          );
          setState((prev) => ({
            ...prev,
            isAuthenticated: false,
            hasCompletedOnboarding: false,
            onboardingStep: 'login',
          }));
          setAuthReady(true);
        }
      }
    });

    return () => {
      cancelled = true;
      window.clearTimeout(readyTimeout);
      cleanupSubscriptions();
      unsubAuth();
    };
  }, [cleanupSubscriptions, hydrateAuthenticatedUser]);

  // Persist to localStorage ONLY in explicit Guest Demo mode
  useEffect(() => {
    if (!isGuestDemo || firebaseUser) return;
    try {
      const sanitizedHistory = state.postureHistory.map((rec) => ({
        ...rec,
        frontImageUrl: rec.frontImageUrl?.startsWith('data:') ? undefined : rec.frontImageUrl,
        sideImageUrl: rec.sideImageUrl?.startsWith('data:') ? undefined : rec.sideImageUrl,
        frontPreviewUrl: undefined,
        sidePreviewUrl: undefined,
      }));
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          ...state,
          postureHistory: sanitizedHistory,
          seniorSimulations: Object.fromEntries(
            Object.entries(state.seniorSimulations).map(([recId, sim]) => [
              recId,
              {
                ...sim,
                frontImageUrl: sim.frontImageRef,
                sideImageUrl: sim.sideImageRef,
              },
            ])
          ),
          isGuestDemo: true,
        })
      );
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [state, isGuestDemo, firebaseUser]);

  const latestPosture = useMemo<PostureAnalysisRecord | null>(() => {
    if (state.postureHistory.length > 0) {
      return state.postureHistory[state.postureHistory.length - 1];
    }
    if (isGuestDemo) {
      return DEMO_POSTURE_HISTORY[DEMO_POSTURE_HISTORY.length - 1];
    }
    return null;
  }, [state.postureHistory, isGuestDemo]);

  const previousPosture = useMemo(
    () =>
      state.postureHistory.length >= 2
        ? state.postureHistory[state.postureHistory.length - 2]
        : null,
    [state.postureHistory]
  );

  const latestSeniorSimulation = useMemo<SeniorSimulationRecord | null>(() => {
    if (!latestPosture) return null;
    if (latestPosture.source === 'demo') {
      return buildDemoSeniorSimulationRecord(
        latestPosture.id,
        state.seniorSimulations[latestPosture.id]
      );
    }
    return state.seniorSimulations[latestPosture.id] ?? null;
  }, [latestPosture, state.seniorSimulations]);

  const activeMission = useMemo<WorkoutMission | null>(() => {
    return state.workoutMissions.find((m) => m.status === 'active') ?? null;
  }, [state.workoutMissions]);

  const latestCompletedMission = useMemo<WorkoutMission | null>(() => {
    return state.workoutMissions.find((m) => m.status === 'completed') ?? null;
  }, [state.workoutMissions]);

  const missionMetrics = useMemo<MissionProgressMetrics | null>(() => {
    return computeMissionMetrics(activeMission);
  }, [activeMission]);

  const mascotDialogue = useMemo<MascotMissionDialogue>(() => {
    return getMascotMissionStatus(activeMission ?? latestCompletedMission, missionMetrics ?? computeMissionMetrics(latestCompletedMission));
  }, [activeMission, latestCompletedMission, missionMetrics]);

  const adaptiveRecommendation = useMemo<AdaptiveRecommendationResult>(() => {
    return generateAdaptiveRecommendations({
      posture: latestPosture,
      fitness: state.fitnessResult,
      goalType: state.user.goalType,
      weeklyFrequency: state.user.weeklyFrequency,
      behaviorLogs: state.workoutBehaviorLogs,
      activeMission,
    });
  }, [
    latestPosture,
    state.fitnessResult,
    state.user.goalType,
    state.user.weeklyFrequency,
    state.workoutBehaviorLogs,
    activeMission,
  ]);

  const recommendedWorkouts = adaptiveRecommendation.workouts;

  // Automatically reconcile missed sessions & auto-complete expired 2-week programs (no push notifications)
  const reconcileMissionLifecycle = useCallback(() => {
    const current = stateRef.current;
    if (!current.isAuthenticated || !current.hasCompletedOnboarding) return;

    const currentActive = current.workoutMissions.find((m) => m.status === 'active') ?? null;
    if (!currentActive) return;

    const autoEnded = autoCompleteExpiredMissionIfNeeded(currentActive, current.workoutBehaviorLogs);
    if (autoEnded.didAutoComplete) {
      setState((prev) => ({
        ...prev,
        workoutMissions: prev.workoutMissions.map((m) =>
          m.id === autoEnded.mission.id ? autoEnded.mission : m
        ),
      }));
      if (firebaseUser) {
        void updateWorkoutMissionInFirestore(firebaseUser.uid, autoEnded.mission).catch(
          handleAsyncFirestoreError
        );
      }
      return;
    }

    const reconciled = reconcilePastDueSessions(currentActive);
    if (reconciled.newlyMissedSessions.length > 0) {
      setState((prev) => ({
        ...prev,
        workoutMissions: prev.workoutMissions.map((m) =>
          m.id === reconciled.mission.id ? reconciled.mission : m
        ),
      }));
      if (firebaseUser) {
        void updateWorkoutMissionInFirestore(firebaseUser.uid, reconciled.mission).catch(
          handleAsyncFirestoreError
        );
      }
    }
  }, [firebaseUser, handleAsyncFirestoreError]);

  useEffect(() => {
    reconcileMissionLifecycle();
    const timer = window.setInterval(reconcileMissionLifecycle, 60000);
    return () => window.clearInterval(timer);
  }, [reconcileMissionLifecycle, activeMission?.id]);

  const dismissLiveAlert = () => setLatestLiveAlert(null);

  const navigateToWorkoutMissionSetup = (workoutId?: string) => {
    if (workoutId) {
      setPreselectedMissionWorkoutId(workoutId);
    }
    setWorkoutSubTab('recommend');
    setState((prev) => ({ ...prev, activeTab: 'workout' }));
  };

  const clearAuthError = () => setAuthError(null);

  // Firebase Auth actions
  const signInWithEmail = async (email: string, password: string) => {
    const trimmedEmail = email.trim();
    setIsGuestDemo(false);
    setAuthError(null);
    activeAuthActionRef.current = 'login';
    try {
      const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      await hydrateAuthenticatedUser(cred.user, {
        forceHomeOnLogin: true,
        overrides: { email: trimmedEmail, hasCompletedOnboarding: true },
      });
    } finally {
      activeAuthActionRef.current = null;
    }
  };

  const signUpWithEmail = async (nickname: string, email: string, password: string) => {
    const trimmedNick = nickname.trim();
    const trimmedEmail = email.trim();
    setIsGuestDemo(false);
    setAuthError(null);
    activeAuthActionRef.current = 'signup';
    pendingSignupRef.current = { nickname: trimmedNick, email: trimmedEmail };
    try {
      const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
      if (trimmedNick) {
        await updateProfile(cred.user, { displayName: trimmedNick });
      }
      await hydrateAuthenticatedUser(cred.user, {
        forceHomeOnLogin: false,
        overrides: { nickname: trimmedNick, email: trimmedEmail },
      });
      pendingSignupRef.current = null;
      let verificationSent = false;
      try {
        await sendEmailVerification(cred.user);
        verificationSent = true;
      } catch {
        // Non-blocking: verification email is optional
      }
      return { verificationSent };
    } catch (err) {
      pendingSignupRef.current = null;
      throw err;
    } finally {
      activeAuthActionRef.current = null;
    }
  };

  const signInWithGoogle = async () => {
    setIsGuestDemo(false);
    setAuthError(null);
    activeAuthActionRef.current = 'google';
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const { isNew } = await ensureUserAccountDoc(cred.user);
      await hydrateAuthenticatedUser(cred.user, {
        forceHomeOnLogin: !isNew,
      });
    } finally {
      activeAuthActionRef.current = null;
    }
  };

  const sendPasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) {
      throw new Error('로그인이 필요합니다.');
    }
    await sendEmailVerification(auth.currentUser);
  };

  const setOnboardingStep = (step: OnboardingStep) => {
    setState((prev) => ({ ...prev, onboardingStep: step }));
    if (
      firebaseUser &&
      !pendingCaptureRef.current.isRetakeFromMain &&
      step !== 'welcome' &&
      step !== 'login'
    ) {
      void updateOnboardingAndFitnessInFirestore(firebaseUser.uid, {
        onboardingStep: step,
      }).catch(handleAsyncFirestoreError);
    }
  };

  const setActiveTab = (tab: MainTab) => {
    setShowPostureDetailModal(false);
    setShowFitnessDetailModal(false);
    setShowSeniorSimulationModal(false);
    setSelectedWorkoutId(null);
    setState((prev) => ({ ...prev, activeTab: tab }));
  };

  const loginDemo = (email?: string, nickname?: string) => {
    setAuthError(null);
    setIsGuestDemo(true);
    const demoSimEntries = Object.fromEntries(
      DEMO_POSTURE_HISTORY.map((rec) => [
        rec.id,
        buildDemoSeniorSimulationRecord(rec.id),
      ])
    );
    setState((prev) => ({
      ...prev,
      isAuthenticated: true,
      hasCompletedOnboarding: false,
      postureHistory: prev.postureHistory.length > 0 ? prev.postureHistory : DEMO_POSTURE_HISTORY,
      seniorSimulations: { ...demoSimEntries, ...prev.seniorSimulations },
      fitnessResult: DEMO_FITNESS_RESULT,
      workoutLogs:
        prev.workoutLogs.length > 0
          ? prev.workoutLogs
          : [
              {
                id: 'log-1',
                workoutId: 'pilates',
                workoutTitle: '필라테스',
                dateLabel: '01.12',
                durationMin: 40,
              },
            ],
      user: {
        ...prev.user,
        email: email && email.trim() ? email.trim() : prev.user.email,
        nickname: nickname && nickname.trim() ? nickname.trim() : prev.user.nickname,
      },
      onboardingStep: 'capture_front',
    }));
  };

  const logout = async () => {
    // Clean up Firestore listeners BEFORE signOut so snapshots don't fire permission-denied
    cleanupSubscriptions();
    setPendingCapture({});
    setIsGuestDemo(false);
    setAuthError(null);
    setShowSeniorSimulationModal(false);
    sessionMediaMapRef.current = {};
    sessionSeniorMediaRef.current = {};
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    if (auth.currentUser) {
      await signOut(auth);
    }
    setFirebaseUser(null);
    setState({
      ...INITIAL_STATE,
      onboardingStep: 'login',
    });
  };

  const resetOnboarding = () => {
    setPendingCapture({});
    const targetStep: OnboardingStep = firebaseUser ? 'capture_front' : 'welcome';
    setState((prev) => ({
      ...prev,
      hasCompletedOnboarding: false,
      onboardingStep: targetStep,
    }));
    if (firebaseUser) {
      void updateOnboardingAndFitnessInFirestore(firebaseUser.uid, {
        hasCompletedOnboarding: false,
        onboardingStep: targetStep,
      }).catch(handleAsyncFirestoreError);
    }
  };

  const startRetakeFlow = () => {
    setPendingCapture({ isRetakeFromMain: true });
    setState((prev) => ({
      ...prev,
      hasCompletedOnboarding: false,
      onboardingStep: 'capture_front',
    }));
  };

  const cancelRetakeFlow = () => {
    setPendingCapture({});
    setState((prev) => ({
      ...prev,
      hasCompletedOnboarding: true,
      onboardingStep: 'onboarding_done',
      activeTab: 'posture_check',
    }));
  };

  const setAiSideMarkerConsent = useCallback((accepted: boolean) => {
    setAiSideMarkerConsentState(accepted);
    setPendingCapture((prev) => ({ ...prev, aiSideMarkerConsent: accepted }));
  }, []);

  const setFrontCapture = (url: string, meta?: CaptureMeta) =>
    setPendingCapture((prev) => ({
      ...prev,
      frontImageUrl: url,
      frontThumbUrl: meta?.thumbUrl,
      frontLandmarks: meta?.landmarks,
      frontImageWidth: meta?.width,
      frontImageHeight: meta?.height,
    }));

  const setSideCapture = (url: string, meta?: CaptureMeta) =>
    setPendingCapture((prev) => ({
      ...prev,
      sideImageUrl: url,
      sideThumbUrl: meta?.thumbUrl,
      sideLandmarks: meta?.landmarks,
      sideImageWidth: meta?.width,
      sideImageHeight: meta?.height,
    }));

  const setSideAnatomicalMarkers = (markers?: AnatomicalMarkers) =>
    setPendingCapture((prev) => ({ ...prev, anatomicalMarkers: markers }));

  const clearCaptures = () =>
    setPendingCapture((prev) => ({
      isRetakeFromMain: prev.isRetakeFromMain,
      aiSideMarkerConsent: prev.aiSideMarkerConsent,
    }));

  const updateRecordAnatomicalMarkers = useCallback(
    async (
      recordId: string,
      markers: AnatomicalMarkers,
      markerSource?: MarkerSource
    ): Promise<{ saved: boolean; error?: string }> => {
      const target = stateRef.current.postureHistory.find((r) => r.id === recordId);
      if (!target) {
        return { saved: false, error: '측정 기록을 찾을 수 없습니다.' };
      }
      const updated = recalculateRecordWithAnatomicalMarkers(target, markers, {
        markerSource,
      });
      if (firebaseUser) {
        try {
          await updatePostureRecordMarkersInFirestore(firebaseUser.uid, updated);
        } catch (err) {
          handleAsyncFirestoreError(err);
          const message =
            err instanceof Error ? err.message : '기준점 저장 중 오류가 발생했습니다.';
          return { saved: false, error: message };
        }
      }
      setState((prev) => ({
        ...prev,
        postureHistory: prev.postureHistory.map((r) => (r.id === recordId ? updated : r)),
      }));
      return { saved: true };
    },
    [firebaseUser, handleAsyncFirestoreError]
  );

  const estimateSideMarkersForRecord = useCallback(
    async (recordId: string, userConsented?: boolean): Promise<GeminiMarkerApiResult> => {
      const target = stateRef.current.postureHistory.find((r) => r.id === recordId);
      const consented = userConsented ?? aiSideMarkerConsent;
      if (!target) {
        return {
          ok: false,
          code: 'RECORD_NOT_FOUND',
          errorMessage: '측정 기록을 찾을 수 없습니다.',
          validationReport: {
            isValid: false,
            tragusValid: false,
            c7Valid: false,
            acromionValid: false,
            facing: 'unknown',
            issues: ['기록 없음'],
          },
        };
      }
      if (target.aiEstimatedMarkers && target.markerValidationReport?.isValid) {
        return {
          ok: true,
          markers: target.aiEstimatedMarkers,
          validationReport: target.markerValidationReport,
        };
      }
      if (userConsented !== undefined) {
        setAiSideMarkerConsent(userConsented);
      }
      const sideSrc =
        target.sidePreviewUrl ||
        target.sideImageUrl ||
        target.sideImageRef ||
        target.photoRefs?.side ||
        '';
      const res = await estimateSideMarkersWithGemini({
        sideImageUrl: sideSrc,
        imageWidth: target.sideImageWidth ?? target.imageDimensions?.side?.width,
        imageHeight: target.sideImageHeight ?? target.imageDimensions?.side?.height,
        sideLandmarks: target.sideLandmarks || [],
        userConsented: consented,
        dedupeKey: `rec:${recordId}`,
      });

      if (res.ok && res.markers) {
        const updated = recalculateRecordWithAnatomicalMarkers(target, res.markers, {
          markerSource: 'ai_estimated',
          aiEstimatedMarkers: res.markers,
          markerValidationReport: res.validationReport,
          aiConsentAccepted: true,
        });
        setState((prev) => ({
          ...prev,
          postureHistory: prev.postureHistory.map((r) => (r.id === recordId ? updated : r)),
        }));
        if (firebaseUser) {
          try {
            await updatePostureRecordMarkersInFirestore(firebaseUser.uid, updated);
          } catch (err) {
            handleAsyncFirestoreError(err);
          }
        }
      } else {
        const updatedFailedMeta: PostureAnalysisRecord = {
          ...target,
          markerValidationReport: res.validationReport,
          aiConsentAccepted: consented,
        };
        setState((prev) => ({
          ...prev,
          postureHistory: prev.postureHistory.map((r) => (r.id === recordId ? updatedFailedMeta : r)),
        }));
      }

      return res;
    },
    [aiSideMarkerConsent, firebaseUser, handleAsyncFirestoreError, setAiSideMarkerConsent]
  );

  const reanalyzePostureRecord = useCallback(
    async (recordId: string): Promise<ReanalysisOutcome> => {
      const target = stateRef.current.postureHistory.find((r) => r.id === recordId);
      if (!target) {
        return {
          status: 'no_source_data',
          updatedRecord: null,
          detail: '대상 측정 기록을 찾을 수 없습니다.',
        };
      }
      setReanalyzingRecordId(recordId);
      try {
        const outcome = await reanalyzeExistingPostureRecord(target);
        if (outcome.status === 'reanalyzed' && outcome.updatedRecord) {
          const updated = outcome.updatedRecord;
          if (updated.frontLandmarks?.length || updated.sideLandmarks?.length) {
            sessionMediaMapRef.current[updated.id] = {
              ...(sessionMediaMapRef.current[updated.id] || {}),
              frontLandmarks: updated.frontLandmarks,
              sideLandmarks: updated.sideLandmarks,
            };
          }
          setState((prev) => ({
            ...prev,
            postureHistory: prev.postureHistory.map((r) => (r.id === recordId ? updated : r)),
          }));
          if (firebaseUser) {
            try {
              await updateReanalyzedPostureRecordInFirestore(firebaseUser.uid, updated);
            } catch (err) {
              handleAsyncFirestoreError(err);
            }
          }
        }
        return outcome;
      } finally {
        if (isMountedRef.current) {
          setReanalyzingRecordId((prev) => (prev === recordId ? null : prev));
        }
      }
    },
    [firebaseUser, handleAsyncFirestoreError]
  );

  const completePostureAnalysis = useCallback(
    async (newRecord: PostureAnalysisRecord): Promise<{ saved: boolean; error?: string }> => {
      const current = stateRef.current;
      const isRetake = Boolean(pendingCaptureRef.current.isRetakeFromMain);
      const enrichedRecord: PostureAnalysisRecord = {
        ...newRecord,
        fitnessSnapshot:
          newRecord.fitnessSnapshot ?? buildFitnessSnapshotFromResult(current.fitnessResult),
      };

      if (
        enrichedRecord.frontImageUrl ||
        enrichedRecord.sideImageUrl ||
        enrichedRecord.frontPreviewUrl ||
        enrichedRecord.sidePreviewUrl ||
        enrichedRecord.frontLandmarks ||
        enrichedRecord.sideLandmarks
      ) {
        sessionMediaMapRef.current[enrichedRecord.id] = {
          frontImageUrl: enrichedRecord.frontImageUrl,
          sideImageUrl: enrichedRecord.sideImageUrl,
          frontPreviewUrl: enrichedRecord.frontPreviewUrl,
          sidePreviewUrl: enrichedRecord.sidePreviewUrl,
          frontLandmarks: enrichedRecord.frontLandmarks,
          sideLandmarks: enrichedRecord.sideLandmarks,
        };
      }

      if (firebaseUser) {
        try {
          await savePostureRecordToFirestore(firebaseUser.uid, enrichedRecord);
          if (!isRetake) {
            await updateOnboardingAndFitnessInFirestore(firebaseUser.uid, {
              onboardingStep: 'posture_result',
            });
          }
        } catch (err) {
          handleAsyncFirestoreError(err);
          const message =
            err instanceof Error ? err.message : 'Firebase 저장 중 오류가 발생했습니다.';
          return { saved: false, error: message };
        }
      }

      setState((prev) => {
        const withoutDup = prev.postureHistory.filter((r) => r.id !== enrichedRecord.id);
        const updatedHistory = [...withoutDup, enrichedRecord];
        if (isRetake) {
          return {
            ...prev,
            postureHistory: updatedHistory,
            hasCompletedOnboarding: true,
            activeTab: 'posture_check',
          };
        }
        return {
          ...prev,
          postureHistory: updatedHistory,
          onboardingStep: 'posture_result',
        };
      });

      if (isRetake) {
        setPendingCapture({});
      }

      return { saved: true };
    },
    [firebaseUser, handleAsyncFirestoreError]
  );

  const computeOverallSeniorStatus = (
    frontStatus: SeniorViewGenerationStatus,
    sideStatus: SeniorViewGenerationStatus
  ): SeniorSimulationGenerationStatus => {
    if (frontStatus === 'completed' && sideStatus === 'completed') return 'completed';
    if (frontStatus === 'completed' || sideStatus === 'completed') return 'partial';
    if (frontStatus === 'insufficient_data' && sideStatus === 'insufficient_data') {
      return 'insufficient_data';
    }
    if (frontStatus === 'failed' || sideStatus === 'failed') return 'failed';
    return 'idle';
  };

  const uploadSeniorSimulationPhoto = useCallback(
    async (
      recordId: string,
      view: SeniorSimulationView,
      file: File
    ): Promise<{ ok: boolean; error?: string }> => {
      const targetRecord =
        stateRef.current.postureHistory.find((r) => r.id === recordId) ||
        (latestPosture?.id === recordId ? latestPosture : undefined);
      if (!targetRecord) {
        return { ok: false, error: '연결된 자세 측정 기록을 찾을 수 없습니다.' };
      }
      if (targetRecord.source === 'demo') {
        return {
          ok: false,
          error: '시연용 데모 데이터에는 별도 사진 등록 없이 고정 데모 이미지가 표시됩니다.',
        };
      }

      const prepared = await prepareUploadedSeniorPhoto(file);
      if (!prepared.ok) {
        return { ok: false, error: prepared.error };
      }

      const existing = stateRef.current.seniorSimulations[recordId];
      const nowIso = new Date().toISOString();
      const baseUid = firebaseUser?.uid || 'guest';

      sessionSeniorMediaRef.current[recordId] = {
        ...(sessionSeniorMediaRef.current[recordId] || {}),
        ...(view === 'front'
          ? { frontImageUrl: prepared.fullDataUrl }
          : { sideImageUrl: prepared.fullDataUrl }),
      };

      const nextFrontStatus: SeniorViewGenerationStatus =
        view === 'front'
          ? 'completed'
          : existing?.frontImageUrl || existing?.frontImageRef
          ? 'completed'
          : existing?.frontGenerationStatus || 'idle';
      const nextSideStatus: SeniorViewGenerationStatus =
        view === 'side'
          ? 'completed'
          : existing?.sideImageUrl || existing?.sideImageRef
          ? 'completed'
          : existing?.sideGenerationStatus || 'idle';

      const updatedSim: SeniorSimulationRecord = {
        id: recordId,
        uid: firebaseUser?.uid,
        userId: baseUid,
        measurementId: recordId,
        sourceMeasurementId: recordId,
        targetAge: SENIOR_TARGET_AGE,
        scenarioVersion: SENIOR_SCENARIO_VERSION,
        consentAccepted: true,
        generationStatus: computeOverallSeniorStatus(nextFrontStatus, nextSideStatus),
        frontGenerationStatus: nextFrontStatus,
        sideGenerationStatus: nextSideStatus,
        frontImageUrl: view === 'front' ? prepared.fullDataUrl : existing?.frontImageUrl,
        sideImageUrl: view === 'side' ? prepared.fullDataUrl : existing?.sideImageUrl,
        frontImageRef: view === 'front' ? prepared.compactRef : existing?.frontImageRef,
        sideImageRef: view === 'side' ? prepared.compactRef : existing?.sideImageRef,
        frontErrorCode: view === 'front' ? '' : existing?.frontErrorCode,
        frontErrorMessage: view === 'front' ? '' : existing?.frontErrorMessage,
        sideErrorCode: view === 'side' ? '' : existing?.sideErrorCode,
        sideErrorMessage: view === 'side' ? '' : existing?.sideErrorMessage,
        model: 'manual-upload',
        modelName: 'manual-upload',
        demoModeUsed: false,
        fallbackUsed: false,
        frontSourceMode: view === 'front' ? 'cached' : existing?.frontSourceMode,
        sideSourceMode: view === 'side' ? 'cached' : existing?.sideSourceMode,
        fallbackReason: '',
        generatedAt: nowIso,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      if (firebaseUser) {
        try {
          await upsertSeniorSimulationInFirestore(firebaseUser.uid, updatedSim);
        } catch (err) {
          handleAsyncFirestoreError(err);
          return {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : '노년기 이미지를 Firebase에 저장하지 못했습니다.',
          };
        }
      }

      if (isMountedRef.current) {
        setState((prev) => ({
          ...prev,
          seniorSimulations: { ...prev.seniorSimulations, [recordId]: updatedSim },
        }));
      }

      return { ok: true };
    },
    [firebaseUser, handleAsyncFirestoreError, latestPosture]
  );

  const removeSeniorSimulationPhoto = useCallback(
    async (
      recordId: string,
      view: SeniorSimulationView
    ): Promise<{ ok: boolean; error?: string }> => {
      const existing = stateRef.current.seniorSimulations[recordId];
      if (!existing) {
        return { ok: true };
      }

      const prevSession = sessionSeniorMediaRef.current[recordId];
      if (prevSession) {
        sessionSeniorMediaRef.current[recordId] = {
          ...prevSession,
          ...(view === 'front' ? { frontImageUrl: undefined } : { sideImageUrl: undefined }),
        };
      }

      const nextFrontStatus: SeniorViewGenerationStatus =
        view === 'front'
          ? 'idle'
          : existing.frontImageUrl || existing.frontImageRef
          ? 'completed'
          : 'idle';
      const nextSideStatus: SeniorViewGenerationStatus =
        view === 'side'
          ? 'idle'
          : existing.sideImageUrl || existing.sideImageRef
          ? 'completed'
          : 'idle';

      const updatedSim: SeniorSimulationRecord = {
        ...existing,
        generationStatus: computeOverallSeniorStatus(nextFrontStatus, nextSideStatus),
        frontGenerationStatus: nextFrontStatus,
        sideGenerationStatus: nextSideStatus,
        frontImageUrl: view === 'front' ? undefined : existing.frontImageUrl,
        sideImageUrl: view === 'side' ? undefined : existing.sideImageUrl,
        frontImageRef: view === 'front' ? '' : existing.frontImageRef,
        sideImageRef: view === 'side' ? '' : existing.sideImageRef,
        frontErrorCode: '',
        frontErrorMessage: '',
        sideErrorCode: '',
        sideErrorMessage: '',
        updatedAt: new Date().toISOString(),
      };

      if (firebaseUser) {
        try {
          await upsertSeniorSimulationInFirestore(firebaseUser.uid, updatedSim);
        } catch (err) {
          handleAsyncFirestoreError(err);
          return {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : '노년기 이미지를 삭제하는 중 오류가 발생했습니다.',
          };
        }
      }

      if (isMountedRef.current) {
        setState((prev) => ({
          ...prev,
          seniorSimulations: { ...prev.seniorSimulations, [recordId]: updatedSim },
        }));
      }

      return { ok: true };
    },
    [firebaseUser, handleAsyncFirestoreError]
  );

  const demoReadiness = useMemo(
    () =>
      evaluateDemoReadinessCheck({
        latestPosture,
        latestSimulation: latestSeniorSimulation,
        fitnessResult: state.fitnessResult,
        isFirebaseUser: Boolean(firebaseUser),
      }),
    [firebaseUser, latestPosture, latestSeniorSimulation, state.fitnessResult]
  );

  const submitNationalFitness100 = (input: NationalFitness100Input) => {
    const result = evaluateNationalFitness100(input, stateRef.current.user.gender);
    setState((prev) => ({
      ...prev,
      fitnessInput: input,
      fitnessResult: result,
      onboardingStep: 'goal_setting',
    }));
    if (firebaseUser) {
      void updateOnboardingAndFitnessInFirestore(firebaseUser.uid, {
        fitnessInput: input,
        fitnessResult: result,
        onboardingStep: 'goal_setting',
      }).catch(handleAsyncFirestoreError);
    }
  };

  const submitFitnessSurvey = (survey: FitnessSurveyResponse) => {
    const result = evaluateFitnessSurvey(survey);
    setState((prev) => ({
      ...prev,
      surveyResponse: survey,
      fitnessResult: result,
      onboardingStep: 'goal_setting',
    }));
    if (firebaseUser) {
      void updateOnboardingAndFitnessInFirestore(firebaseUser.uid, {
        surveyResponse: survey,
        fitnessResult: result,
        onboardingStep: 'goal_setting',
      }).catch(handleAsyncFirestoreError);
    }
  };

  const useDemoFitness = () => {
    setState((prev) => ({
      ...prev,
      fitnessResult: DEMO_FITNESS_RESULT,
      onboardingStep: 'goal_setting',
    }));
    if (firebaseUser) {
      void updateOnboardingAndFitnessInFirestore(firebaseUser.uid, {
        fitnessResult: DEMO_FITNESS_RESULT,
        onboardingStep: 'goal_setting',
      }).catch(handleAsyncFirestoreError);
    }
  };

  const updateGoal = (goalType: ExerciseGoalType, weeklyFrequency: WeeklyFrequency) => {
    const option = GOAL_OPTIONS.find((g) => g.id === goalType);
    const fallbackLabel = option ? `${option.title} · ${option.subtitle}` : '바른 자세와 체력 향상';
    const finalLabel =
      goalType === 'posture' ? '바른 자세와 체력 향상' : option?.title || fallbackLabel;

    setState((prev) => ({
      ...prev,
      user: {
        ...prev.user,
        goalType,
        goalLabel: finalLabel,
        weeklyFrequency,
      },
    }));

    if (firebaseUser) {
      void updateUserGoalInFirestore(firebaseUser.uid, {
        goalType,
        goalLabel: finalLabel,
        weeklyFrequency,
      }).catch(handleAsyncFirestoreError);
    }
  };

  const finishOnboarding = () => {
    setPendingCapture({});
    setState((prev) => ({
      ...prev,
      hasCompletedOnboarding: true,
      onboardingStep: 'onboarding_done',
      activeTab: 'home',
    }));
    if (firebaseUser) {
      void updateOnboardingAndFitnessInFirestore(firebaseUser.uid, {
        hasCompletedOnboarding: true,
        onboardingStep: 'onboarding_done',
      }).catch(handleAsyncFirestoreError);
    }
  };

  const updateUserProfile = (patch: Partial<UserProfile>) => {
    setState((prev) => ({
      ...prev,
      user: { ...prev.user, ...patch },
    }));
    if (firebaseUser) {
      void updateUserProfileInFirestore(firebaseUser.uid, {
        nickname: patch.nickname,
        age: patch.age,
        gender: patch.gender,
        heightCm: patch.heightCm,
        weightKg: patch.weightKg,
        skeletalMuscleKg: patch.skeletalMuscleKg,
        bodyFatPct: patch.bodyFatPct,
      }).catch(handleAsyncFirestoreError);
    }
  };

  const toggleWeeklyDayComplete = (dayIndex: number) => {
    const current = stateRef.current;
    const targetDay = current.weeklyPlan.find((d) => d.dayIndex === dayIndex);
    if (!targetDay) return;

    const nowCompleted = !targetDay.completed;
    const updatedPlan = current.weeklyPlan.map((d) =>
      d.dayIndex === dayIndex
        ? {
            ...d,
            completed: nowCompleted,
            completedAt: nowCompleted ? formatKoreanDateFull(new Date()) : undefined,
          }
        : d
    );

    let newLog: WorkoutLogEntry | null = null;
    let updatedLogs = current.workoutLogs;
    if (nowCompleted && targetDay.workoutId) {
      const now = new Date();
      newLog = {
        id: `log-${now.getTime()}`,
        workoutId: targetDay.workoutId,
        workoutTitle: targetDay.workoutTitle,
        dateLabel: `${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`,
        durationMin: targetDay.durationMin || 30,
      };
      updatedLogs = [newLog, ...current.workoutLogs];
    }

    setState((prev) => ({
      ...prev,
      weeklyPlan: updatedPlan,
      workoutLogs: updatedLogs,
    }));

    if (firebaseUser) {
      void updateWorkoutPlanAndBookmarksInFirestore(firebaseUser.uid, {
        weeklyPlan: updatedPlan,
      }).catch(handleAsyncFirestoreError);
      if (newLog) {
        void saveWorkoutLogToFirestore(firebaseUser.uid, newLog).catch(handleAsyncFirestoreError);
      }
    }
  };

  const assignWorkoutToNextEmptyDay = (
    workoutId: string,
    workoutTitle: string,
    durationMin: number
  ) => {
    const current = stateRef.current;
    const idx = current.weeklyPlan.findIndex((d) => !d.completed);
    const targetIdx = idx >= 0 ? idx : 0;
    const updatedPlan = current.weeklyPlan.map((d, i) =>
      i === targetIdx ? { ...d, workoutId, workoutTitle, durationMin, completed: false } : d
    );

    setState((prev) => ({ ...prev, weeklyPlan: updatedPlan }));

    if (firebaseUser) {
      void updateWorkoutPlanAndBookmarksInFirestore(firebaseUser.uid, {
        weeklyPlan: updatedPlan,
      }).catch(handleAsyncFirestoreError);
    }
  };

  const toggleBookmarkWorkout = (workoutId: string) => {
    const current = stateRef.current;
    const exists = current.bookmarkedWorkouts.includes(workoutId);
    const updatedBookmarks = exists
      ? current.bookmarkedWorkouts.filter((id) => id !== workoutId)
      : [...current.bookmarkedWorkouts, workoutId];

    setState((prev) => ({
      ...prev,
      bookmarkedWorkouts: updatedBookmarks,
    }));

    if (firebaseUser) {
      void updateWorkoutPlanAndBookmarksInFirestore(firebaseUser.uid, {
        bookmarkedWorkouts: updatedBookmarks,
      }).catch(handleAsyncFirestoreError);
    }
  };

  const markNotificationRead = (id: string) => {
    const updatedNotifications = stateRef.current.notifications.map((n) =>
      n.id === id ? { ...n, read: true } : n
    );
    setState((prev) => ({
      ...prev,
      notifications: updatedNotifications,
    }));
    if (firebaseUser) {
      void updateNotificationsInFirestore(firebaseUser.uid, {
        notifications: updatedNotifications,
      }).catch(handleAsyncFirestoreError);
    }
  };

  const markAllNotificationsRead = () => {
    const updatedNotifications = stateRef.current.notifications.map((n) => ({ ...n, read: true }));
    setState((prev) => ({
      ...prev,
      notifications: updatedNotifications,
    }));
    if (firebaseUser) {
      void updateNotificationsInFirestore(firebaseUser.uid, {
        notifications: updatedNotifications,
      }).catch(handleAsyncFirestoreError);
    }
  };

  const updateNotificationSettings = (patch: Partial<NotificationSettings>) => {
    const updatedSettings = { ...stateRef.current.notificationSettings, ...patch };
    setState((prev) => ({
      ...prev,
      notificationSettings: updatedSettings,
    }));
    if (firebaseUser) {
      void updateNotificationsInFirestore(firebaseUser.uid, {
        notificationSettings: updatedSettings,
      }).catch(handleAsyncFirestoreError);
    }
  };

  const createWorkoutMission = async (
    params: CreateMissionParams
  ): Promise<{ saved: boolean; error?: string; mission?: WorkoutMission }> => {
    const existingActive = stateRef.current.workoutMissions.find((m) => m.status === 'active');
    if (existingActive) {
      return {
        saved: false,
        error: '이미 진행 중인 2주 운동 약속이 있어요. 한 번에 하나의 약속만 집중할 수 있습니다.',
      };
    }

    const mission = createTwoWeekMission(params);
    if (mission.sessions.length === 0) {
      return {
        saved: false,
        error: '선택한 요일에 해당하는 운동 약속 날짜가 없습니다. 요일을 1개 이상 선택해주세요.',
      };
    }

    if (firebaseUser) {
      try {
        await saveWorkoutMissionToFirestore(firebaseUser.uid, {
          ...mission,
          uid: firebaseUser.uid,
        });
      } catch (err) {
        handleAsyncFirestoreError(err);
        return {
          saved: false,
          error: err instanceof Error ? err.message : '운동 약속 저장 중 오류가 발생했습니다.',
        };
      }
    }

    setPreselectedMissionWorkoutId(null);
    setState((prev) => ({
      ...prev,
      workoutMissions: [mission, ...prev.workoutMissions],
    }));

    return { saved: true, mission };
  };

  const startActiveMissionSession = async (
    sessionId: string
  ): Promise<{ saved: boolean; error?: string }> => {
    const targetMission = stateRef.current.workoutMissions.find((m) => m.status === 'active');
    if (!targetMission) {
      return { saved: false, error: '진행 중인 운동 약속이 없습니다.' };
    }
    const updated = startMissionSession(targetMission, sessionId);
    if (firebaseUser) {
      try {
        await updateWorkoutMissionInFirestore(firebaseUser.uid, updated);
      } catch (err) {
        handleAsyncFirestoreError(err);
        return {
          saved: false,
          error: err instanceof Error ? err.message : '약속 상태 저장 중 오류가 발생했습니다.',
        };
      }
    }
    setState((prev) => ({
      ...prev,
      workoutMissions: prev.workoutMissions.map((m) => (m.id === updated.id ? updated : m)),
    }));
    return { saved: true };
  };

  const completeActiveMissionSession = async (params: {
    sessionId: string;
    actualWorkoutId?: string;
    actualWorkoutTitle?: string;
    actualDurationMin?: number;
    rpe?: number;
    relativeIntensity?: RelativeIntensityRating;
    satisfaction?: number;
    enjoymentRating?: EnjoymentRating;
    hasDiscomfort?: boolean;
    discomfortArea?: DiscomfortArea;
    discomfortAreas?: DiscomfortArea[];
    discomfortSeverity?: DiscomfortSeverity;
    reparticipationIntent?: boolean;
    reparticipationPreference?: ReparticipationChoice;
  }): Promise<{ saved: boolean; alreadyCompleted?: boolean; error?: string }> => {
    const targetMission = stateRef.current.workoutMissions.find((m) => m.status === 'active');
    if (!targetMission) {
      return { saved: false, error: '진행 중인 운동 약속이 없습니다.' };
    }

    const plannedSession = targetMission.sessions.find((s) => s.id === params.sessionId);
    if (!plannedSession) {
      return { saved: false, error: '해당 운동 약속 세션을 찾을 수 없습니다.' };
    }
    if (isFutureSeoulDate(plannedSession.dateStr)) {
      return { saved: false, error: '미래 날짜의 운동은 미리 완료할 수 없어요.' };
    }

    const now = new Date();
    const seoulNow = getSeoulPartsFromDate(now);
    const feedbackId = `flog_${now.getTime()}_${params.sessionId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const result = completeMissionSession(targetMission, params.sessionId, feedbackId, now);

    if (result.alreadyCompleted) {
      return { saved: true, alreadyCompleted: true };
    }
    if (!result.targetSession) {
      return { saved: false, error: '해당 운동 약속 세션을 찾을 수 없습니다.' };
    }

    const sess = result.targetSession;
    const actualId = params.actualWorkoutId || sess.workoutId;
    const actualTitle = params.actualWorkoutTitle || sess.workoutTitle;
    const actualDuration =
      typeof params.actualDurationMin === 'number' && Number.isFinite(params.actualDurationMin)
        ? params.actualDurationMin
        : sess.durationMin;

    const primaryDiscomfortArea =
      params.discomfortAreas && params.discomfortAreas.length > 0
        ? params.discomfortAreas[0]
        : params.discomfortArea;

    const behaviorLog: WorkoutBehaviorLog = {
      id: feedbackId,
      ...(firebaseUser ? { uid: firebaseUser.uid } : {}),
      missionId: targetMission.id,
      sessionId: sess.id,
      isExtraWorkout: false,
      dateStr: sess.dateStr,
      plannedTimeSlot: sess.startTime,
      completedTimeSlot: seoulNow.hhmm,
      outcome: 'completed',
      plannedWorkoutId: sess.workoutId,
      actualWorkoutId: actualId,
      actualWorkoutTitle: actualTitle,
      actualDurationMin: actualDuration,
      ...(typeof params.rpe === 'number' ? { rpe: params.rpe } : {}),
      ...(params.relativeIntensity ? { relativeIntensity: params.relativeIntensity } : {}),
      ...(typeof params.satisfaction === 'number' ? { satisfaction: params.satisfaction } : {}),
      ...(params.enjoymentRating ? { enjoymentRating: params.enjoymentRating } : {}),
      ...(typeof params.hasDiscomfort === 'boolean' ? { hasDiscomfort: params.hasDiscomfort } : {}),
      ...(primaryDiscomfortArea ? { discomfortArea: primaryDiscomfortArea } : {}),
      ...(params.discomfortAreas && params.discomfortAreas.length > 0
        ? { discomfortAreas: params.discomfortAreas }
        : {}),
      ...(params.discomfortSeverity ? { discomfortSeverity: params.discomfortSeverity } : {}),
      ...(typeof params.reparticipationIntent === 'boolean'
        ? { reparticipationIntent: params.reparticipationIntent }
        : {}),
      ...(params.reparticipationPreference
        ? { reparticipationPreference: params.reparticipationPreference }
        : {}),
      createdAt: now.toISOString(),
    };

    const workoutLog: WorkoutLogEntry = {
      id: `log-${now.getTime()}`,
      workoutId: actualId,
      workoutTitle: actualTitle,
      dateLabel: `${String(Number(sess.dateStr.slice(5, 7))).padStart(2, '0')}.${sess.dateStr.slice(8, 10)}`,
      durationMin: actualDuration,
    };

    const nextBehaviorLogs = [behaviorLog, ...stateRef.current.workoutBehaviorLogs];
    const nextRec = generateAdaptiveRecommendations({
      posture: latestPosture,
      fitness: stateRef.current.fitnessResult,
      goalType: stateRef.current.user.goalType,
      weeklyFrequency: stateRef.current.user.weeklyFrequency,
      behaviorLogs: nextBehaviorLogs,
      activeMission: result.mission,
    });

    if (firebaseUser) {
      try {
        await updateWorkoutMissionInFirestore(firebaseUser.uid, result.mission);
        await saveWorkoutBehaviorLogToFirestore(firebaseUser.uid, behaviorLog);
        await saveWorkoutLogToFirestore(firebaseUser.uid, workoutLog);
        await saveRecommendationSnapshotToFirestore(firebaseUser.uid, nextRec.snapshot);
      } catch (err) {
        handleAsyncFirestoreError(err);
        return {
          saved: false,
          error:
            err instanceof Error
              ? err.message
              : '운동 완료 기록을 서버에 저장하지 못했습니다.',
        };
      }
    }

    setState((prev) => ({
      ...prev,
      workoutMissions: prev.workoutMissions.map((m) =>
        m.id === result.mission.id ? result.mission : m
      ),
      workoutBehaviorLogs: nextBehaviorLogs,
      workoutLogs: [workoutLog, ...prev.workoutLogs],
      latestRecommendationSnapshot: nextRec.snapshot,
    }));

    return { saved: true, alreadyCompleted: false };
  };

  const logExtraWorkoutSession = async (params: {
    dateStr: string;
    actualWorkoutId: string;
    actualWorkoutTitle: string;
    actualDurationMin?: number;
    rpe?: number;
    relativeIntensity?: RelativeIntensityRating;
    satisfaction?: number;
    enjoymentRating?: EnjoymentRating;
    hasDiscomfort?: boolean;
    discomfortAreas?: DiscomfortArea[];
    discomfortSeverity?: DiscomfortSeverity;
    reparticipationIntent?: boolean;
    reparticipationPreference?: ReparticipationChoice;
  }): Promise<{ saved: boolean; error?: string }> => {
    if (isFutureSeoulDate(params.dateStr)) {
      return { saved: false, error: '미래 날짜의 운동은 미리 기록할 수 없어요.' };
    }

    const now = new Date();
    const seoulNow = getSeoulPartsFromDate(now);
    const active = stateRef.current.workoutMissions.find((m) => m.status === 'active') ?? null;
    const logId = `extra_${now.getTime()}`;
    const durationMin =
      typeof params.actualDurationMin === 'number' && Number.isFinite(params.actualDurationMin)
        ? params.actualDurationMin
        : 30;
    const primaryDiscomfortArea =
      params.discomfortAreas && params.discomfortAreas.length > 0
        ? params.discomfortAreas[0]
        : undefined;

    const behaviorLog: WorkoutBehaviorLog = {
      id: logId,
      ...(firebaseUser ? { uid: firebaseUser.uid } : {}),
      ...(active ? { missionId: active.id } : {}),
      isExtraWorkout: true,
      dateStr: params.dateStr,
      completedTimeSlot: seoulNow.hhmm,
      outcome: 'completed',
      actualWorkoutId: params.actualWorkoutId,
      actualWorkoutTitle: params.actualWorkoutTitle,
      actualDurationMin: durationMin,
      ...(typeof params.rpe === 'number' ? { rpe: params.rpe } : {}),
      ...(params.relativeIntensity ? { relativeIntensity: params.relativeIntensity } : {}),
      ...(typeof params.satisfaction === 'number' ? { satisfaction: params.satisfaction } : {}),
      ...(params.enjoymentRating ? { enjoymentRating: params.enjoymentRating } : {}),
      ...(typeof params.hasDiscomfort === 'boolean' ? { hasDiscomfort: params.hasDiscomfort } : {}),
      ...(primaryDiscomfortArea ? { discomfortArea: primaryDiscomfortArea } : {}),
      ...(params.discomfortAreas && params.discomfortAreas.length > 0
        ? { discomfortAreas: params.discomfortAreas }
        : {}),
      ...(params.discomfortSeverity ? { discomfortSeverity: params.discomfortSeverity } : {}),
      ...(typeof params.reparticipationIntent === 'boolean'
        ? { reparticipationIntent: params.reparticipationIntent }
        : {}),
      ...(params.reparticipationPreference
        ? { reparticipationPreference: params.reparticipationPreference }
        : {}),
      createdAt: now.toISOString(),
    };

    const workoutLog: WorkoutLogEntry = {
      id: `log-${now.getTime()}`,
      workoutId: params.actualWorkoutId,
      workoutTitle: params.actualWorkoutTitle,
      dateLabel: `${String(Number(params.dateStr.slice(5, 7))).padStart(2, '0')}.${params.dateStr.slice(8, 10)}`,
      durationMin,
    };

    const nextBehaviorLogs = [behaviorLog, ...stateRef.current.workoutBehaviorLogs];
    const nextRec = generateAdaptiveRecommendations({
      posture: latestPosture,
      fitness: stateRef.current.fitnessResult,
      goalType: stateRef.current.user.goalType,
      weeklyFrequency: stateRef.current.user.weeklyFrequency,
      behaviorLogs: nextBehaviorLogs,
      activeMission: active,
    });

    if (firebaseUser) {
      try {
        await saveWorkoutBehaviorLogToFirestore(firebaseUser.uid, behaviorLog);
        await saveWorkoutLogToFirestore(firebaseUser.uid, workoutLog);
        await saveRecommendationSnapshotToFirestore(firebaseUser.uid, nextRec.snapshot);
      } catch (err) {
        handleAsyncFirestoreError(err);
        return {
          saved: false,
          error:
            err instanceof Error
              ? err.message
              : '추가 운동 기록을 서버에 저장하지 못했습니다.',
        };
      }
    }

    setState((prev) => ({
      ...prev,
      workoutBehaviorLogs: nextBehaviorLogs,
      workoutLogs: [workoutLog, ...prev.workoutLogs],
      latestRecommendationSnapshot: nextRec.snapshot,
    }));

    return { saved: true };
  };

  const restActiveMissionSession = async (
    sessionId: string,
    reason?: string
  ): Promise<{ saved: boolean; error?: string }> => {
    const targetMission = stateRef.current.workoutMissions.find((m) => m.status === 'active');
    if (!targetMission) {
      return { saved: false, error: '진행 중인 운동 약속이 없습니다.' };
    }
    const targetSession = targetMission.sessions.find((s) => s.id === sessionId);
    if (!targetSession) {
      return { saved: false, error: '해당 세션을 찾을 수 없습니다.' };
    }
    const updated = markMissionSessionRest(targetMission, sessionId, reason);
    const now = new Date();
    const restLog: WorkoutBehaviorLog = {
      id: `flog_rest_${now.getTime()}`,
      ...(firebaseUser ? { uid: firebaseUser.uid } : {}),
      missionId: targetMission.id,
      sessionId: targetSession.id,
      dateStr: targetSession.dateStr,
      plannedTimeSlot: targetSession.startTime,
      outcome: 'rest',
      plannedWorkoutId: targetSession.workoutId,
      createdAt: now.toISOString(),
    };

    if (firebaseUser) {
      try {
        await updateWorkoutMissionInFirestore(firebaseUser.uid, updated);
        await saveWorkoutBehaviorLogToFirestore(firebaseUser.uid, restLog);
      } catch (err) {
        handleAsyncFirestoreError(err);
        return {
          saved: false,
          error: err instanceof Error ? err.message : '쉬어가기 저장 중 오류가 발생했습니다.',
        };
      }
    }

    setState((prev) => ({
      ...prev,
      workoutMissions: prev.workoutMissions.map((m) => (m.id === updated.id ? updated : m)),
      workoutBehaviorLogs: [restLog, ...prev.workoutBehaviorLogs],
    }));
    return { saved: true };
  };

  const rescheduleActiveMissionSession = async (params: {
    sessionId: string;
    newDateStr: string;
    newStartTime: string;
    newDurationMin?: number;
    newWorkoutId?: string;
    newWorkoutTitle?: string;
  }): Promise<{ saved: boolean; error?: string }> => {
    const targetMission = stateRef.current.workoutMissions.find((m) => m.status === 'active');
    if (!targetMission) {
      return { saved: false, error: '진행 중인 운동 약속이 없습니다.' };
    }
    const res = rescheduleMissionSession(
      targetMission,
      params.sessionId,
      params.newDateStr,
      params.newStartTime,
      {
        newDurationMin: params.newDurationMin,
        newWorkoutId: params.newWorkoutId,
        newWorkoutTitle: params.newWorkoutTitle,
      }
    );
    if (res.error || !res.updatedSession) {
      return { saved: false, error: res.error || '일정 변경에 실패했습니다.' };
    }

    if (firebaseUser) {
      try {
        await updateWorkoutMissionInFirestore(firebaseUser.uid, res.mission);
      } catch (err) {
        handleAsyncFirestoreError(err);
        return {
          saved: false,
          error: err instanceof Error ? err.message : '일정 변경 저장 중 오류가 발생했습니다.',
        };
      }
    }

    setState((prev) => ({
      ...prev,
      workoutMissions: prev.workoutMissions.map((m) =>
        m.id === res.mission.id ? res.mission : m
      ),
    }));
    return { saved: true };
  };

  const recordMissedSessionReason = async (
    sessionId: string,
    reason: MissedWorkoutReason
  ): Promise<{ saved: boolean; error?: string }> => {
    const targetMission = stateRef.current.workoutMissions.find((m) => m.status === 'active');
    if (!targetMission) {
      return { saved: false, error: '진행 중인 운동 약속이 없습니다.' };
    }
    const targetSession = targetMission.sessions.find((s) => s.id === sessionId);
    if (!targetSession) {
      return { saved: false, error: '세션을 찾을 수 없습니다.' };
    }
    const updated = markMissionSessionMissedReason(targetMission, sessionId, reason);
    const now = new Date();
    const missedLog: WorkoutBehaviorLog = {
      id: `flog_miss_${now.getTime()}`,
      ...(firebaseUser ? { uid: firebaseUser.uid } : {}),
      missionId: targetMission.id,
      sessionId: targetSession.id,
      dateStr: targetSession.dateStr,
      plannedTimeSlot: targetSession.startTime,
      outcome: 'missed',
      plannedWorkoutId: targetSession.workoutId,
      missedReason: reason,
      createdAt: now.toISOString(),
    };

    const nextBehaviorLogs = [missedLog, ...stateRef.current.workoutBehaviorLogs];
    const nextRec = generateAdaptiveRecommendations({
      posture: latestPosture,
      fitness: stateRef.current.fitnessResult,
      goalType: stateRef.current.user.goalType,
      weeklyFrequency: stateRef.current.user.weeklyFrequency,
      behaviorLogs: nextBehaviorLogs,
      activeMission: updated,
    });

    if (firebaseUser) {
      try {
        await updateWorkoutMissionInFirestore(firebaseUser.uid, updated);
        await saveWorkoutBehaviorLogToFirestore(firebaseUser.uid, missedLog);
        await saveRecommendationSnapshotToFirestore(firebaseUser.uid, nextRec.snapshot);
      } catch (err) {
        handleAsyncFirestoreError(err);
        return {
          saved: false,
          error: err instanceof Error ? err.message : '미완료 사유 저장 중 오류가 발생했습니다.',
        };
      }
    }

    setState((prev) => ({
      ...prev,
      workoutMissions: prev.workoutMissions.map((m) => (m.id === updated.id ? updated : m)),
      workoutBehaviorLogs: nextBehaviorLogs,
      latestRecommendationSnapshot: nextRec.snapshot,
    }));
    return { saved: true };
  };

  const finishActiveMission = async (
    status: 'completed' | 'canceled'
  ): Promise<{ saved: boolean; error?: string }> => {
    const targetMission = stateRef.current.workoutMissions.find((m) => m.status === 'active');
    if (!targetMission) {
      return { saved: false, error: '진행 중인 운동 약속이 없습니다.' };
    }
    let updated = finishOrCancelMission(targetMission, status);
    if (status === 'completed') {
      const { computeMissionEndSummary } = await import('../services/workoutMissionService');
      updated = {
        ...updated,
        endSummary: computeMissionEndSummary(updated, stateRef.current.workoutBehaviorLogs),
      };
    }
    if (firebaseUser) {
      try {
        await updateWorkoutMissionInFirestore(firebaseUser.uid, updated);
      } catch (err) {
        handleAsyncFirestoreError(err);
        return {
          saved: false,
          error: err instanceof Error ? err.message : '약속 종료 저장 중 오류가 발생했습니다.',
        };
      }
    }
    setState((prev) => ({
      ...prev,
      workoutMissions: prev.workoutMissions.map((m) => (m.id === updated.id ? updated : m)),
    }));
    return { saved: true };
  };

  const addCustomWorkout = async (params: {
    title: string;
    defaultDurationMin?: number;
    defaultIntensity?: WorkoutIntensity;
  }): Promise<{ saved: boolean; error?: string; workout?: CustomWorkout }> => {
    const cleanTitle = (params.title || '').trim().slice(0, 50);
    if (!cleanTitle) {
      return { saved: false, error: '운동 이름을 입력해주세요.' };
    }
    const existingDup = stateRef.current.customWorkouts.find(
      (w) => w.title.trim().toLowerCase() === cleanTitle.toLowerCase()
    );
    if (existingDup) {
      return { saved: true, workout: existingDup };
    }

    const nowIso = new Date().toISOString();
    const workout: CustomWorkout = {
      id: `custom_${Date.now()}`,
      ...(firebaseUser ? { uid: firebaseUser.uid } : {}),
      title: cleanTitle,
      category: '나의 운동',
      defaultDurationMin:
        typeof params.defaultDurationMin === 'number' && Number.isFinite(params.defaultDurationMin)
          ? Math.max(5, Math.min(600, Math.round(params.defaultDurationMin)))
          : 30,
      defaultIntensity: params.defaultIntensity ?? '초급',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (firebaseUser) {
      try {
        await saveCustomWorkoutToFirestore(firebaseUser.uid, workout);
      } catch (err) {
        handleAsyncFirestoreError(err);
        return {
          saved: false,
          error: err instanceof Error ? err.message : '나의 운동 저장 중 오류가 발생했습니다.',
        };
      }
    }

    setState((prev) => ({
      ...prev,
      customWorkouts: [workout, ...prev.customWorkouts.filter((w) => w.id !== workout.id)],
    }));
    return { saved: true, workout };
  };

  const updateCustomWorkout = async (
    workoutId: string,
    patch: {
      title?: string;
      defaultDurationMin?: number;
      defaultIntensity?: WorkoutIntensity;
    }
  ): Promise<{ saved: boolean; error?: string }> => {
    const cleanTitle = patch.title !== undefined ? patch.title.trim().slice(0, 50) : undefined;
    if (patch.title !== undefined && !cleanTitle) {
      return { saved: false, error: '운동 이름을 입력해주세요.' };
    }
    const safeDuration =
      typeof patch.defaultDurationMin === 'number' && Number.isFinite(patch.defaultDurationMin)
        ? Math.max(5, Math.min(600, Math.round(patch.defaultDurationMin)))
        : undefined;

    if (firebaseUser) {
      try {
        await updateCustomWorkoutInFirestore(firebaseUser.uid, workoutId, {
          ...(cleanTitle !== undefined ? { title: cleanTitle } : {}),
          ...(safeDuration !== undefined ? { defaultDurationMin: safeDuration } : {}),
          ...(patch.defaultIntensity !== undefined ? { defaultIntensity: patch.defaultIntensity } : {}),
        });
      } catch (err) {
        handleAsyncFirestoreError(err);
        return {
          saved: false,
          error: err instanceof Error ? err.message : '나의 운동 수정 중 오류가 발생했습니다.',
        };
      }
    }

    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      customWorkouts: prev.customWorkouts.map((w) =>
        w.id === workoutId
          ? {
              ...w,
              ...(cleanTitle !== undefined ? { title: cleanTitle } : {}),
              ...(safeDuration !== undefined ? { defaultDurationMin: safeDuration } : {}),
              ...(patch.defaultIntensity !== undefined
                ? { defaultIntensity: patch.defaultIntensity }
                : {}),
              updatedAt: nowIso,
            }
          : w
      ),
    }));
    return { saved: true };
  };

  const deleteCustomWorkout = async (
    workoutId: string
  ): Promise<{ deleted: boolean; error?: string }> => {
    if (firebaseUser) {
      try {
        await deleteCustomWorkoutFromFirestore(firebaseUser.uid, workoutId);
      } catch (err) {
        handleAsyncFirestoreError(err);
        return {
          deleted: false,
          error: err instanceof Error ? err.message : '나의 운동 삭제 중 오류가 발생했습니다.',
        };
      }
    }

    setState((prev) => ({
      ...prev,
      customWorkouts: prev.customWorkouts.filter((w) => w.id !== workoutId),
    }));
    return { deleted: true };
  };

  const deletePostureRecord = (id: string) => {
    setState((prev) => ({
      ...prev,
      postureHistory: prev.postureHistory.filter((r) => r.id !== id),
    }));
    if (firebaseUser) {
      void deletePostureRecordFromFirestore(firebaseUser.uid, id).catch(handleAsyncFirestoreError);
    }
  };

  const resetDemoHistory = () => {
    // Only permitted in explicit guest demo mode; real Firebase users keep their real measurements isolated.
    if (firebaseUser) return;
    setState((prev) => ({
      ...prev,
      postureHistory: DEMO_POSTURE_HISTORY,
      fitnessResult: DEMO_FITNESS_RESULT,
    }));
  };

  return (
    <AppContext.Provider
      value={{
        state,
        authReady,
        authError,
        clearAuthError,
        firebaseUser,
        isGuestDemo,
        pendingCapture,
        selectedDetailItem,
        setSelectedDetailItem,
        selectedDetailMetric,
        setSelectedDetailMetric,
        selectedWorkoutId,
        setSelectedWorkoutId,
        showPostureDetailModal,
        setShowPostureDetailModal,
        showFitnessDetailModal,
        setShowFitnessDetailModal,
        showSeniorSimulationModal,
        setShowSeniorSimulationModal,
        seniorCompareView,
        setSeniorCompareView,
        recommendedWorkouts,
        adaptiveRecommendation,
        activeMission,
        latestCompletedMission,
        missionMetrics,
        mascotDialogue,
        workoutSubTab,
        setWorkoutSubTab,
        preselectedMissionWorkoutId,
        setPreselectedMissionWorkoutId,
        navigateToWorkoutMissionSetup,
        latestLiveAlert,
        dismissLiveAlert,
        latestPosture,
        previousPosture,
        latestSeniorSimulation,
        demoReadiness,
        uploadSeniorSimulationPhoto,
        removeSeniorSimulationPhoto,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        sendPasswordReset,
        resendVerificationEmail,
        setOnboardingStep,
        setActiveTab,
        loginDemo,
        logout,
        resetOnboarding,
        startRetakeFlow,
        cancelRetakeFlow,
        aiSideMarkerConsent,
        setAiSideMarkerConsent,
        setFrontCapture,
        setSideCapture,
        setSideAnatomicalMarkers,
        clearCaptures,
        completePostureAnalysis,
        updateRecordAnatomicalMarkers,
        estimateSideMarkersForRecord,
        reanalyzingRecordId,
        reanalyzePostureRecord,
        submitNationalFitness100,
        submitFitnessSurvey,
        useDemoFitness,
        updateGoal,
        finishOnboarding,
        updateUserProfile,
        toggleWeeklyDayComplete,
        assignWorkoutToNextEmptyDay,
        createWorkoutMission,
        startActiveMissionSession,
        completeActiveMissionSession,
        logExtraWorkoutSession,
        restActiveMissionSession,
        rescheduleActiveMissionSession,
        recordMissedSessionReason,
        finishActiveMission,
        addCustomWorkout,
        updateCustomWorkout,
        deleteCustomWorkout,
        toggleBookmarkWorkout,
        markNotificationRead,
        markAllNotificationsRead,
        updateNotificationSettings,
        deletePostureRecord,
        resetDemoHistory,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppProvider');
  return ctx;
}
