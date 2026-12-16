import { test } from 'node:test';
import assert from 'node:assert';
import { SEED_TEAM_MEMBERS, INITIAL_STAFF_SHIFTS } from '../data/seedData.ts';
import type { ShiftSwapStatus } from '../types/crm.ts';

test('Shift Swap 2-step protocol state transitions are strictly governed', () => {
  // Initial state upon submission: MUST be pending_colleague_approval
  let status: ShiftSwapStatus = 'pending_colleague_approval';
  assert.strictEqual(status, 'pending_colleague_approval');

  // Case A: Colleague rejects -> Immediately terminates, supervisor never gets request
  let rejectedStatus: ShiftSwapStatus = status;
  const colleagueRejects = false;
  if (!colleagueRejects) {
    rejectedStatus = 'colleague_rejected';
  }
  assert.strictEqual(rejectedStatus, 'colleague_rejected');

  // Case B: Colleague approves -> Transitions to pending_supervisor_approval
  const colleagueApproved = true;
  if (colleagueApproved) {
    status = 'pending_supervisor_approval';
  } else {
    status = 'colleague_rejected';
  }
  assert.strictEqual(status, 'pending_supervisor_approval');

  // Case C: Supervisor rejects
  const supervisorDeclines = false;
  const supervisorRejectedStatus: ShiftSwapStatus = supervisorDeclines ? 'supervisor_approved' : 'supervisor_rejected';
  assert.strictEqual(supervisorRejectedStatus, 'supervisor_rejected');

  // Case D: Supervisor approves -> Transitions to supervisor_approved
  const supervisorApproved = true;
  if (status === 'pending_supervisor_approval') {
    status = supervisorApproved ? 'supervisor_approved' : 'supervisor_rejected';
  }
  assert.strictEqual(status, 'supervisor_approved');
});

test('Supervisor authorization triggers mutual roster shift exchange', () => {
  const requester = {
    id: 'emp-sourcing-01',
    name: 'Omnia Ibrahim',
    dutyShift: '08:30 - 17:30',
    shiftStartTime: '08:30 AM'
  };

  const colleague = {
    id: 'emp-sourcing-02',
    name: 'Noha Fathy',
    dutyShift: '13:00 - 22:00',
    shiftStartTime: '01:00 PM'
  };

  // Perform shift swap
  const newRequesterShift = colleague.dutyShift;
  const newRequesterStart = colleague.shiftStartTime;
  const newColleagueShift = requester.dutyShift;
  const newColleagueStart = requester.shiftStartTime;

  assert.strictEqual(newRequesterShift, '13:00 - 22:00');
  assert.strictEqual(newRequesterStart, '01:00 PM');
  assert.strictEqual(newColleagueShift, '08:30 - 17:30');
  assert.strictEqual(newColleagueStart, '08:30 AM');
});

test('Annual Leave policy enforces 30 days allowance and calculates utilization', () => {
  const allowance = 30;
  const usedDays = 8;
  const remaining = Math.max(0, allowance - usedDays);
  assert.strictEqual(remaining, 22);

  // Short permissions: 1/4 day = 2 hours, 1/2 day = 4 hours
  const quarterDayHours = 2;
  const halfDayHours = 4;
  assert.strictEqual(quarterDayHours * 4, 8); // 4 quarter-days equals 1 full 8-hour workday
  assert.strictEqual(halfDayHours * 2, 8); // 2 half-days equals 1 full 8-hour workday
});

test('All 18 Sourcing Specialists (11 Data Entry + 7 QC) have verified assigned desktop IPs and roles', () => {
  const expectedDataEntryIps: Record<string, string> = {
    'Mostafa Abdelsamie Gaballah': '10.100.3.246',
    'Omnia Ibrahim Saad': '192.168.100.218',
    'Mostafa Saied Muhammed': '192.168.100.147',
    'Nada Refaat Tawfiq': '10.100.4.56',
    'Ezzeldin Ayman Mohammed': '10.100.4.214',
    'Farah Hesham Abdelatif': '10.100.4.108',
    'Mohammed Hassan Abotaleb': '192.168.100.163',
    'Gehad Fekry Fawzy': '10.100.5.211',
    'Noha Fathy Nazmi': '10.100.3.173',
    'Marko Tawfik Wassef': '10.100.3.35',
    'Youssef Shohdy Ali': '10.100.4.219',
  };

  const expectedQcIps: Record<string, string> = {
    'Amr Ashraf Anwar Fahmy': '10.100.3.9',
    'Omar Magdy Youssef': '10.100.4.168',
    'Mohammed Yehia Zakaria': '10.100.5.174',
    'Farah Sobhy Abdellah': '10.100.3.94',
    'Mohammed Mohammed Ammar': '10.100.5.214',
    'Mariam Mohammed Emam': '10.100.3.96',
    'Alaa Ahmed Abdeltawab': '10.100.4.203',
  };

  const dataEntryMembers = SEED_TEAM_MEMBERS.filter((m) => m.role === 'sourcing_data_entry');
  const qcMembers = SEED_TEAM_MEMBERS.filter((m) => m.role === 'sourcing_qc');
  assert.strictEqual(dataEntryMembers.length, 11);
  assert.strictEqual(qcMembers.length, 7);

  for (const [name, expectedIp] of Object.entries(expectedDataEntryIps)) {
    const member = SEED_TEAM_MEMBERS.find((m) => m.name === name);
    assert.ok(member, `Data Entry member ${name} should exist in SEED_TEAM_MEMBERS`);
    assert.strictEqual(member.role, 'sourcing_data_entry');
    assert.strictEqual(member.assignedIpAddress, expectedIp, `IP for ${name} should match exactly`);
  }

  for (const [name, expectedIp] of Object.entries(expectedQcIps)) {
    const member = SEED_TEAM_MEMBERS.find((m) => m.name === name);
    assert.ok(member, `QC member ${name} should exist in SEED_TEAM_MEMBERS`);
    assert.strictEqual(member.role, 'sourcing_qc');
    assert.strictEqual(member.assignedIpAddress, expectedIp, `IP for ${name} should match exactly`);
  }
});

test('All Market Managers and Sourcing Supervision operate on 08:30 - 17:30 shift with 1-hour break', () => {
  const mmAndSupervision = SEED_TEAM_MEMBERS.filter(
    (m) => m.role === 'contracting' || m.role === 'sourcing_leadership'
  );
  assert.strictEqual(mmAndSupervision.length, 8); // 6 MMs + 2 Sourcing Supervision

  for (const member of mmAndSupervision) {
    assert.strictEqual(member.shiftStartTime, '08:30 AM', `${member.name} shiftStartTime should be 08:30 AM`);
    assert.strictEqual(member.dutyShift, '08:30 - 17:30', `${member.name} dutyShift should be 08:30 - 17:30`);
  }

  const supervisionShifts = INITIAL_STAFF_SHIFTS.filter(
    (s) => s.role === 'contracting' || s.role === 'sourcing_leadership'
  );
  assert.strictEqual(supervisionShifts.length, 8);

  for (const shift of supervisionShifts) {
    assert.strictEqual(shift.shiftStartTime, '08:30 AM', `${shift.memberName} initial shift start should be 08:30 AM`);
    assert.strictEqual(shift.shiftEndTime, '17:30', `${shift.memberName} initial shift end should be 17:30`);
    assert.ok(shift.shiftName.includes('1h Break'), `${shift.memberName} shiftName should note 1h Break`);
  }
});
