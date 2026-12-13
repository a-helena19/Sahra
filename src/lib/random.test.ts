import { describe, expect, it } from 'vitest';
import { cryptoRng, pickOne, randomId, sample, seededRng, shuffle } from './random';

describe('cryptoRng', () => {
  it('stays within range', () => {
    for (let i = 0; i < 2000; i++) {
      const v = cryptoRng.int(7);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(7);
      expect(Number.isInteger(v)).toBe(true);
    }
  });
  it('rejects invalid bounds', () => {
    expect(() => cryptoRng.int(0)).toThrow(RangeError);
    expect(() => cryptoRng.int(1.5)).toThrow(RangeError);
  });
  it('is roughly uniform', () => {
    const counts = new Array<number>(5).fill(0);
    const N = 50_000;
    for (let i = 0; i < N; i++) counts[cryptoRng.int(5)]!++;
    for (const c of counts) expect(Math.abs(c / N - 0.2)).toBeLessThan(0.015);
  });
});

describe('shuffle (Fisher–Yates)', () => {
  it('is a permutation and does not mutate input', () => {
    const input = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8]);
    const out = shuffle(input);
    expect(out).toHaveLength(input.length);
    expect([...out].sort()).toEqual([...input].sort());
  });
  it('puts every element in every position with equal probability', () => {
    const n = 4;
    const N = 40_000;
    const pos = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const base = [0, 1, 2, 3];
    for (let i = 0; i < N; i++) {
      shuffle(base).forEach((v, idx) => pos[v]![idx]!++);
    }
    for (const row of pos) for (const c of row) expect(Math.abs(c / N - 1 / n)).toBeLessThan(0.02);
  });
  it('is deterministic with a seeded rng', () => {
    expect(shuffle([1, 2, 3, 4, 5], seededRng(42))).toEqual(shuffle([1, 2, 3, 4, 5], seededRng(42)));
  });
});

describe('helpers', () => {
  it('pickOne throws on empty', () => expect(() => pickOne([])).toThrow());
  it('sample returns k distinct items', () => {
    const s = sample([1, 2, 3, 4, 5, 6], 3);
    expect(new Set(s).size).toBe(3);
  });
  it('randomId has 12 chars', () => expect(randomId()).toMatch(/^[0-9a-z]{12}$/));
});
