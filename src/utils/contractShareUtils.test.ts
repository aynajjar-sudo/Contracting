import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SHARED_BY_OPTIONS,
  HOUR_OPTIONS,
  MINUTE_OPTIONS,
  getCurrentLocalSharedDateTime,
  isValidSharedByChannel,
  isValidSharedDateTime,
  parseSharedDateTime,
  buildSharedDateTimeIso,
  formatSharedDateTimeDisplay,
} from './contractShareUtils';

test('SHARED_BY_OPTIONS strictly offers Email and WhatsApp', () => {
  assert.deepEqual([...SHARED_BY_OPTIONS], ['Email', 'WhatsApp']);
  assert.equal(isValidSharedByChannel('Email'), true);
  assert.equal(isValidSharedByChannel('WhatsApp'), true);
  assert.equal(isValidSharedByChannel('Phone'), false);
  assert.equal(isValidSharedByChannel(''), false);
});

test('HOUR_OPTIONS and MINUTE_OPTIONS cover full 24h clock', () => {
  assert.equal(HOUR_OPTIONS.length, 24);
  assert.equal(HOUR_OPTIONS[0], '00');
  assert.equal(HOUR_OPTIONS[23], '23');
  assert.equal(MINUTE_OPTIONS.length, 60);
  assert.equal(MINUTE_OPTIONS[0], '00');
  assert.equal(MINUTE_OPTIONS[59], '59');
});

test('isValidSharedDateTime validates format, calendar dates, and bounds', () => {
  assert.equal(isValidSharedDateTime('2026-11-25T09:30'), true);
  assert.equal(isValidSharedDateTime('2026-11-25 23:59'), true);
  assert.equal(isValidSharedDateTime('2024-02-29T12:00'), true);
  assert.equal(isValidSharedDateTime('2026-02-29T12:00'), false);
  assert.equal(isValidSharedDateTime('2026-13-01T10:00'), false);
  assert.equal(isValidSharedDateTime('2026-11-25T24:00'), false);
  assert.equal(isValidSharedDateTime('2026-11-25T10:60'), false);
  assert.equal(isValidSharedDateTime(''), false);
});

test('parseSharedDateTime parses valid timestamps and falls back cleanly', () => {
  const parsed = parseSharedDateTime('2026-11-25T14:45');
  assert.deepEqual(parsed, {
    date: '2026-11-25',
    year: 2026,
    month0: 10,
    day: 25,
    hour: '14',
    minute: '45',
  });

  const fallbackRef = new Date(2026, 10, 26, 8, 5);
  const fallback = parseSharedDateTime('invalid', fallbackRef);
  assert.equal(fallback.date, '2026-11-26');
  assert.equal(fallback.hour, '08');
  assert.equal(fallback.minute, '05');
});

test('buildSharedDateTimeIso and formatSharedDateTimeDisplay assemble and format cleanly', () => {
  const iso = buildSharedDateTimeIso('2026-12-03', '16', '05');
  assert.equal(iso, '2026-12-03T16:05');
  assert.equal(formatSharedDateTimeDisplay(iso), '2026-12-03 • 16:05');
  assert.equal(formatSharedDateTimeDisplay(''), 'Select Shared Date & Time');
});

test('getCurrentLocalSharedDateTime formats local Date consistently', () => {
  const sample = new Date(2026, 10, 5, 7, 9);
  assert.equal(getCurrentLocalSharedDateTime(sample), '2026-11-05T07:09');
});
