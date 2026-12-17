import type { SurveyQuestion } from '../schema';
import data from './questions.json';

/** «تحدّي الاستطلاع» questions, bundled (precached for offline use). */
export const QUESTIONS = data as SurveyQuestion[];
const byId = new Map(QUESTIONS.map((q) => [q.id, q]));

export function questionById(id: string): SurveyQuestion {
  const q = byId.get(id);
  if (!q) throw new Error(`unknown survey question ${id}`);
  return q;
}
