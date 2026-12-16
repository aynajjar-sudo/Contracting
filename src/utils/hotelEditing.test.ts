import test from 'node:test';
import assert from 'node:assert/strict';
import type { HotelAccount } from '../types/crm.ts';
import {
  getEditHotelCountryOptions,
  getEditHotelCityOptions,
  getGlobalHotelChainOptions,
} from './hotelEditing.ts';

const SAMPLE_HOTELS: HotelAccount[] = [
  {
    id: 'h1',
    name: 'Atlantis The Royal',
    chain: 'Kerzner International',
    starRating: 5,
    country: 'United Arab Emirates',
    city: 'Dubai',
    region: 'EMEA',
    contacts: [],
    address: 'Palm Jumeirah',
    activeContractsCount: 1,
  },
  {
    id: 'h2',
    name: 'Boutique Pearl Oman',
    chain: 'Custom boutique Gulf Chain',
    starRating: 4,
    country: 'Oman',
    city: 'Khasab',
    region: 'EMEA',
    contacts: [],
    address: 'Musandam',
    activeContractsCount: 0,
  },
];

test('getEditHotelCityOptions returns UAE cities for United Arab Emirates', () => {
  const cities = getEditHotelCityOptions('United Arab Emirates', SAMPLE_HOTELS);
  assert.ok(cities.includes('Dubai'));
  assert.ok(cities.includes('Abu Dhabi'));
  assert.ok(cities.includes('Ras Al Khaimah'));
  assert.ok(!cities.includes('Paris'));
});

test('getEditHotelCityOptions merges dataset cities and preserved city for a country', () => {
  const cities = getEditHotelCityOptions('Oman', SAMPLE_HOTELS, 'Muscat');
  assert.ok(cities.includes('Muscat'));
  assert.ok(cities.includes('Khasab'));
});

test('getEditHotelCountryOptions preserves non-standard country and includes world countries', () => {
  const countries = getEditHotelCountryOptions('Custom Territory');
  assert.ok(countries.includes('United Arab Emirates'));
  assert.ok(countries.includes('France'));
  assert.ok(countries.includes('Custom Territory'));
});

test('getGlobalHotelChainOptions puts Independent Hotel first and includes global + existing chains', () => {
  const chains = getGlobalHotelChainOptions(SAMPLE_HOTELS, 'Boutique Heritage Brand');
  assert.equal(chains[0], 'Independent Hotel');
  assert.ok(chains.includes('Marriott International'));
  assert.ok(chains.includes('Hilton Worldwide'));
  assert.ok(chains.includes('Accor'));
  assert.ok(chains.includes('Four Seasons Hotels and Resorts'));
  assert.ok(chains.includes('Custom boutique Gulf Chain'));
  assert.ok(chains.includes('Boutique Heritage Brand'));
});
