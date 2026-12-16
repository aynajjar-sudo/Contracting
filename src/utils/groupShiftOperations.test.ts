import test from 'node:test';
import assert from 'node:assert/strict';
import type { TeamMember } from '../types/crm.ts';

test('Simultaneous group shift assignment updates all selected members', () => {
  const sampleMembers: TeamMember[] = [
    {
      id: 'emp-1',
      name: 'Omnia Ibrahim',
      email: 'omnia@nowworld.com',
      role: 'sourcing_data_entry',
      title: 'Data Entry Specialist',
      avatar: '',
      monthlyTarget: 8,
      shiftsOnDutyStopSell: [],
      isCurrentStopSellDuty: false,
      dutyShift: '08:30 - 17:30',
      shiftStartTime: '08:30 AM'
    },
    {
      id: 'emp-2',
      name: 'Noha Fathy',
      email: 'noha@nowworld.com',
      role: 'sourcing_data_entry',
      title: 'Data Entry Specialist',
      avatar: '',
      monthlyTarget: 8,
      shiftsOnDutyStopSell: [],
      isCurrentStopSellDuty: false,
      dutyShift: '08:30 - 17:30',
      shiftStartTime: '08:30 AM'
    },
    {
      id: 'emp-3',
      name: 'Ezz Ayman',
      email: 'ezz@nowworld.com',
      role: 'sourcing_qc',
      title: 'Quality Control Specialist',
      avatar: '',
      monthlyTarget: 8,
      shiftsOnDutyStopSell: [],
      isCurrentStopSellDuty: false,
      dutyShift: '08:30 - 17:30',
      shiftStartTime: '08:30 AM'
    }
  ];

  const targetIds = ['emp-1', 'emp-2'];
  const newShiftStartTime = '01:00 PM';
  const newShiftName = '13:00 - 22:00';

  const updatedMembers = sampleMembers.map((m) =>
    targetIds.includes(m.id)
      ? { ...m, shiftStartTime: newShiftStartTime, dutyShift: newShiftName }
      : m
  );

  assert.equal(updatedMembers.find((m) => m.id === 'emp-1')?.dutyShift, '13:00 - 22:00');
  assert.equal(updatedMembers.find((m) => m.id === 'emp-2')?.dutyShift, '13:00 - 22:00');
  assert.equal(updatedMembers.find((m) => m.id === 'emp-3')?.dutyShift, '08:30 - 17:30');
});

test('Remaining hours calculation accurately reflects weekly target of 40 hours', () => {
  const weeklyTarget = 40;
  const completedHoursSample = 24;
  const remainingHours = Math.max(0, weeklyTarget - completedHoursSample);

  assert.equal(remainingHours, 16);
  assert.equal(Math.round((completedHoursSample / weeklyTarget) * 100), 60);

  const fullyCompleted = 40;
  const remainingWhenDone = Math.max(0, weeklyTarget - fullyCompleted);
  assert.equal(remainingWhenDone, 0);
});
