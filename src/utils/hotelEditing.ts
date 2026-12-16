import type { HotelAccount } from '../types/crm.ts';
import { GLOBAL_HOTEL_CHAINS } from '../data/globalHotelChains.ts';
import { ALL_WORLD_COUNTRIES, getAllCitiesForCountry } from '../data/worldDestinations.ts';

export const CUSTOM_CITY_OPTION = '__CUSTOM_CITY__';
export const CUSTOM_CHAIN_OPTION = '__CUSTOM_CHAIN__';

/**
 * Build sorted country dropdown options including any existing non-standard country on the hotel.
 */
export function getEditHotelCountryOptions(currentCountry?: string): string[] {
  const seen = new Map<string, string>();
  for (const country of ALL_WORLD_COUNTRIES) {
    const trimmed = country.name.trim();
    if (trimmed) {
      seen.set(trimmed.toLowerCase(), trimmed);
    }
  }
  if (currentCountry && currentCountry.trim()) {
    const trimmed = currentCountry.trim();
    if (!seen.has(trimmed.toLowerCase())) {
      seen.set(trimmed.toLowerCase(), trimmed);
    }
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}

/**
 * Build city destination dropdown options strictly scoped to the selected country.
 * Includes curated world cities for that country, known catalog/portfolio cities in that country,
 * and (if still matching the same country) the hotel's current city so existing values are never orphaned.
 */
export function getEditHotelCityOptions(
  countryName: string,
  allHotels: HotelAccount[],
  preservedCity?: string
): string[] {
  const cities = getAllCitiesForCountry(countryName, allHotels);
  const seen = new Map<string, string>();

  for (const city of cities) {
    const trimmed = city.trim();
    if (trimmed) {
      seen.set(trimmed.toLowerCase(), trimmed);
    }
  }

  if (preservedCity && preservedCity.trim()) {
    const trimmed = preservedCity.trim();
    if (!seen.has(trimmed.toLowerCase())) {
      seen.set(trimmed.toLowerCase(), trimmed);
    }
  }

  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}

/**
 * Build global hotel chain / brand dropdown options.
 * Preserves any existing chain already stored on portfolio/catalog properties.
 */
export function getGlobalHotelChainOptions(
  allHotels: HotelAccount[] = [],
  currentChain?: string
): string[] {
  const seen = new Map<string, string>();

  for (const chain of GLOBAL_HOTEL_CHAINS) {
    const trimmed = chain.trim();
    if (trimmed) {
      seen.set(trimmed.toLowerCase(), trimmed);
    }
  }

  for (const hotel of allHotels) {
    const trimmed = hotel.chain?.trim();
    if (trimmed && !seen.has(trimmed.toLowerCase())) {
      seen.set(trimmed.toLowerCase(), trimmed);
    }
  }

  if (currentChain && currentChain.trim()) {
    const trimmed = currentChain.trim();
    if (!seen.has(trimmed.toLowerCase())) {
      seen.set(trimmed.toLowerCase(), trimmed);
    }
  }

  const independent = 'Independent Hotel';
  const rest = Array.from(seen.values())
    .filter((c) => c.toLowerCase() !== independent.toLowerCase())
    .sort((a, b) => a.localeCompare(b));

  return [independent, ...rest];
}
