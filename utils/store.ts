/** Keeps the current screenshot in IndexedDB. Screenshots are too large for chrome.storage. */
const DB_NAME = 'shotlift';
const STORE = 'shots';
const LATEST = 'latest';

export interface StoredShot {
  blob: Blob;
  savedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function putShot(blob: Blob): Promise<void> {
  const shot: StoredShot = { blob, savedAt: Date.now() };
  await run('readwrite', (store) => store.put(shot, LATEST));
}

export async function getShot(): Promise<StoredShot | null> {
  const shot = await run<StoredShot | undefined>('readonly', (store) => store.get(LATEST));
  return shot && shot.blob instanceof Blob ? shot : null;
}

export async function clearShot(): Promise<void> {
  await run('readwrite', (store) => store.delete(LATEST));
}
