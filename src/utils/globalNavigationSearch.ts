import type { ContractPromotionItem, HotelAccount } from '../types/crm.ts';
import { resolveHotelPortfolioStatus, type PortfolioHotelStatus } from './hotelStatus.ts';
import {
  canAccessHotelsTab,
  getVisibleHotelsForUser,
  matchesContractHeaderSearch,
  type PermissionUser,
} from './rolePermissions.ts';
import { canSourcingStaffViewContract } from './sourcingAccess.ts';

export interface HotelSearchResult extends HotelAccount {
  portfolioStatus: PortfolioHotelStatus;
}

export interface NavigationSearchResults {
  query: string;
  contracts: ContractPromotionItem[];
  hotels: HotelSearchResult[];
  totalCount: number;
}

export function matchesHotelNavigationSearch(
  hotel: HotelAccount,
  query: string
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  const contactMatch =
    Array.isArray(hotel.contacts) &&
    hotel.contacts.some(
      (c) =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
    );

  return (
    (hotel.name || '').toLowerCase().includes(q) ||
    (hotel.id || '').toLowerCase().includes(q) ||
    (hotel.hotelCode || '').toLowerCase().includes(q) ||
    (hotel.countryCode || '').toLowerCase().includes(q) ||
    (hotel.country || '').toLowerCase().includes(q) ||
    (hotel.city || '').toLowerCase().includes(q) ||
    (hotel.chain || '').toLowerCase().includes(q) ||
    (hotel.managedBy || '').toLowerCase().includes(q) ||
    (hotel.recommendedMarketManager || '').toLowerCase().includes(q) ||
    contactMatch
  );
}

export function matchesContractNavigationSearch(
  contract: ContractPromotionItem,
  query: string
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  return (
    matchesContractHeaderSearch(contract, q) ||
    (contract.sourcingDataEntryAgent || '').toLowerCase().includes(q) ||
    (contract.sourcingQcAgent || '').toLowerCase().includes(q)
  );
}

export function searchNavigationItems(
  query: string,
  params: {
    contracts: ContractPromotionItem[];
    hotels: HotelAccount[];
    currentUser: PermissionUser | null | undefined;
    maxContracts?: number;
    maxHotels?: number;
  }
): NavigationSearchResults {
  const trimmed = query.trim();
  if (!trimmed) {
    return {
      query: '',
      contracts: [],
      hotels: [],
      totalCount: 0,
    };
  }

  const maxContracts = params.maxContracts ?? 6;
  const maxHotels = params.maxHotels ?? 6;

  const matchedContracts = params.contracts
    .filter((c) => canSourcingStaffViewContract(c, params.currentUser))
    .filter((c) => matchesContractNavigationSearch(c, trimmed));

  const includeHotels = canAccessHotelsTab(params.currentUser);
  const matchedHotels: HotelSearchResult[] = includeHotels
    ? getVisibleHotelsForUser(params.hotels, params.currentUser)
        .filter((h) => matchesHotelNavigationSearch(h, trimmed))
        .map((h) => ({
          ...h,
          portfolioStatus: resolveHotelPortfolioStatus(h, params.contracts),
        }))
    : [];

  return {
    query: trimmed,
    contracts: matchedContracts.slice(0, maxContracts),
    hotels: matchedHotels.slice(0, maxHotels),
    totalCount: matchedContracts.length + matchedHotels.length,
  };
}
