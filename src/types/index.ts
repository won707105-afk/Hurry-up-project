export type PostureStatus = '정상' | '주의' | '위험' | '심각' | '측정불가';

export type PostureItemId = 'forwardHead' | 'roundShoulder' | 'shoulderHeight' | 'pelvisHeight';

export type FrontMetricId =
  | 'headTilt'
  | 'shoulderTilt'
  | 'pelvicTilt'
  | 'trunkTilt'
  | 'kneeDeviation';

export type SideMetricId =
  | 'cva'
  | 'fsa'
  | 'headForward'
  | 'torsoForward'
  | 'fullBodyVertical'
  | 'kneeFlexion';

export type AllPostureMetricId = FrontMetricId | SideMetricId;

export type MeasurementMethod =
  | 'anatomical_marker'
  | 'mediapipe_landmark'
  | 'mediapipe_proxy'
  | 'unavailable'
  | 'demo';

export type MarkerSource =
  | 'none'
  | 'ai_estimated'
  | 'user_adjusted'
  | 'user_confirmed';

export type ValidationStatus =
  | 'verified_manual'
  | 'ai_unverified'
  | 'proxy_fallback'
  | 'insufficient_markers'
  | 'ai_rejected'
  | 'not_applicable';

export interface AnatomicalPoint {
  x: number; // normalized [0..1]
  y: number; // normalized [0..1]
}

export interface AnatomicalMarkers {
  tragus?: AnatomicalPoint;
  c7?: AnatomicalPoint;
  acromion?: AnatomicalPoint;
  facing?: 'left' | 'right' | 'unknown';
  source?: MarkerSource;
  aiModel?: string;
  estimatedAt?: string;
  occlusionNote?: string;
}

export interface MarkerValidationReport {
  isValid: boolean;
  tragusValid: boolean;
  c7Valid: boolean;
  acromionValid: boolean;
  facing: 'left' | 'right' | 'unknown';
  issues: string[];
  occlusionNote?: string;
  model?: string;
  estimatedAt?: string;
}

export type OnboardingStep =
  | 'welcome'           // 1. 시작 (환영)
  | 'login'             // 2. 로그인
  | 'capture_front'     // 3. 자세 촬영 1/2 (정면)
  | 'capture_side'      // 4. 자세 촬영 2/2 (측면)
  | 'analyzing'         // 5. AI 자세 분석 중
  | 'posture_result'    // 6. AI 자세 분석 결과 (종합)
  | 'posture_detail'    // 7. 문제 부위 상세 분석
  | 'senior_simulation' // 7.5. 노년기 자세 시뮬레이션 비교
  | 'fitness_choice'    // 8. 체력 평가 선택
  | 'fitness_input'     // 9. 국민체력100 기록 입력
  | 'fitness_survey'    // 10. 간접 측정 설문지
  | 'goal_setting'      // 11. 운동 목표 설정
  | 'fitness_result'    // 12. 체력 분석 결과
  | 'workout_recommend' // 13. 맞춤 운동 추천
  | 'onboarding_done';  // 14. 온보딩 완료 및 홈 진입

export type MainTab = 'home' | 'analysis' | 'workout' | 'posture_check' | 'profile';

export type ExerciseGoalType =
  | 'posture'   // 자세 교정
  | 'health'    // 건강 체력 향상
  | 'athletic'  // 운동 체력 향상
  | 'body'      // 체형 관리
  | 'stress';   // 스트레스 해소

export type WeeklyFrequency = '주 1~2회' | '주 3~4회' | '주 5회+';

export interface UserProfile {
  nickname: string;
  email: string;
  level: number;
  age: number;
  gender: '여성' | '남성';
  heightCm: number;
  weightKg: number;
  skeletalMuscleKg: number;
  bodyFatPct: number;
  goalType: ExerciseGoalType;
  goalLabel: string;
  weeklyFrequency: WeeklyFrequency;
}

export interface PostureItemResult {
  id: PostureItemId;
  name: string;
  tabLabel: string;
  status: PostureStatus;
  valueText: string;
  numericValue: number | null;
  unit: string;
  normalRange: string;
  thresholdNote: string;
  description: string;
  focusAreas: string[];
  recommendedMoves: string[];
  isMeasurable: boolean;
  isProvisional?: boolean;
  measurementNote: string;
}

export type UnavailableFailureCategory =
  | 'landmark_not_detected'
  | 'low_visibility'
  | 'missing_anatomical_marker'
  | 'calculation_error'
  | 'existing_data_missing'
  | 'storage_error';

export interface UnavailableReasonInfo {
  category: UnavailableFailureCategory;
  label: string;
  detail: string;
  solution: string;
  recheckRequired?: boolean;
}

export interface ProxyMetricEstimate {
  label: string;
  valueText: string;
  note: string;
}

export interface PostureMetricDetail {
  id: AllPostureMetricId;
  view: 'front' | 'side';
  name: string;
  tabLabel: string;
  value: number | null;
  unit: string;
  valueText: string;
  status: PostureStatus;
  method: MeasurementMethod;
  markerSource?: MarkerSource;
  validationStatus?: ValidationStatus;
  isProvisional?: boolean;
  confidence: number | null;
  isMeasurable: boolean;
  normalRange: string;
  thresholdNote: string;
  description: string;
  focusAreas: string[];
  recommendedMoves: string[];
  measurementNote: string;
  unavailableReason?: UnavailableReasonInfo;
  proxyEstimate?: ProxyMetricEstimate;
  legacyReferenceText?: string;
}

export interface PoseLandmarkPoint {
  x: number;
  y: number;
  z?: number | null;
  visibility?: number | null;
  presence?: number | null;
}

export interface ImageDimensionEntry {
  width: number;
  height: number;
}

export interface PostureImageDimensions {
  front?: ImageDimensionEntry;
  side?: ImageDimensionEntry;
}

export interface FitnessDetailMetric {
  id: 'cardio' | 'muscularEndurance' | 'flexibility' | 'balance' | 'coreStability';
  label: string;
  score: number;
  status: PostureStatus;
}

export interface RecordFitnessSnapshot {
  totalScore: number | null;
  healthFitnessScore: number | null;
  athleticFitnessScore: number | null;
  overallStatus: PostureStatus;
  metrics: FitnessDetailMetric[];
  weakPointNote: string;
}

export interface PostureAnalysisRecord {
  id: string;
  dateLabel: string;      // e.g. "01.14"
  timeLabel?: string;     // e.g. "14:30"
  fullDateLabel: string;  // e.g. "2025.01.14 (화)"
  measuredAt?: string;    // ISO timestamp
  timestamp: number;
  overallScore: number | null;
  overallStatus: PostureStatus;
  source: 'demo' | 'mediapipe';
  criteriaVersion?: string;
  analysisVersion?: string;
  schemaVersion?: string;
  frontImageUrl?: string;   // stored photo URL or compact thumbnail
  sideImageUrl?: string;    // stored photo URL or compact thumbnail
  frontImageRef?: string;   // explicit compact front photo ref in Firestore
  sideImageRef?: string;    // explicit compact side photo ref in Firestore
  frontPreviewUrl?: string; // session-only high-res preview
  sidePreviewUrl?: string;  // session-only high-res preview
  photoRefs?: {
    front?: string;
    side?: string;
  };
  imageDimensions?: PostureImageDimensions;
  frontImageWidth?: number;
  frontImageHeight?: number;
  sideImageWidth?: number;
  sideImageHeight?: number;
  frontLandmarks?: PoseLandmarkPoint[];
  sideLandmarks?: PoseLandmarkPoint[];
  anatomicalMarkers?: AnatomicalMarkers;
  aiEstimatedMarkers?: AnatomicalMarkers;
  markerSource?: MarkerSource;
  cvaDeg?: number | null;
  fsaDeg?: number | null;
  measurementMethod?: string;
  validationStatus?: ValidationStatus;
  markerValidationReport?: MarkerValidationReport;
  aiConsentAccepted?: boolean;
  frontMetrics?: Record<FrontMetricId, PostureMetricDetail>;
  sideMetrics?: Record<SideMetricId, PostureMetricDetail>;
  items: Record<PostureItemId, PostureItemResult>;
  originalItems?: Record<PostureItemId, PostureItemResult>;
  reanalyzedAt?: string;
  kneeAlignment?: {
    status: PostureStatus;
    valueText: string;
    description: string;
  };
  fitnessSnapshot?: RecordFitnessSnapshot;
  summaryTip: string;
}

export interface NationalFitness100Input {
  gripStrengthKg: string;       // 악력 (kg)
  sitUpsCount: string;          // 윗몸말아올리기 (회)
  standingLongJumpCm: string;   // 제자리멀리뛰기 (cm)
  sitAndReachCm: string;        // 앉아윗몸앞으로굽히기 (cm)
  shuttleRunCount: string;      // 왕복오래달리기 (회)
}

export interface FitnessSurveyResponse {
  activityLevel: '낮음' | '보통' | '높음';
  fatigueFrequency: '아니요' | '가끔' | '자주';
  walkingComfort: '힘들어요' | '보통' | '편해요';
  flexibility: '아니요' | '보통' | '네';
}

export interface FitnessWeakness {
  title: string;
  description: string;
  level: 'warning' | 'caution';
}

export interface FitnessAssessmentResult {
  source: 'demo' | 'national100' | 'survey';
  healthFitnessScore: number | null;   // 건강체력 점수
  athleticFitnessScore: number | null; // 운동체력 점수
  totalScore: number | null;           // 종합 체력 점수
  overallStatus: PostureStatus;
  weaknesses: FitnessWeakness[];
  note: string;
}

export type SportCategoryName =
  | '나의 운동'
  | '유산소 운동'
  | '근력 및 체력 운동'
  | '자세 및 유연성 운동'
  | '생활체육 및 구기 종목'
  | '레저 및 기타 운동';

export type WorkoutThumbnailType =
  | 'pilates'
  | 'swimming'
  | 'crossfit'
  | 'stretching'
  | 'chin_tuck'
  | 'band_row'
  | 'core_plank'
  | 'walking'
  | 'yoga'
  | 'running'
  | 'badminton'
  | 'cycling'
  | 'climbing'
  | 'tennis'
  | 'dance'
  | 'hiking'
  | 'gym'
  | 'custom';

export interface WorkoutItem {
  id: string;
  title: string;
  subtitle: string;
  category: '자세 교정' | '근력' | '유연성' | '유산소';
  intensity: '초급' | '중급' | '고급';
  durationMin: number;
  thumbnailType: WorkoutThumbnailType;
  targetPostures: PostureItemId[];
  targetFitness: ('심폐지구력' | '근지구력' | '유연성' | '전신근력')[];
  improveTags: string[];
  complementTags: string[];
  description: string;
  targetBodyParts: string[];
  cautions: string[];
  recommendationReason?: string;
}

export interface ScheduleSportOption {
  id: string;
  title: string;
  category: Exclude<SportCategoryName, '나의 운동'>;
  defaultDurationMin: number;
  defaultIntensity: WorkoutIntensity;
  thumbnailType: WorkoutThumbnailType;
}

export interface CustomWorkout {
  id: string;
  uid?: string;
  title: string;
  category: '나의 운동';
  defaultDurationMin?: number;
  defaultIntensity?: WorkoutIntensity;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyPlanDay {
  dayIndex: number; // 0: 월 ~ 6: 일
  dayLabel: string;
  workoutId: string | null;
  workoutTitle: string;
  durationMin: number;
  completed: boolean;
  completedAt?: string;
}

export interface WorkoutLogEntry {
  id: string;
  workoutId: string;
  workoutTitle: string;
  dateLabel: string;
  durationMin: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  timeLabel: string;
  read: boolean;
  targetTab?: MainTab;
  eventKey?: string;
  kind?: 'before_1h' | 'before_10m' | 'end_check' | 'catchup' | 'posture' | 'general';
  sessionId?: string;
  createdAt?: string;
}

export interface NotificationSettings {
  allEnabled: boolean;
  workoutReminder: boolean;
  postureCheckReminder: boolean;
  dndEnabled: boolean;
  dndStart: string; // "HH:mm", default "22:00"
  dndEnd: string;   // "HH:mm", default "08:00"
  weeklyReport?: boolean; // kept optional for legacy backward compatibility
}

export interface CaptureValidationResult {
  isValid: boolean;
  personCount: number;
  headToToeVisible: boolean;
  notClipped: boolean;
  confidenceOk: boolean;
  orientationOk: boolean;
  issues: string[];
  uncertaintyNote?: string;
  landmarks: PoseLandmarkPoint[];
  imageWidth?: number;
  imageHeight?: number;
  averageConfidence?: number;
}

export type MascotMood =
  | 'happy'
  | 'curious'
  | 'proud'
  | 'waiting'
  | 'concerned'
  | 'resting';

export type WorkoutIntensity = '초급' | '중급' | '고급';

export type MissionSessionStatus =
  | 'scheduled'
  | 'in_progress'
  | 'completed'
  | 'missed'
  | 'rest'
  | 'rescheduled';

export type MissedWorkoutReason =
  | '시간 부족'
  | '피로'
  | '흥미 부족'
  | '강도 부담'
  | '신체 불편'
  | '기타';

export interface MissionWeekdaySchedule {
  weekday: number; // 0 (일) ~ 6 (토)
  workoutId: string;
  workoutTitle: string;
  startTime: string; // "HH:mm"
  durationMin: number;
  intensity: WorkoutIntensity;
}

export interface MissionSession {
  id: string; // e.g. "2026-11-30"
  dayIndex: number; // 0..13
  dateStr: string; // "YYYY-MM-DD" in Asia/Seoul
  weekday: number; // 0..6
  workoutId: string;
  workoutTitle: string;
  startTime: string; // "HH:mm"
  durationMin: number;
  intensity: WorkoutIntensity;
  status: MissionSessionStatus;
  startedAt?: string;
  completedAt?: string;
  rescheduledFrom?: {
    dateStr: string;
    startTime: string;
  };
  restReason?: string;
  missedReason?: MissedWorkoutReason;
  feedbackId?: string;
}

export type WorkoutSubTab = 'recommend' | 'program' | 'history';

export interface MissionEndSummary {
  totalTargetCount: number;
  completedPromisedCount: number;
  extraWorkoutCount: number;
  finalAchievementPct: number;
  adjustedAchievementPct: number;
  totalWorkoutMinutes: number;
  avgRpe: number | null;
  mostPerformedWorkout: string | null;
  highestSatisfactionWorkout: string | null;
  discomfortRecordsSummary: string[];
  nextImprovementDirection: string;
  endedAt: string;
}

export interface WorkoutMission {
  id: string;
  uid?: string;
  title: string;
  startDateStr: string; // "YYYY-MM-DD"
  endDateStr: string;   // "YYYY-MM-DD" (14일)
  status: 'active' | 'completed' | 'canceled';
  originalTargetCount: number;
  weekdayConfigs: MissionWeekdaySchedule[];
  sessions: MissionSession[];
  endSummary?: MissionEndSummary;
  createdAt: string;
  updatedAt: string;
}

export type DiscomfortArea =
  | '없음'
  | '목'
  | '어깨'
  | '허리'
  | '골반'
  | '무릎'
  | '발목'
  | '기타'
  | '목/어깨';

export type DiscomfortSeverity = '약함' | '보통' | '심함';

export type RelativeIntensityRating =
  | '평소보다 쉬웠어요'
  | '평소와 비슷했어요'
  | '평소보다 힘들었어요'
  | '처음 하는 운동이에요';

export type EnjoymentRating =
  | '완전 재밌어요'
  | '나쁘지 않았어요'
  | '그냥 그래요'
  | '좀 지루해요'
  | '다시 하고 싶지 않아요';

export type ReparticipationChoice = '또 하고 싶어요' | '다른 운동을 해보고 싶어요';

export interface WorkoutBehaviorLog {
  id: string;
  uid?: string;
  missionId?: string;
  sessionId?: string;
  isExtraWorkout?: boolean;
  dateStr: string; // "YYYY-MM-DD" Asia/Seoul
  plannedTimeSlot?: string; // "HH:mm"
  completedTimeSlot?: string; // "HH:mm"
  outcome: 'completed' | 'missed' | 'rest';
  plannedWorkoutId?: string;
  actualWorkoutId?: string;
  actualWorkoutTitle?: string;
  actualDurationMin?: number; // undefined if skipped
  rpe?: number; // 0..10 optional
  relativeIntensity?: RelativeIntensityRating;
  satisfaction?: number; // 1..5 optional
  enjoymentRating?: EnjoymentRating;
  hasDiscomfort?: boolean;
  discomfortArea?: DiscomfortArea;
  discomfortAreas?: DiscomfortArea[];
  discomfortSeverity?: DiscomfortSeverity;
  reparticipationIntent?: boolean; // optional
  reparticipationPreference?: ReparticipationChoice;
  missedReason?: MissedWorkoutReason;
  createdAt: string;
}

export type RecommendationFactorId =
  | 'postureFit'
  | 'fitnessFit'
  | 'goalFit'
  | 'preference'
  | 'intensityFit'
  | 'sustainability';

export interface RecommendationFactorScore {
  id: RecommendationFactorId;
  label: string;
  rawScore: number | null; // 0..100 or null when omitted
  baseWeight: number;
  effectiveWeight: number; // renormalized 0..1
  included: boolean;
  note: string;
}

export interface NextMissionProposal {
  shouldPropose: boolean;
  title: string;
  reason: string;
  suggestedDurationMin?: number;
  suggestedIntensity?: WorkoutIntensity;
  suggestedTimeSlot?: string;
}

export interface RecommendationSnapshotEntry {
  workoutId: string;
  workoutTitle: string;
  score: number;
  recommendedIntensity: WorkoutIntensity;
  recommendedDurationMin: number;
  recommendedWeeklyFrequency: string;
  reason: string;
  factorBreakdown: RecommendationFactorScore[];
}

export interface RecommendationSnapshot {
  id: string;
  algorithmVersion: string;
  generatedAt: string;
  validCompletedLogCount: number;
  behaviorBlendRatio: number;
  postureVerificationNote?: string;
  appliedRules: string[];
  top3: RecommendationSnapshotEntry[];
}

export type SeniorSimulationView = 'front' | 'side';

export type SeniorSimulationGenerationStatus =
  | 'idle'
  | 'generating'
  | 'completed'
  | 'partial'
  | 'failed'
  | 'insufficient_data';

export type SeniorViewGenerationStatus =
  | 'idle'
  | 'generating'
  | 'completed'
  | 'failed'
  | 'insufficient_data';

export interface SeniorSimulationRecord {
  id: string; // matches measurementId / posture record ID
  uid?: string;
  userId: string;
  measurementId: string;
  sourceMeasurementId: string;
  targetAge: 70;
  scenarioVersion: string;
  consentAccepted: boolean;
  generationStatus: SeniorSimulationGenerationStatus;
  frontGenerationStatus: SeniorViewGenerationStatus;
  sideGenerationStatus: SeniorViewGenerationStatus;
  frontImageUrl?: string;
  sideImageUrl?: string;
  frontImageRef?: string;
  sideImageRef?: string;
  frontErrorCode?: string;
  frontErrorMessage?: string;
  sideErrorCode?: string;
  sideErrorMessage?: string;
  model?: string;
  modelName?: string;
  demoModeUsed?: boolean;
  fallbackUsed?: boolean;
  frontSourceMode?: 'cached' | 'openai' | 'demo' | 'fallback';
  sideSourceMode?: 'cached' | 'openai' | 'demo' | 'fallback';
  fallbackReason?: string;
  generatedAt?: string;
  createdAt: string;
  updatedAt: string;
}

