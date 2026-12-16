import type { BookingIssueStatus, HotelAccount } from '../types/crm.ts';
import { ALL_WORLD_COUNTRIES, getAllCitiesForCountry } from '../data/worldDestinations.ts';

export interface BookingIssueValidationInput {
  bookingRef: string;
  hotelName: string;
  country: string;
  city: string;
  bookingStatus: BookingIssueStatus;
  loss: number | '' | null | undefined;
  errorDescription: string;
}

export interface BookingIssueValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Returns a deduplicated list of countries from all world countries
 * plus any custom partner hotel countries.
 */
export function getBookingIssueCountryOptions(hotels: Pick<HotelAccount, 'country'>[] = []): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const c of ALL_WORLD_COUNTRIES) {
    const trimmed = c.name.trim();
    if (trimmed && !seen.has(trimmed.toLowerCase())) {
      seen.add(trimmed.toLowerCase());
      ordered.push(trimmed);
    }
  }

  for (const h of hotels) {
    const trimmed = (h.country || '').trim();
    if (trimmed && !seen.has(trimmed.toLowerCase())) {
      seen.add(trimmed.toLowerCase());
      ordered.push(trimmed);
    }
  }

  return ordered;
}

/**
 * Returns city dropdown options for a selected country, merging known world
 * destination cities with any partner/catalog hotel cities for that country.
 */
export function getBookingIssueCityOptions(
  country: string,
  hotels: Pick<HotelAccount, 'country' | 'city'>[] = [],
  currentCity?: string
): string[] {
  if (!country.trim()) return [];
  const cities = getAllCitiesForCountry(country.trim(), hotels);
  if (
    currentCity &&
    currentCity.trim() &&
    !cities.some((c) => c.toLowerCase() === currentCity.trim().toLowerCase())
  ) {
    return [currentCity.trim(), ...cities];
  }
  return cities;
}

/**
 * Filters partner and catalog hotels for free-typing auto-suggestions,
 * honoring optional country and city filters.
 */
export function getHotelAutoSuggestions<T extends Pick<HotelAccount, 'id' | 'name' | 'city' | 'country'>>(
  query: string,
  country: string,
  city: string,
  hotels: T[],
  limit: number = 12
): T[] {
  const q = query.trim().toLowerCase();
  const cLower = country.trim().toLowerCase();
  const cityLower = city.trim().toLowerCase();

  const filtered = hotels.filter((h) => {
    if (cLower && (h.country || '').trim().toLowerCase() !== cLower) return false;
    if (cityLower && (h.city || '').trim().toLowerCase() !== cityLower) return false;
    if (!q) return true;
    return (
      (h.name || '').toLowerCase().includes(q) ||
      (h.city || '').toLowerCase().includes(q) ||
      (h.country || '').toLowerCase().includes(q)
    );
  });

  return filtered.slice(0, limit);
}

/**
 * Validates the Booking Issue form before submission.
 * Enforces mandatory Financial Loss (> 0) whenever bookingStatus is 'confirmed_with_loss'.
 */
export function validateBookingIssueForm(
  input: BookingIssueValidationInput
): BookingIssueValidationResult {
  if (!input.bookingRef.trim()) {
    return { valid: false, error: 'Booking Reference is required.' };
  }
  if (!input.hotelName.trim()) {
    return { valid: false, error: 'Hotel Name is required.' };
  }
  if (!input.country.trim()) {
    return { valid: false, error: 'Destination Country is required.' };
  }
  if (!input.city.trim()) {
    return { valid: false, error: 'Destination City is required.' };
  }

  const isLossRequired = input.bookingStatus === 'confirmed_with_loss';
  const rawLossEmpty = input.loss === '' || input.loss === null || input.loss === undefined;
  const numericLoss = rawLossEmpty ? NaN : Number(input.loss);

  if (isLossRequired) {
    if (rawLossEmpty || !Number.isFinite(numericLoss) || numericLoss <= 0) {
      return {
        valid: false,
        error:
          'Financial Loss is mandatory and must be greater than 0 when Booking Status is Confirmed With Loss.',
      };
    }
  } else if (!rawLossEmpty && (!Number.isFinite(numericLoss) || numericLoss < 0)) {
    return {
      valid: false,
      error: 'Financial Loss cannot be negative.',
    };
  }

  if (!input.errorDescription.trim()) {
    return {
      valid: false,
      error: 'Error description is required to document the booking issue.',
    };
  }

  return { valid: true };
}
