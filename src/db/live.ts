import { useEffect, useState, useSyncExternalStore } from 'react';

/**
 * Minimal live-query replacement: every write through Dexie (see the DBCore middleware in dexie.ts)
 * bumps a version, and useDbQuery re-runs its loader. Chosen over dexie-react-hooks' useLiveQuery,
 * which stopped refreshing under rapid writes in WebKit (DECISIONS.md).
 */
let version = 0;
let scheduled = false;
const listeners = new Set<() => void>();

export function notifyDbChanged(): void {
  if (scheduled) return;
  scheduled = true;
  setTimeout(() => {
    scheduled = false;
    version++;
    for (const l of listeners) l();
  }, 0);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useDbVersion(): number {
  return useSyncExternalStore(subscribe, () => version);
}

/** Runs `load` now and after every database write (and when deps change). Undefined until first result. */
export function useDbQuery<T>(load: () => Promise<T>, deps: readonly unknown[]): T | undefined {
  const v = useDbVersion();
  const [state, setState] = useState<{ value: T } | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    load().then(
      (value) => !cancelled && setState({ value }),
      (err: unknown) => console.error('useDbQuery', err),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, ...deps]);
  return state?.value;
}
