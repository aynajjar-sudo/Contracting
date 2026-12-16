export type SharedByChannel = 'Email' | 'WhatsApp';

export const SHARED_BY_OPTIONS: readonly SharedByChannel[] = ['Email', 'WhatsApp'];

export const HOUR_OPTIONS: readonly string[] = Array.from({ length: 24 }, (_, idx) =>
  String(idx).padStart(2, '0')
);

export const MINUTE_OPTIONS: readonly string[] = Array.from({ length: 60 }, (_, idx) =>
  String(idx).padStart(2, '0')
);

export interface ParsedSharedDateTime {
  date: string; // YYYY-MM-DD
  year: number;
  month0: number; // 0-11
  day: number; // 1-31
  hour: string; // HH 00-23
  minute: string; // MM 00-59
}

function isValidCalendarDate(year: number, month1: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month1) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2100 || month1 < 1 || month1 > 12 || day < 1 || day > 31) return false;
  const candidate = new Date(Date.UTC(year, month1 - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month1 - 1 &&
    candidate.getUTCDate() === day
  );
}

export function getCurrentLocalSharedDateTime(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hour = String(now.getHours()).padStart(2, '0');
  const minute = String(now.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

export function isValidSharedByChannel(value?: string | null): value is SharedByChannel {
  return value === 'Email' || value === 'WhatsApp';
}

export function isValidSharedDateTime(value?: string | null): boolean {
  if (!value || typeof value !== 'string') return false;
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})$/);
  if (!match) return false;
  const year = Number(match[1]);
  const month1 = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (!isValidCalendarDate(year, month1, day)) return false;
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return false;
  if (!Number.isInteger(minute) || minute < 0 || minute > 59) return false;
  return true;
}

export function parseSharedDateTime(
  value?: string | null,
  fallbackDate: Date = new Date()
): ParsedSharedDateTime {
  if (isValidSharedDateTime(value)) {
    const match = value!.trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})$/)!;
    const year = Number(match[1]);
    const month1 = Number(match[2]);
    const day = Number(match[3]);
    return {
      date: `${match[1]}-${match[2]}-${match[3]}`,
      year,
      month0: month1 - 1,
      day,
      hour: match[4],
      minute: match[5],
    };
  }

  const fallbackIso = getCurrentLocalSharedDateTime(fallbackDate);
  const parts = fallbackIso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/)!;
  return {
    date: `${parts[1]}-${parts[2]}-${parts[3]}`,
    year: Number(parts[1]),
    month0: Number(parts[2]) - 1,
    day: Number(parts[3]),
    hour: parts[4],
    minute: parts[5],
  };
}

export function buildSharedDateTimeIso(dateIso: string, hour: string, minute: string): string {
  const safeHour = HOUR_OPTIONS.includes(hour) ? hour : '00';
  const safeMinute = MINUTE_OPTIONS.includes(minute) ? minute : '00';
  const dateMatch = dateIso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dateMatch) {
    const fallback = parseSharedDateTime(undefined);
    return `${fallback.date}T${safeHour}:${safeMinute}`;
  }
  const year = Number(dateMatch[1]);
  const month1 = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  if (!isValidCalendarDate(year, month1, day)) {
    const fallback = parseSharedDateTime(undefined);
    return `${fallback.date}T${safeHour}:${safeMinute}`;
  }
  return `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}T${safeHour}:${safeMinute}`;
}

export function formatSharedDateTimeDisplay(value?: string | null): string {
  if (!isValidSharedDateTime(value)) {
    return 'Select Shared Date & Time';
  }
  const parsed = parseSharedDateTime(value);
  return `${parsed.date} • ${parsed.hour}:${parsed.minute}`;
}
