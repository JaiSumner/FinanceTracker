import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Account, MonthEntry, PortableData, Settings } from '@/types';
import { SCHEMA_VERSION } from '@/types';

/**
 * IndexedDB persistence. Small: settings, accounts, months, plus meta (sync
 * bookkeeping) and handles (the File System Access file handle).
 */
const DB_NAME = 'finance-map';
const DB_VERSION = 1;

interface FinanceDB extends DBSchema {
  settings: { key: string; value: Settings & { id: string } };
  accounts: { key: string; value: Account };
  months: { key: string; value: MonthEntry };
  meta: { key: string; value: { key: string; value: unknown } };
  handles: { key: string; value: { key: string; handle: unknown } };
}

let dbPromise: Promise<IDBPDatabase<FinanceDB>> | null = null;

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<FinanceDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore('settings', { keyPath: 'id' });
        db.createObjectStore('accounts', { keyPath: 'id' });
        db.createObjectStore('months', { keyPath: 'month' });
        db.createObjectStore('meta', { keyPath: 'key' });
        db.createObjectStore('handles', { keyPath: 'key' });
      },
    });
  }
  return dbPromise;
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await getDB();
  return (await db.get('meta', key))?.value as T | undefined;
}
export async function setMeta(key: string, value: unknown): Promise<void> {
  const db = await getDB();
  await db.put('meta', { key, value });
}

export async function loadData(): Promise<PortableData | null> {
  const db = await getDB();
  const settingsRow = (await db.getAll('settings'))[0];
  if (!settingsRow) return null;
  const { id: _id, ...settings } = settingsRow;
  return {
    schemaVersion: (await getMeta<number>('schemaVersion')) ?? SCHEMA_VERSION,
    lastModifiedISO: (await getMeta<string>('lastModifiedISO')) ?? new Date().toISOString(),
    revision: (await getMeta<number>('revision')) ?? 0,
    deviceId: (await getMeta<string>('deviceId')) ?? '',
    settings,
    accounts: await db.getAll('accounts'),
    months: await db.getAll('months'),
  };
}

export async function saveData(data: PortableData): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['settings', 'accounts', 'months', 'meta'], 'readwrite');
  await tx.objectStore('settings').clear();
  await tx.objectStore('settings').put({ id: 'singleton', ...data.settings });
  const accStore = tx.objectStore('accounts');
  await accStore.clear();
  for (const a of data.accounts) await accStore.put(a);
  const monthStore = tx.objectStore('months');
  await monthStore.clear();
  for (const m of data.months) await monthStore.put(m);
  const meta = tx.objectStore('meta');
  await meta.put({ key: 'schemaVersion', value: data.schemaVersion });
  await meta.put({ key: 'lastModifiedISO', value: data.lastModifiedISO });
  await meta.put({ key: 'revision', value: data.revision });
  await meta.put({ key: 'deviceId', value: data.deviceId });
  await tx.done;
}

export async function wipeData(): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['settings', 'accounts', 'months', 'meta', 'handles'], 'readwrite');
  for (const s of ['settings', 'accounts', 'months', 'meta', 'handles'] as const) await tx.objectStore(s).clear();
  await tx.done;
}

export async function saveFileHandle(handle: unknown): Promise<void> {
  const db = await getDB();
  await db.put('handles', { key: 'file', handle });
}
export async function loadFileHandle(): Promise<unknown | undefined> {
  const db = await getDB();
  return (await db.get('handles', 'file'))?.handle;
}
