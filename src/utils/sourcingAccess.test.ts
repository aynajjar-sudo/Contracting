import test from 'node:test';
import assert from 'node:assert';
import {
  isSourcingSupervisor,
  isSourcingSpecialist,
  canSourcingStaffViewContract,
  filterContractsForUser,
  UserIdentity,
} from './sourcingAccess';
import { ContractPromotionItem } from '../types/crm';

const mockContract = (
  id: string,
  overrides: Partial<ContractPromotionItem> = {}
): ContractPromotionItem => ({
  id,
  title: 'Contract',
  hotelId: 'hotel-1',
  hotelName: 'Atlantis The Royal',
  destinationCity: 'Dubai',
  destinationCountry: 'United Arab Emirates',
  contractType: 'annual_contract',
  priority: 'high',
  currency: 'AED',
  commissionPercentage: 10,
  validFrom: '2026-11-01',
  validTo: '2027-10-31',
  contractingOwner: 'Mohamed Badawy',
  approachedBy: 'Mohamed Badawy',
  approachedDate: '2026-10-25',
  lastUpdatedDate: '2026-10-25',
  stage: 'sourcing_data_entry',
  difficultyScore: 5,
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
  ...overrides,
});

test('isSourcingSupervisor correctly identifies supervisors', () => {
  assert.strictEqual(isSourcingSupervisor({ name: 'Amer Alnajjar', role: 'head_of_contracting' }), true);
  assert.strictEqual(isSourcingSupervisor({ name: 'Yousef Ahmed', role: 'sourcing_leadership' }), true);
  assert.strictEqual(isSourcingSupervisor({ name: 'Karim Khamis', role: 'sourcing_leadership' }), true);
  assert.strictEqual(isSourcingSupervisor({ name: 'Someone Else', role: 'manager' }), true);
  
  // Non-supervisors
  assert.strictEqual(isSourcingSupervisor({ name: 'Ezz Ayman', role: 'sourcing_data_entry' }), false);
  assert.strictEqual(isSourcingSupervisor({ name: 'Ahmed Elsayed', role: 'sourcing_qc' }), false);
  assert.strictEqual(isSourcingSupervisor({ name: 'Mohamed Badawy', role: 'contracting' }), false);
  assert.strictEqual(isSourcingSupervisor(null), false);
});

test('isSourcingSpecialist correctly identifies non-supervisory sourcing members', () => {
  assert.strictEqual(isSourcingSpecialist({ name: 'Ezz Ayman', role: 'sourcing_data_entry' }), true);
  assert.strictEqual(isSourcingSpecialist({ name: 'Ahmed Elsayed', role: 'sourcing_qc' }), true);
  assert.strictEqual(isSourcingSpecialist({ name: 'Staff Duty', role: 'stop_sell_duty' }), true);

  assert.strictEqual(isSourcingSpecialist({ name: 'Yousef Ahmed', role: 'sourcing_leadership' }), false);
  assert.strictEqual(isSourcingSpecialist({ name: 'Amer Alnajjar', role: 'head_of_contracting' }), false);
});

test('canSourcingStaffViewContract allows Sourcing Supervisors to view all tickets', () => {
  const contractA = mockContract('c1', { sourcingDataEntryAgent: 'Ezz Ayman' });
  const contractB = mockContract('c2', { sourcingDataEntryAgent: 'Abdelrahman' });

  const supervisor: UserIdentity = { name: 'Yousef Ahmed', role: 'sourcing_leadership' };
  assert.strictEqual(canSourcingStaffViewContract(contractA, supervisor), true);
  assert.strictEqual(canSourcingStaffViewContract(contractB, supervisor), true);
});

test('canSourcingStaffViewContract isolates tickets for Sourcing Data Entry specialists', () => {
  const contractAssignedToEzz = mockContract('c1', { sourcingDataEntryAgent: 'Ezz Ayman' });
  const contractAssignedToColleague = mockContract('c2', { sourcingDataEntryAgent: 'Abdelrahman' });
  const contractUnassigned = mockContract('c3', { stage: 'assigned_to_sourcing' });

  const ezz: UserIdentity = { name: 'Ezz Ayman', role: 'sourcing_data_entry' };

  // Can see his own ticket
  assert.strictEqual(canSourcingStaffViewContract(contractAssignedToEzz, ezz), true);
  // CANNOT see colleague's ticket
  assert.strictEqual(canSourcingStaffViewContract(contractAssignedToColleague, ezz), false);
  // CANNOT see unassigned pool ticket (pool is for supervisors only)
  assert.strictEqual(canSourcingStaffViewContract(contractUnassigned, ezz), false);
});

test('canSourcingStaffViewContract isolates tickets for Sourcing QC specialists', () => {
  const qcA = mockContract('c1', { stage: 'sourcing_qc', sourcingQcAgent: 'Ahmed Elsayed' });
  const qcB = mockContract('c2', { stage: 'sourcing_qc', sourcingQcAgent: 'Other QC' });

  const ahmed: UserIdentity = { name: 'Ahmed Elsayed', role: 'sourcing_qc' };

  assert.strictEqual(canSourcingStaffViewContract(qcA, ahmed), true);
  assert.strictEqual(canSourcingStaffViewContract(qcB, ahmed), false);
});

test('filterContractsForUser filters list based on user identity', () => {
  const contracts = [
    mockContract('c1', { sourcingDataEntryAgent: 'Ezz Ayman' }),
    mockContract('c2', { sourcingDataEntryAgent: 'Abdelrahman' }),
    mockContract('c3', { sourcingDataEntryAgent: 'Ezz Ayman' }),
  ];

  const ezz: UserIdentity = { name: 'Ezz Ayman', role: 'sourcing_data_entry' };
  const filtered = filterContractsForUser(contracts, ezz);

  assert.strictEqual(filtered.length, 2);
  assert.deepStrictEqual(filtered.map((c) => c.id), ['c1', 'c3']);

  const supervisor: UserIdentity = { name: 'Karim Khamis', role: 'sourcing_leadership' };
  assert.strictEqual(filterContractsForUser(contracts, supervisor).length, 3);
});

test('canSourcingStaffViewContract isolates deals per Market Manager (with case/whitespace normalization)', () => {
  const mmContracts = [
    mockContract('c1', { contractingOwner: 'Mohamed Badawy', approachedBy: 'Mohamed Badawy' }),
    mockContract('c2', { contractingOwner: 'Khaled Farouk', approachedBy: 'Khaled Farouk' }),
    mockContract('c3', { contractingOwner: '  mohamed badawy ', approachedBy: '' }),
  ];

  const mohamed: UserIdentity = { name: 'Mohamed Badawy', role: 'contracting' };
  const khaled: UserIdentity = { name: 'Khaled Farouk', role: 'contracting' };

  assert.deepStrictEqual(
    filterContractsForUser(mmContracts, mohamed).map((c) => c.id),
    ['c1', 'c3']
  );
  assert.deepStrictEqual(
    filterContractsForUser(mmContracts, khaled).map((c) => c.id),
    ['c2']
  );
});

