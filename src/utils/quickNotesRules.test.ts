import test from 'node:test';
import assert from 'node:assert/strict';
import type { QuickNoteItem, TeamMember } from '../types/crm.ts';
import {
  canViewAllStaffNotes,
  canAssignQuickNoteToTarget,
  getAssignableQuickNoteTargets,
  filterVisibleQuickNotes,
} from './quickNotesRules.ts';

const HEAD: TeamMember = {
  id: 'hoc-1',
  name: 'Amer Alnajjar',
  email: 'amer@nowworld.com',
  role: 'head_of_contracting',
  title: 'Head of Contracting',
  avatar: 'AA',
  monthlyTarget: 100,
  shiftsOnDutyStopSell: [],
  isCurrentStopSellDuty: false,
};

const MM_MOHAMED: TeamMember = {
  id: 'mm-1',
  name: 'Mohamed Badawy',
  email: 'mohamed@nowworld.com',
  role: 'contracting',
  title: 'Market Manager',
  avatar: 'MB',
  monthlyTarget: 20,
  shiftsOnDutyStopSell: [],
  isCurrentStopSellDuty: false,
};

const MM_HANY: TeamMember = {
  id: 'mm-2',
  name: 'Hany',
  email: 'hany@nowworld.com',
  role: 'contracting',
  title: 'Market Manager',
  avatar: 'HA',
  monthlyTarget: 20,
  shiftsOnDutyStopSell: [],
  isCurrentStopSellDuty: false,
};

const SUP_YOUSEF: TeamMember = {
  id: 'lead-1',
  name: 'Yousef Ahmed',
  email: 'yousef@nowworld.com',
  role: 'sourcing_leadership',
  title: 'Assistant Manager',
  avatar: 'YA',
  monthlyTarget: 10,
  shiftsOnDutyStopSell: [],
  isCurrentStopSellDuty: false,
};

const DE_EZZ: TeamMember = {
  id: 'de-1',
  name: 'Ezz Ayman',
  email: 'ezz@nowworld.com',
  role: 'sourcing_data_entry',
  title: 'Data Entry Specialist',
  avatar: 'EA',
  monthlyTarget: 10,
  shiftsOnDutyStopSell: [],
  isCurrentStopSellDuty: false,
};

const QC_AHMED: TeamMember = {
  id: 'qc-1',
  name: 'Ahmed Gamal',
  email: 'ahmed@nowworld.com',
  role: 'sourcing_qc',
  title: 'QC Specialist',
  avatar: 'AG',
  monthlyTarget: 10,
  shiftsOnDutyStopSell: [],
  isCurrentStopSellDuty: false,
};

const TEAM = [HEAD, MM_MOHAMED, MM_HANY, SUP_YOUSEF, DE_EZZ, QC_AHMED];

const NOTES: QuickNoteItem[] = [
  {
    id: 'n-mm-private',
    title: 'Mohamed personal note',
    content: 'Check Paris rates',
    category: 'reminder',
    priority: 'medium',
    authorName: 'Mohamed Badawy',
    authorRole: 'Market Manager',
    authorId: 'mm-1',
    assignedStaffId: 'mm-1',
    assignedStaffName: 'Mohamed Badawy',
    isPrivateToStaff: true,
    createdAt: '2026-11-18T08:00:00Z',
    isCompleted: false,
    isPinned: false,
  },
  {
    id: 'n-de-private',
    title: 'Ezz personal loading note',
    content: 'BO code pending',
    category: 'contract_issue',
    priority: 'high',
    authorName: 'Ezz Ayman',
    authorRole: 'Data Entry',
    authorId: 'de-1',
    assignedStaffId: 'de-1',
    assignedStaffName: 'Ezz Ayman',
    isPrivateToStaff: true,
    createdAt: '2026-11-18T08:05:00Z',
    isCompleted: false,
    isPinned: false,
  },
  {
    id: 'n-de-handover-to-qc',
    title: 'Ezz handover to Ahmed QC',
    content: 'Specific 1-to-1 handover',
    category: 'shift_handover',
    priority: 'medium',
    authorName: 'Ezz Ayman',
    authorRole: 'Data Entry',
    authorId: 'de-1',
    assignedStaffId: 'qc-1',
    assignedStaffName: 'Ahmed Gamal',
    isPrivateToStaff: false,
    createdAt: '2026-11-18T08:10:00Z',
    isCompleted: false,
    isPinned: false,
  },
  {
    id: 'n-team-broadcast',
    title: 'Shift Handover: Check Stop-Sell',
    content: 'Team notice',
    category: 'shift_handover',
    priority: 'urgent',
    authorName: 'Yousef Ahmed',
    authorRole: 'Assistant Manager',
    authorId: 'lead-1',
    assignedStaffId: 'all',
    assignedStaffName: 'All Team',
    isPrivateToStaff: false,
    createdAt: '2026-11-18T08:15:00Z',
    isCompleted: false,
    isPinned: true,
  },
];

test('only Head of Contracting can view all staff notes', () => {
  assert.equal(canViewAllStaffNotes('head_of_contracting'), true);
  assert.equal(canViewAllStaffNotes('contracting'), false);
  assert.equal(canViewAllStaffNotes('sourcing_leadership'), false);
  assert.equal(canViewAllStaffNotes('sourcing_data_entry'), false);
  assert.equal(canViewAllStaffNotes('sourcing_qc'), false);
});

test('non-Head staff see only their own notes in my_notes and broadcast/relevant notes in team_broadcasts', () => {
  const mmMyNotes = filterVisibleQuickNotes(NOTES, MM_MOHAMED, {
    staffScope: 'my_notes',
    filterStatus: 'active',
    filterCategory: 'all',
    searchQuery: '',
  });
  assert.deepEqual(mmMyNotes.map((n) => n.id), ['n-mm-private']);

  // Even if scope somehow remained 'all', MM cannot see other staff notes
  const mmFallbackAll = filterVisibleQuickNotes(NOTES, MM_MOHAMED, {
    staffScope: 'all',
    filterStatus: 'active',
    filterCategory: 'all',
    searchQuery: '',
  });
  assert.deepEqual(mmFallbackAll.map((n) => n.id), ['n-mm-private']);

  // In Team Handovers, MM sees team broadcast, NOT private/unrelated 1-to-1 DE->QC notes
  const mmTeamHandovers = filterVisibleQuickNotes(NOTES, MM_MOHAMED, {
    staffScope: 'team_broadcasts',
    filterStatus: 'active',
    filterCategory: 'all',
    searchQuery: '',
  });
  assert.deepEqual(mmTeamHandovers.map((n) => n.id), ['n-team-broadcast']);

  // Head of Contracting sees all 4 notes when viewing 'all'
  const headAll = filterVisibleQuickNotes(NOTES, HEAD, {
    staffScope: 'all',
    filterStatus: 'active',
    filterCategory: 'all',
    searchQuery: '',
  });
  assert.equal(headAll.length, 4);
});

test('Market Manager can assign handover notes only to MMs, Sourcing Leadership, self, or all — never DE/QC specialists', () => {
  assert.equal(canAssignQuickNoteToTarget('contracting', 'mm-1', 'all'), true);
  assert.equal(canAssignQuickNoteToTarget('contracting', 'mm-1', 'mm-2', 'contracting'), true);
  assert.equal(canAssignQuickNoteToTarget('contracting', 'mm-1', 'lead-1', 'sourcing_leadership'), true);
  assert.equal(canAssignQuickNoteToTarget('contracting', 'mm-1', 'de-1', 'sourcing_data_entry'), false);
  assert.equal(canAssignQuickNoteToTarget('contracting', 'mm-1', 'qc-1', 'sourcing_qc'), false);

  const mmTargets = getAssignableQuickNoteTargets(MM_MOHAMED, TEAM);
  assert.equal(mmTargets.marketManagers.length, 2);
  assert.equal(mmTargets.sourcingLeadership.length, 1);
  assert.equal(mmTargets.sourcingSpecialists.length, 0);

  const supTargets = getAssignableQuickNoteTargets(SUP_YOUSEF, TEAM);
  assert.equal(supTargets.sourcingSpecialists.length, 2);

  const directHandoverToYousef: QuickNoteItem = {
    id: 'n-mm-to-yousef',
    title: 'Prioritize Paris contract',
    content: 'Urgent check',
    category: 'reminder',
    priority: 'high',
    authorName: MM_MOHAMED.name,
    authorRole: MM_MOHAMED.title,
    authorId: MM_MOHAMED.id,
    assignedStaffId: SUP_YOUSEF.id,
    assignedStaffName: SUP_YOUSEF.name,
    isPrivateToStaff: false,
    createdAt: '2026-11-18T09:00:00Z',
    isCompleted: false,
    isPinned: false,
  };

  assert.deepEqual(
    filterVisibleQuickNotes([directHandoverToYousef], MM_MOHAMED, {
      staffScope: 'team_broadcasts',
      filterStatus: 'active',
      filterCategory: 'all',
      searchQuery: '',
    }).map((n) => n.id),
    ['n-mm-to-yousef']
  );

  assert.deepEqual(
    filterVisibleQuickNotes([directHandoverToYousef], SUP_YOUSEF, {
      staffScope: 'team_broadcasts',
      filterStatus: 'active',
      filterCategory: 'all',
      searchQuery: '',
    }).map((n) => n.id),
    ['n-mm-to-yousef']
  );

  assert.deepEqual(
    filterVisibleQuickNotes([directHandoverToYousef], DE_EZZ, {
      staffScope: 'team_broadcasts',
      filterStatus: 'active',
      filterCategory: 'all',
      searchQuery: '',
    }),
    []
  );
});
