/**
 * Timezone-aware date & relative-time resolution utilities.
 */

export function getLocalDateParts(now: Date, timeZone: string): {
  year: number;
  month: number;
  day: number;
  isoDate: string;
  weekday: string;
} {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'long',
    });
    const parts = formatter.formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const year = Number(get('year'));
    const month = Number(get('month'));
    const day = Number(get('day'));
    const weekday = get('weekday');
    const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return { year, month, day, isoDate, weekday };
  } catch {
    const isoDate = now.toISOString().slice(0, 10);
    return {
      year: now.getUTCFullYear(),
      month: now.getUTCMonth() + 1,
      day: now.getUTCDate(),
      isoDate,
      weekday: 'Today',
    };
  }
}

export function resolveRelativeDate(
  phrase: 'today' | 'tomorrow' | 'next_week' | string,
  timeZone = 'UTC',
  now = new Date(),
): string {
  const base = getLocalDateParts(now, timeZone);
  const utcMidday = new Date(Date.UTC(base.year, base.month - 1, base.day, 12, 0, 0));

  const normalized = phrase.trim().toLowerCase();
  if (normalized === 'today') {
    return utcMidday.toISOString().slice(0, 10);
  }
  if (normalized === 'tomorrow') {
    utcMidday.setUTCDate(utcMidday.getUTCDate() + 1);
    return utcMidday.toISOString().slice(0, 10);
  }
  if (normalized === 'next_week' || normalized === 'next week') {
    utcMidday.setUTCDate(utcMidday.getUTCDate() + 7);
    return utcMidday.toISOString().slice(0, 10);
  }
  // ISO date fallback
  if (/^\d{4}-\d{2}-\d{2}/.test(normalized)) {
    return normalized.slice(0, 10);
  }
  return base.isoDate;
}

export function combineLocalDateAndTime(
  isoDate: string,
  time24OrText: string,
  tzOffsetMinutes = 0,
): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const parsedTime = parseTimeString(time24OrText) ?? { hours: 9, minutes: 0 };
  const utcMs =
    Date.UTC(y || 2026, (m || 1) - 1, d || 1, parsedTime.hours, parsedTime.minutes, 0) +
    tzOffsetMinutes * 60_000;
  return new Date(utcMs).toISOString();
}

export function parseTimeString(input: string): { hours: number; minutes: number } | null {
  const match = input.trim().match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2] ?? '0');
  const meridiem = match[3]?.toLowerCase();
  if (Number.isNaN(hours) || Number.isNaN(minutes) || minutes > 59) return null;
  if (meridiem === 'pm' && hours < 12) hours += 12;
  if (meridiem === 'am' && hours === 12) hours = 0;
  if (hours > 23) return null;
  return { hours, minutes };
}
