import type { CategoryFile } from '../schema';
import order from './categories.json';

/** Static word bank, bundled with the app (precached for offline use). */
export interface Category {
  id: string;
  name: { ar: string; de: string };
  icon: string;
}
export interface Word {
  id: string;
  categoryId: string;
  text: { ar: string; de: string; arAlt?: string };
  hints: { level: 1 | 2; text: { ar: string; de: string } }[];
  difficulty: 1 | 2 | 3;
}

const modules = import.meta.glob<CategoryFile>('./*.json', { eager: true, import: 'default' });

const files = (order as string[]).map((id) => {
  const f = modules[`./${id}.json`];
  if (!f) throw new Error(`word bank: missing ${id}.json`);
  return f;
});

export const CATEGORIES: Category[] = files.map((f) => f.category);
export const WORDS: Word[] = files.flatMap((f) => f.words.map((w) => ({ ...w, categoryId: f.category.id })));

const byId = new Map(WORDS.map((w) => [w.id, w]));
const catById = new Map(CATEGORIES.map((c) => [c.id, c]));

export function wordById(id: string): Word {
  const w = byId.get(id);
  if (!w) throw new Error(`unknown word ${id}`);
  return w;
}
export function categoryById(id: string): Category {
  const c = catById.get(id);
  if (!c) throw new Error(`unknown category ${id}`);
  return c;
}

/** Saved category ids that still exist; all categories the first time. */
export function initialCategories(saved: string[] | undefined): string[] {
  if (!saved) return CATEGORIES.map((c) => c.id);
  return saved.filter((id) => catById.has(id));
}
