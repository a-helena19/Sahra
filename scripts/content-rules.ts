import type { CategoryFile, SurveyQuestion } from '../src/data/schema';

export const MIN_WORDS_PER_CATEGORY = 50;

/** Normalise Arabic for duplicate detection: strip tashkeel/tatweel, unify hamza/alef/ya/ta-marbuta. */
export function normalizeAr(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[ً-ٰٟۖ-ۭـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/[ئى]/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ء/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeDe(s: string): string {
  return s.normalize('NFC').toLocaleLowerCase('de-DE').replace(/ß/g, 'ss').replace(/\s+/g, ' ').trim();
}

/** Small family-friendliness guard (alcohol, etc.). Whole-word match only. */
const BLOCKLIST_AR = ['خمر', 'بيرة', 'نبيذ', 'ويسكي', 'فودكا', 'كحول', 'سكران'];
const BLOCKLIST_DE = ['bier', 'wein', 'alkohol', 'schnaps', 'wodka', 'whisky', 'betrunken', 'sekt'];

export function blockedTerm(text: { ar: string; de: string }): string | null {
  // also without the article ال / وال / بال (e.g. «البيرة»)
  const arTokens = normalizeAr(text.ar)
    .split(/[\s،,./-]+/)
    .flatMap((t) => [t, t.replace(/^(?:و|ب|ف|ل)?ال/, '')]);
  for (const b of BLOCKLIST_AR) if (arTokens.includes(normalizeAr(b))) return b;
  const deTokens = normalizeDe(text.de).split(/[\s,./-]+/);
  for (const b of BLOCKLIST_DE) if (deTokens.includes(b)) return b;
  return null;
}

export interface Issue {
  file: string;
  message: string;
}

/** Cross-file rules that Zod alone cannot express. Input must already be schema-valid. */
export function checkCategories(files: { file: string; data: CategoryFile }[]): Issue[] {
  const issues: Issue[] = [];
  const ids = new Map<string, string>();
  const arWords = new Map<string, string>();
  const deWords = new Map<string, string>();

  for (const { file, data } of files) {
    const add = (message: string) => issues.push({ file, message });
    const catId = data.category.id;

    if (ids.has(catId)) add(`duplicate category id "${catId}" (also in ${ids.get(catId)})`);
    ids.set(catId, file);

    if (data.words.length < MIN_WORDS_PER_CATEGORY) {
      add(`only ${data.words.length} words, need at least ${MIN_WORDS_PER_CATEGORY}`);
    }

    for (const w of data.words) {
      const where = `${w.id} (${w.text.ar} / ${w.text.de})`;
      if (!w.id.startsWith(`${catId}-`)) add(`${where}: id must start with "${catId}-"`);
      if (ids.has(w.id)) add(`${where}: duplicate id (also in ${ids.get(w.id)})`);
      ids.set(w.id, file);

      const ar = normalizeAr(w.text.ar);
      const de = normalizeDe(w.text.de);
      if (arWords.has(ar)) add(`${where}: Arabic word duplicated (also ${arWords.get(ar)})`);
      else arWords.set(ar, `${w.id}`);
      if (deWords.has(de)) add(`${where}: German word duplicated (also ${deWords.get(de)})`);
      else deWords.set(de, `${w.id}`);

      const levels = new Set(w.hints.map((h) => h.level));
      if (!levels.has(1) || !levels.has(2)) add(`${where}: needs a level-1 and a level-2 hint`);

      for (const h of w.hints) {
        const har = normalizeAr(h.text.ar);
        const hde = normalizeDe(h.text.de);
        if (har === ar || har.includes(ar) || ar.includes(har)) {
          add(`${where}: Arabic hint "${h.text.ar}" equals/contains the word`);
        }
        if (hde === de || hde.includes(de) || de.includes(hde)) {
          add(`${where}: German hint "${h.text.de}" equals/contains the word`);
        }
        const bad = blockedTerm(h.text);
        if (bad) add(`${where}: hint uses blocked term "${bad}"`);
      }

      if (/^(der|die|das)\s/i.test(w.text.de)) add(`${where}: German word must not include an article`);
      if (!/^[\p{Lu}\d]/u.test(w.text.de)) add(`${where}: German word should start with a capital letter`);

      const bad = blockedTerm(w.text);
      if (bad) add(`${where}: blocked term "${bad}"`);
    }
  }
  return issues;
}

export function checkUniqueIds(file: string, items: { id: string }[]): Issue[] {
  const seen = new Set<string>();
  const issues: Issue[] = [];
  for (const it of items) {
    if (seen.has(it.id)) issues.push({ file, message: `duplicate id "${it.id}"` });
    seen.add(it.id);
  }
  return issues;
}

export const MIN_SURVEY_QUESTIONS = 150;

/** «تحدّي الاستطلاع» rules beyond the schema: ranked answers, a share of 100 people, no repeats. */
export function checkSurvey(file: string, questions: SurveyQuestion[]): Issue[] {
  const issues: Issue[] = [];
  const add = (message: string) => issues.push({ file, message });
  if (questions.length < MIN_SURVEY_QUESTIONS) {
    add(`only ${questions.length} survey questions, need at least ${MIN_SURVEY_QUESTIONS}`);
  }
  issues.push(...checkUniqueIds(file, questions));
  const seenQ = new Map<string, string>();
  for (const q of questions) {
    const where = `${q.id} (${q.q.ar})`;
    const nq = normalizeAr(q.q.ar);
    if (seenQ.has(nq)) add(`${where}: same question as ${seenQ.get(nq)}`);
    seenQ.set(nq, q.id);
    const bq = blockedTerm(q.q);
    if (bq) add(`${where}: blocked term "${bq}"`);
    const sum = q.answers.reduce((n, a) => n + a.points, 0);
    if (sum > 100) add(`${where}: answers add up to ${sum} people, more than 100`);
    const ar = new Set<string>();
    const de = new Set<string>();
    q.answers.forEach((a, i) => {
      const prev = q.answers[i - 1];
      if (prev && a.points > prev.points) add(`${where}: answer ${i + 1} has more points than answer ${i}`);
      const na = normalizeAr(a.text.ar);
      const nd = normalizeDe(a.text.de);
      if (ar.has(na)) add(`${where}: Arabic answer "${a.text.ar}" twice`);
      if (de.has(nd)) add(`${where}: German answer "${a.text.de}" twice`);
      ar.add(na);
      de.add(nd);
      const b = blockedTerm(a.text);
      if (b) add(`${where}: answer uses blocked term "${b}"`);
    });
  }
  return issues;
}
