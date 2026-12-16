import test from 'node:test';
import assert from 'node:assert/strict';
import {
  reconcileTeamMembersWithSeed,
  reconcileCurrentUserWithRoster,
  reconcileContractsSourcingNames,
  reconcileShiftSwapsSourcingNames,
  reconcileStaffShiftsSourcingNames,
  normalizeLegacySourcingName,
} from './teamRosterSync.ts';
import { SEED_TEAM_MEMBERS } from '../data/seedData.ts';
import type { ContractPromotionItem, ShiftSwapRequest, StaffShiftSchedule, TeamMember } from '../types/crm.ts';

test('reconcileTeamMembersWithSeed updates Sourcing team to 2 leadership, 11 data entry, 7 qc and preserves user custom fields', () => {
  const legacyPersisted: TeamMember[] = [
    ...SEED_TEAM_MEMBERS.filter((m) => m.role === 'head_of_contracting' || m.role === 'contracting'),
    {
      id: 'lead-1',
      name: 'Yousef Ahmed',
      email: 'youssef.ahmed@nowworld.com',
      role: 'sourcing_leadership',
      title: 'Assistant Manager - Sourcing Operations',
      monthlyTarget: 30,
      avatar: '',
      shiftsOnDutyStopSell: [],
      isCurrentStopSellDuty: false,
      password: 'CustomPassword123!',
    },
    {
      id: 'de-1',
      name: 'Ezz Ayman',
      email: 'ezz.ayman@nowworld.com',
      role: 'sourcing_data_entry',
      title: 'Sourcing Data Entry Specialist',
      monthlyTarget: 10,
      avatar: '',
      shiftsOnDutyStopSell: [],
      isCurrentStopSellDuty: false,
      assignedIpAddress: '10.100.4.250',
    },
    {
      id: 'qc-8',
      name: 'Marko Tawfiq',
      email: 'marko.tawfiq@nowworld.com',
      role: 'sourcing_qc',
      title: 'Quality Control Specialist (Level 2)',
      monthlyTarget: 12,
      avatar: '',
      shiftsOnDutyStopSell: [],
      isCurrentStopSellDuty: false,
      annualLeaveUsedDays: 4,
    },
  ];

  const reconciled = reconcileTeamMembersWithSeed(legacyPersisted, SEED_TEAM_MEMBERS);

  const leadership = reconciled.filter((m) => m.role === 'sourcing_leadership');
  const dataEntry = reconciled.filter((m) => m.role === 'sourcing_data_entry');
  const qc = reconciled.filter((m) => m.role === 'sourcing_qc');

  assert.equal(leadership.length, 2);
  assert.equal(dataEntry.length, 11);
  assert.equal(qc.length, 7);

  const youssef = leadership.find((m) => m.id === 'lead-1');
  assert.equal(youssef?.name, 'Youssef Ahmed');
  assert.equal(youssef?.title, 'Sourcing Assistant Manager');
  assert.equal(youssef?.password, 'CustomPassword123!');

  const karim = leadership.find((m) => m.id === 'lead-2');
  assert.equal(karim?.name, 'Karim Khamis');
  assert.equal(karim?.title, 'Sourcing Supervisor');

  const ezz = dataEntry.find((m) => m.id === 'de-1');
  assert.equal(ezz?.name, 'Ezzeldin Ayman Mohammed');
  assert.equal(ezz?.assignedIpAddress, '10.100.4.250');

  // Marko moved from qc-8 to de-10 (Data Entry) and preserved leave usage
  const marko = dataEntry.find((m) => m.id === 'de-10');
  assert.equal(marko?.name, 'Marko Tawfik Wassef');
  assert.equal(marko?.role, 'sourcing_data_entry');
  assert.equal(marko?.annualLeaveUsedDays, 4);
  assert.equal(qc.some((m) => m.id === 'qc-8' || m.name.includes('Marko')), false);

  // Youssef Shohdy Ali added as de-11
  const shohdy = dataEntry.find((m) => m.id === 'de-11');
  assert.equal(shohdy?.name, 'Youssef Shohdy Ali');
  assert.equal(shohdy?.role, 'sourcing_data_entry');
});

test('reconcileCurrentUserWithRoster migrates legacy Yousef Ahmed and qc-8 Marko to updated records', () => {
  const legacyYousef = {
    id: 'lead-1',
    name: 'Yousef Ahmed',
    role: 'sourcing_leadership',
  } as TeamMember;
  const resolvedYoussef = reconcileCurrentUserWithRoster(legacyYousef, SEED_TEAM_MEMBERS);
  assert.equal(resolvedYoussef.name, 'Youssef Ahmed');

  const legacyMarko = {
    id: 'qc-8',
    name: 'Marko Tawfiq',
    role: 'sourcing_qc',
  } as TeamMember;
  const resolvedMarko = reconcileCurrentUserWithRoster(legacyMarko, SEED_TEAM_MEMBERS);
  assert.equal(resolvedMarko.id, 'de-10');
  assert.equal(resolvedMarko.name, 'Marko Tawfik Wassef');
  assert.equal(resolvedMarko.role, 'sourcing_data_entry');
});

test('reconcileContractsSourcingNames and reconcileShiftSwapsSourcingNames map legacy names cleanly', () => {
  assert.equal(normalizeLegacySourcingName('Yousef Ahmed'), 'Youssef Ahmed');
  assert.equal(normalizeLegacySourcingName('Farah Sobhy (Quality Control Specialist)'), 'Farah Sobhy Abdellah (Quality Control Specialist)');

  const updatedContracts = reconcileContractsSourcingNames([
    {
      id: 'c-1',
      sourcingDataEntryAgent: 'Ezz Ayman',
      sourcingQcAgent: 'Farah Sobhy',
      assignedToSourcingBy: 'Yousef Ahmed',
    } as ContractPromotionItem,
  ]);
  assert.equal(updatedContracts[0].sourcingDataEntryAgent, 'Ezzeldin Ayman Mohammed');
  assert.equal(updatedContracts[0].sourcingQcAgent, 'Farah Sobhy Abdellah');
  assert.equal(updatedContracts[0].assignedToSourcingBy, 'Youssef Ahmed');

  const updatedSwaps = reconcileShiftSwapsSourcingNames([
    {
      id: 'swap-x',
      requesterId: 'qc-8',
      requesterName: 'Marko Tawfiq',
      requesterRole: 'sourcing_qc',
      targetColleagueId: 'de-1',
      targetColleagueName: 'Ezz Ayman',
      targetColleagueRole: 'sourcing_data_entry',
      supervisorActionBy: 'Yousef Ahmed',
    } as ShiftSwapRequest,
  ]);
  assert.equal(updatedSwaps[0].requesterId, 'de-10');
  assert.equal(updatedSwaps[0].requesterName, 'Marko Tawfik Wassef');
  assert.equal(updatedSwaps[0].requesterRole, 'sourcing_data_entry');
  assert.equal(updatedSwaps[0].targetColleagueName, 'Ezzeldin Ayman Mohammed');
  assert.equal(updatedSwaps[0].supervisorActionBy, 'Youssef Ahmed');
});

test('reconcileStaffShiftsSourcingNames migrates qc-8 to de-10 and appends missing seed shifts', () => {
  const legacyShifts: StaffShiftSchedule[] = [
    {
      id: 'shift-marko',
      memberId: 'qc-8',
      memberName: 'Marko Tawfiq',
      role: 'sourcing_qc',
      shiftName: 'Evening QC Shift',
      shiftStartTime: '01:00 PM',
      shiftEndTime: '10:00 PM',
      daysOfWeek: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'],
      leaveStatus: 'active_duty',
      isOnEmailDuty: false,
    },
  ];
  const seedShifts: StaffShiftSchedule[] = [
    {
      id: 'shift-shohdy',
      memberId: 'de-11',
      memberName: 'Youssef Shohdy Ali',
      role: 'sourcing_data_entry',
      shiftName: 'Data Entry Core Morning',
      shiftStartTime: '08:30 AM',
      shiftEndTime: '17:30',
      daysOfWeek: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'],
      leaveStatus: 'active_duty',
      isOnEmailDuty: false,
    },
  ];
  const reconciled = reconcileStaffShiftsSourcingNames(legacyShifts, seedShifts);
  const markoShift = reconciled.find((s) => s.memberId === 'de-10');
  const shohdyShift = reconciled.find((s) => s.memberId === 'de-11');
  assert.equal(markoShift?.memberName, 'Marko Tawfik Wassef');
  assert.equal(markoShift?.role, 'sourcing_data_entry');
  assert.equal(shohdyShift?.memberName, 'Youssef Shohdy Ali');
  assert.equal(reconciled.length, 2);
});
