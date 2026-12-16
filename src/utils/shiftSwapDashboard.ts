import type { ShiftSwapRequest } from '../types/crm.ts';
import {
  canRespondAsSwapColleague,
  getVisibleShiftSwapRequests,
  isSourcingTeamMemberOnly,
  type PermissionUser,
} from './rolePermissions.ts';

export type SwapInvolvementRole = 'requester' | 'target_colleague';

export interface MemberShiftSwapEntry {
  swap: ShiftSwapRequest;
  involvement: SwapInvolvementRole;
  canColleagueAct: boolean;
}

export interface SourcingMemberShiftSwapDashboardData {
  shouldShow: boolean;
  entries: MemberShiftSwapEntry[];
  actionRequiredCount: number;
  awaitingColleagueCount: number;
  awaitingSupervisorCount: number;
  resolvedCount: number;
}

export function getSwapInvolvementRole(
  swap: Pick<ShiftSwapRequest, 'requesterId' | 'requesterName' | 'targetColleagueId' | 'targetColleagueName'>,
  user: PermissionUser | null | undefined
): SwapInvolvementRole {
  if (!user) return 'requester';
  const isTarget =
    (Boolean(user.id) && swap.targetColleagueId === user.id) ||
    (Boolean(user.name) && swap.targetColleagueName === user.name);
  return isTarget ? 'target_colleague' : 'requester';
}

function getSwapSortWeight(entry: MemberShiftSwapEntry): number {
  if (entry.canColleagueAct) return 0; // Colleague action required first
  if (entry.swap.status === 'pending_supervisor_approval') return 1;
  if (entry.swap.status === 'pending_colleague_approval') return 2;
  return 3; // Resolved / declined
}

export function getMemberShiftSwapDashboardData(
  swaps: ShiftSwapRequest[],
  user: PermissionUser | null | undefined
): SourcingMemberShiftSwapDashboardData {
  if (!user || !isSourcingTeamMemberOnly(user)) {
    return {
      shouldShow: false,
      entries: [],
      actionRequiredCount: 0,
      awaitingColleagueCount: 0,
      awaitingSupervisorCount: 0,
      resolvedCount: 0,
    };
  }

  const visibleSwaps = getVisibleShiftSwapRequests(swaps || [], user);
  const entries: MemberShiftSwapEntry[] = visibleSwaps
    .map((swap) => ({
      swap,
      involvement: getSwapInvolvementRole(swap, user),
      canColleagueAct: canRespondAsSwapColleague(user, swap),
    }))
    .sort((a, b) => {
      const weightDiff = getSwapSortWeight(a) - getSwapSortWeight(b);
      if (weightDiff !== 0) return weightDiff;
      return new Date(b.swap.createdAt).getTime() - new Date(a.swap.createdAt).getTime();
    });

  const actionRequiredCount = entries.filter((e) => e.canColleagueAct).length;
  const awaitingColleagueCount = entries.filter(
    (e) => e.swap.status === 'pending_colleague_approval' && !e.canColleagueAct
  ).length;
  const awaitingSupervisorCount = entries.filter(
    (e) => e.swap.status === 'pending_supervisor_approval'
  ).length;
  const resolvedCount = entries.filter(
    (e) =>
      e.swap.status === 'supervisor_approved' ||
      e.swap.status === 'colleague_rejected' ||
      e.swap.status === 'supervisor_rejected'
  ).length;

  return {
    shouldShow: entries.length > 0,
    entries,
    actionRequiredCount,
    awaitingColleagueCount,
    awaitingSupervisorCount,
    resolvedCount,
  };
}
