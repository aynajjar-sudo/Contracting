import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ContractPromotionItem, MissingPointInquiry } from '../types/crm.ts';
import {
  isContractInMissingPoints,
  isContractAlertingMarketManager,
  getActiveMissingPointInquiry,
  getActiveSupervisionApprovedInquiry,
  getMarketManagerAlerts,
  getMissingPointsQueueForSupervisionPool,
  getSourcingReturnTabQueues,
  hasSupervisionReturnApproval,
  normalizeContractsSupervisionGate,
  RETURN_DECISION_SUPERVISORS,
  getDefaultReturnDecisionSupervisor,
  resolveReturnDecisionSupervisor,
  formatSupervisionDecisionLabel,
} from './missingPointsUtils.ts';
import { SEED_CONTRACTS } from '../data/seedData.ts';

function makeContract(overrides: Partial<ContractPromotionItem>): ContractPromotionItem {
  return {
    id: 'c-1',
    hotelId: 'h-1',
    title: 'Contract',
    hotelName: 'Test Hotel',
    destinationCountry: 'UAE',
    destinationCity: 'Dubai',
    contractType: 'annual_contract',
    contractingOwner: 'Khaled Farouk',
    approachedBy: 'Khaled Farouk',
    stage: 'sourcing_data_entry',
    priority: 'high',
    difficultyScore: 5,
    expectedTurnaroundHours: 4,
    currency: 'USD',
    commissionPercentage: 15,
    validFrom: '2026-01-01',
    validTo: '2026-12-31',
    approachedDate: '2026-01-01',
    lastUpdatedDate: '2026-01-02',
    mmChecklist: {
      durationChecked: true,
      currencyChecked: true,
      currencyCode: 'USD',
      marketsChecked: true,
      targetMarkets: 'all_markets',
      allotmentChecked: true,
      allotmentType: 'free_sale',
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
    ...overrides,
  };
}

describe('missingPointsUtils', () => {
  it('detects tickets awaiting Sourcing Supervision approval without alerting the Market Manager yet', () => {
    const contract = makeContract({
      stage: 'sourcing_qc',
      inquiries: [
        {
          id: 'inq-sup',
          missingPoints: ['Cancellation Policy'],
          inquiryNotes: 'Pending Yousef/Karim approval before alarming MM.',
          sentBy: 'Farah Sobhy',
          sentAt: '2026-10-19T09:40:00Z',
          marketManagerName: 'Khaled Farouk',
          marketManagerEmail: 'khaled@nowworld.com',
          status: 'pending_supervision_approval',
        },
      ],
    });
    assert.equal(isContractInMissingPoints(contract), true);
    assert.equal(isContractAlertingMarketManager(contract), false);
    assert.equal(isContractAlertingMarketManager(contract, 'Khaled Farouk'), false);
  });

  it('alerts Market Manager ONLY after Sourcing Supervision approves return (pending_mm_response)', () => {
    const contract = makeContract({
      stage: 'sourcing_data_entry',
      contractingOwner: 'Khaled Farouk',
      inquiries: [
        {
          id: 'inq-1',
          missingPoints: ['Tax/VAT'],
          inquiryNotes: 'Clarify city tax.',
          sentBy: 'Ezz Ayman',
          sentAt: '2026-10-18T15:00:00Z',
          marketManagerName: 'Khaled Farouk',
          marketManagerEmail: 'khaled@nowworld.com',
          status: 'pending_mm_response',
          supervisionApprovedBy: 'Yousef Ahmed',
        },
      ],
    });
    assert.equal(isContractInMissingPoints(contract), true);
    assert.equal(isContractAlertingMarketManager(contract), true);
    assert.equal(isContractAlertingMarketManager(contract, 'Khaled Farouk'), true);
    assert.equal(isContractAlertingMarketManager(contract, 'Amir Essam'), false);
  });

  it('keeps DE-only revision_needed tickets out of Missing Points workflow and MM alerts', () => {
    const contract = makeContract({
      stage: 'revision_needed',
      qcAudit: {
        ratesAccurate: false,
        allotmentAndCutoffVerified: true,
        cancellationPenaltiesChecked: true,
        blackoutAndValidityDatesConfirmed: true,
        backOfficeReferenceMatch: true,
        qcStatus: 'rejected_for_revisions',
      },
    });
    assert.equal(isContractInMissingPoints(contract), false);
    assert.equal(isContractAlertingMarketManager(contract), false);
  });

  it('groups inquiries accurately for the Supervision Pool Missing Points tab', () => {
    const cApproval = makeContract({
      id: 'c-approval',
      inquiries: [
        {
          id: 'inq-a',
          missingPoints: ['VAT'],
          inquiryNotes: 'Need supervision sign-off.',
          sentBy: 'Ezz Ayman',
          sentAt: '2026-10-19T10:00:00Z',
          marketManagerName: 'Khaled Farouk',
          marketManagerEmail: 'khaled@nowworld.com',
          status: 'pending_supervision_approval',
        },
      ],
    });
    const cReassign = makeContract({
      id: 'c-reassign',
      inquiries: [
        {
          id: 'inq-r',
          missingPoints: ['Extra Bed'],
          inquiryNotes: 'Clarify triple bed rate.',
          sentBy: 'Omar',
          sentAt: '2026-10-19T08:00:00Z',
          marketManagerName: 'Khaled Farouk',
          marketManagerEmail: 'khaled@nowworld.com',
          status: 'pending_supervision_reassign',
          mmResponseNotes: 'Confirmed $45/night extra bed.',
        },
      ],
    });
    const cMm = makeContract({
      id: 'c-mm',
      inquiries: [
        {
          id: 'inq-m',
          missingPoints: ['City Tax'],
          inquiryNotes: 'Confirm municipal fee.',
          sentBy: 'Ezz Ayman',
          sentAt: '2026-10-19T07:00:00Z',
          marketManagerName: 'Amir Essam',
          marketManagerEmail: 'amir@nowworld.com',
          status: 'pending_mm_response',
          supervisionApprovedBy: 'Yousef Ahmed',
          supervisionApprovedAt: '2026-10-19T07:30:00Z',
        },
      ],
    });
    const cResolved = makeContract({
      id: 'c-done',
      inquiries: [
        {
          id: 'inq-d',
          missingPoints: ['Allotment'],
          inquiryNotes: 'Already resolved.',
          sentBy: 'Yousef Ahmed',
          sentAt: '2026-10-18T07:00:00Z',
          marketManagerName: 'Amir Essam',
          marketManagerEmail: 'amir@nowworld.com',
          status: 'resolved',
        },
      ],
    });

    const grouped = getMissingPointsQueueForSupervisionPool([cApproval, cReassign, cMm, cResolved]);
    assert.equal(grouped.pendingApproval.length, 1);
    assert.equal(grouped.pendingApproval[0].contract.id, 'c-approval');
    assert.equal(grouped.pendingReassign.length, 1);
    assert.equal(grouped.pendingReassign[0].contract.id, 'c-reassign');
    assert.equal(grouped.awaitingMmResponse.length, 1);
    assert.equal(grouped.awaitingMmResponse[0].contract.id, 'c-mm');
    assert.equal(grouped.totalActiveCount, 3);
  });

  it('removes ticket from Missing Points once reassigned to sourcing_data_entry and inquiry resolved', () => {
    const contract = makeContract({
      stage: 'sourcing_data_entry',
      inquiries: [
        {
          id: 'inq-1',
          missingPoints: ['Tax/VAT'],
          inquiryNotes: 'Clarify city tax.',
          sentBy: 'Yousef Ahmed',
          sentAt: '2026-10-18T15:00:00Z',
          marketManagerName: 'Khaled Farouk',
          marketManagerEmail: 'khaled@nowworld.com',
          status: 'resolved',
        },
      ],
    });
    assert.equal(isContractInMissingPoints(contract), false);
    assert.equal(isContractAlertingMarketManager(contract), false);
  });

  it('excludes live_on_platform contracts even if an old inquiry exists', () => {
    const contract = makeContract({
      stage: 'live_on_platform',
      inquiries: [
        {
          id: 'inq-old',
          missingPoints: ['Notes'],
          inquiryNotes: 'Old inquiry.',
          sentBy: 'Yousef Ahmed',
          sentAt: '2026-10-18T15:00:00Z',
          marketManagerName: 'Khaled Farouk',
          marketManagerEmail: 'khaled@nowworld.com',
          status: 'pending_mm_response',
        },
      ],
    });
    assert.equal(isContractInMissingPoints(contract), false);
    assert.equal(isContractAlertingMarketManager(contract), false);
  });

  it('selects active unresolved inquiry first in getActiveMissingPointInquiry', () => {
    const resolved: MissingPointInquiry = {
      id: 'inq-old',
      missingPoints: ['Currency'],
      inquiryNotes: 'Resolved earlier',
      sentBy: 'Karim Khamis',
      sentAt: '2026-10-10T10:00:00Z',
      marketManagerName: 'Khaled Farouk',
      marketManagerEmail: 'khaled@nowworld.com',
      status: 'resolved',
    };
    const active: MissingPointInquiry = {
      id: 'inq-new',
      missingPoints: ['Allotment'],
      inquiryNotes: 'Still missing free sale confirmation',
      sentBy: 'Yousef Ahmed',
      sentAt: '2026-10-18T15:00:00Z',
      marketManagerName: 'Khaled Farouk',
      marketManagerEmail: 'khaled@nowworld.com',
      status: 'pending_supervision_approval',
    };
    const contract = makeContract({ inquiries: [resolved, active] });
    assert.equal(getActiveMissingPointInquiry(contract)?.id, 'inq-new');
  });

  it('blocks unapproved pending_mm_response inquiries from awaitingMmResponse and MM alerts', () => {
    const unapprovedContract = makeContract({
      id: 'c-unapproved',
      contractingOwner: 'Amir Essam',
      inquiries: [
        {
          id: 'inq-unapproved',
          missingPoints: ['Extra Bed'],
          inquiryNotes: 'Returned without supervisor approval',
          sentBy: 'Omar',
          sentAt: '2026-10-19T11:00:00Z',
          marketManagerName: 'Amir Essam',
          marketManagerEmail: 'amir@nowworld.com',
          status: 'pending_mm_response',
        },
      ],
    });

    assert.equal(hasSupervisionReturnApproval(unapprovedContract.inquiries[0]), false);
    assert.equal(isContractAlertingMarketManager(unapprovedContract), false);

    const grouped = getMissingPointsQueueForSupervisionPool([unapprovedContract]);
    assert.equal(grouped.awaitingMmResponse.length, 0);
    assert.equal(grouped.pendingApproval.length, 1);
    assert.equal(grouped.pendingApproval[0].contract.id, 'c-unapproved');
  });

  it('normalizeContractsSupervisionGate resets unapproved pending_mm_response inquiries back to pending_supervision_approval', () => {
    const legacyUnapproved = makeContract({
      id: 'c-legacy',
      qcAudit: {
        ratesAccurate: true,
        allotmentAndCutoffVerified: true,
        cancellationPenaltiesChecked: true,
        blackoutAndValidityDatesConfirmed: true,
        backOfficeReferenceMatch: true,
        qcStatus: 'returned_to_market_manager',
      },
      inquiries: [
        {
          id: 'inq-legacy',
          missingPoints: ['Tax'],
          inquiryNotes: 'Legacy unapproved inquiry',
          sentBy: 'Omar',
          sentAt: '2026-10-18T12:00:00Z',
          marketManagerName: 'Khaled Farouk',
          marketManagerEmail: 'khaled@nowworld.com',
          status: 'pending_mm_response',
        },
      ],
    });

    const normalized = normalizeContractsSupervisionGate([legacyUnapproved]);
    assert.equal(normalized[0].inquiries[0].status, 'pending_supervision_approval');
    assert.equal(normalized[0].qcAudit.qcStatus, 'pending');
  });

  it('ensures SEED_CONTRACTS has zero unapproved items in Assigned Back to MM initially', () => {
    const grouped = getMissingPointsQueueForSupervisionPool(SEED_CONTRACTS);
    assert.equal(grouped.awaitingMmResponse.length, 0);
    assert.equal(grouped.pendingApproval.length >= 2, true);
  });

  it('isolates Sourcing Return to MM tab queues per DE/QC specialist while granting full access to Sourcing Supervisors', () => {
    const ezzContract = makeContract({
      id: 'c-ezz',
      stage: 'sourcing_data_entry',
      sourcingDataEntryAgent: 'Ezz Ayman',
      inquiries: [
        {
          id: 'inq-ezz',
          missingPoints: ['Currency'],
          inquiryNotes: 'Pending Yousef approval',
          sentBy: 'Ezz Ayman (Data Entry Specialist)',
          sentAt: '2026-10-19T12:00:00Z',
          marketManagerName: 'Khaled Farouk',
          marketManagerEmail: 'khaled@nowworld.com',
          status: 'pending_supervision_approval',
        },
      ],
    });
    const farahContract = makeContract({
      id: 'c-farah',
      stage: 'sourcing_qc',
      sourcingDataEntryAgent: 'Mariam',
      sourcingQcAgent: 'Farah Sobhy',
      inquiries: [
        {
          id: 'inq-farah',
          missingPoints: ['Tax/VAT'],
          inquiryNotes: 'Supervision approved',
          sentBy: 'Farah Sobhy (Quality Control Specialist)',
          sentAt: '2026-10-19T11:00:00Z',
          marketManagerName: 'Khaled Farouk',
          marketManagerEmail: 'khaled@nowworld.com',
          status: 'pending_mm_response',
          supervisionApprovedBy: 'Yousef Ahmed',
        },
      ],
    });

    const ezzView = getSourcingReturnTabQueues([ezzContract, farahContract], {
      role: 'sourcing_data_entry',
      name: 'Ezz Ayman',
    });
    assert.deepEqual(
      ezzView.eligibleTicketsToReturn.map((c) => c.id),
      ['c-ezz']
    );
    assert.equal(ezzView.pendingApproval.length, 1);
    assert.equal(ezzView.awaitingMmResponse.length, 0);

    const farahView = getSourcingReturnTabQueues([ezzContract, farahContract], {
      role: 'sourcing_qc',
      name: 'Farah Sobhy',
    });
    assert.deepEqual(
      farahView.eligibleTicketsToReturn.map((c) => c.id),
      ['c-farah']
    );
    assert.equal(farahView.pendingApproval.length, 0);
    assert.equal(farahView.awaitingMmResponse.length, 1);

    const supervisorView = getSourcingReturnTabQueues([ezzContract, farahContract], {
      role: 'sourcing_leadership',
      name: 'Yousef Ahmed',
    });
    assert.equal(supervisorView.eligibleTicketsToReturn.length, 2);
    assert.equal(supervisorView.pendingApproval.length, 1);
    assert.equal(supervisorView.awaitingMmResponse.length, 1);
  });

  it('picks only supervision-approved pending_mm_response inquiry in getActiveSupervisionApprovedInquiry', () => {
    const resolvedOld: MissingPointInquiry = {
      id: 'inq-resolved',
      missingPoints: ['Currency'],
      inquiryNotes: 'Old inquiry already resolved',
      sentBy: 'Ezz Ayman',
      sentAt: '2026-10-10T10:00:00Z',
      marketManagerName: 'Khaled Farouk',
      marketManagerEmail: 'khaled@nowworld.com',
      status: 'resolved',
      supervisionApprovedBy: 'Yousef Ahmed',
    };
    const activeApproved: MissingPointInquiry = {
      id: 'inq-approved',
      missingPoints: ['Cancellation Policy'],
      inquiryNotes: 'Need clarified seasonal penalty.',
      sentBy: 'Farah Sobhy',
      sentAt: '2026-10-19T10:00:00Z',
      marketManagerName: 'Khaled Farouk',
      marketManagerEmail: 'khaled@nowworld.com',
      status: 'pending_mm_response',
      supervisionApprovedBy: 'Yousef Ahmed',
    };
    const contract = makeContract({
      id: 'c-multi',
      contractingOwner: 'Khaled Farouk',
      inquiries: [resolvedOld, activeApproved],
    });

    assert.equal(getActiveSupervisionApprovedInquiry(contract)?.id, 'inq-approved');
  });

  it('isolates getMarketManagerAlerts by role and supervision approval', () => {
    const unapproved = makeContract({
      id: 'c-pending-sup',
      contractingOwner: 'Khaled Farouk',
      inquiries: [
        {
          id: 'inq-p',
          missingPoints: ['Tax/VAT'],
          inquiryNotes: 'Pending supervisor check.',
          sentBy: 'Ezz Ayman',
          sentAt: '2026-10-19T12:00:00Z',
          marketManagerName: 'Khaled Farouk',
          marketManagerEmail: 'khaled@nowworld.com',
          status: 'pending_supervision_approval',
        },
      ],
    });
    const approvedKhaled = makeContract({
      id: 'c-khaled-ok',
      contractingOwner: 'Khaled Farouk',
      inquiries: [
        {
          id: 'inq-k',
          missingPoints: ['Meal Plan'],
          inquiryNotes: 'Confirm HB vs BB.',
          sentBy: 'Farah Sobhy',
          sentAt: '2026-10-19T13:00:00Z',
          marketManagerName: 'Khaled Farouk',
          marketManagerEmail: 'khaled@nowworld.com',
          status: 'pending_mm_response',
          supervisionApprovedBy: 'Karim Khamis',
        },
      ],
    });
    const approvedAmir = makeContract({
      id: 'c-amir-ok',
      contractingOwner: 'Amir Essam',
      inquiries: [
        {
          id: 'inq-a',
          missingPoints: ['Allotment'],
          inquiryNotes: 'Confirm free sale.',
          sentBy: 'Ezz Ayman',
          sentAt: '2026-10-19T14:00:00Z',
          marketManagerName: 'Amir Essam',
          marketManagerEmail: 'amir@nowworld.com',
          status: 'pending_mm_response',
          supervisionApprovedBy: 'Yousef Ahmed',
        },
      ],
    });

    const pool = [unapproved, approvedKhaled, approvedAmir];

    assert.deepEqual(
      getMarketManagerAlerts(pool, { role: 'contracting', name: 'Khaled Farouk' }).map((a) => a.contract.id),
      ['c-khaled-ok']
    );
    assert.deepEqual(
      getMarketManagerAlerts(pool, { role: 'contracting', name: 'Amir Essam' }).map((a) => a.contract.id),
      ['c-amir-ok']
    );
    assert.equal(getMarketManagerAlerts(pool, { role: 'sourcing_data_entry', name: 'Ezz Ayman' }).length, 0);
    assert.equal(getMarketManagerAlerts(pool, { role: 'sourcing_qc', name: 'Farah Sobhy' }).length, 0);
    assert.equal(getMarketManagerAlerts(pool, { role: 'head_of_contracting', name: 'Amer Alnajjar' }).length, 0);
    assert.equal(getMarketManagerAlerts(pool, { role: 'sourcing_leadership', name: 'Yousef Ahmed' }).length, 2);
  });

  it('defaults and resolves ticket return decision supervisors strictly to Youssef Ahmed or Karim Khamis', () => {
    assert.deepEqual([...RETURN_DECISION_SUPERVISORS], ['Youssef Ahmed', 'Karim Khamis']);
    assert.equal(getDefaultReturnDecisionSupervisor('Karim Khamis'), 'Karim Khamis');
    assert.equal(getDefaultReturnDecisionSupervisor('Youssef Ahmed'), 'Youssef Ahmed');
    assert.equal(getDefaultReturnDecisionSupervisor('Amer Alnajjar'), 'Youssef Ahmed');
    assert.equal(getDefaultReturnDecisionSupervisor(undefined), 'Youssef Ahmed');

    assert.equal(resolveReturnDecisionSupervisor('Karim Khamis', 'Youssef Ahmed'), 'Karim Khamis');
    assert.equal(resolveReturnDecisionSupervisor('Yousef Ahmed', 'Karim Khamis'), 'Youssef Ahmed');
    assert.equal(resolveReturnDecisionSupervisor('Amer Alnajjar', 'Karim Khamis'), 'Karim Khamis');
    assert.equal(resolveReturnDecisionSupervisor('Amer Alnajjar', 'Amer Alnajjar'), 'Youssef Ahmed');
    assert.equal(resolveReturnDecisionSupervisor(undefined, 'Karim Khamis'), 'Karim Khamis');
  });

  it('collects supervision_rejected returns with explicit Rejected by / Approved by labels', () => {
    const cRejected = makeContract({
      id: 'c-rejected',
      stage: 'sourcing_qc',
      sourcingQcAgent: 'Omar Magdy Youssef',
      inquiries: [
        {
          id: 'inq-rej',
          missingPoints: ['Extra Bed'],
          inquiryNotes: 'Thought extra bed rate was missing.',
          sentBy: 'Omar Magdy Youssef (Quality Control Specialist)',
          sentAt: '2026-10-19T10:00:00Z',
          marketManagerName: 'Amir Essam',
          marketManagerEmail: 'amir@nowworld.com',
          status: 'supervision_rejected',
          supervisionRejectedBy: 'Karim Khamis',
          supervisionRejectedAt: '2026-10-19T10:15:00Z',
          supervisionRejectionRemarks: 'Already listed on Page 3.',
        },
      ],
    });
    const cApproved = makeContract({
      id: 'c-approved',
      stage: 'sourcing_data_entry',
      sourcingDataEntryAgent: 'Ezzeldin Ayman Mohammed',
      inquiries: [
        {
          id: 'inq-app',
          missingPoints: ['Tax/VAT'],
          inquiryNotes: 'City tax unclear.',
          sentBy: 'Ezzeldin Ayman Mohammed (Data Entry Specialist)',
          sentAt: '2026-10-19T11:00:00Z',
          marketManagerName: 'Khaled Farouk',
          marketManagerEmail: 'khaled@nowworld.com',
          status: 'pending_mm_response',
          supervisionApprovedBy: 'Youssef Ahmed',
          supervisionApprovedAt: '2026-10-19T11:10:00Z',
        },
      ],
    });

    const pool = getMissingPointsQueueForSupervisionPool([cRejected, cApproved]);
    assert.equal(pool.rejectedReturns.length, 1);
    assert.equal(pool.rejectedReturns[0].inquiry.supervisionRejectedBy, 'Karim Khamis');
    assert.equal(pool.awaitingMmResponse.length, 1);
    assert.equal(pool.totalActiveCount, 1);

    assert.equal(formatSupervisionDecisionLabel(cRejected.inquiries[0]), 'Rejected by Karim Khamis');
    assert.equal(formatSupervisionDecisionLabel(cApproved.inquiries[0]), 'Approved by Youssef Ahmed');

    const qcIsolated = getSourcingReturnTabQueues([cRejected, cApproved], {
      role: 'sourcing_qc',
      name: 'Omar Magdy Youssef',
    });
    assert.equal(qcIsolated.rejectedReturns.length, 1);
    assert.equal(qcIsolated.awaitingMmResponse.length, 0);

    const supervisorView = getSourcingReturnTabQueues([cRejected, cApproved], {
      role: 'sourcing_leadership',
      name: 'Youssef Ahmed',
    });
    assert.equal(supervisorView.rejectedReturns.length, 1);
    assert.equal(supervisorView.awaitingMmResponse.length, 1);
  });
});

