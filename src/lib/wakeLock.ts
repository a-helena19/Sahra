import { useEffect } from 'react';

type Sentinel = { release(): Promise<void>; released?: boolean };
type WakeLockApi = { request(type: 'screen'): Promise<Sentinel> };

/** Keeps the screen on while `active` (Screen Wake Lock API, iOS 16.4+). No-op where unsupported. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    const api = (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock;
    if (!active || !api) return;
    let sentinel: Sentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        if (document.visibilityState !== 'visible') return;
        const s = await api.request('screen');
        if (cancelled) void s.release();
        else sentinel = s;
      } catch {
        /* denied or unsupported: ignore */
      }
    };
    // The lock is dropped when the page is hidden; take it again on return.
    const onVis = () => void acquire();
    void acquire();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      void sentinel?.release();
    };
  }, [active]);
}
