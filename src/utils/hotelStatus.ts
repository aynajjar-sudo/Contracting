import type { ContractPromotionItem, HotelAccount } from '../types/crm.ts';

export type PortfolioHotelStatus = 'Active' | 'Inactive' | 'Under Loading';

export const PORTFOLIO_HOTEL_STATUS_OPTIONS: readonly PortfolioHotelStatus[] = [
  'Active',
  'Inactive',
  'Under Loading',
] as const;

export const EDITABLE_HOTEL_STATUS_OPTIONS: readonly PortfolioHotelStatus[] = [
  'Active',
  'Inactive',
  'Under Loading',
] as const;

/**
 * Pipeline stages representing an open ticket currently with the Sourcing Team
 * (Level 1 Data Entry, Level 2 Quality Control, or returned/pending resolution).
 */
export const OPEN_SOURCING_TICKET_STAGES: ReadonlySet<string> = new Set([
  'assigned_to_sourcing',
  'sourcing_data_entry',
  'assigned_to_qc',
  'sourcing_qc',
  'revision_needed',
  'missing_points',
]);

/**
 * Normalizes stored/legacy hotel status values into the two persisted base states:
 * 'Active' (merges 'Active', 'Live', and stale 'Under Loading' without open tickets)
 * or 'Inactive'.
 */
export function normalizeBaseHotelStatus(rawStatus?: string): 'Active' | 'Inactive' {
  const normalized = (rawStatus || '').trim().toLowerCase();
  if (normalized === 'inactive') {
    return 'Inactive';
  }
  return 'Active';
}

/**
 * Normalizes a portfolio status string into one of the 3 official portfolio states:
 * 'Active', 'Inactive', or 'Under Loading'.
 */
export function normalizePortfolioHotelStatus(rawStatus?: string): PortfolioHotelStatus {
  const normalized = (rawStatus || '').trim().toLowerCase();
  if (normalized === 'inactive') {
    return 'Inactive';
  }
  if (normalized === 'under loading') {
    return 'Under Loading';
  }
  return 'Active';
}

/**
 * Returns true when a contract/promotion ticket matches the given hotel
 * (by hotelId or normalized hotel name) and is still open with the sourcing team.
 */
export function isOpenSourcingTicketForHotel(
  contract: Pick<ContractPromotionItem, 'hotelId' | 'hotelName' | 'stage'>,
  hotel: Pick<HotelAccount, 'id' | 'name'>
): boolean {
  if (!OPEN_SOURCING_TICKET_STAGES.has(contract.stage)) {
    return false;
  }
  if (contract.hotelId && hotel.id && contract.hotelId === hotel.id) {
    return true;
  }
  const cName = (contract.hotelName || '').trim().toLowerCase();
  const hName = (hotel.name || '').trim().toLowerCase();
  return Boolean(cName && hName && cName === hName);
}

/**
 * Returns all open sourcing tickets for a given hotel.
 */
export function getOpenSourcingTicketsForHotel<
  T extends Pick<ContractPromotionItem, 'id' | 'title' | 'hotelId' | 'hotelName' | 'stage'>
>(hotel: Pick<HotelAccount, 'id' | 'name'>, contracts: T[]): T[] {
  if (!Array.isArray(contracts) || contracts.length === 0) return [];
  return contracts.filter((c) => isOpenSourcingTicketForHotel(c, hotel));
}

/**
 * Returns true if the hotel currently has at least one open ticket with the sourcing team.
 */
export function hasOpenSourcingTicket(
  hotel: Pick<HotelAccount, 'id' | 'name'>,
  contracts: Pick<ContractPromotionItem, 'hotelId' | 'hotelName' | 'stage'>[]
): boolean {
  if (!Array.isArray(contracts) || contracts.length === 0) return false;
  return contracts.some((c) => isOpenSourcingTicketForHotel(c, hotel));
}

/**
 * Resolves the authoritative Contracted Properties Portfolio status for a hotel:
 * - Explicit supervisor override ('manualStatusOverride') when set via Quick Update or Edit.
 * - 'Inactive' if base status is Inactive.
 * - 'Under Loading' if there is an open ticket with the sourcing team for that hotel.
 * - 'Active' otherwise (including all active and live hotels).
 */
export function resolveHotelPortfolioStatus(
  hotel: Pick<HotelAccount, 'id' | 'name' | 'contractStatus' | 'manualStatusOverride'>,
  contracts: Pick<ContractPromotionItem, 'hotelId' | 'hotelName' | 'stage'>[]
): PortfolioHotelStatus {
  if (
    hotel.manualStatusOverride === 'Active' ||
    hotel.manualStatusOverride === 'Inactive' ||
    hotel.manualStatusOverride === 'Under Loading'
  ) {
    return hotel.manualStatusOverride;
  }
  const baseStatus = normalizeBaseHotelStatus(hotel.contractStatus);
  if (baseStatus === 'Inactive') {
    return 'Inactive';
  }
  if (hasOpenSourcingTicket(hotel, contracts)) {
    return 'Under Loading';
  }
  return 'Active';
}
