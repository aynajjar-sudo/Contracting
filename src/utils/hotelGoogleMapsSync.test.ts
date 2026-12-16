import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHotelMapsSearchQuery,
  extractLocalityAndCountryFromAddressComponents,
  computeHotelCorrectionDiff,
  buildHotelCorrectionPatch,
  isMapsQuotaError,
  mapJsSdkPlaceToMatch,
  mapRestPlaceToMatch,
} from './hotelGoogleMapsSync.ts';

describe('hotelGoogleMapsSync helpers', () => {
  it('builds a clean search query from hotel name, city, and country', () => {
    const q = buildHotelMapsSearchQuery({
      name: '  DoubleTree   by Hilton Yerevan City Centre  ',
      city: 'Yerevan',
      country: 'Armenia',
      address: '4/2 Griwor Lusavorich, Yerevan, 0015, Armenia',
    });
    assert.equal(q, 'DoubleTree by Hilton Yerevan City Centre, Yerevan, Armenia');
  });

  it('extracts city, country, and countryCode from Places API (New) addressComponents', () => {
    const parsed = extractLocalityAndCountryFromAddressComponents([
      { longText: 'Yerevan', shortText: 'Yerevan', types: ['locality', 'political'] },
      { longText: 'Armenia', shortText: 'AM', types: ['country', 'political'] },
    ]);
    assert.deepEqual(parsed, {
      city: 'Yerevan',
      country: 'Armenia',
      countryCode: 'AM',
    });
  });

  it('detects OCR/typo differences in hotel name and address', () => {
    const diff = computeHotelCorrectionDiff(
      {
        id: 'hotel-nov26-0001',
        name: 'DoubleTree by Hilton Yerevan',
        address: '4/2 Griwor Lusavorich, Yerevan, 0015, Armenia',
        city: 'Yerevan',
        country: 'Armenia',
      },
      {
        placeId: 'ChIJ_TEST_PLACE_1',
        displayName: 'DoubleTree by Hilton Hotel Yerevan City Centre',
        formattedAddress: '4/2 Grigor Lusavorich St, Yerevan 0015, Armenia',
        city: 'Yerevan',
        country: 'Armenia',
        countryCode: 'AM',
        googleMapsUri: 'https://maps.google.com/?cid=12345',
        location: { lat: 40.174, lng: 44.506 },
      }
    );

    assert.equal(diff.nameChanged, true);
    assert.equal(diff.addressChanged, true);
    assert.equal(diff.cityChanged, false);
    assert.equal(diff.countryChanged, false);
    assert.equal(diff.needsCorrection, true);
  });

  it('ignores trivial comma/whitespace formatting differences when exact match', () => {
    const diff = computeHotelCorrectionDiff(
      {
        id: 'h-2',
        name: 'Yerevan Place Hotel',
        address: 'Vazgen Sargsyan St, Yerevan, Armenia.',
        city: 'Yerevan',
        country: 'Armenia',
      },
      {
        placeId: 'ChIJ_TEST_PLACE_2',
        displayName: 'Yerevan Place Hotel',
        formattedAddress: 'Vazgen Sargsyan St,  Yerevan, Armenia',
        city: 'Yerevan',
        country: 'Armenia',
      }
    );

    assert.equal(diff.nameChanged, false);
    assert.equal(diff.addressChanged, false);
    assert.equal(diff.needsCorrection, false);
  });

  it('builds selective update patch respecting applyName and applyAddress flags', () => {
    const diff = computeHotelCorrectionDiff(
      {
        id: 'h-3',
        name: 'Old Name',
        address: 'Old Address',
        city: 'Baku',
        country: 'Azerbaijan',
      },
      {
        placeId: 'ChIJ_BAKU',
        displayName: 'Verified Baku Hotel',
        formattedAddress: '139 Alovsat Guliyev St, Baku 1000, Azerbaijan',
        city: 'Baku',
        country: 'Azerbaijan',
        countryCode: 'AZ',
        googleMapsUri: 'https://maps.google.com/?cid=999',
      }
    );

    const addressOnlyPatch = buildHotelCorrectionPatch(
      {
        name: 'Old Name',
        address: 'Old Address',
        city: 'Baku',
        country: 'Azerbaijan',
        countryCode: 'AZ',
      },
      diff,
      {
        applyName: false,
        applyAddress: true,
        verifiedAt: '2026-11-25T10:00:00.000Z',
      }
    );

    assert.equal(addressOnlyPatch.name, undefined);
    assert.equal(addressOnlyPatch.address, '139 Alovsat Guliyev St, Baku 1000, Azerbaijan');
    assert.equal(addressOnlyPatch.googlePlaceId, 'ChIJ_BAKU');
    assert.equal(addressOnlyPatch.mapsVerifiedAt, '2026-11-25T10:00:00.000Z');
  });

  it('accurately identifies quota exhaustion errors without false positives', () => {
    assert.equal(isMapsQuotaError({ status: 429 }), true);
    assert.equal(isMapsQuotaError({ error: { status: 'RESOURCE_EXHAUSTED' } }), true);
    assert.equal(isMapsQuotaError(new Error('OVER_QUERY_LIMIT')), true);
    assert.equal(isMapsQuotaError(new Error('OverQuotaMapError: limit reached')), true);

    assert.equal(isMapsQuotaError(new Error('ZERO_RESULTS')), false);
    assert.equal(isMapsQuotaError({ status: 404 }), false);
    assert.equal(isMapsQuotaError(null), false);
  });

  it('maps both JS SDK Place objects and REST Places API responses cleanly', () => {
    const jsMatch = mapJsSdkPlaceToMatch({
      id: 'place-js-1',
      displayName: 'Grand Hotel',
      formattedAddress: '10 Main St, Amman, Jordan',
      location: { lat: () => 31.95, lng: () => 35.91 },
      googleMapsURI: 'https://maps.google.com/?cid=1',
      addressComponents: [
        { longText: 'Amman', shortText: 'Amman', types: ['locality'] },
        { longText: 'Jordan', shortText: 'JO', types: ['country'] },
      ],
    });
    assert.equal(jsMatch?.placeId, 'place-js-1');
    assert.equal(jsMatch?.displayName, 'Grand Hotel');
    assert.deepEqual(jsMatch?.location, { lat: 31.95, lng: 35.91 });
    assert.equal(jsMatch?.countryCode, 'JO');

    const restMatch = mapRestPlaceToMatch({
      id: 'place-rest-1',
      displayName: { text: 'Baku Palace', languageCode: 'en' },
      formattedAddress: '16 Dilara Aliyeva, Baku, Azerbaijan',
      location: { latitude: 40.37, longitude: 49.84 },
      googleMapsUri: 'https://maps.google.com/?cid=2',
      addressComponents: [
        { longText: 'Baku', shortText: 'Baku', types: ['locality'] },
        { longText: 'Azerbaijan', shortText: 'AZ', types: ['country'] },
      ],
    });
    assert.equal(restMatch?.placeId, 'place-rest-1');
    assert.equal(restMatch?.displayName, 'Baku Palace');
    assert.deepEqual(restMatch?.location, { lat: 40.37, lng: 49.84 });
    assert.equal(restMatch?.city, 'Baku');
  });
});
