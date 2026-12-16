import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTeamLeaveCalendar,
  formatShortLeaveDuration,
} from './teamLeaveCalendar.ts';
import { SEED_LEAVE_REQUESTS, SEED_TEAM_MEMBERS } from '../data/seedData.ts';
import type { LeaveRequest, TeamMember } from '../types/crm.ts';

const makeMember = (
  id: string,
  name: string,
  role: TeamMember['role'],
  overrides: Partial<TeamMember> = {}
): TeamMember => ({
  id,
  name,
  email: `${id}@nowworld.com`,
  role,
  title: role,
  avatar: '',
  monthlyTarget: 10,
  shiftsOnDutyStopSell: [],
  isCurrentStopSellDuty: false,
  ...overrides,
});

const makeLeave = (
  id: string,
  member: TeamMember,
  overrides: Partial<LeaveRequest> = {}
): LeaveRequest => ({
  id,
  staffId: member.id,
  staffName: member.name,
  staffRole: member.role,
  department:
    member.role === 'contracting'
      ? 'market_manager'
      : member.role === 'sourcing_leadership'
      ? 'sourcing_leadership'
      : 'sourcing_team',
  leaveType: 'annual_leave',
  leavePeriod: '1 Day',
  startDate: '2026-11-10',
  endDate: '2026-11-10',
  reason: 'Scheduled leave',
  status: 'approved',
  requestedAt: '2026-11-01T09:00:00Z',
  ...overrides,
});

test('buildTeamLeaveCalendar projects multi-day leaves across exact calendar dates and computes 42-cell month grid', () => {
  const m1 = makeMember('de-1', 'Ezz Ayman', 'sourcing_data_entry');
  const m2 = makeMember('de-2', 'Gehad', 'sourcing_data_entry');
  const m3 = makeMember('qc-1', 'Farah Sobhy', 'sourcing_qc');
  const members = [m1, m2, m3];

  const requests: LeaveRequest[] = [
    makeLeave('lv-1', m1, {
      leavePeriod: '3 Days',
      startDate: '2026-11-15',
      endDate: '2026-11-17',
      status: 'approved',
    }),
    // Rejected and recalled requests must NOT show as active absences
    makeLeave('lv-rej', m2, {
      startDate: '2026-11-15',
      endDate: '2026-11-15',
      status: 'rejected',
    }),
    makeLeave('lv-rec', m3, {
      startDate: '2026-11-16',
      endDate: '2026-11-16',
      status: 'recalled',
    }),
  ];

  const model = buildTeamLeaveCalendar(members, requests, {
    year: 2026,
    monthZeroIndexed: 10, // November
    todayIso: '2026-11-21',
  });

  assert.equal(model.monthKey, '2026-11');
  assert.equal(model.monthLabel, 'November 2026');
  assert.equal(model.days.length, 42);
  assert.equal(model.totals.confirmedPersonDays, 3);
  assert.equal(model.totals.activeRequestsInMonth, 1);

  for (const iso of ['2026-11-15', '2026-11-16', '2026-11-17']) {
    const day = model.days.find((d) => d.isoDate === iso)!;
    assert.equal(day.confirmedCount, 1);
    assert.equal(day.occurrences.length, 1);
    assert.equal(day.occurrences[0].staffName, 'Ezz Ayman');
    assert.equal(day.activeAvailableCount, 2);
  }

  const clearDay = model.days.find((d) => d.isoDate === '2026-11-18')!;
  assert.equal(clearDay.confirmedCount, 0);
  assert.equal(clearDay.activeAvailableCount, 3);
});

test('buildTeamLeaveCalendar detects critical vs caution resource gaps and respects includePending toggle', () => {
  const de1 = makeMember('de-1', 'Ezz Ayman', 'sourcing_data_entry');
  const de2 = makeMember('de-2', 'Gehad', 'sourcing_data_entry');
  const de3 = makeMember('de-3', 'Omnia', 'sourcing_data_entry');
  const de4 = makeMember('de-4', 'Nada', 'sourcing_data_entry');
  const de5 = makeMember('de-5', 'Merna', 'sourcing_data_entry');
  const sup1 = makeMember('lead-1', 'Yousef Ahmed', 'sourcing_leadership');
  const sup2 = makeMember('lead-2', 'Karim Khamis', 'sourcing_leadership');
  const qc1 = makeMember('qc-1', 'Farah Sobhy', 'sourcing_qc');
  const qc2 = makeMember('qc-2', 'Menna', 'sourcing_qc');
  const mm1 = makeMember('mm-1', 'Khaled Farouk', 'contracting');
  const mm2 = makeMember('mm-2', 'Mohamed Badawy', 'contracting');
  const members = [de1, de2, de3, de4, de5, sup1, sup2, qc1, qc2, mm1, mm2];

  const requests: LeaveRequest[] = [
    // Two Data Entry specialists off on Nov 18 (1 approved + 1 pending) -> critical overlap when pending included
    makeLeave('lv-de1', de1, {
      startDate: '2026-11-18',
      endDate: '2026-11-18',
      status: 'approved',
    }),
    makeLeave('lv-de2', de2, {
      startDate: '2026-11-18',
      endDate: '2026-11-18',
      status: 'pending_sourcing_leadership',
    }),
    // Single Sourcing Supervisor off on Nov 12 -> caution gap
    makeLeave('lv-sup', sup2, {
      leaveType: 'short_permission',
      leavePeriod: '½ Day (4 Hours Permission)',
      startDate: '2026-11-12',
      endDate: '2026-11-12',
      status: 'approved',
    }),
  ];

  const withPending = buildTeamLeaveCalendar(members, requests, {
    year: 2026,
    monthZeroIndexed: 10,
    includePending: true,
  });

  const nov18WithPending = withPending.days.find((d) => d.isoDate === '2026-11-18')!;
  assert.equal(nov18WithPending.confirmedCount, 1);
  assert.equal(nov18WithPending.pendingCount, 1);
  assert.equal(nov18WithPending.consideredAbsentCount, 2);
  assert.equal(nov18WithPending.gapLevel, 'critical');
  assert.ok(nov18WithPending.gapReasons.some((r) => r.includes('Data Entry')));

  const nov12 = withPending.days.find((d) => d.isoDate === '2026-11-12')!;
  assert.equal(nov12.gapLevel, 'caution');
  assert.ok(nov12.gapReasons.some((r) => r.includes('Sourcing Supervision')));

  const withoutPending = buildTeamLeaveCalendar(members, requests, {
    year: 2026,
    monthZeroIndexed: 10,
    includePending: false,
  });
  const nov18NoPending = withoutPending.days.find((d) => d.isoDate === '2026-11-18')!;
  assert.equal(nov18NoPending.consideredAbsentCount, 1);
  assert.equal(nov18NoPending.gapLevel, 'normal');
});

test('buildTeamLeaveCalendar supports department filter, search query, and direct member leave deduplication', () => {
  const mm1 = makeMember('mm-1', 'Khaled Farouk', 'contracting', {
    leaveStatus: 'on_annual_leave',
    leaveStartDate: '2026-11-20',
    leaveEndDate: '2026-11-21',
    leavePeriod: '2 Days',
  });
  const qc1 = makeMember('qc-6', 'Mariam Mohammed', 'sourcing_qc');
  const members = [mm1, qc1];

  const requests: LeaveRequest[] = [
    // Overlaps mm1 direct status on 2026-11-20 -> should NOT double count mm1
    makeLeave('lv-mm', mm1, {
      leavePeriod: '2 Days',
      startDate: '2026-11-20',
      endDate: '2026-11-21',
      status: 'approved',
    }),
    makeLeave('lv-qc', qc1, {
      leaveType: 'short_permission',
      leavePeriod: '¼ Day (2 Hours Permission)',
      startDate: '2026-11-08',
      endDate: '2026-11-08',
      status: 'approved',
    }),
  ];

  const mmFiltered = buildTeamLeaveCalendar(members, requests, {
    year: 2026,
    monthZeroIndexed: 10,
    departmentFilter: 'market_manager',
  });

  assert.equal(mmFiltered.totals.scopedStaffCount, 1);
  assert.equal(mmFiltered.days.find((d) => d.isoDate === '2026-11-20')!.occurrences.length, 1);
  assert.equal(mmFiltered.days.find((d) => d.isoDate === '2026-11-08')!.occurrences.length, 0);

  const seedModel = buildTeamLeaveCalendar(SEED_TEAM_MEMBERS, SEED_LEAVE_REQUESTS, {
    year: 2026,
    monthZeroIndexed: 10,
    includePending: true,
  });
  assert.equal(seedModel.totals.scopedStaffCount, SEED_TEAM_MEMBERS.length);
  assert.ok(seedModel.totals.activeRequestsInMonth >= 1);
  assert.ok(seedModel.totals.pendingRequestsInMonth >= 3);
  assert.equal(formatShortLeaveDuration(0.25), '2h (¼d)');
  assert.equal(formatShortLeaveDuration(0.5), '4h (½d)');
  assert.equal(formatShortLeaveDuration(5), '5d');
});

test('buildTeamLeaveCalendar computes multi-day span continuity metadata, leaveTypeFilter, and flaggedGapDays', () => {
  const de1 = makeMember('de-1', 'Ezz Ayman', 'sourcing_data_entry');
  const de2 = makeMember('de-2', 'Gehad Fekry', 'sourcing_data_entry');
  const qc1 = makeMember('qc-1', 'Farah Sobhy', 'sourcing_qc');
  const sup1 = makeMember('lead-1', 'Yousef Ahmed', 'sourcing_leadership');
  const members = [de1, de2, qc1, sup1];

  const requests: LeaveRequest[] = [
    makeLeave('lv-span', de1, {
      leaveType: 'annual_leave',
      leavePeriod: '3 Days',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
      status: 'approved',
    }),
    makeLeave('lv-sick', qc1, {
      leaveType: 'sick_leave',
      leavePeriod: '1 Day',
      startDate: '2026-11-11',
      endDate: '2026-11-11',
      status: 'approved',
    }),
    makeLeave('lv-short', sup1, {
      leaveType: 'short_permission',
      leavePeriod: '1/4 Day (2 Hours Permission)',
      startDate: '2026-11-11',
      endDate: '2026-11-11',
      status: 'approved',
    }),
  ];

  const fullModel = buildTeamLeaveCalendar(members, requests, {
    year: 2026,
    monthZeroIndexed: 10,
    includePending: false,
  });

  // Span continuity across Nov 10 -> 11 -> 12
  const nov10 = fullModel.days.find((d) => d.isoDate === '2026-11-10')!;
  const nov11 = fullModel.days.find((d) => d.isoDate === '2026-11-11')!;
  const nov12 = fullModel.days.find((d) => d.isoDate === '2026-11-12')!;

  const occ10 = nov10.occurrences.find((o) => o.requestId === 'lv-span')!;
  const occ11 = nov11.occurrences.find((o) => o.requestId === 'lv-span')!;
  const occ12 = nov12.occurrences.find((o) => o.requestId === 'lv-span')!;

  assert.equal(occ10.spanPosition, 'start');
  assert.equal(occ10.dayIndexInSpan, 1);
  assert.equal(occ10.spanLengthDays, 3);

  assert.equal(occ11.spanPosition, 'middle');
  assert.equal(occ11.dayIndexInSpan, 2);

  assert.equal(occ12.spanPosition, 'end');
  assert.equal(occ12.dayIndexInSpan, 3);

  // Single-day sick leave
  const sickOcc = nov11.occurrences.find((o) => o.requestId === 'lv-sick')!;
  assert.equal(sickOcc.spanPosition, 'single');
  assert.equal(sickOcc.spanLengthDays, 1);

  // Breakdown by leave type and flagged gap days
  assert.deepEqual(fullModel.totals.approvedByTypeCount, { annual: 1, sick: 1, short: 1 });
  assert.ok(fullModel.flaggedGapDays.some((g) => g.isoDate === '2026-11-11' && g.gapLevel === 'critical'));
  assert.equal(fullModel.totals.lowestCoveragePercent, 25);

  // Filter strictly to sick_leave
  const sickOnly = buildTeamLeaveCalendar(members, requests, {
    year: 2026,
    monthZeroIndexed: 10,
    leaveTypeFilter: 'sick_leave',
    includePending: false,
  });
  assert.equal(sickOnly.totals.confirmedPersonDays, 1);
  assert.equal(sickOnly.days.find((d) => d.isoDate === '2026-11-10')!.occurrences.length, 0);
  assert.equal(sickOnly.days.find((d) => d.isoDate === '2026-11-11')!.occurrences.length, 1);
  assert.equal(sickOnly.days.find((d) => d.isoDate === '2026-11-11')!.occurrences[0].staffName, 'Farah Sobhy');
});
