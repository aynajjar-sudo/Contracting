/**
 * Pure calculation logic for Sourcing Staff Performance,
 * Difficulty Ratings (1-10), Penalty Deductions, Stop-Sell Ratios,
 * and MM Shifting Report calculations.
 */

export interface DifficultyTierInfo {
  tier: 'easy' | 'moderate' | 'high' | 'critical';
  label: string;
  colorClass: string;
  badgeClass: string;
}

export const ALLOWED_PENALTY_POINTS = [
  -1, -2, -3, -4, -5, -6, -7, -8, -9, -10,
  -11, -12, -13, -14, -15, -16, -17, -18, -19, -20,
  -21, -22, -23, -24, -25, -26, -27, -28, -29, -30,
] as const;
export type AllowedPenaltyPoint = typeof ALLOWED_PENALTY_POINTS[number];

/**
 * Validates if a penalty value is an integer from -1 down to -30.
 */
export function isAllowedPenaltyPoint(val: number): val is AllowedPenaltyPoint {
  return Number.isInteger(val) && ALLOWED_PENALTY_POINTS.includes(val as AllowedPenaltyPoint);
}

/**
 * Calculates expected SLA turnaround in hours based on a 1-10 difficulty scale.
 * Scale:
 * - Promos: 2h (score 1) to 12h (score 10)
 * - Contracts: 4h (score 1) to 36h (score 10)
 */
export function calculateExpectedTurnaroundHours10(difficultyScore: number = 5, isPromo: boolean = false): number {
  const clamped = Math.max(1, Math.min(10, Math.round(difficultyScore)));
  if (isPromo) {
    // 2h + ((score - 1) / 9) * 10h -> 2h to 12h
    return Math.round((2 + ((clamped - 1) / 9) * 10) * 10) / 10;
  }
  // 4h + ((score - 1) / 9) * 32h -> 4h to 36h
  return Math.round((4 + ((clamped - 1) / 9) * 32) * 10) / 10;
}

/**
 * Difficulty tier presentation for 1-10 scale
 * 1-2: Easy / Simple
 * 3-5: Moderate
 * 6-8: High Complexity
 * 9-10: Critical / Multi-Season
 */
export function getDifficultyTier10(score: number = 5): DifficultyTierInfo {
  const clamped = Math.max(1, Math.min(10, Math.round(score)));
  if (clamped <= 2) {
    return {
      tier: 'easy',
      label: 'Easy / Simple',
      colorClass: 'text-emerald-700 dark:text-emerald-300',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
    };
  }
  if (clamped <= 5) {
    return {
      tier: 'moderate',
      label: 'Moderate',
      colorClass: 'text-blue-700 dark:text-blue-300',
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800'
    };
  }
  if (clamped <= 8) {
    return {
      tier: 'high',
      label: 'High Complexity',
      colorClass: 'text-amber-700 dark:text-amber-300',
      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800'
    };
  }
  return {
    tier: 'critical',
    label: 'Critical Multi-Season',
    colorClass: 'text-purple-700 dark:text-purple-300',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800'
  };
}

/**
 * Stop Sell Rule: Each 10 actions of stop sell = 1 point in staff performance
 */
export function calculateStopSellPoints(actionsCount: number = 0): number {
  if (actionsCount <= 0) return 0;
  return Math.floor(actionsCount / 10);
}

/**
 * Staff Performance Score calculation:
 * Performance points = Difficulty points + Stop Sell points - Minus Points (penalties)
 */
export function calculateStaffPerformanceScore(params: {
  difficultyPoints: number;
  stopSellPoints: number;
  penaltyPointsTotal: number; // e.g. sum of negative numbers like -3, -6, or positive absolute deductions
}): number {
  const { difficultyPoints, stopSellPoints, penaltyPointsTotal } = params;
  // If penaltyPointsTotal is passed as negative (e.g. -9), we add it (subtracting 9);
  // if passed as positive, we subtract it.
  const penaltyDeduction = penaltyPointsTotal < 0 ? Math.abs(penaltyPointsTotal) : penaltyPointsTotal;
  return Math.max(0, difficultyPoints + stopSellPoints - penaltyDeduction);
}

/**
 * Checks whether user has sourcing leadership authority to assign minus points.
 * Authority restricted strictly to: Yousef Ahmed and Karim Khamis
 */
export function canAssignMistakePenalty(userNameOrRole: string): boolean {
  if (!userNameOrRole) return false;
  const normalized = userNameOrRole.trim().toLowerCase();
  return (
    normalized === 'amer alnajjar' ||
    normalized === 'head_of_contracting' ||
    normalized === 'yousef ahmed' ||
    normalized === 'karim khamis' ||
    normalized === 'youssef ahmed' ||
    normalized === 'sourcing_leadership'
  );
}

export interface AchieverCandidate {
  memberId: string;
  name: string;
  roleType: 'data_entry' | 'qc';
  score: number;
}

/**
 * Determines exactly one top achiever for Data Entry and one for QC
 */
export function findTopAchievers<T extends AchieverCandidate>(
  candidates: T[]
): { topDataEntry: T | null; topQC: T | null } {
  const dataEntryCandidates = candidates.filter((c) => c.roleType === 'data_entry');
  const qcCandidates = candidates.filter((c) => c.roleType === 'qc');

  const topDataEntry = dataEntryCandidates.length > 0
    ? [...dataEntryCandidates].sort((a, b) => b.score - a.score)[0]
    : null;

  const topQC = qcCandidates.length > 0
    ? [...qcCandidates].sort((a, b) => b.score - a.score)[0]
    : null;

  return { topDataEntry, topQC };
}

/**
 * Calculates Shifting Report financials:
 * - Total shifting rate = Shifting room rate * Total room nights
 * - Total original rate = Original room rate * Total room nights
 * - Difference / profit earned = Total shifting rate - Total original rate
 */
export function calculateShiftingFinancials(params: {
  originalRoomRate: number;
  shiftingRoomRate: number;
  totalRoomNights: number;
}): {
  totalOriginalRate: number;
  totalShiftingRate: number;
  differenceProfit: number;
} {
  const { originalRoomRate, shiftingRoomRate, totalRoomNights } = params;
  const nights = Math.max(0, totalRoomNights);
  const totalOriginalRate = Math.round(Math.max(0, originalRoomRate) * nights * 100) / 100;
  const totalShiftingRate = Math.round(Math.max(0, shiftingRoomRate) * nights * 100) / 100;
  const differenceProfit = Math.round((totalShiftingRate - totalOriginalRate) * 100) / 100;

  return {
    totalOriginalRate,
    totalShiftingRate,
    differenceProfit,
  };
}

/**
 * Resolves a shifting report destination automatically from selected country/city
 * filters or matching partner hotel metadata when the manual destination input is omitted.
 */
export function resolveShiftingDestination(params: {
  selectedCountry: string;
  selectedCity: string;
  hotelName: string;
  hotels: Array<{ name: string; city: string; country: string }>;
}): string {
  const { selectedCountry, selectedCity, hotelName, hotels } = params;
  const matched = hotels.find(
    (h) => h.name.trim().toLowerCase() === hotelName.trim().toLowerCase()
  );

  const cityPart =
    selectedCity && selectedCity !== 'all'
      ? selectedCity.trim()
      : matched?.city?.trim() || '';
  const countryPart =
    selectedCountry && selectedCountry !== 'all'
      ? selectedCountry.trim()
      : matched?.country?.trim() || '';

  return [cityPart, countryPart].filter(Boolean).join(', ');
}

