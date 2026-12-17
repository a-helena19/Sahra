import { describe, expect, it } from 'vitest';
import {
  blockedTerm,
  checkCategories,
  checkSurvey,
  MIN_SURVEY_QUESTIONS,
  normalizeAr,
} from './content-rules';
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

  it('sees through the Arabic article', () => {
    expect(blockedTerm({ ar: 'شربوا البيرة', de: 'x' })).toBe('بيرة');
    expect(blockedTerm({ ar: 'والخمر', de: 'x' })).toBe('خمر');
    expect(blockedTerm({ ar: 'الحليب', de: 'x' })).toBeNull();
  });
});

describe('checkSurvey', () => {
  const q = (i: number, answers = [40, 30, 20, 10]) => ({
    id: `feud-${String(i).padStart(3, '0')}`,
    q: { ar: `سؤال ${i}`, de: `Frage ${i}` },
    answers: answers.map((points, j) => ({ text: { ar: `جواب${j}`, de: `Antwort${j}` }, points })),
  });
  const many = (n: number) => Array.from({ length: n }, (_, i) => q(i + 1));

  it('accepts a valid set', () => {
    expect(checkSurvey('f', many(MIN_SURVEY_QUESTIONS))).toEqual([]);
  });

  it('needs enough questions', () => {
    expect(checkSurvey('f', many(3)).map((i) => i.message)).toEqual([expect.stringMatching(/only 3/)]);
  });

  it('rejects unsorted answers, more than 100 people and repeats', () => {
    const bad = [
      q(1, [10, 40, 20, 5]),
      q(2, [60, 30, 10, 5]),
      { ...q(3), answers: [...q(3).answers.slice(0, 3), q(3).answers[0]!] },
      { ...q(4), q: q(1).q },
      { ...q(5), q: { ar: 'سؤال عن البيرة', de: 'Frage' } },
    ];
    const msgs = checkSurvey('f', [
      ...bad,
      ...many(MIN_SURVEY_QUESTIONS).map((x, i) => ({
        ...x,
        id: `feud-${500 + i}`,
        q: { ar: `س${i}`, de: `F${i}` },
      })),
    ]).map((i) => i.message);
    expect(msgs.some((m) => m.includes('feud-001') && m.includes('more points'))).toBe(true);
    expect(msgs.some((m) => m.includes('feud-002') && m.includes('105 people'))).toBe(true);
    expect(msgs.some((m) => m.includes('feud-003') && m.includes('twice'))).toBe(true);
    expect(msgs.some((m) => m.includes('feud-004') && m.includes('same question'))).toBe(true);
    expect(msgs.some((m) => m.includes('feud-005') && m.includes('blocked'))).toBe(true);
  });
});
