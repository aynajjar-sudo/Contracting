import test from 'node:test';
import assert from 'node:assert/strict';
import type { AttendanceRecord } from '../types/crm.ts';
import {
  formatClockInFeedback,
  formatClockOutFeedback,
  formatShiftDurationLabel,
  getLatestClockInForMemberToday,
  getTodayDateISO,
  hasOpenDutyShiftToday,
} from './attendanceUtils.ts';

const SAMPLE_NOW = new Date('2026-11-22T09:15:00.000Z');

function makeRecord(overrides: Partial<AttendanceRecord>): AttendanceRecord {
  return {
    id: 'att-1',
    memberId: 'hoc-1',
    memberName: 'Amer Alnajjar',
    role: 'head_of_contracting',
    loginTime: '2026-11-22T08:15:00.000Z',
    loginFormatted: '08:15',
    date: '2026-11-22',
    deviceType: 'desktop',
    userAgentSnippet: 'Desktop Workstation',
    isMobileAttempt: false,
    isLate: false,
    scheduledShiftStart: '08:30 AM',
    status: 'present_ontime',
    networkLocation: 'Nirvana HQ Office LAN (10.10.4.15)',
    ...overrides,
  };
}

test('getTodayDateISO formats YYYY-MM-DD cleanly', () => {
  const d = new Date(2026, 10, 22, 8, 5, 0);
  assert.equal(getTodayDateISO(d), '2026-11-22');
});

test('getLatestClockInForMemberToday returns null when no record matches today', () => {
  const records = [
    makeRecord({ id: 'att-old', date: '2026-11-21', loginTime: '2026-11-21T08:15:00.000Z' }),
    makeRecord({ id: 'att-other', memberId: 'de-1', date: '2026-11-22' }),
  ];

  assert.equal(getLatestClockInForMemberToday(records, 'hoc-1', SAMPLE_NOW), null);
  assert.equal(getLatestClockInForMemberToday(records, undefined, SAMPLE_NOW), null);
});

test('getLatestClockInForMemberToday picks the latest record for the member today', () => {
  const earlier = makeRecord({
    id: 'att-early',
    loginTime: '2026-11-22T08:12:00.000Z',
    loginFormatted: '08:12',
  });
  const latest = makeRecord({
    id: 'att-late',
    loginTime: '2026-11-22T09:02:00.000Z',
    loginFormatted: '09:02',
    isLate: true,
    status: 'present_late',
  });

  const result = getLatestClockInForMemberToday([earlier, latest], 'hoc-1', SAMPLE_NOW);
  assert.ok(result);
  assert.equal(result.id, 'att-late');
  assert.equal(result.loginFormatted, '09:02');
});

test('formatClockInFeedback distinguishes on-time, late, and mobile blocked records', () => {
  const onTime = formatClockInFeedback(makeRecord({ status: 'present_ontime', isLate: false }));
  assert.equal(onTime.tone, 'success');
  assert.match(onTime.message, /Verified present on time/);

  const late = formatClockInFeedback(
    makeRecord({ status: 'present_late', isLate: true, loginFormatted: '09:05' })
  );
  assert.equal(late.tone, 'warning');
  assert.match(late.message, /Late Arrival/);

  const blocked = formatClockInFeedback(
    makeRecord({ status: 'mobile_blocked', isMobileAttempt: true, loginFormatted: '08:50' })
  );
  assert.equal(blocked.tone, 'error');
  assert.match(blocked.message, /blocked/);
});

test('hasOpenDutyShiftToday and clock-out feedback format end-of-duty check-out cleanly', () => {
  assert.equal(hasOpenDutyShiftToday(null), false);
  assert.equal(hasOpenDutyShiftToday(makeRecord({ isMobileAttempt: true, status: 'mobile_blocked' })), false);

  const openRec = makeRecord({});
  assert.equal(hasOpenDutyShiftToday(openRec), true);

  const closedRec = makeRecord({
    logoutTime: '2026-11-22T17:00:00.000Z',
    logoutFormatted: '17:00',
  });
  assert.equal(hasOpenDutyShiftToday(closedRec), false);
  assert.equal(formatShiftDurationLabel(closedRec.loginTime, closedRec.logoutTime), '8h 45m');

  const feedback = formatClockOutFeedback(closedRec);
  assert.equal(feedback.tone, 'success');
  assert.match(feedback.message, /Clocked out at 17:00/);
  assert.match(feedback.message, /8h 45m/);
});
