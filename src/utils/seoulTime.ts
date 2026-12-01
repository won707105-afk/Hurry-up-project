/**
 * Asia/Seoul (KST, UTC+9) 기준 날짜·시간 계산 유틸리티.
 * 기기나 서버의 로컬 타임존 설정과 무관하게 한국 표준시 기준으로 동작합니다.
 */

const SEOUL_TZ = 'Asia/Seoul';
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

export const WEEKDAY_LABELS_KO = ['일', '월', '화', '수', '목', '금', '토'] as const;
export const MONDAY_FIRST_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const;

export interface SeoulNowParts {
  dateStr: string; // "YYYY-MM-DD"
  hhmm: string;    // "HH:mm"
  weekday: number; // 0 (일) ~ 6 (토)
  nowMs: number;
}

export function getSeoulPartsFromDate(date: Date = new Date()): SeoulNowParts {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: SEOUL_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      map[p.type] = p.value;
    }
  }
  const year = map.year || '2026';
  const month = map.month || '01';
  const day = map.day || '01';
  const hour = map.hour === '24' ? '00' : map.hour || '00';
  const minute = map.minute || '00';
  const dateStr = `${year}-${month}-${day}`;
  const hhmm = `${hour}:${minute}`;
  return {
    dateStr,
    hhmm,
    weekday: getSeoulWeekday(dateStr),
    nowMs: date.getTime(),
  };
}

export function getSeoulTodayStr(now: Date = new Date()): string {
  return getSeoulPartsFromDate(now).dateStr;
}

export function parseSeoulDateTimeMs(dateStr: string, hhmm = '00:00'): number {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const [hStr, minStr] = hhmm.split(':');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const h = Number(hStr);
  const min = Number(minStr);
  if (![y, m, d, h, min].every((n) => Number.isFinite(n))) {
    return Date.now();
  }
  // KST is UTC+9 year-round without DST
  return Date.UTC(y, m - 1, d, h, min, 0, 0) - KST_OFFSET_MS;
}

export function addDaysSeoul(dateStr: string, offsetDays: number): string {
  const baseMs = parseSeoulDateTimeMs(dateStr, '12:00');
  const target = new Date(baseMs + offsetDays * 24 * 60 * 60 * 1000);
  return getSeoulPartsFromDate(target).dateStr;
}

export function getSeoulWeekday(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return 0;
  }
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
}

export function formatSeoulMonthDay(dateStr: string): string {
  const [, m, d] = dateStr.split('-');
  if (!m || !d) return dateStr;
  return `${Number(m)}.${Number(d)}`;
}

export function formatSeoulDisplayDate(dateStr: string): string {
  const [, m, d] = dateStr.split('-');
  const wd = WEEKDAY_LABELS_KO[getSeoulWeekday(dateStr)];
  if (!m || !d) return dateStr;
  return `${Number(m)}월 ${Number(d)}일 (${wd})`;
}

export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return Math.max(0, Math.min(23 * 60 + 59, h * 60 + m));
}

/**
 * 방해 금지 시간(예: 22:00 ~ 08:00처럼 자정을 넘기는 구간 포함) 판정
 */
export function isTimeInDndWindow(
  nowHhmm: string,
  dndStart = '22:00',
  dndEnd = '08:00'
): boolean {
  const cur = hhmmToMinutes(nowHhmm);
  const start = hhmmToMinutes(dndStart);
  const end = hhmmToMinutes(dndEnd);
  if (start === end) return false;
  if (start < end) {
    return cur >= start && cur < end;
  }
  // Overnight wrap (e.g. 22:00 ~ 08:00)
  return cur >= start || cur < end;
}

export function formatRemainingTimeKorean(targetMs: number, nowMs: number): string {
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) return '곧 시작해요';
  const totalMin = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMin / (60 * 24));
  const hours = Math.floor((totalMin % (60 * 24)) / 60);
  const mins = totalMin % 60;
  if (days >= 1) {
    return hours > 0 ? `${days}일 ${hours}시간 뒤` : `${days}일 뒤`;
  }
  if (hours >= 1) {
    return mins > 0 ? `${hours}시간 ${mins}분 뒤` : `${hours}시간 뒤`;
  }
  return `${Math.max(1, mins)}분 뒤`;
}

export function getTimeSlotBucketLabel(hhmm: string): string {
  const mins = hhmmToMinutes(hhmm);
  const hour = Math.floor(mins / 60);
  if (hour < 11) return '오전 (06~11시)';
  if (hour < 14) return '점심 (11~14시)';
  if (hour < 18) return '오후 (14~18시)';
  return '저녁 (18~22시)';
}
