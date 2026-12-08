import { ModDatabase } from '../types/poe2';

const DB_NAME = 'ExileWeightPoE2DB';
const DB_VERSION = 5;
const STORE_NAME = 'databases';
const ACTIVE_KEY = 'active_mod_database';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser environment.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

export async function loadDatabaseFromIndexedDB(): Promise<ModDatabase | null> {
  try {
    const db = await openDb();
    return await new Promise<ModDatabase | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(ACTIVE_KEY);
      req.onsuccess = () => {
        const result = req.result as ModDatabase | undefined;
        resolve(result && result.modsByCategory ? result : null);
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to read database from IndexedDB.'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function saveDatabaseToIndexedDB(database: ModDatabase): Promise<void> {
  const db = await openDb();
  return await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(database, ACTIVE_KEY);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to save database to IndexedDB.'));
    tx.oncomplete = () => db.close();
  });
}

export async function clearDatabaseFromIndexedDB(): Promise<void> {
  const db = await openDb();
  return await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(ACTIVE_KEY);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to clear IndexedDB.'));
    tx.oncomplete = () => db.close();
  });
}
