// Validates all bundled content. Runs before every build (npm run validate) and in CI.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ZodType } from 'zod';
import {
  CategoryFileSchema,
  CategoryIndexSchema,
  SurveyFileSchema,
  type CategoryFile,
} from '../src/data/schema';
import { checkCategories, checkSurvey, type Issue } from './content-rules';

const WORDS_DIR = 'src/data/words';
const SURVEY_FILE = 'src/data/survey/questions.json';
const issues: Issue[] = [];

function load<T>(file: string, schema: ZodType<T>): T | null {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    issues.push({ file, message: `invalid JSON: ${(e as Error).message}` });
    return null;
  }
  const r = schema.safeParse(raw);
  if (!r.success) {
    for (const i of r.error.issues.slice(0, 20)) {
      issues.push({ file, message: `${i.path.join('.')}: ${i.message}` });
    }
    return null;
  }
  return r.data;
}

// --- word bank ---
const indexFile = join(WORDS_DIR, 'categories.json');
const index = existsSync(indexFile) ? (load(indexFile, CategoryIndexSchema) ?? []) : [];
const onDisk = readdirSync(WORDS_DIR).filter((f) => f.endsWith('.json') && f !== 'categories.json');

const categories: { file: string; data: CategoryFile }[] = [];
for (const id of index) {
  const file = join(WORDS_DIR, `${id}.json`);
  if (!existsSync(file)) {
    issues.push({ file: indexFile, message: `category "${id}" listed but ${file} missing` });
    continue;
  }
  const data = load(file, CategoryFileSchema);
  if (!data) continue;
  if (data.category.id !== id)
    issues.push({ file, message: `category.id "${data.category.id}" != file name "${id}"` });
  categories.push({ file, data });
}
for (const f of onDisk) {
  if (!index.includes(f.replace(/\.json$/, ''))) {
    issues.push({ file: join(WORDS_DIR, f), message: 'file not listed in categories.json' });
  }
}
issues.push(...checkCategories(categories));

// --- survey questions («تحدّي الاستطلاع») ---
const surveyFile = SURVEY_FILE;
let surveyCount = 0;
if (!existsSync(surveyFile)) issues.push({ file: surveyFile, message: 'missing' });
else {
  const qs = load(surveyFile, SurveyFileSchema);
  if (qs) {
    surveyCount = qs.length;
    issues.push(...checkSurvey(surveyFile, qs));
  }
}

const words = categories.reduce((n, c) => n + c.data.words.length, 0);
console.log(`content: ${categories.length} categories, ${words} words, ${surveyCount} survey questions`);
if (issues.length) {
  for (const i of issues) console.error(`✗ ${i.file}: ${i.message}`);
  console.error(`\n${issues.length} content issue(s) — build stopped.`);
  process.exit(1);
}
console.log('✓ content valid');
