import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeBaseHotelStatus,
  normalizePortfolioHotelStatus,
  isOpenSourcingTicketForHotel,
  hasOpenSourcingTicket,
  resolveHotelPortfolioStatus,
  PORTFOLIO_HOTEL_STATUS_OPTIONS,
  EDITABLE_HOTEL_STATUS_OPTIONS,
} from './hotelStatus.ts';

test('Portfolio hotel status options strictly allow Active, Inactive, and Under Loading', () => {
  assert.deepEqual([...PORTFOLIO_HOTEL_STATUS_OPTIONS], ['Active', 'Inactive', 'Under Loading']);
  assert.deepEqual([...EDITABLE_HOTEL_STATUS_OPTIONS], ['Active', 'Inactive', 'Under Loading']);
});

test('normalizeBaseHotelStatus merges Live and stale Under Loading into Active while preserving Inactive', () => {
  assert.equal(normalizeBaseHotelStatus('Active'), 'Active');
  assert.equal(normalizeBaseHotelStatus('Live'), 'Active');
  assert.equal(normalizeBaseHotelStatus('live'), 'Active');
  assert.equal(normalizeBaseHotelStatus('Under Loading'), 'Active');
  assert.equal(normalizeBaseHotelStatus(undefined), 'Active');
  assert.equal(normalizeBaseHotelStatus(''), 'Active');
  assert.equal(normalizeBaseHotelStatus('Inactive'), 'Inactive');
  assert.equal(normalizeBaseHotelStatus('inactive'), 'Inactive');
});

test('isOpenSourcingTicketForHotel detects open sourcing stages by hotelId or hotelName and excludes live/approached', () => {
  const hotel = { id: 'h-101', name: 'DoubleTree by Hilton Yerevan City Centre' };

  assert.equal(
    isOpenSourcingTicketForHotel(
      { hotelId: 'h-101', hotelName: 'DoubleTree by Hilton Yerevan City Centre', stage: 'assigned_to_sourcing' },
      hotel
    ),
    true
  );
  assert.equal(
    isOpenSourcingTicketForHotel(
      { hotelId: '', hotelName: 'doubletree by hilton yerevan city centre', stage: 'sourcing_data_entry' },
      hotel
    ),
    true
  );
  assert.equal(
    isOpenSourcingTicketForHotel(
      { hotelId: 'h-101', hotelName: 'Other', stage: 'sourcing_qc' },
      hotel
    ),
    true
  );
  assert.equal(
    isOpenSourcingTicketForHotel(
      { hotelId: 'h-101', hotelName: 'Other', stage: 'revision_needed' },
      hotel
    ),
    true
  );
  assert.equal(
    isOpenSourcingTicketForHotel(
      { hotelId: 'h-101', hotelName: 'DoubleTree by Hilton Yerevan City Centre', stage: 'live_on_platform' },
      hotel
    ),
    false
  );
  assert.equal(
    isOpenSourcingTicketForHotel(
      { hotelId: 'h-101', hotelName: 'DoubleTree by Hilton Yerevan City Centre', stage: 'contracting_approached' },
      hotel
    ),
    false
  );
});

test('resolveHotelPortfolioStatus returns Active, Inactive, or Under Loading based on open sourcing tickets', () => {
  const activeHotel = { id: 'h-1', name: 'Hotel One', contractStatus: 'Active' };
  const liveHotel = { id: 'h-2', name: 'Hotel Two', contractStatus: 'Live' };
  const inactiveHotel = { id: 'h-3', name: 'Hotel Three', contractStatus: 'Inactive' };
  const staleUnderLoadingHotel = { id: 'h-4', name: 'Hotel Four', contractStatus: 'Under Loading' };

  const contracts = [
    { hotelId: 'h-1', hotelName: 'Hotel One', stage: 'sourcing_data_entry' as const },
    { hotelId: 'h-2', hotelName: 'Hotel Two', stage: 'live_on_platform' as const },
  ];

  // Open sourcing ticket overrides Active -> Under Loading
  assert.equal(resolveHotelPortfolioStatus(activeHotel, contracts), 'Under Loading');
  // Live hotel with only live_on_platform contract -> Active
  assert.equal(resolveHotelPortfolioStatus(liveHotel, contracts), 'Active');
  // Inactive hotel remains Inactive
  assert.equal(resolveHotelPortfolioStatus(inactiveHotel, contracts), 'Inactive');
  // Legacy Under Loading without any open ticket normalizes to Active
  assert.equal(resolveHotelPortfolioStatus(staleUnderLoadingHotel, contracts), 'Active');

  // Once the open ticket moves to live_on_platform, status returns to Active
  const settledContracts = [
    { hotelId: 'h-1', hotelName: 'Hotel One', stage: 'live_on_platform' as const },
  ];
  assert.equal(hasOpenSourcingTicket(activeHotel, settledContracts), false);
  assert.equal(resolveHotelPortfolioStatus(activeHotel, settledContracts), 'Active');
});

test('normalizePortfolioHotelStatus and manualStatusOverride support Quick Update across all 3 statuses', () => {
  assert.equal(normalizePortfolioHotelStatus('Active'), 'Active');
  assert.equal(normalizePortfolioHotelStatus('Inactive'), 'Inactive');
  assert.equal(normalizePortfolioHotelStatus('Under Loading'), 'Under Loading');
  assert.equal(normalizePortfolioHotelStatus('under loading'), 'Under Loading');
  assert.equal(normalizePortfolioHotelStatus('Live'), 'Active');

  const openTicketContracts = [
    { hotelId: 'h-10', hotelName: 'Hotel Ten', stage: 'sourcing_data_entry' as const },
  ];

  // Supervisor manually sets a hotel with no open ticket to Under Loading
  assert.equal(
    resolveHotelPortfolioStatus(
      { id: 'h-11', name: 'Hotel Eleven', contractStatus: 'Under Loading', manualStatusOverride: 'Under Loading' },
      []
    ),
    'Under Loading'
  );

  // Supervisor manually overrides an open-ticket hotel back to Active
  assert.equal(
    resolveHotelPortfolioStatus(
      { id: 'h-10', name: 'Hotel Ten', contractStatus: 'Active', manualStatusOverride: 'Active' },
      openTicketContracts
    ),
    'Active'
  );

  // Supervisor manually sets hotel to Inactive
  assert.equal(
    resolveHotelPortfolioStatus(
      { id: 'h-10', name: 'Hotel Ten', contractStatus: 'Inactive', manualStatusOverride: 'Inactive' },
      openTicketContracts
    ),
    'Inactive'
  );
});
