import { ModDatabase } from '../types/poe2';
import { emitStorageWarning, isQuotaExceededError } from './presetsStorage';

const DB_NAME = 'ExileWeightPoE2DB';
const DB_VERSION = 7;
const STORE_NAME = 'databases';
const ACTIVE_KEY = 'active_mod_database';

/**
 * Validates that an IndexedDB object matches the minimum structural invariants
 * of a usable `ModDatabase` so corrupt/truncated stores never crash the app.
 */
export function isValidModDatabaseShape(raw: unknown): raw is ModDatabase {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const candidate = raw as Partial<ModDatabase>;
  if (!Array.isArray(candidate.categories) || candidate.categories.length === 0) return false;
  if (
    !candidate.modsByCategory ||
    typeof candidate.modsByCategory !== 'object' ||
    Array.isArray(candidate.modsByCategory)
  ) {
    return false;
  }
  if (!Array.isArray(candidate.tradeStats)) return false;
  return true;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser environment.'));
      return;
    }
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (err) {
      reject(err instanceof Error ? err : new Error('IndexedDB access was blocked by the browser.'));
      return;
    }

    request.onupgradeneeded = () => {
      try {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to initialize IndexedDB store.'));
      }
    };
    request.onblocked = () => {
      reject(new Error('IndexedDB upgrade is blocked by another open tab.'));
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

export async function loadDatabaseFromIndexedDB(): Promise<ModDatabase | null> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      db.close();
      return null;
    }
    return await new Promise<ModDatabase | null>((resolve) => {
      try {
        const tx = db!.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(ACTIVE_KEY);
        req.onsuccess = () => {
          resolve(isValidModDatabaseShape(req.result) ? req.result : null);
        };
        req.onerror = () => resolve(null);
        tx.onabort = () => resolve(null);
        tx.onerror = () => resolve(null);
        tx.oncomplete = () => {
          try {
            db?.close();
          } catch {
            // Ignore close errors
          }
        };
      } catch {
        resolve(null);
      }
    });
  } catch {
    try {
      db?.close();
    } catch {
      // Ignore close errors
    }
    return null;
  }
}

export async function saveDatabaseToIndexedDB(database: ModDatabase): Promise<void> {
  if (!isValidModDatabaseShape(database)) {
    throw new Error('Cannot save malformed database payload to IndexedDB.');
  }
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    await new Promise<void>((resolve, reject) => {
      try {
        const tx = db!.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(database, ACTIVE_KEY);
        req.onerror = () =>
          reject(req.error ?? new Error('Failed to save database to IndexedDB.'));
        tx.onabort = () =>
          reject(tx.error ?? new Error('IndexedDB write transaction was aborted.'));
        tx.onerror = () =>
          reject(tx.error ?? new Error('IndexedDB write transaction failed.'));
        tx.oncomplete = () => {
          try {
            db?.close();
          } catch {
            // Ignore close errors
          }
          resolve();
        };
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to start IndexedDB write.'));
      }
    });
  } catch (err) {
    try {
      db?.close();
    } catch {
      // Ignore close errors
    }
    if (isQuotaExceededError(err)) {
      emitStorageWarning(
        'Browser storage quota exceeded — cached RePoE database could not be saved offline. Live data remains active for this session.'
      );
      return;
    }
    // Private browsing / SecurityError / blocked IndexedDB: degrade gracefully in-memory without crashing
    const errName = err && typeof err === 'object' ? (err as { name?: string }).name : '';
    if (errName === 'SecurityError' || errName === 'InvalidStateError') {
      emitStorageWarning(
        'IndexedDB offline cache is blocked in this browser window (private mode). Database will remain active in memory.'
      );
      return;
    }
    throw err;
  }
}

export async function clearDatabaseFromIndexedDB(): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      db.close();
      return;
    }
    await new Promise<void>((resolve, reject) => {
      try {
        const tx = db!.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.delete(ACTIVE_KEY);
        req.onerror = () => reject(req.error ?? new Error('Failed to clear IndexedDB.'));
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB clear transaction aborted.'));
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB clear transaction failed.'));
        tx.oncomplete = () => {
          try {
            db?.close();
          } catch {
            // Ignore close errors
          }
          resolve();
        };
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to start IndexedDB clear.'));
      }
    });
  } catch {
    try {
      db?.close();
    } catch {
      // Ignore close errors
    }
    // Non-fatal: clearing cache in restricted storage falls back silently
  }
}
