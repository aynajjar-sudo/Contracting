import type { ContractPromotionItem } from '../types/crm.ts';
import type { ContractingTrackerRow } from '../data/contractingTrackerOctober2026.ts';

/**
 * Maps a contract/promotion item approached by a Market Manager
 * into an official Contracting Tracker row format.
 */
export function mapContractToTrackerRow(
  contract: ContractPromotionItem,
  count: number
): ContractingTrackerRow {
  // Determine commercial contract type for the tracker
  const isPromo =
    contract.title === 'Promotion' ||
    contract.contractType.includes('promo') ||
    contract.contractType === 'stay_pay_offer';
  
  const isRenewal =
    contract.contractType === 'seasonal_renewal' ||
    contract.contractType === 'rate_amendment';

  const contractType: 'Promotion' | 'New' | 'Renewal' = isPromo
    ? 'Promotion'
    : isRenewal
    ? 'Renewal'
    : 'New';

  // Format dates as M/D/YYYY (e.g. 10/18/2026) matching tracker convention
  const formatDateString = (dateStr?: string): string => {
    if (!dateStr) {
      const now = new Date();
      return `${now.getMonth() + 1}/${now.getDate()}/${now.getFullYear()}`;
    }
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const year = parts[0];
        const month = parseInt(parts[1], 10);
        const day = parseInt(parts[2], 10);
        return `${month}/${day}/${year}`;
      }
    } catch {
      // fallback
    }
    return dateStr;
  };

  const receivedDate = formatDateString(contract.approachedDate || contract.lastUpdatedDate);
  const sentToLoadingTeamDate = formatDateString(
    contract.assignedToSourcingDate || contract.approachedDate || contract.lastUpdatedDate
  );

  // Contractor notes
  const isLive = contract.stage === 'live_on_platform';
  const liveNote = isLive 
    ? `SET LIVE on Booking Platform${contract.backOfficeCode ? ` (${contract.backOfficeCode})` : ''} • Till ${contract.validTo}` 
    : (contract.validFrom && contract.validTo ? `Till ${contract.validTo}` : 'Sent to sourcing team for loading');

  const notes =
    contract.notes 
      ? `${isLive ? '🟢 LIVE: ' : ''}${contract.notes}${contract.backOfficeCode ? ` [${contract.backOfficeCode}]` : ''}`
      : (contract.mmChecklist?.durationSeasonalityNotes || liveNote);

  const contractorName = contract.approachedBy || contract.contractingOwner || 'Unassigned';

  return {
    count,
    contractorName,
    hotelName: contract.hotelName,
    country: contract.destinationCountry,
    contractType,
    contractorNotes: notes,
    receivedDate,
    sentToLoadingTeamDate,
    sourceContractId: contract.id,
    isLiveApproached: true,
  };
}

/**
 * Combines baseline official October 2026 tracker records with
 * real-time approached deals sent by Market Managers to the sourcing team.
 * When a hotel contract or promotion is set live, it appears directly in the tracker.
 */
export function buildMergedContractingTracker(
  baseRows: ContractingTrackerRow[],
  contracts: ContractPromotionItem[],
  customRows: ContractingTrackerRow[] = []
): ContractingTrackerRow[] {
  // Extract all approached deals sent to sourcing or set live on platform
  const approachedContracts = contracts.filter((c) => {
    return (
      c.stage === 'live_on_platform' ||
      c.stage === 'contracting_approached' ||
      c.stage === 'assigned_to_sourcing' ||
      c.stage === 'sourcing_data_entry' ||
      c.stage === 'sourcing_qc' ||
      Boolean(c.approachedBy) ||
      Boolean(c.assignedToSourcingBy)
    );
  });

  // Convert CRM contracts into tracker rows (avoiding duplicates if sourceContractId exists)
  const existingSourceIds = new Set(
    [...baseRows, ...customRows]
      .map((r) => r.sourceContractId)
      .filter(Boolean)
  );

  const newRowsFromCRM: ContractingTrackerRow[] = [];
  approachedContracts.forEach((contract) => {
    if (!existingSourceIds.has(contract.id)) {
      newRowsFromCRM.push(mapContractToTrackerRow(contract, 0));
    }
  });

  // Merge order: Newly approached deals & custom rows at the top, followed by baseline historical records
  const allMerged = [...newRowsFromCRM, ...customRows, ...baseRows];

  // Renumber sequentially so counts remain continuous, pristine, and deterministic
  return allMerged.map((row, index) => ({
    ...row,
    count: index + 1,
  }));
}

/**
 * Filters Contracting Tracker rows by current user role:
 * - Head of Contracting, Sourcing Supervision, and Manager see ALL tracker rows.
 * - Market Managers ('contracting') see ONLY their own contractor rows.
 * - Non-supervisory sourcing specialists (DE / QC / Stop-Sell Duty) see [].
 */
export function getVisibleTrackerRowsForUser<T extends { contractorName?: string }>(
  rows: T[],
  user: { name?: string; role?: string } | null | undefined
): T[] {
  if (!user || !Array.isArray(rows)) return [];
  const role = user.role || '';
  const uName = (user.name || '').trim().toLowerCase();
  const isExecutiveOrSupervision =
    role === 'head_of_contracting' ||
    role === 'sourcing_leadership' ||
    role === 'manager' ||
    uName === 'amer alnajjar' ||
    uName === 'youssef ahmed' ||
    uName === 'yousef ahmed' ||
    uName === 'karim khamis';

  if (isExecutiveOrSupervision) {
    return rows;
  }

  if (role === 'contracting') {
    if (!uName) return [];
    return rows.filter(
      (r) => (r.contractorName || '').trim().toLowerCase() === uName
    );
  }

  return [];
}

