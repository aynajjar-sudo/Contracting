import type {
  HotelAccount,
  HotelDirectoryBaselineEntry,
  HotelDirectoryUpdateRecord,
  HotelDirectoryYearSnapshot,
  LostHotelRecord,
} from '../types/crm.ts';
import { getCurrentMonthKey, getMonthKeyFromIso } from './lostHotels.ts';

export type DirectoryUpdateGranularity =
  | 'monthly'
  | 'quarterly'
  | 'yearly'
  | 'yoy_comparison';

export type DirectoryTrendDirection = 'increased' | 'decreased' | 'unchanged';

export interface DirectoryCityComparisonRow {
  country: string;
  city: string;
  yearStartCount: number;
  periodStartCount: number;
  addedInPeriod: number;
  removedInPeriod: number;
  restoredInPeriod: number;
  periodNetDelta: number;
  periodEndCount: number;
  endCount: number;
  vsYearStartDelta: number;
  periodTrend: DirectoryTrendDirection;
  yoyTrend: DirectoryTrendDirection;
}

export interface DirectoryDestinationComparisonRow {
  country: string;
  countryCode?: string;
  region: HotelAccount['region'];
  yearStartCount: number;
  periodStartCount: number;
  addedInPeriod: number;
  removedInPeriod: number;
  restoredInPeriod: number;
  periodNetDelta: number;
  periodEndCount: number;
  endCount: number;
  vsYearStartDelta: number;
  vsYearStartPercent: number;
  periodTrend: DirectoryTrendDirection;
  yoyTrend: DirectoryTrendDirection;
  cities: DirectoryCityComparisonRow[];
}

export interface DirectoryManagerComparisonRow {
  manager: string;
  yearStartCount: number;
  periodStartCount: number;
  addedInPeriod: number;
  removedInPeriod: number;
  restoredInPeriod: number;
  periodNetDelta: number;
  periodEndCount: number;
  endCount: number;
  vsYearStartDelta: number;
  vsYearStartPercent: number;
  periodTrend: DirectoryTrendDirection;
  yoyTrend: DirectoryTrendDirection;
}

export interface DirectoryEndHotelListItem extends HotelDirectoryBaselineEntry {
  isNewSinceYearStart: boolean;
  addedAtInYear?: string;
}

export interface DirectoryComparisonSummary {
  yearStartCount: number;
  periodStartCount: number;
  addedInPeriod: number;
  removedInPeriod: number;
  restoredInPeriod: number;
  periodNetDelta: number;
  periodEndCount: number;
  endCount: number;
  vsYearStartDelta: number;
  vsYearStartPercent: number;
  destinationsIncreased: number;
  destinationsDecreased: number;
  destinationsUnchanged: number;
  managersIncreased: number;
  managersDecreased: number;
  managersUnchanged: number;
}

export interface DirectoryComparisonReport {
  selectedYear: number;
  granularity: DirectoryUpdateGranularity;
  periodKey: string;
  periodLabel: string;
  isCurrentOrLivePeriod: boolean;
  startSnapshotLabel: string;
  startSnapshotCapturedAt: string;
  endTargetLabel: string;
  endTargetIsSavedSnapshot: boolean;
  hasNextYearSnapshot: boolean;
  summary: DirectoryComparisonSummary;
  byDestination: DirectoryDestinationComparisonRow[];
  byManager: DirectoryManagerComparisonRow[];
  periodEvents: HotelDirectoryUpdateRecord[];
  newlyAddedInPeriod: HotelDirectoryUpdateRecord[];
  removedInPeriod: HotelDirectoryUpdateRecord[];
  startOfYearList: HotelDirectoryBaselineEntry[];
  endOfYearList: DirectoryEndHotelListItem[];
}

export interface ComputeDirectoryComparisonParams {
  currentHotels: HotelAccount[];
  lostHotels: LostHotelRecord[];
  updates: HotelDirectoryUpdateRecord[];
  yearSnapshots: HotelDirectoryYearSnapshot[];
  granularity: DirectoryUpdateGranularity;
  periodKey?: string;
  selectedYear?: number;
  countryFilter?: string;
  cityFilter?: string;
  managerFilter?: string;
  searchQuery?: string;
  preferNextYearSnapshot?: boolean;
  referenceDate?: Date;
}

export function getQuarterKeyFromIso(isoDate: string): string {
  const mk = getMonthKeyFromIso(isoDate);
  const match = mk.match(/^(\d{4})-(\d{2})$/);
  if (!match) {
    const now = new Date();
    const q = Math.floor(now.getMonth() / 3) + 1;
    return `${now.getFullYear()}-Q${q}`;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const quarter = Math.min(4, Math.max(1, Math.ceil(month / 3)));
  return `${year}-Q${quarter}`;
}

export function getCurrentQuarterKey(referenceDate: Date = new Date()): string {
  const q = Math.floor(referenceDate.getMonth() / 3) + 1;
  return `${referenceDate.getFullYear()}-Q${q}`;
}

export function getYearFromIso(isoDate: string): number {
  const match = (isoDate || '').match(/^(\d{4})/);
  if (match) return Number(match[1]);
  const parsed = new Date(isoDate);
  return isNaN(parsed.getTime()) ? new Date().getFullYear() : parsed.getFullYear();
}

export function formatQuarterKeyLabel(quarterKey: string): string {
  const match = quarterKey.match(/^(\d{4})-Q([1-4])$/);
  if (!match) return quarterKey;
  const [, year, q] = match;
  const rangeMap: Record<string, string> = {
    '1': 'Jan–Mar',
    '2': 'Apr–Jun',
    '3': 'Jul–Sep',
    '4': 'Oct–Dec',
  };
  return `Q${q} ${year} (${rangeMap[q]})`;
}

export function formatPeriodLabel(
  granularity: DirectoryUpdateGranularity,
  periodKey: string,
  year: number
): string {
  if (granularity === 'monthly') {
    const match = periodKey.match(/^(\d{4})-(\d{2})$/);
    if (!match) return periodKey;
    const dt = new Date(Number(match[1]), Number(match[2]) - 1, 1);
    return isNaN(dt.getTime())
      ? periodKey
      : dt.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  }
  if (granularity === 'quarterly') {
    return formatQuarterKeyLabel(periodKey);
  }
  if (granularity === 'yoy_comparison') {
    return `Beginning vs. End of ${year}`;
  }
  return `Full Year ${year}`;
}

export function toDirectoryBaselineEntry(
  hotel: HotelAccount
): HotelDirectoryBaselineEntry {
  return {
    hotelId: hotel.id,
    hotelCode: hotel.hotelCode,
    countryCode: hotel.countryCode,
    hotelName: hotel.name,
    chain: hotel.chain,
    starRating: hotel.starRating || 4,
    country: hotel.country,
    city: hotel.city,
    region: hotel.region || 'EMEA',
    managedBy: (hotel.managedBy || hotel.recommendedMarketManager || 'Unassigned').trim(),
    contractStatus: hotel.contractStatus,
    contractType: hotel.contractType,
    contractStartDate: hotel.contractStartDate,
    contractEndDate: hotel.contractEndDate,
  };
}

export function buildHotelDirectoryUpdateRecord(
  hotel: Pick<
    HotelAccount,
    | 'id'
    | 'hotelCode'
    | 'countryCode'
    | 'name'
    | 'chain'
    | 'starRating'
    | 'country'
    | 'city'
    | 'region'
    | 'managedBy'
    | 'recommendedMarketManager'
    | 'contractStatus'
    | 'contractType'
    | 'contractStartDate'
    | 'contractEndDate'
  >,
  options: {
    eventType: HotelDirectoryUpdateRecord['eventType'];
    eventAt?: string;
    recordedBy: string;
    source: HotelDirectoryUpdateRecord['source'];
    reason?: string;
    idSuffix?: string;
  }
): HotelDirectoryUpdateRecord {
  const eventAt = options.eventAt || new Date().toISOString();
  return {
    id: `hdu-${options.eventType}-${hotel.id}-${options.idSuffix || Date.now()}`,
    eventType: options.eventType,
    hotelId: hotel.id,
    hotelCode: hotel.hotelCode,
    countryCode: hotel.countryCode,
    hotelName: hotel.name,
    chain: hotel.chain,
    starRating: hotel.starRating || 4,
    country: hotel.country,
    city: hotel.city,
    region: hotel.region || 'EMEA',
    managedBy: (hotel.managedBy || hotel.recommendedMarketManager || 'Unassigned').trim(),
    contractStatus: hotel.contractStatus,
    contractType: hotel.contractType,
    contractStartDate: hotel.contractStartDate,
    contractEndDate: hotel.contractEndDate,
    eventAt,
    monthKey: getMonthKeyFromIso(eventAt),
    quarterKey: getQuarterKeyFromIso(eventAt),
    year: getYearFromIso(eventAt),
    recordedBy: options.recordedBy,
    source: options.source,
    reason: options.reason,
  };
}

export function buildHotelYearSnapshot(
  year: number,
  hotels: HotelAccount[],
  capturedBy: string,
  options?: {
    label?: string;
    capturedAt?: string;
    isAutoSeeded?: boolean;
  }
): HotelDirectoryYearSnapshot {
  const entries = hotels
    .map(toDirectoryBaselineEntry)
    .sort(
      (a, b) =>
        a.country.localeCompare(b.country) ||
        a.city.localeCompare(b.city) ||
        a.hotelName.localeCompare(b.hotelName)
    );

  return {
    year,
    label: options?.label || `Beginning of ${year} Directory (Jan 1, ${year})`,
    capturedAt: options?.capturedAt || new Date().toISOString(),
    capturedBy,
    isAutoSeeded: options?.isAutoSeeded,
    hotels: entries,
  };
}

function isSeedHotelAddedIn2026(hotel: HotelAccount): boolean {
  const start = (hotel.contractStartDate || '').trim();
  return hotel.contractType === 'New' && start >= '2026-01-01';
}

function resolveSeededCatalogEventAt2026(hotel: HotelAccount): string {
  const start = (hotel.contractStartDate || '').trim();
  if (!start || start > '2026-11-30') {
    // Forward-dated 2027 contracts included in the Nov 2026 product list were added in Nov 2026
    return '2026-11-15T10:00:00.000Z';
  }
  return `${start}T10:00:00.000Z`;
}

export function buildInitial2026DirectorySeed(
  seedHotels: HotelAccount[],
  seedLostHotels: LostHotelRecord[]
): {
  baseline2026: HotelDirectoryYearSnapshot;
  seededUpdates: HotelDirectoryUpdateRecord[];
} {
  const baselineEntries: HotelDirectoryBaselineEntry[] = [];
  const seededUpdates: HotelDirectoryUpdateRecord[] = [];

  for (const hotel of seedHotels) {
    if (isSeedHotelAddedIn2026(hotel)) {
      const eventAt = resolveSeededCatalogEventAt2026(hotel);
      seededUpdates.push(
        buildHotelDirectoryUpdateRecord(hotel, {
          eventType: 'added',
          eventAt,
          recordedBy:
            (hotel.managedBy || hotel.recommendedMarketManager || 'Contracting Team').trim(),
          source: 'catalog_2026',
          idSuffix: 'seed2026',
        })
      );
    } else {
      baselineEntries.push(toDirectoryBaselineEntry(hotel));
    }
  }

  for (const lost of seedLostHotels) {
    baselineEntries.push({
      hotelId: lost.hotelId,
      hotelCode: lost.hotelCode,
      countryCode: lost.countryCode,
      hotelName: lost.hotelName,
      chain: lost.chain,
      starRating: lost.starRating || 4,
      country: lost.country,
      city: lost.city,
      region: lost.region || 'EMEA',
      managedBy: (lost.managedBy || 'Unassigned').trim(),
      contractStatus: lost.contractStatus || 'Active',
      contractType: lost.contractType || 'Renewal',
      contractStartDate: lost.contractStartDate,
      contractEndDate: lost.contractEndDate,
    });
  }

  baselineEntries.sort(
    (a, b) =>
      a.country.localeCompare(b.country) ||
      a.city.localeCompare(b.city) ||
      a.hotelName.localeCompare(b.hotelName)
  );

  seededUpdates.sort(
    (a, b) => new Date(b.eventAt).getTime() - new Date(a.eventAt).getTime()
  );

  return {
    baseline2026: {
      year: 2026,
      label: 'Beginning of 2026 Directory (Jan 1, 2026)',
      capturedAt: '2026-01-01T00:00:00.000Z',
      capturedBy: 'Directory Baseline System',
      isAutoSeeded: true,
      hotels: baselineEntries,
    },
    seededUpdates,
  };
}

export function buildUnifiedDirectoryEvents(
  updates: HotelDirectoryUpdateRecord[],
  lostHotels: LostHotelRecord[]
): HotelDirectoryUpdateRecord[] {
  const combined: HotelDirectoryUpdateRecord[] = [...updates];
  const removalSignatures = new Set(
    updates
      .filter((u) => u.eventType === 'removed')
      .map((u) => `${u.hotelId}::${u.monthKey}::${u.eventAt.slice(0, 10)}`)
  );

  for (const lost of lostHotels) {
    const datePrefix = (lost.removedAt || '').slice(0, 10);
    const sig = `${lost.hotelId}::${lost.monthKey}::${datePrefix}`;
    if (removalSignatures.has(sig)) continue;
    removalSignatures.add(sig);
    combined.push({
      id: `hdu-lost-${lost.id}`,
      eventType: 'removed',
      hotelId: lost.hotelId,
      hotelCode: lost.hotelCode,
      countryCode: lost.countryCode,
      hotelName: lost.hotelName,
      chain: lost.chain,
      starRating: lost.starRating || 4,
      country: lost.country,
      city: lost.city,
      region: lost.region || 'EMEA',
      managedBy: (lost.managedBy || 'Unassigned').trim(),
      contractStatus: lost.contractStatus,
      contractType: lost.contractType,
      contractStartDate: lost.contractStartDate,
      contractEndDate: lost.contractEndDate,
      eventAt: lost.removedAt,
      monthKey: lost.monthKey || getMonthKeyFromIso(lost.removedAt),
      quarterKey: getQuarterKeyFromIso(lost.removedAt),
      year: getYearFromIso(lost.removedAt),
      recordedBy: lost.removedBy,
      source: 'removal',
      reason: lost.removalReason,
    });
  }

  return combined.sort(
    (a, b) => new Date(b.eventAt).getTime() - new Date(a.eventAt).getTime()
  );
}

function getPeriodMonthBounds(
  granularity: DirectoryUpdateGranularity,
  periodKey: string,
  year: number
): { startMonth: string; endMonth: string } {
  if (granularity === 'monthly') {
    const match = periodKey.match(/^(\d{4})-(\d{2})$/);
    if (match) {
      return { startMonth: periodKey, endMonth: periodKey };
    }
  }
  if (granularity === 'quarterly') {
    const match = periodKey.match(/^(\d{4})-Q([1-4])$/);
    if (match) {
      const y = match[1];
      const q = Number(match[2]);
      const startM = String((q - 1) * 3 + 1).padStart(2, '0');
      const endM = String(q * 3).padStart(2, '0');
      return { startMonth: `${y}-${startM}`, endMonth: `${y}-${endM}` };
    }
  }
  return { startMonth: `${year}-01`, endMonth: `${year}-12` };
}

function resolveTrend(delta: number): DirectoryTrendDirection {
  if (delta > 0) return 'increased';
  if (delta < 0) return 'decreased';
  return 'unchanged';
}

function computePercentChange(start: number, delta: number): number {
  if (start === 0) return delta > 0 ? 100 : 0;
  return Math.round((delta / start) * 1000) / 10;
}

export function getAvailableDirectoryYears(
  updates: HotelDirectoryUpdateRecord[],
  lostHotels: LostHotelRecord[],
  yearSnapshots: HotelDirectoryYearSnapshot[],
  referenceDate: Date = new Date()
): number[] {
  const years = new Set<number>([2026, referenceDate.getFullYear()]);
  for (const snap of yearSnapshots) {
    if (Number.isFinite(snap.year)) years.add(snap.year);
  }
  for (const u of updates) {
    if (Number.isFinite(u.year)) years.add(u.year);
  }
  for (const l of lostHotels) {
    years.add(getYearFromIso(l.removedAt));
  }
  return Array.from(years).sort((a, b) => b - a);
}

export function getAvailableDirectoryMonths(
  updates: HotelDirectoryUpdateRecord[],
  lostHotels: LostHotelRecord[],
  selectedYear: number,
  referenceDate: Date = new Date()
): string[] {
  const months = new Set<string>();
  const currentMk = getCurrentMonthKey(referenceDate);
  if (currentMk.startsWith(`${selectedYear}-`)) {
    months.add(currentMk);
  }
  for (const u of updates) {
    if (u.year === selectedYear && u.monthKey) months.add(u.monthKey);
  }
  for (const l of lostHotels) {
    const mk = l.monthKey || getMonthKeyFromIso(l.removedAt);
    if (mk.startsWith(`${selectedYear}-`)) months.add(mk);
  }
  if (months.size === 0) {
    for (let m = 1; m <= 12; m++) {
      months.add(`${selectedYear}-${String(m).padStart(2, '0')}`);
    }
  }
  return Array.from(months).sort((a, b) => b.localeCompare(a));
}

export function getAvailableDirectoryQuarters(selectedYear: number): string[] {
  return [
    `${selectedYear}-Q4`,
    `${selectedYear}-Q3`,
    `${selectedYear}-Q2`,
    `${selectedYear}-Q1`,
  ];
}

function resolveBaselineForYear(
  selectedYear: number,
  yearSnapshots: HotelDirectoryYearSnapshot[],
  currentHotels: HotelAccount[],
  allEvents: HotelDirectoryUpdateRecord[]
): HotelDirectoryYearSnapshot {
  const existing = yearSnapshots.find((s) => s.year === selectedYear);
  if (existing) return existing;

  // Fallback synthesis if a user opens a year before locking a snapshot
  const entriesById = new Map<string, HotelDirectoryBaselineEntry>();
  for (const h of currentHotels) {
    entriesById.set(h.id, toDirectoryBaselineEntry(h));
  }

  const startPrefix = `${selectedYear}-01`;
  // Reverse events from >= selectedYear-01 in reverse chronological order
  const eventsFromYearStart = [...allEvents]
    .filter((e) => e.monthKey >= startPrefix)
    .sort((a, b) => new Date(b.eventAt).getTime() - new Date(a.eventAt).getTime());

  for (const ev of eventsFromYearStart) {
    if (ev.eventType === 'added' || ev.eventType === 'restored') {
      entriesById.delete(ev.hotelId);
    } else if (ev.eventType === 'removed') {
      if (!entriesById.has(ev.hotelId)) {
        entriesById.set(ev.hotelId, {
          hotelId: ev.hotelId,
          hotelCode: ev.hotelCode,
          countryCode: ev.countryCode,
          hotelName: ev.hotelName,
          chain: ev.chain,
          starRating: ev.starRating || 4,
          country: ev.country,
          city: ev.city,
          region: ev.region || 'EMEA',
          managedBy: ev.managedBy || 'Unassigned',
          contractStatus: ev.contractStatus,
          contractType: ev.contractType,
          contractStartDate: ev.contractStartDate,
          contractEndDate: ev.contractEndDate,
        });
      }
    }
  }

  const list = Array.from(entriesById.values()).sort(
    (a, b) =>
      a.country.localeCompare(b.country) ||
      a.city.localeCompare(b.city) ||
      a.hotelName.localeCompare(b.hotelName)
  );

  return {
    year: selectedYear,
    label: `Beginning of ${selectedYear} Directory (Reconstructed Jan 1, ${selectedYear})`,
    capturedAt: `${selectedYear}-01-01T00:00:00.000Z`,
    capturedBy: 'Reconstructed from Audit Log',
    isAutoSeeded: true,
    hotels: list,
  };
}

export function computeDirectoryComparisonReport(
  params: ComputeDirectoryComparisonParams
): DirectoryComparisonReport {
  const referenceDate = params.referenceDate || new Date();
  const currentMonthKey = getCurrentMonthKey(referenceDate);
  const currentYear = referenceDate.getFullYear();
  const selectedYear = params.selectedYear ?? currentYear;

  const allEvents = buildUnifiedDirectoryEvents(params.updates, params.lostHotels);

  let resolvedPeriodKey = params.periodKey || '';
  if (params.granularity === 'monthly') {
    if (!resolvedPeriodKey || !resolvedPeriodKey.startsWith(`${selectedYear}-`)) {
      const avail = getAvailableDirectoryMonths(
        params.updates,
        params.lostHotels,
        selectedYear,
        referenceDate
      );
      resolvedPeriodKey = avail[0] || `${selectedYear}-12`;
    }
  } else if (params.granularity === 'quarterly') {
    if (!resolvedPeriodKey || !resolvedPeriodKey.startsWith(`${selectedYear}-Q`)) {
      resolvedPeriodKey =
        selectedYear === currentYear
          ? getCurrentQuarterKey(referenceDate)
          : `${selectedYear}-Q4`;
    }
  } else {
    resolvedPeriodKey = String(selectedYear);
  }

  const { startMonth, endMonth } = getPeriodMonthBounds(
    params.granularity,
    resolvedPeriodKey,
    selectedYear
  );

  const yearStartSnapshot = resolveBaselineForYear(
    selectedYear,
    params.yearSnapshots,
    params.currentHotels,
    allEvents
  );

  const nextYearSnapshot = params.yearSnapshots.find(
    (s) => s.year === selectedYear + 1
  );
  const useSavedNextYearSnapshot =
    Boolean(nextYearSnapshot) &&
    (params.preferNextYearSnapshot !== undefined
      ? params.preferNextYearSnapshot
      : selectedYear < currentYear);

  const endTargetEntries: HotelDirectoryBaselineEntry[] = useSavedNextYearSnapshot
    ? nextYearSnapshot!.hotels
    : params.currentHotels.map(toDirectoryBaselineEntry);

  const isCurrentOrLivePeriod =
    params.granularity === 'yearly' ||
    params.granularity === 'yoy_comparison' ||
    (endMonth >= currentMonthKey && selectedYear >= currentYear);

  const yearStartMonth = `${selectedYear}-01`;
  const yearEndMonth = `${selectedYear}-12`;

  const eventsInYear = allEvents.filter(
    (e) => e.monthKey >= yearStartMonth && e.monthKey <= yearEndMonth
  );
  const eventsBeforePeriod = eventsInYear.filter((e) => e.monthKey < startMonth);
  const eventsInPeriod = eventsInYear.filter(
    (e) => e.monthKey >= startMonth && e.monthKey <= endMonth
  );
  const eventsThroughPeriod = eventsInYear.filter((e) => e.monthKey <= endMonth);

  // Filter matching helpers for Country / City / Manager / Search
  const countryFilter = (params.countryFilter || 'all').trim();
  const cityFilter = (params.cityFilter || 'all').trim();
  const managerFilter = (params.managerFilter || 'all').trim();
  const searchQ = (params.searchQuery || '').trim().toLowerCase();

  const matchesItemFilters = (item: {
    country: string;
    city: string;
    managedBy: string;
    hotelName: string;
    hotelCode?: string;
    chain?: string;
  }): boolean => {
    if (
      countryFilter !== 'all' &&
      item.country.toLowerCase() !== countryFilter.toLowerCase()
    ) {
      return false;
    }
    if (cityFilter !== 'all' && item.city.toLowerCase() !== cityFilter.toLowerCase()) {
      return false;
    }
    if (
      managerFilter !== 'all' &&
      (item.managedBy || 'Unassigned').toLowerCase() !== managerFilter.toLowerCase()
    ) {
      return false;
    }
    if (searchQ) {
      const hay = [
        item.hotelName,
        item.hotelCode || '',
        item.country,
        item.city,
        item.managedBy,
        item.chain || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(searchQ)) return false;
    }
    return true;
  };

  // Destination aggregation (computed across all items matching country/city/manager/search)
  const filteredYearStart = yearStartSnapshot.hotels.filter(matchesItemFilters);
  const filteredEndTarget = endTargetEntries.filter(matchesItemFilters);
  const filteredEventsBeforePeriod = eventsBeforePeriod.filter(matchesItemFilters);
  const filteredEventsInPeriod = eventsInPeriod.filter(matchesItemFilters);
  const filteredEventsThroughPeriod = eventsThroughPeriod.filter(matchesItemFilters);

  const destMap = new Map<
    string,
    {
      country: string;
      countryCode?: string;
      region: HotelAccount['region'];
      yearStartCount: number;
      beforePeriodNet: number;
      addedInPeriod: number;
      removedInPeriod: number;
      restoredInPeriod: number;
      throughPeriodNet: number;
      endCount: number;
      cities: Map<
        string,
        {
          city: string;
          yearStartCount: number;
          beforePeriodNet: number;
          addedInPeriod: number;
          removedInPeriod: number;
          restoredInPeriod: number;
          throughPeriodNet: number;
          endCount: number;
        }
      >;
    }
  >();

  const ensureDest = (
    country: string,
    city: string,
    countryCode?: string,
    region: HotelAccount['region'] = 'EMEA'
  ) => {
    const cName = country.trim() || 'Unknown';
    const cityName = city.trim() || 'Unknown';
    let dest = destMap.get(cName);
    if (!dest) {
      dest = {
        country: cName,
        countryCode,
        region,
        yearStartCount: 0,
        beforePeriodNet: 0,
        addedInPeriod: 0,
        removedInPeriod: 0,
        restoredInPeriod: 0,
        throughPeriodNet: 0,
        endCount: 0,
        cities: new Map(),
      };
      destMap.set(cName, dest);
    } else if (!dest.countryCode && countryCode) {
      dest.countryCode = countryCode;
    }

    let cityObj = dest.cities.get(cityName);
    if (!cityObj) {
      cityObj = {
        city: cityName,
        yearStartCount: 0,
        beforePeriodNet: 0,
        addedInPeriod: 0,
        removedInPeriod: 0,
        restoredInPeriod: 0,
        throughPeriodNet: 0,
        endCount: 0,
      };
      dest.cities.set(cityName, cityObj);
    }
    return { dest, cityObj };
  };

  for (const h of filteredYearStart) {
    const { dest, cityObj } = ensureDest(h.country, h.city, h.countryCode, h.region);
    dest.yearStartCount += 1;
    cityObj.yearStartCount += 1;
  }

  for (const h of filteredEndTarget) {
    const { dest, cityObj } = ensureDest(h.country, h.city, h.countryCode, h.region);
    dest.endCount += 1;
    cityObj.endCount += 1;
  }

  for (const ev of filteredEventsBeforePeriod) {
    const { dest, cityObj } = ensureDest(ev.country, ev.city, ev.countryCode, ev.region);
    const delta = ev.eventType === 'removed' ? -1 : 1;
    dest.beforePeriodNet += delta;
    cityObj.beforePeriodNet += delta;
  }

  for (const ev of filteredEventsThroughPeriod) {
    const { dest, cityObj } = ensureDest(ev.country, ev.city, ev.countryCode, ev.region);
    const delta = ev.eventType === 'removed' ? -1 : 1;
    dest.throughPeriodNet += delta;
    cityObj.throughPeriodNet += delta;
  }

  for (const ev of filteredEventsInPeriod) {
    const { dest, cityObj } = ensureDest(ev.country, ev.city, ev.countryCode, ev.region);
    if (ev.eventType === 'added') {
      dest.addedInPeriod += 1;
      cityObj.addedInPeriod += 1;
    } else if (ev.eventType === 'removed') {
      dest.removedInPeriod += 1;
      cityObj.removedInPeriod += 1;
    } else {
      dest.restoredInPeriod += 1;
      cityObj.restoredInPeriod += 1;
    }
  }

  const byDestination: DirectoryDestinationComparisonRow[] = Array.from(
    destMap.values()
  )
    .map((dest) => {
      const periodStartCount = Math.max(0, dest.yearStartCount + dest.beforePeriodNet);
      const periodNetDelta =
        dest.addedInPeriod + dest.restoredInPeriod - dest.removedInPeriod;
      const periodEndCount = isCurrentOrLivePeriod
        ? dest.endCount
        : Math.max(0, dest.yearStartCount + dest.throughPeriodNet);
      const effectiveEnd = isCurrentOrLivePeriod ? dest.endCount : periodEndCount;
      const vsYearStartDelta = effectiveEnd - dest.yearStartCount;

      const cities: DirectoryCityComparisonRow[] = Array.from(dest.cities.values())
        .map((c) => {
          const cPeriodStart = Math.max(0, c.yearStartCount + c.beforePeriodNet);
          const cPeriodNet = c.addedInPeriod + c.restoredInPeriod - c.removedInPeriod;
          const cPeriodEnd = isCurrentOrLivePeriod
            ? c.endCount
            : Math.max(0, c.yearStartCount + c.throughPeriodNet);
          const cEffectiveEnd = isCurrentOrLivePeriod ? c.endCount : cPeriodEnd;
          const cVsYearStart = cEffectiveEnd - c.yearStartCount;
          return {
            country: dest.country,
            city: c.city,
            yearStartCount: c.yearStartCount,
            periodStartCount: cPeriodStart,
            addedInPeriod: c.addedInPeriod,
            removedInPeriod: c.removedInPeriod,
            restoredInPeriod: c.restoredInPeriod,
            periodNetDelta: cPeriodNet,
            periodEndCount: cPeriodEnd,
            endCount: c.endCount,
            vsYearStartDelta: cVsYearStart,
            periodTrend: resolveTrend(cPeriodNet),
            yoyTrend: resolveTrend(cVsYearStart),
          };
        })
        .sort(
          (a, b) =>
            Math.abs(b.vsYearStartDelta) - Math.abs(a.vsYearStartDelta) ||
            b.endCount - a.endCount ||
            a.city.localeCompare(b.city)
        );

      return {
        country: dest.country,
        countryCode: dest.countryCode,
        region: dest.region,
        yearStartCount: dest.yearStartCount,
        periodStartCount,
        addedInPeriod: dest.addedInPeriod,
        removedInPeriod: dest.removedInPeriod,
        restoredInPeriod: dest.restoredInPeriod,
        periodNetDelta,
        periodEndCount,
        endCount: dest.endCount,
        vsYearStartDelta,
        vsYearStartPercent: computePercentChange(
          dest.yearStartCount,
          vsYearStartDelta
        ),
        periodTrend: resolveTrend(periodNetDelta),
        yoyTrend: resolveTrend(vsYearStartDelta),
        cities,
      };
    })
    .sort(
      (a, b) =>
        Math.abs(b.periodNetDelta) - Math.abs(a.periodNetDelta) ||
        Math.abs(b.vsYearStartDelta) - Math.abs(a.vsYearStartDelta) ||
        b.endCount - a.endCount ||
        a.country.localeCompare(b.country)
    );

  // Market Manager aggregation
  const mgrMap = new Map<
    string,
    {
      manager: string;
      yearStartCount: number;
      beforePeriodNet: number;
      addedInPeriod: number;
      removedInPeriod: number;
      restoredInPeriod: number;
      throughPeriodNet: number;
      endCount: number;
    }
  >();

  const ensureMgr = (name?: string) => {
    const key = (name || 'Unassigned').trim() || 'Unassigned';
    let row = mgrMap.get(key);
    if (!row) {
      row = {
        manager: key,
        yearStartCount: 0,
        beforePeriodNet: 0,
        addedInPeriod: 0,
        removedInPeriod: 0,
        restoredInPeriod: 0,
        throughPeriodNet: 0,
        endCount: 0,
      };
      mgrMap.set(key, row);
    }
    return row;
  };

  for (const h of filteredYearStart) {
    ensureMgr(h.managedBy).yearStartCount += 1;
  }
  for (const h of filteredEndTarget) {
    ensureMgr(h.managedBy).endCount += 1;
  }
  for (const ev of filteredEventsBeforePeriod) {
    ensureMgr(ev.managedBy).beforePeriodNet += ev.eventType === 'removed' ? -1 : 1;
  }
  for (const ev of filteredEventsThroughPeriod) {
    ensureMgr(ev.managedBy).throughPeriodNet += ev.eventType === 'removed' ? -1 : 1;
  }
  for (const ev of filteredEventsInPeriod) {
    const m = ensureMgr(ev.managedBy);
    if (ev.eventType === 'added') m.addedInPeriod += 1;
    else if (ev.eventType === 'removed') m.removedInPeriod += 1;
    else m.restoredInPeriod += 1;
  }

  const byManager: DirectoryManagerComparisonRow[] = Array.from(mgrMap.values())
    .map((m) => {
      const periodStartCount = Math.max(0, m.yearStartCount + m.beforePeriodNet);
      const periodNetDelta =
        m.addedInPeriod + m.restoredInPeriod - m.removedInPeriod;
      const periodEndCount = isCurrentOrLivePeriod
        ? m.endCount
        : Math.max(0, m.yearStartCount + m.throughPeriodNet);
      const effectiveEnd = isCurrentOrLivePeriod ? m.endCount : periodEndCount;
      const vsYearStartDelta = effectiveEnd - m.yearStartCount;

      return {
        manager: m.manager,
        yearStartCount: m.yearStartCount,
        periodStartCount,
        addedInPeriod: m.addedInPeriod,
        removedInPeriod: m.removedInPeriod,
        restoredInPeriod: m.restoredInPeriod,
        periodNetDelta,
        periodEndCount,
        endCount: m.endCount,
        vsYearStartDelta,
        vsYearStartPercent: computePercentChange(m.yearStartCount, vsYearStartDelta),
        periodTrend: resolveTrend(periodNetDelta),
        yoyTrend: resolveTrend(vsYearStartDelta),
      };
    })
    .sort(
      (a, b) =>
        b.endCount - a.endCount ||
        Math.abs(b.vsYearStartDelta) - Math.abs(a.vsYearStartDelta) ||
        a.manager.localeCompare(b.manager)
    );

  // Summary counts
  const yearStartCount = filteredYearStart.length;
  const endCount = filteredEndTarget.length;
  const addedInPeriod = filteredEventsInPeriod.filter(
    (e) => e.eventType === 'added'
  ).length;
  const removedInPeriod = filteredEventsInPeriod.filter(
    (e) => e.eventType === 'removed'
  ).length;
  const restoredInPeriod = filteredEventsInPeriod.filter(
    (e) => e.eventType === 'restored'
  ).length;
  const periodNetDelta = addedInPeriod + restoredInPeriod - removedInPeriod;

  const beforeNetTotal = filteredEventsBeforePeriod.reduce(
    (sum, e) => sum + (e.eventType === 'removed' ? -1 : 1),
    0
  );
  const throughNetTotal = filteredEventsThroughPeriod.reduce(
    (sum, e) => sum + (e.eventType === 'removed' ? -1 : 1),
    0
  );
  const periodStartCount = Math.max(0, yearStartCount + beforeNetTotal);
  const periodEndCount = isCurrentOrLivePeriod
    ? endCount
    : Math.max(0, yearStartCount + throughNetTotal);
  const effectiveSummaryEnd = isCurrentOrLivePeriod ? endCount : periodEndCount;
  const vsYearStartDelta = effectiveSummaryEnd - yearStartCount;

  const yearStartIds = new Set(yearStartSnapshot.hotels.map((h) => h.hotelId));
  const addedMapInYear = new Map<string, string>();
  for (const ev of eventsInYear) {
    if (ev.eventType === 'added' && !addedMapInYear.has(ev.hotelId)) {
      addedMapInYear.set(ev.hotelId, ev.eventAt);
    }
  }

  const endOfYearList: DirectoryEndHotelListItem[] = filteredEndTarget.map((h) => ({
    ...h,
    isNewSinceYearStart: !yearStartIds.has(h.hotelId),
    addedAtInYear: addedMapInYear.get(h.hotelId),
  }));

  const newlyAddedInPeriod = filteredEventsInPeriod.filter(
    (e) => e.eventType === 'added'
  );
  const removedInPeriodList = filteredEventsInPeriod.filter(
    (e) => e.eventType === 'removed'
  );

  return {
    selectedYear,
    granularity: params.granularity,
    periodKey: resolvedPeriodKey,
    periodLabel: formatPeriodLabel(
      params.granularity,
      resolvedPeriodKey,
      selectedYear
    ),
    isCurrentOrLivePeriod,
    startSnapshotLabel: yearStartSnapshot.label,
    startSnapshotCapturedAt: yearStartSnapshot.capturedAt,
    endTargetLabel: useSavedNextYearSnapshot
      ? nextYearSnapshot!.label
      : `Current Live Directory (End of ${selectedYear} / Next Year ${selectedYear + 1} Start)`,
    endTargetIsSavedSnapshot: useSavedNextYearSnapshot,
    hasNextYearSnapshot: Boolean(nextYearSnapshot),
    summary: {
      yearStartCount,
      periodStartCount,
      addedInPeriod,
      removedInPeriod,
      restoredInPeriod,
      periodNetDelta,
      periodEndCount,
      endCount,
      vsYearStartDelta,
      vsYearStartPercent: computePercentChange(yearStartCount, vsYearStartDelta),
      destinationsIncreased: byDestination.filter(
        (d) => (params.granularity === 'monthly' || params.granularity === 'quarterly' ? d.periodTrend : d.yoyTrend) === 'increased'
      ).length,
      destinationsDecreased: byDestination.filter(
        (d) => (params.granularity === 'monthly' || params.granularity === 'quarterly' ? d.periodTrend : d.yoyTrend) === 'decreased'
      ).length,
      destinationsUnchanged: byDestination.filter(
        (d) => (params.granularity === 'monthly' || params.granularity === 'quarterly' ? d.periodTrend : d.yoyTrend) === 'unchanged'
      ).length,
      managersIncreased: byManager.filter(
        (m) => (params.granularity === 'monthly' || params.granularity === 'quarterly' ? m.periodTrend : m.yoyTrend) === 'increased'
      ).length,
      managersDecreased: byManager.filter(
        (m) => (params.granularity === 'monthly' || params.granularity === 'quarterly' ? m.periodTrend : m.yoyTrend) === 'decreased'
      ).length,
      managersUnchanged: byManager.filter(
        (m) => (params.granularity === 'monthly' || params.granularity === 'quarterly' ? m.periodTrend : m.yoyTrend) === 'unchanged'
      ).length,
    },
    byDestination,
    byManager,
    periodEvents: filteredEventsInPeriod,
    newlyAddedInPeriod,
    removedInPeriod: removedInPeriodList,
    startOfYearList: filteredYearStart,
    endOfYearList,
  };
}
