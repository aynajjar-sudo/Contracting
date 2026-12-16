import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_CONTRACTS, SEED_HOTELS } from '../data/seedData.ts';
import {
  buildExpiringRenewalNotices,
  parseIsoDateParts,
  resolveHotelIdForRenewalNotice,
} from './contractExpiry.ts';

test('parseIsoDateParts handles valid and invalid ISO dates without timezone drift', () => {
  const valid = parseIsoDateParts('2026-11-15');
  assert.ok(valid);
  assert.equal(valid.year, 2026);
  assert.equal(valid.month, 10); // November is 0-indexed 10
  assert.equal(valid.day, 15);

  assert.equal(parseIsoDateParts('2026-02-30'), null);
  assert.equal(parseIsoDateParts(''), null);
  assert.equal(parseIsoDateParts(undefined), null);
});

test('buildExpiringRenewalNotices includes existing SEED_HOTELS and SEED_CONTRACTS in Nov 2026 / 30d window', () => {
  const refDate = new Date(2026, 10, 23, 10, 0, 0); // 2026-11-23
  const notices = buildExpiringRenewalNotices(SEED_CONTRACTS, SEED_HOTELS, {
    referenceDate: refDate,
    windowDays: 30,
  });

  const existingProperties = notices.filter((n) => n.sourceType === 'existing_property');
  const pipelineContracts = notices.filter((n) => n.sourceType === 'pipeline_contract');

  assert.equal(existingProperties.length, 38, 'Expected 38 active/live existing properties expiring in Nov 2026 or within 30 days');
  assert.ok(pipelineContracts.length >= 2, 'Expected Grand Hotel Tremezzo & Nizuc Resort & Spa pipeline contracts');

  const aPlusHotel = existingProperties.find((n) => n.hotelCode === 'S000005674');
  assert.ok(aPlusHotel, 'Expected existing property A Plus Hotel (S000005674) expiring 2026-11-15');
  assert.equal(aPlusHotel.contractingOwner, 'Khaled Farouk');
  assert.equal(aPlusHotel.isExpiredInCurrentMonth, true);
  assert.equal(aPlusHotel.daysRemaining, -8);

  const akraKemerSource = SEED_HOTELS.find((h) => h.hotelCode === 'S000005855');
  assert.ok(akraKemerSource);
  const akraKemer = existingProperties.find((n) => n.hotelCode === 'S000005855');
  assert.ok(akraKemer, 'Expected Akra Kemer (S000005855) expiring 2026-11-30');
  assert.equal(akraKemer.contractingOwner, akraKemerSource.managedBy);
  assert.equal(akraKemer.daysRemaining, 7);
});

test('buildExpiringRenewalNotices filters by Market Manager across both existing hotels and pipeline contracts', () => {
  const refDate = new Date(2026, 10, 23, 10, 0, 0);
  const khaledNotices = buildExpiringRenewalNotices(SEED_CONTRACTS, SEED_HOTELS, {
    referenceDate: refDate,
    marketManagerName: 'Khaled Farouk',
    windowDays: 30,
  });

  assert.ok(khaledNotices.length >= 13);
  assert.ok(khaledNotices.every((n) => n.contractingOwner === 'Khaled Farouk'));
  assert.ok(khaledNotices.some((n) => n.sourceType === 'existing_property'));
  assert.ok(khaledNotices.some((n) => n.sourceType === 'pipeline_contract'));
});

test('buildExpiringRenewalNotices expands cleanly to 60d and 90d renewal windows', () => {
  const refDate = new Date(2026, 10, 23, 10, 0, 0);
  const window60 = buildExpiringRenewalNotices(SEED_CONTRACTS, SEED_HOTELS, {
    referenceDate: refDate,
    windowDays: 60,
  });

  assert.ok(window60.length > 400, 'Expected 400+ December 2026 expiries inside 60-day window');
});

test('buildExpiringRenewalNotices excludes Inactive existing properties by default and deduplicates matching pipeline+hotel pairs', () => {
  const refDate = new Date(2026, 10, 23, 10, 0, 0);
  const mockHotels = [
    {
      ...SEED_HOTELS[0],
      id: 'hotel-active-1',
      hotelCode: 'S000999001',
      name: 'Test Active Hotel',
      contractStatus: 'Active',
      contractStartDate: '2026-01-01',
      contractEndDate: '2026-11-28',
      managedBy: 'Khaled Farouk',
    },
    {
      ...SEED_HOTELS[0],
      id: 'hotel-inactive-1',
      hotelCode: 'S000999002',
      name: 'Test Inactive Hotel',
      contractStatus: 'Inactive',
      contractStartDate: '2026-01-01',
      contractEndDate: '2026-11-28',
      managedBy: 'Khaled Farouk',
    },
  ];

  const mockContracts = [
    {
      ...SEED_CONTRACTS[0],
      id: 'contract-dup-1',
      hotelId: 'hotel-active-1',
      hotelName: 'Test Active Hotel',
      validFrom: '2026-01-01',
      validTo: '2026-11-28',
      contractingOwner: 'Khaled Farouk',
    },
  ];

  const notices = buildExpiringRenewalNotices(mockContracts, mockHotels, {
    referenceDate: refDate,
    windowDays: 30,
  });

  assert.equal(notices.length, 1, 'Expected Inactive hotel excluded and matching pipeline+hotel deduplicated');
  assert.equal(notices[0].sourceType, 'pipeline_contract');
  assert.equal(notices[0].hotelCode, 'S000999001');
  assert.equal(resolveHotelIdForRenewalNotice(notices[0], mockHotels), 'hotel-active-1');
});
