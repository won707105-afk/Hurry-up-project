import { WorkoutMission } from '../types';
import { parseSeoulDateTimeMs } from './seoulTime';

function toIcsUtcString(epochMs: number): string {
  const d = new Date(epochMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const h = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  const s = String(d.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${day}T${h}${min}${s}Z`;
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * 2주 운동 약속용 RFC 5545 .ics 파일 생성기.
 * - 예정/진행중/변경된 세션만 포함 (완료/휴식/미완료 세션 제외)
 * - 외부 캘린더용 알림은 시작 1시간 전(-PT60M), 시작 10분 전(-PT10M)만 등록
 * - 종료 시점 미체크 알림은 앱 내 알림 전용이므로 .ics에 포함하지 않음
 */
export function buildMissionIcsContent(mission: WorkoutMission): string {
  const nowUtc = toIcsUtcString(Date.now());
  const exportableSessions = mission.sessions.filter(
    (s) => s.status === 'scheduled' || s.status === 'in_progress' || s.status === 'rescheduled'
  );

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HeoriUP//WorkoutMission//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(`허리UP! ${mission.title}`)}`,
    'X-WR-TIMEZONE:Asia/Seoul',
  ];

  for (const session of exportableSessions) {
    const startMs = parseSeoulDateTimeMs(session.dateStr, session.startTime);
    const endMs = startMs + Math.max(10, session.durationMin) * 60 * 1000;
    const summary = `[허리UP!] ${session.workoutTitle} (${session.durationMin}분)`;
    const description = [
      `목표 강도: ${session.intensity}`,
      `목표 시간: ${session.durationMin}분`,
      '허리UP!과 약속한 운동 시간이에요. (외부 캘린더 일정은 앱 내 완료·변경과 자동 동기화되지 않습니다.)',
    ].join('\n');

    lines.push(
      'BEGIN:VEVENT',
      `UID:heoriup-${mission.id}-${session.id}@heoriup.app`,
      `DTSTAMP:${nowUtc}`,
      `DTSTART:${toIcsUtcString(startMs)}`,
      `DTEND:${toIcsUtcString(endMs)}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:오늘 저랑 운동하기로 한 거 기억하죠?',
      'TRIGGER:-PT60M',
      'END:VALARM',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:운동복 입었어요? 저 기다리는 중인데.',
      'TRIGGER:-PT10M',
      'END:VALARM',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadMissionIcsFile(mission: WorkoutMission): {
  ok: boolean;
  exportedCount: number;
} {
  const exportableCount = mission.sessions.filter(
    (s) => s.status === 'scheduled' || s.status === 'in_progress' || s.status === 'rescheduled'
  ).length;
  if (exportableCount === 0) {
    return { ok: false, exportedCount: 0 };
  }

  const content = buildMissionIcsContent(mission);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `heoriup-workout-${mission.startDateStr}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, exportedCount: exportableCount };
}
