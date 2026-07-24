import type { PortableData } from '@/types';
import { entityCounts } from './portable';

/**
 * Conflict safety (§2). Never silently overwrite newer data. Compare incoming
 * against local by revision and timestamp; if the incoming file is older or has
 * a lower revision, block behind an explicit confirmation showing both sides.
 */

export type ConflictVerdict = 'safe' | 'conflict';

export interface DiffRow {
  entity: string;
  local: number;
  incoming: number;
  delta: number;
}

export interface ConflictReport {
  verdict: ConflictVerdict;
  reason: string;
  local: { revision: number; lastModifiedISO: string; deviceId: string };
  incoming: { revision: number; lastModifiedISO: string; deviceId: string };
  sameDevice: boolean;
  diff: DiffRow[];
}

export function compareForConflict(
  local: PortableData | null,
  incoming: PortableData,
): ConflictReport {
  const incomingMeta = {
    revision: incoming.revision,
    lastModifiedISO: incoming.lastModifiedISO,
    deviceId: incoming.deviceId,
  };
  if (!local) {
    return {
      verdict: 'safe',
      reason: 'No local data yet — safe to import.',
      local: { revision: 0, lastModifiedISO: '', deviceId: '' },
      incoming: incomingMeta,
      sameDevice: false,
      diff: buildDiff(null, incoming),
    };
  }
  const localMeta = {
    revision: local.revision,
    lastModifiedISO: local.lastModifiedISO,
    deviceId: local.deviceId,
  };

  const revisionOlder = incoming.revision < local.revision;
  const timeOlder =
    new Date(incoming.lastModifiedISO).getTime() < new Date(local.lastModifiedISO).getTime();

  let verdict: ConflictVerdict = 'safe';
  let reason = 'Incoming file is newer or equal — safe to import.';
  if (revisionOlder && timeOlder) {
    verdict = 'conflict';
    reason = 'Incoming file has a LOWER revision AND an OLDER timestamp than your local data.';
  } else if (revisionOlder) {
    verdict = 'conflict';
    reason = 'Incoming file has a lower revision number than your local data.';
  } else if (timeOlder) {
    verdict = 'conflict';
    reason = 'Incoming file was last modified before your local data.';
  }

  return {
    verdict,
    reason,
    local: localMeta,
    incoming: incomingMeta,
    sameDevice: local.deviceId === incoming.deviceId,
    diff: buildDiff(local, incoming),
  };
}

function buildDiff(local: PortableData | null, incoming: PortableData): DiffRow[] {
  const localCounts = local ? entityCounts(local) : {};
  const incomingCounts = entityCounts(incoming);
  const keys = new Set([...Object.keys(localCounts), ...Object.keys(incomingCounts)]);
  return [...keys]
    .map((entity) => {
      const l = localCounts[entity] ?? 0;
      const i = incomingCounts[entity] ?? 0;
      return { entity, local: l, incoming: i, delta: i - l };
    })
    .sort((a, b) => a.entity.localeCompare(b.entity));
}
