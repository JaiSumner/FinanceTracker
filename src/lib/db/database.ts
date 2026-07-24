import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { EntityCollectionKey, PortableData, Settings } from '@/types';
import { SCHEMA_VERSION } from '@/types';

/**
 * IndexedDB persistence (§2 storage). One object store per entity collection,
 * plus meta (deviceId / revision / timestamps), backups (last 10 auto-snapshots),
 * and handles (the File System Access FileSystemFileHandle).
 */

const DB_NAME = 'finance-command-centre';
const DB_VERSION = 1;
const MAX_BACKUPS = 10;

export const ENTITY_STORES: EntityCollectionKey[] = [
  'accounts',
  'pots',
  'transactions',
  'recurringTemplates',
  'monthlySnapshots',
  'pensionRecords',
  'properties',
  'mortgages',
  'goals',
  'valuations',
  'reminders',
  'eventMarkers',
];

interface FinanceDB extends DBSchema {
  settings: { key: string; value: Settings };
  accounts: { key: string; value: any };
  pots: { key: string; value: any };
  transactions: { key: string; value: any; indexes: { byDate: string } };
  recurringTemplates: { key: string; value: any };
  monthlySnapshots: { key: string; value: any; indexes: { byMonth: string } };
  pensionRecords: { key: string; value: any };
  properties: { key: string; value: any };
  mortgages: { key: string; value: any };
  goals: { key: string; value: any };
  valuations: { key: string; value: any };
  reminders: { key: string; value: any };
  eventMarkers: { key: string; value: any };
  meta: { key: string; value: { key: string; value: unknown } };
  backups: { key: number; value: { id: number; takenAt: string; data: PortableData } };
  handles: { key: string; value: { key: string; handle: unknown } };
}

let dbPromise: Promise<IDBPDatabase<FinanceDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<FinanceDB>> {
  if (!dbPromise) {
    dbPromise = openDB<FinanceDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore('settings', { keyPath: 'id' });
        for (const store of ENTITY_STORES) {
          const os = db.createObjectStore(store, { keyPath: 'id' });
          if (store === 'transactions') (os as unknown as IDBObjectStore).createIndex('byDate', 'date');
          if (store === 'monthlySnapshots') (os as unknown as IDBObjectStore).createIndex('byMonth', 'month');
        }
        db.createObjectStore('meta', { keyPath: 'key' });
        db.createObjectStore('backups', { keyPath: 'id', autoIncrement: true });
        db.createObjectStore('handles', { keyPath: 'key' });
      },
    });
  }
  return dbPromise;
}

// ---- meta ----
export async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await getDB();
  const row = await db.get('meta', key);
  return row?.value as T | undefined;
}
export async function setMeta(key: string, value: unknown): Promise<void> {
  const db = await getDB();
  await db.put('meta', { key, value });
}

// ---- entity CRUD ----
export async function putEntity(collection: EntityCollectionKey, entity: any): Promise<void> {
  const db = await getDB();
  await db.put(collection, entity);
}
export async function deleteEntity(collection: EntityCollectionKey, id: string): Promise<void> {
  const db = await getDB();
  await db.delete(collection, id);
}
export async function getAllEntities<T>(collection: EntityCollectionKey): Promise<T[]> {
  const db = await getDB();
  return (await db.getAll(collection)) as T[];
}

export async function getSettings(): Promise<Settings | undefined> {
  const db = await getDB();
  const all = await db.getAll('settings');
  return all[0];
}
export async function putSettings(settings: Settings): Promise<void> {
  const db = await getDB();
  await db.put('settings', settings);
}

// ---- whole-database load / replace ----
export async function loadPortableData(): Promise<PortableData | null> {
  const settings = await getSettings();
  if (!settings) return null;
  const db = await getDB();
  const collections = {} as Record<EntityCollectionKey, any[]>;
  for (const store of ENTITY_STORES) {
    collections[store] = await db.getAll(store);
  }
  return {
    schemaVersion: (await getMeta<number>('schemaVersion')) ?? SCHEMA_VERSION,
    lastModifiedISO: (await getMeta<string>('lastModifiedISO')) ?? new Date().toISOString(),
    revision: (await getMeta<number>('revision')) ?? 0,
    deviceId: (await getMeta<string>('deviceId')) ?? '',
    settings,
    ...collections,
  } as PortableData;
}

/** Replace the entire database contents (used on import). */
export async function replacePortableData(data: PortableData): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(
    ['settings', ...ENTITY_STORES, 'meta'] as any,
    'readwrite',
  );
  await tx.objectStore('settings').clear();
  await tx.objectStore('settings').put(data.settings);
  for (const store of ENTITY_STORES) {
    const os = tx.objectStore(store);
    await os.clear();
    for (const entity of data[store] ?? []) await os.put(entity);
  }
  const meta = tx.objectStore('meta');
  await meta.put({ key: 'schemaVersion', value: data.schemaVersion });
  await meta.put({ key: 'lastModifiedISO', value: data.lastModifiedISO });
  await meta.put({ key: 'revision', value: data.revision });
  await meta.put({ key: 'deviceId', value: data.deviceId });
  await tx.done;
}

// ---- backups (§2) ----
export async function pushBackup(data: PortableData): Promise<void> {
  const db = await getDB();
  await db.add('backups', { takenAt: new Date().toISOString(), data } as any);
  // Trim to the last MAX_BACKUPS.
  const keys = await db.getAllKeys('backups');
  if (keys.length > MAX_BACKUPS) {
    const toDelete = keys.slice(0, keys.length - MAX_BACKUPS);
    const tx = db.transaction('backups', 'readwrite');
    for (const k of toDelete) await tx.objectStore('backups').delete(k);
    await tx.done;
  }
}
export async function listBackups(): Promise<{ id: number; takenAt: string }[]> {
  const db = await getDB();
  const all = await db.getAll('backups');
  return all
    .map((b) => ({ id: b.id, takenAt: b.takenAt }))
    .sort((a, b) => b.takenAt.localeCompare(a.takenAt));
}
export async function getBackup(id: number): Promise<PortableData | undefined> {
  const db = await getDB();
  return (await db.get('backups', id))?.data;
}

// ---- file handle (File System Access) ----
export async function saveFileHandle(handle: unknown): Promise<void> {
  const db = await getDB();
  await db.put('handles', { key: 'financeFile', handle });
}
export async function loadFileHandle(): Promise<unknown | undefined> {
  const db = await getDB();
  return (await db.get('handles', 'financeFile'))?.handle;
}
export async function clearFileHandle(): Promise<void> {
  const db = await getDB();
  await db.delete('handles', 'financeFile');
}

export async function wipeAllData(): Promise<void> {
  const db = await getDB();
  const stores = ['settings', ...ENTITY_STORES, 'meta', 'backups', 'handles'] as const;
  const tx = db.transaction(stores as any, 'readwrite');
  for (const s of stores) await tx.objectStore(s as any).clear();
  await tx.done;
}
