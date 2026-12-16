import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canViewAnalytics,
  canViewMMTracker,
  canEditActiveProperties,
  canEditOrRemoveHotelProperty,
  canToggleHotelActiveStatus,
  canControlOnMailDuty,
  canManageTeamSchedules,
  canAccessHotelsTab,
  canViewMarketManagerFollowUp,
  canViewOtherStaffPerformance,
  canEditShiftOrLeaveStatus,
  canViewTeamDutyTimes,
  canParticipateInShiftSwap,
  canCreateShiftSwapBetween,
  canRespondAsSwapColleague,
  canAuthorizeSwapAsSupervisor,
  canApproveOrRejectLeaveRequest,
  canViewShiftSwapQueue,
  getVisibleShiftSwapRequests,
  getVisibleLeaveRequests,
  canEditLeaveBalances,
  canViewTeamLeaveSummary,
  canRecallLeaveRequest,
  canApproveOrRejectLeaveRecall,
  canViewQcDifficultyRating,
  canViewQcMistakeAlarms,
  canManageLiveContracts,
  canViewAttendanceLog,
  getAttendanceLogScopeLabel,
  getVisibleAttendanceRecords,
  matchesContractHeaderSearch,
  buildCalendarMonthGrid,
  getStandardLeaveDurations,
  canViewPipelinePulseMetrics,
  canAccessLocalVault,
  canRecallLostHotel,
  canRecallLostHotelRecord,
  isMarketManagerOnly,
  isPersonalDutyScope,
  getVisibleHotelsForUser,
  getVisibleLostHotelsForUser,
  getVisibleDutyScheduleMembers,
} from './rolePermissions';

const HEAD = { id: 'exec-1', name: 'Amer Alnajjar', role: 'head_of_contracting' };
const SUPERVISION = { id: 'lead-1', name: 'Yousef Ahmed', role: 'sourcing_leadership' };
const SUPERVISION_2 = { id: 'lead-2', name: 'Karim Khamis', role: 'sourcing_leadership' };
const MM_1 = { id: 'mm-1', name: 'Mohamed Badawy', role: 'contracting' };
const DE_1 = { id: 'de-1', name: 'Ezz Ayman', role: 'sourcing_data_entry' };
const DE_4 = { id: 'de-4', name: 'Mostafa Saied', role: 'sourcing_data_entry' };
const QC_1 = { id: 'qc-1', name: 'Farah Sobhy', role: 'sourcing_qc' };

test('SLA & Analytics visible ONLY to Head of Contracting and Sourcing Supervision', () => {
  assert.equal(canViewAnalytics(HEAD), true);
  assert.equal(canViewAnalytics(SUPERVISION), true);
  assert.equal(canViewAnalytics(SUPERVISION_2), true);
  assert.equal(canViewAnalytics(MM_1), false);
  assert.equal(canViewAnalytics(DE_1), false);
  assert.equal(canViewAnalytics(QC_1), false);
});

test('MM Tracker Report hidden from sourcing team members (DE / QC)', () => {
  assert.equal(canViewMMTracker(HEAD), true);
  assert.equal(canViewMMTracker(MM_1), true);
  assert.equal(canViewMMTracker(SUPERVISION), true);
  assert.equal(canViewMMTracker(DE_1), false);
  assert.equal(canViewMMTracker(QC_1), false);
});

test('Active Contracted Properties editable ONLY by Head, MM, and Sourcing Supervision', () => {
  assert.equal(canEditActiveProperties(HEAD), true);
  assert.equal(canEditActiveProperties(MM_1), true);
  assert.equal(canEditActiveProperties(SUPERVISION), true);
  assert.equal(canEditActiveProperties(DE_1), false);
  assert.equal(canEditActiveProperties(QC_1), false);
});

test('Each Market Manager can edit or remove ONLY his own managed properties while Head and Supervision can manage all', () => {
  const khaled = { id: 'mm-khaled', name: 'Khaled Farouk', role: 'contracting' };
  const amir = { id: 'mm-amir', name: 'Amir Essam', role: 'contracting' };

  const khaledHotel = { managedBy: 'Khaled Farouk' };
  const amirHotel = { managedBy: 'Amir Essam' };
  const legacyRecommendedOnly = { recommendedMarketManager: 'Mohamed Badawy' };
  const unassignedHotel = {};

  // Market Managers: strictly their own managed properties
  assert.equal(canEditOrRemoveHotelProperty(khaled, khaledHotel), true);
  assert.equal(canEditOrRemoveHotelProperty(khaled, { managedBy: '  khaled farouk ' }), true);
  assert.equal(canEditOrRemoveHotelProperty(khaled, amirHotel), false);
  assert.equal(canEditOrRemoveHotelProperty(khaled, unassignedHotel), false);

  assert.equal(canEditOrRemoveHotelProperty(amir, amirHotel), true);
  assert.equal(canEditOrRemoveHotelProperty(amir, khaledHotel), false);
  assert.equal(canEditOrRemoveHotelProperty(MM_1, legacyRecommendedOnly), true);

  // Leadership & Supervision: full portfolio management
  assert.equal(canEditOrRemoveHotelProperty(HEAD, khaledHotel), true);
  assert.equal(canEditOrRemoveHotelProperty(HEAD, amirHotel), true);
  assert.equal(canEditOrRemoveHotelProperty(SUPERVISION, khaledHotel), true);
  assert.equal(canEditOrRemoveHotelProperty(SUPERVISION_2, amirHotel), true);

  // Sourcing team members & null: no edit/remove
  assert.equal(canEditOrRemoveHotelProperty(DE_1, khaledHotel), false);
  assert.equal(canEditOrRemoveHotelProperty(QC_1, amirHotel), false);
  assert.equal(canEditOrRemoveHotelProperty(null, khaledHotel), false);
});

test('Sourcing Supervision (and Head/Manager) can activate or inactivate any hotel while Market Managers and specialists cannot', () => {
  assert.equal(canToggleHotelActiveStatus(SUPERVISION), true);
  assert.equal(canToggleHotelActiveStatus(SUPERVISION_2), true);
  assert.equal(canToggleHotelActiveStatus(HEAD), true);
  assert.equal(canToggleHotelActiveStatus({ id: 'mgr', name: 'Manager', role: 'manager' }), true);

  assert.equal(canToggleHotelActiveStatus(MM_1), false);
  assert.equal(canToggleHotelActiveStatus(DE_1), false);
  assert.equal(canToggleHotelActiveStatus(QC_1), false);
  assert.equal(
    canToggleHotelActiveStatus({ id: 'duty-1', name: 'Stop Sell Duty', role: 'stop_sell_duty' }),
    false
  );
  assert.equal(canToggleHotelActiveStatus(null), false);
});

test('On Mail Duty in Duty & Attendance controlled exclusively by Sourcing Supervision', () => {
  assert.equal(canControlOnMailDuty(SUPERVISION), true);
  assert.equal(canControlOnMailDuty(SUPERVISION_2), true);
  assert.equal(canControlOnMailDuty(HEAD), false);
  assert.equal(canControlOnMailDuty(MM_1), false);
  assert.equal(canControlOnMailDuty(DE_1), false);
  assert.equal(canControlOnMailDuty(QC_1), false);
  assert.equal(canManageTeamSchedules(HEAD), true);
  assert.equal(canManageTeamSchedules(DE_1), false);
});

test('Shift swap eligibility restricted strictly to DE and QC members', () => {
  assert.equal(canParticipateInShiftSwap(DE_1), true);
  assert.equal(canParticipateInShiftSwap(QC_1), true);
  assert.equal(canParticipateInShiftSwap(MM_1), false);
  assert.equal(canParticipateInShiftSwap(SUPERVISION), false);
  assert.equal(canParticipateInShiftSwap(HEAD), false);

  assert.equal(canCreateShiftSwapBetween(DE_1, QC_1).allowed, true);
  assert.equal(canCreateShiftSwapBetween(DE_1, DE_1).allowed, false);
  assert.equal(canCreateShiftSwapBetween(DE_1, MM_1).allowed, false);
  assert.equal(canCreateShiftSwapBetween(MM_1, SUPERVISION).allowed, false);
});

test('Only the exchange-with staff colleague can click Agree to Swap, then Sourcing Supervision approves Step 2', () => {
  const step1Swap = {
    status: 'pending_colleague_approval' as const,
    requesterId: 'de-1',
    requesterName: 'Ezz Ayman',
    targetColleagueId: 'de-4',
    targetColleagueName: 'Mostafa Saied',
  };

  assert.equal(canRespondAsSwapColleague(DE_4, step1Swap), true);
  assert.equal(canRespondAsSwapColleague(DE_1, step1Swap), false);
  assert.equal(canRespondAsSwapColleague(QC_1, step1Swap), false);
  assert.equal(canRespondAsSwapColleague(SUPERVISION, step1Swap), false);
  assert.equal(canRespondAsSwapColleague(HEAD, step1Swap), false);
  assert.equal(canAuthorizeSwapAsSupervisor(SUPERVISION, step1Swap), false);

  const step2Swap = {
    ...step1Swap,
    status: 'pending_supervisor_approval' as const,
  };
  assert.equal(canRespondAsSwapColleague(DE_4, step2Swap), false);
  assert.equal(canAuthorizeSwapAsSupervisor(SUPERVISION, step2Swap), true);
  assert.equal(canAuthorizeSwapAsSupervisor(SUPERVISION_2, step2Swap), true);
  assert.equal(canAuthorizeSwapAsSupervisor(HEAD, step2Swap), false);
  assert.equal(canAuthorizeSwapAsSupervisor(DE_4, step2Swap), false);
});

test('Leave approval authority strictly separated between Sourcing Supervision and Head of Contracting', () => {
  const sourcingLeave = {
    status: 'pending_sourcing_leadership' as const,
    department: 'sourcing_team' as const,
  };
  assert.equal(canApproveOrRejectLeaveRequest(SUPERVISION, sourcingLeave), true);
  assert.equal(canApproveOrRejectLeaveRequest(SUPERVISION_2, sourcingLeave), true);
  assert.equal(canApproveOrRejectLeaveRequest(HEAD, sourcingLeave), false);
  assert.equal(canApproveOrRejectLeaveRequest(MM_1, sourcingLeave), false);
  assert.equal(canApproveOrRejectLeaveRequest(DE_1, sourcingLeave), false);

  const mmLeave = {
    status: 'pending_head_of_contracting' as const,
    department: 'market_manager' as const,
  };
  const supervisionLeave = {
    status: 'pending_head_of_contracting' as const,
    department: 'sourcing_leadership' as const,
  };
  assert.equal(canApproveOrRejectLeaveRequest(HEAD, mmLeave), true);
  assert.equal(canApproveOrRejectLeaveRequest(HEAD, supervisionLeave), true);
  assert.equal(canApproveOrRejectLeaveRequest(SUPERVISION, mmLeave), false);
  assert.equal(canApproveOrRejectLeaveRequest(SUPERVISION_2, supervisionLeave), false);
  assert.equal(canApproveOrRejectLeaveRequest(MM_1, mmLeave), false);
});

test('Global Header search matches Hotel Name, Contract ID, and Market Manager name', () => {
  const sample = {
    id: 'c-2026-881',
    backOfficeCode: 'BO-DXB-404',
    hotelName: 'Grand Resort Como',
    contractingOwner: 'Khaled Farouk',
    approachedBy: 'Khaled Farouk',
    title: 'Annual FIT Contract',
    destinationCountry: 'Italy',
    destinationCity: 'Como',
  };

  assert.equal(matchesContractHeaderSearch(sample, 'Grand Resort'), true);
  assert.equal(matchesContractHeaderSearch(sample, 'c-2026-881'), true);
  assert.equal(matchesContractHeaderSearch(sample, 'bo-dxb-404'), true);
  assert.equal(matchesContractHeaderSearch(sample, 'khaled farouk'), true);
  assert.equal(matchesContractHeaderSearch(sample, 'Nonexistent Hotel'), false);
});

test('Leave durations include quarter, half, and integers 1 through 30', () => {
  const durations = getStandardLeaveDurations();
  assert.equal(durations[0].startsWith('¼ Day'), true);
  assert.equal(durations[1].startsWith('½ Day'), true);
  assert.equal(durations[2], '1 Day');
  assert.equal(durations[31], '30 Days');
  assert.equal(durations.length, 32);
  for (let d = 2; d <= 30; d++) {
    assert.ok(durations.includes(`${d} Days`), `Expected "${d} Days" in durations`);
  }
});

test('DropdownYearCalendar grid produces 42 cells anchored to target month and year', () => {
  const cells = buildCalendarMonthGrid(2026, 10); // November 2026
  assert.equal(cells.length, 42);
  const novDays = cells.filter((c) => c.inCurrentMonth);
  assert.equal(novDays.length, 30);
  assert.equal(novDays[0].isoDate, '2026-11-01');
  assert.equal(novDays[29].isoDate, '2026-11-30');
});

test('Sourcing team isolation rules: no Hotels tab, no MM Follow-Up, own performance only, read-only duty times', () => {
  assert.equal(canAccessHotelsTab(HEAD), true);
  assert.equal(canAccessHotelsTab(MM_1), true);
  assert.equal(canAccessHotelsTab(SUPERVISION), true);
  assert.equal(canAccessHotelsTab(DE_1), false);
  assert.equal(canAccessHotelsTab(QC_1), false);

  assert.equal(canViewMarketManagerFollowUp(HEAD), true);
  assert.equal(canViewMarketManagerFollowUp(MM_1), true);
  assert.equal(canViewMarketManagerFollowUp(SUPERVISION), true);
  assert.equal(canViewMarketManagerFollowUp(DE_1), false);
  assert.equal(canViewMarketManagerFollowUp(QC_1), false);

  assert.equal(canViewOtherStaffPerformance(HEAD), true);
  assert.equal(canViewOtherStaffPerformance(SUPERVISION), true);
  assert.equal(canViewOtherStaffPerformance(DE_1), false);
  assert.equal(canViewOtherStaffPerformance(QC_1), false);

  assert.equal(canEditShiftOrLeaveStatus(HEAD), true);
  assert.equal(canEditShiftOrLeaveStatus(SUPERVISION), true);
  assert.equal(canEditShiftOrLeaveStatus(MM_1), false);
  assert.equal(canEditShiftOrLeaveStatus(DE_1), false);
  assert.equal(canEditShiftOrLeaveStatus(QC_1), false);

  assert.equal(canViewTeamDutyTimes(DE_1), true);
  assert.equal(canViewTeamDutyTimes(QC_1), true);
});

test('Sourcing members see ONLY their own shift swap requests (sent or received) and MM is excluded from swap queue', () => {
  const swaps = [
    { id: 's1', requesterId: 'de-1', requesterName: 'Ezz Ayman', targetColleagueId: 'de-4', targetColleagueName: 'Mostafa Saied' },
    { id: 's2', requesterId: 'de-3', requesterName: 'Gehad Fekry', targetColleagueId: 'de-7', targetColleagueName: 'Omnia Ibrahim' },
    { id: 's3', requesterId: 'qc-1', requesterName: 'Farah Sobhy', targetColleagueId: 'de-1', targetColleagueName: 'Ezz Ayman' },
  ];

  assert.deepEqual(getVisibleShiftSwapRequests(swaps, DE_1).map((s) => s.id), ['s1', 's3']);
  assert.deepEqual(getVisibleShiftSwapRequests(swaps, DE_4).map((s) => s.id), ['s1']);
  assert.deepEqual(getVisibleShiftSwapRequests(swaps, QC_1).map((s) => s.id), ['s3']);
  assert.deepEqual(getVisibleShiftSwapRequests(swaps, MM_1), []);
  assert.equal(canViewShiftSwapQueue(MM_1), false);
  assert.equal(canViewShiftSwapQueue(SUPERVISION), true);
  assert.equal(canViewShiftSwapQueue(HEAD), true);
  assert.equal(getVisibleShiftSwapRequests(swaps, SUPERVISION).length, 3);
  assert.equal(getVisibleShiftSwapRequests(swaps, HEAD).length, 3);
});

test('Sourcing members and Market Managers see ONLY their own leave requests and Head of Contracting exclusively edits team leave balances', () => {
  const leaves = [
    { id: 'l1', staffId: 'de-1', staffName: 'Ezz Ayman' },
    { id: 'l2', staffId: 'qc-1', staffName: 'Farah Sobhy' },
    { id: 'l3', staffId: 'mm-1', staffName: 'Mohamed Badawy' },
    { id: 'l4', staffId: 'mm-2', staffName: 'Khaled Farouk' },
  ];

  assert.deepEqual(getVisibleLeaveRequests(leaves, DE_1).map((l) => l.id), ['l1']);
  assert.deepEqual(getVisibleLeaveRequests(leaves, DE_4), []);
  assert.deepEqual(getVisibleLeaveRequests(leaves, QC_1).map((l) => l.id), ['l2']);
  assert.deepEqual(getVisibleLeaveRequests(leaves, MM_1).map((l) => l.id), ['l3']);
  assert.deepEqual(
    getVisibleLeaveRequests(leaves, { id: 'mm-2', name: 'Khaled Farouk', role: 'contracting' }).map((l) => l.id),
    ['l4']
  );
  assert.equal(getVisibleLeaveRequests(leaves, SUPERVISION).length, 4);
  assert.equal(getVisibleLeaveRequests(leaves, HEAD).length, 4);

  assert.equal(canEditLeaveBalances(HEAD), true);
  assert.equal(canEditLeaveBalances(SUPERVISION), false);
  assert.equal(canEditLeaveBalances(MM_1), false);
  assert.equal(canEditLeaveBalances(DE_1), false);
  assert.equal(canEditLeaveBalances(QC_1), false);
});

test('Team Leave Summary modal access is strictly restricted to Head of Contracting', () => {
  assert.equal(canViewTeamLeaveSummary(HEAD), true);
  assert.equal(canViewTeamLeaveSummary(SUPERVISION), false);
  assert.equal(canViewTeamLeaveSummary(SUPERVISION_2), false);
  assert.equal(canViewTeamLeaveSummary(MM_1), false);
  assert.equal(canViewTeamLeaveSummary(DE_1), false);
  assert.equal(canViewTeamLeaveSummary(QC_1), false);
  assert.equal(canViewTeamLeaveSummary(null), false);
});

test('Leave Recall eligibility and exclusive manager approval authority (Head for MM/Supervision, Supervision for Sourcing Team)', () => {
  // Only the request owner can recall approved or pending requests (not already recalled/rejected/recall_pending)
  assert.equal(
    canRecallLeaveRequest(DE_1, { staffId: 'de-1', staffName: 'Ezz Ayman', status: 'approved' }),
    true
  );
  assert.equal(
    canRecallLeaveRequest(DE_1, { staffId: 'de-1', staffName: 'Ezz Ayman', status: 'pending_sourcing_leadership' }),
    true
  );
  assert.equal(
    canRecallLeaveRequest(DE_1, { staffId: 'de-1', staffName: 'Ezz Ayman', status: 'recalled' }),
    false
  );
  assert.equal(
    canRecallLeaveRequest(DE_1, { staffId: 'de-1', staffName: 'Ezz Ayman', status: 'recall_pending_sourcing_leadership' }),
    false
  );
  assert.equal(
    canRecallLeaveRequest(SUPERVISION, { staffId: 'de-1', staffName: 'Ezz Ayman', status: 'approved' }),
    false
  );

  // Sourcing team recall approval strictly belongs to Sourcing Supervision (Yousef / Karim)
  const sourcingRecall = {
    status: 'recall_pending_sourcing_leadership' as const,
    department: 'sourcing_team' as const,
  };
  assert.equal(canApproveOrRejectLeaveRecall(SUPERVISION, sourcingRecall), true);
  assert.equal(canApproveOrRejectLeaveRecall(SUPERVISION_2, sourcingRecall), true);
  assert.equal(canApproveOrRejectLeaveRecall(HEAD, sourcingRecall), false);
  assert.equal(canApproveOrRejectLeaveRecall(MM_1, sourcingRecall), false);
  assert.equal(canApproveOrRejectLeaveRecall(DE_1, sourcingRecall), false);

  // MM and Sourcing Supervision recall approval strictly belongs to Head of Contracting (Amer Alnajjar)
  const mmRecall = {
    status: 'recall_pending_head_of_contracting' as const,
    department: 'market_manager' as const,
  };
  const supervisionRecall = {
    status: 'recall_pending_head_of_contracting' as const,
    department: 'sourcing_leadership' as const,
  };
  assert.equal(canApproveOrRejectLeaveRecall(HEAD, mmRecall), true);
  assert.equal(canApproveOrRejectLeaveRecall(HEAD, supervisionRecall), true);
  assert.equal(canApproveOrRejectLeaveRecall(SUPERVISION, mmRecall), false);
  assert.equal(canApproveOrRejectLeaveRecall(SUPERVISION_2, supervisionRecall), false);
  assert.equal(canApproveOrRejectLeaveRecall(MM_1, mmRecall), false);
  assert.equal(canApproveOrRejectLeaveRecall(DE_1, mmRecall), false);
});

test('Sourcing Supervision QC Difficulty Rating is hidden from sourcing team members only', () => {
  assert.equal(canViewQcDifficultyRating(DE_1), false);
  assert.equal(canViewQcDifficultyRating(DE_4), false);
  assert.equal(canViewQcDifficultyRating(QC_1), false);
  assert.equal(
    canViewQcDifficultyRating({ id: 'duty-1', name: 'Stop Sell Duty', role: 'stop_sell_duty' }),
    false
  );
  assert.equal(canViewQcDifficultyRating(SUPERVISION), true);
  assert.equal(canViewQcDifficultyRating(SUPERVISION_2), true);
  assert.equal(canViewQcDifficultyRating(HEAD), true);
  assert.equal(canViewQcDifficultyRating(MM_1), true);
  assert.equal(canViewQcDifficultyRating(null), false);
});

test('QC Mistake Alarm is visible ONLY on Sourcing Supervision dashboard, NOT Head dashboard', () => {
  assert.equal(canViewQcMistakeAlarms(SUPERVISION), true);
  assert.equal(canViewQcMistakeAlarms(SUPERVISION_2), true);
  assert.equal(canViewQcMistakeAlarms(HEAD), false);
  assert.equal(canViewQcMistakeAlarms(MM_1), false);
  assert.equal(canViewQcMistakeAlarms(DE_1), false);
  assert.equal(canViewQcMistakeAlarms(QC_1), false);
  assert.equal(
    canViewQcMistakeAlarms({ id: 'duty-1', name: 'Stop Sell Duty', role: 'stop_sell_duty' }),
    false
  );
  assert.equal(canViewQcMistakeAlarms(null), false);
});

test('Data Entry roles do not have access to manage Live contracts', () => {
  assert.equal(canManageLiveContracts(DE_1), false);
  assert.equal(canManageLiveContracts(DE_4), false);
  assert.equal(
    canManageLiveContracts({ id: 'duty-1', name: 'Stop Sell Duty', role: 'stop_sell_duty' }),
    false
  );
  assert.equal(canManageLiveContracts(null), false);

  assert.equal(canManageLiveContracts(HEAD), true);
  assert.equal(canManageLiveContracts(SUPERVISION), true);
  assert.equal(canManageLiveContracts(SUPERVISION_2), true);
  assert.equal(canManageLiveContracts(QC_1), true);
  assert.equal(canManageLiveContracts(MM_1), true);
});

test('Attendance log enforces Head (all staff), Supervision (sourcing team), and Market Manager (own records only)', () => {
  const sampleRecords = [
    { id: 'att-head', memberId: 'exec-1', memberName: 'Amer Alnajjar', role: 'head_of_contracting' },
    { id: 'att-sup', memberId: 'lead-1', memberName: 'Yousef Ahmed', role: 'sourcing_leadership' },
    { id: 'att-mm', memberId: 'mm-1', memberName: 'Mohamed Badawy', role: 'contracting' },
    { id: 'att-mm-2', memberId: 'mm-2', memberName: 'Khaled Farouk', role: 'contracting' },
    { id: 'att-de', memberId: 'de-1', memberName: 'Ezz Ayman', role: 'sourcing_data_entry' },
    { id: 'att-qc', memberId: 'qc-1', memberName: 'Farah Sobhy', role: 'sourcing_qc' },
    { id: 'att-duty', memberId: 'duty-1', memberName: 'Stop Sell Duty', role: 'stop_sell_duty' },
  ];

  // Access check
  assert.equal(canViewAttendanceLog(HEAD), true);
  assert.equal(canViewAttendanceLog(SUPERVISION), true);
  assert.equal(canViewAttendanceLog(SUPERVISION_2), true);
  assert.equal(canViewAttendanceLog(MM_1), true);
  assert.equal(canViewAttendanceLog(DE_1), false);
  assert.equal(canViewAttendanceLog(QC_1), false);
  assert.equal(canViewAttendanceLog({ id: 'mgr', name: 'Manager', role: 'manager' }), false);
  assert.equal(canViewAttendanceLog(null), false);

  // Scope labels
  assert.equal(getAttendanceLogScopeLabel(HEAD), 'all_staff');
  assert.equal(getAttendanceLogScopeLabel(SUPERVISION), 'sourcing_team');
  assert.equal(getAttendanceLogScopeLabel(MM_1), 'own');
  assert.equal(getAttendanceLogScopeLabel(DE_1), 'none');

  // Record filtering
  assert.deepEqual(
    getVisibleAttendanceRecords(sampleRecords, HEAD).map((r) => r.id),
    ['att-head', 'att-sup', 'att-mm', 'att-mm-2', 'att-de', 'att-qc', 'att-duty']
  );
  assert.deepEqual(
    getVisibleAttendanceRecords(sampleRecords, SUPERVISION).map((r) => r.id),
    ['att-de', 'att-qc', 'att-duty']
  );
  assert.deepEqual(
    getVisibleAttendanceRecords(sampleRecords, SUPERVISION_2).map((r) => r.id),
    ['att-de', 'att-qc', 'att-duty']
  );
  assert.deepEqual(getVisibleAttendanceRecords(sampleRecords, MM_1).map((r) => r.id), ['att-mm']);
  assert.deepEqual(
    getVisibleAttendanceRecords(sampleRecords, { id: 'mm-2', name: 'Khaled Farouk', role: 'contracting' }).map((r) => r.id),
    ['att-mm-2']
  );
  assert.deepEqual(getVisibleAttendanceRecords(sampleRecords, DE_1), []);
  assert.deepEqual(getVisibleAttendanceRecords(sampleRecords, QC_1), []);
  assert.deepEqual(getVisibleAttendanceRecords(sampleRecords, null), []);
});

test('Pipeline Pulse / Current metrics bar is hidden from Sourcing Team dashboard (DE, QC, Stop-Sell Duty)', () => {
  assert.equal(canViewPipelinePulseMetrics(DE_1), false);
  assert.equal(canViewPipelinePulseMetrics(DE_4), false);
  assert.equal(canViewPipelinePulseMetrics(QC_1), false);
  assert.equal(
    canViewPipelinePulseMetrics({ id: 'duty-1', name: 'Stop Sell Duty', role: 'stop_sell_duty' }),
    false
  );
  assert.equal(canViewPipelinePulseMetrics(null), false);

  assert.equal(canViewPipelinePulseMetrics(HEAD), true);
  assert.equal(canViewPipelinePulseMetrics(SUPERVISION), true);
  assert.equal(canViewPipelinePulseMetrics(SUPERVISION_2), true);
  assert.equal(canViewPipelinePulseMetrics(MM_1), true);
  assert.equal(
    canViewPipelinePulseMetrics({ id: 'mgr', name: 'Manager', role: 'manager' }),
    true
  );
});

test('Local Vault access is strictly restricted to Head of Contracting ONLY', () => {
  assert.equal(canAccessLocalVault(HEAD), true);
  assert.equal(canAccessLocalVault(SUPERVISION), false);
  assert.equal(canAccessLocalVault(SUPERVISION_2), false);
  assert.equal(canAccessLocalVault(MM_1), false);
  assert.equal(canAccessLocalVault(DE_1), false);
  assert.equal(canAccessLocalVault(DE_4), false);
  assert.equal(canAccessLocalVault(QC_1), false);
  assert.equal(
    canAccessLocalVault({ id: 'duty-1', name: 'Stop Sell Duty', role: 'stop_sell_duty' }),
    false
  );
  assert.equal(
    canAccessLocalVault({ id: 'mgr', name: 'Manager', role: 'manager' }),
    false
  );
  assert.equal(canAccessLocalVault(null), false);
  assert.equal(canAccessLocalVault(undefined), false);
});

test('Market Managers, Head, Supervision, and Manager can recall lost hotels while sourcing specialists cannot', () => {
  assert.equal(canRecallLostHotel(MM_1), true);
  assert.equal(canRecallLostHotel(HEAD), true);
  assert.equal(canRecallLostHotel(SUPERVISION), true);
  assert.equal(canRecallLostHotel(SUPERVISION_2), true);
  assert.equal(canRecallLostHotel({ id: 'mgr', name: 'Manager', role: 'manager' }), true);

  assert.equal(canRecallLostHotel(DE_1), false);
  assert.equal(canRecallLostHotel(DE_4), false);
  assert.equal(canRecallLostHotel(QC_1), false);
  assert.equal(
    canRecallLostHotel({ id: 'duty-1', name: 'Stop Sell Duty', role: 'stop_sell_duty' }),
    false
  );
  assert.equal(canRecallLostHotel(null), false);
  assert.equal(canRecallLostHotel(undefined), false);
});

test('Market Managers see strictly their own hotels, lost hotels, recallable lost records, and duty roster', () => {
  const khaled = { id: 'mm-khaled', name: 'Khaled Farouk', role: 'contracting' };
  const hotels = [
    { id: 'h1', managedBy: 'Mohamed Badawy' },
    { id: 'h2', managedBy: 'Khaled Farouk' },
    { id: 'h3', recommendedMarketManager: 'mohamed badawy ' },
  ];
  const lost = [
    { id: 'lh1', managedBy: 'Mohamed Badawy', removedBy: 'Amer Alnajjar' },
    { id: 'lh2', managedBy: 'Khaled Farouk', removedBy: 'Khaled Farouk' },
  ];
  const members = [
    { id: 'mm-1', name: 'Mohamed Badawy', role: 'contracting' },
    { id: 'mm-khaled', name: 'Khaled Farouk', role: 'contracting' },
    { id: 'de-1', name: 'Ezz Ayman', role: 'sourcing_data_entry' },
  ];

  assert.equal(isMarketManagerOnly(MM_1), true);
  assert.equal(isMarketManagerOnly(HEAD), false);
  assert.equal(isPersonalDutyScope(MM_1), true);
  assert.equal(isPersonalDutyScope(DE_1), true);
  assert.equal(isPersonalDutyScope(HEAD), false);

  assert.deepEqual(getVisibleHotelsForUser(hotels, MM_1).map((h) => h.id), ['h1', 'h3']);
  assert.deepEqual(getVisibleHotelsForUser(hotels, khaled).map((h) => h.id), ['h2']);
  assert.equal(getVisibleHotelsForUser(hotels, HEAD).length, 3);
  assert.equal(getVisibleHotelsForUser(hotels, SUPERVISION).length, 3);
  assert.deepEqual(getVisibleHotelsForUser(hotels, DE_1), []);

  assert.deepEqual(getVisibleLostHotelsForUser(lost, MM_1).map((l) => l.id), ['lh1']);
  assert.deepEqual(getVisibleLostHotelsForUser(lost, khaled).map((l) => l.id), ['lh2']);
  assert.equal(canRecallLostHotelRecord(MM_1, lost[0]), true);
  assert.equal(canRecallLostHotelRecord(MM_1, lost[1]), false);
  assert.equal(canRecallLostHotelRecord(HEAD, lost[1]), true);

  assert.deepEqual(getVisibleDutyScheduleMembers(members, MM_1).map((m) => m.id), ['mm-1']);
  assert.deepEqual(getVisibleDutyScheduleMembers(members, khaled).map((m) => m.id), ['mm-khaled']);
  assert.equal(getVisibleDutyScheduleMembers(members, HEAD).length, 3);
  assert.equal(getVisibleDutyScheduleMembers(members, DE_1).length, 3);
});
