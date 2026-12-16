import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getContractDeadlineDays,
  getContractUrgencyScore,
  sortContracts,
  type PipelineSortMode,
} from './pipelineSorting.ts';
import type { ContractPromotionItem } from '../types/crm.ts';

const mockBaseContract = (overrides: Partial<ContractPromotionItem>): ContractPromotionItem => ({
  id: 'contract-test-1',
  title: 'Test Contract',
  hotelId: 'h-1',
  hotelName: 'Atlantis The Royal',
  destinationCity: 'Dubai',
  destinationCountry: 'United Arab Emirates',
  contractType: 'annual_contract',
  stage: 'assigned_to_sourcing',
  priority: 'medium',
  currency: 'AED',
  commissionPercentage: 15,
  validFrom: '2026-11-01',
  validTo: '2027-10-31',
  contractingOwner: 'Hazem Al-Khatib',
  approachedDate: '2026-11-01',
  lastUpdatedDate: '2026-11-05',
  inquiries: [],
  mmChecklist: {} as any,
  dataEntry: {} as any,
  qcAudit: {} as any,
  ...overrides,
});

test('getContractDeadlineDays correctly calculates remaining days', () => {
  const refDate = new Date('2026-11-09T00:00:00Z');

  // Same day / Due today
  assert.equal(getContractDeadlineDays({ validTo: '2026-11-09' }, refDate), 1);

  // 3 days later
  assert.equal(getContractDeadlineDays({ validTo: '2026-11-12' }, refDate), 4);

  // Overdue by 2 days
  assert.equal(getContractDeadlineDays({ validTo: '2026-11-07' }, refDate), -1);

  // Missing validTo returns 9999
  assert.equal(getContractDeadlineDays({ validTo: '' }, refDate), 9999);
});

test('getContractUrgencyScore prioritizes urgent contracts and nearing deadlines', () => {
  const refDate = new Date('2026-11-09T00:00:00Z');

  const regularContract = mockBaseContract({
    id: 'c-reg',
    priority: 'low',
    validTo: '2027-10-31',
  });

  const highPriorityContract = mockBaseContract({
    id: 'c-high',
    priority: 'urgent',
    validTo: '2027-10-31',
  });

  const nearingDeadlineContract = mockBaseContract({
    id: 'c-deadline',
    priority: 'medium',
    validTo: '2026-11-11', // 2 days left
  });

  const flashSaleUrgentContract = mockBaseContract({
    id: 'c-flash',
    priority: 'high',
    validTo: '2026-11-10', // 1 day left
    taskFlag: {
      id: 'f-1',
      label: 'Flash Sale (Urgent)',
      colorName: 'Red',
      badgeBg: 'bg-red-500',
      badgeText: 'text-white',
      borderColor: 'border-red-600',
    },
  });

  const regScore = getContractUrgencyScore(regularContract, refDate);
  const highScore = getContractUrgencyScore(highPriorityContract, refDate);
  const deadlineScore = getContractUrgencyScore(nearingDeadlineContract, refDate);
  const flashScore = getContractUrgencyScore(flashSaleUrgentContract, refDate);

  assert.ok(highScore > regScore, 'Urgent priority should outscore low priority');
  assert.ok(deadlineScore > regScore, 'Nearing deadline should outscore distant expiration');
  assert.ok(flashScore > highScore, 'Flash sale + nearing deadline + high priority should have highest score');
});

test('sortContracts with auto_priority places urgent priority and nearing deadline at the top', () => {
  const refDate = new Date('2026-11-09T00:00:00Z');

  const c1 = mockBaseContract({
    id: 'c1-normal',
    hotelName: 'Zabeel House',
    priority: 'low',
    validTo: '2027-12-31', // distant
    lastUpdatedDate: '2026-11-01',
  });

  const c2 = mockBaseContract({
    id: 'c2-urgent-flag',
    hotelName: 'Burj Al Arab',
    priority: 'urgent', // Urgent priority flag
    validTo: '2027-10-31',
    lastUpdatedDate: '2026-11-02',
  });

  const c3 = mockBaseContract({
    id: 'c3-imminent-deadline',
    hotelName: 'Raffles Dubai',
    priority: 'medium',
    validTo: '2026-11-10', // 1 day remaining!
    lastUpdatedDate: '2026-11-03',
  });

  const c4 = mockBaseContract({
    id: 'c4-revision-needed',
    hotelName: 'Address Downtown',
    priority: 'high',
    stage: 'revision_needed',
    validTo: '2026-11-14', // 5 days remaining + revision needed
    lastUpdatedDate: '2026-11-04',
  });

  const sorted = sortContracts([c1, c2, c3, c4], 'auto_priority', refDate);

  // The top items must be the urgent/deadline-nearing items (c4, c2, c3), c1 must be last
  assert.equal(sorted[3].id, 'c1-normal', 'Normal low priority with distant deadline must be sorted last');
  assert.ok(['c4-revision-needed', 'c2-urgent-flag', 'c3-imminent-deadline'].includes(sorted[0].id));
});

test('sortContracts with deadline mode places nearest deadline first', () => {
  const refDate = new Date('2026-11-09T00:00:00Z');

  const c1 = mockBaseContract({ id: 'c1', validTo: '2027-05-01' });
  const c2 = mockBaseContract({ id: 'c2', validTo: '2026-11-12' });
  const c3 = mockBaseContract({ id: 'c3', validTo: '2026-11-10' });

  const sorted = sortContracts([c1, c2, c3], 'deadline', refDate);
  assert.equal(sorted[0].id, 'c3', '2026-11-10 should be first');
  assert.equal(sorted[1].id, 'c2', '2026-11-12 should be second');
  assert.equal(sorted[2].id, 'c1', '2027-05-01 should be last');
});
