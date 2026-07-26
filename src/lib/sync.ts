import { z } from 'zod';
import type { PortableData } from '@/types';
import { loadFileHandle, saveFileHandle } from './db';

/**
 * Sync: a single JSON file the user moves into OneDrive. Desktop gets true
 * auto-save via the File System Access API; iOS uses Export/Import. Every save
 * is stamped with revision + timestamp + deviceId so a backwards import is
 * caught and never silently overwrites newer data.
 */

// --- Validation ---
const portableSchema = z
  .object({
    schemaVersion: z.number().int(),
    lastModifiedISO: z.string(),
    revision: z.number().int().min(0),
    deviceId: z.string(),
    settings: z.object({ grossAnnualSalary: z.number().int() }).passthrough(),
    accounts: z.array(z.object({ id: z.string() }).passthrough()),
    months: z.array(z.object({ month: z.string() }).passthrough()),
  })
  .passthrough();

export function validate(raw: unknown): { ok: boolean; errors: string[] } {
  const r = portableSchema.safeParse(raw);
  return r.success ? { ok: true, errors: [] } : { ok: false, errors: r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
}

// --- Conflict detection ---
export interface ConflictReport {
  isConflict: boolean;
  reason: string;
  local: { revision: number; lastModifiedISO: string; deviceId: string };
  incoming: { revision: number; lastModifiedISO: string; deviceId: string };
}

export function checkConflict(local: PortableData | null, incoming: PortableData): ConflictReport {
  const inc = { revision: incoming.revision, lastModifiedISO: incoming.lastModifiedISO, deviceId: incoming.deviceId };
  if (!local) return { isConflict: false, reason: '', local: { revision: 0, lastModifiedISO: '', deviceId: '' }, incoming: inc };
  const loc = { revision: local.revision, lastModifiedISO: local.lastModifiedISO, deviceId: local.deviceId };
  const olderRev = incoming.revision < local.revision;
  const olderTime = new Date(incoming.lastModifiedISO).getTime() < new Date(local.lastModifiedISO).getTime();
  if (olderRev || olderTime) {
    return {
      isConflict: true,
      reason: olderRev && olderTime
        ? 'The file you are importing is older AND has a lower revision than the data on this device.'
        : olderRev
          ? 'The file you are importing has a lower revision than the data on this device.'
          : 'The file you are importing was last modified before the data on this device.',
      local: loc,
      incoming: inc,
    };
  }
  return { isConflict: false, reason: '', local: loc, incoming: inc };
}

export function serialise(data: PortableData): string {
  return JSON.stringify(data, null, 2);
}

// --- Plain download / upload (iOS path) ---
export function downloadJSON(data: PortableData): void {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const name = `finance-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.json`;
  const blob = new Blob([serialise(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// --- File System Access API (desktop auto-save) ---
type PermState = 'granted' | 'denied' | 'prompt';
interface FSHandle {
  queryPermission?(o: { mode: 'readwrite' }): Promise<PermState>;
  requestPermission?(o: { mode: 'readwrite' }): Promise<PermState>;
  createWritable(): Promise<{ write(d: string): Promise<void>; close(): Promise<void> }>;
  getFile(): Promise<File>;
}
declare global {
  interface Window {
    showSaveFilePicker?: (o?: unknown) => Promise<FSHandle>;
    showOpenFilePicker?: (o?: unknown) => Promise<FSHandle[]>;
  }
}

export function fsSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function';
}

const pickerOpts = {
  suggestedName: 'finance.json',
  types: [{ description: 'Finance data', accept: { 'application/json': ['.json'] } }],
};

export async function pickFileForSave(): Promise<boolean> {
  if (!window.showSaveFilePicker) return false;
  const handle = await window.showSaveFilePicker(pickerOpts);
  await saveFileHandle(handle);
  return true;
}

export async function pickFileForOpen(): Promise<string | null> {
  if (!window.showOpenFilePicker) return null;
  const [handle] = await window.showOpenFilePicker({ ...pickerOpts, multiple: false });
  if (!handle) return null;
  await saveFileHandle(handle);
  return (await handle.getFile()).text();
}

async function ensurePermission(handle: FSHandle, interactive: boolean): Promise<boolean> {
  if (handle.queryPermission && (await handle.queryPermission({ mode: 'readwrite' })) === 'granted') return true;
  if (interactive && handle.requestPermission) return (await handle.requestPermission({ mode: 'readwrite' })) === 'granted';
  return false;
}

export async function hasHandle(): Promise<boolean> {
  return !!(await loadFileHandle());
}

export async function writeToFile(data: PortableData, interactive = false): Promise<'saved' | 'nohandle' | 'denied'> {
  const handle = (await loadFileHandle()) as FSHandle | undefined;
  if (!handle) return 'nohandle';
  if (!(await ensurePermission(handle, interactive))) return 'denied';
  const w = await handle.createWritable();
  await w.write(serialise(data));
  await w.close();
  return 'saved';
}

/** Debounced auto-writer: schedule() on every mutation, writes at most every 2s. */
export function createAutoSaver(getData: () => PortableData, onStatus: (s: string) => void, delay = 2000) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let writing = false;
  async function flush() {
    if (writing) return;
    writing = true;
    onStatus('saving');
    const result = await writeToFile(getData(), false).catch(() => 'denied' as const);
    onStatus(result);
    writing = false;
  }
  return {
    schedule() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void flush(), delay);
    },
  };
}
