import { useEffect, useRef, useState } from 'react';
import { Button } from './ui';
import {
  addTime,
  createTimer,
  crossedWarning,
  formatMs,
  pause,
  remaining,
  resume,
  start,
  tick,
  TIMER_PRESETS_MS,
  type TimerState,
} from '../lib/timing';
import { sounds } from '../lib/sound';
import { useWakeLock } from '../lib/wakeLock';
import { setSetting, useSettings } from '../db/settings';

const presetLabel = (ms: number) => (ms < 60_000 ? `${ms / 1000} ث` : `${ms / 60_000} د`);

/** Discussion timer: presets, pause/resume, +30 s, beeps at 10 s and 0, keeps the screen on. */
export function Timer({ initialMs = 120_000, onDone }: { initialMs?: number; onDone?: () => void }) {
  const { soundOn } = useSettings();
  const [t, setT] = useState<TimerState>(() => createTimer(initialMs));
  const [now, setNow] = useState(() => Date.now());
  const prevRemaining = useRef(remaining(t, now));
  const soundRef = useRef(soundOn);
  const tRef = useRef(t);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    soundRef.current = soundOn;
    tRef.current = t;
    onDoneRef.current = onDone;
  });

  useWakeLock(t.status === 'running');

  useEffect(() => {
    if (t.status !== 'running') return;
    const id = setInterval(() => {
      const n = Date.now();
      setNow(n);
      const cur = tRef.current;
      const next = tick(cur, n);
      const r = remaining(next, n);
      if (soundRef.current && crossedWarning(prevRemaining.current, r)) sounds.warning();
      if (cur.status === 'running' && next.status === 'done') {
        if (soundRef.current) sounds.done();
        onDoneRef.current?.();
      }
      prevRemaining.current = r;
      tRef.current = next;
      setT(next);
    }, 200);
    return () => clearInterval(id);
  }, [t.status]);

  const r = remaining(t, now);
  const act = (f: (s: TimerState, n: number) => TimerState) => {
    const n = Date.now();
    setNow(n);
    const next = f(tRef.current, n);
    prevRemaining.current = remaining(next, n);
    tRef.current = next;
    setT(next);
  };

  return (
    <div className="flex flex-col items-center gap-4" data-testid="timer">
      {t.status === 'idle' && (
        <div className="flex flex-wrap justify-center gap-2">
          {TIMER_PRESETS_MS.map((ms) => (
            <button
              key={ms}
              type="button"
              aria-pressed={t.durationMs === ms}
              onClick={() => {
                setT(createTimer(ms));
                prevRemaining.current = ms;
              }}
              className={`min-h-11 rounded-full px-4 ${t.durationMs === ms ? 'bg-accent font-bold text-black' : 'bg-surface-2'}`}
            >
              {presetLabel(ms)}
            </button>
          ))}
        </div>
      )}
      <div
        dir="ltr"
        role="timer"
        className={`text-7xl font-bold tabular-nums ${r <= 10_000 && t.status !== 'idle' ? 'text-red-400' : ''}`}
      >
        {formatMs(r)}
      </div>
      <div className="flex w-full gap-2">
        {t.status === 'idle' && (
          <Button className="flex-1" onClick={() => act(start)}>
            ابدأ
          </Button>
        )}
        {t.status === 'running' && (
          <Button variant="secondary" className="flex-1" onClick={() => act(pause)}>
            إيقاف مؤقت
          </Button>
        )}
        {t.status === 'paused' && (
          <Button className="flex-1" onClick={() => act(resume)}>
            استئناف
          </Button>
        )}
        {t.status !== 'idle' && (
          <Button variant="secondary" onClick={() => act((s) => addTime(s, 30_000))}>
            +30 ث
          </Button>
        )}
        <Button
          variant="secondary"
          aria-label={soundOn ? 'كتم الصوت' : 'تشغيل الصوت'}
          onClick={() => void setSetting('soundOn', !soundOn)}
        >
          {soundOn ? '🔔' : '🔕'}
        </Button>
      </div>
      {t.status === 'done' && <p className="text-xl font-bold text-red-400">انتهى الوقت!</p>}
    </div>
  );
}
