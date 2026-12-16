import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isCountryPermitted,
  isDataEntryReadyForQC,
  isReadyToGoLive,
  validateMarketManagerChecklist,
  calculateMarketManagerPerformances,
  calculateSourcingStaffPerformances,
  canLoadHotelIntoProperties,
  getAvailableCountries,
  getAvailableCities,
  getAvailableHotels,
  filterHotelsCascade,
  calculateExpectedTurnaroundHours,
  getDifficultyTier
} from './crmLogic.ts';
import { checkHotelAvoidance } from '../data/globalHotelsCatalog.ts';
import type { DataEntryChecklist, TeamMember, ContractPromotionItem, MarketManagerChecklist, HotelAccount } from '../types/crm.ts';

test('isCountryPermitted allows UAE, United Arab Emirates, and global destinations', () => {
  // UAE and its emirates are fully permitted
  assert.equal(isCountryPermitted('UAE').permitted, true);
  assert.equal(isCountryPermitted('United Arab Emirates').permitted, true);
  assert.equal(isCountryPermitted('Dubai').permitted, true);
  assert.equal(isCountryPermitted('Abu Dhabi').permitted, true);

  // Worldwide destinations are fully permitted
  assert.equal(isCountryPermitted('France').permitted, true);
  assert.equal(isCountryPermitted('Thailand').permitted, true);
  assert.equal(isCountryPermitted('Italy').permitted, true);
  assert.equal(isCountryPermitted('Japan').permitted, true);
  assert.equal(isCountryPermitted('Egypt').permitted, true);
});

test('checkHotelAvoidance enforces policy to not avoid any hotel', () => {
  // Policy: "Do not avoid any hotel"
  const uaeHotel = checkHotelAvoidance('Atlantis The Royal', 'United Arab Emirates', 'Dubai');
  assert.equal(uaeHotel.isAvoided, false);

  const burjAlArab = checkHotelAvoidance('Burj Al Arab Jumeirah', 'UAE', 'Dubai');
  assert.equal(burjAlArab.isAvoided, false);

  const italyHotel = checkHotelAvoidance('Riviera Plaza & Grand Suites', 'Italy', 'Rome');
  assert.equal(italyHotel.isAvoided, false);

  const parisHotel = checkHotelAvoidance('Le Bristol Paris', 'France', 'Paris');
  assert.equal(parisHotel.isAvoided, false);
});

test('canLoadHotelIntoProperties allows UAE and global hotels, guarding only against duplicates', () => {
  const existingHotels = [
    { id: 'h-1', name: 'Grand Hotel Tremezzo', city: 'Lake Como', country: 'Italy' },
    { id: 'h-2', name: 'Shinjuku Granbell Luxury Hotel', city: 'Tokyo', country: 'Japan' },
  ];

  // 1. UAE property is permitted to load
  const uaeHotel = { name: 'Atlantis The Royal', country: 'United Arab Emirates', city: 'Dubai' };
  const uaeResult = canLoadHotelIntoProperties(uaeHotel, existingHotels);
  assert.equal(uaeResult.canLoad, true);
  assert.equal(uaeResult.isAvoided, false);
  assert.equal(uaeResult.isDuplicate, false);

  // 2. Duplicate hotel already in active properties is prevented
  const duplicateHotel = { name: 'Grand Hotel Tremezzo', country: 'Italy', city: 'Lake Como' };
  const dupResult = canLoadHotelIntoProperties(duplicateHotel, existingHotels);
  assert.equal(dupResult.canLoad, false);
  assert.equal(dupResult.isDuplicate, true);

  // 3. Valid new global hotel
  const validHotel = { name: 'Le Bristol Paris', country: 'France', city: 'Paris' };
  const validResult = canLoadHotelIntoProperties(validHotel, existingHotels);
  assert.equal(validResult.canLoad, true);
  assert.equal(validResult.isAvoided, false);
  assert.equal(validResult.isDuplicate, false);
});

test('Cascading Filters: 1st Filter Country, 2nd Filter City, 3rd Filter Hotel', () => {
  const mockHotels: HotelAccount[] = [
    {
      id: 'h-uae-1',
      name: 'Atlantis The Royal',
      country: 'United Arab Emirates',
      city: 'Dubai',
      region: 'EMEA',
      address: 'Palm Jumeirah',
      starRating: 5,
      activeContractsCount: 1,
      contacts: [],
    },
    {
      id: 'h-uae-2',
      name: 'Burj Al Arab Jumeirah',
      country: 'United Arab Emirates',
      city: 'Dubai',
      region: 'EMEA',
      address: 'Jumeirah Beach',
      starRating: 5,
      activeContractsCount: 1,
      contacts: [],
    },
    {
      id: 'h-uae-3',
      name: 'Emirates Palace Mandarin Oriental',
      country: 'United Arab Emirates',
      city: 'Abu Dhabi',
      region: 'EMEA',
      address: 'Corniche',
      starRating: 5,
      activeContractsCount: 1,
      contacts: [],
    },
    {
      id: 'h-fr-1',
      name: 'Le Bristol Paris',
      country: 'France',
      city: 'Paris',
      region: 'EMEA',
      address: 'Faubourg Saint-Honore',
      starRating: 5,
      activeContractsCount: 0,
      contacts: [],
    },
    {
      id: 'h-jp-1',
      name: 'Aman Tokyo',
      country: 'Japan',
      city: 'Tokyo',
      region: 'APAC',
      address: 'Otemachi',
      starRating: 5,
      activeContractsCount: 0,
      contacts: [],
    },
  ];

  // 1st Filter: Country Extraction
  const countries = getAvailableCountries(mockHotels);
  assert.ok(countries.includes('United Arab Emirates'));
  assert.ok(countries.includes('France'));
  assert.ok(countries.includes('Japan'));

  // 2nd Filter: City Extraction cascading from Country
  const uaeCities = getAvailableCities(mockHotels, 'United Arab Emirates');
  assert.deepEqual(uaeCities, ['Abu Dhabi', 'Dubai']);

  const franceCities = getAvailableCities(mockHotels, 'France');
  assert.deepEqual(franceCities, ['Paris']);

  // 3rd Filter: Hotel Extraction cascading from Country and City
  const dubaiHotels = getAvailableHotels(mockHotels, 'United Arab Emirates', 'Dubai');
  assert.equal(dubaiHotels.length, 2);
  assert.deepEqual(dubaiHotels.map(h => h.name).sort(), ['Atlantis The Royal', 'Burj Al Arab Jumeirah'].sort());

  const abuDhabiHotels = getAvailableHotels(mockHotels, 'United Arab Emirates', 'Abu Dhabi');
  assert.equal(abuDhabiHotels.length, 1);
  assert.equal(abuDhabiHotels[0].name, 'Emirates Palace Mandarin Oriental');

  // Full Cascade filter execution
  // Step 1: Filter by Country 'United Arab Emirates'
  const filterByCountry = filterHotelsCascade(mockHotels, { country: 'United Arab Emirates' });
  assert.equal(filterByCountry.length, 3);

  // Step 2: Filter by City 'Dubai' in 'United Arab Emirates'
  const filterByCity = filterHotelsCascade(mockHotels, { country: 'United Arab Emirates', city: 'Dubai' });
  assert.equal(filterByCity.length, 2);

  // Step 3: Filter by Hotel 'Atlantis The Royal' (id 'h-uae-1')
  const filterByHotel = filterHotelsCascade(mockHotels, { country: 'United Arab Emirates', city: 'Dubai', hotelId: 'h-uae-1' });
  assert.equal(filterByHotel.length, 1);
  assert.equal(filterByHotel[0].name, 'Atlantis The Royal');
});

test('validateMarketManagerChecklist validates all 12 points for contracts', () => {
  const completeChecklist: MarketManagerChecklist = {
    durationChecked: true,
    currencyChecked: true,
    marketsChecked: true,
    allotmentChecked: true,
    releasePeriodChecked: true,
    childrenPolicyChecked: true,
    cancellationPolicyChecked: true,
    extraBedChecked: true,
    mealPlanChecked: true,
    paymentMethodChecked: true,
    taxesAndVatChecked: true,
    mailingListChecked: true,
  };

  const validation = validateMarketManagerChecklist(completeChecklist, false);
  assert.equal(validation.isValid, true);
  assert.equal(validation.missingPoints.length, 0);
  assert.equal(validation.completedCount, 12);

  const incompleteChecklist: MarketManagerChecklist = {
    ...completeChecklist,
    extraBedChecked: false,
    taxesAndVatChecked: false,
  };

  const invalidResult = validateMarketManagerChecklist(incompleteChecklist, false);
  assert.equal(invalidResult.isValid, false);
  assert.equal(invalidResult.missingPoints.length, 2);
});

test('isDataEntryReadyForQC requires all 6 loading tasks checked', () => {
  const incomplete: DataEntryChecklist = {
    ratePlansLoaded: true,
    roomCategoriesMapped: true,
    inventoryAllotmentsConfigured: true,
    mealPlansSet: true,
    cancellationPoliciesLoaded: false,
    taxesAndServiceChargesVerified: true
  };
  assert.equal(isDataEntryReadyForQC(incomplete), false);

  const complete: DataEntryChecklist = {
    ...incomplete,
    cancellationPoliciesLoaded: true
  };
  assert.equal(isDataEntryReadyForQC(complete), true);
});

test('calculateMarketManagerPerformances computes contract and promo breakdown correctly', () => {
  const mockMM: TeamMember = {
    id: 'mm-1',
    name: 'Mohamed Badawy',
    email: 'mohamed.badawy@nowworld.com',
    role: 'contracting',
    title: 'Market Manager - UAE & Middle East',
    avatar: '',
    monthlyTarget: 4,
    shiftsOnDutyStopSell: [],
    isCurrentStopSellDuty: false,
  };

  const mockContracts: ContractPromotionItem[] = [
    {
      id: 'c-1',
      title: 'Dubai Summer Flash Promo',
      hotelId: 'h-1',
      hotelName: 'Atlantis The Royal',
      destinationCity: 'Dubai',
      destinationCountry: 'United Arab Emirates',
      contractType: 'flash_sale_promo',
      stage: 'live_on_platform',
      priority: 'urgent',
      currency: 'AED',
      commissionPercentage: 20,
      validFrom: '2026-06-01',
      validTo: '2026-09-30',
      approachedBy: 'Mohamed Badawy',
      contractingOwner: 'Mohamed Badawy',
      approachedDate: '2026-05-01',
      lastUpdatedDate: '2026-05-10',
      mmChecklist: {
        durationChecked: true,
        durationSeasonalityNotes: 'Verified',
        currencyChecked: true,
        currencyCode: 'AED',
        marketsChecked: true,
        targetMarkets: 'all_markets',
        allotmentChecked: true,
        allotmentType: 'allotment_rooms',
        allotmentRoomCount: 10,
        releasePeriodChecked: true,
        releaseDays: 3,
        childrenPolicyChecked: true,
        childrenPolicyNotes: '0-5 free',
        cancellationPolicyChecked: true,
        cancellationPolicyNotes: 'Standard 72h',
        extraBedChecked: true,
        extraBedNotes: 'Triple supplement',
        mealPlanChecked: true,
        mealPlanType: 'Buffet Breakfast',
        paymentMethodChecked: true,
        paymentMethod: 'VCC',
        taxesAndVatChecked: true,
        taxPolicy: 'inclusive_all',
        mailingListChecked: true,
        hotelReservationEmail: 'reservations@hotel.com',
      },
      dataEntry: {
        ratePlansLoaded: true,
        roomCategoriesMapped: true,
        inventoryAllotmentsConfigured: true,
        mealPlansSet: true,
        cancellationPoliciesLoaded: true,
        taxesAndServiceChargesVerified: true,
      },
      qcAudit: {
        ratesAccurate: true,
        allotmentAndCutoffVerified: true,
        cancellationPenaltiesChecked: true,
        blackoutAndValidityDatesConfirmed: true,
        markupAndNetTaxesCalibrated: true,
        channelManagerSynced: true,
        qcStatus: 'passed',
      },
      inquiries: [],
    },
  ];

  const performances = calculateMarketManagerPerformances([mockMM], mockContracts);
  assert.equal(performances.length, 1);
  assert.equal(performances[0].promotionsCount, 1);
  assert.equal(performances[0].contractsCount, 0);
  assert.equal(performances[0].totalApproached, 1);
  assert.equal(performances[0].targetProgressPercent, 25);
});

test('calculateExpectedTurnaroundHours scales with difficulty score (1 to 10)', () => {
  // User SLA specifications:
  // 1 pt: 0.5h (30 min)
  // 2 pts: 1h, 3 pts: 2h, 4 pts: 3h, 5 pts: 4h, 6 pts: 5h, 7 pts: 6h, 8 pts: 7h, 9 pts: 8h, 10 pts: 9h
  assert.equal(calculateExpectedTurnaroundHours(1), 0.5);
  assert.equal(calculateExpectedTurnaroundHours(2), 1.0);
  assert.equal(calculateExpectedTurnaroundHours(3), 2.0);
  assert.equal(calculateExpectedTurnaroundHours(4), 3.0);
  assert.equal(calculateExpectedTurnaroundHours(5), 4.0);
  assert.equal(calculateExpectedTurnaroundHours(6), 5.0);
  assert.equal(calculateExpectedTurnaroundHours(7), 6.0);
  assert.equal(calculateExpectedTurnaroundHours(8), 7.0);
  assert.equal(calculateExpectedTurnaroundHours(9), 8.0);
  assert.equal(calculateExpectedTurnaroundHours(10), 9.0);

  // Tiers (1 to 10 scale)
  assert.equal(getDifficultyTier(1).tier, 'easy');
  assert.equal(getDifficultyTier(4).tier, 'moderate');
  assert.equal(getDifficultyTier(7).tier, 'high');
  assert.equal(getDifficultyTier(10).tier, 'critical');
});


