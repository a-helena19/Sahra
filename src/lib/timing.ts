/** Countdown timer as pure state. Uses absolute end time so it survives the app being backgrounded. */
export interface TimerState {
  durationMs: number;
  status: 'idle' | 'running' | 'paused' | 'done';
  /** Set while running. */
  endsAt: number | null;
  /** Authoritative while idle/paused. */
  remainingMs: number;
}

export const TIMER_PRESETS_MS = [30_000, 60_000, 120_000, 180_000, 300_000] as const;
export const WARN_AT_MS = 10_000;

export function createTimer(durationMs: number): TimerState {
  return { durationMs, status: 'idle', endsAt: null, remainingMs: durationMs };
}

export function remaining(t: TimerState, now: number): number {
  if (t.status === 'running' && t.endsAt !== null) return Math.max(0, t.endsAt - now);
  return t.status === 'done' ? 0 : t.remainingMs;
}

export function start(t: TimerState, now: number): TimerState {
  if (t.status === 'running' || t.status === 'done') return t;
  return { ...t, status: 'running', endsAt: now + t.remainingMs };
}

export const resume = start;

export function pause(t: TimerState, now: number): TimerState {
  if (t.status !== 'running') return t;
  return { ...t, status: 'paused', endsAt: null, remainingMs: remaining(t, now) };
}

/** +30 s etc. Works in any state; a finished timer becomes paused with the added time. */
export function addTime(t: TimerState, ms: number): TimerState {
  if (t.status === 'running') return { ...t, endsAt: t.endsAt! + ms };
  if (t.status === 'done') return { ...t, status: 'paused', endsAt: null, remainingMs: ms };
  return { ...t, remainingMs: t.remainingMs + ms };
}

/** Call on every tick; flips to done at 0. */
export function tick(t: TimerState, now: number): TimerState {
  if (t.status === 'running' && remaining(t, now) === 0) {
    return { ...t, status: 'done', endsAt: null, remainingMs: 0 };
  }
  return t;
}

/** Did we cross the warning threshold between two remaining values? */
export function crossedWarning(prevMs: number, nextMs: number): boolean {
  return prevMs > WARN_AT_MS && nextMs <= WARN_AT_MS && nextMs > 0;
}

export function formatMs(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
