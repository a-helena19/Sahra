import { z } from 'zod';

export const BiSchema = z.object({
  ar: z.string().trim().min(1),
  de: z.string().trim().min(1),
  /** Optional colloquial Arabic synonym (e.g. بندورة / طماطم). */
  arAlt: z.string().trim().min(1).optional(),
});

export const HintSchema = z.object({
  level: z.union([z.literal(1), z.literal(2)]),
  text: BiSchema,
});

export const WordSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  text: BiSchema,
  hints: z.array(HintSchema).min(2),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});

export const CategorySchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: BiSchema,
  icon: z.string().min(1),
});

export const CategoryFileSchema = z.object({
  category: CategorySchema,
  words: z.array(WordSchema),
});

/** src/data/words/categories.json: ordered list of category ids (one file per id). */
export const CategoryIndexSchema = z.array(z.string().regex(/^[a-z0-9-]+$/));

/** «تحدّي الاستطلاع»: a question and its most common answers, most popular first. */
export const SurveyAnswerSchema = z.object({ text: BiSchema, points: z.number().int().min(2).max(90) });
export const SurveyQuestionSchema = z.object({
  id: z.string().regex(/^feud-[0-9]{3}$/),
  q: BiSchema,
  answers: z.array(SurveyAnswerSchema).min(4).max(8),
});
export const SurveyFileSchema = z.array(SurveyQuestionSchema);
export type SurveyQuestion = z.infer<typeof SurveyQuestionSchema>;

export type CategoryFile = z.infer<typeof CategoryFileSchema>;
export type WordEntry = z.infer<typeof WordSchema>;
