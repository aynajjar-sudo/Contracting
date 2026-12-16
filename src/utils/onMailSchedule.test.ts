import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseShiftWindow,
  getShiftTimeOptions,
  getDefaultHourlyWindowForShift,
  validateOnMailHourlySlot,
  upsertHourlyOnMailAssignment,
  getAgentOnMailSlots,
  formatAgentOnMailWindows,
  formatSlotDuration,
} from './onMailSchedule';
import type { OnMailHourlyAssignment } from '../types/crm';

test('parseShiftWindow parses morning and evening sourcing shifts accurately', () => {
  const morning = parseShiftWindow('08:30 - 17:30');
  assert.equal(morning.startTime, '08:30');
  assert.equal(morning.endTime, '17:30');
  assert.equal(morning.startMinutes, 510);
  assert.equal(morning.endMinutes, 1050);

  const evening = parseShiftWindow('13:00 - 22:00 (Evening)');
  assert.equal(evening.startTime, '13:00');
  assert.equal(evening.endTime, '22:00');
  assert.equal(evening.normalizedWindow, '13:00 - 22:00');
});

test('getShiftTimeOptions bounds selectable hours strictly inside the shift', () => {
  const morningOpts = getShiftTimeOptions('08:30 - 17:30', 60);
  assert.equal(morningOpts[0], '08:30');
  assert.equal(morningOpts[morningOpts.length - 1], '17:30');
  assert.equal(morningOpts.includes('08:00'), false);
  assert.equal(morningOpts.includes('18:00'), false);

  const eveningOpts = getShiftTimeOptions('13:00 - 22:00', 30);
  assert.equal(eveningOpts[0], '13:00');
  assert.equal(eveningOpts[eveningOpts.length - 1], '22:00');
  assert.equal(eveningOpts.includes('08:30'), false);
});

test('validateOnMailHourlySlot rejects out-of-shift or reversed hours and accepts valid windows', () => {
  const valid = validateOnMailHourlySlot('08:30 - 17:30', '09:00', '12:00');
  assert.equal(valid.valid, true);
  assert.equal(valid.durationHours, 3);

  const tooEarly = validateOnMailHourlySlot('13:00 - 22:00', '10:00', '14:00');
  assert.equal(tooEarly.valid, false);

  const tooLate = validateOnMailHourlySlot('08:30 - 17:30', '16:00', '18:30');
  assert.equal(tooLate.valid, false);

  const reversed = validateOnMailHourlySlot('08:30 - 17:30', '14:00', '12:00');
  assert.equal(reversed.valid, false);
});

test('upsertHourlyOnMailAssignment preserves distinct hours and splits overlaps cleanly', () => {
  const initial: OnMailHourlyAssignment[] = [
    {
      id: 'slot-1',
      agentId: 'qc-7',
      agentName: 'Yehia',
      agentRole: 'sourcing_qc',
      shiftWindow: '08:30 - 17:30',
      startTime: '08:30',
      endTime: '12:30',
      assignedBy: 'Yousef Ahmed',
      assignedAt: '2026-11-17T08:00:00Z',
    },
  ];

  // Add second specialist on afternoon hours -> both coexist
  const afterSecond = upsertHourlyOnMailAssignment(initial, {
    agentId: 'de-8',
    agentName: 'Nada Refaat',
    agentRole: 'sourcing_data_entry',
    shiftWindow: '13:00 - 22:00',
    startTime: '14:00',
    endTime: '17:00',
    assignedBy: 'Yousef Ahmed',
  });
  assert.equal(afterSecond.length, 2);
  assert.equal(afterSecond[0].agentName, 'Yehia');
  assert.equal(afterSecond[1].agentName, 'Nada Refaat');

  // Reassign overlapping 10:30 - 12:30 to Ezz Ayman -> trims Yehia to 08:30 - 10:30
  const afterSplit = upsertHourlyOnMailAssignment(afterSecond, {
    agentId: 'de-1',
    agentName: 'Ezz Ayman',
    agentRole: 'sourcing_data_entry',
    shiftWindow: '08:30 - 17:30',
    startTime: '10:30',
    endTime: '12:30',
    assignedBy: 'Karim Khamis',
  });
  assert.equal(afterSplit.length, 3);
  assert.deepEqual(
    afterSplit.map((s) => `${s.agentName}:${s.startTime}-${s.endTime}`),
    [
      'Yehia:08:30-10:30',
      'Ezz Ayman:10:30-12:30',
      'Nada Refaat:14:00-17:00',
    ]
  );
});

test('getDefaultHourlyWindowForShift, formatSlotDuration, and formatAgentOnMailWindows return accurate summaries', () => {
  assert.deepEqual(getDefaultHourlyWindowForShift('13:00 - 22:00'), {
    startTime: '13:00',
    endTime: '15:00',
  });
  assert.equal(formatSlotDuration('08:30', '11:30'), '3h');
  assert.equal(formatSlotDuration('08:30', '10:00'), '1.5h');

  const slots: OnMailHourlyAssignment[] = [
    {
      id: 'a1',
      agentId: 'de-1',
      agentName: 'Ezz Ayman',
      agentRole: 'sourcing_data_entry',
      shiftWindow: '08:30 - 17:30',
      startTime: '08:30',
      endTime: '10:30',
      assignedBy: 'Yousef Ahmed',
      assignedAt: '2026-11-17T08:00:00Z',
    },
    {
      id: 'a2',
      agentId: 'de-1',
      agentName: 'Ezz Ayman',
      agentRole: 'sourcing_data_entry',
      shiftWindow: '08:30 - 17:30',
      startTime: '14:30',
      endTime: '16:30',
      assignedBy: 'Yousef Ahmed',
      assignedAt: '2026-11-17T08:00:00Z',
    },
  ];
  assert.equal(getAgentOnMailSlots(slots, 'de-1').length, 2);
  assert.equal(formatAgentOnMailWindows(slots, 'de-1'), '08:30 - 10:30, 14:30 - 16:30');
});
