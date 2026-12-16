import type { LeaveRequest, TeamMember } from '../types/crm';

export const DEFAULT_ANNUAL_LEAVE_ALLOWANCE = 30;

export function roundToQuarter(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 4) / 4;
}

export function formatLeaveDays(days: number): string {
  const rounded = roundToQuarter(days);
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(2).replace(/0$/, '');
}

/**
 * Parses leave duration text (e.g., "¼ Day (2 Hours Permission)", "½ Day", "1 Day", "15 Days")
 * into fractional leave days, falling back to inclusive date span when needed.
 */
export function parseLeavePeriodDays(
  leavePeriod: string,
  startDate?: string,
  endDate?: string
): number {
  const normalized = (leavePeriod || '').trim();
  if (
    normalized.startsWith('¼') ||
    /^1\/4\b/i.test(normalized) ||
    /quarter/i.test(normalized)
  ) {
    return 0.25;
  }
  if (
    normalized.startsWith('½') ||
    /^1\/2\b/i.test(normalized) ||
    /half\s*day/i.test(normalized)
  ) {
    return 0.5;
  }

  const dayMatch = normalized.match(/(\d+(?:\.\d+)?)\s*days?/i);
  if (dayMatch) {
    return Math.max(0.25, roundToQuarter(parseFloat(dayMatch[1])));
  }

  const hourMatch = normalized.match(/(\d+(?:\.\d+)?)\s*hours?/i);
  if (hourMatch) {
    return Math.max(0.25, roundToQuarter(parseFloat(hourMatch[1]) / 8));
  }

  if (startDate && endDate) {
    const startMs = Date.parse(startDate);
    const endMs = Date.parse(endDate);
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs >= startMs) {
      const diffDays = Math.round((endMs - startMs) / 86_400_000) + 1;
      return Math.max(1, diffDays);
    }
  }

  return 1;
}

export interface MemberLeaveSnapshot {
  totalDays: number;
  usedDays: number;
  remainingDays: number;
  shortHours: number;
  sickDays: number;
  percentRemaining: number;
}

/**
 * Deterministic leave balance snapshot for any team member (never random).
 */
export function getMemberLeaveSnapshot(member: TeamMember): MemberLeaveSnapshot {
  const baseTotal =
    typeof member.annualLeaveTotalDays === 'number' && Number.isFinite(member.annualLeaveTotalDays)
      ? Math.max(0, roundToQuarter(member.annualLeaveTotalDays))
      : DEFAULT_ANNUAL_LEAVE_ALLOWANCE;

  const hasRemaining =
    typeof member.annualLeaveRemainingDays === 'number' &&
    Number.isFinite(member.annualLeaveRemainingDays);
  const hasUsed =
    typeof member.annualLeaveUsedDays === 'number' &&
    Number.isFinite(member.annualLeaveUsedDays);

  let remainingDays: number;
  let usedDays: number;
  let totalDays = baseTotal;

  if (hasRemaining) {
    remainingDays = Math.max(0, roundToQuarter(member.annualLeaveRemainingDays!));
    if (remainingDays > totalDays) {
      totalDays = remainingDays;
    }
    usedDays = hasUsed
      ? Math.max(0, roundToQuarter(member.annualLeaveUsedDays!))
      : Math.max(0, roundToQuarter(totalDays - remainingDays));
  } else if (hasUsed) {
    usedDays = Math.max(0, roundToQuarter(member.annualLeaveUsedDays!));
    remainingDays = Math.max(0, roundToQuarter(totalDays - usedDays));
  } else {
    usedDays = 0;
    remainingDays = totalDays;
  }

  const shortHours =
    typeof member.shortPermissionsUsedHours === 'number' &&
    Number.isFinite(member.shortPermissionsUsedHours)
      ? Math.max(0, roundToQuarter(member.shortPermissionsUsedHours))
      : 0;

  const sickDays =
    typeof member.sickLeaveUsedDays === 'number' &&
    Number.isFinite(member.sickLeaveUsedDays)
      ? Math.max(0, roundToQuarter(member.sickLeaveUsedDays))
      : 0;

  const percentRemaining =
    totalDays > 0 ? Math.min(100, Math.max(0, Math.round((remainingDays / totalDays) * 100))) : 0;

  return {
    totalDays,
    usedDays,
    remainingDays,
    shortHours,
    sickDays,
    percentRemaining,
  };
}

export interface LeaveBalanceUpdateInput {
  memberId: string;
  remainingDays: number;
  totalAllowanceDays?: number;
}

/**
 * Updates starting/remaining leave balances set by Head of Contracting.
 * Automatically reconciles usedDays = max(0, totalDays - remainingDays) so future
 * leave approvals deduct cleanly from the Head-configured remaining balance.
 */
export function applyTeamRemainingLeaveBalances(
  members: TeamMember[],
  updates: LeaveBalanceUpdateInput[]
): TeamMember[] {
  const byId = new Map(updates.map((u) => [u.memberId, u]));
  return members.map((member) => {
    const patch = byId.get(member.id);
    if (!patch) return member;

    const currentSnap = getMemberLeaveSnapshot(member);
    const nextRemaining = Math.max(0, roundToQuarter(patch.remainingDays));
    const configuredAllowance =
      typeof patch.totalAllowanceDays === 'number' && Number.isFinite(patch.totalAllowanceDays)
        ? Math.max(0, roundToQuarter(patch.totalAllowanceDays))
        : currentSnap.totalDays;
    const effectiveTotal = Math.max(configuredAllowance, nextRemaining);
    const nextUsed = Math.max(0, roundToQuarter(effectiveTotal - nextRemaining));

    return {
      ...member,
      annualLeaveTotalDays: effectiveTotal,
      annualLeaveRemainingDays: nextRemaining,
      annualLeaveUsedDays: nextUsed,
    };
  });
}

export interface LeaveDeductionResult {
  updatedMember: TeamMember;
  deductedDays: number;
  deductedHours: number;
  deductedSickDays: number;
}

/**
 * Applies automatic leave deduction and duty status updates when a leave request is approved,
 * returning exact deducted days/hours so recall restoration is always exact.
 */
export function applyApprovedLeaveToMemberWithDelta(
  member: TeamMember,
  request: Pick<LeaveRequest, 'leaveType' | 'leavePeriod' | 'startDate' | 'endDate' | 'reason'>
): LeaveDeductionResult {
  const snap = getMemberLeaveSnapshot(member);
  const days = parseLeavePeriodDays(request.leavePeriod, request.startDate, request.endDate);

  const nextLeaveStatus =
    request.leaveType === 'short_permission'
      ? 'short_leave'
      : request.leaveType === 'sick_leave'
      ? 'on_sick_leave'
      : 'on_annual_leave';

  const updatedBase: TeamMember = {
    ...member,
    leaveStatus: nextLeaveStatus,
    leaveStartDate: request.startDate,
    leaveEndDate: request.endDate,
    leavePeriod: request.leavePeriod,
    leaveReason: request.reason,
  };

  if (request.leaveType === 'sick_leave') {
    return {
      updatedMember: {
        ...updatedBase,
        annualLeaveTotalDays: snap.totalDays,
        annualLeaveRemainingDays: snap.remainingDays,
        annualLeaveUsedDays: snap.usedDays,
        sickLeaveUsedDays: roundToQuarter(snap.sickDays + days),
      },
      deductedDays: 0,
      deductedHours: 0,
      deductedSickDays: days,
    };
  }

  if (request.leaveType === 'unpaid_leave') {
    return {
      updatedMember: {
        ...updatedBase,
        annualLeaveTotalDays: snap.totalDays,
        annualLeaveRemainingDays: snap.remainingDays,
        annualLeaveUsedDays: snap.usedDays,
      },
      deductedDays: 0,
      deductedHours: 0,
      deductedSickDays: 0,
    };
  }

  // Annual leave, emergency leave, and short permissions auto-deduct from remaining balance
  const actualDeductedDays = Math.min(snap.remainingDays, days);
  const nextRemaining = Math.max(0, roundToQuarter(snap.remainingDays - actualDeductedDays));
  const nextUsed = roundToQuarter(snap.usedDays + actualDeductedDays);
  const addedShortHours =
    request.leaveType === 'short_permission' || days < 1
      ? roundToQuarter(actualDeductedDays * 8)
      : 0;

  return {
    updatedMember: {
      ...updatedBase,
      annualLeaveTotalDays: snap.totalDays,
      annualLeaveRemainingDays: nextRemaining,
      annualLeaveUsedDays: nextUsed,
      shortPermissionsUsedHours: roundToQuarter(snap.shortHours + addedShortHours),
    },
    deductedDays: actualDeductedDays,
    deductedHours: addedShortHours,
    deductedSickDays: 0,
  };
}

/**
 * Applies automatic leave deduction and duty status updates when a leave request is approved.
 */
export function applyApprovedLeaveToMember(
  member: TeamMember,
  request: Pick<LeaveRequest, 'leaveType' | 'leavePeriod' | 'startDate' | 'endDate' | 'reason'>
): TeamMember {
  return applyApprovedLeaveToMemberWithDelta(member, request).updatedMember;
}

export interface LeaveRestorationResult {
  updatedMember: TeamMember;
  restoredDays: number;
  restoredHours: number;
  restoredSickDays: number;
}

/**
 * Restores previously deducted leave days/hours to a staff member's balance when a manager
 * approves a leave recall request. Resets leaveStatus to active_duty unless another active
 * approved leave remains.
 */
export function restoreRecalledLeaveToMember(
  member: TeamMember,
  request: Pick<
    LeaveRequest,
    | 'leaveType'
    | 'leavePeriod'
    | 'startDate'
    | 'endDate'
    | 'previousStatusBeforeRecall'
    | 'deductedDays'
    | 'deductedHours'
    | 'deductedSickDays'
  >,
  fallbackActiveApprovedLeave?: Pick<
    LeaveRequest,
    'leaveType' | 'leavePeriod' | 'startDate' | 'endDate' | 'reason'
  >
): LeaveRestorationResult {
  const wasApprovedBeforeRecall =
    !request.previousStatusBeforeRecall || request.previousStatusBeforeRecall === 'approved';

  if (!wasApprovedBeforeRecall) {
    return {
      updatedMember: member,
      restoredDays: 0,
      restoredHours: 0,
      restoredSickDays: 0,
    };
  }

  const snap = getMemberLeaveSnapshot(member);
  const parsedDays = parseLeavePeriodDays(request.leavePeriod, request.startDate, request.endDate);

  const restoredStatusFields: Partial<TeamMember> = fallbackActiveApprovedLeave
    ? {
        leaveStatus:
          fallbackActiveApprovedLeave.leaveType === 'short_permission'
            ? 'short_leave'
            : fallbackActiveApprovedLeave.leaveType === 'sick_leave'
            ? 'on_sick_leave'
            : 'on_annual_leave',
        leaveStartDate: fallbackActiveApprovedLeave.startDate,
        leaveEndDate: fallbackActiveApprovedLeave.endDate,
        leavePeriod: fallbackActiveApprovedLeave.leavePeriod,
        leaveReason: fallbackActiveApprovedLeave.reason,
      }
    : {
        leaveStatus: 'active_duty',
        leaveStartDate: undefined,
        leaveEndDate: undefined,
        leavePeriod: undefined,
        leaveReason: undefined,
      };

  if (request.leaveType === 'sick_leave') {
    const sickToRestore =
      typeof request.deductedSickDays === 'number' ? request.deductedSickDays : parsedDays;
    const nextSick = Math.max(0, roundToQuarter(snap.sickDays - sickToRestore));
    const actualRestoredSick = roundToQuarter(snap.sickDays - nextSick);
    return {
      updatedMember: {
        ...member,
        ...restoredStatusFields,
        sickLeaveUsedDays: nextSick,
      },
      restoredDays: 0,
      restoredHours: 0,
      restoredSickDays: actualRestoredSick,
    };
  }

  if (request.leaveType === 'unpaid_leave') {
    return {
      updatedMember: {
        ...member,
        ...restoredStatusFields,
      },
      restoredDays: 0,
      restoredHours: 0,
      restoredSickDays: 0,
    };
  }

  const daysToRestore =
    typeof request.deductedDays === 'number' ? request.deductedDays : parsedDays;
  const hoursToRestore =
    typeof request.deductedHours === 'number'
      ? request.deductedHours
      : request.leaveType === 'short_permission' || daysToRestore < 1
      ? roundToQuarter(daysToRestore * 8)
      : 0;

  const nextRemaining = Math.min(snap.totalDays, roundToQuarter(snap.remainingDays + daysToRestore));
  const actualRestoredDays = Math.max(0, roundToQuarter(nextRemaining - snap.remainingDays));
  const nextUsed = Math.max(0, roundToQuarter(snap.usedDays - actualRestoredDays));
  const nextShortHours = Math.max(0, roundToQuarter(snap.shortHours - hoursToRestore));
  const actualRestoredHours = Math.max(0, roundToQuarter(snap.shortHours - nextShortHours));

  return {
    updatedMember: {
      ...member,
      ...restoredStatusFields,
      annualLeaveTotalDays: snap.totalDays,
      annualLeaveRemainingDays: nextRemaining,
      annualLeaveUsedDays: nextUsed,
      shortPermissionsUsedHours: nextShortHours,
    },
    restoredDays: actualRestoredDays,
    restoredHours: actualRestoredHours,
    restoredSickDays: 0,
  };
}

export interface TeamLeaveSummaryMemberRow {
  memberId: string;
  name: string;
  email: string;
  role: TeamMember['role'];
  departmentKey: 'head' | 'sourcing_leadership' | 'market_manager' | 'sourcing_data_entry' | 'sourcing_qc';
  departmentLabel: string;
  title: string;
  dutyShift: string;
  leaveStatus: string;
  totalDays: number;
  usedDays: number;
  remainingDays: number;
  shortHours: number;
  sickDays: number;
  percentRemaining: number;
  totalRequests: number;
  approvedCount: number;
  pendingCount: number;
  recallPendingCount: number;
  recalledCount: number;
  rejectedCount: number;
  totalDeductedDays: number;
  totalRestoredDays: number;
  latestRequest?: LeaveRequest;
}

export interface TeamLeaveSummaryLedgerEntry {
  request: LeaveRequest;
  departmentLabel: string;
  approverAuthorityLabel: string;
  parsedDays: number;
  parsedHours: number;
  impactSummary: string;
}

export interface TeamLeaveSummaryReport {
  rows: TeamLeaveSummaryMemberRow[];
  ledger: TeamLeaveSummaryLedgerEntry[];
  totals: {
    staffCount: number;
    totalAllowanceDays: number;
    totalUsedDays: number;
    totalRemainingDays: number;
    totalShortHours: number;
    totalSickDays: number;
    activeDutyStaffCount: number;
    onLeaveStaffCount: number;
    totalRequestsCount: number;
    pendingApprovalCount: number;
    approvedCount: number;
    recallPendingCount: number;
    recalledCount: number;
    rejectedCount: number;
    totalRestoredDays: number;
  };
}

function resolveMemberDepartmentMeta(role: TeamMember['role']): {
  departmentKey: TeamLeaveSummaryMemberRow['departmentKey'];
  departmentLabel: string;
} {
  if (role === 'head_of_contracting') {
    return { departmentKey: 'head', departmentLabel: 'Head of Contracting' };
  }
  if (role === 'sourcing_leadership') {
    return { departmentKey: 'sourcing_leadership', departmentLabel: 'Sourcing Supervision' };
  }
  if (role === 'contracting') {
    return { departmentKey: 'market_manager', departmentLabel: 'Market Managers' };
  }
  if (role === 'sourcing_qc') {
    return { departmentKey: 'sourcing_qc', departmentLabel: 'Sourcing QC (L2)' };
  }
  return { departmentKey: 'sourcing_data_entry', departmentLabel: 'Sourcing Data Entry (L1)' };
}

/**
 * Aggregates all team members' leave balances, duty/leave statuses, and full leave request history
 * for Head of Contracting's Team Leave Summary modal report.
 */
export function buildTeamLeaveSummaryReport(
  teamMembers: TeamMember[],
  leaveRequests: LeaveRequest[]
): TeamLeaveSummaryReport {
  const requests = leaveRequests || [];

  const rows: TeamLeaveSummaryMemberRow[] = teamMembers.map((member) => {
    const snap = getMemberLeaveSnapshot(member);
    const dept = resolveMemberDepartmentMeta(member.role);
    const memberRequests = requests
      .filter((r) => r.staffId === member.id || r.staffName === member.name)
      .sort((a, b) => Date.parse(b.requestedAt) - Date.parse(a.requestedAt));

    let approvedCount = 0;
    let pendingCount = 0;
    let recallPendingCount = 0;
    let recalledCount = 0;
    let rejectedCount = 0;
    let totalDeductedDays = 0;
    let totalRestoredDays = 0;

    for (const req of memberRequests) {
      const reqDays =
        req.leaveType === 'unpaid_leave' || req.leaveType === 'sick_leave'
          ? 0
          : typeof req.deductedDays === 'number'
          ? req.deductedDays
          : parseLeavePeriodDays(req.leavePeriod, req.startDate, req.endDate);

      if (req.status === 'approved') {
        approvedCount += 1;
        totalDeductedDays = roundToQuarter(totalDeductedDays + reqDays);
      } else if (req.status === 'pending_sourcing_leadership' || req.status === 'pending_head_of_contracting') {
        pendingCount += 1;
      } else if (req.status === 'recall_pending_sourcing_leadership' || req.status === 'recall_pending_head_of_contracting') {
        recallPendingCount += 1;
        if (!req.previousStatusBeforeRecall || req.previousStatusBeforeRecall === 'approved') {
          totalDeductedDays = roundToQuarter(totalDeductedDays + reqDays);
        }
      } else if (req.status === 'recalled') {
        recalledCount += 1;
        if (!req.previousStatusBeforeRecall || req.previousStatusBeforeRecall === 'approved') {
          totalRestoredDays = roundToQuarter(totalRestoredDays + reqDays);
        }
      } else if (req.status === 'rejected') {
        rejectedCount += 1;
      }
    }

    return {
      memberId: member.id,
      name: member.name,
      email: member.email,
      role: member.role,
      departmentKey: dept.departmentKey,
      departmentLabel: dept.departmentLabel,
      title: member.title,
      dutyShift: member.dutyShift || '08:30 - 17:30',
      leaveStatus: member.leaveStatus || 'active_duty',
      totalDays: snap.totalDays,
      usedDays: snap.usedDays,
      remainingDays: snap.remainingDays,
      shortHours: snap.shortHours,
      sickDays: snap.sickDays,
      percentRemaining: snap.percentRemaining,
      totalRequests: memberRequests.length,
      approvedCount,
      pendingCount,
      recallPendingCount,
      recalledCount,
      rejectedCount,
      totalDeductedDays,
      totalRestoredDays,
      latestRequest: memberRequests[0],
    };
  });

  const ledger: TeamLeaveSummaryLedgerEntry[] = [...requests]
    .sort((a, b) => Date.parse(b.requestedAt) - Date.parse(a.requestedAt))
    .map((req) => {
      const dept = resolveMemberDepartmentMeta(req.staffRole);
      const parsedDays = parseLeavePeriodDays(req.leavePeriod, req.startDate, req.endDate);
      const parsedHours =
        req.leaveType === 'short_permission' || parsedDays < 1
          ? roundToQuarter(parsedDays * 8)
          : 0;
      const approverAuthorityLabel =
        req.department === 'sourcing_team'
          ? 'Sourcing Supervision'
          : 'Head of Contracting (Amer Alnajjar)';

      let impactSummary = 'Pending Review (No deduction yet)';
      if (req.leaveType === 'unpaid_leave') {
        impactSummary = 'Unpaid Leave (0 Paid Days Deducted)';
      } else if (req.leaveType === 'sick_leave') {
        if (req.status === 'recalled') {
          impactSummary =
            !req.previousStatusBeforeRecall || req.previousStatusBeforeRecall === 'approved'
              ? `+${formatLeaveDays(req.deductedSickDays ?? parsedDays)} Sick Day(s) Restored`
              : 'Pending Request Recalled';
        } else if (
          req.status === 'approved' ||
          req.status === 'recall_pending_sourcing_leadership' ||
          req.status === 'recall_pending_head_of_contracting'
        ) {
          impactSummary = `${formatLeaveDays(req.deductedSickDays ?? parsedDays)} Sick Day(s) Logged`;
        } else if (req.status === 'rejected') {
          impactSummary = 'Rejected (0 Days)';
        }
      } else if (req.status === 'approved') {
        const d = req.deductedDays ?? parsedDays;
        const h = req.deductedHours ?? parsedHours;
        impactSummary =
          h > 0
            ? `-${formatLeaveDays(d)} Day (${formatLeaveDays(h)}h) Deducted`
            : `-${formatLeaveDays(d)} Day(s) Deducted`;
      } else if (
        req.status === 'recall_pending_sourcing_leadership' ||
        req.status === 'recall_pending_head_of_contracting'
      ) {
        if (!req.previousStatusBeforeRecall || req.previousStatusBeforeRecall === 'approved') {
          const d = req.deductedDays ?? parsedDays;
          impactSummary = `-${formatLeaveDays(d)} Day(s) Deducted · Recall Awaiting Approval`;
        } else {
          impactSummary = 'Pending Leave · Recall Awaiting Approval';
        }
      } else if (req.status === 'recalled') {
        if (!req.previousStatusBeforeRecall || req.previousStatusBeforeRecall === 'approved') {
          const d = req.deductedDays ?? parsedDays;
          const h = req.deductedHours ?? parsedHours;
          impactSummary =
            h > 0
              ? `+${formatLeaveDays(d)} Day (${formatLeaveDays(h)}h) Returned to Balance`
              : `+${formatLeaveDays(d)} Day(s) Returned to Balance`;
        } else {
          impactSummary = 'Pending Leave Cancelled (0 Deducted)';
        }
      } else if (req.status === 'rejected') {
        impactSummary = 'Rejected (0 Deducted)';
      }

      return {
        request: req,
        departmentLabel: dept.departmentLabel,
        approverAuthorityLabel,
        parsedDays,
        parsedHours,
        impactSummary,
      };
    });

  const activeDutyStaffCount = rows.filter((r) => !r.leaveStatus || r.leaveStatus === 'active_duty').length;
  const onLeaveStaffCount = rows.length - activeDutyStaffCount;

  return {
    rows,
    ledger,
    totals: {
      staffCount: rows.length,
      totalAllowanceDays: roundToQuarter(rows.reduce((s, r) => s + r.totalDays, 0)),
      totalUsedDays: roundToQuarter(rows.reduce((s, r) => s + r.usedDays, 0)),
      totalRemainingDays: roundToQuarter(rows.reduce((s, r) => s + r.remainingDays, 0)),
      totalShortHours: roundToQuarter(rows.reduce((s, r) => s + r.shortHours, 0)),
      totalSickDays: roundToQuarter(rows.reduce((s, r) => s + r.sickDays, 0)),
      activeDutyStaffCount,
      onLeaveStaffCount,
      totalRequestsCount: ledger.length,
      pendingApprovalCount: ledger.filter(
        (e) =>
          e.request.status === 'pending_sourcing_leadership' ||
          e.request.status === 'pending_head_of_contracting'
      ).length,
      approvedCount: ledger.filter((e) => e.request.status === 'approved').length,
      recallPendingCount: ledger.filter(
        (e) =>
          e.request.status === 'recall_pending_sourcing_leadership' ||
          e.request.status === 'recall_pending_head_of_contracting'
      ).length,
      recalledCount: ledger.filter((e) => e.request.status === 'recalled').length,
      rejectedCount: ledger.filter((e) => e.request.status === 'rejected').length,
      totalRestoredDays: roundToQuarter(rows.reduce((s, r) => s + r.totalRestoredDays, 0)),
    },
  };
}
