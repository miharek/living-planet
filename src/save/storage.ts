import type { Save } from './format';

const DB = 'living-planet';
const STORE = 'saves';
const KEY = 'world';
/** A synchronous copy, written when the page hides, because IndexedDB may not finish then. */
const COPY = 'living-planet.save';
/** Where an unreadable save is kept instead of being overwritten. */
const KEPT = 'living-planet.unreadable';

let opened: Promise<IDBDatabase> | null = null;
function store(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  opened ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return opened.then((db) => db.transaction(STORE, mode).objectStore(STORE));
}

function done<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function readCopy(): unknown {
  try {
    const text = localStorage.getItem(COPY);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

const savedAt = (s: unknown) =>
  typeof s === 'object' && s !== null && typeof (s as Save).savedAt === 'number'
    ? (s as Save).savedAt
    : -1;

/** The newest save there is, unchecked, or null for a first visit. */
export async function readSave(): Promise<unknown> {
  const fromDb: unknown = await store('readonly')
    .then((s) => done(s.get(KEY)))
    .catch(() => null);
  const copy = readCopy();
  if (fromDb == null) return copy;
  return savedAt(copy) > savedAt(fromDb) ? copy : fromDb;
}

/** Saves in the background, to IndexedDB or, failing that, to localStorage. */
export async function writeSave(save: Save): Promise<void> {
  try {
    await store('readwrite').then((s) => done(s.put(save, KEY)));
  } catch {
    writeSaveNow(save);
  }
}

/** Saves at once, for when the page is about to hide or close. */
export function writeSaveNow(save: Save): void {
  try {
    localStorage.setItem(COPY, JSON.stringify(save));
  } catch {
    // Storage is full or blocked; the IndexedDB copy from the last autosave remains.
  }
}

/** Keeps a save that could not be read, so starting a new world never destroys it. */
export function keepUnreadable(raw: unknown): void {
  try {
    localStorage.setItem(KEPT, JSON.stringify(raw));
  } catch {
    // Nothing more can be done; the original stays in IndexedDB until the next save.
  }
}
