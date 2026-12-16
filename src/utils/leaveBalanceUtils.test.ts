import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyApprovedLeaveToMember,
  applyApprovedLeaveToMemberWithDelta,
  applyTeamRemainingLeaveBalances,
  buildTeamLeaveSummaryReport,
  formatLeaveDays,
  getMemberLeaveSnapshot,
  parseLeavePeriodDays,
  restoreRecalledLeaveToMember,
} from './leaveBalanceUtils';
import type { LeaveRequest, TeamMember } from '../types/crm';

const makeMember = (id: string, name: string, overrides: Partial<TeamMember> = {}): TeamMember => ({
  id,
  name,
  email: `${id}@nowworld.com`,
  role: 'sourcing_data_entry',
  title: 'Sourcing Data Entry Specialist',
  avatar: '',
  monthlyTarget: 10,
  shiftsOnDutyStopSell: [],
  isCurrentStopSellDuty: false,
  ...overrides,
});

test('parseLeavePeriodDays handles quarter, half, integer days, hours, and date ranges', () => {
  assert.equal(parseLeavePeriodDays('¼ Day (2 Hours Permission)'), 0.25);
  assert.equal(parseLeavePeriodDays('1/4 Day (2 Hours Permission)'), 0.25);
  assert.equal(parseLeavePeriodDays('½ Day (4 Hours Permission)'), 0.5);
  assert.equal(parseLeavePeriodDays('1/2 Day (Half Day Leave - 4.5h)'), 0.5);
  assert.equal(parseLeavePeriodDays('1 Day'), 1);
  assert.equal(parseLeavePeriodDays('5 Days (1 Working Week)'), 5);
  assert.equal(parseLeavePeriodDays('30 Days'), 30);
  assert.equal(parseLeavePeriodDays('4 Hours'), 0.5);
  assert.equal(parseLeavePeriodDays('', '2026-11-10', '2026-11-12'), 3);
});

test('formatLeaveDays formats whole and fractional leave balances cleanly', () => {
  assert.equal(formatLeaveDays(30), '30');
  assert.equal(formatLeaveDays(22.5), '22.5');
  assert.equal(formatLeaveDays(18.75), '18.75');
});

test('applyTeamRemainingLeaveBalances lets Head set remaining balances and reconciles used days', () => {
  const members = [
    makeMember('de-1', 'Ezz Ayman'),
    makeMember('mm-1', 'Khaled Farouk', { role: 'contracting' }),
  ];

  const updated = applyTeamRemainingLeaveBalances(members, [
    { memberId: 'de-1', remainingDays: 18.5, totalAllowanceDays: 30 },
    { memberId: 'mm-1', remainingDays: 24, totalAllowanceDays: 30 },
  ]);

  const ezzSnap = getMemberLeaveSnapshot(updated[0]);
  assert.equal(ezzSnap.totalDays, 30);
  assert.equal(ezzSnap.remainingDays, 18.5);
  assert.equal(ezzSnap.usedDays, 11.5);

  const khaledSnap = getMemberLeaveSnapshot(updated[1]);
  assert.equal(khaledSnap.totalDays, 30);
  assert.equal(khaledSnap.remainingDays, 24);
  assert.equal(khaledSnap.usedDays, 6);
});

test('applyApprovedLeaveToMember automatically deducts annual, emergency, and short permission leaves from Head-configured balance', () => {
  const [ezz] = applyTeamRemainingLeaveBalances([makeMember('de-1', 'Ezz Ayman')], [
    { memberId: 'de-1', remainingDays: 20, totalAllowanceDays: 30 },
  ]);

  // Approve 3 Days annual leave -> remaining drops from 20 to 17, used rises from 10 to 13
  const afterAnnual = applyApprovedLeaveToMember(ezz, {
    leaveType: 'annual_leave',
    leavePeriod: '3 Days',
    startDate: '2026-11-15',
    endDate: '2026-11-17',
    reason: 'Family event',
  });
  const snap1 = getMemberLeaveSnapshot(afterAnnual);
  assert.equal(snap1.remainingDays, 17);
  assert.equal(snap1.usedDays, 13);
  assert.equal(afterAnnual.leaveStatus, 'on_annual_leave');

  // Approve ¼ Day short permission -> remaining drops from 17 to 16.75, shortHours +2h
  const afterQuarter = applyApprovedLeaveToMember(afterAnnual, {
    leaveType: 'short_permission',
    leavePeriod: '¼ Day (2 Hours Permission)',
    startDate: '2026-11-19',
    endDate: '2026-11-19',
    reason: 'Bank errand',
  });
  const snap2 = getMemberLeaveSnapshot(afterQuarter);
  assert.equal(snap2.remainingDays, 16.75);
  assert.equal(snap2.usedDays, 13.25);
  assert.equal(snap2.shortHours, 2);
  assert.equal(afterQuarter.leaveStatus, 'short_leave');

  // Approve ½ Day permission -> remaining drops from 16.75 to 16.25, shortHours +4h (total 6h)
  const afterHalf = applyApprovedLeaveToMember(afterQuarter, {
    leaveType: 'short_permission',
    leavePeriod: '½ Day (4 Hours Permission)',
    startDate: '2026-11-20',
    endDate: '2026-11-20',
    reason: 'Medical checkup',
  });
  const snap3 = getMemberLeaveSnapshot(afterHalf);
  assert.equal(snap3.remainingDays, 16.25);
  assert.equal(snap3.usedDays, 13.75);
  assert.equal(snap3.shortHours, 6);

  // Sick leave records sickDays separately without reducing paid annual leave balance
  const afterSick = applyApprovedLeaveToMember(afterHalf, {
    leaveType: 'sick_leave',
    leavePeriod: '2 Days',
    startDate: '2026-11-21',
    endDate: '2026-11-22',
    reason: 'Flu',
  });
  const snap4 = getMemberLeaveSnapshot(afterSick);
  assert.equal(snap4.remainingDays, 16.25);
  assert.equal(snap4.sickDays, 2);
  assert.equal(afterSick.leaveStatus, 'on_sick_leave');
});

test('applyApprovedLeaveToMemberWithDelta and restoreRecalledLeaveToMember restore exact days/hours/sick days on manager recall approval', () => {
  const [ezz] = applyTeamRemainingLeaveBalances([makeMember('de-1', 'Ezz Ayman')], [
    { memberId: 'de-1', remainingDays: 20, totalAllowanceDays: 30 },
  ]);

  // 1. Annual leave (3 Days) approved -> deductedDays = 3 -> then recalled
  const annualDeduct = applyApprovedLeaveToMemberWithDelta(ezz, {
    leaveType: 'annual_leave',
    leavePeriod: '3 Days',
    startDate: '2026-11-15',
    endDate: '2026-11-17',
    reason: 'Trip cancelled',
  });
  assert.equal(annualDeduct.deductedDays, 3);
  assert.equal(annualDeduct.deductedHours, 0);
  assert.equal(getMemberLeaveSnapshot(annualDeduct.updatedMember).remainingDays, 17);

  const annualRestore = restoreRecalledLeaveToMember(annualDeduct.updatedMember, {
    leaveType: 'annual_leave',
    leavePeriod: '3 Days',
    startDate: '2026-11-15',
    endDate: '2026-11-17',
    previousStatusBeforeRecall: 'approved',
    deductedDays: annualDeduct.deductedDays,
    deductedHours: annualDeduct.deductedHours,
    deductedSickDays: annualDeduct.deductedSickDays,
  });
  assert.equal(annualRestore.restoredDays, 3);
  assert.equal(getMemberLeaveSnapshot(annualRestore.updatedMember).remainingDays, 20);
  assert.equal(getMemberLeaveSnapshot(annualRestore.updatedMember).usedDays, 10);
  assert.equal(annualRestore.updatedMember.leaveStatus, 'active_duty');

  // 2. Short permission (¼ Day / 2 Hours) approved -> recalled -> restores 0.25 day and 2 short hours
  const shortDeduct = applyApprovedLeaveToMemberWithDelta(annualRestore.updatedMember, {
    leaveType: 'short_permission',
    leavePeriod: '¼ Day (2 Hours Permission)',
    startDate: '2026-11-18',
    endDate: '2026-11-18',
    reason: 'Rescheduled',
  });
  assert.equal(shortDeduct.deductedDays, 0.25);
  assert.equal(shortDeduct.deductedHours, 2);
  assert.equal(getMemberLeaveSnapshot(shortDeduct.updatedMember).remainingDays, 19.75);
  assert.equal(getMemberLeaveSnapshot(shortDeduct.updatedMember).shortHours, 2);

  const shortRestore = restoreRecalledLeaveToMember(shortDeduct.updatedMember, {
    leaveType: 'short_permission',
    leavePeriod: '¼ Day (2 Hours Permission)',
    startDate: '2026-11-18',
    endDate: '2026-11-18',
    previousStatusBeforeRecall: 'approved',
    deductedDays: shortDeduct.deductedDays,
    deductedHours: shortDeduct.deductedHours,
    deductedSickDays: shortDeduct.deductedSickDays,
  });
  assert.equal(shortRestore.restoredDays, 0.25);
  assert.equal(shortRestore.restoredHours, 2);
  assert.equal(getMemberLeaveSnapshot(shortRestore.updatedMember).remainingDays, 20);
  assert.equal(getMemberLeaveSnapshot(shortRestore.updatedMember).shortHours, 0);

  // 3. Recalling a pending (not yet approved) leave restores 0 days/hours
  const pendingRestore = restoreRecalledLeaveToMember(shortRestore.updatedMember, {
    leaveType: 'annual_leave',
    leavePeriod: '5 Days',
    startDate: '2026-12-01',
    endDate: '2026-12-05',
    previousStatusBeforeRecall: 'pending_sourcing_leadership',
    deductedDays: 0,
    deductedHours: 0,
    deductedSickDays: 0,
  });
  assert.equal(pendingRestore.restoredDays, 0);
  assert.equal(getMemberLeaveSnapshot(pendingRestore.updatedMember).remainingDays, 20);

  // 4. Sick leave recall restores sickLeaveUsedDays and preserves fallback active leave if another approved leave exists
  const sickDeduct = applyApprovedLeaveToMemberWithDelta(shortRestore.updatedMember, {
    leaveType: 'sick_leave',
    leavePeriod: '2 Days',
    startDate: '2026-11-22',
    endDate: '2026-11-23',
    reason: 'Recovered',
  });
  const sickRestore = restoreRecalledLeaveToMember(
    sickDeduct.updatedMember,
    {
      leaveType: 'sick_leave',
      leavePeriod: '2 Days',
      startDate: '2026-11-22',
      endDate: '2026-11-23',
      previousStatusBeforeRecall: 'approved',
      deductedDays: 0,
      deductedHours: 0,
      deductedSickDays: sickDeduct.deductedSickDays,
    },
    {
      leaveType: 'short_permission',
      leavePeriod: '¼ Day (2 Hours Permission)',
      startDate: '2026-11-24',
      endDate: '2026-11-24',
      reason: 'Fallback active leave',
    }
  );
  assert.equal(sickRestore.restoredSickDays, 2);
  assert.equal(getMemberLeaveSnapshot(sickRestore.updatedMember).sickDays, 0);
  assert.equal(sickRestore.updatedMember.leaveStatus, 'short_leave');
});

test('buildTeamLeaveSummaryReport aggregates staff balances, statuses, and recall ledger metrics cleanly', () => {
  const members: TeamMember[] = [
    makeMember('de-1', 'Ezz Ayman', {
      annualLeaveTotalDays: 30,
      annualLeaveUsedDays: 5,
      annualLeaveRemainingDays: 25,
      leaveStatus: 'on_annual_leave',
    }),
    makeMember('mm-1', 'Mohamed Badawy', {
      role: 'contracting',
      title: 'Market Manager - UK',
      annualLeaveTotalDays: 30,
      annualLeaveUsedDays: 0,
      annualLeaveRemainingDays: 30,
      leaveStatus: 'active_duty',
    }),
  ];

  const requests: LeaveRequest[] = [
    {
      id: 'l-1',
      staffId: 'de-1',
      staffName: 'Ezz Ayman',
      staffRole: 'sourcing_data_entry',
      department: 'sourcing_team',
      leaveType: 'annual_leave',
      leavePeriod: '5 Days',
      startDate: '2026-11-10',
      endDate: '2026-11-14',
      reason: 'Family travel',
      status: 'approved',
      requestedAt: '2026-11-01T09:00:00Z',
      deductedDays: 5,
      deductedHours: 0,
    },
    {
      id: 'l-2',
      staffId: 'mm-1',
      staffName: 'Mohamed Badawy',
      staffRole: 'contracting',
      department: 'market_manager',
      leaveType: 'annual_leave',
      leavePeriod: '2 Days',
      startDate: '2026-11-18',
      endDate: '2026-11-19',
      reason: 'Re-scheduled meeting',
      status: 'recalled',
      previousStatusBeforeRecall: 'approved',
      requestedAt: '2026-11-02T10:00:00Z',
      deductedDays: 2,
      deductedHours: 0,
      balanceRestoredAt: '2026-11-03T11:00:00Z',
    },
  ];

  const report = buildTeamLeaveSummaryReport(members, requests);
  assert.equal(report.totals.staffCount, 2);
  assert.equal(report.totals.totalAllowanceDays, 60);
  assert.equal(report.totals.totalUsedDays, 5);
  assert.equal(report.totals.totalRemainingDays, 55);
  assert.equal(report.totals.approvedCount, 1);
  assert.equal(report.totals.recalledCount, 1);
  assert.equal(report.totals.totalRestoredDays, 2);
  assert.equal(report.totals.onLeaveStaffCount, 1);
  assert.equal(report.totals.activeDutyStaffCount, 1);
  assert.equal(report.ledger[0].request.id, 'l-2');
  assert.ok(report.ledger[0].impactSummary.includes('Returned to Balance'));
  assert.ok(report.ledger[1].impactSummary.includes('Deducted'));
});

