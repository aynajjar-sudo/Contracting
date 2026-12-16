import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_HOTELS } from '../data/seedData.ts';
import { SEED_LOST_HOTELS, buildLostHotelRecord } from './lostHotels.ts';
import {
  buildHotelDirectoryUpdateRecord,
  buildHotelYearSnapshot,
  buildInitial2026DirectorySeed,
  computeDirectoryComparisonReport,
  formatPeriodLabel,
  formatQuarterKeyLabel,
  getQuarterKeyFromIso,
} from './hotelDirectoryUpdates.ts';
import type { HotelAccount } from '../types/crm.ts';

test('Period key helpers compute accurate quarters and labels', () => {
  assert.equal(getQuarterKeyFromIso('2026-01-15T10:00:00.000Z'), '2026-Q1');
  assert.equal(getQuarterKeyFromIso('2026-06-30T10:00:00.000Z'), '2026-Q2');
  assert.equal(getQuarterKeyFromIso('2026-09-01T10:00:00.000Z'), '2026-Q3');
  assert.equal(getQuarterKeyFromIso('2026-12-14T10:00:00.000Z'), '2026-Q4');
  assert.equal(formatQuarterKeyLabel('2026-Q4'), 'Q4 2026 (Oct–Dec)');
  assert.equal(formatPeriodLabel('monthly', '2026-11', 2026), 'November 2026');
  assert.equal(
    formatPeriodLabel('yoy_comparison', '2026', 2026),
    'Beginning vs. End of 2026'
  );
});

test('Initial 2026 directory seed reconciles Beginning of 2026 + Additions - Removals = 1,084 SEED_HOTELS', () => {
  const { baseline2026, seededUpdates } = buildInitial2026DirectorySeed(
    SEED_HOTELS,
    SEED_LOST_HOTELS
  );

  assert.equal(baseline2026.year, 2026);
  assert.equal(
    baseline2026.hotels.length + seededUpdates.length - SEED_LOST_HOTELS.length,
    SEED_HOTELS.length
  );

  const report = computeDirectoryComparisonReport({
    currentHotels: SEED_HOTELS,
    lostHotels: SEED_LOST_HOTELS,
    updates: seededUpdates,
    yearSnapshots: [baseline2026],
    granularity: 'yearly',
    selectedYear: 2026,
    referenceDate: new Date('2026-12-14T12:00:00.000Z'),
  });

  assert.equal(report.summary.yearStartCount, baseline2026.hotels.length);
  assert.equal(report.summary.addedInPeriod, seededUpdates.length);
  assert.equal(report.summary.removedInPeriod, SEED_LOST_HOTELS.length);
  assert.equal(report.summary.endCount, 1084);
  assert.equal(
    report.summary.vsYearStartDelta,
    seededUpdates.length - SEED_LOST_HOTELS.length
  );
  assert.equal(report.startOfYearList.length, baseline2026.hotels.length);
  assert.equal(report.endOfYearList.length, 1084);
  assert.equal(
    report.endOfYearList.filter((h) => h.isNewSinceYearStart).length,
    seededUpdates.length
  );
});

test('Monthly, Quarterly, Yearly, and YoY Comparison track increased/decreased destinations and market managers', () => {
  const baseHotels: HotelAccount[] = [
    {
      id: 'h-egy-1',
      hotelCode: 'EG001',
      countryCode: 'EG',
      name: 'Nile Horizon Hotel',
      chain: 'Independent Hotel',
      starRating: 5,
      country: 'Egypt',
      city: 'Cairo',
      region: 'EMEA',
      address: 'Corniche El Nil, Cairo',
      activeContractsCount: 1,
      contractStartDate: '2025-05-01',
      contractEndDate: '2026-12-31',
      contractStatus: 'Active',
      managedBy: 'Khaled Farouk',
      contractType: 'Renewal',
      contacts: [],
    },
    {
      id: 'h-tr-1',
      hotelCode: 'TR001',
      countryCode: 'TR',
      name: 'Marmara Palace',
      chain: 'Independent Hotel',
      starRating: 4,
      country: 'Turkey',
      city: 'Istanbul',
      region: 'EMEA',
      address: 'Taksim, Istanbul',
      activeContractsCount: 1,
      contractStartDate: '2025-03-01',
      contractEndDate: '2026-12-31',
      contractStatus: 'Active',
      managedBy: 'Tamer Mosaad',
      contractType: 'Renewal',
      contacts: [],
    },
    {
      id: 'h-fr-1',
      hotelCode: 'FR001',
      countryCode: 'FR',
      name: 'Paris Lumiere Suites',
      chain: 'Independent Hotel',
      starRating: 4,
      country: 'France',
      city: 'Paris',
      region: 'EMEA',
      address: 'Champs Elysees, Paris',
      activeContractsCount: 1,
      contractStartDate: '2025-01-01',
      contractEndDate: '2026-12-31',
      contractStatus: 'Active',
      managedBy: 'Sara Mohamed',
      contractType: 'Renewal',
      contacts: [],
    },
  ];

  // Start of 2026 snapshot has Egypt (1), Turkey (1), France (1) => Total 3
  const baseline2026 = buildHotelYearSnapshot(2026, baseHotels, 'Amer Alnajjar', {
    capturedAt: '2026-01-01T00:00:00.000Z',
  });

  // In Q2 (May 2026): Add 2 hotels in Egypt (managed by Khaled Farouk)
  const newEgy1: HotelAccount = {
    ...baseHotels[0],
    id: 'h-egy-2',
    hotelCode: 'EG002',
    name: 'Red Sea Coral Resort',
    city: 'Hurghada',
    contractStartDate: '2026-05-10',
    contractType: 'New',
  };
  const newEgy2: HotelAccount = {
    ...baseHotels[0],
    id: 'h-egy-3',
    hotelCode: 'EG003',
    name: 'Luxor Heritage Grand',
    city: 'Luxor',
    contractStartDate: '2026-12-05',
    contractType: 'New',
  };

  // In Q4 (Dec 2026): Remove Turkey hotel (h-tr-1)
  const lostTurkey = buildLostHotelRecord(
    baseHotels[1],
    'Hotel shifted to direct sales only',
    { name: 'Tamer Mosaad', role: 'contracting' },
    '2026-12-10T10:00:00.000Z'
  );

  const updates = [
    buildHotelDirectoryUpdateRecord(newEgy1, {
      eventType: 'added',
      eventAt: '2026-05-10T10:00:00.000Z',
      recordedBy: 'Khaled Farouk',
      source: 'manual_add',
    }),
    buildHotelDirectoryUpdateRecord(newEgy2, {
      eventType: 'added',
      eventAt: '2026-12-05T10:00:00.000Z',
      recordedBy: 'Khaled Farouk',
      source: 'manual_add',
    }),
  ];

  // Live directory at end of 2026: Egypt (3), France (1), Turkey (0) => Total 4
  const currentHotels = [baseHotels[0], baseHotels[2], newEgy1, newEgy2];
  const lostHotels = [lostTurkey];

  // 1) Monthly (2026-12): +1 Egypt, -1 Turkey, net 0 in month
  const decReport = computeDirectoryComparisonReport({
    currentHotels,
    lostHotels,
    updates,
    yearSnapshots: [baseline2026],
    granularity: 'monthly',
    periodKey: '2026-12',
    selectedYear: 2026,
    referenceDate: new Date('2026-12-14T12:00:00.000Z'),
  });
  assert.equal(decReport.summary.addedInPeriod, 1);
  assert.equal(decReport.summary.removedInPeriod, 1);
  assert.equal(decReport.summary.periodNetDelta, 0);
  assert.equal(decReport.summary.periodStartCount, 4); // Start of Dec had base 3 + May add 1 = 4
  assert.equal(decReport.summary.endCount, 4);

  // 2) Quarterly (2026-Q2): +1 Egypt, 0 removed
  const q2Report = computeDirectoryComparisonReport({
    currentHotels,
    lostHotels,
    updates,
    yearSnapshots: [baseline2026],
    granularity: 'quarterly',
    periodKey: '2026-Q2',
    selectedYear: 2026,
    referenceDate: new Date('2026-12-14T12:00:00.000Z'),
  });
  assert.equal(q2Report.summary.addedInPeriod, 1);
  assert.equal(q2Report.summary.removedInPeriod, 0);
  assert.equal(q2Report.summary.periodStartCount, 3);
  assert.equal(q2Report.summary.periodEndCount, 4);

  // 3) Beginning vs End of Year (yoy_comparison)
  const nextYear2027Snapshot = buildHotelYearSnapshot(
    2027,
    currentHotels,
    'Amer Alnajjar',
    {
      label: 'Beginning of 2027 Directory (Jan 1, 2027)',
      capturedAt: '2026-12-31T23:59:00.000Z',
    }
  );
  const yoyReport = computeDirectoryComparisonReport({
    currentHotels,
    lostHotels,
    updates,
    yearSnapshots: [baseline2026, nextYear2027Snapshot],
    granularity: 'yoy_comparison',
    selectedYear: 2026,
    preferNextYearSnapshot: true,
    referenceDate: new Date('2026-12-14T12:00:00.000Z'),
  });

  assert.equal(yoyReport.endTargetIsSavedSnapshot, true);
  assert.equal(yoyReport.summary.yearStartCount, 3);
  assert.equal(yoyReport.summary.endCount, 4);
  assert.equal(yoyReport.summary.vsYearStartDelta, 1);
  assert.equal(yoyReport.summary.destinationsIncreased, 1); // Egypt +2
  assert.equal(yoyReport.summary.destinationsDecreased, 1); // Turkey -1
  assert.equal(yoyReport.summary.destinationsUnchanged, 1); // France 0

  const egyptRow = yoyReport.byDestination.find((d) => d.country === 'Egypt');
  assert.ok(egyptRow);
  assert.equal(egyptRow.yearStartCount, 1);
  assert.equal(egyptRow.endCount, 3);
  assert.equal(egyptRow.vsYearStartDelta, 2);
  assert.equal(egyptRow.yoyTrend, 'increased');
  assert.equal(egyptRow.cities.length, 3);

  const turkeyRow = yoyReport.byDestination.find((d) => d.country === 'Turkey');
  assert.ok(turkeyRow);
  assert.equal(turkeyRow.yearStartCount, 1);
  assert.equal(turkeyRow.endCount, 0);
  assert.equal(turkeyRow.vsYearStartDelta, -1);
  assert.equal(turkeyRow.yoyTrend, 'decreased');

  const khaledRow = yoyReport.byManager.find((m) => m.manager === 'Khaled Farouk');
  assert.ok(khaledRow);
  assert.equal(khaledRow.yearStartCount, 1);
  assert.equal(khaledRow.addedInPeriod, 2);
  assert.equal(khaledRow.endCount, 3);
  assert.equal(khaledRow.vsYearStartDelta, 2);
  assert.equal(khaledRow.yoyTrend, 'increased');

  const tamerRow = yoyReport.byManager.find((m) => m.manager === 'Tamer Mosaad');
  assert.ok(tamerRow);
  assert.equal(tamerRow.yearStartCount, 1);
  assert.equal(tamerRow.removedInPeriod, 1);
  assert.equal(tamerRow.endCount, 0);
  assert.equal(tamerRow.yoyTrend, 'decreased');

  assert.equal(yoyReport.startOfYearList.length, 3);
  assert.equal(yoyReport.endOfYearList.length, 4);
  assert.equal(
    yoyReport.endOfYearList.filter((h) => h.isNewSinceYearStart).length,
    2
  );
});

test('Destination & Market Manager filters slice comparison rows and property lists cleanly', () => {
  const { baseline2026, seededUpdates } = buildInitial2026DirectorySeed(
    SEED_HOTELS,
    SEED_LOST_HOTELS
  );

  const report = computeDirectoryComparisonReport({
    currentHotels: SEED_HOTELS,
    lostHotels: SEED_LOST_HOTELS,
    updates: seededUpdates,
    yearSnapshots: [baseline2026],
    granularity: 'yoy_comparison',
    selectedYear: 2026,
    managerFilter: 'Amir Essam',
    referenceDate: new Date('2026-12-14T12:00:00.000Z'),
  });

  assert.equal(report.byManager.length, 1);
  assert.equal(report.byManager[0].manager, 'Amir Essam');
  assert.ok(report.endOfYearList.length > 0);
  assert.ok(report.endOfYearList.every((h) => h.managedBy === 'Amir Essam'));
  assert.ok(report.startOfYearList.every((h) => h.managedBy === 'Amir Essam'));
});
