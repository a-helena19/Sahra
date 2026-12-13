import { describe, expect, it } from 'vitest';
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
} from './timing';

describe('timer', () => {
  it('counts down from absolute end time', () => {
    const t = start(createTimer(60_000), 1000);
    expect(remaining(t, 31_000)).toBe(30_000);
  });
  it('pause freezes, resume continues', () => {
    let t = start(createTimer(60_000), 0);
    t = pause(t, 20_000);
    expect(remaining(t, 99_000)).toBe(40_000);
    t = resume(t, 100_000);
    expect(remaining(t, 110_000)).toBe(30_000);
  });
  it('+30 s while running, paused and done', () => {
    expect(remaining(addTime(start(createTimer(10_000), 0), 30_000), 0)).toBe(40_000);
    expect(remaining(addTime(pause(start(createTimer(10_000), 0), 5_000), 30_000), 0)).toBe(35_000);
    const done = tick(start(createTimer(1_000), 0), 2_000);
    expect(done.status).toBe('done');
    const more = addTime(done, 30_000);
    expect(more.status).toBe('paused');
    expect(remaining(more, 0)).toBe(30_000);
  });
  it('warning fires once when crossing 10 s', () => {
    expect(crossedWarning(10_500, 9_900)).toBe(true);
    expect(crossedWarning(9_900, 9_000)).toBe(false);
    expect(crossedWarning(10_500, 0)).toBe(false);
  });
  it('formats as m:ss', () => {
    expect(formatMs(300_000)).toBe('5:00');
    expect(formatMs(9_001)).toBe('0:10');
    expect(formatMs(0)).toBe('0:00');
  });
});
