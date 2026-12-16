import type { LocalVaultSnapshot } from './localVaultSync.ts';

const IDB_NAME = 'now_crm_local_vault_db';
const IDB_VERSION = 1;
const IDB_STORE = 'vault_snapshots';
const IDB_RECORD_KEY = 'crm_primary_snapshot';
const META_STORAGE_KEY = 'nirvana_otw_v6_ip_onmail_vault_meta';

export interface StoredVaultMeta {
  revision: number;
  updatedAt: string;
  resetAt?: string;
}

export function readLocalVaultMeta(): StoredVaultMeta | null {
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredVaultMeta>;
    if (typeof parsed.revision !== 'number' || !parsed.updatedAt) return null;
    return {
      revision: parsed.revision,
      updatedAt: parsed.updatedAt,
      resetAt: parsed.resetAt,
    };
  } catch {
    return null;
  }
}

export function writeLocalVaultMeta(meta: StoredVaultMeta): void {
  try {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage errors
  }
}

export function clearLocalVaultMeta(): void {
  try {
    localStorage.removeItem(META_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveSnapshotToIndexedDbVault(
  snapshot: LocalVaultSnapshot
): Promise<boolean> {
  const db = await openVaultDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(snapshot, IDB_RECORD_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function loadSnapshotFromIndexedDbVault(): Promise<LocalVaultSnapshot | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_RECORD_KEY);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as LocalVaultSnapshot | undefined) || null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function clearIndexedDbVault(): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_RECORD_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
