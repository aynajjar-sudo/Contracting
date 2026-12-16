import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ContractPromotionItem } from '../types/crm.ts';
import { SEED_CONTRACTS } from '../data/seedData.ts';
import {
  getMMOwnContracts,
  getTicketProcessSummary,
  computeMMDashboardStats,
  filterMMDashboardTickets,
  isMarketManagerUser,
} from './mmDashboardUtils.ts';

function makeMockContract(overrides: Partial<ContractPromotionItem>): ContractPromotionItem {
  const base = SEED_CONTRACTS[0];
  return {
    ...base,
    id: overrides.id || 'mock-1',
    hotelName: overrides.hotelName || 'Test Hotel',
    title: overrides.title || 'Contract',
    contractType: overrides.contractType || 'annual_contract',
    contractingOwner: overrides.contractingOwner || 'Khaled Farouk',
    approachedBy: overrides.approachedBy || overrides.contractingOwner || 'Khaled Farouk',
    stage: overrides.stage || 'sourcing_data_entry',
    inquiries: overrides.inquiries || [],
    ...overrides,
  };
}

describe('MM Dashboard Strict Isolation & Process Tracking', () => {
  it('strictly isolates contracts so each MM sees ONLY their own deals and never peer MM deals', () => {
    const khaledDeals = getMMOwnContracts(SEED_CONTRACTS, {
      name: 'Khaled Farouk',
      role: 'contracting',
    });
    const amirDeals = getMMOwnContracts(SEED_CONTRACTS, {
      name: 'Amir Essam',
      role: 'contracting',
    });
    const toqaDeals = getMMOwnContracts(SEED_CONTRACTS, {
      name: 'Toqa Mohamed',
      role: 'contracting',
    });

    assert.ok(khaledDeals.length > 0, 'Khaled Farouk should have deals in seed data');
    assert.ok(
      khaledDeals.every((d) => d.contractingOwner === 'Khaled Farouk' || d.approachedBy === 'Khaled Farouk'),
      'Every deal returned for Khaled Farouk must belong to Khaled Farouk'
    );
    assert.equal(
      khaledDeals.some((d) => d.contractingOwner === 'Amir Essam' || d.contractingOwner === 'Mohamed Badawy'),
      false,
      'Khaled Farouk must NEVER see Amir Essam or Mohamed Badawy deals'
    );

    assert.ok(amirDeals.length > 0, 'Amir Essam should have at least 1 deal in seed data');
    assert.ok(
      amirDeals.every((d) => d.contractingOwner === 'Amir Essam' || d.approachedBy === 'Amir Essam'),
      'Amir Essam must only see deals owned/approached by Amir Essam'
    );
    assert.equal(
      amirDeals.some((d) => d.contractingOwner === 'Khaled Farouk'),
      false,
      'Amir Essam must NEVER see Khaled Farouk deals'
    );

    assert.equal(toqaDeals.length, 0, 'Toqa Mohamed with 0 active deals in seed data gets empty array (no fallback leak)');
    assert.equal(getMMOwnContracts(SEED_CONTRACTS, null).length, 0, 'Null user returns empty array');
    assert.equal(
      isMarketManagerUser({ name: 'Khaled Farouk', role: 'contracting' }),
      true
    );
    assert.equal(
      isMarketManagerUser({ name: 'Amer Alnajjar', role: 'head_of_contracting' }),
      false
    );
  });

  it('computes accurate personal KPI stats across contracts, promotions, sourcing, QC, live, and quota', () => {
    const mixedOwnDeals = [
      makeMockContract({ id: 'c1', title: 'Contract', contractType: 'annual_contract', stage: 'sourcing_data_entry' }),
      makeMockContract({ id: 'c2', title: 'Promotion', contractType: 'early_bird_promo', stage: 'sourcing_qc' }),
      makeMockContract({ id: 'c3', title: 'Promotion', contractType: 'flash_sale_promo', stage: 'live_on_platform' }),
      makeMockContract({
        id: 'c4',
        title: 'Contract',
        contractType: 'seasonal_renewal',
        stage: 'missing_points',
        inquiries: [
          {
            id: 'inq-1',
            missingPoints: ['Cancellation Policy'],
            inquiryNotes: 'Need penalty percentage',
            sentBy: 'Ezz Ayman (Data Entry Specialist)',
            sentAt: '2026-11-15T10:00:00.000Z',
            marketManagerName: 'Khaled Farouk',
            marketManagerEmail: 'khaled@nowworld.com',
            status: 'pending_mm_response',
            supervisionApprovedBy: 'Yousef Ahmed',
            supervisionApprovedAt: '2026-11-15T10:15:00.000Z',
          },
        ],
      }),
    ];

    const stats = computeMMDashboardStats(mixedOwnDeals, { monthlyTarget: 8 });
    assert.equal(stats.totalOwnDeals, 4);
    assert.equal(stats.contractsCount, 2);
    assert.equal(stats.promotionsCount, 2);
    assert.equal(stats.inSourcingCount, 1);
    assert.equal(stats.inQcCount, 1);
    assert.equal(stats.liveCount, 1);
    assert.equal(stats.actionRequiredCount, 1);
    assert.equal(stats.monthlyTarget, 8);
    assert.equal(stats.quotaProgressPercent, 50);
  });

  it('maps 6-stage process progress accurately and gates unapproved return inquiries behind supervision', () => {
    const unapprovedReturnTicket = makeMockContract({
      id: 'c-unapproved',
      stage: 'sourcing_data_entry',
      sourcingDataEntryAgent: 'Ezz Ayman',
      inquiries: [
        {
          id: 'inq-pending',
          missingPoints: ['Currency'],
          inquiryNotes: 'Pending supervisor approval',
          sentBy: 'Ezz Ayman',
          sentAt: '2026-11-15T10:00:00.000Z',
          marketManagerName: 'Khaled Farouk',
          marketManagerEmail: 'khaled@nowworld.com',
          status: 'pending_supervision_approval',
        },
      ],
    });

    const summaryUnapproved = getTicketProcessSummary(unapprovedReturnTicket);
    assert.equal(summaryUnapproved.hasMMClarificationRequired, false, 'Unapproved inquiry must NOT trigger MM clarification alarm');
    assert.equal(summaryUnapproved.currentStepIndex, 2);
    assert.equal(summaryUnapproved.steps[0].status, 'completed');
    assert.equal(summaryUnapproved.steps[1].status, 'completed');
    assert.equal(summaryUnapproved.steps[2].status, 'current');
    assert.equal(summaryUnapproved.steps[5].status, 'upcoming');

    const approvedReturnTicket = makeMockContract({
      id: 'c-approved',
      stage: 'missing_points',
      inquiries: [
        {
          id: 'inq-approved',
          missingPoints: ['Cancellation Policy'],
          inquiryNotes: 'Clarify off-peak release days',
          sentBy: 'Farah Ahmed',
          sentAt: '2026-11-15T10:00:00.000Z',
          marketManagerName: 'Khaled Farouk',
          marketManagerEmail: 'khaled@nowworld.com',
          status: 'pending_mm_response',
          supervisionApprovedBy: 'Karim Khamis',
        },
      ],
    });

    const summaryApproved = getTicketProcessSummary(approvedReturnTicket);
    assert.equal(summaryApproved.hasMMClarificationRequired, true);
    assert.equal(summaryApproved.clarificationApprovedBy, 'Karim Khamis');
    assert.deepEqual(summaryApproved.clarificationMissingPoints, ['Cancellation Policy']);
    assert.equal(summaryApproved.steps[2].status, 'attention');

    const liveTicket = makeMockContract({
      id: 'c-live',
      stage: 'live_on_platform',
      setLiveDate: '2026-11-14',
    });
    const summaryLive = getTicketProcessSummary(liveTicket);
    assert.equal(summaryLive.progressPercent, 100);
    assert.ok(summaryLive.steps.every((s) => s.status === 'completed'));
  });

  it('filters MM own tickets by type (Contract/Promotion), stage bucket, and search query', () => {
    const own = [
      makeMockContract({ id: '1', hotelName: 'Grand Hotel Tremezzo', title: 'Contract', contractType: 'annual_contract', stage: 'sourcing_qc', destinationCountry: 'Italy' }),
      makeMockContract({ id: '2', hotelName: 'Four Seasons Milan', title: 'Promotion', contractType: 'early_bird_promo', stage: 'live_on_platform', destinationCountry: 'Italy' }),
      makeMockContract({ id: '3', hotelName: 'Aman Tokyo', title: 'Contract', contractType: 'seasonal_renewal', stage: 'sourcing_data_entry', destinationCountry: 'Japan' }),
    ];

    assert.equal(filterMMDashboardTickets(own, { dealTypeFilter: 'promotion' }).length, 1);
    assert.equal(filterMMDashboardTickets(own, { dealTypeFilter: 'contract' }).length, 2);
    assert.equal(filterMMDashboardTickets(own, { stageBucketFilter: 'live' }).length, 1);
    assert.equal(filterMMDashboardTickets(own, { stageBucketFilter: 'in_qc' }).length, 1);
    assert.equal(filterMMDashboardTickets(own, { searchQuery: 'treMezzo' })[0].id, '1');
  });
});
