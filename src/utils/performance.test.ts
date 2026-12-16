import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_PENALTY_POINTS,
  isAllowedPenaltyPoint,
  calculateExpectedTurnaroundHours10,
  getDifficultyTier10,
  calculateStopSellPoints,
  calculateStaffPerformanceScore,
  canAssignMistakePenalty,
  findTopAchievers,
  calculateShiftingFinancials,
  resolveShiftingDestination
} from './performance.ts';

test('allowed penalty points strictly matches integers from -1 down to -30', () => {
  const expected = Array.from({ length: 30 }, (_, idx) => -(idx + 1));
  assert.deepEqual(Array.from(ALLOWED_PENALTY_POINTS), expected);

  assert.equal(isAllowedPenaltyPoint(-1), true);
  assert.equal(isAllowedPenaltyPoint(-5), true);
  assert.equal(isAllowedPenaltyPoint(-15), true);
  assert.equal(isAllowedPenaltyPoint(-30), true);
  assert.equal(isAllowedPenaltyPoint(0), false);
  assert.equal(isAllowedPenaltyPoint(-31), false);
  assert.equal(isAllowedPenaltyPoint(-1.5), false);
  assert.equal(isAllowedPenaltyPoint(10), false);
});

test('calculateExpectedTurnaroundHours10 accurately scales 1-10', () => {
  // Promos: 2h at 1, 12h at 10
  assert.equal(calculateExpectedTurnaroundHours10(1, true), 2);
  assert.equal(calculateExpectedTurnaroundHours10(10, true), 12);

  // Contracts: 4h at 1, 36h at 10
  assert.equal(calculateExpectedTurnaroundHours10(1, false), 4);
  assert.equal(calculateExpectedTurnaroundHours10(10, false), 36);

  // Clamping
  assert.equal(calculateExpectedTurnaroundHours10(0, false), 4);
  assert.equal(calculateExpectedTurnaroundHours10(15, false), 36);
});

test('getDifficultyTier10 partitions 1-10 correctly', () => {
  assert.equal(getDifficultyTier10(1).tier, 'easy');
  assert.equal(getDifficultyTier10(2).tier, 'easy');
  assert.equal(getDifficultyTier10(3).tier, 'moderate');
  assert.equal(getDifficultyTier10(5).tier, 'moderate');
  assert.equal(getDifficultyTier10(6).tier, 'high');
  assert.equal(getDifficultyTier10(8).tier, 'high');
  assert.equal(getDifficultyTier10(9).tier, 'critical');
  assert.equal(getDifficultyTier10(10).tier, 'critical');
});

test('calculateStopSellPoints follows 10 actions = 1 point rule', () => {
  assert.equal(calculateStopSellPoints(0), 0);
  assert.equal(calculateStopSellPoints(9), 0);
  assert.equal(calculateStopSellPoints(10), 1);
  assert.equal(calculateStopSellPoints(25), 2);
  assert.equal(calculateStopSellPoints(100), 10);
});

test('calculateStaffPerformanceScore subtracts penalty points correctly', () => {
  // 50 difficulty points + 2 stop sell points - 9 penalty points = 43
  const scoreA = calculateStaffPerformanceScore({
    difficultyPoints: 50,
    stopSellPoints: 2,
    penaltyPointsTotal: -9
  });
  assert.equal(scoreA, 43);

  // Penalty passed as positive magnitude 6
  const scoreB = calculateStaffPerformanceScore({
    difficultyPoints: 30,
    stopSellPoints: 1,
    penaltyPointsTotal: 6
  });
  assert.equal(scoreB, 25);

  // Floor at 0
  const scoreC = calculateStaffPerformanceScore({
    difficultyPoints: 5,
    stopSellPoints: 0,
    penaltyPointsTotal: -30
  });
  assert.equal(scoreC, 0);
});

test('canAssignMistakePenalty strictly authorises Yousef Ahmed and Karim Khamis', () => {
  assert.equal(canAssignMistakePenalty('Yousef Ahmed'), true);
  assert.equal(canAssignMistakePenalty('Karim Khamis'), true);
  assert.equal(canAssignMistakePenalty('yousef ahmed'), true);
  assert.equal(canAssignMistakePenalty('Ezz Ayman'), false);
  assert.equal(canAssignMistakePenalty('Khaled Farouk'), false);
  assert.equal(canAssignMistakePenalty('Farah Sobhy'), false);
});

test('findTopAchievers picks exactly one Data Entry and one QC achiever', () => {
  const staff = [
    { memberId: '1', name: 'Ezz Ayman', roleType: 'data_entry' as const, score: 45 },
    { memberId: '2', name: 'Farah Hesham', roleType: 'data_entry' as const, score: 55 },
    { memberId: '3', name: 'Gehad', roleType: 'data_entry' as const, score: 30 },
    { memberId: '4', name: 'Farah Sobhy', roleType: 'qc' as const, score: 62 },
    { memberId: '5', name: 'Omar', roleType: 'qc' as const, score: 48 },
  ];

  const { topDataEntry, topQC } = findTopAchievers(staff);
  assert.equal(topDataEntry?.name, 'Farah Hesham');
  assert.equal(topQC?.name, 'Farah Sobhy');
});

test('calculateShiftingFinancials computes totals and profit earned', () => {
  const result = calculateShiftingFinancials({
    originalRoomRate: 150,
    shiftingRoomRate: 200,
    totalRoomNights: 5,
  });

  assert.equal(result.totalOriginalRate, 750);
  assert.equal(result.totalShiftingRate, 1000);
  assert.equal(result.differenceProfit, 250);
});

test('resolveShiftingDestination derives location from filters or matching hotel cleanly', () => {
  const sampleHotels = [
    { name: 'Atlantis The Palm', city: 'Dubai', country: 'United Arab Emirates' },
    { name: 'Ritz Paris', city: 'Paris', country: 'France' },
  ];

  assert.equal(
    resolveShiftingDestination({
      selectedCountry: 'France',
      selectedCity: 'Paris',
      hotelName: 'Custom Boutique Hotel',
      hotels: sampleHotels,
    }),
    'Paris, France'
  );

  assert.equal(
    resolveShiftingDestination({
      selectedCountry: 'all',
      selectedCity: 'all',
      hotelName: 'atlantis the palm',
      hotels: sampleHotels,
    }),
    'Dubai, United Arab Emirates'
  );

  assert.equal(
    resolveShiftingDestination({
      selectedCountry: 'all',
      selectedCity: 'all',
      hotelName: 'Unlisted Resort',
      hotels: sampleHotels,
    }),
    ''
  );
});

