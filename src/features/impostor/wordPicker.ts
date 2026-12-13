import type { Word } from '../../data/words';
import { cryptoRng, shuffle, type Rng } from '../../lib/random';
import type { Difficulty } from './types';

const LEVEL: Record<Exclude<Difficulty, 'mixed'>, 1 | 2 | 3> = { easy: 1, medium: 2, hard: 3 };

export function matchesDifficulty(w: Word, d: Difficulty): boolean {
  return d === 'mixed' || w.difficulty === LEVEL[d];
}

/**
 * Least-recently-used pick (SPEC «خوارزمية عدم التكرار»):
 * 1. pool = words of the chosen categories at the chosen difficulty
 *    (if that is empty, all difficulties of those categories);
 * 2. never the same category twice in a row when several are chosen;
 * 3. sort by lastUsedAt (unused first, ties in random order);
 * 4. pick randomly among the oldest 20 % — but while unused words remain, only among those,
 *    so no word repeats before the whole pool has been played.
 */
export function pickWord(
  allWords: readonly Word[],
  opts: { categoryIds: readonly string[]; difficulty: Difficulty; lastCategoryId?: string | null },
  usage: ReadonlyMap<string, number>,
  rng: Rng = cryptoRng,
): Word {
  const inCats = allWords.filter((w) => opts.categoryIds.includes(w.categoryId));
  if (inCats.length === 0) throw new Error('pickWord: no words in the chosen categories');
  let pool = inCats.filter((w) => matchesDifficulty(w, opts.difficulty));
  if (pool.length === 0) pool = inCats;
  if (opts.categoryIds.length > 1 && opts.lastCategoryId) {
    const other = pool.filter((w) => w.categoryId !== opts.lastCategoryId);
    if (other.length > 0) pool = other;
  }
  const unused = pool.filter((w) => !usage.get(w.id));
  if (unused.length > 0) return unused[rng.int(unused.length)]!;
  const sorted = shuffle(pool, rng).sort((a, b) => usage.get(a.id)! - usage.get(b.id)!);
  const k = Math.max(1, Math.ceil(sorted.length * 0.2));
  return sorted[rng.int(k)]!;
}

/** Wrong answers for the impostor's guess: same category, closest difficulty first, random order. */
export function pickDistractors(
  word: Word,
  allWords: readonly Word[],
  count = 5,
  rng: Rng = cryptoRng,
): Word[] {
  const sameCat = allWords.filter((w) => w.categoryId === word.categoryId && w.id !== word.id);
  return shuffle(sameCat, rng)
    .sort((a, b) => Math.abs(a.difficulty - word.difficulty) - Math.abs(b.difficulty - word.difficulty))
    .slice(0, count);
}

/** Undercover mode: one related word from the same category. */
export function pickUndercoverWord(word: Word, allWords: readonly Word[], rng: Rng = cryptoRng): Word {
  const w = pickDistractors(word, allWords, 1, rng)[0];
  if (!w) throw new Error('pickUndercoverWord: category has only one word');
  return w;
}
