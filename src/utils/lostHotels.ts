import type { HotelAccount, LostHotelRecord, TeamRole } from '../types/crm.ts';

export interface RemovalReasonValidation {
  valid: boolean;
  error?: string;
  trimmed: string;
}

export interface LostHotelsReportFilter {
  monthKey?: string | 'all';
  managedBy?: string | 'all';
  country?: string | 'all';
  searchQuery?: string;
}

export interface LostHotelsReportSummary {
  totalLostInScope: number;
  totalLostAllTime: number;
  activePortfolioCount: number;
  lossRatePercent: number;
  uniqueCountriesCount: number;
  uniqueManagersCount: number;
  byManager: { manager: string; count: number }[];
  byCountry: { country: string; count: number }[];
}

export function validateRemovalReason(reason: string): RemovalReasonValidation {
  const trimmed = (reason || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Please enter a mandatory explanation describing why this hotel is being removed from the contracted properties list.',
      trimmed: '',
    };
  }
  if (trimmed.length < 5) {
    return {
      valid: false,
      error: 'Explanation must be at least 5 characters so leadership and reports have a clear removal reason.',
      trimmed,
    };
  }
  return { valid: true, trimmed };
}

export function getCurrentMonthKey(referenceDate: Date = new Date()): string {
  return `${referenceDate.getFullYear()}-${String(referenceDate.getMonth() + 1).padStart(2, '0')}`;
}

export function getMonthKeyFromIso(isoDate: string): string {
  if (!isoDate) return getCurrentMonthKey();
  const match = isoDate.match(/^(\d{4}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(isoDate);
  if (isNaN(parsed.getTime())) return getCurrentMonthKey();
  return getCurrentMonthKey(parsed);
}

export function formatMonthKeyLabel(monthKey: string): string {
  if (monthKey === 'all') return 'All Months';
  const match = monthKey.match(/^(\d{4})-(\d{2})$/);
  if (!match) return monthKey;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const dt = new Date(year, monthIdx, 1);
  if (isNaN(dt.getTime())) return monthKey;
  return dt.toLocaleString('en-US', { month: 'long', year: 'numeric' });
}

export function buildLostHotelRecord(
  hotel: HotelAccount,
  reason: string,
  removedBy: { name: string; role: TeamRole },
  removedAtIso: string = new Date().toISOString()
): LostHotelRecord {
  const validation = validateRemovalReason(reason);
  if (!validation.valid) {
    throw new Error(validation.error || 'Removal reason is required.');
  }

  return {
    id: `lost-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    hotelId: hotel.id,
    hotelCode: hotel.hotelCode,
    countryCode: hotel.countryCode,
    hotelName: hotel.name,
    chain: hotel.chain,
    starRating: hotel.starRating || 4,
    country: hotel.country,
    city: hotel.city,
    region: hotel.region || 'EMEA',
    address: hotel.address,
    contacts: hotel.contacts || [],
    contactDetailsRaw: hotel.contactDetailsRaw,
    contractStartDate: hotel.contractStartDate,
    contractEndDate: hotel.contractEndDate,
    contractStatus: hotel.contractStatus || 'Active',
    managedBy: hotel.managedBy || hotel.recommendedMarketManager || 'Unassigned',
    contractType: hotel.contractType || 'New',
    currency: hotel.currency,
    removalReason: validation.trimmed,
    removedBy: removedBy.name,
    removedByRole: removedBy.role,
    removedAt: removedAtIso,
    monthKey: getMonthKeyFromIso(removedAtIso),
  };
}

export interface RestoreLostHotelOptions {
  managedBy?: string;
  contractStartDate?: string;
  contractEndDate?: string;
  contractStatus?: HotelAccount['contractStatus'];
  contractType?: HotelAccount['contractType'];
}

export function restoreLostHotelToAccount(
  record: LostHotelRecord,
  options?: RestoreLostHotelOptions
): HotelAccount {
  const resolvedManager =
    (options?.managedBy || record.managedBy || 'Unassigned').trim();
  const resolvedStatus: HotelAccount['contractStatus'] =
    options?.contractStatus ||
    (record.contractStatus === 'Inactive'
      ? 'Active'
      : record.contractStatus || 'Active');

  return {
    id: record.hotelId,
    hotelCode: record.hotelCode,
    countryCode: record.countryCode,
    name: record.hotelName,
    chain: record.chain,
    starRating: record.starRating,
    country: record.country,
    city: record.city,
    region: record.region,
    contacts: record.contacts,
    contactDetailsRaw: record.contactDetailsRaw,
    address: record.address,
    activeContractsCount: 0,
    contractStartDate:
      options?.contractStartDate !== undefined
        ? options.contractStartDate
        : record.contractStartDate,
    contractEndDate:
      options?.contractEndDate !== undefined
        ? options.contractEndDate
        : record.contractEndDate,
    contractStatus: resolvedStatus,
    managedBy: resolvedManager,
    recommendedMarketManager: resolvedManager,
    contractType: options?.contractType || record.contractType || 'New',
    currency: record.currency,
  };
}

export function getAvailableLostHotelMonths(
  records: LostHotelRecord[],
  currentMonthKey: string = getCurrentMonthKey()
): string[] {
  const set = new Set<string>();
  if (currentMonthKey) set.add(currentMonthKey);
  for (const r of records) {
    if (r.monthKey) set.add(r.monthKey);
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

export function filterLostHotelsMonthlyReport(
  records: LostHotelRecord[],
  filters: LostHotelsReportFilter
): LostHotelRecord[] {
  const q = (filters.searchQuery || '').trim().toLowerCase();

  return records
    .filter((rec) => {
      if (filters.monthKey && filters.monthKey !== 'all' && rec.monthKey !== filters.monthKey) {
        return false;
      }
      if (
        filters.managedBy &&
        filters.managedBy !== 'all' &&
        (rec.managedBy || '').toLowerCase() !== filters.managedBy.toLowerCase()
      ) {
        return false;
      }
      if (
        filters.country &&
        filters.country !== 'all' &&
        rec.country.toLowerCase() !== filters.country.toLowerCase()
      ) {
        return false;
      }
      if (q) {
        const haystacks = [
          rec.hotelName,
          rec.hotelCode || '',
          rec.country,
          rec.city,
          rec.chain || '',
          rec.managedBy || '',
          rec.removedBy,
          rec.removalReason,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystacks.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.removedAt).getTime() - new Date(a.removedAt).getTime());
}

export function summarizeLostHotelsReport(
  filteredRecords: LostHotelRecord[],
  allRecords: LostHotelRecord[],
  activePortfolioCount: number
): LostHotelsReportSummary {
  const managerMap = new Map<string, number>();
  const countryMap = new Map<string, number>();

  for (const rec of filteredRecords) {
    const mgr = (rec.managedBy || 'Unassigned').trim();
    managerMap.set(mgr, (managerMap.get(mgr) || 0) + 1);
    countryMap.set(rec.country, (countryMap.get(rec.country) || 0) + 1);
  }

  const byManager = Array.from(managerMap.entries())
    .map(([manager, count]) => ({ manager, count }))
    .sort((a, b) => b.count - a.count || a.manager.localeCompare(b.manager));

  const byCountry = Array.from(countryMap.entries())
    .map(([country, count]) => ({ country, count }))
    .sort((a, b) => b.count - a.count || a.country.localeCompare(b.country));

  const denominator = activePortfolioCount + filteredRecords.length;
  const lossRatePercent =
    denominator > 0 ? Math.round((filteredRecords.length / denominator) * 1000) / 10 : 0;

  return {
    totalLostInScope: filteredRecords.length,
    totalLostAllTime: allRecords.length,
    activePortfolioCount,
    lossRatePercent,
    uniqueCountriesCount: countryMap.size,
    uniqueManagersCount: managerMap.size,
    byManager,
    byCountry,
  };
}

export const SEED_LOST_HOTELS: LostHotelRecord[] = [
  {
    id: 'lost-seed-1',
    hotelId: 'hotel-hist-lost-99104',
    hotelCode: 'S000099104',
    countryCode: 'AE',
    hotelName: 'Al Marina Corniche Suites',
    chain: 'Independent Hotel',
    starRating: 4,
    country: 'United Arab Emirates',
    city: 'Abu Dhabi',
    region: 'EMEA',
    address: 'Corniche Road West, Abu Dhabi, United Arab Emirates',
    contacts: [
      {
        id: 'hc-lost-1',
        name: 'Faisal Al Mansoori',
        role: 'Director of Revenue',
        email: 'revenue@almarinacorniche.ae',
        phone: '+971 2 645 9010',
      },
    ],
    contactDetailsRaw: 'Faisal Al Mansoori <revenue@almarinacorniche.ae>',
    contractStartDate: '2025-11-01',
    contractEndDate: '2026-10-31',
    contractStatus: 'Inactive',
    managedBy: 'Mohamed Badawy',
    contractType: 'Renewal',
    currency: 'AED',
    removalReason:
      'Property declined B2B net rate parity renewal and switched exclusively to direct wholesale partners for Q4 2026.',
    removedBy: 'Mohamed Badawy',
    removedByRole: 'contracting',
    removedAt: '2026-11-18T11:20:00.000Z',
    monthKey: '2026-11',
  },
  {
    id: 'lost-seed-2',
    hotelId: 'hotel-hist-lost-99218',
    hotelCode: 'S000099218',
    countryCode: 'TR',
    hotelName: 'Bosphorus Terrace Boutique Hotel',
    chain: 'Independent Hotel',
    starRating: 4,
    country: 'Turkey',
    city: 'Istanbul',
    region: 'EMEA',
    address: 'Ortakoy District, Besiktas, Istanbul, Turkey',
    contacts: [
      {
        id: 'hc-lost-2',
        name: 'Elif Demir',
        role: 'Contracts Manager',
        email: 'contracts@bosphorusterrace.com.tr',
        phone: '+90 212 310 4420',
      },
    ],
    contactDetailsRaw: 'Elif Demir <contracts@bosphorusterrace.com.tr>',
    contractStartDate: '2026-01-01',
    contractEndDate: '2026-12-31',
    contractStatus: 'Inactive',
    managedBy: 'Tamer Mosaad',
    contractType: 'New',
    currency: 'EUR',
    removalReason:
      'Hotel closed for full winter structural renovation through Q2 2027; management requested suspension from live distribution.',
    removedBy: 'Tamer Mosaad',
    removedByRole: 'contracting',
    removedAt: '2026-11-09T14:45:00.000Z',
    monthKey: '2026-11',
  },
  {
    id: 'lost-seed-3',
    hotelId: 'hotel-hist-lost-99305',
    hotelCode: 'S000099305',
    countryCode: 'SA',
    hotelName: 'Al Olaya Business Residence',
    chain: 'Independent Hotel',
    starRating: 3,
    country: 'Saudi Arabia',
    city: 'Riyadh',
    region: 'EMEA',
    address: 'King Fahd Road, Al Olaya, Riyadh, Saudi Arabia',
    contacts: [
      {
        id: 'hc-lost-3',
        name: 'Tariq Al Harbi',
        role: 'General Manager',
        email: 'gm@alolayaresidence.sa',
        phone: '+966 11 460 7781',
      },
    ],
    contactDetailsRaw: 'Tariq Al Harbi <gm@alolayaresidence.sa>',
    contractStartDate: '2025-10-01',
    contractEndDate: '2026-09-30',
    contractStatus: 'Inactive',
    managedBy: 'Amir Essam',
    contractType: 'Renewal',
    currency: 'SAR',
    removalReason:
      'Repeated unnotified stop-sell breaches and allotment refusal during Riyadh season led to mutual contract termination.',
    removedBy: 'Amir Essam',
    removedByRole: 'contracting',
    removedAt: '2026-10-24T09:15:00.000Z',
    monthKey: '2026-10',
  },
];
