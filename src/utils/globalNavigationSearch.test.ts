import test from 'node:test';
import assert from 'node:assert/strict';
import type { ContractPromotionItem, HotelAccount } from '../types/crm.ts';
import {
  matchesContractNavigationSearch,
  matchesHotelNavigationSearch,
  searchNavigationItems,
} from './globalNavigationSearch.ts';

const sampleContracts: ContractPromotionItem[] = [
  {
    id: 'CNT-101',
    hotelId: 'htl-1',
    hotelName: 'Rixos Premium Seagate Sharm El Sheikh',
    destinationCity: 'Sharm El Sheikh',
    destinationCountry: 'Egypt',
    contractType: 'flash_sale_promo',
    title: 'Red Sea Winter All-Inclusive Premium Promo',
    stage: 'assigned_to_sourcing',
    priority: 'urgent',
    currency: 'USD',
    approachedBy: 'Mohamed Badawy',
    contractingOwner: 'Mohamed Badawy',
    sourcingDataEntryAgent: 'Mostafa Said',
    validFrom: '2026-11-01',
    validTo: '2027-03-31',
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-11-01T10:00:00Z',
    checklist: [],
    auditLog: [],
    comments: [],
    totalPoints: 5,
  } as unknown as ContractPromotionItem,
  {
    id: 'CNT-102',
    hotelId: 'htl-2',
    hotelName: 'Grand Hotel Tremezzo',
    destinationCity: 'Lake Como',
    destinationCountry: 'Italy',
    contractType: 'annual_contract',
    title: 'Annual FIT Agreement 2026/2027',
    stage: 'live_on_platform',
    priority: 'high',
    currency: 'EUR',
    approachedBy: 'Khaled Farouk',
    contractingOwner: 'Khaled Farouk',
    sourcingDataEntryAgent: 'Farah Hesham',
    sourcingQcAgent: 'Farah Sobhy',
    validFrom: '2026-01-01',
    validTo: '2026-12-31',
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-05T10:00:00Z',
    checklist: [],
    auditLog: [],
    comments: [],
    totalPoints: 10,
  } as unknown as ContractPromotionItem,
];

const sampleHotels: HotelAccount[] = [
  {
    id: 'htl-1',
    name: 'Rixos Premium Seagate Sharm El Sheikh',
    hotelCode: 'S000001459',
    city: 'Sharm El Sheikh',
    country: 'Egypt',
    starRating: 5,
    currency: 'USD',
    managedBy: 'Mohamed Badawy',
    contractStatus: 'Active',
    contacts: [{ name: 'Ahmed Samir', email: 'ahmed@rixos.com', phone: '+201000', role: 'DOS' }],
  } as unknown as HotelAccount,
  {
    id: 'htl-3',
    name: 'Atlantis The Royal',
    hotelCode: 'S000009999',
    city: 'Dubai',
    country: 'United Arab Emirates',
    starRating: 5,
    currency: 'AED',
    managedBy: 'Amir Essam',
    contractStatus: 'Active',
    contacts: [],
  } as unknown as HotelAccount,
];

test('matchesContractNavigationSearch matches hotel name, ID, MM owner, city, and sourcing agent', () => {
  assert.equal(matchesContractNavigationSearch(sampleContracts[0], 'Rixos'), true);
  assert.equal(matchesContractNavigationSearch(sampleContracts[0], 'CNT-101'), true);
  assert.equal(matchesContractNavigationSearch(sampleContracts[0], 'Mohamed Badawy'), true);
  assert.equal(matchesContractNavigationSearch(sampleContracts[0], 'Mostafa Said'), true);
  assert.equal(matchesContractNavigationSearch(sampleContracts[0], 'Tokyo'), false);
});

test('matchesHotelNavigationSearch matches name, hotelCode, city, manager, and contact', () => {
  assert.equal(matchesHotelNavigationSearch(sampleHotels[0], 'S000001459'), true);
  assert.equal(matchesHotelNavigationSearch(sampleHotels[0], 'Ahmed Samir'), true);
  assert.equal(matchesHotelNavigationSearch(sampleHotels[1], 'Atlantis'), true);
  assert.equal(matchesHotelNavigationSearch(sampleHotels[1], 'Paris'), false);
});

test('searchNavigationItems returns both contracts and hotels for Head of Contracting', () => {
  const res = searchNavigationItems('Rixos', {
    contracts: sampleContracts,
    hotels: sampleHotels,
    currentUser: { id: 'head-1', name: 'Amer Alnajjar', role: 'head_of_contracting' },
  });
  assert.equal(res.contracts.length, 1);
  assert.equal(res.hotels.length, 1);
  assert.equal(res.hotels[0].portfolioStatus, 'Under Loading');
  assert.equal(res.totalCount, 2);
});

test('searchNavigationItems hides hotels and isolates contracts for Sourcing Data Entry specialists', () => {
  const res = searchNavigationItems('Grand', {
    contracts: sampleContracts,
    hotels: sampleHotels,
    currentUser: { id: 'de-1', name: 'Mostafa Said', role: 'sourcing_data_entry' },
  });
  // Mostafa Said is not assigned to CNT-102 (Farah Hesham is) and has no hotel tab access
  assert.equal(res.contracts.length, 0);
  assert.equal(res.hotels.length, 0);

  const ownRes = searchNavigationItems('Rixos', {
    contracts: sampleContracts,
    hotels: sampleHotels,
    currentUser: { id: 'de-1', name: 'Mostafa Said', role: 'sourcing_data_entry' },
  });
  assert.equal(ownRes.contracts.length, 1);
  assert.equal(ownRes.hotels.length, 0);
});

test('searchNavigationItems restricts Market Managers strictly to their own hotels and deals', () => {
  const mohamed = { id: 'mm-1', name: 'Mohamed Badawy', role: 'contracting' };

  const ownHotelRes = searchNavigationItems('Rixos', {
    contracts: sampleContracts,
    hotels: sampleHotels,
    currentUser: mohamed,
  });
  assert.equal(ownHotelRes.contracts.length, 1);
  assert.equal(ownHotelRes.hotels.length, 1);

  const peerHotelRes = searchNavigationItems('Atlantis', {
    contracts: sampleContracts,
    hotels: sampleHotels,
    currentUser: mohamed,
  });
  assert.equal(peerHotelRes.contracts.length, 0);
  assert.equal(peerHotelRes.hotels.length, 0);

  const peerContractRes = searchNavigationItems('Grand Hotel Tremezzo', {
    contracts: sampleContracts,
    hotels: sampleHotels,
    currentUser: mohamed,
  });
  assert.equal(peerContractRes.contracts.length, 0);
  assert.equal(peerContractRes.hotels.length, 0);
});

