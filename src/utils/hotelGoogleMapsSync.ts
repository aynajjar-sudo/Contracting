import type { HotelAccount } from '../types/crm.ts';

export interface GoogleMapsLatLng {
  lat: number;
  lng: number;
}

export interface GoogleMapsAddressComponentLike {
  longText?: string | null;
  shortText?: string | null;
  types?: string[];
}

export interface GoogleMapsPlaceMatch {
  placeId: string;
  displayName: string;
  formattedAddress: string;
  shortFormattedAddress?: string;
  city?: string;
  country?: string;
  countryCode?: string;
  location?: GoogleMapsLatLng;
  googleMapsUri?: string;
  businessStatus?: string;
}

export interface HotelCorrectionDiff {
  hotelId: string;
  currentName: string;
  currentAddress: string;
  currentCity: string;
  currentCountry: string;
  suggestedName: string;
  suggestedAddress: string;
  suggestedCity?: string;
  suggestedCountry?: string;
  suggestedCountryCode?: string;
  nameChanged: boolean;
  addressChanged: boolean;
  cityChanged: boolean;
  countryChanged: boolean;
  needsCorrection: boolean;
  placeId: string;
  googleMapsUri?: string;
  location?: GoogleMapsLatLng;
}

/**
 * Builds a clean Places Text Search query string from a hotel record
 * without pre-filling or mutating place facts from memory.
 */
export function buildHotelMapsSearchQuery(
  hotel: Pick<HotelAccount, 'name' | 'city' | 'country' | 'address'>
): string {
  const parts = [hotel.name, hotel.city, hotel.country]
    .map((p) => (p || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  if (parts.length > 0) {
    return parts.join(', ');
  }

  return (hotel.address || '').replace(/\s+/g, ' ').trim();
}

/**
 * Extracts city, country, and ISO country code from Google Places API (New) addressComponents.
 */
export function extractLocalityAndCountryFromAddressComponents(
  components?: GoogleMapsAddressComponentLike[] | null
): { city?: string; country?: string; countryCode?: string } {
  if (!Array.isArray(components) || components.length === 0) {
    return {};
  }

  let locality: string | undefined;
  let postalTown: string | undefined;
  let adminArea2: string | undefined;
  let adminArea1: string | undefined;
  let country: string | undefined;
  let countryCode: string | undefined;

  for (const comp of components) {
    const types = comp.types || [];
    const longText = comp.longText?.trim() || undefined;
    const shortText = comp.shortText?.trim() || undefined;

    if (types.includes('locality') && longText && !locality) {
      locality = longText;
    } else if (types.includes('postal_town') && longText && !postalTown) {
      postalTown = longText;
    } else if (types.includes('administrative_area_level_2') && longText && !adminArea2) {
      adminArea2 = longText;
    } else if (types.includes('administrative_area_level_1') && longText && !adminArea1) {
      adminArea1 = longText;
    }

    if (types.includes('country')) {
      if (longText && !country) country = longText;
      if (shortText && !countryCode) countryCode = shortText.toUpperCase();
    }
  }

  return {
    city: locality || postalTown || adminArea2 || adminArea1,
    country,
    countryCode,
  };
}

/**
 * Normalizes spacing and trivial punctuation for fair comparison between CRM text
 * and Google Maps formatted values.
 */
export function normalizeComparableHotelText(value?: string | null): string {
  return (value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/\.+$/, '')
    .toLowerCase();
}

/**
 * Computes whether a hotel's stored name or address differs from the verified Google Maps Place.
 */
export function computeHotelCorrectionDiff(
  hotel: Pick<HotelAccount, 'id' | 'name' | 'address' | 'city' | 'country'>,
  match: GoogleMapsPlaceMatch
): HotelCorrectionDiff {
  const currentName = (hotel.name || '').trim();
  const currentAddress = (hotel.address || '').trim();
  const currentCity = (hotel.city || '').trim();
  const currentCountry = (hotel.country || '').trim();

  const suggestedName = (match.displayName || '').trim() || currentName;
  const suggestedAddress = (match.formattedAddress || '').trim() || currentAddress;
  const suggestedCity = match.city?.trim() || undefined;
  const suggestedCountry = match.country?.trim() || undefined;

  const nameChanged =
    Boolean(match.displayName?.trim()) &&
    normalizeComparableHotelText(currentName) !== normalizeComparableHotelText(suggestedName);

  const addressChanged =
    Boolean(match.formattedAddress?.trim()) &&
    normalizeComparableHotelText(currentAddress) !== normalizeComparableHotelText(suggestedAddress);

  const cityChanged =
    Boolean(suggestedCity) &&
    normalizeComparableHotelText(currentCity) !== normalizeComparableHotelText(suggestedCity);

  const countryChanged =
    Boolean(suggestedCountry) &&
    normalizeComparableHotelText(currentCountry) !== normalizeComparableHotelText(suggestedCountry);

  return {
    hotelId: hotel.id,
    currentName,
    currentAddress,
    currentCity,
    currentCountry,
    suggestedName,
    suggestedAddress,
    suggestedCity,
    suggestedCountry,
    suggestedCountryCode: match.countryCode,
    nameChanged,
    addressChanged,
    cityChanged,
    countryChanged,
    needsCorrection: nameChanged || addressChanged,
    placeId: match.placeId,
    googleMapsUri: match.googleMapsUri,
    location: match.location,
  };
}

/**
 * Builds an update patch for `updateHotel` based on user-selected fields to correct.
 * Only persists the placeId, googleMapsUri, verification timestamp, and user-approved fields.
 */
export function buildHotelCorrectionPatch(
  hotel: Pick<HotelAccount, 'name' | 'address' | 'city' | 'country' | 'countryCode'>,
  diff: HotelCorrectionDiff,
  options: {
    applyName: boolean;
    applyAddress: boolean;
    applyCityCountry?: boolean;
    verifiedAt?: string;
  }
): Partial<HotelAccount> {
  const patch: Partial<HotelAccount> = {
    googlePlaceId: diff.placeId || undefined,
    googleMapsUri: diff.googleMapsUri || undefined,
    mapsVerifiedAt: options.verifiedAt || new Date().toISOString(),
  };

  if (options.applyName && diff.suggestedName) {
    patch.name = diff.suggestedName;
  }
  if (options.applyAddress && diff.suggestedAddress) {
    patch.address = diff.suggestedAddress;
  }
  if (options.applyCityCountry) {
    if (diff.suggestedCity) patch.city = diff.suggestedCity;
    if (diff.suggestedCountry) patch.country = diff.suggestedCountry;
    if (diff.suggestedCountryCode) patch.countryCode = diff.suggestedCountryCode;
  }

  return patch;
}

/**
 * Detects Google Maps Platform quota exhaustion errors without false positives on empty results.
 */
export function isMapsQuotaError(error: unknown): boolean {
  if (!error) return false;
  if (typeof error === 'object') {
    const obj = error as Record<string, unknown>;
    if (obj.status === 429 || obj.statusCode === 429 || obj.code === 429) {
      return true;
    }
    const statusStr = String(obj.status || obj.code || '').toUpperCase();
    if (
      statusStr === 'RESOURCE_EXHAUSTED' ||
      statusStr === 'OVER_QUERY_LIMIT' ||
      statusStr === 'OVER_DAILY_LIMIT'
    ) {
      return true;
    }
    if (obj.error && typeof obj.error === 'object') {
      if (isMapsQuotaError(obj.error)) return true;
    }
  }

  const msg = error instanceof Error ? error.message : String(error);
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError') ||
    /\b429\b/.test(msg)
  );
}

/**
 * Safely maps a `@vis.gl/react-google-maps` / Maps JS SDK Places (New) `Place` object
 * into `GoogleMapsPlaceMatch`.
 */
export function mapJsSdkPlaceToMatch(place: unknown): GoogleMapsPlaceMatch | null {
  if (!place || typeof place !== 'object') return null;
  const p = place as {
    id?: string;
    displayName?: string | { text?: string } | null;
    formattedAddress?: string | null;
    shortFormattedAddress?: string | null;
    addressComponents?: GoogleMapsAddressComponentLike[] | null;
    location?: { lat: (() => number) | number; lng: (() => number) | number } | null;
    googleMapsURI?: string | null;
    googleMapsUri?: string | null;
    businessStatus?: string | null;
  };

  const displayName =
    typeof p.displayName === 'string'
      ? p.displayName.trim()
      : p.displayName && typeof p.displayName === 'object'
      ? (p.displayName.text || '').trim()
      : '';

  const formattedAddress = (p.formattedAddress || '').trim();
  const placeId = (p.id || '').trim();

  if (!placeId && !displayName && !formattedAddress) {
    return null;
  }

  let location: GoogleMapsLatLng | undefined;
  if (p.location) {
    const rawLat = typeof p.location.lat === 'function' ? p.location.lat() : p.location.lat;
    const rawLng = typeof p.location.lng === 'function' ? p.location.lng() : p.location.lng;
    if (Number.isFinite(rawLat) && Number.isFinite(rawLng)) {
      location = { lat: Number(rawLat), lng: Number(rawLng) };
    }
  }

  const geo = extractLocalityAndCountryFromAddressComponents(p.addressComponents);

  return {
    placeId,
    displayName,
    formattedAddress,
    shortFormattedAddress: (p.shortFormattedAddress || '').trim() || undefined,
    city: geo.city,
    country: geo.country,
    countryCode: geo.countryCode,
    location,
    googleMapsUri: (p.googleMapsURI || p.googleMapsUri || '').trim() || undefined,
    businessStatus: (p.businessStatus || '').trim() || undefined,
  };
}

/**
 * Safely maps a Places API (New) REST response place object into `GoogleMapsPlaceMatch`.
 */
export function mapRestPlaceToMatch(rawPlace: unknown): GoogleMapsPlaceMatch | null {
  if (!rawPlace || typeof rawPlace !== 'object') return null;
  const p = rawPlace as {
    id?: string;
    displayName?: { text?: string } | string | null;
    formattedAddress?: string | null;
    shortFormattedAddress?: string | null;
    addressComponents?: GoogleMapsAddressComponentLike[] | null;
    location?: { latitude?: number; longitude?: number } | null;
    googleMapsUri?: string | null;
    businessStatus?: string | null;
  };

  const displayName =
    typeof p.displayName === 'string'
      ? p.displayName.trim()
      : p.displayName && typeof p.displayName === 'object'
      ? (p.displayName.text || '').trim()
      : '';
  const formattedAddress = (p.formattedAddress || '').trim();
  const placeId = (p.id || '').trim();

  if (!placeId && !displayName && !formattedAddress) {
    return null;
  }

  let location: GoogleMapsLatLng | undefined;
  if (
    p.location &&
    typeof p.location.latitude === 'number' &&
    typeof p.location.longitude === 'number'
  ) {
    location = { lat: p.location.latitude, lng: p.location.longitude };
  }

  const geo = extractLocalityAndCountryFromAddressComponents(p.addressComponents);

  return {
    placeId,
    displayName,
    formattedAddress,
    shortFormattedAddress: (p.shortFormattedAddress || '').trim() || undefined,
    city: geo.city,
    country: geo.country,
    countryCode: geo.countryCode,
    location,
    googleMapsUri: (p.googleMapsUri || '').trim() || undefined,
    businessStatus: (p.businessStatus || '').trim() || undefined,
  };
}
