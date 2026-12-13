import { describe, expect, it } from 'vitest';
import { seededRng } from '../../lib/random';
import type { Word } from '../../data/words';
import { WORDS, CATEGORIES } from '../../data/words';
import { pickDistractors, pickUndercoverWord, pickWord } from './wordPicker';

const mk = (cat: string, n: number, diff: (i: number) => 1 | 2 | 3 = () => 1): Word[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `${cat}-${i}`,
    categoryId: cat,
    text: { ar: `${cat}${i}`, de: `${cat}${i}` },
    hints: [],
    difficulty: diff(i),
  }));

describe('pickWord (least recently used)', () => {
  it('500 rounds on a 50-word category: no repeat before the category is exhausted, then a gap of ≥ 40', () => {
    const words = mk('a', 50);
    const usage = new Map<string, number>();
    const rng = seededRng(11);
    const picks: string[] = [];
    for (let t = 1; t <= 500; t++) {
      const w = pickWord(words, { categoryIds: ['a'], difficulty: 'mixed' }, usage, rng);
      picks.push(w.id);
      usage.set(w.id, t);
    }
    expect(new Set(picks.slice(0, 50)).size).toBe(50);
    const last = new Map<string, number>();
    picks.forEach((id, t) => {
      if (last.has(id)) expect(t - last.get(id)!).toBeGreaterThanOrEqual(40);
      last.set(id, t);
    });
  });

  it('does not favour the first words of a file when nothing was used yet', () => {
    // (unused words are picked uniformly)
    const words = mk('a', 50);
    const firstTen = new Set(words.slice(0, 10).map((w) => w.id));
    const rng = seededRng(5);
    let hits = 0;
    for (let i = 0; i < 1000; i++)
      if (firstTen.has(pickWord(words, { categoryIds: ['a'], difficulty: 'mixed' }, new Map(), rng).id))
        hits++;
    expect(hits / 1000).toBeLessThan(0.3); // ~0.2 expected
  });

  it('respects difficulty, and falls back to all difficulties if none match', () => {
    const words = mk('a', 30, (i) => ((i % 3) + 1) as 1 | 2 | 3);
    for (let i = 0; i < 50; i++)
      expect(pickWord(words, { categoryIds: ['a'], difficulty: 'hard' }, new Map()).difficulty).toBe(3);
    const easyOnly = mk('b', 5);
    expect(pickWord(easyOnly, { categoryIds: ['b'], difficulty: 'hard' }, new Map()).categoryId).toBe('b');
  });

  it('never picks the same category twice in a row when several are chosen', () => {
    const words = [...mk('a', 10), ...mk('b', 10)];
    let last: string | null = null;
    for (let i = 0; i < 100; i++) {
      const w = pickWord(
        words,
        { categoryIds: ['a', 'b'], difficulty: 'mixed', lastCategoryId: last },
        new Map(),
      );
      if (last) expect(w.categoryId).not.toBe(last);
      last = w.categoryId;
    }
  });

  it('only picks from chosen categories', () => {
    const words = [...mk('a', 10), ...mk('b', 10)];
    for (let i = 0; i < 50; i++)
      expect(pickWord(words, { categoryIds: ['b'], difficulty: 'mixed' }, new Map()).categoryId).toBe('b');
  });
});

describe('pickDistractors', () => {
  it('returns 5 different words of the same category, never the answer', () => {
    for (const cat of CATEGORIES) {
      const word = WORDS.find((w) => w.categoryId === cat.id)!;
      const d = pickDistractors(word, WORDS);
      expect(d).toHaveLength(5);
      expect(new Set(d.map((w) => w.id)).size).toBe(5);
      expect(d.every((w) => w.categoryId === cat.id && w.id !== word.id)).toBe(true);
    }
  });
  it('prefers the same difficulty', () => {
    const words = mk('a', 30, (i) => (i < 10 ? 1 : 3));
    const d = pickDistractors(words[0]!, words);
    expect(d.every((w) => w.difficulty === 1)).toBe(true);
  });
  it('undercover word is a different word of the same category', () => {
    const w = WORDS[0]!;
    const u = pickUndercoverWord(w, WORDS);
    expect(u.categoryId).toBe(w.categoryId);
    expect(u.id).not.toBe(w.id);
  });
});
