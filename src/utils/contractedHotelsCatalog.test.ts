import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_HOTELS } from '../data/seedData.ts';
import { GLOBAL_AVAILABLE_HOTELS } from '../data/globalHotelsCatalog.ts';
import { filterHotelsCascade, getAvailableCountries } from './crmLogic.ts';

test('SEED_HOTELS contains exact 1,084 properties from Product_list_Nov_2026 PDF and zero legacy hotels', () => {
  assert.equal(SEED_HOTELS.length, 1084);
  assert.equal(GLOBAL_AVAILABLE_HOTELS.length, 0);

  const legacyNames = new Set([
    'atlantis the royal',
    'grand hotel tremezzo',
    'burj al arab jumeirah',
    'armani hotel dubai',
    'shinjuku granbell luxury hotel',
  ]);

  for (const h of SEED_HOTELS) {
    assert.equal(legacyNames.has(h.name.toLowerCase()), false, `Unexpected legacy hotel: ${h.name}`);
    assert.ok(h.name.trim().length > 0, `Missing name on ${h.id}`);
    assert.ok(h.country.trim().length > 0, `Missing country on ${h.id}`);
    assert.ok(h.city.trim().length > 0, `Missing city on ${h.id}`);
    assert.equal(h.city.includes('#VALUE!'), false, `Unfixed #VALUE! city on ${h.name}`);
    assert.ok(h.starRating >= 1 && h.starRating <= 5, `Invalid starRating on ${h.name}`);
    assert.ok(h.managedBy && h.managedBy.trim().length > 0, `Missing managedBy on ${h.name}`);
    assert.ok(h.contractStartDate && h.contractStartDate.trim().length > 0, `Missing fromDate on ${h.name}`);
    assert.ok(h.contractEndDate && h.contractEndDate.trim().length > 0, `Missing endDate on ${h.name}`);
    assert.ok(h.contractStatus && h.contractStatus.trim().length > 0, `Missing status on ${h.name}`);
  }

  const countries = getAvailableCountries(SEED_HOTELS);
  assert.equal(countries.length, 56);
});

test('Spot checks verify hotelCode, dates, managedBy, city fixes, and multi-email contacts', () => {
  const doubleTree = SEED_HOTELS.find((h) => h.hotelCode === 'S000001459');
  assert.ok(doubleTree);
  assert.equal(doubleTree.name, 'DoubleTree by Hilton Yerevan City Centre');
  assert.equal(doubleTree.countryCode, 'AM');
  assert.equal(doubleTree.contractStartDate, '2026-06-01');
  assert.equal(doubleTree.contractEndDate, '2027-02-28');
  assert.equal(doubleTree.managedBy, 'Khaled Farouk');
  assert.equal(doubleTree.contractType, 'Renewal');
  assert.equal(doubleTree.contacts[0].email, 'Aida.Tadevosyan@Hilton.com');

  const leaderAlMuna = SEED_HOTELS.find((h) => h.hotelCode === 'S000073987');
  assert.ok(leaderAlMuna);
  assert.equal(leaderAlMuna.name, 'Leader Al Muna Kareem Hotel');
  assert.equal(leaderAlMuna.contacts.length, 4);
  assert.equal(leaderAlMuna.managedBy, 'Amir Essam');

  const gardenCliff = SEED_HOTELS.find((h) => h.hotelCode === 'S000001538');
  assert.ok(gardenCliff);
  assert.equal(gardenCliff.name, 'Garden Cliff Resort & Spa');

  const veranda = SEED_HOTELS.find((h) => h.hotelCode === 'S000007001');
  assert.ok(veranda);
  assert.equal(veranda.name, 'Veranda Resorts & Villas Hua Hin Cha Am');

  const bono = SEED_HOTELS.find((h) => h.hotelCode === 'S000006070');
  assert.ok(bono);
  assert.equal(bono.name, 'Hotel Bono by Aycon');

  const niceHotel = SEED_HOTELS.find((h) => h.name === 'Anantara Plaza Nice Hotel');
  assert.ok(niceHotel);
  assert.equal(niceHotel.city, 'Nice');

  const petraHotel = SEED_HOTELS.find((h) => h.name === 'La Maison Hotel Petra');
  assert.ok(petraHotel);
  assert.equal(petraHotel.city, 'Petra');
});

test('filterHotelsCascade searches hotelCode, manager, status, contact emails, and 1-5 star ratings', () => {
  const byCode = filterHotelsCascade(SEED_HOTELS, { searchQuery: 'S000001459' });
  assert.equal(byCode.length, 1);
  assert.equal(byCode[0].name, 'DoubleTree by Hilton Yerevan City Centre');

  const byEmail = filterHotelsCascade(SEED_HOTELS, { searchQuery: 'reservation1.madinah@mkleader.com' });
  assert.equal(byEmail.length, 1);
  assert.equal(byEmail[0].hotelCode, 'S000073987');

  const byManager = filterHotelsCascade(SEED_HOTELS, { managedBy: 'Amir Essam' });
  assert.ok(byManager.length > 0);
  assert.ok(byManager.every((h) => h.managedBy === 'Amir Essam'));

  const byOneStar = filterHotelsCascade(SEED_HOTELS, { starRating: 1 });
  assert.equal(byOneStar.length, 2);
});
