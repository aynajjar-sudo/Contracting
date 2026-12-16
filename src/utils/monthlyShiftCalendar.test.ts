import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthlyShiftCalendar,
  buildMonthlyShiftPlanDateMap,
  buildSelectedDayRosterSummary,
  formatMonthLabel,
  getDefaultDateForMonth,
  isEligibleForSelectedDayRoster,
  parseMonthLabel,
  resolveMemberDayShift,
  stepMonthLabel,
  type MonthlyShiftOverrides,
} from './monthlyShiftCalendar.ts';
import type { LeaveRequest, TeamMember } from '../types/crm.ts';

const makeMember = (overrides: Partial<TeamMember>): TeamMember => ({
  id: 'm-1',
  name: 'Omnia Ibrahim',
  email: 'omnia@nowworld.com',
  role: 'sourcing_data_entry',
  title: 'Data Entry Specialist',
  avatar: '',
  monthlyTarget: 8,
  shiftsOnDutyStopSell: [],
  isCurrentStopSellDuty: false,
  dutyShift: '08:30 - 17:30',
  shiftStartTime: '08:30 AM',
  weekendDays: ['Friday', 'Saturday'],
  ...overrides,
});

test('parseMonthLabel, formatMonthLabel, and stepMonthLabel handle month & year boundaries', () => {
  const nov = parseMonthLabel('November 2026');
  assert.equal(nov.year, 2026);
  assert.equal(nov.monthZeroIndexed, 10);
  assert.equal(nov.monthKey, '2026-11');

  assert.equal(stepMonthLabel('December 2026', 1), 'January 2027');
  assert.equal(stepMonthLabel('January 2027', -1), 'December 2026');
  assert.equal(formatMonthLabel(2027, 1), 'February 2027');
  assert.equal(getDefaultDateForMonth('November 2026', '2026-11-22'), '2026-11-22');
  assert.equal(getDefaultDateForMonth('December 2026', '2026-11-22'), '2026-12-01');
});

test('resolveMemberDayShift prioritizes explicit overrides, then approved leave, then Fri/Sat weekend, then base shift', () => {
  const member = makeMember({ id: 'm-1', dutyShift: '08:30 - 17:30', shiftStartTime: '08:30 AM' });
  const leaves: LeaveRequest[] = [
    {
      id: 'lv-1',
      staffId: 'm-1',
      staffName: 'Omnia Ibrahim',
      staffRole: 'sourcing_data_entry',
      department: 'sourcing_team',
      leaveType: 'annual_leave',
      leavePeriod: '2 Days',
      startDate: '2026-11-10',
      endDate: '2026-11-11',
      reason: 'Vacation',
      status: 'approved',
      requestedAt: '2026-11-01',
    },
  ];
  const overrides: MonthlyShiftOverrides = {
    'm-1': {
      '2026-11-20': 'Public Holiday Duty', // Friday override!
      '2026-11-24': '13:00 - 22:00',       // Weekday evening override
    },
  };

  // Standard working weekday (Sunday Nov 8) -> Morning
  const sun = resolveMemberDayShift(member, '2026-11-08', leaves, overrides);
  assert.equal(sun.shiftCode, '08:30 - 17:30');
  assert.equal(sun.source, 'default_shift');
  assert.equal(sun.isWorkingShift, true);

  // Standard Friday (Nov 6) -> Weekend Off
  const fri = resolveMemberDayShift(member, '2026-11-06', leaves, overrides);
  assert.equal(fri.shiftCode, 'Weekend Off');
  assert.equal(fri.source, 'weekend');
  assert.equal(fri.isWorkingShift, false);

  // Approved leave (Nov 10) -> On Leave
  const leaveDay = resolveMemberDayShift(member, '2026-11-10', leaves, overrides);
  assert.equal(leaveDay.shiftCode, 'On Leave');
  assert.equal(leaveDay.source, 'approved_leave');
  assert.equal(leaveDay.isWorkingShift, false);

  // Explicit override on Friday (Nov 20) -> Public Holiday Duty
  const holidayOverride = resolveMemberDayShift(member, '2026-11-20', leaves, overrides);
  assert.equal(holidayOverride.shiftCode, 'Public Holiday Duty');
  assert.equal(holidayOverride.source, 'override');
  assert.equal(holidayOverride.isWorkingShift, true);

  // Explicit override on Tuesday (Nov 24) -> Evening
  const eveningOverride = resolveMemberDayShift(member, '2026-11-24', leaves, overrides);
  assert.equal(eveningOverride.shiftCode, '13:00 - 22:00');
  assert.equal(eveningOverride.shortLabel, 'E');
  assert.equal(eveningOverride.source, 'override');
});

test('buildMonthlyShiftCalendar produces 42-cell grid, accurate Nov 2026 working days (22 / 176h), and monthly hours math', () => {
  const m1 = makeMember({ id: 'm-1', name: 'Omnia Ibrahim', dutyShift: '08:30 - 17:30' });
  const m2 = makeMember({
    id: 'm-2',
    name: 'Noha Fathy',
    dutyShift: '13:00 - 22:00',
    shiftStartTime: '01:00 PM',
  });

  const overrides: MonthlyShiftOverrides = {
    'm-1': {
      '2026-11-24': '13:00 - 22:00',
    },
  };

  const model = buildMonthlyShiftCalendar({
    members: [m1, m2],
    leaveRequests: [],
    monthlyShiftOverrides: overrides,
    attendanceRecords: [],
    year: 2026,
    monthZeroIndexed: 10, // November 2026
    todayIso: '2026-11-22',
  });

  assert.equal(model.cells.length, 42);
  assert.equal(model.daysInMonth, 30);
  assert.equal(model.inMonthDays.length, 30);
  assert.equal(model.workingDaysInMonth, 22);
  assert.equal(model.standardMonthlyHours, 176);

  const nov24 = model.inMonthDays.find((d) => d.isoDate === '2026-11-24');
  assert.ok(nov24);
  assert.equal(nov24.morningCount, 0);
  assert.equal(nov24.eveningCount, 2);
  assert.equal(nov24.overrideCount, 1);

  const summaryM1 = model.staffSummaries.find((s) => s.member.id === 'm-1');
  assert.ok(summaryM1);
  assert.equal(summaryM1.scheduledWorkDays, 22);
  assert.equal(summaryM1.scheduledMonthlyHours, 176);
  assert.equal(summaryM1.morningDays, 21);
  assert.equal(summaryM1.eveningDays, 1);
  assert.equal(summaryM1.offDays, 8);
  assert.equal(summaryM1.dailyCells.length, 30);
  assert.equal(
    summaryM1.completedMonthlyHours + summaryM1.remainingMonthlyHours,
    summaryM1.scheduledMonthlyHours
  );
});

test('buildMonthlyShiftPlanDateMap assigns rotational Weeks 1/3/5 Morning and Weeks 2/4 Evening while keeping Fri/Sat off', () => {
  const plan = buildMonthlyShiftPlanDateMap('December 2026', 'rotational', [1, 2, 3, 4]);
  assert.equal(plan.monthKey, '2026-12');
  assert.equal(Object.keys(plan.dateShifts).length, 31);

  // Dec 1, 2026 is Tuesday (Week 1) -> Morning
  assert.equal(plan.dateShifts['2026-12-01'], '08:30 - 17:30');
  // Dec 4, 2026 is Friday -> Weekend Off
  assert.equal(plan.dateShifts['2026-12-04'], 'Weekend Off');
  // Dec 8, 2026 is Tuesday (Week 2) -> Evening
  assert.equal(plan.dateShifts['2026-12-08'], '13:00 - 22:00');
  // Dec 15, 2026 is Tuesday (Week 3) -> Morning
  assert.equal(plan.dateShifts['2026-12-15'], '08:30 - 17:30');
  // Dec 22, 2026 is Tuesday (Week 4) -> Evening
  assert.equal(plan.dateShifts['2026-12-22'], '13:00 - 22:00');
});

test('buildSelectedDayRosterSummary excludes Head of Contracting, Market Managers, and Sourcing Supervision', () => {
  const head = makeMember({ id: 'hoc-1', name: 'Amer Alnajjar', role: 'head_of_contracting' });
  const mm = makeMember({ id: 'mm-1', name: 'Khaled Farouk', role: 'contracting' });
  const sup = makeMember({ id: 'lead-1', name: 'Yousef Ahmed', role: 'sourcing_leadership' });
  const de = makeMember({ id: 'de-1', name: 'Ezz Ayman', role: 'sourcing_data_entry' });
  const qc = makeMember({ id: 'qc-1', name: 'Mohammed Ammar', role: 'sourcing_qc', dutyShift: '13:00 - 22:00', shiftStartTime: '01:00 PM' });

  assert.equal(isEligibleForSelectedDayRoster(head), false);
  assert.equal(isEligibleForSelectedDayRoster(mm), false);
  assert.equal(isEligibleForSelectedDayRoster(sup), false);
  assert.equal(isEligibleForSelectedDayRoster(de), true);
  assert.equal(isEligibleForSelectedDayRoster(qc), true);

  const model = buildMonthlyShiftCalendar({
    members: [head, mm, sup, de, qc],
    leaveRequests: [],
    monthlyShiftOverrides: {},
    year: 2026,
    monthZeroIndexed: 10,
  });

  const nov22 = model.inMonthDays.find((d) => d.isoDate === '2026-11-22');
  const roster = buildSelectedDayRosterSummary(nov22);
  assert.equal(roster.totalCount, 2);
  assert.equal(roster.morningCount, 1);
  assert.equal(roster.eveningCount, 1);
  assert.equal(roster.activeDutyCount, 2);
  assert.deepEqual(
    roster.allEntries.map((e) => e.member.id).sort(),
    ['de-1', 'qc-1']
  );
});
