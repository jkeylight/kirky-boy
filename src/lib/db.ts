// One IndexedDB database for everything the studio keeps in the browser.
// Schema history:
//   1 — projects, assets (Phase 3)
//   2 — renders (Phase 7). Upgrading from 1 keeps existing stores and records.
// Every module opens the database through openDb(), so the version is only defined here.

export const DB_NAME = 'kirkyboy';
export const DB_VERSION = 2;
export const PROJECTS = 'projects';
export const ASSETS = 'assets';
export const RENDERS = 'renders';

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PROJECTS)) db.createObjectStore(PROJECTS, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(ASSETS)) db.createObjectStore(ASSETS, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(RENDERS)) db.createObjectStore(RENDERS, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB is not available'));
    });
  }
  return dbPromise;
}

export function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        tx.oncomplete = () => resolve(req.result as T);
        tx.onerror = () => reject(tx.error ?? req.error);
        tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'));
      }),
  );
}
