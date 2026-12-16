import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { LeaveRequest, TeamMember } from '../types/crm.ts';
import { buildTeamAbsenceForecast } from './teamAbsenceForecast.ts';

function makeMember(
  id: string,
  name: string,
  role: TeamMember['role'],
  extra?: Partial<TeamMember>
): TeamMember {
  return {
    id,
    name,
    role,
    title: role,
    email: `${id}@now.com`,
    avatar: '',
    monthlyTarget: 8,
    shiftsOnDutyStopSell: [],
    isCurrentStopSellDuty: false,
    shiftStartTime: '08:30 AM',
    dutyShift: '08:30 - 17:30',
    leaveStatus: 'active_duty',
    ...extra,
  };
}

function makeLeaveRequest(overrides: Partial<LeaveRequest>): LeaveRequest {
  return {
    id: 'lr-1',
    staffId: 'de-1',
    staffName: 'Ezz Ayman',
    staffRole: 'sourcing_data_entry',
    department: 'sourcing_team',
    leaveType: 'annual_leave',
    leavePeriod: '2 Days',
    startDate: '2026-11-23',
    endDate: '2026-11-24',
    reason: 'Family travel',
    status: 'approved',
    requestedAt: '2026-11-20T09:00:00Z',
    ...overrides,
  };
}

describe('buildTeamAbsenceForecast', () => {
  const team: TeamMember[] = [
    makeMember('head-1', 'Amer Alnajjar', 'head_of_contracting'),
    makeMember('lead-1', 'Yousef Ahmed', 'sourcing_leadership'),
    makeMember('lead-2', 'Karim Khamis', 'sourcing_leadership'),
    makeMember('mm-1', 'Khaled Farouk', 'contracting'),
    makeMember('mm-2', 'Mohamed Badawy', 'contracting'),
    makeMember('de-1', 'Ezz Ayman', 'sourcing_data_entry'),
    makeMember('de-2', 'Farah Hesham', 'sourcing_data_entry'),
    makeMember('qc-1', 'Mariam Mohammed', 'sourcing_qc'),
  ];

  it('builds 7 daily bars starting from todayIso and 4 rolling weekly bars', () => {
    const requests: LeaveRequest[] = [
      makeLeaveRequest({
        id: 'lr-approved',
        staffId: 'de-1',
        staffName: 'Ezz Ayman',
        staffRole: 'sourcing_data_entry',
        leavePeriod: '2 Days',
        startDate: '2026-11-23',
        endDate: '2026-11-24',
        status: 'approved',
      }),
      makeLeaveRequest({
        id: 'lr-pending',
        staffId: 'mm-2',
        staffName: 'Mohamed Badawy',
        staffRole: 'contracting',
        department: 'market_manager',
        leavePeriod: '5 Days',
        startDate: '2026-11-22',
        endDate: '2026-11-26',
        status: 'pending_head_of_contracting',
      }),
    ];

    const model = buildTeamAbsenceForecast(team, requests, {
      todayIso: '2026-11-22',
    });

    assert.equal(model.dailyBars.length, 7);
    assert.equal(model.weeklyBars.length, 4);
    assert.equal(model.dailyBars[0].startIso, '2026-11-22');
    assert.equal(model.dailyBars[0].isToday, true);
    assert.equal(model.dailyBars[0].shortLabel, 'Today');
    assert.equal(model.dailyBars[6].startIso, '2026-11-28');

    // Nov 22: Mohamed Badawy (pending)
    assert.equal(model.dailyBars[0].confirmedCount, 0);
    assert.equal(model.dailyBars[0].pendingCount, 1);
    assert.equal(model.dailyBars[0].totalAbsentCount, 1);

    // Nov 23: Ezz Ayman (approved) + Mohamed Badawy (pending)
    assert.equal(model.dailyBars[1].confirmedCount, 1);
    assert.equal(model.dailyBars[1].pendingCount, 1);
    assert.equal(model.dailyBars[1].totalAbsentCount, 2);
    assert.equal(model.dailyBars[1].activeCapacityCount, 6);
    assert.equal(model.dailyBars[1].coveragePercent, 75);

    // Totals across 7 days: Ezz 2d confirmed, Mohamed Badawy 5d pending
    assert.equal(model.summary.upcomingConfirmedPersonDays7d, 2);
    assert.equal(model.summary.upcomingPendingPersonDays7d, 5);
    assert.equal(model.summary.distinctStaffAffected7d, 2);
    assert.equal(model.defaultSelected7dId, '2026-11-23');
  });

  it('excludes pending requests when includePending is false and ignores rejected/recalled', () => {
    const requests: LeaveRequest[] = [
      makeLeaveRequest({
        id: 'lr-pending',
        staffId: 'mm-2',
        staffName: 'Mohamed Badawy',
        staffRole: 'contracting',
        startDate: '2026-11-22',
        endDate: '2026-11-25',
        status: 'pending_head_of_contracting',
      }),
      makeLeaveRequest({
        id: 'lr-rejected',
        staffId: 'de-2',
        staffName: 'Farah Hesham',
        staffRole: 'sourcing_data_entry',
        startDate: '2026-11-22',
        endDate: '2026-11-24',
        status: 'rejected',
      }),
      makeLeaveRequest({
        id: 'lr-recalled',
        staffId: 'qc-1',
        staffName: 'Mariam Mohammed',
        staffRole: 'sourcing_qc',
        startDate: '2026-11-23',
        endDate: '2026-11-23',
        status: 'recalled',
      }),
      makeLeaveRequest({
        id: 'lr-recall-pending',
        staffId: 'de-1',
        staffName: 'Ezz Ayman',
        staffRole: 'sourcing_data_entry',
        startDate: '2026-11-24',
        endDate: '2026-11-24',
        status: 'recall_pending_sourcing_leadership',
      }),
    ];

    const confirmedOnly = buildTeamAbsenceForecast(team, requests, {
      todayIso: '2026-11-22',
      includePending: false,
    });

    assert.equal(confirmedOnly.summary.upcomingPendingPersonDays7d, 0);
    // recall_pending_* is still counted as confirmed until recall is approved
    assert.equal(confirmedOnly.summary.upcomingConfirmedPersonDays7d, 1);
    assert.equal(confirmedOnly.dailyBars[2].confirmedCount, 1);
    assert.equal(confirmedOnly.dailyBars[0].totalAbsentCount, 0);
  });

  it('supports department filtering and prevents double counting direct member status', () => {
    const membersWithLeave = team.map((m) =>
      m.id === 'de-1'
        ? {
            ...m,
            leaveStatus: 'yearly_vacation' as const,
            leaveStartDate: '2026-11-23',
            leaveEndDate: '2026-11-25',
            leavePeriod: '3 Days',
          }
        : m
    );

    const requests: LeaveRequest[] = [
      makeLeaveRequest({
        id: 'lr-de1',
        staffId: 'de-1',
        staffName: 'Ezz Ayman',
        staffRole: 'sourcing_data_entry',
        startDate: '2026-11-23',
        endDate: '2026-11-25',
        status: 'approved',
      }),
      makeLeaveRequest({
        id: 'lr-mm1',
        staffId: 'mm-1',
        staffName: 'Khaled Farouk',
        staffRole: 'contracting',
        startDate: '2026-12-02',
        endDate: '2026-12-04',
        status: 'approved',
      }),
    ];

    const deForecast = buildTeamAbsenceForecast(membersWithLeave, requests, {
      todayIso: '2026-11-22',
      departmentFilter: 'sourcing_data_entry',
    });

    assert.equal(deForecast.totalTeamSize, 2);
    // Not double counted on Nov 23 (1, not 2)
    assert.equal(deForecast.dailyBars[1].confirmedCount, 1);
    assert.equal(deForecast.dailyBars[1].totalAbsentCount, 1);
    // Khaled Farouk filtered out
    assert.equal(deForecast.summary.distinctStaffAffected28d, 1);

    const allForecast = buildTeamAbsenceForecast(membersWithLeave, requests, {
      todayIso: '2026-11-22',
    });
    // Week 2 (Nov 29 - Dec 5) captures Khaled Farouk (Dec 2-4 -> 3 person days)
    assert.equal(allForecast.weeklyBars[1].confirmedCount, 1);
    assert.equal(allForecast.weeklyBars[1].confirmedPersonDays, 3);
  });
});
