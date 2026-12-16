import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_VAULT_DOCUMENT_BYTES,
  computeVaultSummary,
  extractDateTokens,
  filterVaultContracts,
  filterVaultDocuments,
  formatVaultDateLabel,
  resolveVaultSyncDecision,
  sanitizeVaultId,
  stripLegacyServerStorageFromSnapshot,
  validateVaultBackupPayload,
  validateVaultDocumentFile,
  type VaultDocumentRecord,
} from './localVaultSync.ts';
import type { ContractPromotionItem } from '../types/crm';

test('resolveVaultSyncDecision selects server or local deterministically without data loss', () => {
  assert.equal(
    resolveVaultSyncDecision(
      { exists: true, revision: 2, updatedAt: '2026-12-07T10:00:00.000Z' },
      { exists: false, revision: 0, updatedAt: '' }
    ),
    'push_local'
  );

  assert.equal(
    resolveVaultSyncDecision(
      { exists: false, revision: 0, updatedAt: '' },
      { exists: true, revision: 4, updatedAt: '2026-12-07T10:05:00.000Z' }
    ),
    'use_server'
  );

  assert.equal(
    resolveVaultSyncDecision(
      { exists: true, revision: 5, updatedAt: '2026-12-07T10:06:00.000Z' },
      { exists: true, revision: 4, updatedAt: '2026-12-07T10:05:00.000Z' }
    ),
    'push_local'
  );

  assert.equal(
    resolveVaultSyncDecision(
      { exists: true, revision: 4, updatedAt: '2026-12-07T10:05:00.000Z' },
      { exists: true, revision: 7, updatedAt: '2026-12-07T10:09:00.000Z' }
    ),
    'use_server'
  );

  // Explicit reset on local supersedes older server revision
  assert.equal(
    resolveVaultSyncDecision(
      {
        exists: true,
        revision: 0,
        updatedAt: '2026-12-07T10:12:00.000Z',
        resetAt: '2026-12-07T10:12:00.000Z',
      },
      {
        exists: true,
        revision: 7,
        updatedAt: '2026-12-07T10:09:00.000Z',
      }
    ),
    'push_local'
  );
});

test('validateVaultDocumentFile allows PDF, Office, CSV, TXT, and images within 15 MB limit', () => {
  const pdf = validateVaultDocumentFile({
    name: 'Dubai_Rates_2027.pdf',
    type: 'application/pdf',
    size: 512_000,
  });
  assert.equal(pdf.valid, true);
  assert.equal(pdf.format, 'pdf');

  const csv = validateVaultDocumentFile({
    name: 'Contracted_Hotels_Export.csv',
    type: 'text/csv',
    size: 24_000,
  });
  assert.equal(csv.valid, true);
  assert.equal(csv.format, 'csv');

  const img = validateVaultDocumentFile({
    name: 'Signed_Addendum_Page1.png',
    type: 'image/png',
    size: 250_000,
  });
  assert.equal(img.valid, true);
  assert.equal(img.format, 'image');

  const exe = validateVaultDocumentFile({
    name: 'malware.exe',
    type: 'application/octet-stream',
    size: 1024,
  });
  assert.equal(exe.valid, false);

  const oversized = validateVaultDocumentFile({
    name: 'huge.pdf',
    type: 'application/pdf',
    size: MAX_VAULT_DOCUMENT_BYTES + 1,
  });
  assert.equal(oversized.valid, false);
});

test('validateVaultBackupPayload validates schema and computeVaultSummary reports zero Firestore quota usage', () => {
  const invalid = validateVaultBackupPayload({ hello: 'world' });
  assert.equal(invalid.valid, false);

  const validBackup = validateVaultBackupPayload({
    snapshot: {
      schemaVersion: 1,
      revision: 3,
      updatedAt: '2026-12-07T10:00:00.000Z',
      contracts: [{ id: 'c-1' }],
      hotels: [{ id: 'h-1' }, { id: 'h-2' }],
      lostHotels: [],
      avoidedHotels: [],
      emailTasks: [],
      staffShifts: [],
      teamMembers: [{ id: 't-1' }],
      roster: { hourlyAssignments: [] },
      penalties: [],
      shiftingReports: [],
      bookingIssueReports: [],
      qcMistakeAlarms: [],
      isWeekendOrHoliday: false,
      attendanceRecords: [{ id: 'a-1' }],
      shiftSwapRequests: [],
      leaveRequests: [],
      monthlyShiftOverrides: {},
      customTrackerRows: [],
    },
  });

  assert.equal(validBackup.valid, true);
  assert.ok(validBackup.snapshot);

  const stats = computeVaultSummary(
    validBackup.snapshot,
    [
      { fileSizeBytes: 1000 },
      { fileSizeBytes: 2500 },
      { fileSizeBytes: 5_000_000, storageLocation: 'pc' },
    ],
    4096
  );
  assert.equal(stats.contractsCount, 1);
  assert.equal(stats.hotelsCount, 2);
  assert.equal(stats.documentsCount, 3);
  assert.equal(stats.totalDocumentBytes, 3500);
  assert.equal(stats.estimatedSnapshotBytes, 4096);
  assert.equal(stats.firestoreQuotaBytesUsed, 0);

  assert.equal(sanitizeVaultId('vdoc-1765100000-abc123'), true);
  assert.equal(sanitizeVaultId('../../secret'), false);
});

test('filterVaultDocuments filters documents accurately by file name, date text, and date picker', () => {
  const docs: VaultDocumentRecord[] = [
    {
      id: 'vdoc-1',
      fileName: 'Rixos_Bab_Al_Bahr_FIT_2027.pdf',
      fileFormat: 'pdf',
      fileExtension: '.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 2048,
      uploadedAt: '2026-12-08T10:15:00.000Z',
      uploadedBy: 'Khaled Farouk',
      source: 'contract_attachment',
      category: 'Annual Contract',
      hotelName: 'Rixos Bab Al Bahr',
      downloadUrl: '/api/contract-attachments/att-1',
    },
    {
      id: 'vdoc-2',
      fileName: 'Burj_Al_Arab_Flash_Promo.xlsx',
      fileFormat: 'excel',
      fileExtension: '.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      fileSizeBytes: 4096,
      uploadedAt: '2026-11-24T14:00:00.000Z',
      uploadedBy: 'Mohamed Badawy',
      source: 'vault_document',
      category: 'Promotion Sheet',
      hotelName: 'Burj Al Arab Jumeirah',
      downloadUrl: '/api/local-vault/documents/vdoc-2',
    },
  ];

  assert.equal(formatVaultDateLabel(docs[0].uploadedAt), '2026-12-08');
  assert.ok(extractDateTokens('2026-12-08T10:15:00.000Z').includes('dec 8, 2026'));

  // File name filtering
  assert.deepEqual(
    filterVaultDocuments(docs, 'rixos_bab').map((d) => d.id),
    ['vdoc-1']
  );

  // Date filtering via search bar text (ISO, readable, slash formats)
  assert.deepEqual(
    filterVaultDocuments(docs, '2026-11-24').map((d) => d.id),
    ['vdoc-2']
  );
  assert.deepEqual(
    filterVaultDocuments(docs, 'Dec 8').map((d) => d.id),
    ['vdoc-1']
  );
  assert.deepEqual(
    filterVaultDocuments(docs, '24/11/2026').map((d) => d.id),
    ['vdoc-2']
  );

  // Explicit date picker filter + combined search text
  assert.deepEqual(
    filterVaultDocuments(docs, '', '2026-12-08').map((d) => d.id),
    ['vdoc-1']
  );
  assert.deepEqual(
    filterVaultDocuments(docs, 'rixos', '2026-11-24').map((d) => d.id),
    []
  );
});

test('filterVaultContracts filters stored contracts by attached file name, hotel/title, and lifecycle dates', () => {
  const sampleContracts = [
    {
      id: 'cnt-1',
      title: 'Annual FIT Agreement 2027',
      hotelId: 'h-1',
      hotelName: 'Grand Hotel Tremezzo',
      destinationCity: 'Lake Como',
      destinationCountry: 'Italy',
      contractType: 'annual_contract',
      stage: 'live_on_platform',
      priority: 'high',
      currency: 'EUR',
      commissionPercentage: 18,
      validFrom: '2026-11-01',
      validTo: '2027-10-31',
      contractingOwner: 'Khaled Farouk',
      approachedDate: '2026-10-10',
      lastUpdatedDate: '2026-10-18',
      setLiveDate: '2026-10-18',
      attachment: {
        id: 'att-99',
        fileName: 'Grand_Tremezzo_Signed_FIT.pdf',
        fileFormat: 'pdf',
        fileExtension: '.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 50000,
        uploadedAt: '2026-10-11T09:00:00.000Z',
        uploadedBy: 'Khaled Farouk',
        downloadUrl: '/api/contract-attachments/att-99',
      },
    },
    {
      id: 'cnt-2',
      title: 'Winter Sakura Early Bird Promo',
      hotelId: 'h-2',
      hotelName: 'Shinjuku Granbell Luxury Hotel',
      destinationCity: 'Tokyo',
      destinationCountry: 'Japan',
      contractType: 'early_bird_promo',
      stage: 'sourcing_data_entry',
      priority: 'medium',
      currency: 'JPY',
      commissionPercentage: 15,
      validFrom: '2026-12-01',
      validTo: '2027-03-31',
      contractingOwner: 'Tamer Mosaad',
      approachedDate: '2026-10-15',
      lastUpdatedDate: '2026-10-20',
    },
  ] as unknown as ContractPromotionItem[];

  // Filter by attached contract file name
  assert.deepEqual(
    filterVaultContracts(sampleContracts, 'Tremezzo_Signed').map((c) => c.id),
    ['cnt-1']
  );

  // Filter by date text in search bar
  assert.deepEqual(
    filterVaultContracts(sampleContracts, '2026-10-20').map((c) => c.id),
    ['cnt-2']
  );
  assert.deepEqual(
    filterVaultContracts(sampleContracts, 'Oct 10, 2026').map((c) => c.id),
    ['cnt-1']
  );

  // Filter by date picker
  assert.deepEqual(
    filterVaultContracts(sampleContracts, '', '2026-10-15').map((c) => c.id),
    ['cnt-2']
  );
});

test('validateVaultBackupPayload and stripLegacyServerStorageFromSnapshot convert server contract attachments to PC-only metadata', () => {
  const rawPayload = {
    snapshot: {
      schemaVersion: 1,
      revision: 9,
      updatedAt: '2026-12-08T10:00:00.000Z',
      contracts: [
        {
          id: 'cnt-legacy',
          title: 'Contract',
          hotelId: 'h-1',
          hotelName: 'DoubleTree by Hilton Yerevan City Centre',
          attachment: {
            id: 'att-1796639435680-gerp2f',
            fileName: 'Donatello Hotel Jeddah - Signed.pdf',
            fileFormat: 'pdf',
            fileExtension: '.pdf',
            mimeType: 'application/pdf',
            fileSizeBytes: 574592,
            uploadedAt: '2026-12-07T10:30:35.680Z',
            uploadedBy: 'Khaled Farouk',
            downloadUrl: '/api/contract-attachments/att-1796639435680-gerp2f',
            manifestDownloadUrl: '/api/contract-attachments/att-1796639435680-gerp2f/manifest',
          },
        },
      ],
      hotels: [],
      lostHotels: [],
      avoidedHotels: [],
      emailTasks: [],
      staffShifts: [],
      teamMembers: [],
      roster: { hourlyAssignments: [] },
      penalties: [],
      shiftingReports: [],
      bookingIssueReports: [],
      qcMistakeAlarms: [],
      isWeekendOrHoliday: false,
      attendanceRecords: [],
      shiftSwapRequests: [],
      leaveRequests: [],
      monthlyShiftOverrides: {},
      customTrackerRows: [],
    },
  };

  const validated = validateVaultBackupPayload(rawPayload);
  assert.equal(validated.valid, true);
  assert.ok(validated.snapshot);
  assert.equal(validated.snapshot?.contracts[0]?.attachment?.storageLocation, 'pc');
  assert.equal(validated.snapshot?.contracts[0]?.attachment?.downloadUrl, '');
  assert.equal(validated.snapshot?.contracts[0]?.attachment?.manifestDownloadUrl, undefined);

  const stripped = stripLegacyServerStorageFromSnapshot({
    ...validated.snapshot!,
    contracts: [
      {
        ...validated.snapshot!.contracts[0],
        attachment: {
          ...validated.snapshot!.contracts[0].attachment!,
          downloadUrl: '/api/contract-attachments/legacy',
        },
      },
    ],
  });
  assert.equal(stripped.contracts[0]?.attachment?.storageLocation, 'pc');
  assert.equal(stripped.contracts[0]?.attachment?.downloadUrl, '');
});
