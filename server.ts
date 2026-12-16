import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  OnlineStaffPresence,
  StaffChatClientEvent,
  StaffChatMessage,
  StaffChatServerEvent,
} from './src/types/chat.ts';
import type { ContractAttachment } from './src/types/crm.ts';
import {
  acknowledgeChatMessage,
  canUserAccessRoom,
  canUserAcknowledgeMessage,
  upsertChatMessageIdempotent,
  validateChatMessageInput,
} from './src/utils/staffChat.ts';
import {
  buildContractAttachmentMetadata,
  isSafeAttachmentId,
  sanitizeContractsAttachmentStorage,
  validateContractAttachmentFile,
} from './src/utils/contractAttachments.ts';
import {
  type LocalVaultSnapshot,
  type VaultDocumentFormat,
  type VaultDocumentRecord,
  sanitizeVaultId,
  validateVaultBackupPayload,
  validateVaultDocumentFile,
} from './src/utils/localVaultSync.ts';
import { isHeadOfContractingOnly } from './src/utils/rolePermissions.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SEED_CHAT_MESSAGES: StaffChatMessage[] = [
  {
    id: 'chat-seed-1',
    roomId: 'channel:head-mm',
    senderId: 'hoc-1',
    senderName: 'Amer Alnajjar',
    senderRole: 'head_of_contracting',
    senderTitle: 'Head of Contracting - Global Portfolio (Worldwide & UAE)',
    kind: 'instruction',
    priority: 'urgent',
    content:
      'All Market Managers: please verify hotel tax-inclusive breakdown and cancellation deadlines on UAE & Saudi winter promotions before dispatching to Sourcing.',
    createdAt: new Date(Date.now() - 1000 * 60 * 50).toISOString(),
    acknowledgedBy: [
      {
        staffId: 'mm-1',
        staffName: 'Khaled Farouk',
        acknowledgedAt: new Date(Date.now() - 1000 * 60 * 42).toISOString(),
      },
    ],
  },
  {
    id: 'chat-seed-2',
    roomId: 'channel:head-sourcing',
    senderId: 'lead-1',
    senderName: 'Youssef Ahmed',
    senderRole: 'sourcing_leadership',
    senderTitle: 'Sourcing Assistant Manager',
    kind: 'note',
    priority: 'standard',
    content:
      'Shift handover note: Check the hourly On Mail Coverage Roster under Duty & Attendance before ending the morning shift.',
    createdAt: new Date(Date.now() - 1000 * 60 * 28).toISOString(),
    acknowledgedBy: [],
  },
  {
    id: 'chat-seed-3',
    roomId: 'channel:all-team',
    senderId: 'lead-2',
    senderName: 'Karim Khamis',
    senderRole: 'sourcing_leadership',
    senderTitle: 'Supervisor - Sourcing Task Distribution',
    kind: 'chat',
    priority: 'standard',
    content:
      'Welcome to the unified Chat & Quick Notes desk. Group rooms and 1-to-1 private messages are strictly restricted to authorized members.',
    createdAt: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
    acknowledgedBy: [],
  },
];

interface StoredAttachmentRecord {
  id: string;
  fileName: string;
  fileFormat: 'pdf' | 'excel' | 'word';
  fileExtension: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadedAt: string;
  uploadedBy: string;
  storageLocation?: 'pc';
  contractId?: string;
  hotelName?: string;
  manifest: ReturnType<typeof buildContractAttachmentMetadata>;
}

interface StoredVaultDocumentMeta {
  id: string;
  fileName: string;
  fileFormat: VaultDocumentFormat;
  fileExtension: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadedAt: string;
  uploadedBy: string;
  storageLocation?: 'pc' | 'server_legacy';
  category?: string;
  contractId?: string;
  hotelName?: string;
  notes?: string;
}

const ATTACHMENTS_STORAGE_DIR = path.resolve(__dirname, '.data', 'contract-attachments');
const LOCAL_VAULT_DIR = path.resolve(__dirname, '.data', 'local-vault');
const LOCAL_VAULT_DOCS_DIR = path.resolve(LOCAL_VAULT_DIR, 'documents');
const LOCAL_VAULT_STATE_PATH = path.resolve(LOCAL_VAULT_DIR, 'crm-state.json');
const LOCAL_VAULT_NOTES_PATH = path.resolve(LOCAL_VAULT_DIR, 'quick-notes.json');
const LOCAL_VAULT_CHAT_PATH = path.resolve(LOCAL_VAULT_DIR, 'chat-messages.json');

function ensureAttachmentsDir() {
  fs.mkdirSync(ATTACHMENTS_STORAGE_DIR, { recursive: true });
}

function ensureLocalVaultDirs() {
  fs.mkdirSync(LOCAL_VAULT_DIR, { recursive: true });
  fs.mkdirSync(LOCAL_VAULT_DOCS_DIR, { recursive: true });
  ensureAttachmentsDir();
}

function writeJsonAtomic(filePath: string, data: unknown) {
  ensureLocalVaultDirs();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function readJsonSafe<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function getFileSizeSafe(filePath: string): number {
  try {
    return fs.existsSync(filePath) ? fs.statSync(filePath).size : 0;
  } catch {
    return 0;
  }
}

function getAttachmentPaths(id: string) {
  return {
    metaPath: path.join(ATTACHMENTS_STORAGE_DIR, `${id}.meta.json`),
    binPath: path.join(ATTACHMENTS_STORAGE_DIR, `${id}.bin`),
  };
}

function getVaultDocumentPaths(id: string) {
  return {
    metaPath: path.join(LOCAL_VAULT_DOCS_DIR, `${id}.meta.json`),
    binPath: path.join(LOCAL_VAULT_DOCS_DIR, `${id}.bin`),
  };
}

function deleteAttachmentFromDisk(id: string): boolean {
  if (!isSafeAttachmentId(id)) return false;
  const { metaPath, binPath } = getAttachmentPaths(id);
  let removed = false;
  if (fs.existsSync(metaPath)) {
    fs.unlinkSync(metaPath);
    removed = true;
  }
  if (fs.existsSync(binPath)) {
    fs.unlinkSync(binPath);
    removed = true;
  }
  return removed;
}

function deleteVaultDocumentFromDisk(id: string): boolean {
  if (!sanitizeVaultId(id)) return false;
  const { metaPath, binPath } = getVaultDocumentPaths(id);
  let removed = false;
  if (fs.existsSync(metaPath)) {
    fs.unlinkSync(metaPath);
    removed = true;
  }
  if (fs.existsSync(binPath)) {
    fs.unlinkSync(binPath);
    removed = true;
  }
  return removed;
}

function purgeLegacyBinaryStorageOnStartup() {
  ensureLocalVaultDirs();

  // Remove any legacy .bin contract attachment binaries and mark metadata as PC-only
  try {
    for (const file of fs.readdirSync(ATTACHMENTS_STORAGE_DIR)) {
      const fullPath = path.join(ATTACHMENTS_STORAGE_DIR, file);
      if (file.endsWith('.bin')) {
        fs.unlinkSync(fullPath);
        continue;
      }
      if (file.endsWith('.meta.json')) {
        const record = readJsonSafe<StoredAttachmentRecord>(fullPath);
        if (record && record.storageLocation !== 'pc') {
          record.storageLocation = 'pc';
          writeJsonAtomic(fullPath, record);
        }
      }
    }
  } catch {
    // ignore startup cleanup errors
  }

  // Remove any legacy .bin standalone document binaries and mark metadata as PC-only
  try {
    for (const file of fs.readdirSync(LOCAL_VAULT_DOCS_DIR)) {
      const fullPath = path.join(LOCAL_VAULT_DOCS_DIR, file);
      if (file.endsWith('.bin')) {
        fs.unlinkSync(fullPath);
        continue;
      }
      if (file.endsWith('.meta.json')) {
        const meta = readJsonSafe<StoredVaultDocumentMeta>(fullPath);
        if (meta && meta.storageLocation !== 'pc') {
          meta.storageLocation = 'pc';
          writeJsonAtomic(fullPath, meta);
        }
      }
    }
  } catch {
    // ignore startup cleanup errors
  }

  // Strip any legacy binary attachment URLs inside saved crm-state.json contracts
  try {
    const existing = readJsonSafe<LocalVaultSnapshot>(LOCAL_VAULT_STATE_PATH);
    if (existing && Array.isArray(existing.contracts)) {
      const hasLegacyContractAttachment = existing.contracts.some(
        (c) => c?.attachment && (c.attachment.downloadUrl || c.attachment.manifestDownloadUrl || c.attachment.storageLocation !== 'pc')
      );
      if (hasLegacyContractAttachment) {
        writeJsonAtomic(LOCAL_VAULT_STATE_PATH, {
          ...existing,
          contracts: sanitizeContractsAttachmentStorage(existing.contracts),
        });
      }
    }
  } catch {
    // ignore startup snapshot sanitization errors
  }
}

function listAllLocalVaultDocuments(): VaultDocumentRecord[] {
  ensureLocalVaultDirs();
  const results: VaultDocumentRecord[] = [];

  // 1. Standalone Local Vault document references (.data/local-vault/documents)
  try {
    const vaultFiles = fs.readdirSync(LOCAL_VAULT_DOCS_DIR);
    for (const file of vaultFiles) {
      if (!file.endsWith('.meta.json')) continue;
      const meta = readJsonSafe<StoredVaultDocumentMeta>(path.join(LOCAL_VAULT_DOCS_DIR, file));
      if (!meta || !sanitizeVaultId(meta.id)) continue;
      results.push({
        id: meta.id,
        fileName: meta.fileName,
        fileFormat: meta.fileFormat,
        fileExtension: meta.fileExtension,
        mimeType: meta.mimeType,
        fileSizeBytes: meta.fileSizeBytes,
        uploadedAt: meta.uploadedAt,
        uploadedBy: meta.uploadedBy,
        source: 'vault_document',
        storageLocation: 'pc',
        category: meta.category || 'Commercial Document',
        contractId: meta.contractId,
        hotelName: meta.hotelName,
        notes: meta.notes,
        downloadUrl: '',
      });
    }
  } catch {
    // ignore read errors
  }

  // 2. Contract & Promotion attachment references (.data/contract-attachments)
  try {
    const attFiles = fs.readdirSync(ATTACHMENTS_STORAGE_DIR);
    for (const file of attFiles) {
      if (!file.endsWith('.meta.json')) continue;
      const record = readJsonSafe<StoredAttachmentRecord>(path.join(ATTACHMENTS_STORAGE_DIR, file));
      if (!record || !isSafeAttachmentId(record.id)) continue;
      results.push({
        id: record.id,
        fileName: record.fileName,
        fileFormat: record.fileFormat,
        fileExtension: record.fileExtension,
        mimeType: record.mimeType,
        fileSizeBytes: record.fileSizeBytes,
        uploadedAt: record.uploadedAt,
        uploadedBy: record.uploadedBy,
        source: 'contract_attachment',
        storageLocation: 'pc',
        category: record.manifest?.ticket?.title || 'Contract Document',
        contractId: record.contractId,
        hotelName: record.hotelName || record.manifest?.ticket?.hotelName || undefined,
        notes: record.manifest?.ticket?.notes || undefined,
        downloadUrl: '',
      });
    }
  } catch {
    // ignore read errors
  }

  return results.sort((a, b) => (b.uploadedAt || '').localeCompare(a.uploadedAt || ''));
}

function toPublicAttachment(record: StoredAttachmentRecord): ContractAttachment {
  return {
    id: record.id,
    fileName: record.fileName,
    fileFormat: record.fileFormat,
    fileExtension: record.fileExtension,
    mimeType: record.mimeType,
    fileSizeBytes: record.fileSizeBytes,
    uploadedAt: record.uploadedAt,
    uploadedBy: record.uploadedBy,
    storageLocation: 'pc',
    downloadUrl: '',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '40mb' }));
  ensureLocalVaultDirs();
  purgeLegacyBinaryStorageOnStartup();

  const savedChatMessages = readJsonSafe<StaffChatMessage[]>(LOCAL_VAULT_CHAT_PATH);
  let chatMessages: StaffChatMessage[] =
    Array.isArray(savedChatMessages) && savedChatMessages.length > 0
      ? savedChatMessages
      : [...SEED_CHAT_MESSAGES];
  const persistChatMessages = (msgs: StaffChatMessage[]) => {
    try {
      writeJsonAtomic(LOCAL_VAULT_CHAT_PATH, msgs);
    } catch (err) {
      console.warn('Unable to write chat messages to local vault:', err);
    }
  };
  const presenceBySocket = new Map<WebSocket, OnlineStaffPresence>();
  const storedAttachments = new Map<
    string,
    { record: StoredAttachmentRecord; buffer: Buffer }
  >();

  const getOnlineStaffList = (): OnlineStaffPresence[] => {
    const byStaffId = new Map<string, OnlineStaffPresence>();
    for (const presence of presenceBySocket.values()) {
      if (presence.staffId) {
        byStaffId.set(presence.staffId, presence);
      }
    }
    return Array.from(byStaffId.values());
  };

  const sendEvent = (ws: WebSocket, event: StaffChatServerEvent) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
    }
  };

  const broadcastEvent = (event: StaffChatServerEvent) => {
    const payload = JSON.stringify(event);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  };

  const broadcastScopedMessageEvent = (
    type: 'message:created' | 'message:updated',
    msg: StaffChatMessage
  ) => {
    const payload = JSON.stringify({ type, payload: msg } satisfies StaffChatServerEvent);
    for (const client of wss.clients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      const clientPresence = presenceBySocket.get(client);
      if (!clientPresence?.staffId) continue;
      if (canUserAccessRoom(msg.roomId, clientPresence.staffId, String(clientPresence.role))) {
        client.send(payload);
      }
    }
  };

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', onlineStaffCount: getOnlineStaffList().length });
  });

  app.get('/api/maps/config', (_req, res) => {
    const rawKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
    const apiKey =
      rawKey && rawKey !== 'MY_GOOGLE_MAPS_API_KEY' ? rawKey.trim() : '';
    res.json({
      configured: Boolean(apiKey),
      apiKey,
    });
  });

  app.post('/api/maps/verify-hotel', async (req, res) => {
    const rawKey =
      process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '';
    const apiKey =
      rawKey && rawKey !== 'MY_GOOGLE_MAPS_API_KEY' ? rawKey.trim() : '';
    if (!apiKey) {
      res.status(503).json({
        error: 'Google Maps API key is not configured on the server.',
        status: 'NOT_CONFIGURED',
      });
      return;
    }

    const query =
      typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 250) : '';
    if (!query) {
      res.status(400).json({ error: 'Search query is required.' });
      return;
    }

    try {
      const upstream = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
          'X-Goog-FieldMask': [
            'places.id',
            'places.displayName',
            'places.formattedAddress',
            'places.shortFormattedAddress',
            'places.addressComponents',
            'places.location',
            'places.googleMapsUri',
            'places.businessStatus',
          ].join(','),
        },
        body: JSON.stringify({
          textQuery: query,
          pageSize: 5,
          languageCode: 'en',
        }),
      });

      const payload = (await upstream.json().catch(() => ({}))) as {
        places?: unknown[];
        error?: { status?: string; message?: string };
      };

      if (
        upstream.status === 429 ||
        payload?.error?.status === 'RESOURCE_EXHAUSTED' ||
        payload?.error?.status === 'OVER_QUERY_LIMIT'
      ) {
        res.status(429).json({
          error: payload?.error?.message || 'Google Maps Platform quota exceeded.',
          status: 'RESOURCE_EXHAUSTED',
        });
        return;
      }

      if (!upstream.ok) {
        res.status(upstream.status).json({
          error: payload?.error?.message || `Places API error (${upstream.status})`,
          status: payload?.error?.status || 'UPSTREAM_ERROR',
        });
        return;
      }

      res.json({ places: Array.isArray(payload.places) ? payload.places : [] });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to reach Google Places API.',
        status: 'NETWORK_ERROR',
      });
    }
  });

  app.get('/api/staff-chat/messages', (req, res) => {
    const staffId = typeof req.query.staffId === 'string' ? req.query.staffId : '';
    const role = typeof req.query.role === 'string' ? req.query.role : '';
    const scoped =
      staffId && role
        ? chatMessages.filter((m) => canUserAccessRoom(m.roomId, staffId, role))
        : [];
    res.json({
      messages: scoped,
      onlineStaff: getOnlineStaffList(),
    });
  });

  app.post('/api/staff-chat/messages', (req, res) => {
    const body = req.body || {};
    const validation = validateChatMessageInput({
      content: body.content,
      kind: body.kind || 'chat',
      priority: body.priority || 'standard',
      senderId: body.senderId,
      roomId: body.roomId,
    });

    if (!validation.valid || !validation.sanitizedContent) {
      res.status(400).json({ error: validation.error || 'Invalid chat message payload' });
      return;
    }

    const senderRole = String(body.senderRole || '');
    if (!canUserAccessRoom(String(body.roomId), String(body.senderId), senderRole)) {
      res.status(403).json({
        error: 'Access denied: You are not authorized to post in this private group or chat.',
      });
      return;
    }

    const messageId =
      typeof body.id === 'string' && body.id.trim()
        ? body.id.trim()
        : `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const existing = chatMessages.find((m) => m.id === messageId);
    if (existing) {
      res.status(200).json({ message: existing });
      return;
    }

    const created: StaffChatMessage = {
      id: messageId,
      roomId: String(body.roomId),
      senderId: String(body.senderId),
      senderName: String(body.senderName || 'Staff Member'),
      senderRole: senderRole || 'sourcing_data_entry',
      senderTitle: body.senderTitle ? String(body.senderTitle) : undefined,
      kind: body.kind || 'chat',
      priority: body.priority || 'standard',
      content: validation.sanitizedContent,
      contractId: body.contractId ? String(body.contractId) : undefined,
      hotelName: body.hotelName ? String(body.hotelName) : undefined,
      concernedStaffId: body.concernedStaffId ? String(body.concernedStaffId) : undefined,
      concernedStaffName: body.concernedStaffName ? String(body.concernedStaffName) : undefined,
      createdAt: new Date().toISOString(),
      acknowledgedBy: [],
    };

    chatMessages = upsertChatMessageIdempotent(chatMessages, created);
    persistChatMessages(chatMessages);
    broadcastScopedMessageEvent('message:created', created);
    res.status(201).json({ message: created });
  });

  // =========================================================================
  // LOCAL VAULT ENDPOINTS (Auto-save CRM state + Documents w/ 0 Firestore quota)
  // =========================================================================

  app.get('/api/local-vault/state', (_req, res) => {
    const existing = readJsonSafe<LocalVaultSnapshot>(LOCAL_VAULT_STATE_PATH);
    if (!existing) {
      res.json({
        exists: false,
        revision: 0,
        updatedAt: '',
        sizeBytes: 0,
        firestoreQuotaBytesUsed: 0,
        snapshot: null,
      });
      return;
    }
    res.json({
      exists: true,
      revision: existing.revision || 0,
      updatedAt: existing.updatedAt || '',
      resetAt: existing.resetAt,
      sizeBytes: getFileSizeSafe(LOCAL_VAULT_STATE_PATH),
      firestoreQuotaBytesUsed: 0,
      snapshot: existing,
    });
  });

  const handleSaveVaultState = (req: express.Request, res: express.Response) => {
    const validated = validateVaultBackupPayload(req.body);
    if (!validated.valid || !validated.snapshot) {
      res.status(400).json({ error: validated.error || 'Invalid local vault snapshot payload.' });
      return;
    }

    const incoming = validated.snapshot;
    const existing = readJsonSafe<LocalVaultSnapshot>(LOCAL_VAULT_STATE_PATH);

    const incomingResetMs = incoming.resetAt ? Date.parse(incoming.resetAt) : 0;
    const existingResetMs = existing?.resetAt ? Date.parse(existing.resetAt) : 0;
    const isNewerReset = incomingResetMs > existingResetMs;

    if (existing && !isNewerReset && incoming.revision < existing.revision) {
      res.status(200).json({
        saved: false,
        conflict: true,
        revision: existing.revision,
        updatedAt: existing.updatedAt,
        sizeBytes: getFileSizeSafe(LOCAL_VAULT_STATE_PATH),
        firestoreQuotaBytesUsed: 0,
      });
      return;
    }

    try {
      writeJsonAtomic(LOCAL_VAULT_STATE_PATH, incoming);
      res.json({
        saved: true,
        revision: incoming.revision,
        updatedAt: incoming.updatedAt,
        sizeBytes: getFileSizeSafe(LOCAL_VAULT_STATE_PATH),
        firestoreQuotaBytesUsed: 0,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to write local vault state.',
      });
    }
  };

  app.put('/api/local-vault/state', handleSaveVaultState);
  app.post('/api/local-vault/state', handleSaveVaultState);

  app.post('/api/local-vault/reset', (req, res) => {
    const validated = validateVaultBackupPayload(req.body);
    try {
      if (validated.valid && validated.snapshot) {
        writeJsonAtomic(LOCAL_VAULT_STATE_PATH, validated.snapshot);
      } else if (fs.existsSync(LOCAL_VAULT_STATE_PATH)) {
        fs.unlinkSync(LOCAL_VAULT_STATE_PATH);
      }
      res.json({
        reset: true,
        firestoreQuotaBytesUsed: 0,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to reset local vault state.',
      });
    }
  });

  app.get('/api/local-vault/quick-notes', (_req, res) => {
    const saved = readJsonSafe<{ notes?: unknown[]; updatedAt?: string }>(LOCAL_VAULT_NOTES_PATH);
    if (!saved || !Array.isArray(saved.notes)) {
      res.json({ exists: false, notes: [] });
      return;
    }
    res.json({ exists: true, notes: saved.notes, updatedAt: saved.updatedAt || '' });
  });

  app.put('/api/local-vault/quick-notes', (req, res) => {
    const notes = req.body?.notes;
    if (!Array.isArray(notes)) {
      res.status(400).json({ error: 'Quick notes payload must be an array.' });
      return;
    }
    try {
      const updatedAt = new Date().toISOString();
      writeJsonAtomic(LOCAL_VAULT_NOTES_PATH, { notes, updatedAt });
      res.json({ saved: true, count: notes.length, updatedAt, firestoreQuotaBytesUsed: 0 });
    } catch (err) {
      res.status(500).json({ error: 'Failed to persist quick notes to local vault.' });
    }
  });

  const isHeadVaultAuthorized = (req: express.Request): boolean => {
    const staffRole = typeof req.headers['x-staff-role'] === 'string' ? req.headers['x-staff-role'].trim() : '';
    const staffName = typeof req.headers['x-staff-name'] === 'string' ? req.headers['x-staff-name'].trim() : '';
    const staffId = typeof req.headers['x-staff-id'] === 'string' ? req.headers['x-staff-id'].trim() : '';
    if (!staffRole && !staffName) return false;
    return isHeadOfContractingOnly({ id: staffId, name: staffName, role: staffRole });
  };

  app.get('/api/local-vault/documents', (req, res) => {
    if (!isHeadVaultAuthorized(req)) {
      res.status(403).json({
        error: 'Access denied: Only Head of Contracting has access to the Local Vault.',
      });
      return;
    }
    const documents = listAllLocalVaultDocuments();
    const totalDocumentBytes = documents.reduce((acc, d) => {
      if (d.storageLocation === 'pc' || !d.downloadUrl) return acc;
      return acc + (d.fileSizeBytes || 0);
    }, 0);
    res.json({
      documents,
      documentCount: documents.length,
      totalDocumentBytes,
      stateSizeBytes: getFileSizeSafe(LOCAL_VAULT_STATE_PATH),
      firestoreQuotaBytesUsed: 0,
    });
  });

  app.post('/api/local-vault/documents', (req, res) => {
    if (!isHeadVaultAuthorized(req)) {
      res.status(403).json({
        error: 'Access denied: Only Head of Contracting has access to the Local Vault.',
      });
      return;
    }
    const body = req.body || {};
    const fileName = String(body.fileName || '').trim();
    const mimeType = String(body.mimeType || 'application/octet-stream');
    const uploadedBy = String(body.uploadedBy || 'Staff Member').trim() || 'Staff Member';
    let fileSizeBytes = Number(body.fileSizeBytes || 0);
    if (!fileSizeBytes && typeof body.base64Data === 'string' && body.base64Data) {
      const cleanBase64 = body.base64Data.includes(',')
        ? body.base64Data.split(',')[1]
        : body.base64Data;
      fileSizeBytes = Buffer.byteLength(cleanBase64, 'base64');
    }

    const validation = validateVaultDocumentFile({
      name: fileName,
      type: mimeType,
      size: fileSizeBytes,
    });

    if (!validation.valid || !validation.format || !validation.extension) {
      res.status(400).json({ error: validation.error || 'Unsupported vault document.' });
      return;
    }

    const id = `vdoc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const uploadedAt = new Date().toISOString();
    const meta: StoredVaultDocumentMeta = {
      id,
      fileName,
      fileFormat: validation.format,
      fileExtension: validation.extension,
      mimeType,
      fileSizeBytes,
      uploadedAt,
      uploadedBy,
      storageLocation: 'pc',
      category: body.category ? String(body.category).trim().slice(0, 80) : 'Commercial Document',
      contractId: body.contractId ? String(body.contractId).trim().slice(0, 80) : undefined,
      hotelName: body.hotelName ? String(body.hotelName).trim().slice(0, 120) : undefined,
      notes: body.notes ? String(body.notes).trim().slice(0, 400) : undefined,
    };

    try {
      ensureLocalVaultDirs();
      const { metaPath } = getVaultDocumentPaths(id);
      writeJsonAtomic(metaPath, meta);
      const doc: VaultDocumentRecord = {
        ...meta,
        source: 'vault_document',
        storageLocation: 'pc',
        downloadUrl: '',
      };
      res.status(201).json({ document: doc, firestoreQuotaBytesUsed: 0 });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to log PC-saved document reference.',
      });
    }
  });

  app.get('/api/local-vault/documents/:id', (req, res) => {
    if (!isHeadVaultAuthorized(req)) {
      res.status(403).json({
        error: 'Access denied: Only Head of Contracting has access to the Local Vault.',
      });
      return;
    }
    res.status(410).json({
      error: 'Uploaded document copies are saved directly to your PC, not stored in system storage.',
    });
  });

  app.delete('/api/local-vault/documents/:id', (req, res) => {
    if (!isHeadVaultAuthorized(req)) {
      res.status(403).json({
        error: 'Access denied: Only Head of Contracting has access to the Local Vault.',
      });
      return;
    }
    const id = req.params.id;
    const removedVaultDoc = deleteVaultDocumentFromDisk(id);
    if (removedVaultDoc) {
      res.json({ deleted: true });
      return;
    }
    const hadMemory = storedAttachments.delete(id);
    const hadDisk = deleteAttachmentFromDisk(id);
    if (!hadMemory && !hadDisk) {
      res.status(404).json({ error: 'Local Vault document not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/contract-attachments', (req, res) => {
    const body = req.body || {};
    const fileName = String(body.fileName || '').trim();
    const mimeType = String(body.mimeType || 'application/octet-stream');
    const uploadedBy = String(body.uploadedBy || body.contractingOwner || 'Market Manager');
    let fileSizeBytes = Number(body.fileSizeBytes || 0);
    if (!fileSizeBytes && typeof body.base64Data === 'string' && body.base64Data) {
      const cleanBase64 = body.base64Data.includes(',')
        ? body.base64Data.split(',')[1]
        : body.base64Data;
      fileSizeBytes = Buffer.byteLength(cleanBase64, 'base64');
    }

    const validation = validateContractAttachmentFile({
      name: fileName,
      type: mimeType,
      size: fileSizeBytes,
    });

    if (!validation.valid || !validation.format || !validation.extension) {
      res.status(400).json({ error: validation.error || 'Unsupported attachment file.' });
      return;
    }

    const id = `pc-att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const uploadedAt = new Date().toISOString();
    const manifest = buildContractAttachmentMetadata({
      ticketTitle: String(body.ticketTitle || 'Contract'),
      hotelName: String(body.hotelName || ''),
      destinationCountry: String(body.destinationCountry || ''),
      destinationCity: String(body.destinationCity || ''),
      contractType: String(body.contractType || ''),
      currency: String(body.currency || 'USD'),
      validFrom: String(body.validFrom || ''),
      validTo: String(body.validTo || ''),
      contractingOwner: uploadedBy,
      fileName,
      fileFormat: validation.format,
      fileSizeBytes,
      notes: body.notes ? String(body.notes) : '',
    });

    const record: StoredAttachmentRecord = {
      id,
      fileName,
      fileFormat: validation.format,
      fileExtension: validation.extension,
      mimeType,
      fileSizeBytes,
      uploadedAt,
      uploadedBy,
      storageLocation: 'pc',
      contractId: body.contractId ? String(body.contractId).trim().slice(0, 80) : undefined,
      hotelName: body.hotelName ? String(body.hotelName).trim().slice(0, 120) : undefined,
      manifest,
    };

    try {
      ensureAttachmentsDir();
      const { metaPath } = getAttachmentPaths(id);
      writeJsonAtomic(metaPath, record);
    } catch (err) {
      console.warn('Unable to write PC contract reference metadata to disk:', err);
    }
    res.status(201).json({ attachment: toPublicAttachment(record) });
  });

  app.get('/api/contract-attachments/:id', (_req, res) => {
    res.status(410).json({
      error: 'MM contract copies are saved directly on your PC, not stored in CRM or system storage.',
    });
  });

  app.get('/api/contract-attachments/:id/manifest', (req, res) => {
    const id = req.params.id;
    if (!isSafeAttachmentId(id)) {
      res.status(400).json({ error: 'Invalid attachment id.' });
      return;
    }
    const { metaPath } = getAttachmentPaths(id);
    const record = readJsonSafe<StoredAttachmentRecord>(metaPath);
    if (!record) {
      res.status(404).json({ error: 'Attachment metadata not found.' });
      return;
    }
    const safeBase = record.fileName.replace(/\.[^.]+$/, '').replace(/["\r\n]/g, '_');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeBase}_Metadata.json"`
    );
    res.send(JSON.stringify(record.manifest, null, 2));
  });

  app.delete('/api/contract-attachments/:id', (req, res) => {
    const id = req.params.id;
    const hadMemory = storedAttachments.delete(id);
    const hadDisk = deleteAttachmentFromDisk(id);
    if (!hadMemory && !hadDisk) {
      res.status(404).json({ error: 'Contract attachment not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/staff-chat' });

  wss.on('connection', (ws) => {
    sendEvent(ws, {
      type: 'init',
      payload: {
        messages: [],
        onlineStaff: getOnlineStaffList(),
      },
    });

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(raw.toString()) as StaffChatClientEvent;

        if (parsed.type === 'user:identify') {
          const { staffId, staffName, role } = parsed.payload || {};
          if (staffId && staffName) {
            const effectiveRole = String(role || 'sourcing_data_entry');
            presenceBySocket.set(ws, {
              staffId,
              staffName,
              role: effectiveRole,
              connectedAt: new Date().toISOString(),
            });
            sendEvent(ws, {
              type: 'init',
              payload: {
                messages: chatMessages.filter((m) =>
                  canUserAccessRoom(m.roomId, staffId, effectiveRole)
                ),
                onlineStaff: getOnlineStaffList(),
              },
            });
            broadcastEvent({
              type: 'presence:update',
              payload: { onlineStaff: getOnlineStaffList() },
            });
          }
          return;
        }

        if (parsed.type === 'message:send') {
          const p = parsed.payload;
          const validation = validateChatMessageInput({
            content: p?.content,
            kind: p?.kind,
            priority: p?.priority,
            senderId: p?.senderId,
            roomId: p?.roomId,
          });

          if (!validation.valid || !validation.sanitizedContent) {
            sendEvent(ws, {
              type: 'error',
              payload: { message: validation.error || 'Invalid message.' },
            });
            return;
          }

          const socketPresence = presenceBySocket.get(ws);
          const effectiveSenderId = socketPresence?.staffId || p.senderId;
          const effectiveSenderRole = String(socketPresence?.role || p.senderRole || '');
          if (!canUserAccessRoom(p.roomId, effectiveSenderId, effectiveSenderRole)) {
            sendEvent(ws, {
              type: 'error',
              payload: {
                message: 'Access denied: You are not a member of this private group or conversation.',
              },
            });
            return;
          }

          const messageId =
            p.id && p.id.trim()
              ? p.id.trim()
              : `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

          const existing = chatMessages.find((m) => m.id === messageId);
          if (existing) {
            if (canUserAccessRoom(existing.roomId, effectiveSenderId, effectiveSenderRole)) {
              sendEvent(ws, { type: 'message:created', payload: existing });
            }
            return;
          }

          const created: StaffChatMessage = {
            id: messageId,
            roomId: p.roomId,
            senderId: p.senderId,
            senderName: p.senderName,
            senderRole: p.senderRole,
            senderTitle: p.senderTitle,
            kind: p.kind || 'chat',
            priority: p.priority || 'standard',
            content: validation.sanitizedContent,
            contractId: p.contractId || undefined,
            hotelName: p.hotelName || undefined,
            concernedStaffId: p.concernedStaffId || undefined,
            concernedStaffName: p.concernedStaffName || undefined,
            createdAt: new Date().toISOString(),
            acknowledgedBy: [],
          };

          chatMessages = upsertChatMessageIdempotent(chatMessages, created);
          persistChatMessages(chatMessages);
          broadcastScopedMessageEvent('message:created', created);
          return;
        }

        if (parsed.type === 'message:acknowledge') {
          const { messageId, staffId, staffName } = parsed.payload || {};
          if (!messageId || !staffId || !staffName) return;

          const socketPresence = presenceBySocket.get(ws);
          const effectiveStaffId = socketPresence?.staffId || staffId;
          const effectiveRole = String(socketPresence?.role || '');
          const targetMsg = chatMessages.find((m) => m.id === messageId);
          if (!targetMsg) return;
          if (!canUserAccessRoom(targetMsg.roomId, effectiveStaffId, effectiveRole)) return;
          if (!canUserAcknowledgeMessage(targetMsg, { id: effectiveStaffId, name: staffName })) {
            return;
          }

          chatMessages = acknowledgeChatMessage(chatMessages, messageId, {
            staffId: effectiveStaffId,
            staffName,
            acknowledgedAt: new Date().toISOString(),
          });
          persistChatMessages(chatMessages);

          const updated = chatMessages.find((m) => m.id === messageId);
          if (updated) {
            broadcastScopedMessageEvent('message:updated', updated);
          }
        }
      } catch (err) {
        sendEvent(ws, {
          type: 'error',
          payload: { message: err instanceof Error ? err.message : 'Malformed WebSocket payload' },
        });
      }
    });

    ws.on('close', () => {
      if (presenceBySocket.has(ws)) {
        presenceBySocket.delete(ws);
        broadcastEvent({
          type: 'presence:update',
          payload: { onlineStaff: getOnlineStaffList() },
        });
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${port}`);
  });
}

startServer();
