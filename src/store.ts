import { create } from 'zustand';
import type { Account, MonthEntry, PortableData, Settings } from '@/types';
import { SCHEMA_VERSION } from '@/types';
import { getMeta, loadData, saveData, setMeta, wipeData } from '@/lib/db';
import { buildSeed } from '@/lib/seed';
import {
  checkConflict,
  createAutoSaver,
  downloadJSON,
  fsSupported,
  hasHandle,
  pickFileForSave,
  validate,
  writeToFile,
  type ConflictReport,
} from '@/lib/sync';

type SaveStatus = 'idle' | 'saving' | 'saved' | 'denied' | 'nohandle';

export interface ImportResult {
  status: 'imported' | 'conflict' | 'invalid';
  report?: ConflictReport;
  errors?: string[];
  parsed?: PortableData;
}

interface State {
  loaded: boolean;
  data: PortableData | null;
  deviceId: string;
  saveStatus: SaveStatus;
  fsSupported: boolean;
  hasFileHandle: boolean;
  persistGranted: boolean | null;
  lastExportedISO: string | null;

  init(): Promise<void>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  upsertAccount(a: Account): Promise<void>;
  removeAccount(id: string): Promise<void>;
  upsertMonth(m: MonthEntry): Promise<void>;

  connectFile(): Promise<void>;
  exportNow(): void;
  markExported(): Promise<void>;
  importText(text: string): Promise<ImportResult>;
  applyImport(data: PortableData): Promise<void>;
  requestPersist(): Promise<void>;
  reseed(): Promise<void>;
  wipe(): Promise<void>;
}

let saver: ReturnType<typeof createAutoSaver> | null = null;

function getDeviceId(): string {
  let id = localStorage.getItem('fm-device-id');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('fm-device-id', id);
  }
  return id;
}

export const useStore = create<State>((set, get) => ({
  loaded: false,
  data: null,
  deviceId: '',
  saveStatus: 'idle',
  fsSupported: false,
  hasFileHandle: false,
  persistGranted: null,
  lastExportedISO: null,

  async init() {
    const deviceId = getDeviceId();
    let data = await loadData();
    if (!data) {
      data = buildSeed(deviceId);
      await saveData(data);
    } else if (!data.deviceId) {
      data.deviceId = deviceId;
    }
    saver = createAutoSaver(() => get().data!, (s) => set({ saveStatus: s as SaveStatus }));
    set({
      loaded: true,
      data,
      deviceId,
      fsSupported: fsSupported(),
      hasFileHandle: await hasHandle(),
      lastExportedISO: (await getMeta<string>('lastExportedISO')) ?? null,
    });
    void get().requestPersist();
  },

  async updateSettings(patch) {
    const data = get().data!;
    await commit(set, get, { ...data, settings: { ...data.settings, ...patch } });
  },

  async upsertAccount(a) {
    const data = get().data!;
    const exists = data.accounts.some((x) => x.id === a.id);
    const accounts = exists ? data.accounts.map((x) => (x.id === a.id ? a : x)) : [...data.accounts, a];
    await commit(set, get, { ...data, accounts });
  },

  async removeAccount(id) {
    const data = get().data!;
    await commit(set, get, { ...data, accounts: data.accounts.filter((a) => a.id !== id) });
  },

  async upsertMonth(m) {
    const data = get().data!;
    const exists = data.months.some((x) => x.month === m.month);
    const months = exists ? data.months.map((x) => (x.month === m.month ? m : x)) : [...data.months, m];
    await commit(set, get, { ...data, months });
  },

  async connectFile() {
    const ok = await pickFileForSave();
    if (!ok) return;
    await writeToFile(get().data!, true);
    set({ hasFileHandle: true, saveStatus: 'saved' });
  },

  exportNow() {
    downloadJSON(get().data!);
    void get().markExported();
  },

  async markExported() {
    const iso = new Date().toISOString();
    await setMeta('lastExportedISO', iso);
    set({ lastExportedISO: iso });
  },

  async importText(text) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { status: 'invalid', errors: ['That file is not valid JSON.'] };
    }
    const v = validate(parsed);
    if (!v.ok) return { status: 'invalid', errors: v.errors };
    const incoming = parsed as PortableData;
    const report = checkConflict(get().data, incoming);
    if (report.isConflict) return { status: 'conflict', report, parsed: incoming };
    await get().applyImport(incoming);
    return { status: 'imported', parsed: incoming };
  },

  async applyImport(data) {
    const merged = { ...data, deviceId: get().deviceId };
    await saveData(merged);
    set({ data: merged });
    saver?.schedule();
  },

  async requestPersist() {
    if (navigator.storage?.persist) {
      try {
        const granted = (await navigator.storage.persisted()) || (await navigator.storage.persist());
        set({ persistGranted: granted });
      } catch {
        set({ persistGranted: false });
      }
    } else set({ persistGranted: false });
  },

  async reseed() {
    const data = buildSeed(get().deviceId);
    await saveData(data);
    set({ data });
    saver?.schedule();
  },

  async wipe() {
    await wipeData();
    location.reload();
  },
}));

/** Stamp revision + timestamp, persist, and schedule the debounced file write. */
async function commit(set: (p: Partial<State>) => void, _get: () => State, next: PortableData) {
  const stamped: PortableData = {
    ...next,
    schemaVersion: SCHEMA_VERSION,
    revision: next.revision + 1,
    lastModifiedISO: new Date().toISOString(),
  };
  await saveData(stamped);
  set({ data: stamped });
  saver?.schedule();
}
