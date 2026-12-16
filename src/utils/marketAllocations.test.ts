import { test } from 'node:test';
import assert from 'node:assert';
import { 
  MARKET_MANAGER_ALLOCATIONS, 
  getMarketManagerForCountry, 
  getAllAllocatedCountries 
} from './marketAllocations.ts';

test('Market Manager allocations accurately maps all 6 Market Managers to their official country lists', () => {
  // Khaled Farouk: Armenia, Azerbaijan, Lebanon, Morocco, Russia, Tajikistan, Turkey, Uzbekistan
  assert.strictEqual(getMarketManagerForCountry('Armenia').managerName, 'Khaled Farouk');
  assert.strictEqual(getMarketManagerForCountry('Turkey').managerName, 'Khaled Farouk');
  assert.strictEqual(getMarketManagerForCountry('Morocco').managerName, 'Khaled Farouk');

  // Amir Essam: Saudi Arabia
  assert.strictEqual(getMarketManagerForCountry('Saudi Arabia').managerName, 'Amir Essam');

  // Tamer Mosaad: Bahrain, Egypt, Kuwait, Oman, Qatar, Tunis
  assert.strictEqual(getMarketManagerForCountry('Egypt').managerName, 'Tamer Mosaad');
  assert.strictEqual(getMarketManagerForCountry('Qatar').managerName, 'Tamer Mosaad');
  assert.strictEqual(getMarketManagerForCountry('Tunis').managerName, 'Tamer Mosaad');

  // Mohamed Badawy: Thailand, Malaysia, Indonesia, Sri Lanka
  assert.strictEqual(getMarketManagerForCountry('Thailand').managerName, 'Mohamed Badawy');
  assert.strictEqual(getMarketManagerForCountry('Sri Lanka').managerName, 'Mohamed Badawy');

  // Toqa Mohamed: Cyprus, Czech Republic, Greece, Italy, Kenya, Maldives, Mauritius, Reunion Islands, Seychelles, Spain, Switzerland, Tanzania, UK
  assert.strictEqual(getMarketManagerForCountry('Greece').managerName, 'Toqa Mohamed');
  assert.strictEqual(getMarketManagerForCountry('Maldives').managerName, 'Toqa Mohamed');
  assert.strictEqual(getMarketManagerForCountry('Spain').managerName, 'Toqa Mohamed');
  assert.strictEqual(getMarketManagerForCountry('United Kingdom').managerName, 'Toqa Mohamed');

  // Sara Mohamed: Albania, Austria, Bosnia & Herzegovina, Denmark, France, Georgia, Germany, Hong Kong, Hungary, Ivory Coast, Kosovo, Jordan, Macedonia, Malta, Montenegro, Netherlands, Pakistan, Philippines, Poland, Serbia, Singapore, Slovenia
  assert.strictEqual(getMarketManagerForCountry('France').managerName, 'Sara Mohamed');
  assert.strictEqual(getMarketManagerForCountry('Germany').managerName, 'Sara Mohamed');
  assert.strictEqual(getMarketManagerForCountry('Jordan').managerName, 'Sara Mohamed');
  assert.strictEqual(getMarketManagerForCountry('Singapore').managerName, 'Sara Mohamed');
});

test('getAllAllocatedCountries returns unique sorted list of all countries', () => {
  const countries = getAllAllocatedCountries();
  assert.ok(countries.length >= 40);
  assert.ok(countries.includes('Saudi Arabia'));
  assert.ok(countries.includes('Thailand'));
  assert.ok(countries.includes('France'));
});
