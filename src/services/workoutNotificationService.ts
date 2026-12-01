import {
  NotificationItem,
  NotificationSettings,
  PostureAnalysisRecord,
  WorkoutMission,
} from '../types';
import {
  getSeoulPartsFromDate,
  isTimeInDndWindow,
  parseSeoulDateTimeMs,
} from '../utils/seoulTime';

export interface NotificationEvaluationOutput {
  newAlerts: NotificationItem[];
  newEventKeys: string[];
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  allEnabled: true,
  workoutReminder: true,
  postureCheckReminder: true,
  dndEnabled: true,
  dndStart: '22:00',
  dndEnd: '08:00',
};

/**
 * 무료 앱 내 알림 스케줄러 (Asia/Seoul 기준)
 * - 1시간 전: "오늘 저랑 운동하기로 한 거 기억하죠?"
 * - 10분 전: "운동복 입었어요? 저 기다리는 중인데."
 * - 종료 시점 미체크: "운동 끝났어요? 체크가 아직 없어서요 👀" (단, '지금 운동할게요' 진행 중이면 유예)
 * - 완료/휴식/변경/중단된 세션은 남은 불필요 알림 중단
 * - 방해 금지 시간(기본 22:00~08:00) 및 전체/운동/자세 알림 설정 준수
 * - 앱 미실행 중 지난 미완료 일정은 재접속 시 단일 요약 알림 1회로 묶어 전달
 */
export function evaluateDueInAppNotifications(params: {
  mission: WorkoutMission | null | undefined;
  newlyMissedCount?: number;
  latestPosture: PostureAnalysisRecord | null;
  settings: NotificationSettings;
  dispatchedEventKeys: string[];
  now?: Date;
}): NotificationEvaluationOutput {
  const { mission, latestPosture, settings, dispatchedEventKeys } = params;
  const now = params.now ?? new Date();
  const seoulNow = getSeoulPartsFromDate(now);

  if (!settings.allEnabled) {
    return { newAlerts: [], newEventKeys: [] };
  }

  if (
    settings.dndEnabled &&
    isTimeInDndWindow(seoulNow.hhmm, settings.dndStart || '22:00', settings.dndEnd || '08:00')
  ) {
    return { newAlerts: [], newEventKeys: [] };
  }

  const knownKeys = new Set(dispatchedEventKeys);
  const newAlerts: NotificationItem[] = [];
  const newEventKeys: string[] = [];

  const pushAlert = (alert: NotificationItem) => {
    if (alert.eventKey && knownKeys.has(alert.eventKey)) return;
    if (alert.eventKey) {
      knownKeys.add(alert.eventKey);
      newEventKeys.push(alert.eventKey);
    }
    newAlerts.push(alert);
  };

  if (settings.workoutReminder && mission && mission.status === 'active') {
    for (const session of mission.sessions) {
      // Stop remaining triggers when session is completed, rested, missed, or mission canceled
      if (
        session.status === 'completed' ||
        session.status === 'rest' ||
        session.status === 'missed'
      ) {
        continue;
      }

      const startMs = parseSeoulDateTimeMs(session.dateStr, session.startTime);
      const endMs = startMs + Math.max(10, session.durationMin) * 60 * 1000;
      const nowMs = seoulNow.nowMs;

      const oneHourBeforeMs = startMs - 60 * 60 * 1000;
      const tenMinBeforeMs = startMs - 10 * 60 * 1000;

      // 1. 1시간 전 알림 (아직 시작 전 scheduled/rescheduled 상태일 때만)
      if (
        (session.status === 'scheduled' || session.status === 'rescheduled') &&
        nowMs >= oneHourBeforeMs &&
        nowMs < tenMinBeforeMs
      ) {
        pushAlert({
          id: `notif-1h-${mission.id}-${session.id}`,
          eventKey: `${mission.id}:${session.id}:${session.startTime}:before_1h`,
          kind: 'before_1h',
          sessionId: session.id,
          title: `${session.workoutTitle} 1시간 전`,
          body: '오늘 저랑 운동하기로 한 거 기억하죠?',
          timeLabel: seoulNow.hhmm,
          read: false,
          targetTab: 'workout',
          createdAt: now.toISOString(),
        });
      }

      // 2. 10분 전 알림 (시작 전~예정 종료 직전까지 아직 시작 안 눌렀을 때)
      if (
        (session.status === 'scheduled' || session.status === 'rescheduled') &&
        nowMs >= tenMinBeforeMs &&
        nowMs < endMs
      ) {
        pushAlert({
          id: `notif-10m-${mission.id}-${session.id}`,
          eventKey: `${mission.id}:${session.id}:${session.startTime}:before_10m`,
          kind: 'before_10m',
          sessionId: session.id,
          title: `${session.workoutTitle} 10분 전`,
          body: '운동복 입었어요? 저 기다리는 중인데.',
          timeLabel: seoulNow.hhmm,
          read: false,
          targetTab: 'workout',
          createdAt: now.toISOString(),
        });
      }

      // 3. 종료 시점 미체크 알림
      // '지금 운동할게요'(in_progress) 상태이면 종료 + 15분까지 보류/유예!
      const endTriggerMs = session.status === 'in_progress' ? endMs + 15 * 60 * 1000 : endMs;
      const sameDayCutoffMs = endMs + 3 * 60 * 60 * 1000;
      if (nowMs >= endTriggerMs && nowMs <= sameDayCutoffMs) {
        pushAlert({
          id: `notif-end-${mission.id}-${session.id}`,
          eventKey: `${mission.id}:${session.id}:${session.startTime}:end_check`,
          kind: 'end_check',
          sessionId: session.id,
          title: `${session.workoutTitle} 체크 대기 중`,
          body: '운동 끝났어요? 체크가 아직 없어서요 👀',
          timeLabel: seoulNow.hhmm,
          read: false,
          targetTab: 'workout',
          createdAt: now.toISOString(),
        });
      }
    }

    // 4. 앱 미실행 중 지나간 미완료 일정 단일 요약 알림 (중복 없이 하루 1회)
    const unrecordedMissed = mission.sessions.filter(
      (s) => s.status === 'missed' && !s.missedReason
    );
    if (unrecordedMissed.length > 0 && (params.newlyMissedCount ?? unrecordedMissed.length) > 0) {
      pushAlert({
        id: `notif-catchup-${mission.id}-${seoulNow.dateStr}`,
        eventKey: `${mission.id}:catchup:${seoulNow.dateStr}:${unrecordedMissed.length}`,
        kind: 'catchup',
        title: `놓친 운동 약속 ${unrecordedMissed.length}건 요약`,
        body: '지나간 약속이 있어요. 사유를 남기거나 다음 약속 시간으로 이어가 볼까요?',
        timeLabel: seoulNow.hhmm,
        read: false,
        targetTab: 'workout',
        createdAt: now.toISOString(),
      });
    }
  }

  // 5. 자세 재측정 알림 (마지막 실측 후 7일 경과 시 주 1회)
  if (settings.postureCheckReminder && latestPosture && latestPosture.source === 'mediapipe') {
    const daysSince = Math.floor(
      (seoulNow.nowMs - latestPosture.timestamp) / (24 * 60 * 60 * 1000)
    );
    if (daysSince >= 7) {
      const weekBucket = Math.floor(daysSince / 7);
      pushAlert({
        id: `notif-posture-${latestPosture.id}-w${weekBucket}`,
        eventKey: `posture:${latestPosture.id}:week_${weekBucket}`,
        kind: 'posture',
        title: '이번 주 자세 재측정 시간이에요',
        body: `마지막 측정 후 ${daysSince}일이 지났어요. 자세 변화 그래프를 업데이트해볼까요?`,
        timeLabel: seoulNow.hhmm,
        read: false,
        targetTab: 'posture_check',
        createdAt: now.toISOString(),
      });
    }
  }

  return { newAlerts, newEventKeys };
}
