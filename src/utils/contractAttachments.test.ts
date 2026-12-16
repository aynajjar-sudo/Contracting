import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_CONTRACT_ATTACHMENT_BYTES,
  validateContractAttachmentFile,
  formatFileSize,
  buildContractAttachmentMetadata,
  createPcContractAttachmentRecord,
  isSafeAttachmentId,
  findVaultDocumentsForContractModal,
  sanitizeContractAttachmentRecord,
  sanitizeContractsAttachmentStorage,
} from './contractAttachments.ts';

test('validateContractAttachmentFile accepts PDF, Excel, and Word documents within limit', () => {
  const pdf = validateContractAttachmentFile({
    name: 'Atlantis_Contract_2027.pdf',
    type: 'application/pdf',
    size: 420_000,
  });
  assert.equal(pdf.valid, true);
  assert.equal(pdf.format, 'pdf');

  const xlsx = validateContractAttachmentFile({
    name: 'Summer_Rates.xlsx',
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    size: 120_000,
  });
  assert.equal(xlsx.valid, true);
  assert.equal(xlsx.format, 'excel');

  const doc = validateContractAttachmentFile({
    name: 'Promo_Addendum.doc',
    type: 'application/msword',
    size: 85_000,
  });
  assert.equal(doc.valid, true);
  assert.equal(doc.format, 'word');

  const docx = validateContractAttachmentFile({
    name: 'Agreement.DOCX',
    type: '',
    size: 92_000,
  });
  assert.equal(docx.valid, true);
  assert.equal(docx.format, 'word');
});

test('validateContractAttachmentFile rejects unsupported extensions, empty files, and oversized files', () => {
  const png = validateContractAttachmentFile({
    name: 'screenshot.png',
    type: 'image/png',
    size: 50_000,
  });
  assert.equal(png.valid, false);

  const empty = validateContractAttachmentFile({
    name: 'contract.pdf',
    type: 'application/pdf',
    size: 0,
  });
  assert.equal(empty.valid, false);

  const huge = validateContractAttachmentFile({
    name: 'contract.pdf',
    type: 'application/pdf',
    size: MAX_CONTRACT_ATTACHMENT_BYTES + 1,
  });
  assert.equal(huge.valid, false);
});

test('buildContractAttachmentMetadata builds ticket & document summary and validates safe IDs', () => {
  const metadata = buildContractAttachmentMetadata({
    ticketTitle: 'Contract',
    hotelName: 'Burj Al Arab',
    destinationCountry: 'France',
    destinationCity: 'Paris',
    contractType: 'annual_contract',
    currency: 'EUR',
    validFrom: '2026-11-01',
    validTo: '2027-10-31',
    contractingOwner: 'Mohamed Badawy',
    fileName: 'Paris_Rates.xlsx',
    fileFormat: 'excel',
    fileSizeBytes: 2048,
  });
  assert.equal(metadata.ticket.hotelName, 'Burj Al Arab');
  assert.equal(metadata.attachedDocument?.fileName, 'Paris_Rates.xlsx');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(isSafeAttachmentId('att-1794996505061-abc123'), true);
  assert.equal(isSafeAttachmentId('../etc/passwd'), false);
});

test('createPcContractAttachmentRecord builds lightweight PC-saved reference with zero system URL', () => {
  const record = createPcContractAttachmentRecord({
    fileName: 'Rixos_Signed_2027.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: 512_000,
    uploadedBy: 'Khaled Farouk',
  });

  assert.equal(record.fileName, 'Rixos_Signed_2027.pdf');
  assert.equal(record.fileFormat, 'pdf');
  assert.equal(record.fileExtension, '.pdf');
  assert.equal(record.fileSizeBytes, 512_000);
  assert.equal(record.uploadedBy, 'Khaled Farouk');
  assert.equal(record.storageLocation, 'pc');
  assert.equal(record.downloadUrl, '');
  assert.ok(record.id.startsWith('pc-att-'));

  assert.throws(() =>
    createPcContractAttachmentRecord({
      fileName: 'photo.png',
      mimeType: 'image/png',
      fileSizeBytes: 1000,
      uploadedBy: 'Khaled Farouk',
    })
  );
});

test('findVaultDocumentsForContractModal prioritizes matching hotel copies and deduplicates by id', () => {
  const docs = [
    {
      id: 'att-old',
      fileName: 'Other_Hotel.pdf',
      fileFormat: 'pdf',
      fileSizeBytes: 100,
      uploadedAt: '2026-12-05T10:00:00.000Z',
      uploadedBy: 'Khaled Farouk',
      hotelName: 'Burj Al Arab',
      downloadUrl: '/api/contract-attachments/att-old',
    },
    {
      id: 'att-match',
      fileName: 'Atlantis_Contract.pdf',
      fileFormat: 'pdf',
      fileSizeBytes: 250,
      uploadedAt: '2026-11-01T10:00:00.000Z',
      uploadedBy: 'Khaled Farouk',
      hotelName: 'Atlantis The Royal',
      downloadUrl: '/api/contract-attachments/att-match',
    },
  ];
  const contracts = [
    {
      hotelId: 'h-atlantis',
      hotelName: 'Atlantis The Royal',
      attachment: {
        id: 'att-match',
        fileName: 'Atlantis_Contract.pdf',
        fileFormat: 'pdf',
        fileSizeBytes: 250,
        uploadedAt: '2026-11-01T10:00:00.000Z',
        uploadedBy: 'Khaled Farouk',
        downloadUrl: '/api/contract-attachments/att-match',
      },
    },
  ];

  const result = findVaultDocumentsForContractModal(docs, contracts, {
    hotelId: 'h-atlantis',
    hotelName: 'atlantis the royal',
  });

  assert.equal(result.length, 2);
  assert.equal(result[0].id, 'att-match');
  assert.equal(result[0].matchesSelectedHotel, true);
  assert.equal(result[1].id, 'att-old');
  assert.equal(result[1].matchesSelectedHotel, false);
});

test('sanitizeContractAttachmentRecord & sanitizeContractsAttachmentStorage strip server URLs and binary payloads', () => {
  const sanitized = sanitizeContractAttachmentRecord({
    id: 'att-legacy-1',
    fileName: 'Donatello_Signed.pdf',
    fileFormat: 'pdf',
    fileExtension: '.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: 574592,
    uploadedAt: '2026-12-07T10:30:35.680Z',
    uploadedBy: 'Khaled Farouk',
    downloadUrl: '/api/contract-attachments/att-legacy-1',
    manifestDownloadUrl: '/api/contract-attachments/att-legacy-1/manifest',
    base64Data: 'JVBERi0xLjQK',
  });

  assert.ok(sanitized);
  assert.equal(sanitized?.storageLocation, 'pc');
  assert.equal(sanitized?.downloadUrl, '');
  assert.equal(sanitized?.manifestDownloadUrl, undefined);
  assert.equal('base64Data' in sanitized!, false);

  const normalizedList = sanitizeContractsAttachmentStorage([
    { id: 'c1', attachment: { ...sanitized!, downloadUrl: '/api/contract-attachments/att-legacy-1' } },
    { id: 'c2' },
  ]);
  assert.equal(normalizedList[0].attachment?.storageLocation, 'pc');
  assert.equal(normalizedList[0].attachment?.downloadUrl, '');
  assert.equal(normalizedList[1].attachment, undefined);
});


