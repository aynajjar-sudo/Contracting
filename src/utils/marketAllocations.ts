/**
 * Nirvana Over The World (NOW) - Official Market Manager Country Allocations
 * Used for automated routing, weekend QC emergency ticketing, and approach attribution.
 */

export interface MarketAllocation {
  managerName: string;
  memberId: string;
  title: string;
  email: string;
  countries: string[];
}

export const MARKET_MANAGER_ALLOCATIONS: MarketAllocation[] = [
  {
    managerName: 'Khaled Farouk',
    memberId: 'mm-1',
    title: 'Market Manager',
    email: 'Khaled.farouk@nowworld.com',
    countries: [
      'Armenia',
      'Azerbaijan',
      'Lebanon',
      'Morocco',
      'Russia',
      'Tajikistan',
      'Turkey',
      'Uzbekistan'
    ]
  },
  {
    managerName: 'Amir Essam',
    memberId: 'mm-3',
    title: 'Market Manager',
    email: 'amir.essam@nowworld.com',
    countries: [
      'Saudi Arabia'
    ]
  },
  {
    managerName: 'Tamer Mosaad',
    memberId: 'mm-4',
    title: 'Market Manager',
    email: 'tamer.mosaad@nowworld.com',
    countries: [
      'Bahrain',
      'Egypt',
      'Kuwait',
      'Oman',
      'Qatar',
      'Tunis'
    ]
  },
  {
    managerName: 'Mohamed Badawy',
    memberId: 'mm-2',
    title: 'Market Manager',
    email: 'mohamed.badawy@nowworld.com',
    countries: [
      'Thailand',
      'Malaysia',
      'Indonesia',
      'Sri Lanka'
    ]
  },
  {
    managerName: 'Toqa Mohamed',
    memberId: 'mm-5',
    title: 'Market Manager',
    email: 'toqa.mohamed@nowworld.com',
    countries: [
      'Cyprus',
      'Czech Republic',
      'Greece',
      'Italy',
      'Kenya',
      'Maldives',
      'Mauritius',
      'Reunion Islands',
      'Seychelles',
      'Spain',
      'Switzerland',
      'Tanzania',
      'UK'
    ]
  },
  {
    managerName: 'Sara Mohamed',
    memberId: 'mm-6',
    title: 'Market Manager',
    email: 'sara.mohamed@nowworld.com',
    countries: [
      'Albania',
      'Austria',
      'Bosnia & Herzegovina',
      'Denmark',
      'France',
      'Georgia',
      'Germany',
      'Hong Kong',
      'Hungary',
      'Ivory Coast',
      'Kosovo',
      'Jordan',
      'Macedonia',
      'Malta',
      'Montenegro',
      'Netherlands',
      'Pakistan',
      'Philippines',
      'Poland',
      'Serbia',
      'Singapore',
      'Slovenia'
    ]
  }
];

/**
 * Resolves the designated Market Manager for any given country.
 * If country is UAE or not strictly mapped, falls back to Amer Alnajjar (Head of Contracting)
 * or the most relevant manager.
 */
export function getMarketManagerForCountry(countryName: string): {
  managerName: string;
  memberId: string;
  isMapped: boolean;
} {
  if (!countryName) {
    return {
      managerName: 'Amer Alnajjar',
      memberId: 'hoc-1',
      isMapped: false
    };
  }

  const norm = countryName.trim().toLowerCase();

  for (const alloc of MARKET_MANAGER_ALLOCATIONS) {
    const match = alloc.countries.some((c) => {
      const cNorm = c.toLowerCase();
      return norm === cNorm || norm.includes(cNorm) || cNorm.includes(norm);
    });
    if (match) {
      return {
        managerName: alloc.managerName,
        memberId: alloc.memberId,
        isMapped: true
      };
    }
  }

  // Handle common synonyms or alternate spellings
  if (norm === 'uk' || norm.includes('united kingdom') || norm.includes('britain') || norm.includes('england')) {
    return { managerName: 'Toqa Mohamed', memberId: 'mm-5', isMapped: true };
  }
  if (norm.includes('czech') || norm.includes('czeck')) {
    return { managerName: 'Toqa Mohamed', memberId: 'mm-5', isMapped: true };
  }
  if (norm.includes('reunion') || norm.includes('re union')) {
    return { managerName: 'Toqa Mohamed', memberId: 'mm-5', isMapped: true };
  }
  if (norm.includes('emirates') || norm.includes('uae') || norm.includes('dubai')) {
    return { managerName: 'Amer Alnajjar', memberId: 'hoc-1', isMapped: true };
  }

  // Default attribution to Head of Contracting
  return {
    managerName: 'Amer Alnajjar',
    memberId: 'hoc-1',
    isMapped: false
  };
}

/**
 * Returns all assigned countries in flat sorted array
 */
export function getAllAllocatedCountries(): string[] {
  const set = new Set<string>();
  MARKET_MANAGER_ALLOCATIONS.forEach((alloc) => {
    alloc.countries.forEach((c) => set.add(c));
  });
  set.add('United Arab Emirates');
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}
