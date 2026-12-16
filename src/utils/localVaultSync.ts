import type {
  AttendanceRecord,
  BookingIssueReportItem,
  ContractPromotionItem,
  ContractingEmailTask,
  HotelAccount,
  HotelDirectoryUpdateRecord,
  HotelDirectoryYearSnapshot,
  LeaveRequest,
  LostHotelRecord,
  QCDistakeAlarm,
  ShiftSwapRequest,
  ShiftingReportItem,
  StaffPenalty,
  StaffShiftSchedule,
  StopSellRoster,
  TeamMember,
} from '../types/crm';
import type { ContractingTrackerRow } from '../data/contractingTrackerOctober2026';
import type { MonthlyShiftOverrides } from './monthlyShiftCalendar';
import { sanitizeContractsAttachmentStorage } from './contractAttachments';

export const MAX_VAULT_DOCUMENT_BYTES = 15 * 1024 * 1024; // 15 MB

export type VaultDocumentFormat =
  | 'pdf'
  | 'excel'
  | 'word'
  | 'csv'
  | 'text'
  | 'image';

export interface VaultDocumentRecord {
  id: string;
  fileName: string;
  fileFormat: VaultDocumentFormat;
  fileExtension: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadedAt: string;
  uploadedBy: string;
  source: 'contract_attachment' | 'vault_document';
  storageLocation?: 'pc' | 'server_legacy';
  category?: string;
  contractId?: string;
  hotelName?: string;
  notes?: string;
  downloadUrl: string;
  manifestDownloadUrl?: string;
}

export interface LocalVaultSnapshot {
  schemaVersion: 1;
  revision: number;
  updatedAt: string;
  resetAt?: string;
  contracts: ContractPromotionItem[];
  hotels: HotelAccount[];
  lostHotels: LostHotelRecord[];
  avoidedHotels: HotelAccount[];
  emailTasks: ContractingEmailTask[];
  staffShifts: StaffShiftSchedule[];
  teamMembers: TeamMember[];
  roster: StopSellRoster;
  penalties: StaffPenalty[];
  shiftingReports: ShiftingReportItem[];
  bookingIssueReports: BookingIssueReportItem[];
  qcMistakeAlarms: QCDistakeAlarm[];
  isWeekendOrHoliday: boolean;
  attendanceRecords: AttendanceRecord[];
  shiftSwapRequests: ShiftSwapRequest[];
  leaveRequests: LeaveRequest[];
  monthlyShiftOverrides: MonthlyShiftOverrides;
  customTrackerRows: ContractingTrackerRow[];
  hotelDirectoryUpdates?: HotelDirectoryUpdateRecord[];
  hotelYearSnapshots?: HotelDirectoryYearSnapshot[];
  dismissedMonthlyExpiryMonth?: string | null;
  dismissedMMAlertSignature?: string | null;
}

export interface VaultMetaDescriptor {
  exists: boolean;
  revision: number;
  updatedAt: string;
  resetAt?: string;
}

export type VaultSyncDecision = 'use_server' | 'push_local' | 'in_sync';

export interface VaultSummaryStats {
  contractsCount: number;
  hotelsCount: number;
  lostHotelsCount: number;
  teamMembersCount: number;
  attendanceCount: number;
  leaveRequestsCount: number;
  shiftSwapsCount: number;
  documentsCount: number;
  totalDocumentBytes: number;
  estimatedSnapshotBytes: number;
  firestoreQuotaBytesUsed: 0;
}

export interface VaultDocumentValidationResult {
  valid: boolean;
  format?: VaultDocumentFormat;
  extension?: string;
  error?: string;
}

const VAULT_ALLOWED_EXTENSIONS = new Set<string>([
  '.pdf',
  '.xls',
  '.xlsx',
  '.doc',
  '.docx',
  '.csv',
  '.txt',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
]);

export function sanitizeVaultId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{3,80}$/.test((id || '').trim());
}

export function detectVaultDocumentFormat(
  fileName: string,
  mimeType?: string
): { format?: VaultDocumentFormat; extension?: string } {
  const lowerName = (fileName || '').trim().toLowerCase();
  const extMatch = lowerName.match(/\.(pdf|xlsx|xls|docx|doc|csv|txt|png|jpe?g|webp)$/);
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
  if (ext === '.csv' || mimeType === 'text/csv') {
    return { format: 'csv', extension: ext || '.csv' };
  }
  if (ext === '.txt' || mimeType === 'text/plain') {
    return { format: 'text', extension: ext || '.txt' };
  }
  if (
    ext === '.png' ||
    ext === '.jpg' ||
    ext === '.jpeg' ||
    ext === '.webp' ||
    (mimeType && mimeType.startsWith('image/'))
  ) {
    return { format: 'image', extension: ext || '.png' };
  }
  return {};
}

export function validateVaultDocumentFile(file: {
  name: string;
  type?: string;
  size: number;
}): VaultDocumentValidationResult {
  if (!file || !file.name || !file.name.trim()) {
    return { valid: false, error: 'Selected document must have a valid filename.' };
  }

  const detected = detectVaultDocumentFormat(file.name, file.type);
  if (
    !detected.format ||
    !detected.extension ||
    !VAULT_ALLOWED_EXTENSIONS.has(detected.extension)
  ) {
    return {
      valid: false,
      error:
        'Unsupported file type. Allowed Local Vault formats: PDF, Excel (.xls/.xlsx), Word (.doc/.docx), CSV, TXT, or Images (PNG/JPG/WEBP).',
    };
  }

  if (file.size <= 0) {
    return { valid: false, error: 'Selected file is empty (0 bytes).' };
  }

  if (file.size > MAX_VAULT_DOCUMENT_BYTES) {
    return {
      valid: false,
      error: `File exceeds the 15 MB Local Vault upload limit (${(file.size / (1024 * 1024)).toFixed(2)} MB).`,
    };
  }

  return {
    valid: true,
    format: detected.format,
    extension: detected.extension,
  };
}

/**
 * Reconciles browser Local Vault metadata with Server Local Vault metadata
 * deterministically so no user changes are ever lost.
 */
export function resolveVaultSyncDecision(
  localMeta: VaultMetaDescriptor,
  serverMeta: VaultMetaDescriptor
): VaultSyncDecision {
  if (!serverMeta.exists) {
    return 'push_local';
  }
  if (!localMeta.exists) {
    return 'use_server';
  }

  // If a newer reset epoch happened on one side, it supersedes older revisions
  const localResetMs = localMeta.resetAt ? Date.parse(localMeta.resetAt) : 0;
  const serverResetMs = serverMeta.resetAt ? Date.parse(serverMeta.resetAt) : 0;
  if (serverResetMs > localResetMs && serverMeta.revision <= localMeta.revision) {
    // Check if local changes occurred AFTER server's reset
    const localUpdatedMs = Date.parse(localMeta.updatedAt) || 0;
    if (localUpdatedMs > serverResetMs && localMeta.revision > 0) {
      return 'push_local';
    }
    return 'use_server';
  }
  if (localResetMs > serverResetMs) {
    return 'push_local';
  }

  if (serverMeta.revision > localMeta.revision) {
    return 'use_server';
  }
  if (localMeta.revision > serverMeta.revision) {
    return 'push_local';
  }

  // Same revision: compare updatedAt timestamps
  const localTime = Date.parse(localMeta.updatedAt) || 0;
  const serverTime = Date.parse(serverMeta.updatedAt) || 0;
  if (serverTime > localTime + 500) {
    return 'use_server';
  }
  if (localTime > serverTime + 500) {
    return 'push_local';
  }

  return 'in_sync';
}

export function computeVaultSummary(
  snapshot: Pick<
    LocalVaultSnapshot,
    | 'contracts'
    | 'hotels'
    | 'lostHotels'
    | 'teamMembers'
    | 'attendanceRecords'
    | 'leaveRequests'
    | 'shiftSwapRequests'
  >,
  documents: Pick<VaultDocumentRecord, 'fileSizeBytes' | 'storageLocation'>[] = [],
  estimatedSnapshotBytes = 0
): VaultSummaryStats {
  const totalDocumentBytes = documents.reduce((sum, doc) => {
    if (doc.storageLocation === 'pc') return sum;
    return sum + (Number.isFinite(doc.fileSizeBytes) ? doc.fileSizeBytes : 0);
  }, 0);

  return {
    contractsCount: Array.isArray(snapshot.contracts) ? snapshot.contracts.length : 0,
    hotelsCount: Array.isArray(snapshot.hotels) ? snapshot.hotels.length : 0,
    lostHotelsCount: Array.isArray(snapshot.lostHotels) ? snapshot.lostHotels.length : 0,
    teamMembersCount: Array.isArray(snapshot.teamMembers) ? snapshot.teamMembers.length : 0,
    attendanceCount: Array.isArray(snapshot.attendanceRecords)
      ? snapshot.attendanceRecords.length
      : 0,
    leaveRequestsCount: Array.isArray(snapshot.leaveRequests) ? snapshot.leaveRequests.length : 0,
    shiftSwapsCount: Array.isArray(snapshot.shiftSwapRequests)
      ? snapshot.shiftSwapRequests.length
      : 0,
    documentsCount: documents.length,
    totalDocumentBytes,
    estimatedSnapshotBytes,
    firestoreQuotaBytesUsed: 0,
  };
}

export function validateVaultBackupPayload(
  raw: unknown
): { valid: boolean; snapshot?: LocalVaultSnapshot; error?: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Backup file must contain a valid JSON object.' };
  }

  const candidate = (raw as { snapshot?: unknown }).snapshot
    ? (raw as { snapshot: Record<string, unknown> }).snapshot
    : (raw as Record<string, unknown>);

  const requiredArrays: (keyof LocalVaultSnapshot)[] = [
    'contracts',
    'hotels',
    'lostHotels',
    'avoidedHotels',
    'emailTasks',
    'staffShifts',
    'teamMembers',
    'penalties',
    'shiftingReports',
    'bookingIssueReports',
    'qcMistakeAlarms',
    'attendanceRecords',
    'shiftSwapRequests',
    'leaveRequests',
    'customTrackerRows',
  ];

  for (const key of requiredArrays) {
    if (!Array.isArray(candidate[key])) {
      return {
        valid: false,
        error: `Backup payload is missing or corrupted for dataset "${String(key)}".`,
      };
    }
  }

  if (!candidate.roster || typeof candidate.roster !== 'object') {
    return { valid: false, error: 'Backup payload is missing roster configuration.' };
  }

  const snapshot: LocalVaultSnapshot = {
    schemaVersion: 1,
    revision:
      typeof candidate.revision === 'number' && Number.isFinite(candidate.revision)
        ? candidate.revision
        : 1,
    updatedAt:
      typeof candidate.updatedAt === 'string' && candidate.updatedAt
        ? candidate.updatedAt
        : new Date().toISOString(),
    resetAt: typeof candidate.resetAt === 'string' ? candidate.resetAt : undefined,
    contracts: sanitizeContractsAttachmentStorage(
      candidate.contracts as ContractPromotionItem[]
    ),
    hotels: candidate.hotels as HotelAccount[],
    lostHotels: candidate.lostHotels as LostHotelRecord[],
    avoidedHotels: candidate.avoidedHotels as HotelAccount[],
    emailTasks: candidate.emailTasks as ContractingEmailTask[],
    staffShifts: candidate.staffShifts as StaffShiftSchedule[],
    teamMembers: candidate.teamMembers as TeamMember[],
    roster: candidate.roster as StopSellRoster,
    penalties: candidate.penalties as StaffPenalty[],
    shiftingReports: candidate.shiftingReports as ShiftingReportItem[],
    bookingIssueReports: candidate.bookingIssueReports as BookingIssueReportItem[],
    qcMistakeAlarms: candidate.qcMistakeAlarms as QCDistakeAlarm[],
    isWeekendOrHoliday: Boolean(candidate.isWeekendOrHoliday),
    attendanceRecords: candidate.attendanceRecords as AttendanceRecord[],
    shiftSwapRequests: candidate.shiftSwapRequests as ShiftSwapRequest[],
    leaveRequests: candidate.leaveRequests as LeaveRequest[],
    monthlyShiftOverrides:
      candidate.monthlyShiftOverrides && typeof candidate.monthlyShiftOverrides === 'object'
        ? (candidate.monthlyShiftOverrides as MonthlyShiftOverrides)
        : {},
    customTrackerRows: candidate.customTrackerRows as ContractingTrackerRow[],
    hotelDirectoryUpdates: Array.isArray(candidate.hotelDirectoryUpdates)
      ? (candidate.hotelDirectoryUpdates as HotelDirectoryUpdateRecord[])
      : undefined,
    hotelYearSnapshots: Array.isArray(candidate.hotelYearSnapshots)
      ? (candidate.hotelYearSnapshots as HotelDirectoryYearSnapshot[])
      : undefined,
    dismissedMonthlyExpiryMonth:
      typeof candidate.dismissedMonthlyExpiryMonth === 'string'
        ? candidate.dismissedMonthlyExpiryMonth
        : null,
    dismissedMMAlertSignature:
      typeof candidate.dismissedMMAlertSignature === 'string'
        ? candidate.dismissedMMAlertSignature
        : null,
  };

  return { valid: true, snapshot };
}

export function stripLegacyServerStorageFromSnapshot(
  snapshot: LocalVaultSnapshot
): LocalVaultSnapshot {
  return {
    ...snapshot,
    contracts: sanitizeContractsAttachmentStorage(snapshot.contracts || []),
  };
}

const MONTH_SHORT_NAMES = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];

const MONTH_LONG_NAMES = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

function parseIsoParts(dateStr?: string | null): {
  isoDate: string;
  year: number;
  month: number;
  day: number;
} | null {
  const raw = (dateStr || '').trim();
  if (!raw) return null;

  const isoPrefixMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoPrefixMatch) {
    const year = Number(isoPrefixMatch[1]);
    const month = Number(isoPrefixMatch[2]);
    const day = Number(isoPrefixMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        isoDate: `${isoPrefixMatch[1]}-${isoPrefixMatch[2]}-${isoPrefixMatch[3]}`,
        year,
        month,
        day,
      };
    }
  }

  const parsedMs = Date.parse(raw);
  if (!Number.isFinite(parsedMs)) return null;
  const d = new Date(parsedMs);
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    isoDate: `${year}-${pad(month)}-${pad(day)}`,
    year,
    month,
    day,
  };
}

export function formatVaultDateLabel(dateStr?: string | null): string {
  const parts = parseIsoParts(dateStr);
  return parts ? parts.isoDate : '';
}

export function extractDateTokens(dateStr?: string | null): string[] {
  const raw = (dateStr || '').trim();
  if (!raw) return [];

  const tokens = new Set<string>();
  tokens.add(raw.toLowerCase());

  const addParts = (year: number, month: number, day: number) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const mm = pad(month);
    const dd = pad(day);
    const shortMonth = MONTH_SHORT_NAMES[month - 1];
    const longMonth = MONTH_LONG_NAMES[month - 1];

    tokens.add(`${year}-${mm}-${dd}`);
    tokens.add(`${year}-${mm}`);
    tokens.add(`${month}/${day}/${year}`);
    tokens.add(`${mm}/${dd}/${year}`);
    tokens.add(`${day}/${month}/${year}`);
    tokens.add(`${dd}/${mm}/${year}`);
    if (shortMonth && longMonth) {
      tokens.add(`${shortMonth} ${day}, ${year}`);
      tokens.add(`${shortMonth} ${dd}, ${year}`);
      tokens.add(`${shortMonth} ${day} ${year}`);
      tokens.add(`${day} ${shortMonth} ${year}`);
      tokens.add(`${dd} ${shortMonth} ${year}`);
      tokens.add(`${longMonth} ${day}, ${year}`);
      tokens.add(`${longMonth} ${dd}, ${year}`);
      tokens.add(`${longMonth} ${day} ${year}`);
      tokens.add(`${longMonth} ${year}`);
      tokens.add(`${shortMonth} ${year}`);
    }
  };

  const parts = parseIsoParts(raw);
  if (parts) {
    addParts(parts.year, parts.month, parts.day);
  }

  // Also include local calendar representation when input has a full timestamp with timezone
  if (/t\d{2}:\d{2}/i.test(raw)) {
    const parsedMs = Date.parse(raw);
    if (Number.isFinite(parsedMs)) {
      const localDate = new Date(parsedMs);
      addParts(localDate.getFullYear(), localDate.getMonth() + 1, localDate.getDate());
      tokens.add(localDate.toLocaleDateString().toLowerCase());
    }
  }

  return Array.from(tokens);
}

export function matchesDateFilter(
  dateStrings: Array<string | undefined | null>,
  selectedDate?: string
): boolean {
  const target = (selectedDate || '').trim();
  if (!target) return true;

  for (const dateStr of dateStrings) {
    if (!dateStr) continue;
    const parts = parseIsoParts(dateStr);
    if (parts && parts.isoDate === target) {
      return true;
    }
    if (/t\d{2}:\d{2}/i.test(dateStr)) {
      const parsedMs = Date.parse(dateStr);
      if (Number.isFinite(parsedMs)) {
        const d = new Date(parsedMs);
        const pad = (n: number) => String(n).padStart(2, '0');
        const localIso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        if (localIso === target) {
          return true;
        }
      }
    }
  }

  return false;
}

export function filterVaultDocuments(
  documents: VaultDocumentRecord[],
  query: string,
  dateFilter?: string
): VaultDocumentRecord[] {
  const q = (query || '').trim().toLowerCase();
  const targetDate = (dateFilter || '').trim();

  return documents.filter((doc) => {
    if (targetDate && !matchesDateFilter([doc.uploadedAt], targetDate)) {
      return false;
    }
    if (!q) return true;

    const fields: string[] = [
      doc.fileName,
      doc.hotelName || '',
      doc.category || '',
      doc.uploadedBy || '',
      doc.notes || '',
      doc.contractId || '',
      doc.fileFormat || '',
      ...extractDateTokens(doc.uploadedAt),
    ];

    return fields.some((field) => field.toLowerCase().includes(q));
  });
}

export function filterVaultContracts(
  contracts: ContractPromotionItem[],
  query: string,
  dateFilter?: string
): ContractPromotionItem[] {
  const q = (query || '').trim().toLowerCase();
  const targetDate = (dateFilter || '').trim();

  return contracts.filter((contract) => {
    const lifecycleDates = [
      contract.approachedDate,
      contract.lastUpdatedDate,
      contract.assignedToSourcingDate,
      contract.dataEntryCompletedDate,
      contract.setLiveDate,
      contract.attachment?.uploadedAt,
      contract.sharedDateTime,
      contract.validFrom,
      contract.validTo,
    ];

    if (targetDate && !matchesDateFilter(lifecycleDates, targetDate)) {
      return false;
    }
    if (!q) return true;

    const dateTokens = lifecycleDates.flatMap((d) => extractDateTokens(d));
    const fields: string[] = [
      contract.attachment?.fileName || '',
      contract.title,
      contract.hotelName,
      contract.id,
      contract.contractingOwner,
      contract.destinationCity,
      contract.destinationCountry,
      contract.backOfficeCode || '',
      contract.notes || '',
      contract.contractType.replace(/_/g, ' '),
      contract.stage.replace(/_/g, ' '),
      ...dateTokens,
    ];

    return fields.some((field) => field.toLowerCase().includes(q));
  });
}

