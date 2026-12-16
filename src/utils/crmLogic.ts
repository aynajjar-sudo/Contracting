import type { 
  ContractPromotionItem, 
  DataEntryChecklist, 
  QualityControlAudit, 
  PlatformMetrics,
  TeamMember,
  MarketManagerPerformance,
  SourcingStaffPerformance,
  MarketManagerChecklist,
  TaskFlag,
  StaffColorFlag,
  LeaderboardTimeframe
} from '../types/crm.ts';

/**
 * Validates country scope.
 * Global scope: Handles worldwide destinations including UAE.
 * No country or hotel is avoided.
 */
export function isCountryPermitted(countryName: string): { permitted: boolean; reason?: string } {
  // All countries including United Arab Emirates (UAE) are fully permitted
  if (!countryName || !countryName.trim()) {
    return { permitted: false, reason: 'Country name is required.' };
  }
  return { permitted: true };
}

/**
 * Validates whether a hotel can be loaded into active properties.
 * Policy: "Do not avoid any hotel" - no avoidance blacklisting.
 * Only guards against duplicate hotel accounts in the active portfolio.
 */
export function canLoadHotelIntoProperties(
  hotel: { name: string; country: string; city?: string; isAvoided?: boolean; avoidanceReason?: string },
  existingHotels: { id: string; name: string; city: string; country: string }[] = []
): { canLoad: boolean; reason?: string; isAvoided: boolean; isDuplicate: boolean } {
  // Check for duplicates
  const normName = hotel.name.trim().toLowerCase();
  const normCity = (hotel.city || '').trim().toLowerCase();
  const isDuplicate = existingHotels.some(
    (h) => h.name.trim().toLowerCase() === normName && h.city.trim().toLowerCase() === normCity
  );

  if (isDuplicate) {
    return {
      canLoad: false,
      reason: `"${hotel.name}" in ${hotel.city} is already in your active properties portfolio.`,
      isAvoided: false,
      isDuplicate: true,
    };
  }

  return {
    canLoad: true,
    isAvoided: false,
    isDuplicate: false,
  };
}

/**
 * Cascading Filter Helpers:
 * 1st Filter: Country
 * 2nd Filter: City
 * 3rd Filter: Hotel
 */

export interface CascadeFilterOptions {
  country?: string; // 'all' or specific country
  city?: string;    // 'all' or specific city
  hotelId?: string; // 'all' or specific hotel ID
  searchQuery?: string;
  starRating?: number | 'all';
  region?: string | 'all';
  managedBy?: string | 'all';
  contractStatus?: string | 'all';
}

/**
 * Extract sorted unique list of countries from a hotel array.
 */
export function getAvailableCountries<T extends { country: string }>(hotels: T[]): string[] {
  const set = new Set<string>();
  hotels.forEach((h) => {
    if (h.country && h.country.trim()) {
      set.add(h.country.trim());
    }
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

/**
 * Extract sorted unique list of cities for a selected country (or all cities if country is 'all' or empty).
 */
export function getAvailableCities<T extends { country: string; city: string }>(
  hotels: T[],
  selectedCountry?: string
): string[] {
  const set = new Set<string>();
  hotels.forEach((h) => {
    if (!h.city || !h.city.trim()) return;
    if (!selectedCountry || selectedCountry === 'all' || h.country.toLowerCase() === selectedCountry.toLowerCase()) {
      set.add(h.city.trim());
    }
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

/**
 * Extract hotels matching the 1st filter (Country) and 2nd filter (City).
 */
export function getAvailableHotels<T extends { id: string; name: string; country: string; city: string }>(
  hotels: T[],
  selectedCountry?: string,
  selectedCity?: string
): T[] {
  return hotels.filter((h) => {
    if (selectedCountry && selectedCountry !== 'all' && h.country.toLowerCase() !== selectedCountry.toLowerCase()) {
      return false;
    }
    if (selectedCity && selectedCity !== 'all' && h.city.toLowerCase() !== selectedCity.toLowerCase()) {
      return false;
    }
    return true;
  }).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Full 3-tier cascade filter execution with search across all hotel metadata & contacts, star rating, region, manager, and status.
 */
export function filterHotelsCascade<T extends { 
  id: string; 
  name: string; 
  country: string; 
  city: string; 
  starRating?: number; 
  region?: string; 
  chain?: string;
  hotelCode?: string;
  countryCode?: string;
  managedBy?: string;
  recommendedMarketManager?: string;
  contractStatus?: string;
  contractType?: string;
  address?: string;
  contactDetailsRaw?: string;
  contacts?: { name?: string; role?: string; email?: string; phone?: string }[];
}>(
  hotels: T[],
  filters: CascadeFilterOptions
): T[] {
  const {
    country = 'all',
    city = 'all',
    hotelId = 'all',
    searchQuery = '',
    starRating = 'all',
    region = 'all',
    managedBy = 'all',
    contractStatus = 'all',
  } = filters;
  const q = searchQuery.toLowerCase().trim();

  return hotels.filter((h) => {
    // 1st Filter: Country
    if (country !== 'all' && h.country.toLowerCase() !== country.toLowerCase()) {
      return false;
    }
    // 2nd Filter: City
    if (city !== 'all' && h.city.toLowerCase() !== city.toLowerCase()) {
      return false;
    }
    // 3rd Filter: Hotel
    if (hotelId !== 'all' && h.id !== hotelId) {
      return false;
    }
    // Star rating
    if (starRating !== 'all' && h.starRating !== starRating) {
      return false;
    }
    // Region
    if (region !== 'all' && h.region !== region) {
      return false;
    }
    // Managed By
    if (managedBy !== 'all') {
      const mgr = (h.managedBy || h.recommendedMarketManager || '').toLowerCase();
      if (mgr !== managedBy.toLowerCase()) {
        return false;
      }
    }
    // Contract Status
    if (contractStatus !== 'all') {
      const target = contractStatus.toLowerCase();
      const rawSt = (h.contractStatus || '').toLowerCase();
      const st = rawSt === 'live' ? 'active' : rawSt;
      if (st !== target) {
        return false;
      }
    }
    // Search query
    if (q) {
      const contactMatch = Array.isArray(h.contacts) && h.contacts.some((c) =>
        (c.name && c.name.toLowerCase().includes(q)) ||
        (c.role && c.role.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q)) ||
        (c.phone && c.phone.toLowerCase().includes(q))
      );
      const match =
        h.name.toLowerCase().includes(q) ||
        h.city.toLowerCase().includes(q) ||
        h.country.toLowerCase().includes(q) ||
        (h.chain && h.chain.toLowerCase().includes(q)) ||
        (h.hotelCode && h.hotelCode.toLowerCase().includes(q)) ||
        (h.countryCode && h.countryCode.toLowerCase().includes(q)) ||
        (h.managedBy && h.managedBy.toLowerCase().includes(q)) ||
        (h.contractStatus && h.contractStatus.toLowerCase().includes(q)) ||
        (h.contractType && h.contractType.toLowerCase().includes(q)) ||
        (h.address && h.address.toLowerCase().includes(q)) ||
        (h.contactDetailsRaw && h.contactDetailsRaw.toLowerCase().includes(q)) ||
        contactMatch;
      if (!match) return false;
    }
    return true;
  });
}


/**
 * Validates the 12 Mandatory Pre-Handover Checklist Points for Market Managers
 */
export function validateMarketManagerChecklist(
  checklist: MarketManagerChecklist,
  isPromotion: boolean = false
): { isValid: boolean; missingPoints: string[]; completedCount: number; totalCount: number } {
  const missing: string[] = [];
  let completed = 0;

  // 1. Duration & Seasonality
  if (checklist.durationChecked) {
    completed++;
  } else {
    missing.push('Duration & Seasonality (Must mention duration and check for missing seasonal periods)');
  }

  // 2. Currency
  if (checklist.currencyChecked) {
    completed++;
  } else {
    missing.push('Currency (Must be clearly mentioned)');
  }

  // 3. Markets
  if (checklist.marketsChecked) {
    completed++;
  } else {
    missing.push('Markets (Must specify All Markets or explicit regional exclusivity)');
  }

  // 4. Allotment
  if (checklist.allotmentChecked) {
    completed++;
  } else {
    missing.push('Allotment (Must specify Free Sale or number of allotment rooms)');
  }

  // 5. Release Period
  if (checklist.releasePeriodChecked) {
    completed++;
  } else {
    missing.push('Release Period (Cut-off days must be specified)');
  }

  // 6. Children Policy (Mandatory for contracts, recommended for promos)
  if (checklist.childrenPolicyChecked || isPromotion) {
    if (checklist.childrenPolicyChecked) completed++;
  } else {
    missing.push('Children Policy (Age brackets & child meal/bed policy must be stated)');
  }

  // 7. Cancellation Policy
  if (checklist.cancellationPolicyChecked) {
    completed++;
  } else {
    missing.push('Cancellation Policy (Deadlines & penalty terms must be stated)');
  }

  // 8. Extra-Bed / 3rd Adult
  if (checklist.extraBedChecked || isPromotion) {
    if (checklist.extraBedChecked) completed++;
  } else {
    missing.push('Extra-Bed / Triple Room (Extra bed policy or 3rd adult surcharge must be mentioned)');
  }

  // 9. Meal Plan
  if (checklist.mealPlanChecked) {
    completed++;
  } else {
    missing.push('Meal Plan (RO, BB, HB, FB, or AI must be stated)');
  }

  // 10. Payment Method
  if (checklist.paymentMethodChecked) {
    completed++;
  } else {
    missing.push('Payment Method (Must specify VCC Virtual Credit Card or Credit Facility)');
  }

  // 11. Tax, VAT & Service Charge
  if (checklist.taxesAndVatChecked) {
    completed++;
  } else {
    missing.push('Tax, VAT & Service Charge (Must state Including All Tax/VAT/Service or Subject To...)');
  }

  // 12. Mailing List
  if (checklist.mailingListChecked) {
    completed++;
  } else {
    missing.push('Mailing List (Hotel reservation email + Nirvana stop-sell & promo emails)');
  }

  const totalPoints = isPromotion ? 10 : 12;
  return {
    isValid: missing.length === 0,
    missingPoints: missing,
    completedCount: completed,
    totalCount: totalPoints,
  };
}

/**
 * Category 1 Default Task Flags
 */
export const DEFAULT_TASK_FLAGS: TaskFlag[] = [
  {
    id: 'tf-flash',
    label: 'Flash Sale Promo',
    colorName: 'Amber',
    badgeBg: 'bg-amber-100 dark:bg-amber-950/70',
    badgeText: 'text-amber-800 dark:text-amber-300',
    borderColor: 'border-amber-300 dark:border-amber-800',
  },
  {
    id: 'tf-annual',
    label: 'Annual Contract',
    colorName: 'Blue',
    badgeBg: 'bg-blue-100 dark:bg-blue-950/70',
    badgeText: 'text-blue-800 dark:text-blue-300',
    borderColor: 'border-blue-300 dark:border-blue-800',
  },
  {
    id: 'tf-freesale',
    label: 'Free Sale Offer',
    colorName: 'Emerald',
    badgeBg: 'bg-emerald-100 dark:bg-emerald-950/70',
    badgeText: 'text-emerald-800 dark:text-emerald-300',
    borderColor: 'border-emerald-300 dark:border-emerald-800',
  },
  {
    id: 'tf-seasonal',
    label: 'Seasonal Allotment',
    colorName: 'Purple',
    badgeBg: 'bg-purple-100 dark:bg-purple-950/70',
    badgeText: 'text-purple-800 dark:text-purple-300',
    borderColor: 'border-purple-300 dark:border-purple-800',
  },
  {
    id: 'tf-urgent-qc',
    label: 'Urgent QC Needed',
    colorName: 'Rose',
    badgeBg: 'bg-rose-100 dark:bg-rose-950/70',
    badgeText: 'text-rose-800 dark:text-rose-300',
    borderColor: 'border-rose-300 dark:border-rose-800',
  },
  {
    id: 'tf-inquiry',
    label: 'Missing Point Inquired',
    colorName: 'Red',
    badgeBg: 'bg-red-100 dark:bg-red-950/70',
    badgeText: 'text-red-800 dark:text-red-300',
    borderColor: 'border-red-400 dark:border-red-800',
  },
];

/**
 * Category 2 Default Staff Color Flags for Sourcing Team
 */
export const DEFAULT_STAFF_COLORS: Record<string, StaffColorFlag> = {
  'Ezzeldin Ayman Mohammed': {
    staffId: 'de-1',
    staffName: 'Ezzeldin Ayman Mohammed',
    hexCode: '#2563EB',
    bgClass: 'bg-blue-500',
    textClass: 'text-blue-600 dark:text-blue-400',
    borderClass: 'border-blue-500',
  },
  'Ezz Ayman': {
    staffId: 'de-1',
    staffName: 'Ezzeldin Ayman Mohammed',
    hexCode: '#2563EB',
    bgClass: 'bg-blue-500',
    textClass: 'text-blue-600 dark:text-blue-400',
    borderClass: 'border-blue-500',
  },
  'Farah Hesham Abdelatif': {
    staffId: 'de-2',
    staffName: 'Farah Hesham Abdelatif',
    hexCode: '#EC4899',
    bgClass: 'bg-pink-500',
    textClass: 'text-pink-600 dark:text-pink-400',
    borderClass: 'border-pink-500',
  },
  'Farah Hesham': {
    staffId: 'de-2',
    staffName: 'Farah Hesham Abdelatif',
    hexCode: '#EC4899',
    bgClass: 'bg-pink-500',
    textClass: 'text-pink-600 dark:text-pink-400',
    borderClass: 'border-pink-500',
  },
  'Gehad Fekry Fawzy': {
    staffId: 'de-3',
    staffName: 'Gehad Fekry Fawzy',
    hexCode: '#10B981',
    bgClass: 'bg-emerald-500',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    borderClass: 'border-emerald-500',
  },
  'Gehad': {
    staffId: 'de-3',
    staffName: 'Gehad Fekry Fawzy',
    hexCode: '#10B981',
    bgClass: 'bg-emerald-500',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    borderClass: 'border-emerald-500',
  },
  'Mostafa Saied Muhammed': {
    staffId: 'de-4',
    staffName: 'Mostafa Saied Muhammed',
    hexCode: '#F59E0B',
    bgClass: 'bg-amber-500',
    textClass: 'text-amber-600 dark:text-amber-400',
    borderClass: 'border-amber-500',
  },
  'Mostafa Said': {
    staffId: 'de-4',
    staffName: 'Mostafa Saied Muhammed',
    hexCode: '#F59E0B',
    bgClass: 'bg-amber-500',
    textClass: 'text-amber-600 dark:text-amber-400',
    borderClass: 'border-amber-500',
  },
  'Mostafa Abdelsamie Gaballah': {
    staffId: 'de-5',
    staffName: 'Mostafa Abdelsamie Gaballah',
    hexCode: '#8B5CF6',
    bgClass: 'bg-purple-500',
    textClass: 'text-purple-600 dark:text-purple-400',
    borderClass: 'border-purple-500',
  },
  'Moustafa Abd Elsamie': {
    staffId: 'de-5',
    staffName: 'Mostafa Abdelsamie Gaballah',
    hexCode: '#8B5CF6',
    bgClass: 'bg-purple-500',
    textClass: 'text-purple-600 dark:text-purple-400',
    borderClass: 'border-purple-500',
  },
  'Mohammed Hassan Abotaleb': {
    staffId: 'de-6',
    staffName: 'Mohammed Hassan Abotaleb',
    hexCode: '#06B6D4',
    bgClass: 'bg-cyan-500',
    textClass: 'text-cyan-600 dark:text-cyan-400',
    borderClass: 'border-cyan-500',
  },
  'Mohamed Hassan': {
    staffId: 'de-6',
    staffName: 'Mohammed Hassan Abotaleb',
    hexCode: '#06B6D4',
    bgClass: 'bg-cyan-500',
    textClass: 'text-cyan-600 dark:text-cyan-400',
    borderClass: 'border-cyan-500',
  },
  'Omnia Ibrahim Saad': {
    staffId: 'de-7',
    staffName: 'Omnia Ibrahim Saad',
    hexCode: '#F97316',
    bgClass: 'bg-orange-500',
    textClass: 'text-orange-600 dark:text-orange-400',
    borderClass: 'border-orange-500',
  },
  'Omnia Ebrahim': {
    staffId: 'de-7',
    staffName: 'Omnia Ibrahim Saad',
    hexCode: '#F97316',
    bgClass: 'bg-orange-500',
    textClass: 'text-orange-600 dark:text-orange-400',
    borderClass: 'border-orange-500',
  },
  'Nada Refaat Tawfiq': {
    staffId: 'de-8',
    staffName: 'Nada Refaat Tawfiq',
    hexCode: '#14B8A6',
    bgClass: 'bg-teal-500',
    textClass: 'text-teal-600 dark:text-teal-400',
    borderClass: 'border-teal-500',
  },
  'Nada Refat': {
    staffId: 'de-8',
    staffName: 'Nada Refaat Tawfiq',
    hexCode: '#14B8A6',
    bgClass: 'bg-teal-500',
    textClass: 'text-teal-600 dark:text-teal-400',
    borderClass: 'border-teal-500',
  },
  'Noha Fathy Nazmi': {
    staffId: 'de-9',
    staffName: 'Noha Fathy Nazmi',
    hexCode: '#6366F1',
    bgClass: 'bg-indigo-500',
    textClass: 'text-indigo-600 dark:text-indigo-400',
    borderClass: 'border-indigo-500',
  },
  'Marko Tawfik Wassef': {
    staffId: 'de-10',
    staffName: 'Marko Tawfik Wassef',
    hexCode: '#E11D48',
    bgClass: 'bg-rose-500',
    textClass: 'text-rose-600 dark:text-rose-400',
    borderClass: 'border-rose-500',
  },
  'Youssef Shohdy Ali': {
    staffId: 'de-11',
    staffName: 'Youssef Shohdy Ali',
    hexCode: '#0EA5E9',
    bgClass: 'bg-sky-500',
    textClass: 'text-sky-600 dark:text-sky-400',
    borderClass: 'border-sky-500',
  },
};

/**
 * Checks if a contract's data entry checklist is 100% complete so it can advance to QC
 */
export function isDataEntryReadyForQC(checklist: DataEntryChecklist): boolean {
  return (
    checklist.ratePlansLoaded &&
    checklist.roomCategoriesMapped &&
    checklist.inventoryAllotmentsConfigured &&
    checklist.mealPlansSet &&
    checklist.cancellationPoliciesLoaded &&
    checklist.taxesAndServiceChargesVerified
  );
}

/**
 * Counts how many of the 6 core loading tasks are completed
 */
export function getCompletedTasksCount(checklist: DataEntryChecklist): number {
  const flags = [
    checklist.ratePlansLoaded,
    checklist.roomCategoriesMapped,
    checklist.inventoryAllotmentsConfigured,
    checklist.mealPlansSet,
    checklist.cancellationPoliciesLoaded,
    checklist.taxesAndServiceChargesVerified,
  ];
  return flags.filter(Boolean).length;
}

/**
 * Checks if QC audit is fully approved to Set Live on the booking platform
 */
export function isReadyToGoLive(audit: QualityControlAudit): boolean {
  return Boolean(
    audit.ratesAccurate &&
    audit.allotmentAndCutoffVerified &&
    audit.cancellationPenaltiesChecked &&
    audit.blackoutAndValidityDatesConfirmed &&
    audit.backOfficeReferenceMatch &&
    audit.qcStatus === 'passed'
  );
}

/**
 * Compute key platform operational metrics
 */
export function computePlatformMetrics(
  contracts: ContractPromotionItem[],
  emailTasks: { status: string; priority: string }[] = []
): PlatformMetrics {
  let approached = 0;
  let inDataEntry = 0;
  let inQC = 0;
  let liveCount = 0;
  let qcApprovedFirstTime = 0;
  let qcTotalAudited = 0;

  for (const item of contracts) {
    if (item.stage === 'contracting_approached' || item.stage === 'assigned_to_sourcing') {
      approached++;
    } else if (item.stage === 'sourcing_data_entry') {
      inDataEntry++;
    } else if (item.stage === 'sourcing_qc' || item.stage === 'assigned_to_qc') {
      inQC++;
    } else if (item.stage === 'live_on_platform') {
      liveCount++;
    }

    if (item.qcAudit.qcStatus === 'passed') {
      qcApprovedFirstTime++;
      qcTotalAudited++;
    } else if (item.qcAudit.qcStatus === 'rejected_for_revisions') {
      qcTotalAudited++;
    }
  }

  const activeAlerts = emailTasks.filter(
    (s) => s.status === 'received' || s.status === 'in_progress'
  ).length;

  const passRate = qcTotalAudited > 0 ? Math.round((qcApprovedFirstTime / qcTotalAudited) * 100) : 100;

  return {
    totalApproachedThisMonth: approached,
    inDataEntryLoading: inDataEntry,
    inQcReview: inQC,
    liveContractsThisMonth: liveCount,
    avgLoadingTurnaroundHours: 3.4,
    qcFirstTimePassRate: passRate,
    activeStopSellAlerts: activeAlerts,
  };
}

/**
 * Calculate Market Managers performance metrics for Head of Contracting
 */
export function calculateMarketManagerPerformances(
  members: TeamMember[],
  contracts: ContractPromotionItem[],
  timeframe: LeaderboardTimeframe = 'monthly'
): MarketManagerPerformance[] {
  const marketManagers = members.filter((m) => m.role === 'contracting');
  const targetMultiplier = timeframe === 'weekly' ? 0.25 : timeframe === 'quarterly' ? 3 : 1;

  return marketManagers.map((mm) => {
    const mmContracts = contracts.filter((c) => c.contractingOwner === mm.name || c.approachedBy === mm.name);
    
    let contractsCount = 0;
    let promotionsCount = 0;
    let totalComm = 0;
    let inSourcingCount = 0;
    let liveCount = 0;
    let fullyCompliantChecklists = 0;

    for (const c of mmContracts) {
      totalComm += c.commissionPercentage || 0;

      const isPromo = c.contractType.includes('promo') || c.contractType === 'stay_pay_offer';
      if (isPromo) {
        promotionsCount++;
      } else {
        contractsCount++;
      }

      if (['assigned_to_sourcing', 'sourcing_data_entry', 'sourcing_qc'].includes(c.stage)) {
        inSourcingCount++;
      } else if (c.stage === 'live_on_platform') {
        liveCount++;
      }

      if (c.mmChecklist && validateMarketManagerChecklist(c.mmChecklist, isPromo).isValid) {
        fullyCompliantChecklists++;
      }
    }

    const totalApproached = timeframe === 'weekly' ? Math.max(1, Math.round(mmContracts.length * 0.35)) : timeframe === 'quarterly' ? mmContracts.length * 3 : mmContracts.length;
    const avgComm = totalApproached > 0 ? Math.round((totalComm / (mmContracts.length || 1)) * 10) / 10 : 0;
    const target = Math.max(1, Math.round((mm.monthlyTarget || 6) * targetMultiplier));
    const progress = Math.min(100, Math.round((totalApproached / target) * 100));
    const complianceRate = totalApproached > 0 ? Math.round((fullyCompliantChecklists / (mmContracts.length || 1)) * 100) : 100;

    return {
      memberId: mm.id,
      name: mm.name,
      title: mm.title || 'Market Manager',
      region: mm.region || 'Worldwide',
      avatar: mm.avatar,
      totalApproached,
      contractsCount,
      promotionsCount,
      avgCommissionRate: avgComm,
      targetProgressPercent: progress,
      inSourcingPipelineCount: inSourcingCount,
      liveCount,
      checklistComplianceRate: complianceRate,
    };
  });
}

/**
 * Normalizes difficulty rating to 1-10 scale
 */
export function normalizeDifficulty(score?: number): number {
  if (score === undefined || score === null) return 5;
  if (score > 10) {
    return Math.max(1, Math.min(10, Math.round(score / 10)));
  }
  return Math.max(1, Math.min(10, Math.round(score)));
}

/**
 * Official SLA Turnaround Standards by Difficulty Rating (1 to 10 points)
 * 1 point  -> 30 minutes (0.5 hour)
 * 2 points -> 1 hour
 * 3 points -> 2 hours
 * 4 points -> 3 hours
 * 5 points -> 4 hours
 * 6 points -> 5 hours
 * 7 points -> 6 hours
 * 8 points -> 7 hours
 * 9 points -> 8 hours
 * 10 points -> 9 hours
 */
export const SLA_DIFFICULTY_HOURS_MAP: Record<number, number> = {
  1: 0.5,
  2: 1.0,
  3: 2.0,
  4: 3.0,
  5: 4.0,
  6: 5.0,
  7: 6.0,
  8: 7.0,
  9: 8.0,
  10: 9.0,
};

export function calculateExpectedTurnaroundHours(difficultyScore: number = 5, _isPromo?: boolean): number {
  const norm = normalizeDifficulty(difficultyScore);
  if (norm === 1) return 0.5;
  return Math.max(0.5, norm - 1);
}

export interface SLAIndicator {
  status: 'faster' | 'on_time' | 'delayed';
  differenceHours: number; // actual - expected
  formattedDiff: string;
  label: string;
  colorClass: string;
  badgeClass: string;
}

/**
 * Indicates whether the specialist is taking more or less than the expected SLA time
 */
export function getSLAIndicator(actualHours: number, expectedHours: number): SLAIndicator {
  const diff = Math.round((actualHours - expectedHours) * 10) / 10;
  if (diff < -0.05) {
    return {
      status: 'faster',
      differenceHours: diff,
      formattedDiff: `${Math.abs(diff)}h Faster`,
      label: 'Ahead of Expected SLA',
      colorClass: 'text-emerald-500',
      badgeClass: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30',
    };
  } else if (diff <= 0.05) {
    return {
      status: 'on_time',
      differenceHours: diff,
      formattedDiff: 'On Target',
      label: 'Optimal Target SLA',
      colorClass: 'text-emerald-400',
      badgeClass: 'bg-emerald-400/10 text-emerald-400 border-emerald-400/30',
    };
  } else {
    return {
      status: 'delayed',
      differenceHours: diff,
      formattedDiff: `+${diff}h Delayed`,
      label: 'Exceeded Expected SLA',
      colorClass: 'text-rose-500',
      badgeClass: 'bg-rose-500/10 text-rose-500 border-rose-500/30',
    };
  }
}

/**
 * Get difficulty tier presentation details (1 to 10 scale)
 */
export function getDifficultyTier(score: number = 5): {
  tier: 'easy' | 'moderate' | 'high' | 'critical';
  label: string;
  colorClass: string;
  bgClass: string;
  badgeClass: string;
} {
  const norm = normalizeDifficulty(score);
  if (norm <= 2) {
    return {
      tier: 'easy',
      label: 'Easy / Simple',
      colorClass: 'text-emerald-700 dark:text-emerald-300',
      bgClass: 'bg-emerald-500',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
    };
  }
  if (norm <= 5) {
    return {
      tier: 'moderate',
      label: 'Moderate',
      colorClass: 'text-blue-700 dark:text-blue-300',
      bgClass: 'bg-blue-500',
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800'
    };
  }
  if (norm <= 8) {
    return {
      tier: 'high',
      label: 'High Complexity',
      colorClass: 'text-amber-700 dark:text-amber-300',
      bgClass: 'bg-amber-500',
      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800'
    };
  }
  return {
    tier: 'critical',
    label: 'Critical / Multi-Season',
    colorClass: 'text-purple-700 dark:text-purple-300',
    bgClass: 'bg-purple-600',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800'
  };
}

/**
 * Calculate Sourcing Staff performance (Data Entry & QC)
 * - Difficulty points: sum of difficulty ratings (1 to 10) of completed tasks
 * - Minus points: penalties (-1 to -30) deducted from performance
 * - Stop Sell rule: each 10 actions of stop sell = 1 point
 * - Top Achiever: exactly 1 top achiever for Data Entry and 1 top achiever for QC
 */
export function calculateSourcingStaffPerformances(
  members: TeamMember[],
  contracts: ContractPromotionItem[],
  penalties: any[] = [],
  emailTasks: any[] = [],
  timeframe: LeaderboardTimeframe = 'monthly'
): SourcingStaffPerformance[] {
  const sourcingMembers = members.filter(
    (m) => m.role === 'sourcing_data_entry' || m.role === 'sourcing_qc'
  );

  const pointsMult = timeframe === 'weekly' ? 0.28 : timeframe === 'quarterly' ? 2.8 : 1;
  const targetMult = timeframe === 'weekly' ? 0.25 : timeframe === 'quarterly' ? 3 : 1;

  const results: SourcingStaffPerformance[] = sourcingMembers.map((staff) => {
    // 1. Penalties assigned to this staff member
    const memberPenalties = penalties.filter(
      (p) => p.staffMemberId === staff.id || p.staffMemberName === staff.name
    );
    const penaltyPointsDeducted = memberPenalties.reduce(
      (acc, p) => acc + Math.abs(p.points || 0), 
      0
    );

    // 2. Stop sell actions handled by this staff member (10 actions = 1 point)
    const stopSellCount = emailTasks.filter(
      (t) => (t.handledByAgent === staff.name || t.assignedAgent === staff.name) && t.actionType === 'stop_sell'
    ).length;
    // Mohammed Yehia Zakaria is the primary Stop-Sell on-duty specialist in demo data if none explicitly assigned
    const effectiveStopSellCount =
      (staff.name === 'Mohammed Yehia Zakaria' || staff.name === 'Yehia') && stopSellCount === 0
        ? 25
        : stopSellCount;
    const stopSellPoints = Math.floor(effectiveStopSellCount / 10);

    if (staff.role === 'sourcing_data_entry') {
      const staffContracts = contracts.filter(
        (c) => c.sourcingDataEntryAgent === staff.name || c.dataEntry?.loadedBy === staff.name
      );

      const loadingContracts = staffContracts.filter((c) => c.stage === 'sourcing_data_entry');
      const loading = loadingContracts.length;
      const contractsLoadingCount = loadingContracts.filter((c) => !c.contractType?.includes('promo') && c.contractType !== 'stay_pay_offer').length;
      const promotionsLoadingCount = loadingContracts.filter((c) => c.contractType?.includes('promo') || c.contractType === 'stay_pay_offer').length;

      const loadedList = staffContracts.filter((c) => 
        ['assigned_to_qc', 'sourcing_qc', 'live_on_platform'].includes(c.stage)
      );
      const loadedAndCompleted = loadedList.length;
      const contractsLoadedCount = loadedList.filter((c) => !c.contractType?.includes('promo') && c.contractType !== 'stay_pay_offer').length;
      const promotionsLoadedCount = loadedList.filter((c) => c.contractType?.includes('promo') || c.contractType === 'stay_pay_offer').length;

      const revisions = staffContracts.filter((c) => c.stage === 'revision_needed').length;

      const target = Math.max(1, Math.round((staff.monthlyTarget || 8) * targetMult));
      const progress = Math.min(100, Math.round((loadedAndCompleted / target) * 100));

      // 1-10 Difficulty points
      const diffScores = loadedList.map(c => normalizeDifficulty(c.difficultyScore));
      const baseDiffPoints =
        staff.name === 'Ezzeldin Ayman Mohammed' || staff.name === 'Ezz Ayman'
          ? 24
          : staff.name === 'Farah Hesham Abdelatif' || staff.name === 'Farah Hesham'
            ? 28
            : staff.name === 'Gehad Fekry Fawzy' || staff.name === 'Gehad'
              ? 22
              : 18;
      const rawDiffPoints = diffScores.length > 0 ? diffScores.reduce((a, b) => a + b, 0) : baseDiffPoints;
      const computedDiffPoints = Math.max(1, Math.round(rawDiffPoints * pointsMult));
      const effectiveStopSellPoints = Math.round(stopSellPoints * pointsMult);
      const effectivePenalties = timeframe === 'weekly' ? Math.round(penaltyPointsDeducted * 0.5) : timeframe === 'quarterly' ? penaltyPointsDeducted * 2 : penaltyPointsDeducted;
      const avgDiff = diffScores.length > 0 ? Math.round((rawDiffPoints / diffScores.length) * 10) / 10 : 5;

      const slaEfficiency = Math.max(60, Math.min(140, 105 - revisions * 5));

      // Final performance calculation: Difficulty + Stop Sell points - Minus Points
      const totalPerformanceScore = Math.max(
        0, 
        computedDiffPoints + effectiveStopSellPoints - effectivePenalties
      );

      return {
        memberId: staff.id,
        name: staff.name,
        title: staff.title || 'Sourcing Specialist (Data Entry)',
        avatar: staff.avatar,
        roleType: 'data_entry',
        staffColorHex: staff.staffColorHex,
        currentlyLoading: loading,
        contractsLoadingCount,
        promotionsLoadingCount,
        completedAndLoaded: loadedAndCompleted,
        contractsLoadedCount,
        promotionsLoadedCount,
        revisionRequiredCount: revisions,
        targetProgressPercent: progress,
        auditedCount: 0,
        setLiveCount: 0,
        returnedForRevisionCount: 0,
        firstTimePassRate: 100,
        avgDifficultyHandled: avgDiff,
        totalDifficultyPoints: computedDiffPoints,
        stopSellActionsHandled: effectiveStopSellCount,
        stopSellPoints,
        penaltiesTotal: penaltyPointsDeducted,
        penaltiesList: memberPenalties,
        totalPerformanceScore,
        slaTurnaroundEfficiency: slaEfficiency,
        topAchieverPoints: totalPerformanceScore,
      };
    } else {
      // Sourcing QC Specialist
      const staffAudits = contracts.filter(
        (c) => c.sourcingQcAgent === staff.name || c.qcAudit?.qcAgent === staff.name
      );

      const live = staffAudits.filter((c) => c.stage === 'live_on_platform').length;
      const returned = staffAudits.filter((c) => c.stage === 'revision_needed' || c.qcAudit?.qcStatus === 'rejected_for_revisions').length;
      const totalAudited = live + returned;
      const passRate = totalAudited > 0 ? Math.round((live / totalAudited) * 100) : 100;

      const completedAudits = staffAudits.filter(c => c.stage === 'live_on_platform');
      const diffScores = completedAudits.map(c => normalizeDifficulty(c.difficultyScore));
      const baseDiffPoints =
        staff.name === 'Farah Sobhy Abdellah' || staff.name === 'Farah Sobhy'
          ? 32
          : staff.name === 'Menna'
            ? 26
            : staff.name === 'Esraa'
              ? 22
              : 18;
      const rawDiffPoints = diffScores.length > 0 ? diffScores.reduce((a: number, b: number) => a + b, 0) : baseDiffPoints;
      const computedDiffPoints = Math.max(1, Math.round(rawDiffPoints * pointsMult));
      const effectiveStopSellPoints = Math.round(stopSellPoints * pointsMult);
      const effectivePenalties = timeframe === 'weekly' ? Math.round(penaltyPointsDeducted * 0.5) : timeframe === 'quarterly' ? penaltyPointsDeducted * 2 : penaltyPointsDeducted;
      const avgDiff = diffScores.length > 0 ? Math.round((rawDiffPoints / diffScores.length) * 10) / 10 : 6;

      const slaEfficiency = Math.max(70, Math.min(135, Math.round(passRate * 1.1)));

      // Final performance calculation: Difficulty + Stop Sell points - Minus Points
      const totalPerformanceScore = Math.max(
        0, 
        computedDiffPoints + effectiveStopSellPoints - effectivePenalties
      );

      return {
        memberId: staff.id,
        name: staff.name,
        title: staff.title || 'Quality Control Specialist',
        avatar: staff.avatar,
        roleType: 'qc',
        staffColorHex: staff.staffColorHex,
        currentlyLoading: 0,
        completedAndLoaded: 0,
        revisionRequiredCount: 0,
        targetProgressPercent: Math.min(100, Math.round((live / (staff.monthlyTarget || 8)) * 100)),
        auditedCount: totalAudited,
        setLiveCount: live,
        returnedForRevisionCount: returned,
        firstTimePassRate: passRate,
        avgDifficultyHandled: avgDiff,
        totalDifficultyPoints: computedDiffPoints,
        stopSellActionsHandled: effectiveStopSellCount,
        stopSellPoints,
        penaltiesTotal: penaltyPointsDeducted,
        penaltiesList: memberPenalties,
        totalPerformanceScore,
        slaTurnaroundEfficiency: slaEfficiency,
        topAchieverPoints: totalPerformanceScore,
      };
    }
  });

  // Pick exactly ONE top achiever in Data Entry team and ONE in QC team
  const dataEntryStaff = results.filter((s) => s.roleType === 'data_entry').sort((a, b) => b.totalPerformanceScore - a.totalPerformanceScore);
  const qcStaff = results.filter((s) => s.roleType === 'qc').sort((a, b) => b.totalPerformanceScore - a.totalPerformanceScore);

  // Clear any existing top achiever flags first
  results.forEach((s) => {
    s.isTopAchiever = false;
    s.achieverCategory = undefined;
    s.achieverRank = undefined;
  });

  if (dataEntryStaff.length > 0) {
    dataEntryStaff[0].isTopAchiever = true;
    dataEntryStaff[0].achieverCategory = 'data_entry';
    dataEntryStaff[0].achieverRank = 1;
  }

  if (qcStaff.length > 0) {
    qcStaff[0].isTopAchiever = true;
    qcStaff[0].achieverCategory = 'qc';
    qcStaff[0].achieverRank = 1;
  }

  // Sort results descending by totalPerformanceScore so the leaderboard reflects actual ranking
  results.sort((a, b) => b.totalPerformanceScore - a.totalPerformanceScore);

  return results;
}

/**
 * Format currency with international shorthand (supports all ISO 4217 world currencies)
 */
export function formatCurrency(amount: number, currency: string = 'USD'): string {
  const safeCode = (currency || 'USD').trim().toUpperCase();
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: safeCode,
      maximumFractionDigits: 0
    }).format(amount);
  } catch {
    return `${safeCode} ${Math.round(amount).toLocaleString('en-US')}`;
  }
}
