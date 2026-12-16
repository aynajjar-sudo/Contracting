import type { ContractPromotionItem, TeamMember } from '../types/crm.ts';
import { getCompletedTasksCount } from './crmLogic.ts';
import { hasSupervisionReturnApproval } from './missingPointsUtils.ts';
import { filterContractsForUser, type UserIdentity } from './sourcingAccess.ts';

export type MMDealTypeFilter = 'all' | 'contract' | 'promotion';
export type MMStageBucketFilter = 'all' | 'in_sourcing' | 'in_qc' | 'live' | 'action_needed';

export type TicketStepStatus = 'completed' | 'current' | 'upcoming' | 'attention';

export interface TicketProcessStep {
  id:
    | 'contracting_approached'
    | 'assigned_to_sourcing'
    | 'sourcing_data_entry'
    | 'assigned_to_qc'
    | 'sourcing_qc'
    | 'live_on_platform';
  label: string;
  shortLabel: string;
  deskLabel: string;
  status: TicketStepStatus;
}

export interface TicketProcessSummary {
  dealCategory: 'Contract' | 'Promotion';
  currentStageLabel: string;
  processDetailLabel: string;
  activeHandlerLabel: string;
  currentStepIndex: number; // 0..5
  progressPercent: number;
  dataEntryCompletedTasks: number;
  dataEntryTotalTasks: number;
  qcPassedCount: number;
  qcTotalChecks: number;
  hasMMClarificationRequired: boolean;
  clarificationMissingPoints: string[];
  clarificationNotes?: string;
  clarificationApprovedBy?: string;
  hasPendingReassignment: boolean;
  steps: TicketProcessStep[];
}

export interface MMDashboardStats {
  totalOwnDeals: number;
  contractsCount: number;
  promotionsCount: number;
  approachedCount: number;
  inSourcingCount: number;
  inQcCount: number;
  liveCount: number;
  actionRequiredCount: number;
  monthlyTarget: number;
  quotaProgressPercent: number;
}

const PROCESS_STAGE_DEFINITIONS: {
  id: TicketProcessStep['id'];
  label: string;
  shortLabel: string;
  deskLabel: string;
}[] = [
  {
    id: 'contracting_approached',
    label: 'Approached',
    shortLabel: '1. Approached',
    deskLabel: 'Market Manager',
  },
  {
    id: 'assigned_to_sourcing',
    label: 'Assigned Sourcing',
    shortLabel: '2. Sourcing Desk',
    deskLabel: 'Sourcing Supervision',
  },
  {
    id: 'sourcing_data_entry',
    label: 'Data Entry (L1)',
    shortLabel: '3. Data Entry',
    deskLabel: 'Level 1 Loading',
  },
  {
    id: 'assigned_to_qc',
    label: 'Assigned QC',
    shortLabel: '4. QC Queue',
    deskLabel: 'QC Assignment',
  },
  {
    id: 'sourcing_qc',
    label: 'Quality Control (L2)',
    shortLabel: '5. QC Audit',
    deskLabel: 'Level 2 Maker-Checker',
  },
  {
    id: 'live_on_platform',
    label: 'Set LIVE',
    shortLabel: '6. Set LIVE',
    deskLabel: 'Extranet Bookable',
  },
];

export function isMarketManagerUser(user: UserIdentity | null | undefined): boolean {
  return Boolean(user && user.role === 'contracting');
}

export function isPromotionContract(contract: ContractPromotionItem): boolean {
  return (
    contract.title === 'Promotion' ||
    (Boolean(contract.contractType) && contract.contractType.includes('promo')) ||
    contract.contractType === 'stay_pay_offer'
  );
}

/**
 * Strictly returns ONLY the tickets belonging to the given Market Manager.
 * If a Market Manager user is passed with no matching deals, returns [].
 * Non-MM users delegate to filterContractsForUser.
 */
export function getMMOwnContracts(
  contracts: ContractPromotionItem[],
  user: UserIdentity | null | undefined
): ContractPromotionItem[] {
  if (!user) return [];
  if (user.role === 'contracting') {
    if (!user.name) return [];
    return contracts.filter(
      (c) => c.contractingOwner === user.name || c.approachedBy === user.name
    );
  }
  return filterContractsForUser(contracts, user);
}

/**
 * Computes the 6-stage operational process breakdown for a single MM ticket.
 * Respects Supervision Approval gating:
 * - Inquiries in 'pending_supervision_approval' are shown calmly as internal sourcing review
 *   and do NOT trigger an MM clarification alarm before supervisor approval.
 * - Inquiries in 'pending_mm_response' WITH supervision approval surface clearly as action needed.
 */
export function getTicketProcessSummary(contract: ContractPromotionItem): TicketProcessSummary {
  const dealCategory: 'Contract' | 'Promotion' = isPromotionContract(contract)
    ? 'Promotion'
    : 'Contract';

  const deCompleted = getCompletedTasksCount(contract.dataEntry);
  const deTotal = 6;

  const qc = contract.qcAudit;
  const qcChecks = [
    qc.ratesAccurate,
    qc.allotmentAndCutoffVerified,
    qc.cancellationPenaltiesChecked,
    qc.blackoutAndValidityDatesConfirmed,
    qc.backOfficeReferenceMatch,
  ];
  const qcPassedCount = qcChecks.filter(Boolean).length;
  const qcTotalChecks = 5;

  const inquiries = contract.inquiries || [];
  const approvedPendingMmInquiry = inquiries.find(
    (inq) => inq.status === 'pending_mm_response' && hasSupervisionReturnApproval(inq)
  );
  const pendingSupervisionReassign = inquiries.find(
    (inq) => inq.status === 'pending_supervision_reassign'
  );
  const pendingSupervisionApproval = inquiries.find(
    (inq) => inq.status === 'pending_supervision_approval'
  );

  const hasMMClarificationRequired = Boolean(approvedPendingMmInquiry);
  const hasPendingReassignment = Boolean(pendingSupervisionReassign);

  let currentStepIndex = 0;
  let currentStageLabel = 'Approached by Market Manager';
  let processDetailLabel = 'Ready for Sourcing Supervision handoff';
  let activeHandlerLabel = contract.contractingOwner || 'Market Manager';

  switch (contract.stage) {
    case 'contracting_approached':
      currentStepIndex = 0;
      currentStageLabel = '1. Approached';
      processDetailLabel = 'Submitted by MM — awaiting Sourcing Supervision intake';
      activeHandlerLabel = contract.assignedToSourcingBy || 'Yousef Ahmed / Karim Khamis';
      break;
    case 'assigned_to_sourcing':
      currentStepIndex = 1;
      currentStageLabel = '2. Assigned to Sourcing';
      processDetailLabel = `Assigned by ${contract.assignedToSourcingBy || 'Sourcing Supervision'} for L1 loading`;
      activeHandlerLabel = contract.sourcingDataEntryAgent || contract.assignedSourcingAgent || 'Data Entry Queue';
      break;
    case 'sourcing_data_entry':
      currentStepIndex = 2;
      currentStageLabel = '3. Data Entry Loading (L1)';
      processDetailLabel = `Back-office loading in progress (${deCompleted}/${deTotal} tasks completed)`;
      activeHandlerLabel = contract.sourcingDataEntryAgent || 'Data Entry Desk';
      break;
    case 'assigned_to_qc':
      currentStepIndex = 3;
      currentStageLabel = '4. Assigned to QC';
      processDetailLabel = 'L1 loading completed — queued for Level 2 QC Audit';
      activeHandlerLabel = contract.sourcingQcAgent || 'QC Queue';
      break;
    case 'sourcing_qc':
      currentStepIndex = 4;
      currentStageLabel = '5. Quality Control Audit (L2)';
      processDetailLabel = `Level 2 verification (${qcPassedCount}/${qcTotalChecks} audit checks passed)`;
      activeHandlerLabel = contract.sourcingQcAgent || 'Quality Control Desk';
      break;
    case 'revision_needed':
      currentStepIndex = 2;
      currentStageLabel = 'Rework in Data Entry (L1)';
      processDetailLabel =
        contract.qcAudit?.qcFeedbackNotes ||
        'Flagged during QC audit — back with Sourcing Data Entry for correction';
      activeHandlerLabel = contract.sourcingDataEntryAgent || 'Data Entry Specialist';
      break;
    case 'missing_points':
      currentStepIndex = 2;
      if (hasMMClarificationRequired) {
        currentStageLabel = 'Returned to MM (Clarification Needed)';
        processDetailLabel = `Approved by ${
          approvedPendingMmInquiry?.supervisionApprovedBy || 'Sourcing Supervision'
        } — please reply with missing commercial points`;
        activeHandlerLabel = `${contract.contractingOwner} (Action Required)`;
      } else if (hasPendingReassignment) {
        currentStageLabel = 'MM Feedback Submitted';
        processDetailLabel = 'Awaiting Sourcing Supervision reassignment back to DE/QC';
        activeHandlerLabel = 'Yousef Ahmed / Karim Khamis';
      } else {
        currentStageLabel = 'Internal Sourcing Review';
        processDetailLabel = 'Under Sourcing Supervision verification';
        activeHandlerLabel = 'Sourcing Supervision Desk';
      }
      break;
    case 'live_on_platform':
      currentStepIndex = 5;
      currentStageLabel = '6. Set LIVE on Platform';
      processDetailLabel = contract.setLiveDate
        ? `Bookable on Extranet since ${contract.setLiveDate}`
        : 'Approved by QC & active on booking platform';
      activeHandlerLabel = contract.qcAudit?.qcAgent || contract.sourcingQcAgent || 'Extranet Live';
      break;
  }

  // Override process labels cleanly when a supervision-approved MM return inquiry is active
  if (hasMMClarificationRequired) {
    currentStageLabel = 'Returned to MM — Clarification Needed';
    processDetailLabel = `Supervision approved by ${
      approvedPendingMmInquiry?.supervisionApprovedBy || 'Sourcing Supervision'
    } · Awaiting your clarification`;
    activeHandlerLabel = `${contract.contractingOwner} (Reply Required)`;
  } else if (hasPendingReassignment) {
    processDetailLabel = 'Your clarification was received — pending Sourcing Supervision reassignment';
    activeHandlerLabel = 'Sourcing Supervision (Reassigning)';
  } else if (pendingSupervisionApproval && contract.stage !== 'live_on_platform') {
    processDetailLabel = `${processDetailLabel} · Internal supervision check active`;
  }

  const steps: TicketProcessStep[] = PROCESS_STAGE_DEFINITIONS.map((def, idx) => {
    let status: TicketStepStatus = 'upcoming';
    if (contract.stage === 'live_on_platform') {
      status = 'completed';
    } else if (idx < currentStepIndex) {
      status = 'completed';
    } else if (idx === currentStepIndex) {
      status =
        hasMMClarificationRequired || contract.stage === 'revision_needed'
          ? 'attention'
          : 'current';
    }
    return {
      ...def,
      status,
    };
  });

  const progressPercent =
    contract.stage === 'live_on_platform'
      ? 100
      : Math.round(((currentStepIndex + 1) / PROCESS_STAGE_DEFINITIONS.length) * 100);

  return {
    dealCategory,
    currentStageLabel,
    processDetailLabel,
    activeHandlerLabel,
    currentStepIndex,
    progressPercent,
    dataEntryCompletedTasks: deCompleted,
    dataEntryTotalTasks: deTotal,
    qcPassedCount,
    qcTotalChecks,
    hasMMClarificationRequired,
    clarificationMissingPoints: approvedPendingMmInquiry?.missingPoints || [],
    clarificationNotes: approvedPendingMmInquiry?.inquiryNotes,
    clarificationApprovedBy: approvedPendingMmInquiry?.supervisionApprovedBy,
    hasPendingReassignment,
    steps,
  };
}

export function computeMMDashboardStats(
  ownContracts: ContractPromotionItem[],
  mmMember?: Pick<TeamMember, 'monthlyTarget'> | null
): MMDashboardStats {
  let contractsCount = 0;
  let promotionsCount = 0;
  let approachedCount = 0;
  let inSourcingCount = 0;
  let inQcCount = 0;
  let liveCount = 0;
  let actionRequiredCount = 0;

  for (const contract of ownContracts) {
    if (isPromotionContract(contract)) {
      promotionsCount++;
    } else {
      contractsCount++;
    }

    if (contract.stage === 'contracting_approached') {
      approachedCount++;
    } else if (
      contract.stage === 'assigned_to_sourcing' ||
      contract.stage === 'sourcing_data_entry' ||
      contract.stage === 'revision_needed'
    ) {
      inSourcingCount++;
    } else if (contract.stage === 'assigned_to_qc' || contract.stage === 'sourcing_qc') {
      inQcCount++;
    } else if (contract.stage === 'live_on_platform') {
      liveCount++;
    }

    const hasApprovedReturn = (contract.inquiries || []).some(
      (inq) => inq.status === 'pending_mm_response' && hasSupervisionReturnApproval(inq)
    );
    if (hasApprovedReturn) {
      actionRequiredCount++;
    }
  }

  const totalOwnDeals = ownContracts.length;
  const monthlyTarget = mmMember?.monthlyTarget || 6;
  const quotaProgressPercent =
    monthlyTarget > 0 ? Math.min(100, Math.round((totalOwnDeals / monthlyTarget) * 100)) : 0;

  return {
    totalOwnDeals,
    contractsCount,
    promotionsCount,
    approachedCount,
    inSourcingCount,
    inQcCount,
    liveCount,
    actionRequiredCount,
    monthlyTarget,
    quotaProgressPercent,
  };
}

export function filterMMDashboardTickets(
  ownContracts: ContractPromotionItem[],
  options: {
    dealTypeFilter?: MMDealTypeFilter;
    stageBucketFilter?: MMStageBucketFilter;
    searchQuery?: string;
  }
): ContractPromotionItem[] {
  const { dealTypeFilter = 'all', stageBucketFilter = 'all', searchQuery = '' } = options;
  const q = searchQuery.trim().toLowerCase();

  return ownContracts.filter((contract) => {
    if (dealTypeFilter === 'contract' && isPromotionContract(contract)) return false;
    if (dealTypeFilter === 'promotion' && !isPromotionContract(contract)) return false;

    if (stageBucketFilter === 'in_sourcing') {
      const isSourcing =
        contract.stage === 'contracting_approached' ||
        contract.stage === 'assigned_to_sourcing' ||
        contract.stage === 'sourcing_data_entry' ||
        contract.stage === 'revision_needed';
      if (!isSourcing) return false;
    } else if (stageBucketFilter === 'in_qc') {
      if (contract.stage !== 'assigned_to_qc' && contract.stage !== 'sourcing_qc') return false;
    } else if (stageBucketFilter === 'live') {
      if (contract.stage !== 'live_on_platform') return false;
    } else if (stageBucketFilter === 'action_needed') {
      const needsMmReply = (contract.inquiries || []).some(
        (inq) => inq.status === 'pending_mm_response' && hasSupervisionReturnApproval(inq)
      );
      if (!needsMmReply) return false;
    }

    if (q) {
      const haystack = [
        contract.id,
        contract.backOfficeCode,
        contract.hotelName,
        contract.title,
        contract.destinationCountry,
        contract.destinationCity,
        contract.contractingOwner,
        contract.approachedBy,
        contract.currency,
        contract.sourcingDataEntryAgent,
        contract.sourcingQcAgent,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}
