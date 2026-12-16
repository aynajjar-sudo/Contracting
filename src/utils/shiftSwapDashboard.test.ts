import test from 'node:test';
import assert from 'node:assert/strict';
import type { ShiftSwapRequest } from '../types/crm.ts';
import { getMemberShiftSwapDashboardData } from './shiftSwapDashboard.ts';

const swaps: ShiftSwapRequest[] = [
  {
    id: 'swap-1',
    requesterId: 'de-1',
    requesterName: 'Ezz Ayman',
    requesterRole: 'sourcing_data_entry',
    targetColleagueId: 'de-4',
    targetColleagueName: 'Mostafa Saied',
    targetColleagueRole: 'sourcing_data_entry',
    swapDate: '2026-11-08',
    requesterCurrentShift: '08:30 - 17:30',
    targetCurrentShift: '13:00 - 22:00',
    reason: 'Morning errand',
    status: 'pending_colleague_approval',
    createdAt: '2026-11-03T14:20:00Z',
  },
  {
    id: 'swap-2',
    requesterId: 'de-3',
    requesterName: 'Gehad Fekry',
    requesterRole: 'sourcing_data_entry',
    targetColleagueId: 'de-7',
    targetColleagueName: 'Omnia Ibrahim',
    targetColleagueRole: 'sourcing_data_entry',
    swapDate: '2026-11-09',
    requesterCurrentShift: '13:00 - 22:00',
    targetCurrentShift: '08:30 - 17:30',
    reason: 'University exam',
    status: 'pending_supervisor_approval',
    createdAt: '2026-11-02T11:15:00Z',
  },
  {
    id: 'swap-3',
    requesterId: 'de-4',
    requesterName: 'Mostafa Saied',
    requesterRole: 'sourcing_data_entry',
    targetColleagueId: 'de-2',
    targetColleagueName: 'Farah Hesham',
    targetColleagueRole: 'sourcing_data_entry',
    swapDate: '2026-11-12',
    requesterCurrentShift: '08:30 - 17:30',
    targetCurrentShift: '13:00 - 22:00',
    reason: 'Appointment',
    status: 'supervisor_approved',
    createdAt: '2026-11-04T09:00:00Z',
  },
];

test('getMemberShiftSwapDashboardData returns only involved swaps for a sourcing specialist and puts colleague action first', () => {
  const mostafa = { id: 'de-4', name: 'Mostafa Saied', role: 'sourcing_data_entry' };
  const data = getMemberShiftSwapDashboardData(swaps, mostafa);

  assert.equal(data.shouldShow, true);
  assert.equal(data.entries.length, 2);
  assert.equal(data.entries[0].swap.id, 'swap-1');
  assert.equal(data.entries[0].involvement, 'target_colleague');
  assert.equal(data.entries[0].canColleagueAct, true);
  assert.equal(data.entries[1].swap.id, 'swap-3');
  assert.equal(data.entries[1].involvement, 'requester');
  assert.equal(data.entries[1].canColleagueAct, false);
  assert.equal(data.actionRequiredCount, 1);
  assert.equal(data.resolvedCount, 1);
});

test('getMemberShiftSwapDashboardData hides swaps from uninvolved sourcing specialists', () => {
  const noha = { id: 'de-9', name: 'Noha Fathy', role: 'sourcing_data_entry' };
  const data = getMemberShiftSwapDashboardData(swaps, noha);
  assert.equal(data.shouldShow, false);
  assert.equal(data.entries.length, 0);
});

test('getMemberShiftSwapDashboardData does not show member widget for Head or Supervisors', () => {
  const head = { id: 'head-1', name: 'Amer Alnajjar', role: 'head_of_contracting' };
  const supervisor = { id: 'sup-1', name: 'Yousef Ahmed', role: 'sourcing_leadership' };
  assert.equal(getMemberShiftSwapDashboardData(swaps, head).shouldShow, false);
  assert.equal(getMemberShiftSwapDashboardData(swaps, supervisor).shouldShow, false);
});
