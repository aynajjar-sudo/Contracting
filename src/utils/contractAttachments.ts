import type { ContractAttachment } from '../types/crm';

export const MAX_CONTRACT_ATTACHMENT_BYTES = 15 * 1024 * 1024; // 15 MB

export type ContractAttachmentFormat = 'pdf' | 'excel' | 'word';

export const ALLOWED_CONTRACT_EXTENSIONS = ['.pdf', '.xls', '.xlsx', '.doc', '.docx'] as const;

export const ALLOWED_CONTRACT_MIME_TYPES = new Set<string>([
  'application/pdf',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export interface FileValidationResult {
  valid: boolean;
  format?: ContractAttachmentFormat;
  extension?: string;
  error?: string;
}

export function detectContractAttachmentFormat(
  fileName: string,
  mimeType?: string
): {
  format?: ContractAttachmentFormat;
  extension?: string;
} {
  const lowerName = (fileName || '').trim().toLowerCase();
  const extMatch = lowerName.match(/\.(pdf|xlsx|xls|docx|doc)$/);
  const ext = extMatch ? `.${extMatch[1]}` : '';

  if (ext === '.pdf' || mimeType === 'application/pdf') {
    return { format: 'pdf', extension: ext || '.pdf' };
  }
  if (
    ext === '.xls' ||
    ext === '.xlsx' ||
    mimeType === 'application/vnd.ms-excel' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    return { format: 'excel', extension: ext || '.xlsx' };
  }
  if (
    ext === '.doc' ||
    ext === '.docx' ||
    mimeType === 'application/msword' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return { format: 'word', extension: ext || '.docx' };
  }

  return {};
}

export function validateContractAttachmentFile(file: {
  name: string;
  type?: string;
  size: number;
}): FileValidationResult {
  if (!file || !file.name || !file.name.trim()) {
    return { valid: false, error: 'Selected file must have a valid filename.' };
  }

  const detected = detectContractAttachmentFormat(file.name, file.type);
  if (!detected.format || !detected.extension) {
    return {
      valid: false,
      error:
        'Unsupported format. Please upload a PDF (.pdf), Excel (.xls / .xlsx), or Word (.doc / .docx) document.',
    };
  }

  if (
    file.type &&
    !ALLOWED_CONTRACT_MIME_TYPES.has(file.type) &&
    !ALLOWED_CONTRACT_EXTENSIONS.includes(
      detected.extension as (typeof ALLOWED_CONTRACT_EXTENSIONS)[number]
    )
  ) {
    return {
      valid: false,
      error: 'Unsupported document MIME type. Allowed formats: PDF, Excel, or Word.',
    };
  }

  if (file.size <= 0) {
    return { valid: false, error: 'Attached file is empty (0 bytes).' };
  }

  if (file.size > MAX_CONTRACT_ATTACHMENT_BYTES) {
    return {
      valid: false,
      error: `File exceeds the 15 MB upload limit (${formatFileSize(file.size)}).`,
    };
  }

  return {
    valid: true,
    format: detected.format,
    extension: detected.extension,
  };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isSafeAttachmentId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{3,80}$/.test((id || '').trim());
}

export interface ContractAttachmentMetadataInput {
  ticketTitle: string;
  hotelName: string;
  destinationCountry: string;
  destinationCity: string;
  contractType: string;
  currency: string;
  validFrom: string;
  validTo: string;
  contractingOwner: string;
  fileName?: string;
  fileFormat?: ContractAttachmentFormat;
  fileSizeBytes?: number;
  notes?: string;
}

export function buildContractAttachmentMetadata(input: ContractAttachmentMetadataInput) {
  return {
    exportedAt: new Date().toISOString(),
    ticket: {
      title: input.ticketTitle,
      hotelName: input.hotelName,
      destinationCountry: input.destinationCountry,
      destinationCity: input.destinationCity,
      contractType: input.contractType,
      currency: input.currency,
      validFrom: input.validFrom,
      validTo: input.validTo,
      contractingOwner: input.contractingOwner,
      notes: input.notes || '',
    },
    attachedDocument: input.fileName
      ? {
          fileName: input.fileName,
          fileFormat: input.fileFormat,
          fileSizeBytes: input.fileSizeBytes,
        }
      : null,
  };
}

export interface CreatePcAttachmentInput {
  fileName: string;
  mimeType?: string;
  fileSizeBytes: number;
  uploadedBy: string;
  id?: string;
  uploadedAt?: string;
}

export function createPcContractAttachmentRecord(
  input: CreatePcAttachmentInput
): ContractAttachment {
  const validation = validateContractAttachmentFile({
    name: input.fileName,
    type: input.mimeType,
    size: input.fileSizeBytes,
  });
  if (!validation.valid || !validation.format || !validation.extension) {
    throw new Error(validation.error || 'Unsupported attachment file.');
  }

  return {
    id: input.id || `pc-att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    fileName: input.fileName.trim(),
    fileFormat: validation.format,
    fileExtension: validation.extension,
    mimeType: input.mimeType || 'application/octet-stream',
    fileSizeBytes: input.fileSizeBytes,
    uploadedAt: input.uploadedAt || new Date().toISOString(),
    uploadedBy: (input.uploadedBy || 'Market Manager').trim() || 'Market Manager',
    storageLocation: 'pc',
    downloadUrl: '',
  };
}

export function triggerBrowserPcDownload(blob: Blob, fileName: string): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
    return false;
  }
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1500);
  return true;
}

export function downloadContractAttachmentMetadataJson(
  input: ContractAttachmentMetadataInput
): boolean {
  const metadata = buildContractAttachmentMetadata(input);
  const baseName = (input.fileName || input.hotelName || 'Contract')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_');
  const blob = new Blob([JSON.stringify(metadata, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  return triggerBrowserPcDownload(blob, `${baseName}_Metadata.json`);
}

export function sanitizeContractAttachmentRecord(
  attachment?: (ContractAttachment & { base64Data?: unknown; dataUrl?: unknown }) | null
): ContractAttachment | undefined {
  if (!attachment || !attachment.fileName) return undefined;
  return {
    id: attachment.id,
    fileName: attachment.fileName,
    fileFormat: attachment.fileFormat,
    fileExtension: attachment.fileExtension,
    mimeType: attachment.mimeType,
    fileSizeBytes: Number.isFinite(attachment.fileSizeBytes) ? attachment.fileSizeBytes : 0,
    uploadedAt: attachment.uploadedAt,
    uploadedBy: attachment.uploadedBy,
    storageLocation: 'pc',
    downloadUrl: '',
  };
}

export function sanitizeContractsAttachmentStorage<
  T extends { attachment?: ContractAttachment }
>(contracts: T[]): T[] {
  if (!Array.isArray(contracts)) return [];
  return contracts.map((contract) => {
    if (!contract || !contract.attachment) return contract;
    const sanitized = sanitizeContractAttachmentRecord(contract.attachment);
    return {
      ...contract,
      attachment: sanitized,
    };
  });
}

export interface VaultDownloadOption {
  id: string;
  fileName: string;
  fileFormat: string;
  fileSizeBytes: number;
  uploadedAt: string;
  uploadedBy: string;
  hotelName?: string;
  category?: string;
  downloadUrl: string;
  manifestDownloadUrl?: string;
  matchesSelectedHotel: boolean;
}

export function findVaultDocumentsForContractModal(
  vaultDocs: Array<{
    id: string;
    fileName: string;
    fileFormat: string;
    fileSizeBytes: number;
    uploadedAt: string;
    uploadedBy: string;
    hotelName?: string;
    category?: string;
    downloadUrl: string;
    manifestDownloadUrl?: string;
  }>,
  contracts: Array<{
    hotelId?: string;
    hotelName?: string;
    attachment?: {
      id: string;
      fileName: string;
      fileFormat: string;
      fileSizeBytes: number;
      uploadedAt: string;
      uploadedBy: string;
      downloadUrl: string;
      manifestDownloadUrl?: string;
    };
  }>,
  selectedHotel: {
    hotelId?: string;
    hotelName?: string;
  }
): VaultDownloadOption[] {
  const normalizedTargetHotel = (selectedHotel.hotelName || '').trim().toLowerCase();
  const targetHotelId = (selectedHotel.hotelId || '').trim();
  const byId = new Map<string, VaultDownloadOption>();

  const isHotelMatch = (candidateHotelId?: string, candidateHotelName?: string): boolean => {
    if (targetHotelId && targetHotelId !== '__NEW_HOTEL__' && candidateHotelId === targetHotelId) {
      return true;
    }
    if (normalizedTargetHotel && candidateHotelName) {
      return candidateHotelName.trim().toLowerCase() === normalizedTargetHotel;
    }
    return false;
  };

  for (const doc of vaultDocs) {
    if (!doc || !doc.id || !doc.downloadUrl) continue;
    const matches = isHotelMatch(undefined, doc.hotelName);
    byId.set(doc.id, {
      id: doc.id,
      fileName: doc.fileName,
      fileFormat: doc.fileFormat,
      fileSizeBytes: doc.fileSizeBytes,
      uploadedAt: doc.uploadedAt,
      uploadedBy: doc.uploadedBy,
      hotelName: doc.hotelName,
      category: doc.category,
      downloadUrl: doc.downloadUrl,
      manifestDownloadUrl: doc.manifestDownloadUrl,
      matchesSelectedHotel: matches,
    });
  }

  for (const contract of contracts) {
    const att = contract?.attachment;
    if (!att || !att.id || !att.downloadUrl) continue;
    const matches = isHotelMatch(contract.hotelId, contract.hotelName);
    const existing = byId.get(att.id);
    if (existing) {
      if (matches) existing.matchesSelectedHotel = true;
      if (!existing.hotelName && contract.hotelName) {
        existing.hotelName = contract.hotelName;
      }
      continue;
    }
    byId.set(att.id, {
      id: att.id,
      fileName: att.fileName,
      fileFormat: att.fileFormat,
      fileSizeBytes: att.fileSizeBytes,
      uploadedAt: att.uploadedAt,
      uploadedBy: att.uploadedBy,
      hotelName: contract.hotelName,
      category: 'Contract',
      downloadUrl: att.downloadUrl,
      manifestDownloadUrl: att.manifestDownloadUrl,
      matchesSelectedHotel: matches,
    });
  }

  return Array.from(byId.values()).sort((a, b) => {
    if (a.matchesSelectedHotel !== b.matchesSelectedHotel) {
      return a.matchesSelectedHotel ? -1 : 1;
    }
    return b.uploadedAt.localeCompare(a.uploadedAt);
  });
}

