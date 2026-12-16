import type { ContractPromotionItem, HotelAccount } from '../types/crm.ts';

export type ExpiringSourceType = 'existing_property' | 'pipeline_contract';
export type ExpiryWindowDays = 30 | 60 | 90;

export interface ExpiringNoticeItem {
  id: string;
  sourceType: ExpiringSourceType;
  hotelId?: string;
  contractId?: string;
  hotelCode?: string;
  countryCode?: string;
  title: string;
  hotelName: string;
  city: string;
  country: string;
  contractTypeLabel: string;
  contractStatus?: string;
  contractingOwner: string;
  validFrom: string;
  validTo: string;
  currency: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  daysRemaining: number;
  isExpiredInCurrentMonth: boolean;
}

export interface BuildExpiringNoticesOptions {
  marketManagerName?: string;
  referenceDate?: Date;
  windowDays?: ExpiryWindowDays;
  includeExistingProperties?: boolean;
  includePipelineContracts?: boolean;
  includeInactive?: boolean;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

interface ParsedDateParts {
  year: number;
  month: number; // 0-indexed (0 = Jan, 11 = Dec)
  day: number;
  utcMs: number;
}

export function parseIsoDateParts(dateStr?: string): ParsedDateParts | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    if (month < 0 || month > 11 || day < 1 || day > 31) return null;
    const utcMs = Date.UTC(year, month, day);
    const check = new Date(utcMs);
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month ||
      check.getUTCDate() !== day
    ) {
      return null;
    }
    return { year, month, day, utcMs };
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  const year = parsed.getUTCFullYear();
  const month = parsed.getUTCMonth();
  const day = parsed.getUTCDate();
  return {
    year,
    month,
    day,
    utcMs: Date.UTC(year, month, day),
  };
}

function getReferenceDateParts(referenceDate: Date): ParsedDateParts {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const day = referenceDate.getDate();
  return {
    year,
    month,
    day,
    utcMs: Date.UTC(year, month, day),
  };
}

function isWithinExpiryWindow(
  expiry: ParsedDateParts,
  ref: ParsedDateParts,
  windowDays: ExpiryWindowDays
): { matches: boolean; daysRemaining: number; isExpiredInCurrentMonth: boolean } {
  const daysRemaining = Math.round((expiry.utcMs - ref.utcMs) / MS_PER_DAY);
  const isSameCalendarMonth = expiry.year === ref.year && expiry.month === ref.month;
  const isWithinUpcomingWindow = daysRemaining >= 0 && daysRemaining <= windowDays;

  return {
    matches: isSameCalendarMonth || isWithinUpcomingWindow,
    daysRemaining,
    isExpiredInCurrentMonth: isSameCalendarMonth && daysRemaining < 0,
  };
}

function normalizeHotelName(name?: string): string {
  return (name || '').trim().toLowerCase();
}

function formatContractTypeLabel(rawType?: string): string {
  if (!rawType) return 'Annual Contract';
  return rawType.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function buildExpiringRenewalNotices(
  contracts: ContractPromotionItem[],
  hotels: HotelAccount[],
  options: BuildExpiringNoticesOptions = {}
): ExpiringNoticeItem[] {
  const {
    marketManagerName,
    referenceDate = new Date(),
    windowDays = 30,
    includeExistingProperties = true,
    includePipelineContracts = true,
    includeInactive = false,
  } = options;

  const refParts = getReferenceDateParts(referenceDate);
  const normalizedMMFilter = marketManagerName?.trim().toLowerCase();

  const hotelById = new Map<string, HotelAccount>();
  const hotelByName = new Map<string, HotelAccount>();
  for (const hotel of hotels) {
    hotelById.set(hotel.id, hotel);
    const norm = normalizeHotelName(hotel.name);
    if (norm && !hotelByName.has(norm)) {
      hotelByName.set(norm, hotel);
    }
  }

  const results: ExpiringNoticeItem[] = [];
  const coveredPipelineKeys = new Set<string>();

  if (includePipelineContracts) {
    for (const contract of contracts) {
      const owner = (contract.contractingOwner || '').trim();
      if (normalizedMMFilter && owner.toLowerCase() !== normalizedMMFilter) {
        continue;
      }

      const expiry = parseIsoDateParts(contract.validTo);
      if (!expiry) continue;

      const windowCheck = isWithinExpiryWindow(expiry, refParts, windowDays);
      if (!windowCheck.matches) continue;

      const matchedHotel =
        hotelById.get(contract.hotelId) ||
        hotelByName.get(normalizeHotelName(contract.hotelName));

      if (contract.hotelId) {
        coveredPipelineKeys.add(`id::${contract.hotelId}::${contract.validTo}`);
      }
      if (matchedHotel) {
        coveredPipelineKeys.add(`id::${matchedHotel.id}::${contract.validTo}`);
      }
      const normName = normalizeHotelName(contract.hotelName);
      if (normName) {
        coveredPipelineKeys.add(`name::${normName}::${contract.validTo}`);
      }

      results.push({
        id: `contract:${contract.id}`,
        sourceType: 'pipeline_contract',
        hotelId: matchedHotel?.id || contract.hotelId,
        contractId: contract.id,
        hotelCode: matchedHotel?.hotelCode,
        countryCode: matchedHotel?.countryCode,
        title: contract.title || `${contract.hotelName} Contract`,
        hotelName: contract.hotelName,
        city: contract.destinationCity || matchedHotel?.city || '',
        country: contract.destinationCountry || matchedHotel?.country || '',
        contractTypeLabel: formatContractTypeLabel(contract.contractType),
        contractStatus: formatContractTypeLabel(contract.stage),
        contractingOwner: owner || 'Unassigned',
        validFrom: contract.validFrom || '',
        validTo: contract.validTo,
        currency: contract.currency || matchedHotel?.currency || 'USD',
        contactName:
          contract.contactPerson ||
          matchedHotel?.contacts?.[0]?.name ||
          'Director of Sales',
        contactEmail:
          contract.contactEmail ||
          matchedHotel?.contacts?.[0]?.email ||
          'contracting@hotel.com',
        contactPhone:
          contract.contactPhone || matchedHotel?.contacts?.[0]?.phone || '',
        daysRemaining: windowCheck.daysRemaining,
        isExpiredInCurrentMonth: windowCheck.isExpiredInCurrentMonth,
      });
    }
  }

  if (includeExistingProperties) {
    for (const hotel of hotels) {
      if (!includeInactive && hotel.contractStatus === 'Inactive') {
        continue;
      }

      const owner = (hotel.managedBy || hotel.recommendedMarketManager || '').trim();
      if (normalizedMMFilter && owner.toLowerCase() !== normalizedMMFilter) {
        continue;
      }

      const expiry = parseIsoDateParts(hotel.contractEndDate);
      if (!expiry || !hotel.contractEndDate) continue;

      const windowCheck = isWithinExpiryWindow(expiry, refParts, windowDays);
      if (!windowCheck.matches) continue;

      const normName = normalizeHotelName(hotel.name);
      if (
        coveredPipelineKeys.has(`id::${hotel.id}::${hotel.contractEndDate}`) ||
        (normName && coveredPipelineKeys.has(`name::${normName}::${hotel.contractEndDate}`))
      ) {
        continue;
      }

      const primaryContact = hotel.contacts?.[0];
      results.push({
        id: `hotel:${hotel.id}`,
        sourceType: 'existing_property',
        hotelId: hotel.id,
        hotelCode: hotel.hotelCode,
        countryCode: hotel.countryCode,
        title: hotel.name,
        hotelName: hotel.name,
        city: hotel.city,
        country: hotel.country,
        contractTypeLabel: formatContractTypeLabel(hotel.contractType || 'Contract'),
        contractStatus: hotel.contractStatus || 'Active',
        contractingOwner: owner || 'Unassigned',
        validFrom: hotel.contractStartDate || '',
        validTo: hotel.contractEndDate,
        currency: hotel.currency || 'USD',
        contactName: primaryContact?.name || 'Director of Sales',
        contactEmail: primaryContact?.email || 'contracting@hotel.com',
        contactPhone: primaryContact?.phone || '',
        daysRemaining: windowCheck.daysRemaining,
        isExpiredInCurrentMonth: windowCheck.isExpiredInCurrentMonth,
      });
    }
  }

  return results.sort((a, b) => {
    if (a.daysRemaining !== b.daysRemaining) {
      return a.daysRemaining - b.daysRemaining;
    }
    return a.hotelName.localeCompare(b.hotelName);
  });
}

export function resolveHotelIdForRenewalNotice(
  notice: ExpiringNoticeItem,
  hotels: HotelAccount[]
): string | null {
  if (notice.hotelId && hotels.some((h) => h.id === notice.hotelId)) {
    return notice.hotelId;
  }
  const norm = normalizeHotelName(notice.hotelName);
  const byName = hotels.find((h) => normalizeHotelName(h.name) === norm);
  return byName?.id || null;
}
