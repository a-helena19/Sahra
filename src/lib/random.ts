/**
 * All randomness in the app goes through an Rng.
 * Production uses crypto.getRandomValues; tests can inject a seeded Rng.
 */
export interface Rng {
  /** Uniform integer in [0, maxExclusive). */
  int(maxExclusive: number): number;
}

const UINT32_RANGE = 0x1_0000_0000;

/** Cryptographically secure, unbiased (rejection sampling) RNG. */
export const cryptoRng: Rng = {
  int(maxExclusive) {
    assertRange(maxExclusive);
    if (maxExclusive === 1) return 0;
    const limit = UINT32_RANGE - (UINT32_RANGE % maxExclusive);
    const buf = new Uint32Array(1);
    for (;;) {
      crypto.getRandomValues(buf);
      const v = buf[0]!;
      if (v < limit) return v % maxExclusive;
    }
  },
};

/** Deterministic RNG (mulberry32) — for tests only. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return {
    int(maxExclusive) {
      assertRange(maxExclusive);
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      const r = ((t ^ (t >>> 14)) >>> 0) / UINT32_RANGE;
      return Math.floor(r * maxExclusive);
    },
  };
}

function assertRange(n: number): void {
  if (!Number.isInteger(n) || n < 1 || n > UINT32_RANGE) {
    throw new RangeError(`maxExclusive must be an integer in [1, 2^32], got ${n}`);
  }
}

/** Fisher–Yates shuffle. Returns a new array; input is not mutated. */
export function shuffle<T>(items: readonly T[], rng: Rng = cryptoRng): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Pick one element uniformly. Throws on empty input. */
export function pickOne<T>(items: readonly T[], rng: Rng = cryptoRng): T {
  if (items.length === 0) throw new Error('pickOne: empty list');
  return items[rng.int(items.length)]!;
}

/** Pick k distinct elements uniformly (order random). */
export function sample<T>(items: readonly T[], k: number, rng: Rng = cryptoRng): T[] {
  if (k < 0 || k > items.length) throw new RangeError(`sample: k=${k} out of range`);
  return shuffle(items, rng).slice(0, k);
}

/** Random id (not security sensitive, but uses the same source). */
export function randomId(rng: Rng = cryptoRng): string {
  const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz';
  let s = '';
  for (let i = 0; i < 12; i++) s += alphabet[rng.int(alphabet.length)];
  return s;
}
