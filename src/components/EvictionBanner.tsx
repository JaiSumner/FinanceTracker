import { useEffect, useState } from 'react';
import { useStore } from '@/store/useStore';
import { daysSince } from '@/lib/format';

/**
 * iOS data-eviction guard (§2). Safari evicts IndexedDB for non-installed sites
 * after ~7 days of inactivity. If storage isn't persisted, or we're in Safari
 * rather than an installed PWA, show a recurring dismissible banner nudging the
 * user to install to the Home Screen and export a backup.
 */
export function EvictionBanner() {
  const { persistGranted, lastExportedISO, requestPersist } = useStore();
  const [dismissedAt, setDismissedAt] = useState<number>(() => Number(sessionStorage.getItem('evict-dismiss') ?? 0));

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true);

  const exportedDays = daysSince(lastExportedISO);
  const atRisk = persistGranted === false || !isStandalone;
  const staleExport = exportedDays === null || exportedDays >= 7;

  // Re-surface every session even if dismissed earlier.
  const recentlyDismissed = Date.now() - dismissedAt < 1000 * 60 * 30; // 30 min

  useEffect(() => {
    if (persistGranted === null) void requestPersist();
  }, [persistGranted, requestPersist]);

  if (!atRisk && !staleExport) return null;
  if (recentlyDismissed) return null;

  return (
    <div className="px-3 sm:px-5">
      <div className="max-w-6xl mx-auto my-2 rounded-xl p-3 text-sm flex items-start gap-3"
        style={{ background: 'rgba(245,165,36,0.1)', border: '1px solid rgba(245,165,36,0.35)' }}>
        <span className="text-discretionary text-lg leading-none">!</span>
        <div className="flex-1">
          <p className="font-medium text-current">
            {atRisk ? 'Protect your data from being evicted' : 'Time for a backup'}
          </p>
          <p className="text-dim mt-0.5">
            {atRisk && !isStandalone && 'Safari can delete this app’s data after ~7 days of inactivity. Add it to your Home Screen (Share → Add to Home Screen). '}
            {persistGranted === false && 'Persistent storage was not granted. '}
            {staleExport && `Your last export was ${exportedDays === null ? 'never' : `${exportedDays} days ago`} — export a JSON backup to OneDrive.`}
          </p>
        </div>
        <button
          className="text-faint text-lg leading-none"
          aria-label="Dismiss"
          onClick={() => {
            const now = Date.now();
            sessionStorage.setItem('evict-dismiss', String(now));
            setDismissedAt(now);
          }}
        >
          ×
        </button>
      </div>
    </div>
  );
}
