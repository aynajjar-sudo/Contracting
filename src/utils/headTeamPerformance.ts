import type {
  ContractPromotionItem,
  LeaveRequest,
  LeaderboardTimeframe,
  QCDistakeAlarm,
  ShiftSwapRequest,
  StaffPenalty,
  SourcingStaffPerformance,
  TeamMember,
  MarketManagerPerformance,
} from '../types/crm.ts';
import {
  calculateMarketManagerPerformances,
  calculateSourcingStaffPerformances,
  normalizeDifficulty,
} from './crmLogic.ts';
import { sortContracts } from './pipelineSorting.ts';
import { isTicketSlaAwaitingOpen } from './slaTimerLogic.ts';

export interface SourcingSupervisionPerformance {
  memberId: string;
  name: string;
  title: string;
  email: string;
  dutyShift: string;
  leaveStatus: string;
  deTicketsDistributed: number;
  qcTicketsDistributed: number;
  totalDistributed: number;
  difficultiesCalibrated: number;
  avgDifficultyAssigned: number;
  returnsApproved: number;
  returnsRejected: number;
  reassignmentsExecuted: number;
  penaltiesAssigned: number;
  qcAlarmsReviewed: number;
  shiftSwapsHandled: number;
  leaveRequestsReviewed: number;
  livePoolAwaitingDistribution: number;
}

export interface AugmentedSourcingPerformance extends SourcingStaffPerformance {
  awaitingOpenCount: number;
  activeTimerCount: number;
  dutyShift: string;
  leaveStatus: string;
}

export interface AugmentedMarketManagerPerformance extends MarketManagerPerformance {
  conversionRatePercent: number;
  pendingReturnedAlerts: number;
  monthlyTarget: number;
  assignedCountries: string[];
  dutyShift: string;
  leaveStatus: string;
}

export interface HeadFullTeamSummary {
  supervisionPerformances: SourcingSupervisionPerformance[];
  mmPerformances: AugmentedMarketManagerPerformance[];
  dataEntryPerformances: AugmentedSourcingPerformance[];
  qcPerformances: AugmentedSourcingPerformance[];
  totals: {
    supervisionCount: number;
    mmCount: number;
    dataEntryCount: number;
    qcCount: number;
    totalStaffCount: number;
  };
}

/**
 * Calculates oversight and execution performance numbers for Sourcing Supervision (e.g. Yousef Ahmed & Karim Khamis).
 */
export function calculateSupervisionPerformances(
  members: TeamMember[],
  contracts: ContractPromotionItem[],
  penalties: StaffPenalty[] = [],
  qcMistakeAlarms: QCDistakeAlarm[] = [],
  shiftSwapRequests: ShiftSwapRequest[] = [],
  leaveRequests: LeaveRequest[] = []
): SourcingSupervisionPerformance[] {
  const supervisors = members.filter((m) => m.role === 'sourcing_leadership');
  const livePoolAwaitingDistribution = contracts.filter(
    (c) => c.stage === 'assigned_to_sourcing' || c.stage === 'assigned_to_qc'
  ).length;

  return supervisors.map((sup) => {
    const deDistributed = contracts.filter(
      (c) =>
        (c.assignedToSourcingBy === sup.name || c.assignedBy === sup.name) &&
        Boolean(c.sourcingDataEntryAgent)
    ).length;

    const qcDistributed = contracts.filter(
      (c) => c.assignedToQcBy === sup.name && Boolean(c.sourcingQcAgent)
    ).length;

    const calibratedContracts = contracts.filter(
      (c) => c.difficultyAssignedBy === sup.name || c.qcDifficultyAdjustedBy === sup.name
    );
    const difficultiesCalibrated = calibratedContracts.length;
    const avgDifficultyAssigned =
      difficultiesCalibrated > 0
        ? Math.round(
            (calibratedContracts.reduce(
              (sum, c) => sum + normalizeDifficulty(c.qcDifficultyScore ?? c.difficultyScore ?? 5),
              0
            ) /
              difficultiesCalibrated) *
              10
          ) / 10
        : 0;

    let returnsApproved = 0;
    let returnsRejected = 0;
    let reassignmentsExecuted = 0;

    for (const c of contracts) {
      for (const inq of c.inquiries || []) {
        if (inq.supervisionApprovedBy === sup.name) returnsApproved++;
        if (inq.status === 'supervision_rejected' && inq.supervisionApprovedBy === sup.name) {
          returnsRejected++;
        }
        if (inq.supervisionReassignedBy === sup.name) reassignmentsExecuted++;
      }
    }

    const penaltiesAssigned = penalties.filter((p) => p.assignedBy === sup.name).length;
    const qcAlarmsReviewed = qcMistakeAlarms.filter((a) => a.reviewedBy === sup.name).length;
    const shiftSwapsHandled = shiftSwapRequests.filter(
      (s) => s.supervisorActionBy === sup.name
    ).length;
    const leaveRequestsReviewed = leaveRequests.filter((l) => l.reviewedBy === sup.name).length;

    return {
      memberId: sup.id,
      name: sup.name,
      title: sup.title || 'Sourcing Supervision Lead',
      email: sup.email,
      dutyShift: sup.dutyShift || '08:30 - 17:30',
      leaveStatus: sup.leaveStatus || 'active_duty',
      deTicketsDistributed: deDistributed,
      qcTicketsDistributed: qcDistributed,
      totalDistributed: deDistributed + qcDistributed,
      difficultiesCalibrated,
      avgDifficultyAssigned,
      returnsApproved,
      returnsRejected,
      reassignmentsExecuted,
      penaltiesAssigned,
      qcAlarmsReviewed,
      shiftSwapsHandled,
      leaveRequestsReviewed,
      livePoolAwaitingDistribution,
    };
  });
}

/**
 * Builds the comprehensive Head-of-Contracting-only team performance & numbers directory
 * covering Sourcing Supervision, Market Managers, Level 1 Data Entry, and Level 2 QC.
 */
export function buildHeadFullTeamSummary(
  members: TeamMember[],
  contracts: ContractPromotionItem[],
  penalties: StaffPenalty[] = [],
  emailTasksOrStopSells: any[] = [],
  qcMistakeAlarms: QCDistakeAlarm[] = [],
  shiftSwapRequests: ShiftSwapRequest[] = [],
  leaveRequests: LeaveRequest[] = [],
  timeframe: LeaderboardTimeframe = 'monthly'
): HeadFullTeamSummary {
  const supervisionPerformances = calculateSupervisionPerformances(
    members,
    contracts,
    penalties,
    qcMistakeAlarms,
    shiftSwapRequests,
    leaveRequests
  );

  const rawMm = calculateMarketManagerPerformances(members, contracts, timeframe);
  const mmPerformances: AugmentedMarketManagerPerformance[] = rawMm.map((mm) => {
    const member = members.find((m) => m.id === mm.memberId || m.name === mm.name);
    const pendingReturnedAlerts = contracts.filter(
      (c) =>
        c.contractingOwner === mm.name &&
        c.stage !== 'live_on_platform' &&
        (c.inquiries || []).some((inq) => inq.status === 'pending_mm_response' && Boolean(inq.supervisionApprovedBy))
    ).length;

    return {
      ...mm,
      conversionRatePercent:
        mm.totalApproached > 0 ? Math.round((mm.liveCount / mm.totalApproached) * 100) : 0,
      pendingReturnedAlerts,
      monthlyTarget: member?.monthlyTarget || 6,
      assignedCountries: member?.assignedCountries || [],
      dutyShift: member?.dutyShift || '08:30 - 17:30',
      leaveStatus: member?.leaveStatus || 'active_duty',
    };
  });

  const rawSourcing = calculateSourcingStaffPerformances(
    members,
    contracts,
    penalties,
    emailTasksOrStopSells,
    timeframe
  );

  const augmentSourcing = (perf: SourcingStaffPerformance): AugmentedSourcingPerformance => {
    const member = members.find((m) => m.id === perf.memberId || m.name === perf.name);
    const activeStages =
      perf.roleType === 'data_entry'
        ? contracts.filter(
            (c) =>
              c.sourcingDataEntryAgent === perf.name &&
              (c.stage === 'sourcing_data_entry' ||
                c.stage === 'assigned_to_sourcing' ||
                c.stage === 'revision_needed')
          )
        : contracts.filter(
            (c) =>
              c.sourcingQcAgent === perf.name &&
              (c.stage === 'sourcing_qc' || c.stage === 'assigned_to_qc')
          );

    const awaitingOpenCount = activeStages.filter((c) => isTicketSlaAwaitingOpen(c)).length;
    const activeTimerCount = activeStages.length - awaitingOpenCount;

    return {
      ...perf,
      awaitingOpenCount,
      activeTimerCount,
      dutyShift: member?.dutyShift || '08:30 - 17:30',
      leaveStatus: member?.leaveStatus || 'active_duty',
    };
  };

  const dataEntryPerformances = rawSourcing
    .filter((s) => s.roleType === 'data_entry')
    .map(augmentSourcing);

  const qcPerformances = rawSourcing.filter((s) => s.roleType === 'qc').map(augmentSourcing);

  return {
    supervisionPerformances,
    mmPerformances,
    dataEntryPerformances,
    qcPerformances,
    totals: {
      supervisionCount: supervisionPerformances.length,
      mmCount: mmPerformances.length,
      dataEntryCount: dataEntryPerformances.length,
      qcCount: qcPerformances.length,
      totalStaffCount:
        supervisionPerformances.length +
        mmPerformances.length +
        dataEntryPerformances.length +
        qcPerformances.length,
    },
  };
}

/**
 * Returns auto-priority sorted contracts associated with a given staff member
 * (Market Manager, Sourcing Supervision, Data Entry, or QC) for drill-down inspection.
 */
export function getHeadStaffContracts(
  member: Pick<TeamMember, 'role' | 'name'>,
  contracts: ContractPromotionItem[]
): ContractPromotionItem[] {
  let matched: ContractPromotionItem[] = [];

  if (member.role === 'contracting') {
    matched = contracts.filter((c) => c.contractingOwner === member.name);
  } else if (member.role === 'sourcing_data_entry') {
    matched = contracts.filter(
      (c) => c.sourcingDataEntryAgent === member.name || c.dataEntry?.loadedBy === member.name
    );
  } else if (member.role === 'sourcing_qc') {
    matched = contracts.filter(
      (c) => c.sourcingQcAgent === member.name || c.qcAudit?.qcAgent === member.name
    );
  } else if (member.role === 'sourcing_leadership') {
    matched = contracts.filter(
      (c) =>
        c.assignedToSourcingBy === member.name ||
        c.assignedBy === member.name ||
        c.assignedToQcBy === member.name ||
        c.difficultyAssignedBy === member.name ||
        c.qcDifficultyAdjustedBy === member.name ||
        (c.inquiries || []).some(
          (inq) =>
            inq.supervisionApprovedBy === member.name || inq.supervisionReassignedBy === member.name
        )
    );
  }

  return sortContracts(matched, 'auto_priority');
}
