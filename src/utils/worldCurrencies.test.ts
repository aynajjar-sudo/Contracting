import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_WORLD_CURRENCIES,
  PRIMARY_WORLD_CURRENCIES,
  OTHER_WORLD_CURRENCIES,
  getWorldCurrencyByCode,
} from '../data/worldCurrencies.ts';
import { formatCurrency } from './crmLogic.ts';

test('ALL_WORLD_CURRENCIES covers comprehensive ISO 4217 world currencies without duplicates', () => {
  assert.ok(ALL_WORLD_CURRENCIES.length >= 150, `Expected >= 150 currencies, got ${ALL_WORLD_CURRENCIES.length}`);
  const codes = ALL_WORLD_CURRENCIES.map((c) => c.code);
  const uniqueCodes = new Set(codes);
  assert.equal(uniqueCodes.size, ALL_WORLD_CURRENCIES.length, 'Currency codes must be unique');

  // Verify key regional & global currencies exist
  for (const required of ['AED', 'USD', 'EUR', 'GBP', 'SAR', 'QAR', 'KWD', 'BHD', 'OMR', 'EGP', 'JOD', 'JPY', 'CNY', 'CHF', 'INR', 'AUD', 'CAD', 'ZAR', 'BRL', 'TRY', 'MAD', 'THB', 'SGD']) {
    assert.ok(getWorldCurrencyByCode(required), `Missing required world currency ${required}`);
  }
});

test('PRIMARY_WORLD_CURRENCIES and OTHER_WORLD_CURRENCIES partition ALL_WORLD_CURRENCIES cleanly', () => {
  assert.equal(
    PRIMARY_WORLD_CURRENCIES.length + OTHER_WORLD_CURRENCIES.length,
    ALL_WORLD_CURRENCIES.length
  );
  const combined = new Set([
    ...PRIMARY_WORLD_CURRENCIES.map((c) => c.code),
    ...OTHER_WORLD_CURRENCIES.map((c) => c.code),
  ]);
  assert.equal(combined.size, ALL_WORLD_CURRENCIES.length);
});

test('formatCurrency safely formats all ISO 4217 world currencies without throwing', () => {
  for (const cur of ALL_WORLD_CURRENCIES) {
    const formatted = formatCurrency(12500, cur.code);
    assert.ok(formatted.length > 0, `Empty format output for ${cur.code}`);
  }
});
