import { create } from 'zustand';
import type { EntityCollectionKey, PortableData, Settings } from '@/types';
import { SCHEMA_VERSION } from '@/types';
import {
  getMeta,
  loadPortableData,
  putEntity,
  deleteEntity,
  putSettings,
  replacePortableData,
  setMeta,
  pushBackup,
} from '@/lib/db/database';
import { buildSeedData } from '@/lib/seed/seed';
import {
  createDebouncedWriter,
  getStoredHandle,
  isFileSystemAccessSupported,
  pickFinanceFileForSave,
  ensurePermission,
  writeHandle,
} from '@/lib/sync/fileSystem';
import { serialise, entityCounts } from '@/lib/sync/portable';
import { decryptString, encryptString, isEncrypted } from '@/lib/sync/crypto';
import { compareForConflict, type ConflictReport } from '@/lib/sync/conflict';
import { validatePortableData } from '@/lib/sync/schema';

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'nohandle';

interface UndoOp {
  label: string;
  collection?: EntityCollectionKey;
  id?: string;
  before: any | null; // previous entity; null if it was newly created
  kind: 'entity' | 'settings';
  settingsBefore?: Settings;
}

export interface ImportOutcome {
  status: 'imported' | 'conflict' | 'invalid' | 'needs-passphrase' | 'error';
  report?: ConflictReport;
  errors?: string[];
  parsed?: PortableData;
  message?: string;
}

interface StoreState {
  loaded: boolean;
  data: PortableData | null;
  deviceId: string;
  saveStatus: SaveStatus;
  saveDetail?: string;
  persistGranted: boolean | null;
  fsSupported: boolean;
  hasFileHandle: boolean;
  lastExportedISO: string | null;
  undoStack: UndoOp[];

  init(): Promise<void>;
  upsert<T extends { id: string }>(collection: EntityCollectionKey, entity: T): Promise<void>;
  remove(collection: EntityCollectionKey, id: string, label?: string): Promise<void>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  undo(): Promise<void>;

  connectFile(): Promise<boolean>;
  reconnectPermission(): Promise<boolean>;
  exportText(passphrase?: string): Promise<string>;
  markExported(): Promise<void>;
  prepareImport(text: string, passphrase?: string): Promise<ImportOutcome>;
  applyImport(data: PortableData): Promise<void>;
  reseed(): Promise<void>;
  requestPersist(): Promise<void>;
}

let writer: ReturnType<typeof createDebouncedWriter> | null = null;
let commitsSinceBackup = 0;

function deviceIdInit(): string {
  const existing = localStorage.getItem('fcc-device-id');
  if (existing) return existing;
  const id = crypto.randomUUID();
  localStorage.setItem('fcc-device-id', id);
  return id;
}

export const useStore = create<StoreState>((set, get) => ({
  loaded: false,
  data: null,
  deviceId: '',
  saveStatus: 'idle',
  persistGranted: null,
  fsSupported: false,
  hasFileHandle: false,
  lastExportedISO: null,
  undoStack: [],

  async init() {
    const deviceId = deviceIdInit();
    let data = await loadPortableData();
    if (!data) {
      data = buildSeedData(deviceId);
      await replacePortableData(data);
    } else {
      data.deviceId = data.deviceId || deviceId;
    }
    const lastExportedISO = (await getMeta<string>('lastExportedISO')) ?? null;
    const handle = await getStoredHandle();

    writer = createDebouncedWriter(
      () => serialise(get().data!),
      (status, detail) => set({ saveStatus: status, saveDetail: detail }),
    );

    set({
      loaded: true,
      data,
      deviceId,
      fsSupported: isFileSystemAccessSupported(),
      hasFileHandle: !!handle,
      lastExportedISO,
    });

    // Try to persist IndexedDB against iOS eviction (§2).
    void get().requestPersist();
  },

  async requestPersist() {
    if (navigator.storage?.persist) {
      try {
        const already = await navigator.storage.persisted();
        const granted = already || (await navigator.storage.persist());
        set({ persistGranted: granted });
      } catch {
        set({ persistGranted: false });
      }
    } else {
      set({ persistGranted: false });
    }
  },

  async upsert(collection, entity) {
    const data = get().data;
    if (!data) return;
    const list = data[collection] as any[];
    const idx = list.findIndex((e) => e.id === entity.id);
    const before = idx >= 0 ? list[idx] : null;
    const stamped = { ...entity, updatedAt: new Date().toISOString() };
    const nextList = idx >= 0 ? list.map((e) => (e.id === entity.id ? stamped : e)) : [...list, stamped];
    const next = { ...data, [collection]: nextList };
    pushUndo(get, set, { kind: 'entity', collection, id: entity.id, before, label: `edit ${collection}` });
    await putEntity(collection, stamped);
    await commit(set, get, next);
  },

  async remove(collection, id, label) {
    const data = get().data;
    if (!data) return;
    const list = data[collection] as any[];
    const before = list.find((e) => e.id === id) ?? null;
    const next = { ...data, [collection]: list.filter((e) => e.id !== id) };
    pushUndo(get, set, { kind: 'entity', collection, id, before, label: label ?? `delete ${collection}` });
    await deleteEntity(collection, id);
    await commit(set, get, next);
  },

  async updateSettings(patch) {
    const data = get().data;
    if (!data) return;
    const before = data.settings;
    const settings = { ...data.settings, ...patch, updatedAt: new Date().toISOString() };
    pushUndo(get, set, { kind: 'settings', settingsBefore: before, before: null, label: 'settings' });
    await putSettings(settings);
    await commit(set, get, { ...data, settings });
  },

  async undo() {
    const stack = [...get().undoStack];
    const op = stack.pop();
    if (!op) return;
    const data = get().data!;
    if (op.kind === 'settings' && op.settingsBefore) {
      await putSettings(op.settingsBefore);
      await commit(set, get, { ...data, settings: op.settingsBefore }, false);
    } else if (op.collection) {
      const list = data[op.collection] as any[];
      let nextList: any[];
      if (op.before === null) {
        nextList = list.filter((e) => e.id !== op.id);
        await deleteEntity(op.collection, op.id!);
      } else {
        nextList = list.some((e) => e.id === op.id)
          ? list.map((e) => (e.id === op.id ? op.before : e))
          : [...list, op.before];
        await putEntity(op.collection, op.before);
      }
      await commit(set, get, { ...data, [op.collection]: nextList }, false);
    }
    set({ undoStack: stack });
  },

  async connectFile() {
    const handle = await pickFinanceFileForSave();
    if (!handle) return false;
    // Write current data immediately so the file is populated.
    await writeHandle(handle, serialise(get().data!));
    set({ hasFileHandle: true, saveStatus: 'saved' });
    return true;
  },

  async reconnectPermission() {
    const handle = await getStoredHandle();
    if (!handle) return false;
    const ok = await ensurePermission(handle, true);
    if (ok) {
      await writeHandle(handle, serialise(get().data!));
      set({ saveStatus: 'saved' });
    }
    return ok;
  },

  async exportText(passphrase) {
    const json = serialise(get().data!);
    if (passphrase) return encryptString(json, passphrase);
    return json;
  },

  async markExported() {
    const iso = new Date().toISOString();
    await setMeta('lastExportedISO', iso);
    set({ lastExportedISO: iso });
  },

  async prepareImport(text, passphrase) {
    let raw = text;
    if (isEncrypted(text)) {
      if (!passphrase) return { status: 'needs-passphrase' };
      try {
        raw = await decryptString(text, passphrase);
      } catch {
        return { status: 'error', message: 'Wrong passphrase or corrupted file.' };
      }
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { status: 'invalid', errors: ['File is not valid JSON.'] };
    }
    const validation = validatePortableData(parsed);
    if (!validation.ok) return { status: 'invalid', errors: validation.errors };

    const incoming = parsed as PortableData;
    const report = compareForConflict(get().data, incoming);
    if (report.verdict === 'conflict') return { status: 'conflict', report, parsed: incoming };
    return { status: 'imported', parsed: incoming, report };
  },

  async applyImport(data) {
    // Preserve this device's identity; adopt incoming records and revision.
    const merged = { ...data, deviceId: get().deviceId };
    await replacePortableData(merged);
    await pushBackup(merged);
    set({ data: merged, undoStack: [] });
    writer?.schedule();
  },

  async reseed() {
    const data = buildSeedData(get().deviceId);
    await replacePortableData(data);
    set({ data, undoStack: [] });
    writer?.schedule();
  },
}));

function pushUndo(
  get: () => StoreState,
  set: (partial: Partial<StoreState>) => void,
  op: UndoOp,
) {
  const stack = [...get().undoStack, op].slice(-20); // last 20 actions (§5.0)
  set({ undoStack: stack });
}

/** Bump revision + timestamp, persist meta, schedule file save, snapshot backups. */
async function commit(
  set: (partial: Partial<StoreState>) => void,
  _get: () => StoreState,
  next: PortableData,
  bumpRevision = true,
) {
  const revision = bumpRevision ? next.revision + 1 : next.revision;
  const stamped: PortableData = {
    ...next,
    revision,
    lastModifiedISO: new Date().toISOString(),
    schemaVersion: SCHEMA_VERSION,
  };
  await setMeta('revision', stamped.revision);
  await setMeta('lastModifiedISO', stamped.lastModifiedISO);
  set({ data: stamped });
  writer?.schedule();
  commitsSinceBackup++;
  if (commitsSinceBackup >= 10) {
    commitsSinceBackup = 0;
    void pushBackup(stamped);
  }
}

/** Selector helper: entity counts for the current data. */
export function useEntityCounts(): Record<string, number> {
  const data = useStore((s) => s.data);
  return data ? entityCounts(data) : {};
}
