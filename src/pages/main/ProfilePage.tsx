import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  HelpCircle,
  ImagePlus,
  Loader2,
  LogOut,
  MailCheck,
  RefreshCw,
  RotateCcw,
  Ruler,
  Scale,
  Shield,
  Sparkles,
  Target,
  Trash2,
  User,
  Calendar,
  X,
} from 'lucide-react';
import { MobileHeader, SettingsActionButton } from '../../components/CommonUI';
import { PWAInstallButton } from '../../components/PWAComponents';
import { SeniorPhotoUploadPanel } from '../../components/SeniorPhotoUploadPanel';
import {
  FRONT_CRITERIA_SPECS,
  FRONT_METRIC_ORDER,
  PILOT_CRITERIA_DISCLAIMER,
  PILOT_CRITERIA_SUBNOTE,
  SIDE_CRITERIA_SPECS,
  SIDE_METRIC_ORDER,
} from '../../config/postureCriteria';
import { GOAL_OPTIONS } from '../../data/demoData';
import {
  checkDemoPostureFilesAvailability,
  DEMO_POSTURE_ASSET_SPECS,
  DemoPostureFileStatus,
} from '../../data/samplePhotos';
import { useAppStore } from '../../hooks/useAppStore';
import { ExerciseGoalType, WeeklyFrequency } from '../../types';

type ModalSection =
  | 'profile'
  | 'goal'
  | 'measurements'
  | 'notifications'
  | 'security'
  | 'senior_upload'
  | 'demo_prep'
  | 'help'
  | null;

export const ProfilePage: React.FC = () => {
  const {
    state,
    firebaseUser,
    isGuestDemo,
    latestPosture,
    latestSeniorSimulation,
    demoReadiness,
    resendVerificationEmail,
    setActiveTab,
    updateUserProfile,
    updateGoal,
    updateNotificationSettings,
    deletePostureRecord,
    resetDemoHistory,
    resetOnboarding,
    logout,
  } = useAppStore();

  const { user, notificationSettings } = state;
  const [modal, setModal] = useState<ModalSection>(null);
  const [verificationMsg, setVerificationMsg] = useState('');
  const [sendingVerification, setSendingVerification] = useState(false);
  const [checkingStaticFiles, setCheckingStaticFiles] = useState(false);
  const [staticFileStatuses, setStaticFileStatuses] = useState<DemoPostureFileStatus[]>(() =>
    DEMO_POSTURE_ASSET_SPECS.map((spec) => ({ ...spec, exists: false }))
  );

  const refreshStaticFileStatuses = useCallback(async () => {
    setCheckingStaticFiles(true);
    try {
      const results = await checkDemoPostureFilesAvailability();
      setStaticFileStatuses(results);
    } finally {
      setCheckingStaticFiles(false);
    }
  }, []);

  useEffect(() => {
    if (modal === 'demo_prep') {
      void refreshStaticFileStatuses();
    }
  }, [modal, refreshStaticFileStatuses]);

  // Edit profile local form
  const [nickname, setNickname] = useState(user.nickname);
  const [age, setAge] = useState(String(user.age));
  const [gender, setGender] = useState<'여성' | '남성'>(user.gender);
  const [heightCm, setHeightCm] = useState(String(user.heightCm));
  const [weightKg, setWeightKg] = useState(String(user.weightKg));
  const [skeletalMuscleKg, setSkeletalMuscleKg] = useState(String(user.skeletalMuscleKg));
  const [bodyFatPct, setBodyFatPct] = useState(String(user.bodyFatPct));

  // Goal edit local state
  const [goalType, setGoalType] = useState<ExerciseGoalType>(user.goalType);
  const [weeklyFrequency, setWeeklyFrequency] = useState<WeeklyFrequency>(user.weeklyFrequency);

  const openProfileEditor = () => {
    setNickname(user.nickname);
    setAge(String(user.age));
    setGender(user.gender);
    setHeightCm(String(user.heightCm));
    setWeightKg(String(user.weightKg));
    setSkeletalMuscleKg(String(user.skeletalMuscleKg));
    setBodyFatPct(String(user.bodyFatPct));
    setModal('profile');
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateUserProfile({
      nickname: nickname.trim() || user.nickname,
      age: Math.max(10, Math.min(100, Number(age) || user.age)),
      gender,
      heightCm: Math.max(100, Math.min(230, Number(heightCm) || user.heightCm)),
      weightKg: Math.max(25, Math.min(200, Number(weightKg) || user.weightKg)),
      skeletalMuscleKg: Math.max(10, Math.min(90, Number(skeletalMuscleKg) || user.skeletalMuscleKg)),
      bodyFatPct: Math.max(3, Math.min(70, Number(bodyFatPct) || user.bodyFatPct)),
    });
    setModal(null);
  };

  const handleSaveGoal = () => {
    updateGoal(goalType, weeklyFrequency);
    setModal(null);
  };

  const menuRows: {
    id: ModalSection;
    label: string;
    Icon: React.FC<{ className?: string }>;
  }[] = [
    { id: 'senior_upload', label: '노년기 자세 이미지 등록', Icon: ImagePlus },
    { id: 'demo_prep', label: '발표·시연 준비 상태 확인', Icon: Sparkles },
    { id: 'measurements', label: '측정 정보 관리', Icon: ClipboardList },
    { id: 'notifications', label: '알림 설정', Icon: Bell },
    { id: 'security', label: '계정 및 보안', Icon: Shield },
    { id: 'help', label: '도움말', Icon: HelpCircle },
  ];

  return (
    <div className="flex flex-col bg-[#F3FBF5] pb-6">
      <MobileHeader
        title="내정보"
        showBack
        onBack={() => setActiveTab('home')}
        rightSlot={<SettingsActionButton onClick={() => setModal('notifications')} />}
      />

      <div className="px-5 space-y-3.5">
        {/* User Profile Card */}
        <button
          type="button"
          onClick={openProfileEditor}
          className="w-full heori-card p-4 flex items-center justify-between text-left hover:bg-[#FAFDFB] transition"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-full bg-[#D8F2DF] text-[#1F7A4C] flex items-center justify-center shrink-0">
              <User className="w-7 h-7" />
            </div>
            <div>
              <p className="text-[17px] font-extrabold text-[#1E2B22]">{user.nickname}님</p>
              <p className="text-[12.5px] font-semibold text-[#5E7366] mt-0.5">
                허리UP! Lv.{user.level}
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-[#889B8F]" />
        </button>

        {/* My Goal Card */}
        <button
          type="button"
          onClick={() => {
            setGoalType(user.goalType);
            setWeeklyFrequency(user.weeklyFrequency);
            setModal('goal');
          }}
          className="w-full heori-card p-4 text-left hover:bg-[#FAFDFB] transition"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[14px] font-extrabold text-[#1E2B22]">
              <Target className="w-4 h-4 text-[#1F7A4C]" />
              <span>나의 목표</span>
            </div>
            <ChevronRight className="w-5 h-5 text-[#889B8F]" />
          </div>
          <div className="mt-2.5 px-3.5 py-2.5 rounded-xl bg-[#EAF7EE] text-[13px] font-bold text-[#1F7A4C]">
            {user.goalLabel} ({user.weeklyFrequency})
          </div>
        </button>

        {/* Body Info Card */}
        <button
          type="button"
          onClick={openProfileEditor}
          className="w-full heori-card p-4 text-left hover:bg-[#FAFDFB] transition"
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-[14px] font-extrabold text-[#1E2B22]">내 정보</h3>
            <span className="text-[11px] font-semibold text-[#1F7A4C]">수정하기</span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center divide-x divide-[#E8F3EB]">
            <div className="flex flex-col items-center">
              <Calendar className="w-5 h-5 text-[#1F7A4C] mb-1" />
              <span className="text-[14px] font-extrabold text-[#1E2B22] tabular-nums">
                {user.age}세
              </span>
            </div>
            <div className="flex flex-col items-center">
              <Ruler className="w-5 h-5 text-[#1F7A4C] mb-1" />
              <span className="text-[14px] font-extrabold text-[#1E2B22] tabular-nums">
                {user.heightCm} cm
              </span>
            </div>
            <div className="flex flex-col items-center">
              <Scale className="w-5 h-5 text-[#1F7A4C] mb-1" />
              <span className="text-[14px] font-extrabold text-[#1E2B22] tabular-nums">
                {user.weightKg} kg
              </span>
            </div>
          </div>
        </button>

        {/* PWA Install Prompt Card (auto-hidden when already installed) */}
        <PWAInstallButton />

        {/* Menu List */}
        <div className="heori-card divide-y divide-[#EDF5EF] overflow-hidden">
          {menuRows.map(({ id, label, Icon }) => (
            <button
              key={label}
              type="button"
              onClick={() => setModal(id)}
              className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#F7FCF8] transition"
            >
              <div className="flex items-center gap-3">
                <Icon className="w-4.5 h-4.5 text-[#3A5243]" />
                <span className="text-[14px] font-bold text-[#1E2B22]">{label}</span>
              </div>
              <ChevronRight className="w-4.5 h-4.5 text-[#889B8F]" />
            </button>
          ))}
        </div>
      </div>

      {/* Modals */}
      {modal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center">
          <div className="w-full max-w-[390px] max-h-[85dvh] bg-white rounded-t-3xl sm:rounded-3xl p-5 overflow-y-auto shadow-2xl border border-[#DCEDE1]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-extrabold text-[#1E2B22]">
                {modal === 'profile'
                  ? '프로필 및 신체 정보 수정'
                  : modal === 'goal'
                  ? '운동 목표 변경'
                  : modal === 'measurements'
                  ? '측정 정보 관리'
                  : modal === 'notifications'
                  ? '알림 설정'
                  : modal === 'security'
                  ? '계정 및 보안'
                  : modal === 'senior_upload'
                  ? '노년기 자세 이미지 등록'
                  : modal === 'demo_prep'
                  ? '발표·시연 준비 상태 확인'
                  : '도움말 · 자세 평가 기준'}
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modal === 'profile' && (
              <form onSubmit={handleSaveProfile} className="space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-bold text-[#4D6355] mb-1">닉네임</label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#CFE3D5]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-[#4D6355] mb-1">나이</label>
                    <input
                      type="number"
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-[#CFE3D5] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#4D6355] mb-1">성별</label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as '여성' | '남성')}
                      className="w-full h-11 px-3 rounded-xl border border-[#CFE3D5] bg-white"
                    >
                      <option value="여성">여성</option>
                      <option value="남성">남성</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-[#4D6355] mb-1">키 (cm)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={heightCm}
                      onChange={(e) => setHeightCm(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-[#CFE3D5] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#4D6355] mb-1">체중 (kg)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-[#CFE3D5] tabular-nums"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-[#4D6355] mb-1">골격근량 (kg)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={skeletalMuscleKg}
                      onChange={(e) => setSkeletalMuscleKg(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-[#CFE3D5] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#4D6355] mb-1">체지방률 (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={bodyFatPct}
                      onChange={(e) => setBodyFatPct(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-[#CFE3D5] tabular-nums"
                    />
                  </div>
                </div>
                <button type="submit" className="w-full h-12 mt-2 rounded-full heori-cta font-bold">
                  저장하기
                </button>
              </form>
            )}

            {modal === 'goal' && (
              <div className="space-y-3">
                <div className="space-y-2">
                  {GOAL_OPTIONS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGoalType(g.id)}
                      className={`w-full px-3.5 py-3 rounded-xl border text-left flex items-center justify-between ${
                        goalType === g.id
                          ? 'bg-[#EAF7EE] border-[#1F7A4C] font-bold text-[#1F7A4C]'
                          : 'border-[#DCECE1] text-[#1E2B22]'
                      }`}
                    >
                      <span className="text-sm">{g.title}</span>
                      <span className="text-xs text-[#667B6E]">{g.subtitle}</span>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1">
                  {(['주 1~2회', '주 3~4회', '주 5회+'] as WeeklyFrequency[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setWeeklyFrequency(f)}
                      className={`h-10 rounded-full text-xs font-bold border ${
                        weeklyFrequency === f
                          ? 'bg-[#1F7A4C] text-white border-[#1F7A4C]'
                          : 'border-[#DCECE1] text-[#4E6457]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleSaveGoal}
                  className="w-full h-12 rounded-full heori-cta text-sm font-bold"
                >
                  목표 반영하기
                </button>
              </div>
            )}

            {modal === 'measurements' && (
              <div className="space-y-3">
                <p className="text-xs text-[#5A7062]">
                  저장된 자세 분석 기록을 관리합니다. 촬영 원본 사진은 기본적으로 장기 저장되지 않습니다.
                </p>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {state.postureHistory.map((rec) => (
                    <div
                      key={rec.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-[#FAFDFB] border border-[#E6F2EA]"
                    >
                      <div>
                        <p className="text-xs font-bold text-[#1E2B22] tabular-nums">
                          {rec.fullDateLabel} · {rec.overallScore ?? '측정불가'}점
                        </p>
                        <p className="text-[11px] text-[#667B6E]">
                          {rec.source === 'mediapipe' ? 'MediaPipe 실측' : '데모 데이터'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deletePostureRecord(rec.id)}
                        aria-label="기록 삭제"
                        className="w-8 h-8 rounded-full flex items-center justify-center text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
                {!firebaseUser && isGuestDemo && (
                  <button
                    type="button"
                    onClick={resetDemoHistory}
                    className="w-full h-11 rounded-xl border border-[#CBE0D2] text-xs font-bold text-[#1F7A4C] flex items-center justify-center gap-1.5 hover:bg-[#F0FAF3]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>데모 기본 기록 복원하기</span>
                  </button>
                )}
              </div>
            )}

            {modal === 'notifications' && (
              <div className="space-y-3">
                {/* 1. 전체 알림 ON/OFF */}
                <label className="flex items-center justify-between p-3.5 rounded-xl bg-[#EDF8F1] border border-[#BCE2C9] cursor-pointer">
                  <div>
                    <p className="text-sm font-extrabold text-[#1E2B22]">전체 알림</p>
                    <p className="text-[11px] text-[#567060]">
                      모든 앱 내 알림을 한 번에 켜거나 끌 수 있어요
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notificationSettings.allEnabled}
                    onChange={(e) =>
                      updateNotificationSettings({ allEnabled: e.target.checked })
                    }
                    className="w-5 h-5 accent-[#1F7A4C]"
                  />
                </label>

                {/* 2. 운동 알림 ON/OFF */}
                <label
                  className={`flex items-center justify-between p-3.5 rounded-xl border transition cursor-pointer ${
                    notificationSettings.allEnabled
                      ? 'bg-[#FAFDFB] border-[#E6F2EA]'
                      : 'bg-slate-50 border-slate-200 opacity-60'
                  }`}
                >
                  <div>
                    <p className="text-sm font-bold text-[#1E2B22]">운동 알림</p>
                    <p className="text-[11px] text-[#5A7062]">
                      운동 약속 1시간 전·10분 전·종료 체크 알림
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!notificationSettings.allEnabled}
                    checked={notificationSettings.workoutReminder}
                    onChange={(e) =>
                      updateNotificationSettings({ workoutReminder: e.target.checked })
                    }
                    className="w-5 h-5 accent-[#1F7A4C]"
                  />
                </label>

                {/* 3. 자세 재측정 알림 ON/OFF */}
                <label
                  className={`flex items-center justify-between p-3.5 rounded-xl border transition cursor-pointer ${
                    notificationSettings.allEnabled
                      ? 'bg-[#FAFDFB] border-[#E6F2EA]'
                      : 'bg-slate-50 border-slate-200 opacity-60'
                  }`}
                >
                  <div>
                    <p className="text-sm font-bold text-[#1E2B22]">자세 재측정 알림</p>
                    <p className="text-[11px] text-[#5A7062]">
                      마지막 실측 후 7일이 지나면 주간 변화를 안내해요
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!notificationSettings.allEnabled}
                    checked={notificationSettings.postureCheckReminder}
                    onChange={(e) =>
                      updateNotificationSettings({ postureCheckReminder: e.target.checked })
                    }
                    className="w-5 h-5 accent-[#1F7A4C]"
                  />
                </label>

                {/* 4. 방해 금지 시간 설정 (기본 22:00 ~ 08:00) */}
                <div
                  className={`p-3.5 rounded-xl border space-y-2.5 ${
                    notificationSettings.allEnabled
                      ? 'bg-[#FAFDFB] border-[#E6F2EA]'
                      : 'bg-slate-50 border-slate-200 opacity-60'
                  }`}
                >
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <p className="text-sm font-bold text-[#1E2B22]">방해 금지 시간 (한국 시간)</p>
                      <p className="text-[11px] text-[#5A7062]">
                        설정한 시간 동안은 알림을 보내지 않아요
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!notificationSettings.allEnabled}
                      checked={notificationSettings.dndEnabled}
                      onChange={(e) =>
                        updateNotificationSettings({ dndEnabled: e.target.checked })
                      }
                      className="w-5 h-5 accent-[#1F7A4C]"
                    />
                  </label>

                  {notificationSettings.dndEnabled && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="block text-[10.5px] font-bold text-[#5A7062] mb-1">
                          시작 시간
                        </label>
                        <input
                          type="time"
                          disabled={!notificationSettings.allEnabled}
                          value={notificationSettings.dndStart}
                          onChange={(e) =>
                            updateNotificationSettings({ dndStart: e.target.value })
                          }
                          className="w-full h-10 px-2.5 rounded-lg border border-[#CFE3D5] bg-white text-xs font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-bold text-[#5A7062] mb-1">
                          종료 시간
                        </label>
                        <input
                          type="time"
                          disabled={!notificationSettings.allEnabled}
                          value={notificationSettings.dndEnd}
                          onChange={(e) =>
                            updateNotificationSettings({ dndEnd: e.target.value })
                          }
                          className="w-full h-10 px-2.5 rounded-lg border border-[#CFE3D5] bg-white text-xs font-bold tabular-nums"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* 무료 플랜 알림 채널 안내 */}
                <div className="p-3 rounded-xl bg-[#F4FBF6] border border-[#DCEEE1] text-[11px] text-[#4C6254] space-y-1 leading-relaxed">
                  <p className="font-extrabold text-[#1F7A4C]">무료 알림 안내 (Asia/Seoul 기준)</p>
                  <p>• <strong>앱 내 실시간 알림</strong>: 앱이 열려 있을 때 자동으로 표시됩니다.</p>
                  <p>• <strong>캘린더(.ics) 알림</strong>: 운동 약속 탭에서 캘린더에 등록하면 앱 밖에서도 1시간·10분 전 알림을 받을 수 있어요.</p>
                  <p>• <strong>백그라운드 푸시(FCM)</strong>: 무료 플랜 운영 정책상 앱 종료 시 서버 발송 푸시는 지원되지 않습니다.</p>
                </div>
              </div>
            )}

            {modal === 'security' && (
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-[#F4FBF6] border border-[#DCEEE1] space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-[#5A7062]">
                      {firebaseUser
                        ? 'Firebase 인증 계정 (클라우드 저장 중)'
                        : isGuestDemo
                        ? '데모 체험 모드 (로컬 저장)'
                        : '로그인 계정'}
                    </p>
                    {firebaseUser && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E1F4E7] text-[#1F7A4C]">
                        {firebaseUser.providerData.some((p) => p.providerId === 'google.com')
                          ? 'Google'
                          : '이메일'}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-[#1E2B22] break-all">{user.email}</p>

                  {firebaseUser && (
                    <div className="pt-1 flex items-center justify-between gap-2 border-t border-[#E3F1E7]">
                      {firebaseUser.emailVerified ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1F7A4C]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          이메일 인증 완료
                        </span>
                      ) : (
                        <>
                          <span className="text-[11px] font-medium text-[#B45309]">
                            이메일 미인증
                          </span>
                          <button
                            type="button"
                            disabled={sendingVerification}
                            onClick={async () => {
                              setVerificationMsg('');
                              setSendingVerification(true);
                              try {
                                await resendVerificationEmail();
                                setVerificationMsg('인증 메일을 발송했습니다. 메일함을 확인해주세요.');
                              } catch {
                                setVerificationMsg('잠시 후 다시 인증 메일 발송을 시도해주세요.');
                              } finally {
                                setSendingVerification(false);
                              }
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1F7A4C] hover:underline disabled:opacity-60"
                          >
                            <MailCheck className="w-3.5 h-3.5" />
                            <span>{sendingVerification ? '발송 중...' : '인증 메일 보내기'}</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {verificationMsg && (
                    <p className="text-[11px] font-semibold text-[#1F7A4C]">{verificationMsg}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setModal(null);
                    resetOnboarding();
                  }}
                  className="w-full h-11 rounded-xl border border-[#CBE0D2] text-xs font-bold text-[#1F7A4C] hover:bg-[#F0FAF3]"
                >
                  온보딩 처음부터 다시 체험하기
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setModal(null);
                    await logout();
                  }}
                  className="w-full h-11 rounded-xl bg-[#FFF0F0] border border-[#FBCACA] text-xs font-bold text-[#D93838] flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-4 h-4" />
                  <span>로그아웃</span>
                </button>
              </div>
            )}

            {modal === 'senior_upload' && (
              <div className="space-y-3 text-xs">
                <SeniorPhotoUploadPanel
                  record={latestPosture}
                  simulation={latestSeniorSimulation}
                  title="노년기 정면·측면 사진 등록"
                  compact
                />
              </div>
            )}

            {modal === 'demo_prep' && (
              <div className="space-y-3.5 text-xs">
                {/* Readiness Status Banner */}
                <div
                  className={`p-3.5 rounded-2xl border flex items-center justify-between gap-2 ${
                    demoReadiness.isReadyForDemo
                      ? 'bg-[#EAF8EE] border-[#B6E2C4]'
                      : 'bg-[#FFFBEB] border-[#F3DF9B]'
                  }`}
                >
                  <div>
                    <p className="text-[11px] font-bold text-[#4C6555]">현재 계정 데이터 상태</p>
                    <p className="text-[14px] font-extrabold text-[#1E2B22] mt-0.5">
                      {demoReadiness.isReadyForDemo
                        ? '비교 데이터 준비 완료'
                        : `확인 항목 (${demoReadiness.readyCount}/${demoReadiness.totalCount})`}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
                      demoReadiness.isReadyForDemo
                        ? 'bg-[#1F7A4C] text-white'
                        : 'bg-[#D97706] text-white'
                    }`}
                  >
                    {demoReadiness.isReadyForDemo ? '준비 완료' : '미등록 포함'}
                  </span>
                </div>

                {/* 6-Item Readiness Checklist */}
                <div className="rounded-2xl border border-[#E2EFE6] bg-[#FAFDFB] divide-y divide-[#EDF5EF]">
                  {[
                    {
                      label: '현재 정면·측면 사진',
                      ok: demoReadiness.hasCurrentFrontPhoto && demoReadiness.hasCurrentSidePhoto,
                    },
                    {
                      label: '노년기(70세) 정면 이미지',
                      ok: demoReadiness.hasSeniorFrontImage,
                    },
                    {
                      label: '노년기(70세) 측면 이미지',
                      ok: demoReadiness.hasSeniorSideImage,
                    },
                    {
                      label: '저장 상태 완료',
                      ok: demoReadiness.isSavedInFirebase,
                    },
                    {
                      label: '현재 자세 점수 데이터',
                      ok: demoReadiness.hasPostureScoreData,
                    },
                    {
                      label: '체력 점수 데이터',
                      ok: demoReadiness.hasFitnessScoreData,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <span className="font-semibold text-[#1E2B22]">{item.label}</span>
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          item.ok ? 'text-[#1F7A4C]' : 'text-[#B45309]'
                        }`}
                      >
                        {item.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5" />
                        )}
                        <span>{item.ok ? '완료' : '미등록'}</span>
                      </span>
                    </div>
                  ))}
                </div>

                {/* Static Demo Image Files Check (public/demo/posture/*.webp) */}
                <div className="rounded-2xl border border-[#DCEEE1] bg-white p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-extrabold text-[#1E2B22]">
                        정적 시연 이미지 파일 상태
                      </p>
                      <p className="text-[10.5px] text-[#5A7062] mt-0.5">
                        GitHub Pages 배포 시 추가 API 비용 없이 사용됩니다.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={checkingStaticFiles}
                      onClick={() => void refreshStaticFileStatuses()}
                      className="min-h-[34px] px-2.5 rounded-full border border-[#CBE0D2] text-[11px] font-bold text-[#1F7A4C] hover:bg-[#F0FAF3] inline-flex items-center gap-1 shrink-0 disabled:opacity-60"
                    >
                      {checkingStaticFiles ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3" />
                      )}
                      <span>확인</span>
                    </button>
                  </div>

                  <div className="rounded-xl border border-[#E2EFE6] bg-[#FAFDFB] divide-y divide-[#EDF5EF]">
                    {staticFileStatuses.map((fileStatus) => (
                      <div
                        key={fileStatus.key}
                        className="px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-[11.5px] font-bold text-[#1E2B22]">
                            {fileStatus.label}
                          </p>
                          <p className="text-[10px] text-[#647A6C] truncate">
                            {fileStatus.repoPath}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-bold shrink-0 ${
                            fileStatus.exists ? 'text-[#1F7A4C]' : 'text-[#B45309]'
                          }`}
                        >
                          {fileStatus.exists ? '등록됨' : '미등록'}
                        </span>
                      </div>
                    ))}
                  </div>

                  {staticFileStatuses.some((f) => !f.exists) && (
                    <p className="text-[10.5px] text-[#7C5318] bg-[#FFFBEB] border border-[#F3DF9B] rounded-xl px-2.5 py-2 leading-relaxed break-keep">
                      미등록 파일은 저장소의 해당 경로(`public/demo/posture/*.webp`)에 직접 이미지 파일을 넣으면 자동 반영됩니다.
                    </p>
                  )}
                </div>

                {latestPosture && latestPosture.source !== 'demo' && (
                  <button
                    type="button"
                    onClick={() => setModal('senior_upload')}
                    className="w-full min-h-[46px] rounded-full heori-cta text-[13px] font-bold flex items-center justify-center gap-1.5"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>내 노년기 자세 이미지 등록하기</span>
                  </button>
                )}
              </div>
            )}

            {modal === 'help' && (
              <div className="space-y-3.5 text-[11.5px] text-[#45594D] leading-relaxed">
                <div>
                  <p className="text-xs font-extrabold text-[#1E2B22] mb-1.5">
                    정면 자세 평가 기준 (5항목 · MediaPipe 관절 기반)
                  </p>
                  <div className="rounded-xl border border-[#E2EFE6] overflow-hidden text-[10.5px] tabular-nums">
                    <div className="grid grid-cols-5 bg-[#F2FBF4] font-bold text-[#1E2B22] px-2 py-1.5">
                      <span>항목</span>
                      <span className="text-[#187A43]">정상</span>
                      <span className="text-[#A87100]">주의</span>
                      <span className="text-[#C2410C]">위험</span>
                      <span className="text-[#B91C1C]">심각</span>
                    </div>
                    <div className="divide-y divide-[#EDF5EF] bg-white">
                      {FRONT_METRIC_ORDER.map((id) => {
                        const spec = FRONT_CRITERIA_SPECS[id];
                        return (
                          <div key={id} className="grid grid-cols-5 px-2 py-1.5 items-center gap-0.5">
                            <span className="font-semibold text-[#1E2B22] leading-tight">
                              {spec.name}
                            </span>
                            <span>{spec.thresholds.normal}</span>
                            <span>{spec.thresholds.caution}</span>
                            <span>{spec.thresholds.risk}</span>
                            <span>{spec.thresholds.severe}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-extrabold text-[#1E2B22] mb-1.5">
                    측면 자세 평가 기준 (6항목 · CVA/FSA는 추가 기준점 필요)
                  </p>
                  <div className="rounded-xl border border-[#E2EFE6] overflow-hidden text-[10.5px] tabular-nums">
                    <div className="grid grid-cols-5 bg-[#F2FBF4] font-bold text-[#1E2B22] px-2 py-1.5">
                      <span>항목</span>
                      <span className="text-[#187A43]">정상</span>
                      <span className="text-[#A87100]">주의</span>
                      <span className="text-[#C2410C]">위험</span>
                      <span className="text-[#B91C1C]">심각</span>
                    </div>
                    <div className="divide-y divide-[#EDF5EF] bg-white">
                      {SIDE_METRIC_ORDER.map((id) => {
                        const spec = SIDE_CRITERIA_SPECS[id];
                        return (
                          <div key={id} className="grid grid-cols-5 px-2 py-1.5 items-center gap-0.5">
                            <span className="font-semibold text-[#1E2B22] leading-tight">
                              {spec.name}
                            </span>
                            <span>{spec.thresholds.normal}</span>
                            <span>{spec.thresholds.caution}</span>
                            <span>{spec.thresholds.risk}</span>
                            <span>{spec.thresholds.severe}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="text-[10.5px] text-[#667B6E] bg-[#FAFDFB] p-2.5 rounded-xl border border-[#E6F2EA] space-y-1">
                  <p>※ {PILOT_CRITERIA_DISCLAIMER}</p>
                  <p>※ {PILOT_CRITERIA_SUBNOTE}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
