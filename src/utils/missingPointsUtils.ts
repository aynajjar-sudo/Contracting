import type { ContractPromotionItem, MissingPointInquiry, TeamMember } from '../types/crm.ts';
import { canSourcingStaffViewContract, isSourcingSupervisor } from './sourcingAccess.ts';

/**
 * Returns the active (unresolved) missing-point inquiry on a contract, if any,
 * falling back to the most recent inquiry if present.
 */
export function getActiveMissingPointInquiry(
  contract: Pick<ContractPromotionItem, 'inquiries'>
): MissingPointInquiry | undefined {
  const inquiries = contract.inquiries || [];
  if (inquiries.length === 0) return undefined;

  const active = inquiries.find(
    (inq) =>
      inq.status === 'pending_supervision_approval' ||
      inq.status === 'pending_mm_response' ||
      inq.status === 'pending_supervision_reassign'
  );
  return active || inquiries[0];
}

/**
 * Determines whether a contract has an active Missing Points workflow
 * managed in the Supervision Pool (awaiting Sourcing Supervision approval before
 * returning to the Market Manager, awaiting MM response, or awaiting reassignment).
 */
export function isContractInMissingPoints(
  contract: Pick<ContractPromotionItem, 'stage' | 'inquiries' | 'qcAudit'>
): boolean {
  if (contract.stage === 'live_on_platform') {
    return false;
  }

  const inquiries = contract.inquiries || [];
  const hasActiveMissingPointInquiry = inquiries.some(
    (inq) =>
      inq.status === 'pending_supervision_approval' ||
      inq.status === 'pending_mm_response' ||
      inq.status === 'pending_supervision_reassign'
  );
  if (hasActiveMissingPointInquiry) {
    return true;
  }

  if (contract.stage === 'missing_points') {
    return true;
  }

  if (
    contract.stage === 'revision_needed' &&
    contract.qcAudit?.qcStatus === 'returned_to_market_manager'
  ) {
    return true;
  }

  return false;
}

/**
 * Verifies that Sourcing Supervision explicitly approved a ticket return
 * before it can enter Assigned Back to MM or alarm a Market Manager.
 */
export function hasSupervisionReturnApproval(
  inquiry: Pick<MissingPointInquiry, 'supervisionApprovedBy'> | undefined
): boolean {
  return Boolean(inquiry?.supervisionApprovedBy?.trim());
}

/**
 * Normalizes any legacy or unapproved 'pending_mm_response' inquiries (missing
 * supervisionApprovedBy) back to 'pending_supervision_approval' so no returned
 * ticket can bypass Sourcing Supervision approval.
 */
export function normalizeContractsSupervisionGate(
  contracts: ContractPromotionItem[]
): ContractPromotionItem[] {
  return contracts.map((contract) => {
    if (contract.stage === 'live_on_platform' || !contract.inquiries?.length) {
      return contract;
    }

    let changed = false;
    const normalizedInquiries = contract.inquiries.map((inq) => {
      if (inq.status === 'pending_mm_response' && !hasSupervisionReturnApproval(inq)) {
        changed = true;
        return {
          ...inq,
          status: 'pending_supervision_approval' as const,
        };
      }
      return inq;
    });

    if (!changed) return contract;

    return {
      ...contract,
      inquiries: normalizedInquiries,
      qcAudit:
        contract.qcAudit?.qcStatus === 'returned_to_market_manager'
          ? { ...contract.qcAudit, qcStatus: 'pending' as const }
          : contract.qcAudit,
    };
  });
}

/**
 * Returns true ONLY when a returned ticket has already been approved by Sourcing
 * Supervision (status === 'pending_mm_response' with supervisionApprovedBy) so the
 * Market Manager should be alarmed. Unapproved returns NEVER alert the MM.
 */
export function isContractAlertingMarketManager(
  contract: Pick<ContractPromotionItem, 'stage' | 'inquiries' | 'contractingOwner'>,
  marketManagerName?: string
): boolean {
  if (contract.stage === 'live_on_platform') return false;
  if (marketManagerName && contract.contractingOwner !== marketManagerName) return false;
  const active = getActiveMissingPointInquiry(contract);
  return Boolean(
    active &&
      active.status === 'pending_mm_response' &&
      hasSupervisionReturnApproval(active)
  );
}

export const RETURN_DECISION_SUPERVISORS = ['Youssef Ahmed', 'Karim Khamis'] as const;
export type ReturnDecisionSupervisor = (typeof RETURN_DECISION_SUPERVISORS)[number];

/**
 * Returns the default Sourcing Supervision decision-maker for ticket return
 * approvals/rejections: Karim Khamis when logged in as Karim, otherwise Youssef Ahmed.
 */
export function getDefaultReturnDecisionSupervisor(
  userName?: string | null
): ReturnDecisionSupervisor {
  const normalized = (userName || '').trim().toLowerCase();
  if (normalized.includes('karim')) {
    return 'Karim Khamis';
  }
  return 'Youssef Ahmed';
}

/**
 * Normalizes any selected or logged-in supervisor name strictly to one of the two
 * Sourcing Supervision return decision-makers: Youssef Ahmed or Karim Khamis.
 */
export function resolveReturnDecisionSupervisor(
  selectedName?: string | null,
  fallbackUserName?: string | null
): ReturnDecisionSupervisor {
  const normalized = (selectedName || '').trim().toLowerCase();
  if (normalized.includes('karim')) {
    return 'Karim Khamis';
  }
  if (normalized.includes('youssef') || normalized.includes('yousef')) {
    return 'Youssef Ahmed';
  }
  return getDefaultReturnDecisionSupervisor(fallbackUserName);
}

/**
 * Formats an explicit audit label ("Approved by <name>" or "Rejected by <name>")
 * for a returned ticket inquiry.
 */
export function formatSupervisionDecisionLabel(
  inquiry: Pick<MissingPointInquiry, 'status' | 'supervisionApprovedBy' | 'supervisionRejectedBy'>
): string | null {
  if (inquiry.status === 'supervision_rejected' || inquiry.supervisionRejectedBy) {
    const actor = inquiry.supervisionRejectedBy?.trim()
      ? resolveReturnDecisionSupervisor(inquiry.supervisionRejectedBy)
      : 'Youssef Ahmed';
    return `Rejected by ${actor}`;
  }
  if (inquiry.supervisionApprovedBy?.trim()) {
    return `Approved by ${resolveReturnDecisionSupervisor(inquiry.supervisionApprovedBy)}`;
  }
  return null;
}

export interface SupervisionMissingPointItem {
  contract: ContractPromotionItem;
  inquiry: MissingPointInquiry;
}

/**
 * Returns active Missing Points items grouped and ordered for the
 * Direct Supervision Pool:
 * 1. pendingApproval: Flagged by DE/QC (or lacking supervisionApprovedBy) and awaiting Sourcing Supervision approval BEFORE assignment back to MM.
 * 2. pendingReassign: MM responded and awaiting Sourcing Supervision reassignment to a specialist.
 * 3. awaitingMmResponse: Explicitly approved by Sourcing Supervision (supervisionApprovedBy present) and assigned back to MM.
 * 4. rejectedReturns: Explicitly rejected by Sourcing Supervision (supervisionRejectedBy present) and kept in Sourcing.
 */
export function getMissingPointsQueueForSupervisionPool(contracts: ContractPromotionItem[]): {
  pendingApproval: SupervisionMissingPointItem[];
  pendingReassign: SupervisionMissingPointItem[];
  awaitingMmResponse: SupervisionMissingPointItem[];
  rejectedReturns: SupervisionMissingPointItem[];
  totalActiveCount: number;
} {
  const pendingApproval: SupervisionMissingPointItem[] = [];
  const pendingReassign: SupervisionMissingPointItem[] = [];
  const awaitingMmResponse: SupervisionMissingPointItem[] = [];
  const rejectedReturns: SupervisionMissingPointItem[] = [];

  for (const contract of contracts) {
    if (contract.stage === 'live_on_platform') continue;
    for (const inquiry of contract.inquiries || []) {
      if (
        inquiry.status === 'pending_supervision_approval' ||
        (inquiry.status === 'pending_mm_response' && !hasSupervisionReturnApproval(inquiry))
      ) {
        pendingApproval.push({ contract, inquiry });
      } else if (inquiry.status === 'pending_supervision_reassign') {
        pendingReassign.push({ contract, inquiry });
      } else if (
        inquiry.status === 'pending_mm_response' &&
        hasSupervisionReturnApproval(inquiry)
      ) {
        awaitingMmResponse.push({ contract, inquiry });
      } else if (inquiry.status === 'supervision_rejected') {
        rejectedReturns.push({ contract, inquiry });
      }
    }
  }

  return {
    pendingApproval,
    pendingReassign,
    awaitingMmResponse,
    rejectedReturns,
    totalActiveCount: pendingApproval.length + pendingReassign.length + awaitingMmResponse.length,
  };
}

/**
 * Role-isolated view for the Sourcing Team's "Return to MM" tab ("tape").
 * - Data Entry / QC specialists only see their own assigned sourcing tickets and returns.
 * - Sourcing Supervisors see all active sourcing tickets and return requests.
 * - Every unapproved return ALWAYS resides in `pendingApproval` until Sourcing Supervision approves.
 */
export function getSourcingReturnTabQueues(
  contracts: ContractPromotionItem[],
  currentUser?: Pick<TeamMember, 'role' | 'name'> | null
): {
  eligibleTicketsToReturn: ContractPromotionItem[];
  pendingApproval: SupervisionMissingPointItem[];
  pendingReassign: SupervisionMissingPointItem[];
  awaitingMmResponse: SupervisionMissingPointItem[];
  rejectedReturns: SupervisionMissingPointItem[];
} {
  const isSupervisor = isSourcingSupervisor(currentUser);
  const visibleContracts = isSupervisor
    ? contracts
    : contracts.filter((c) => canSourcingStaffViewContract(c, currentUser));

  const sourcingReturnEligibleStages = new Set([
    'assigned_to_sourcing',
    'sourcing_data_entry',
    'revision_needed',
    'assigned_to_qc',
    'sourcing_qc',
  ]);

  const eligibleTicketsToReturn = visibleContracts.filter((c) =>
    sourcingReturnEligibleStages.has(c.stage)
  );

  const grouped = getMissingPointsQueueForSupervisionPool(visibleContracts);

  return {
    eligibleTicketsToReturn,
    pendingApproval: grouped.pendingApproval,
    pendingReassign: grouped.pendingReassign,
    awaitingMmResponse: grouped.awaitingMmResponse,
    rejectedReturns: grouped.rejectedReturns,
  };
}

/**
 * Returns the active inquiry on a contract that has been explicitly approved by
 * Sourcing Supervision and is awaiting Market Manager clarification.
 */
export function getActiveSupervisionApprovedInquiry(
  contract: Pick<ContractPromotionItem, 'stage' | 'inquiries'>
): MissingPointInquiry | undefined {
  if (contract.stage === 'live_on_platform') return undefined;
  return (contract.inquiries || []).find(
    (inq) => inq.status === 'pending_mm_response' && hasSupervisionReturnApproval(inq)
  );
}

/**
 * Computes active Market Manager returned-ticket alerts ONLY for returns that
 * have explicit Sourcing Supervision approval:
 * - Contracting Market Managers see their own assigned returned tickets (Action Required).
 * - Sourcing Leadership (sourcing_leadership) retains operational return oversight.
 * - Head of Contracting (head_of_contracting) and Sourcing specialists (DE/QC) do NOT
 *   receive Market Manager "Action Required" alerts.
 */
export function getMarketManagerAlerts(
  contracts: ContractPromotionItem[],
  currentUser?: Pick<TeamMember, 'role' | 'name'> | null
): SupervisionMissingPointItem[] {
  if (!currentUser) return [];
  const isMarketManager = currentUser.role === 'contracting';
  const isSourcingLeadership = currentUser.role === 'sourcing_leadership';

  if (!isMarketManager && !isSourcingLeadership) {
    return [];
  }

  const alerts: SupervisionMissingPointItem[] = [];
  for (const contract of contracts) {
    if (isMarketManager && contract.contractingOwner !== currentUser.name) {
      continue;
    }
    const approvedInquiry = getActiveSupervisionApprovedInquiry(contract);
    if (approvedInquiry) {
      alerts.push({ contract, inquiry: approvedInquiry });
    }
  }
  return alerts;
}
