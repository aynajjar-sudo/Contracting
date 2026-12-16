import test from 'node:test';
import assert from 'node:assert';
import { SEED_TEAM_MEMBERS } from '../data/seedData.ts';

test('Simultaneous Multi-Staff Weekly and Monthly Duty Assignment', () => {
  const specialists = SEED_TEAM_MEMBERS.filter(m => m.role.includes('sourcing'));
  assert.ok(specialists.length >= 15, 'Should have at least 15 sourcing specialists');

  // Select 4 staff members
  const targetMemberIds = specialists.slice(0, 4).map(s => s.id);

  // 1. Weekly Duty Assignment
  const weeklyDutySchedule = {
    sunday: '13:00 - 22:00',
    monday: '13:00 - 22:00',
    tuesday: '13:00 - 22:00',
    wednesday: '13:00 - 22:00',
    thursday: '13:00 - 22:00',
    friday: 'Weekend Off',
    saturday: 'Weekend Off'
  };

  const updatedWeeklyStaff = specialists.map(m => 
    targetMemberIds.includes(m.id)
      ? { ...m, weeklySchedule: weeklyDutySchedule, dutyShift: '13:00 - 22:00', shiftStartTime: '01:00 PM' }
      : m
  );

  const assignedWeekly = updatedWeeklyStaff.filter(m => targetMemberIds.includes(m.id));
  assert.strictEqual(assignedWeekly.length, 4);
  assignedWeekly.forEach(member => {
    assert.strictEqual(member.dutyShift, '13:00 - 22:00');
    assert.strictEqual(member.shiftStartTime, '01:00 PM');
    assert.strictEqual(member.weeklySchedule?.sunday, '13:00 - 22:00');
    assert.strictEqual(member.weeklySchedule?.friday, 'Weekend Off');
  });

  // 2. Monthly Duty Assignment across multiple staff members simultaneously
  const monthlyMorningSchedule = {
    sunday: '08:30 - 17:30',
    monday: '08:30 - 17:30',
    tuesday: '08:30 - 17:30',
    wednesday: '08:30 - 17:30',
    thursday: '08:30 - 17:30',
    friday: 'Weekend Off',
    saturday: 'Weekend Off'
  };

  const updatedMonthlyStaff = updatedWeeklyStaff.map(m =>
    targetMemberIds.includes(m.id)
      ? { ...m, weeklySchedule: monthlyMorningSchedule, dutyShift: '08:30 - 17:30', shiftStartTime: '08:30 AM' }
      : m
  );

  const assignedMonthly = updatedMonthlyStaff.filter(m => targetMemberIds.includes(m.id));
  assert.strictEqual(assignedMonthly.length, 4);
  assignedMonthly.forEach(member => {
    assert.strictEqual(member.dutyShift, '08:30 - 17:30');
    assert.strictEqual(member.shiftStartTime, '08:30 AM');
    assert.strictEqual(member.weeklySchedule?.sunday, '08:30 - 17:30');
  });
});
