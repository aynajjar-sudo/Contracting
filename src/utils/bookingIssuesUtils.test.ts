import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getBookingIssueCountryOptions,
  getBookingIssueCityOptions,
  getHotelAutoSuggestions,
  validateBookingIssueForm,
} from './bookingIssuesUtils.ts';

describe('bookingIssuesUtils', () => {
  it('merges world countries and partner hotel countries without duplicates', () => {
    const options = getBookingIssueCountryOptions([
      { country: 'United Arab Emirates' },
      { country: 'Customland' },
    ]);
    assert.ok(options.includes('United Arab Emirates'));
    assert.ok(options.includes('Saudi Arabia'));
    assert.ok(options.includes('Customland'));
    const uaeCount = options.filter((c) => c.toLowerCase() === 'united arab emirates').length;
    assert.equal(uaeCount, 1);
  });

  it('returns city dropdown options for a country and merges hotel cities', () => {
    const cities = getBookingIssueCityOptions('United Arab Emirates', [
      { country: 'United Arab Emirates', city: 'Hatta' },
    ]);
    assert.ok(cities.includes('Dubai'));
    assert.ok(cities.includes('Abu Dhabi'));
    assert.ok(cities.includes('Hatta'));
  });

  it('filters hotel auto-suggestions by query, country, and city', () => {
    const sample = [
      { id: '1', name: 'Atlantis The Palm', city: 'Dubai', country: 'United Arab Emirates' },
      { id: '2', name: 'Makkah Clock Royal Tower', city: 'Makkah', country: 'Saudi Arabia' },
      { id: '3', name: 'Ritz Paris', city: 'Paris', country: 'France' },
    ];
    assert.equal(getHotelAutoSuggestions('atlantis', '', '', sample).length, 1);
    assert.equal(getHotelAutoSuggestions('', 'Saudi Arabia', '', sample).length, 1);
    assert.equal(getHotelAutoSuggestions('', 'United Arab Emirates', 'Abu Dhabi', sample).length, 0);
  });

  it('requires financial loss > 0 when bookingStatus is confirmed_with_loss', () => {
    const base = {
      bookingRef: 'BK-9921',
      hotelName: 'Atlantis The Palm',
      country: 'United Arab Emirates',
      city: 'Dubai',
      bookingStatus: 'confirmed_with_loss' as const,
      errorDescription: 'Rate mismatch on extranet',
    };

    assert.equal(validateBookingIssueForm({ ...base, loss: '' }).valid, false);
    assert.equal(validateBookingIssueForm({ ...base, loss: 0 }).valid, false);
    assert.equal(validateBookingIssueForm({ ...base, loss: -50 }).valid, false);
    assert.equal(validateBookingIssueForm({ ...base, loss: 425 }).valid, true);
  });

  it('allows empty or zero loss when bookingStatus is cancelled or confirmed_without_loss', () => {
    const base = {
      bookingRef: 'BK-9922',
      hotelName: 'Ritz Paris',
      country: 'France',
      city: 'Paris',
      errorDescription: 'Guest cancelled prior to cutoff',
    };

    assert.equal(
      validateBookingIssueForm({ ...base, bookingStatus: 'confirmed_without_loss', loss: '' }).valid,
      true
    );
    assert.equal(
      validateBookingIssueForm({ ...base, bookingStatus: 'cancelled', loss: 0 }).valid,
      true
    );
  });
});
