import test from 'node:test';
import assert from 'node:assert/strict';
import type { HotelAccount } from '../types/crm.ts';
import {
  SEED_LOST_HOTELS,
  validateRemovalReason,
  buildLostHotelRecord,
  restoreLostHotelToAccount,
  getAvailableLostHotelMonths,
  filterLostHotelsMonthlyReport,
  summarizeLostHotelsReport,
  formatMonthKeyLabel,
} from './lostHotels.ts';

const SAMPLE_HOTEL: HotelAccount = {
  id: 'hotel-sample-1',
  hotelCode: 'S000005674',
  countryCode: 'GE',
  name: 'A Plus Hotel',
  chain: 'Independent Hotel',
  starRating: 4,
  country: 'Georgia',
  city: 'Tbilisi',
  region: 'EMEA',
  address: 'Tbilisi Center, Georgia',
  activeContractsCount: 1,
  contractStartDate: '2026-01-01',
  contractEndDate: '2026-12-31',
  contractStatus: 'Active',
  managedBy: 'Khaled Farouk',
  contractType: 'New',
  contacts: [
    {
      id: 'hc-1',
      name: 'Nino Beridze',
      role: 'Sales Manager',
      email: 'sales@aplus.ge',
      phone: '+995 32 200 1010',
    },
  ],
};

test('validateRemovalReason enforces non-empty meaningful explanation', () => {
  assert.equal(validateRemovalReason('').valid, false);
  assert.equal(validateRemovalReason('    ').valid, false);
  assert.equal(validateRemovalReason('no').valid, false);

  const ok = validateRemovalReason('  Property stopped wholesale distribution  ');
  assert.equal(ok.valid, true);
  assert.equal(ok.trimmed, 'Property stopped wholesale distribution');
});

test('buildLostHotelRecord captures full hotel snapshot, reason, actor, and monthKey', () => {
  const rec = buildLostHotelRecord(
    SAMPLE_HOTEL,
    'Hotel shifted to direct B2C only',
    { name: 'Khaled Farouk', role: 'contracting' },
    '2026-11-23T10:00:00.000Z'
  );

  assert.equal(rec.hotelId, 'hotel-sample-1');
  assert.equal(rec.hotelCode, 'S000005674');
  assert.equal(rec.hotelName, 'A Plus Hotel');
  assert.equal(rec.managedBy, 'Khaled Farouk');
  assert.equal(rec.removalReason, 'Hotel shifted to direct B2C only');
  assert.equal(rec.removedBy, 'Khaled Farouk');
  assert.equal(rec.removedByRole, 'contracting');
  assert.equal(rec.monthKey, '2026-11');

  const restored = restoreLostHotelToAccount(rec);
  assert.equal(restored.id, SAMPLE_HOTEL.id);
  assert.equal(restored.name, SAMPLE_HOTEL.name);
  assert.equal(restored.hotelCode, SAMPLE_HOTEL.hotelCode);
});

test('filterLostHotelsMonthlyReport and summarizeLostHotelsReport slice monthly report accurately', () => {
  const extraNov = buildLostHotelRecord(
    SAMPLE_HOTEL,
    'Competitor rate undercutting unresolved',
    { name: 'Khaled Farouk', role: 'contracting' },
    '2026-11-23T12:00:00.000Z'
  );
  const all = [extraNov, ...SEED_LOST_HOTELS];

  const months = getAvailableLostHotelMonths(all, '2026-11');
  assert.deepEqual(months, ['2026-11', '2026-10']);
  assert.equal(formatMonthKeyLabel('2026-11'), 'November 2026');

  const novOnly = filterLostHotelsMonthlyReport(all, { monthKey: '2026-11' });
  assert.equal(novOnly.length, 3);
  assert.equal(novOnly[0].hotelCode, 'S000005674'); // newest first

  const khaledSearch = filterLostHotelsMonthlyReport(all, {
    monthKey: '2026-11',
    managedBy: 'Khaled Farouk',
    searchQuery: 'undercutting',
  });
  assert.equal(khaledSearch.length, 1);
  assert.equal(khaledSearch[0].hotelName, 'A Plus Hotel');

  const summary = summarizeLostHotelsReport(novOnly, all, 1083);
  assert.equal(summary.totalLostInScope, 3);
  assert.equal(summary.totalLostAllTime, 4);
  assert.equal(summary.uniqueCountriesCount, 3);
  assert.equal(summary.uniqueManagersCount, 3);
  assert.equal(summary.byManager[0].count, 1);
});

test('restoreLostHotelToAccount reactivates Inactive lost hotels and applies new contract overrides on recall', () => {
  const inactiveSeed = SEED_LOST_HOTELS[0]; // Al Marina Corniche Suites (Inactive, Mohamed Badawy)
  assert.equal(inactiveSeed.contractStatus, 'Inactive');

  // Default recall converts Inactive -> Active
  const defaultRecalled = restoreLostHotelToAccount(inactiveSeed);
  assert.equal(defaultRecalled.contractStatus, 'Active');
  assert.equal(defaultRecalled.managedBy, 'Mohamed Badawy');

  // Recall with new Market Manager and new future contract dates
  const customRecalled = restoreLostHotelToAccount(inactiveSeed, {
    managedBy: 'Khaled Farouk',
    contractStartDate: '2027-01-01',
    contractEndDate: '2027-12-31',
    contractStatus: 'Under Loading',
    contractType: 'New',
  });
  assert.equal(customRecalled.id, inactiveSeed.hotelId);
  assert.equal(customRecalled.name, inactiveSeed.hotelName);
  assert.equal(customRecalled.managedBy, 'Khaled Farouk');
  assert.equal(customRecalled.recommendedMarketManager, 'Khaled Farouk');
  assert.equal(customRecalled.contractStartDate, '2027-01-01');
  assert.equal(customRecalled.contractEndDate, '2027-12-31');
  assert.equal(customRecalled.contractStatus, 'Under Loading');
  assert.equal(customRecalled.contractType, 'New');
});
