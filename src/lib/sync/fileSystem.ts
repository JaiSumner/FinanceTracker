/**
 * Desktop auto-save via the File System Access API (§2).
 *
 * The user picks finance.json inside their OneDrive-synced folder ONCE; we keep
 * the FileSystemFileHandle in IndexedDB. Thereafter every mutation auto-writes
 * the file, debounced to ≤2 seconds. Permission is re-requested gracefully if
 * the handle has gone stale on a later page load.
 */
import { loadFileHandle, saveFileHandle, clearFileHandle } from '@/lib/db/database';

// Minimal typings — the DOM lib doesn't always include these.
type PermissionState = 'granted' | 'denied' | 'prompt';
interface FSFileHandle {
  name: string;
  queryPermission?(opts: { mode: 'read' | 'readwrite' }): Promise<PermissionState>;
  requestPermission?(opts: { mode: 'read' | 'readwrite' }): Promise<PermissionState>;
  createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }>;
  getFile(): Promise<File>;
}
declare global {
  interface Window {
    showSaveFilePicker?: (opts?: unknown) => Promise<FSFileHandle>;
    showOpenFilePicker?: (opts?: unknown) => Promise<FSFileHandle[]>;
  }
}

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function';
}

const jsonPickerOpts = {
  suggestedName: 'finance.json',
  types: [{ description: 'Finance data', accept: { 'application/json': ['.json'] } }],
};

/** Let the user create/choose finance.json and persist the handle. */
export async function pickFinanceFileForSave(): Promise<FSFileHandle | null> {
  if (!window.showSaveFilePicker) return null;
  const handle = await window.showSaveFilePicker(jsonPickerOpts);
  await saveFileHandle(handle);
  return handle;
}

export async function pickFinanceFileForOpen(): Promise<FSFileHandle | null> {
  if (!window.showOpenFilePicker) return null;
  const [handle] = await window.showOpenFilePicker({ ...jsonPickerOpts, multiple: false });
  if (handle) await saveFileHandle(handle);
  return handle ?? null;
}

export async function getStoredHandle(): Promise<FSFileHandle | null> {
  return ((await loadFileHandle()) as FSFileHandle) ?? null;
}

export async function forgetHandle(): Promise<void> {
  await clearFileHandle();
}

/** Verify (and if needed re-request) read/write permission on the handle. */
export async function ensurePermission(
  handle: FSFileHandle,
  interactive: boolean,
): Promise<boolean> {
  const opts = { mode: 'readwrite' as const };
  if (handle.queryPermission) {
    const state = await handle.queryPermission(opts);
    if (state === 'granted') return true;
    if (!interactive) return false;
  }
  if (interactive && handle.requestPermission) {
    return (await handle.requestPermission(opts)) === 'granted';
  }
  return false;
}

export async function writeHandle(handle: FSFileHandle, contents: string): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(contents);
  await writable.close();
}

export async function readHandle(handle: FSFileHandle): Promise<string> {
  const file = await handle.getFile();
  return file.text();
}

/**
 * Debounced auto-writer. `schedule()` is called on every mutation; the actual
 * write happens at most once per `delayMs` (default 2000, per §2).
 */
export function createDebouncedWriter(
  getContents: () => Promise<string> | string,
  onStatus?: (s: 'saving' | 'saved' | 'error' | 'nohandle', detail?: string) => void,
  delayMs = 2000,
) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let writing = false;
  let pending = false;

  async function flush() {
    const handle = await getStoredHandle();
    if (!handle) {
      onStatus?.('nohandle');
      return;
    }
    if (writing) {
      pending = true;
      return;
    }
    writing = true;
    onStatus?.('saving');
    try {
      const granted = await ensurePermission(handle, false);
      if (!granted) {
        onStatus?.('error', 'Permission needed — click to reconnect the file.');
        return;
      }
      await writeHandle(handle, await getContents());
      onStatus?.('saved');
    } catch (e) {
      onStatus?.('error', e instanceof Error ? e.message : String(e));
    } finally {
      writing = false;
      if (pending) {
        pending = false;
        void flush();
      }
    }
  }

  return {
    schedule() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void flush(), delayMs);
    },
    async flushNow() {
      if (timer) clearTimeout(timer);
      await flush();
    },
  };
}
