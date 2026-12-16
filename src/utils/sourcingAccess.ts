import { ContractPromotionItem } from '../types/crm';

export interface UserIdentity {
  name: string;
  role: string;
}

/**
 * Determines whether a user has Sourcing Supervision authority.
 * Sourcing supervision includes:
 * - Amer Alnajjar (Head of Contracting / Director)
 * - Yousef Ahmed (Assistant Manager - Sourcing Operations)
 * - Karim Khamis (Supervisor - Sourcing Task Distribution)
 * - Users with role 'head_of_contracting', 'sourcing_leadership', or 'manager'
 */
export function isSourcingSupervisor(user: UserIdentity | null | undefined): boolean {
  if (!user) return false;
  if (
    user.role === 'head_of_contracting' ||
    user.role === 'sourcing_leadership' ||
    user.role === 'manager'
  ) {
    return true;
  }
  const supervisorNames = ['Amer Alnajjar', 'Youssef Ahmed', 'Yousef Ahmed', 'Karim Khamis'];
  return supervisorNames.includes(user.name);
}

/**
 * Determines whether a user is a non-supervisory sourcing team member
 * (e.g., Level 1 Data Entry, Level 2 QC, or Stop Sell Duty).
 */
export function isSourcingSpecialist(user: UserIdentity | null | undefined): boolean {
  if (!user) return false;
  if (isSourcingSupervisor(user)) return false;
  return (
    user.role === 'sourcing_data_entry' ||
    user.role === 'sourcing_qc' ||
    user.role === 'stop_sell_duty'
  );
}

/**
 * Enforces strict ticket visibility and isolation rules:
 * - Sourcing Supervision (Amer, Yousef, Karim): can see ALL tickets.
 * - Sourcing Data Entry Specialist: can ONLY see tickets assigned to them
 *   (sourcingDataEntryAgent === user.name or assignedSourcingAgent === user.name).
 *   They cannot see their colleagues' tickets.
 * - Sourcing QC Specialist: can ONLY see tickets assigned to them for QC
 *   (sourcingQcAgent === user.name).
 *   They cannot see their colleagues' QC tickets.
 * - Stop Sell Duty: only sees stop-sell duties / tickets assigned to them.
 * - Market Managers (role 'contracting'): see deals they approached / own.
 */
export function canSourcingStaffViewContract(
  contract: ContractPromotionItem,
  user: UserIdentity | null | undefined
): boolean {
  if (!user) return true;

  // Sourcing Supervision sees all tickets without restriction
  if (isSourcingSupervisor(user)) {
    return true;
  }

  // Sourcing Level 1 Data Entry Specialist isolation
  if (user.role === 'sourcing_data_entry') {
    return (
      contract.sourcingDataEntryAgent === user.name ||
      contract.assignedSourcingAgent === user.name
    );
  }

  // Sourcing Level 2 QC Specialist isolation
  if (user.role === 'sourcing_qc') {
    return contract.sourcingQcAgent === user.name;
  }

  // Stop sell duty
  if (user.role === 'stop_sell_duty') {
    return (
      contract.sourcingDataEntryAgent === user.name ||
      contract.sourcingQcAgent === user.name
    );
  }

  // Market Managers
  if (user.role === 'contracting') {
    const uName = (user.name || '').trim().toLowerCase();
    if (!uName) return false;
    return (
      (contract.contractingOwner || '').trim().toLowerCase() === uName ||
      (contract.approachedBy || '').trim().toLowerCase() === uName
    );
  }

  return true;
}

/**
 * Filters a list of contracts based on the current user's role and identity.
 */
export function filterContractsForUser(
  contracts: ContractPromotionItem[],
  user: UserIdentity | null | undefined
): ContractPromotionItem[] {
  if (!user || isSourcingSupervisor(user)) {
    return contracts;
  }
  return contracts.filter((contract) => canSourcingStaffViewContract(contract, user));
}
