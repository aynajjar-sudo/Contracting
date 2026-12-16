import type { HotelAccount, AvoidanceCategory, AvoidanceSeverity } from '../types/crm.ts';

/**
 * Curated Global Worldwide & UAE Hotel Catalog ready to load into Nirvana Over The World (NOW) properties.
 * Policy: "Do not avoid any hotel" - all properties are fully available and contractable, including UAE.
 */
export const GLOBAL_AVAILABLE_HOTELS: HotelAccount[] = [];

/**
 * Empty avoidance registry: Policy: "Do not avoid any hotel"
 */
export const RESTRICTED_HOTELS_TO_AVOID: HotelAccount[] = [];

/**
 * Checks if a hotel or property is restricted / on the avoid list.
 * Policy: "Do not avoid any hotel" - returns false for all properties.
 */
export function checkHotelAvoidance(
  _hotelName: string, 
  _country: string, 
  _city?: string
): { isAvoided: boolean; details?: HotelAccount; reason?: string; category?: AvoidanceCategory } {
  return { isAvoided: false };
}

/**
 * Returns human-readable label and styling badge classes for avoidance category (kept for compatibility).
 */
export function getAvoidanceCategoryMeta(category?: AvoidanceCategory): {
  label: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  iconType: 'scope' | 'credit' | 'safety' | 'fraud' | 'dispute';
} {
  return {
    label: 'Standard Property',
    badgeBg: 'bg-emerald-100 dark:bg-emerald-950/80',
    badgeText: 'text-emerald-800 dark:text-emerald-300',
    badgeBorder: 'border-emerald-300 dark:border-emerald-800',
    iconType: 'scope',
  };
}
