import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHeadFullTeamSummary,
  calculateSupervisionPerformances,
  getHeadStaffContracts,
} from './headTeamPerformance.ts';
import { SEED_TEAM_MEMBERS, SEED_CONTRACTS } from '../data/seedData.ts';
import type { ContractPromotionItem, LeaveRequest, QCDistakeAlarm, ShiftSwapRequest, StaffPenalty } from '../types/crm.ts';
import { createAwaitingOpenSlaState } from './slaTimerLogic.ts';

test('calculateSupervisionPerformances aggregates distribution, calibration, and oversight numbers for Youssef and Karim', () => {
  const sampleContracts: ContractPromotionItem[] = [
    {
      ...SEED_CONTRACTS[0],
      id: 'c-sup-1',
      assignedToSourcingBy: 'Youssef Ahmed',
      sourcingDataEntryAgent: 'Ezzeldin Ayman Mohammed',
      assignedToQcBy: 'Karim Khamis',
      sourcingQcAgent: 'Farah Sobhy Abdellah',
      difficultyAssignedBy: 'Youssef Ahmed',
      difficultyScore: 8,
      inquiries: [
        {
          id: 'inq-1',
          missingPoints: ['Currency'],
          inquiryNotes: 'Need currency',
          sentBy: 'Ezzeldin Ayman Mohammed',
          sentAt: '2026-11-10T10:00:00Z',
          marketManagerName: 'Khaled Farouk',
          marketManagerEmail: 'khaled@nowworld.com',
          status: 'resolved',
          supervisionApprovedBy: 'Youssef Ahmed',
          supervisionReassignedBy: 'Karim Khamis',
        },
      ],
    },
  ];

  const penalties: StaffPenalty[] = [
    {
      id: 'p-1',
      staffMemberId: 'de-1',
      staffMemberName: 'Ezzeldin Ayman Mohammed',
      taskRole: 'data_entry',
      points: -3,
      reason: 'Rate typo',
      assignedBy: 'Youssef Ahmed',
      assignedAt: '2026-11-10T12:00:00Z',
    },
  ];

  const alarms: QCDistakeAlarm[] = [
    {
      id: 'a-1',
      contractId: 'c-sup-1',
      contractTitle: 'Test',
      hotelName: 'Hotel',
      flaggedByQcName: 'Farah Sobhy Abdellah',
      dataEntryAgentName: 'Ezzeldin Ayman Mohammed',
      mistakeRemarks: 'Minor issue',
      flaggedAt: '2026-11-10T11:00:00Z',
      status: 'dismissed',
      reviewedBy: 'Karim Khamis',
    },
  ];

  const swaps: ShiftSwapRequest[] = [
    {
      id: 'sw-1',
      requesterId: 'de-1',
      requesterName: 'Ezzeldin Ayman Mohammed',
      requesterRole: 'sourcing_data_entry',
      targetColleagueId: 'de-3',
      targetColleagueName: 'Gehad Fekry Fawzy',
      targetColleagueRole: 'sourcing_data_entry',
      swapDate: '2026-11-15',
      requesterCurrentShift: '08:30 - 17:30',
      targetCurrentShift: '13:00 - 22:00',
      reason: 'Doctor',
      status: 'supervisor_approved',
      createdAt: '2026-11-10T08:00:00Z',
      supervisorActionBy: 'Karim Khamis',
    },
  ];

  const leaves: LeaveRequest[] = [
    {
      id: 'lv-1',
      staffId: 'de-1',
      staffName: 'Ezzeldin Ayman Mohammed',
      staffRole: 'sourcing_data_entry',
      department: 'sourcing_team',
      leaveType: 'annual_leave',
      leavePeriod: '1 Day',
      startDate: '2026-11-20',
      endDate: '2026-11-20',
      reason: 'Personal',
      status: 'approved',
      requestedAt: '2026-11-10T09:00:00Z',
      reviewedBy: 'Youssef Ahmed',
    },
  ];

  const supPerf = calculateSupervisionPerformances(
    SEED_TEAM_MEMBERS,
    sampleContracts,
    penalties,
    alarms,
    swaps,
    leaves
  );

  assert.equal(supPerf.length, 2);
  const youssef = supPerf.find((s) => s.name === 'Youssef Ahmed')!;
  const karim = supPerf.find((s) => s.name === 'Karim Khamis')!;

  assert.equal(youssef.deTicketsDistributed, 1);
  assert.equal(youssef.difficultiesCalibrated, 1);
  assert.equal(youssef.avgDifficultyAssigned, 8);
  assert.equal(youssef.returnsApproved, 1);
  assert.equal(youssef.penaltiesAssigned, 1);
  assert.equal(youssef.leaveRequestsReviewed, 1);

  assert.equal(karim.qcTicketsDistributed, 1);
  assert.equal(karim.reassignmentsExecuted, 1);
  assert.equal(karim.qcAlarmsReviewed, 1);
  assert.equal(karim.shiftSwapsHandled, 1);
});

test('buildHeadFullTeamSummary includes all 4 operational teams and awaitingOpen vs activeTimer counts', () => {
  const contractsWithWaiting = SEED_CONTRACTS.map((c, idx) =>
    idx === 0
      ? {
          ...c,
          stage: 'sourcing_data_entry' as const,
          sourcingDataEntryAgent: 'Ezzeldin Ayman Mohammed',
          slaTimer: createAwaitingOpenSlaState('sourcing_data_entry', '2026-11-20T08:30:00Z'),
        }
      : c
  );

  const summary = buildHeadFullTeamSummary(
    SEED_TEAM_MEMBERS,
    contractsWithWaiting,
    [],
    [],
    [],
    [],
    [],
    'monthly'
  );

  assert.equal(summary.supervisionPerformances.length, 2);
  assert.equal(summary.mmPerformances.length, 6);
  assert.equal(summary.dataEntryPerformances.length, 11);
  assert.equal(summary.qcPerformances.length, 7);

  const ezz = summary.dataEntryPerformances.find((d) => d.name === 'Ezzeldin Ayman Mohammed')!;
  assert.ok(ezz.awaitingOpenCount >= 1);
});

test('getHeadStaffContracts returns auto_priority sorted contracts for any staff role including sourcing_leadership', () => {
  const lowFirst: ContractPromotionItem[] = [
    {
      ...SEED_CONTRACTS[0],
      id: 'low-1',
      priority: 'low',
      validTo: '2027-12-31',
      assignedToSourcingBy: 'Youssef Ahmed',
    },
    {
      ...SEED_CONTRACTS[0],
      id: 'urgent-1',
      priority: 'urgent',
      validTo: '2026-11-22',
      assignedToSourcingBy: 'Youssef Ahmed',
    },
  ];

  const youssefMember = SEED_TEAM_MEMBERS.find((m) => m.name === 'Youssef Ahmed')!;
  const sorted = getHeadStaffContracts(youssefMember, lowFirst);

  assert.equal(sorted.length, 2);
  assert.equal(sorted[0].id, 'urgent-1');
  assert.equal(sorted[1].id, 'low-1');
});
