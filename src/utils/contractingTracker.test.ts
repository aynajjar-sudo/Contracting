import { test } from 'node:test';
import assert from 'node:assert';
import { CONTRACTING_TRACKER_OCTOBER_2026 } from '../data/contractingTrackerOctober2026.ts';

test('Contracting Tracker October 2026 has all 475 sequential records matching attached report', () => {
  assert.strictEqual(CONTRACTING_TRACKER_OCTOBER_2026.length, 475);

  // Check first record
  const first = CONTRACTING_TRACKER_OCTOBER_2026[0];
  assert.strictEqual(first.count, 1);
  assert.strictEqual(first.contractorName, 'Khaled Farouk');
  assert.strictEqual(first.hotelName, 'Hilton Dalaman Sarigerme Resort & Spa');
  assert.strictEqual(first.country, 'Turkey');
  assert.strictEqual(first.contractType, 'Promotion');
  assert.strictEqual(first.receivedDate, '10/1/2026');
  assert.strictEqual(first.sentToLoadingTeamDate, '10/1/2026');

  // Check last record (#475)
  const last = CONTRACTING_TRACKER_OCTOBER_2026[474];
  assert.strictEqual(last.count, 475);
  assert.strictEqual(last.contractorName, 'Toqa Mohamed');
  assert.ok(last.hotelName.toLowerCase().includes('hilton malta'));
  assert.strictEqual(last.country, 'Malta');
  assert.strictEqual(last.contractType, 'New');

  // Verify all counts are unique and from 1 to 475
  const counts = CONTRACTING_TRACKER_OCTOBER_2026.map(r => r.count);
  const uniqueCounts = new Set(counts);
  assert.strictEqual(uniqueCounts.size, 475);
});

test('Contractor volume breakdown accurately reflects all assigned contractors', () => {
  const counts: Record<string, number> = {};
  for (const row of CONTRACTING_TRACKER_OCTOBER_2026) {
    counts[row.contractorName] = (counts[row.contractorName] || 0) + 1;
  }

  assert.strictEqual(counts['Khaled Farouk'], 63);
  assert.strictEqual(counts['Tamer Mosaad'], 125);
  assert.strictEqual(counts['Amir Essam'], 84);
  assert.strictEqual(counts['Mohamed Badawy'], 92);
  assert.strictEqual(counts['Toqa Mohamed'], 111);
});

test('Contract types are strictly categorized into Promotion, New, and Renewal', () => {
  const validTypes = new Set(['Promotion', 'New', 'Renewal']);
  for (const row of CONTRACTING_TRACKER_OCTOBER_2026) {
    assert.ok(validTypes.has(row.contractType), `Invalid contract type: ${row.contractType}`);
  }

  const promoCount = CONTRACTING_TRACKER_OCTOBER_2026.filter(r => r.contractType === 'Promotion').length;
  const newCount = CONTRACTING_TRACKER_OCTOBER_2026.filter(r => r.contractType === 'New').length;
  const renewalCount = CONTRACTING_TRACKER_OCTOBER_2026.filter(r => r.contractType === 'Renewal').length;

  assert.strictEqual(promoCount + newCount + renewalCount, 475);
  assert.ok(promoCount > 300);
  assert.ok(newCount > 30);
  assert.ok(renewalCount > 50);
});

import {
  mapContractToTrackerRow,
  buildMergedContractingTracker,
  getVisibleTrackerRowsForUser,
} from './contractingTrackerUtils.ts';
import type { ContractPromotionItem } from '../types/crm.ts';

test('mapContractToTrackerRow correctly transforms an approached promotion and contract into tracker row format', () => {
  const dummyApproachedPromo: ContractPromotionItem = {
    id: 'contract-test-999',
    title: 'Promotion',
    hotelId: 'hotel-123',
    hotelName: 'Raffles The Palm Dubai',
    destinationCity: 'Dubai',
    destinationCountry: 'United Arab Emirates',
    contractType: 'flash_sale_promo',
    stage: 'contracting_approached',
    priority: 'urgent',
    currency: 'AED',
    commissionPercentage: 15,
    validFrom: '2026-11-01',
    validTo: '2027-02-28',
    contractingOwner: 'Mohamed Badawy',
    approachedBy: 'Mohamed Badawy',
    approachedDate: '2026-10-25',
    lastUpdatedDate: '2026-10-25',
    notes: 'Winter Flash Sale - 25% Off',
    mmChecklist: {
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
    },
    inquiries: [],
    dataEntry: {
      ratePlansLoaded: false,
      roomCategoriesMapped: false,
      inventoryAllotmentsConfigured: false,
      mealPlansSet: false,
      cancellationPoliciesLoaded: false,
      taxesAndServiceChargesVerified: false,
    },
    qcAudit: {
      ratesAccurate: false,
      allotmentAndCutoffVerified: false,
      cancellationPenaltiesChecked: false,
      blackoutAndValidityDatesConfirmed: false,
      backOfficeReferenceMatch: false,
      qcStatus: 'pending',
    },
  };

  const row = mapContractToTrackerRow(dummyApproachedPromo, 1);
  assert.strictEqual(row.count, 1);
  assert.strictEqual(row.contractorName, 'Mohamed Badawy');
  assert.strictEqual(row.hotelName, 'Raffles The Palm Dubai');
  assert.strictEqual(row.country, 'United Arab Emirates');
  assert.strictEqual(row.contractType, 'Promotion');
  assert.strictEqual(row.contractorNotes, 'Winter Flash Sale - 25% Off');
  assert.strictEqual(row.receivedDate, '10/25/2026');
  assert.strictEqual(row.sentToLoadingTeamDate, '10/25/2026');
  assert.strictEqual(row.sourceContractId, 'contract-test-999');
  assert.strictEqual(row.isLiveApproached, true);
});

test('buildMergedContractingTracker dynamically prepends approached deals from Market Managers to Contracting Tracker', () => {
  const dummyApproachedDeal: ContractPromotionItem = {
    id: 'mm-approach-476',
    title: 'Contract',
    hotelId: 'hotel-test-istanbul',
    hotelName: 'Swissotel The Bosphorus Istanbul',
    destinationCity: 'Istanbul',
    destinationCountry: 'Turkey',
    contractType: 'annual_contract',
    stage: 'contracting_approached',
    priority: 'high',
    currency: 'EUR',
    commissionPercentage: 20,
    validFrom: '2026-11-01',
    validTo: '2027-10-31',
    contractingOwner: 'Khaled Farouk',
    approachedBy: 'Khaled Farouk',
    approachedDate: '2026-10-28',
    lastUpdatedDate: '2026-10-28',
    notes: 'Annual FIT Contract 2026/2027',
    mmChecklist: {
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
    },
    inquiries: [],
    dataEntry: {
      ratePlansLoaded: false,
      roomCategoriesMapped: false,
      inventoryAllotmentsConfigured: false,
      mealPlansSet: false,
      cancellationPoliciesLoaded: false,
      taxesAndServiceChargesVerified: false,
    },
    qcAudit: {
      ratesAccurate: false,
      allotmentAndCutoffVerified: false,
      cancellationPenaltiesChecked: false,
      blackoutAndValidityDatesConfirmed: false,
      backOfficeReferenceMatch: false,
      qcStatus: 'pending',
    },
  };

  const merged = buildMergedContractingTracker(CONTRACTING_TRACKER_OCTOBER_2026, [dummyApproachedDeal]);
  assert.strictEqual(merged.length, 476);

  // Newly approached deal sent to sourcing appears at the top
  const first = merged[0];
  assert.strictEqual(first.count, 1);
  assert.strictEqual(first.hotelName, 'Swissotel The Bosphorus Istanbul');
  assert.strictEqual(first.contractorName, 'Khaled Farouk');
  assert.strictEqual(first.contractType, 'New');
  assert.strictEqual(first.isLiveApproached, true);
  assert.strictEqual(first.sourceContractId, 'mm-approach-476');

  // Next is the original first record, renumbered sequentially
  const second = merged[1];
  assert.strictEqual(second.count, 2);
  assert.strictEqual(second.hotelName, 'Hilton Dalaman Sarigerme Resort & Spa');

  // Last record is renumbered as 476
  const last = merged[475];
  assert.strictEqual(last.count, 476);
  assert.ok(last.hotelName.toLowerCase().includes('hilton malta'));
});

test('getVisibleTrackerRowsForUser restricts Market Managers strictly to their own tracker rows', () => {
  const mohamed = getVisibleTrackerRowsForUser(CONTRACTING_TRACKER_OCTOBER_2026, {
    name: 'Mohamed Badawy',
    role: 'contracting',
  });
  assert.strictEqual(mohamed.length, 92);
  assert.ok(mohamed.every((r) => r.contractorName === 'Mohamed Badawy'));

  const khaled = getVisibleTrackerRowsForUser(CONTRACTING_TRACKER_OCTOBER_2026, {
    name: 'Khaled Farouk',
    role: 'contracting',
  });
  assert.strictEqual(khaled.length, 63);
  assert.ok(khaled.every((r) => r.contractorName === 'Khaled Farouk'));

  const head = getVisibleTrackerRowsForUser(CONTRACTING_TRACKER_OCTOBER_2026, {
    name: 'Amer Alnajjar',
    role: 'head_of_contracting',
  });
  assert.strictEqual(head.length, 475);

  const supervision = getVisibleTrackerRowsForUser(CONTRACTING_TRACKER_OCTOBER_2026, {
    name: 'Youssef Ahmed',
    role: 'sourcing_leadership',
  });
  assert.strictEqual(supervision.length, 475);

  const de = getVisibleTrackerRowsForUser(CONTRACTING_TRACKER_OCTOBER_2026, {
    name: 'Ezz Ayman',
    role: 'sourcing_data_entry',
  });
  assert.strictEqual(de.length, 0);
});
