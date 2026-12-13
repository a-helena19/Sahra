import { describe, expect, it } from 'vitest';
import { blockedTerm, checkCategories, normalizeAr } from './content-rules';
import type { CategoryFile } from '../src/data/schema';

function makeCat(
  id: string,
  n: number,
  mut?: (i: number) => Partial<CategoryFile['words'][number]>,
): CategoryFile {
  return {
    category: { id, name: { ar: 'فئة', de: 'Kategorie' }, icon: 'x' },
    words: Array.from({ length: n }, (_, i) => ({
      id: `${id}-${String(i + 1).padStart(3, '0')}`,
      text: { ar: `كلمة${id}${i}`, de: `Wort${id}${i}` },
      hints: [
        { level: 1 as const, text: { ar: 'تلميح', de: 'Hinweis' } },
        { level: 2 as const, text: { ar: 'اشارة', de: 'Spur' } },
      ],
      difficulty: 1 as const,
      ...mut?.(i),
    })),
  };
}

describe('normalizeAr', () => {
  it('unifies hamza forms and strips tashkeel', () => {
    expect(normalizeAr('أَرْنَب')).toBe(normalizeAr('ارنب'));
    expect(normalizeAr('مدرسة')).toBe(normalizeAr('مدرسه'));
    expect(normalizeAr('مستشفى')).toBe(normalizeAr('مستشفي'));
  });
});

describe('checkCategories', () => {
  it('accepts a valid category', () => {
    expect(checkCategories([{ file: 'a', data: makeCat('a', 50) }])).toEqual([]);
  });
  it('requires 50 words', () => {
    expect(checkCategories([{ file: 'a', data: makeCat('a', 49) }])[0]?.message).toMatch(/49 words/);
  });
  it('finds duplicates across categories after normalisation', () => {
    const a = makeCat('a', 50, (i) => (i === 0 ? { text: { ar: 'أرنب', de: 'Hase' } } : {}));
    const b = makeCat('b', 50, (i) => (i === 0 ? { text: { ar: 'ارنب', de: 'Kaninchen' } } : {}));
    const issues = checkCategories([
      { file: 'a', data: a },
      { file: 'b', data: b },
    ]);
    expect(issues.some((x) => /Arabic word duplicated/.test(x.message))).toBe(true);
  });
  it('rejects hints that contain the word', () => {
    const a = makeCat('a', 50, (i) =>
      i === 0
        ? {
            text: { ar: 'قهوة', de: 'Kaffee' },
            hints: [
              { level: 1, text: { ar: 'صباح', de: 'Kaffeetasse' } },
              { level: 2, text: { ar: 'فنجان', de: 'Tasse' } },
            ],
          }
        : {},
    );
    expect(checkCategories([{ file: 'a', data: a }]).some((x) => /German hint/.test(x.message))).toBe(true);
  });
  it('requires both hint levels and no article', () => {
    const a = makeCat('a', 50, (i) =>
      i === 0
        ? {
            text: { ar: 'قط', de: 'die Katze' },
            hints: [
              { level: 1, text: { ar: 'بيت', de: 'Haus' } },
              { level: 1, text: { ar: 'حليب', de: 'Milch' } },
            ],
          }
        : {},
    );
    const msgs = checkCategories([{ file: 'a', data: a }]).map((x) => x.message);
    expect(msgs.some((m) => /level-1 and a level-2/.test(m))).toBe(true);
    expect(msgs.some((m) => /article/.test(m))).toBe(true);
  });
});

describe('blockedTerm', () => {
  it('matches whole words only', () => {
    expect(blockedTerm({ ar: 'قهوة', de: 'Wein' })).toBe('wein');
    expect(blockedTerm({ ar: 'بكاء', de: 'weinen' })).toBeNull();
  });
});
