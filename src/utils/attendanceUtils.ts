import type { AttendanceRecord } from '../types/crm.ts';

export function getTodayDateISO(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLatestClockInForMemberToday(
  records: AttendanceRecord[],
  memberId: string | undefined,
  now: Date = new Date()
): AttendanceRecord | null {
  if (!memberId || !Array.isArray(records) || records.length === 0) {
    return null;
  }

  const todayISO = getTodayDateISO(now);
  // Compare against local YYYY-MM-DD as well as UTC split date for compatibility with CRMContext
  const utcTodayISO = now.toISOString().split('T')[0];

  const matching = records.filter(
    (rec) =>
      rec.memberId === memberId &&
      (rec.date === todayISO || rec.date === utcTodayISO)
  );

  if (matching.length === 0) return null;

  return [...matching].sort((a, b) =>
    (b.loginTime || '').localeCompare(a.loginTime || '')
  )[0];
}

export interface ClockInFeedback {
  tone: 'success' | 'warning' | 'error';
  message: string;
}

export function hasOpenDutyShiftToday(record: AttendanceRecord | null): boolean {
  if (!record) return false;
  if (record.isMobileAttempt || record.status === 'mobile_blocked') return false;
  return !record.logoutTime;
}

export function formatShiftDurationLabel(loginTime?: string, logoutTime?: string): string | null {
  if (!loginTime || !logoutTime) return null;
  const startMs = Date.parse(loginTime);
  const endMs = Date.parse(logoutTime);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
    return null;
  }
  const totalMinutes = Math.round((endMs - startMs) / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}h ${minutes}m`;
}

export function formatClockInFeedback(record: AttendanceRecord): ClockInFeedback {
  if (record.isMobileAttempt || record.status === 'mobile_blocked') {
    return {
      tone: 'error',
      message: `Clock-in blocked at ${record.loginFormatted}: mobile network is not permitted under the Office Desktop LAN policy.`,
    };
  }
  if (record.isLate || record.status === 'present_late') {
    return {
      tone: 'warning',
      message: `Clocked in at ${record.loginFormatted} · Flagged as Late Arrival (Scheduled Shift: ${record.scheduledShiftStart}).`,
    };
  }
  return {
    tone: 'success',
    message: `Verified present on time at ${record.loginFormatted} on ${record.networkLocation}.`,
  };
}

export function formatClockOutFeedback(record: AttendanceRecord): ClockInFeedback {
  const duration = formatShiftDurationLabel(record.loginTime, record.logoutTime);
  const durationSuffix = duration ? ` (Duty Duration: ${duration})` : '';
  return {
    tone: 'success',
    message: `Clocked out at ${record.logoutFormatted || 'end of duty'} · End-of-duty check-out recorded on ${record.networkLocation}${durationSuffix}.`,
  };
}
