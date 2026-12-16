import type {
  ContractPromotionItem,
  LeaveRequest,
  ShiftSwapRequest,
} from '../types/crm';

export interface PermissionUser {
  id?: string;
  name: string;
  role: string;
}

/**
 * Sourcing Supervision strictly refers to Yousef Ahmed & Karim Khamis
 * (role: 'sourcing_leadership').
 */
export function isSourcingSupervisionOnly(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  return (
    user.role === 'sourcing_leadership' ||
    user.name === 'Youssef Ahmed' ||
    user.name === 'Yousef Ahmed' ||
    user.name === 'Karim Khamis'
  );
}

/**
 * Head of Contracting (Amer Alnajjar).
 */
export function isHeadOfContractingOnly(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  return user.role === 'head_of_contracting' || user.name === 'Amer Alnajjar';
}

/**
 * Non-supervisory sourcing specialists (Data Entry, QC, Stop-Sell Duty).
 */
export function isSourcingTeamMemberOnly(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  if (isSourcingSupervisionOnly(user) || isHeadOfContractingOnly(user)) {
    return false;
  }
  return (
    user.role === 'sourcing_data_entry' ||
    user.role === 'sourcing_qc' ||
    user.role === 'stop_sell_duty'
  );
}

function normalizeIdentityName(name: string | null | undefined): string {
  return (name || '').trim().toLowerCase();
}

export function isSamePermissionUser(
  user: PermissionUser | null | undefined,
  candidate: { id?: string | null; name?: string | null } | null | undefined
): boolean {
  if (!user || !candidate) return false;
  if (user.id && candidate.id && user.id === candidate.id) return true;
  const uName = normalizeIdentityName(user.name);
  const cName = normalizeIdentityName(candidate.name);
  return Boolean(uName && cName && uName === cName);
}

/**
 * Market Manager ('contracting') who is NOT Head of Contracting or Sourcing Supervision.
 */
export function isMarketManagerOnly(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  if (isHeadOfContractingOnly(user) || isSourcingSupervisionOnly(user)) {
    return false;
  }
  return user.role === 'contracting';
}

/**
 * Users whose workspace & Duty/Attendance visibility is restricted to themselves only:
 * - Market Managers ('contracting')
 * - Sourcing Team specialists (Data Entry, QC, Stop-Sell Duty)
 */
export function isPersonalDutyScope(
  user: PermissionUser | null | undefined
): boolean {
  return isSourcingTeamMemberOnly(user) || isMarketManagerOnly(user);
}

/**
 * SLA & Analytics is visible ONLY to Head of Contracting and Sourcing Supervision.
 */
export function canViewAnalytics(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  return (
    isHeadOfContractingOnly(user) ||
    isSourcingSupervisionOnly(user) ||
    user.role === 'manager'
  );
}

/**
 * MM Tracker Report must NOT be visible to sourcing team members (DE / QC / duty).
 * Visible to Head of Contracting, Market Managers, Sourcing Supervision, and Manager.
 */
export function canViewMMTracker(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  return !isSourcingTeamMemberOnly(user);
}

/**
 * Sourcing Supervision QC Difficulty Rating inside Live Dossier / QC Audit
 * must NOT be visible to sourcing team members (Data Entry, QC, Stop-Sell Duty).
 */
export function canViewQcDifficultyRating(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  return !isSourcingTeamMemberOnly(user);
}

/**
 * QC Mistake Alarms are visible strictly on the Sourcing Supervision dashboard
 * (Yousef Ahmed & Karim Khamis) and NOT on the Head of Contracting dashboard.
 */
export function canViewQcMistakeAlarms(
  user: PermissionUser | null | undefined
): boolean {
  return isSourcingSupervisionOnly(user);
}

/**
 * Data Entry specialists (sourcing_data_entry, stop_sell_duty) must NOT have
 * access to manage Live contracts (Set LIVE, Live tabs, or Re-Audit live deals).
 */
export function canManageLiveContracts(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  if (isSourcingSupervisionOnly(user) || isHeadOfContractingOnly(user)) {
    return true;
  }
  return user.role !== 'sourcing_data_entry' && user.role !== 'stop_sell_duty';
}

/**
 * Active Contracted Properties can be edited ONLY by:
 * - Head of Contracting
 * - Market Managers ('contracting')
 * - Sourcing Supervision ('sourcing_leadership')
 */
export function canEditActiveProperties(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  return (
    isHeadOfContractingOnly(user) ||
    user.role === 'contracting' ||
    isSourcingSupervisionOnly(user) ||
    user.role === 'manager'
  );
}

/**
 * Per-property edit & remove authorization:
 * - Head of Contracting, Sourcing Supervision, and Manager can edit/remove any active property.
 * - Each Market Manager ('contracting') can edit or remove ONLY properties managed by themselves.
 * - Sourcing specialists (DE / QC / Stop-Sell Duty) cannot edit or remove properties.
 */
export function canEditOrRemoveHotelProperty(
  user: PermissionUser | null | undefined,
  hotel: { managedBy?: string; recommendedMarketManager?: string } | null | undefined
): boolean {
  if (!user || !hotel) return false;
  if (
    isHeadOfContractingOnly(user) ||
    isSourcingSupervisionOnly(user) ||
    user.role === 'manager'
  ) {
    return true;
  }
  if (user.role === 'contracting') {
    const ownerName = (hotel.managedBy || hotel.recommendedMarketManager || '').trim().toLowerCase();
    const userName = (user.name || '').trim().toLowerCase();
    return Boolean(ownerName && userName && ownerName === userName);
  }
  return false;
}

/**
 * Checks whether a hotel property or update record belongs to the given Market Manager.
 */
export function isOwnHotelProperty(
  user: PermissionUser | null | undefined,
  hotel: { managedBy?: string; recommendedMarketManager?: string } | null | undefined
): boolean {
  if (!user || !hotel) return false;
  const userName = normalizeIdentityName(user.name);
  if (!userName) return false;
  const managed = normalizeIdentityName(hotel.managedBy);
  const recommended = normalizeIdentityName(hotel.recommendedMarketManager);
  if (managed) return managed === userName;
  return Boolean(recommended && recommended === userName);
}

/**
 * Filters active hotel directory items by user role:
 * - Head of Contracting, Sourcing Supervision, and Manager: see ALL hotels.
 * - Market Manager ('contracting'): sees ONLY his own managed hotels.
 * - Sourcing specialists (DE / QC / Stop-Sell Duty): no hotel directory access ([]).
 */
export function getVisibleHotelsForUser<
  T extends { managedBy?: string; recommendedMarketManager?: string }
>(hotels: T[], user: PermissionUser | null | undefined): T[] {
  if (!user || !Array.isArray(hotels)) return [];
  if (
    isHeadOfContractingOnly(user) ||
    isSourcingSupervisionOnly(user) ||
    user.role === 'manager'
  ) {
    return hotels;
  }
  if (isMarketManagerOnly(user)) {
    return hotels.filter((h) => isOwnHotelProperty(user, h));
  }
  return [];
}

/**
 * Filters Lost Hotel records by user role:
 * - Head of Contracting, Sourcing Supervision, and Manager: see ALL lost records.
 * - Market Manager ('contracting'): sees ONLY lost hotels he managed or removed.
 * - Sourcing specialists: [].
 */
export function getVisibleLostHotelsForUser<
  T extends { managedBy?: string; removedBy?: string }
>(records: T[], user: PermissionUser | null | undefined): T[] {
  if (!user || !Array.isArray(records)) return [];
  if (
    isHeadOfContractingOnly(user) ||
    isSourcingSupervisionOnly(user) ||
    user.role === 'manager'
  ) {
    return records;
  }
  if (isMarketManagerOnly(user)) {
    const userName = normalizeIdentityName(user.name);
    if (!userName) return [];
    return records.filter((r) => {
      const managed = normalizeIdentityName(r.managedBy);
      const removed = normalizeIdentityName(r.removedBy);
      return managed === userName || (!managed && removed === userName);
    });
  }
  return [];
}

/**
 * Authority to set any hotel in the Contracted Properties portfolio to
 * Active or Inactive:
 * - Sourcing Supervision ('sourcing_leadership') has full authority across all hotels.
 * - Head of Contracting and Manager also retain governance authority.
 * - Market Managers and non-supervisory sourcing specialists cannot toggle Active/Inactive.
 */
export function canToggleHotelActiveStatus(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  return (
    isSourcingSupervisionOnly(user) ||
    isHeadOfContractingOnly(user) ||
    user.role === 'manager'
  );
}

/**
 * On Mail Duty inside Duty & Attendance is controlled exclusively by Sourcing Supervision.
 */
export function canControlOnMailDuty(
  user: PermissionUser | null | undefined
): boolean {
  return isSourcingSupervisionOnly(user);
}

/**
 * Managing team-wide shift assignments & group shifts is limited to
 * Head of Contracting and Sourcing Supervision.
 */
export function canManageTeamSchedules(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  return (
    isHeadOfContractingOnly(user) ||
    isSourcingSupervisionOnly(user) ||
    user.role === 'manager'
  );
}

/**
 * Sourcing team members must have NO access to Hotels & Properties tab.
 */
export function canAccessHotelsTab(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  return !isSourcingTeamMemberOnly(user);
}

/**
 * Monthly Lost Hotels Report is accessible to Head of Contracting, Market Managers,
 * Sourcing Supervision, and Managers (excluded from non-supervisory sourcing specialists).
 */
export function canViewLostHotelsReport(
  user: PermissionUser | null | undefined
): boolean {
  return canAccessHotelsTab(user);
}

/**
 * Market Managers ('contracting'), Head of Contracting, Sourcing Supervision,
 * and Managers can recall a lost hotel back into the active Hotel Directory
 * when a new contract is secured. Sourcing specialists (DE / QC / Stop-Sell Duty) cannot.
 */
export function canRecallLostHotel(
  user: PermissionUser | null | undefined
): boolean {
  return canEditActiveProperties(user);
}

/**
 * Per-record recall authorization:
 * - Head, Sourcing Supervision, and Manager can recall any lost hotel record.
 * - Market Manager ('contracting') can recall ONLY his own lost hotel records.
 */
export function canRecallLostHotelRecord(
  user: PermissionUser | null | undefined,
  record: { managedBy?: string; removedBy?: string } | null | undefined
): boolean {
  if (!user || !record) return false;
  if (
    isHeadOfContractingOnly(user) ||
    isSourcingSupervisionOnly(user) ||
    user.role === 'manager'
  ) {
    return true;
  }
  if (isMarketManagerOnly(user)) {
    const userName = normalizeIdentityName(user.name);
    if (!userName) return false;
    const managed = normalizeIdentityName(record.managedBy);
    const removed = normalizeIdentityName(record.removedBy);
    return managed === userName || (!managed && removed === userName);
  }
  return false;
}

/**
 * Sourcing team members must NOT see Market Managers Follow-Up on Dashboard.
 */
export function canViewMarketManagerFollowUp(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  return !isSourcingTeamMemberOnly(user);
}

/**
 * Every sourcing team member may view ONLY their own performance card/view on Dashboard.
 */
export function canViewOtherStaffPerformance(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  return !isSourcingTeamMemberOnly(user);
}

/**
 * Pipeline Pulse / Current Metrics summary bar is removed from the
 * Sourcing Team dashboard (Data Entry, Quality Control, Stop-Sell Duty),
 * while remaining visible for Head of Contracting, Sourcing Supervision,
 * Market Managers, and Managers.
 */
export function canViewPipelinePulseMetrics(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  return !isSourcingTeamMemberOnly(user);
}

/**
 * Sourcing team members have NO access to update shift starting time or leave status.
 * Read-only visibility of colleague duty times IS permitted.
 */
export function canEditShiftOrLeaveStatus(
  user: PermissionUser | null | undefined
): boolean {
  return canManageTeamSchedules(user);
}

export function canViewTeamDutyTimes(
  user: PermissionUser | null | undefined
): boolean {
  return Boolean(user);
}

/**
 * Shift swap requests are strictly between sourcing team members
 * (Data Entry & Quality Control).
 * Head of Contracting, Market Managers, and Sourcing Supervision are excluded from requesting swaps.
 */
export function canParticipateInShiftSwap(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  return user.role === 'sourcing_data_entry' || user.role === 'sourcing_qc';
}

/**
 * Who may open/view the Shift Swap Requests queue tab:
 * - Sourcing DE / QC (their own requests only)
 * - Sourcing Supervision (to give Step 2 final approval/rejection)
 * - Head of Contracting (read-only governance oversight)
 * Market Managers are completely excluded.
 */
export function canViewShiftSwapQueue(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  return (
    canParticipateInShiftSwap(user) ||
    isSourcingSupervisionOnly(user) ||
    isHeadOfContractingOnly(user)
  );
}

/**
 * Sourcing team members see ONLY shift swap requests they initiated or were named as the exchange colleague on.
 * They cannot see the rest of the team's swap requests.
 */
export function getVisibleShiftSwapRequests<
  T extends Pick<
    ShiftSwapRequest,
    'requesterId' | 'requesterName' | 'targetColleagueId' | 'targetColleagueName'
  >
>(swaps: T[], user: PermissionUser | null | undefined): T[] {
  if (!user) return [];
  if (isSourcingTeamMemberOnly(user)) {
    return swaps.filter((s) => {
      const isRequester =
        (Boolean(user.id) && s.requesterId === user.id) ||
        (Boolean(user.name) && s.requesterName === user.name);
      const isTarget =
        (Boolean(user.id) && s.targetColleagueId === user.id) ||
        (Boolean(user.name) && s.targetColleagueName === user.name);
      return isRequester || isTarget;
    });
  }
  if (!canViewShiftSwapQueue(user)) {
    return [];
  }
  return swaps;
}

/**
 * Duty & Schedule roster visibility:
 * - Market Managers ('contracting') see ONLY themselves (their own shift/hours/schedule).
 * - Head, Sourcing Supervision, and Sourcing Team retain their existing roster visibility.
 */
export function getVisibleDutyScheduleMembers<T extends { id?: string; name: string }>(
  members: T[],
  user: PermissionUser | null | undefined
): T[] {
  if (!user || !Array.isArray(members)) return [];
  if (isMarketManagerOnly(user)) {
    return members.filter((m) => isSamePermissionUser(user, m));
  }
  return members;
}

/**
 * Sourcing team members and Market Managers see ONLY their own leave requests
 * and cannot see the rest of the team's leave requests.
 */
export function getVisibleLeaveRequests<
  T extends Pick<LeaveRequest, 'staffId' | 'staffName'>
>(requests: T[], user: PermissionUser | null | undefined): T[] {
  if (!user) return [];
  if (isSourcingTeamMemberOnly(user) || isMarketManagerOnly(user)) {
    return requests.filter((r) =>
      isSamePermissionUser(user, { id: r.staffId, name: r.staffName })
    );
  }
  return requests;
}

/**
 * Only Head of Contracting can set/update starting remaining leave balances for the team.
 */
export function canEditLeaveBalances(
  user: PermissionUser | null | undefined
): boolean {
  return isHeadOfContractingOnly(user);
}

/**
 * Attendance Log visibility rules:
 * - Head of Contracting: full access to ALL staff attendance records.
 * - Sourcing Supervision: access ONLY to sourcing team attendance records
 *   (Data Entry, QC, Stop-Sell Duty).
 * - Market Managers: access ONLY to their OWN attendance records ('own').
 * - Sourcing specialists (DE / QC / Stop-Sell Duty) & generic Manager: NO access.
 */
export function canViewAttendanceLog(
  user: PermissionUser | null | undefined
): boolean {
  if (!user) return false;
  return (
    isHeadOfContractingOnly(user) ||
    isSourcingSupervisionOnly(user) ||
    isMarketManagerOnly(user)
  );
}

export type AttendanceLogScope = 'all_staff' | 'sourcing_team' | 'own' | 'none';

export function getAttendanceLogScopeLabel(
  user: PermissionUser | null | undefined
): AttendanceLogScope {
  if (!user) return 'none';
  if (isHeadOfContractingOnly(user)) return 'all_staff';
  if (isSourcingSupervisionOnly(user)) return 'sourcing_team';
  if (isMarketManagerOnly(user)) return 'own';
  return 'none';
}

export function isSourcingTeamAttendanceRole(role: string | null | undefined): boolean {
  return (
    role === 'sourcing_data_entry' ||
    role === 'sourcing_qc' ||
    role === 'stop_sell_duty'
  );
}

export function getVisibleAttendanceRecords<
  T extends { role: string; memberId?: string; memberName?: string }
>(records: T[], user: PermissionUser | null | undefined): T[] {
  if (!user || !Array.isArray(records)) return [];
  if (isHeadOfContractingOnly(user)) {
    return records;
  }
  if (isSourcingSupervisionOnly(user)) {
    return records.filter((rec) => isSourcingTeamAttendanceRole(rec.role));
  }
  if (isMarketManagerOnly(user)) {
    return records.filter((rec) =>
      isSamePermissionUser(user, { id: rec.memberId, name: rec.memberName })
    );
  }
  return [];
}

/**
 * Validate creating a new shift swap request:
 * both requester and target colleague must be sourcing DE or QC members,
 * and they must be distinct staff members.
 */
export function canCreateShiftSwapBetween(
  requester: PermissionUser | null | undefined,
  colleague: PermissionUser | null | undefined
): { allowed: boolean; reason?: string } {
  if (!requester || !colleague) {
    return { allowed: false, reason: 'Requester and exchange colleague are required.' };
  }
  if (!canParticipateInShiftSwap(requester) || !canParticipateInShiftSwap(colleague)) {
    return {
      allowed: false,
      reason: 'Shift swap requests are strictly allowed between Sourcing Team members (Data Entry / QC) only.',
    };
  }
  if (
    (requester.id && colleague.id && requester.id === colleague.id) ||
    requester.name === colleague.name
  ) {
    return {
      allowed: false,
      reason: 'Requester and exchange colleague cannot be the same staff member.',
    };
  }
  return { allowed: true };
}

/**
 * Step 1 Shift Swap Action ("Agree to Swap" / "Decline"):
 * ONLY the exchange-with colleague (target colleague) can click Agree/Decline
 * while status is pending_colleague_approval.
 */
export function canRespondAsSwapColleague(
  user: PermissionUser | null | undefined,
  swap: Pick<ShiftSwapRequest, 'status' | 'targetColleagueId' | 'targetColleagueName' | 'requesterId' | 'requesterName'>
): boolean {
  if (!user) return false;
  if (swap.status !== 'pending_colleague_approval') return false;
  if (!canParticipateInShiftSwap(user)) return false;

  const isTargetById = Boolean(user.id && swap.targetColleagueId && user.id === swap.targetColleagueId);
  const isTargetByName = Boolean(user.name && swap.targetColleagueName && user.name === swap.targetColleagueName);
  return isTargetById || isTargetByName;
}

/**
 * Step 2 Shift Swap Action (Final Supervision Approval / Rejection):
 * ONLY Sourcing Supervision can give final approval/rejection after colleague consent.
 */
export function canAuthorizeSwapAsSupervisor(
  user: PermissionUser | null | undefined,
  swap: Pick<ShiftSwapRequest, 'status'>
): boolean {
  if (!user) return false;
  if (swap.status !== 'pending_supervisor_approval') return false;
  return isSourcingSupervisionOnly(user);
}

/**
 * Only Head of Contracting can access the comprehensive Team Leave Summary report modal.
 */
export function canViewTeamLeaveSummary(
  user: PermissionUser | null | undefined
): boolean {
  return isHeadOfContractingOnly(user);
}

/**
 * Local Vault access (UI manager, vault documents, manual backup/restore)
 * is strictly restricted to the Head of Contracting ONLY.
 */
export function canAccessLocalVault(
  user: PermissionUser | null | undefined
): boolean {
  return isHeadOfContractingOnly(user);
}

/**
 * Checks whether a user owns a specific leave request.
 */
export function isLeaveRequestOwner(
  user: PermissionUser | null | undefined,
  request: Pick<LeaveRequest, 'staffId' | 'staffName'>
): boolean {
  if (!user) return false;
  return Boolean(
    (user.id && request.staffId && user.id === request.staffId) ||
      (user.name && request.staffName && user.name === request.staffName)
  );
}

/**
 * Any team member can recall their own leave request while it is approved or pending initial approval.
 */
export function canRecallLeaveRequest(
  user: PermissionUser | null | undefined,
  request: Pick<LeaveRequest, 'staffId' | 'staffName' | 'status'>
): boolean {
  if (!isLeaveRequestOwner(user, request)) return false;
  return (
    request.status === 'approved' ||
    request.status === 'pending_sourcing_leadership' ||
    request.status === 'pending_head_of_contracting'
  );
}

/**
 * Leave Recall Exclusive Manager Approval Rules:
 * - Sourcing team recall requests ('recall_pending_sourcing_leadership'):
 *   ONLY Sourcing Supervision (Yousef Ahmed / Karim Khamis) can approve or reject.
 * - MM & Sourcing Supervision recall requests ('recall_pending_head_of_contracting'):
 *   ONLY Head of Contracting (Amer Alnajjar) can approve or reject.
 */
export function canApproveOrRejectLeaveRecall(
  user: PermissionUser | null | undefined,
  request: Pick<LeaveRequest, 'status' | 'department'>
): boolean {
  if (!user) return false;

  if (request.status === 'recall_pending_sourcing_leadership') {
    return isSourcingSupervisionOnly(user);
  }
  if (request.status === 'recall_pending_head_of_contracting') {
    return isHeadOfContractingOnly(user);
  }
  return false;
}

/**
 * Leave Request Exclusive Approval Rules:
 * - Sourcing team leave requests ('pending_sourcing_leadership'):
 *   ONLY Sourcing Supervision (Yousef Ahmed / Karim Khamis) can approve or reject.
 * - MM & Sourcing Supervision leave requests ('pending_head_of_contracting'):
 *   ONLY Head of Contracting (Amer Alnajjar) can approve or reject.
 */
export function canApproveOrRejectLeaveRequest(
  user: PermissionUser | null | undefined,
  request: Pick<LeaveRequest, 'status' | 'department'>
): boolean {
  if (!user) return false;

  if (request.status === 'pending_sourcing_leadership') {
    return isSourcingSupervisionOnly(user);
  }
  if (request.status === 'pending_head_of_contracting') {
    return isHeadOfContractingOnly(user);
  }
  return false;
}

/**
 * Global Contract Search matcher for Header & across views:
 * Matches Hotel Name, Contract ID (id / backOfficeCode), or Market Manager name (contractingOwner / approachedBy),
 * as well as optional destination fields.
 */
export function matchesContractHeaderSearch(
  contract: Pick<
    ContractPromotionItem,
    | 'id'
    | 'hotelName'
    | 'contractingOwner'
    | 'approachedBy'
    | 'backOfficeCode'
    | 'title'
    | 'destinationCountry'
    | 'destinationCity'
  >,
  query: string
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  return (
    (contract.hotelName || '').toLowerCase().includes(q) ||
    (contract.id || '').toLowerCase().includes(q) ||
    (contract.backOfficeCode || '').toLowerCase().includes(q) ||
    (contract.contractingOwner || '').toLowerCase().includes(q) ||
    (contract.approachedBy || '').toLowerCase().includes(q) ||
    (contract.title || '').toLowerCase().includes(q) ||
    (contract.destinationCountry || '').toLowerCase().includes(q) ||
    (contract.destinationCity || '').toLowerCase().includes(q)
  );
}

/**
 * Generates an interactive calendar month grid (42 cells / 6 weeks, Sun-Sat)
 * for the Dropdown Year Calendar component.
 */
export interface CalendarCell {
  isoDate: string;
  day: number;
  inCurrentMonth: boolean;
}

export function buildCalendarMonthGrid(year: number, monthZeroIndexed: number): CalendarCell[] {
  const firstDayOfMonth = new Date(year, monthZeroIndexed, 1);
  const startWeekday = firstDayOfMonth.getDay(); // 0 = Sun
  const daysInMonth = new Date(year, monthZeroIndexed + 1, 0).getDate();
  const prevMonthDays = new Date(year, monthZeroIndexed, 0).getDate();

  const formatISO = (y: number, m0: number, d: number) => {
    const dt = new Date(y, m0, d);
    const yy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  };

  const cells: CalendarCell[] = [];

  for (let i = startWeekday - 1; i >= 0; i--) {
    const dayNum = prevMonthDays - i;
    cells.push({
      isoDate: formatISO(year, monthZeroIndexed - 1, dayNum),
      day: dayNum,
      inCurrentMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      isoDate: formatISO(year, monthZeroIndexed, d),
      day: d,
      inCurrentMonth: true,
    });
  }

  const remaining = 42 - cells.length;
  for (let d = 1; d <= remaining; d++) {
    cells.push({
      isoDate: formatISO(year, monthZeroIndexed + 1, d),
      day: d,
      inCurrentMonth: false,
    });
  }

  return cells;
}

/**
 * Returns leave duration options: ¼, ½, and 1..30 Days.
 */
export function getStandardLeaveDurations(): string[] {
  const options: string[] = [
    '¼ Day (2 Hours Permission)',
    '½ Day (4 Hours Permission)',
    '1 Day',
  ];
  for (let d = 2; d <= 30; d++) {
    options.push(`${d} Days`);
  }
  return options;
}
