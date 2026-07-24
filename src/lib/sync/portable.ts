import type { EntityCollectionKey, PortableData } from '@/types';
import { ENTITY_STORES } from '@/lib/db/database';

/** Serialise / entity-count helpers for the portable JSON file (§2). */

export function entityCounts(data: PortableData): Record<string, number> {
  const counts: Record<string, number> = { settings: 1 };
  for (const store of ENTITY_STORES) {
    counts[store] = (data[store as EntityCollectionKey] as unknown[])?.length ?? 0;
  }
  return counts;
}

export function serialise(data: PortableData): string {
  return JSON.stringify(data, null, 2);
}

export function estimateSizeMB(json: string): number {
  return new Blob([json]).size / (1024 * 1024);
}

/** Trigger a browser download of a JSON string (iOS Safari path, §2). */
export function downloadJSON(filename: string, json: string): void {
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function timestampedFilename(prefix = 'finance'): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${prefix}-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.json`;
}
