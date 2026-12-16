import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateContractValidity } from './validityHelper.ts';

test('calculateContractValidity accurately marks active contract with remaining days', () => {
  const ref = new Date('2026-11-06T12:00:00Z');
  const res = calculateContractValidity('2026-10-01', '2027-03-31', ref);
  assert.equal(res.status, 'active');
  assert.ok(res.daysRemaining > 100);
  assert.ok(res.formattedRange.includes('2026') && res.formattedRange.includes('2027'));
});

test('calculateContractValidity detects expiring soon contracts under 30 days', () => {
  const ref = new Date('2026-11-06T12:00:00Z');
  const res = calculateContractValidity('2026-10-01', '2026-11-20', ref);
  assert.equal(res.status, 'expiring_soon');
  assert.ok(res.daysRemaining <= 30 && res.daysRemaining > 0);
  assert.ok(res.statusLabel.includes('Expiring soon'));
});

test('calculateContractValidity handles expired contracts safely', () => {
  const ref = new Date('2026-11-06T12:00:00Z');
  const res = calculateContractValidity('2026-08-01', '2026-10-31', ref);
  assert.equal(res.status, 'expired');
  assert.equal(res.daysRemaining, 0);
});
