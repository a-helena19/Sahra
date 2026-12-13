// Validates all bundled content. Runs before every build (npm run validate) and in CI.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ZodType } from 'zod';
import {
  CategoryFileSchema,
  CategoryIndexSchema,
  WhoAmongSchema,
  WouldYouRatherSchema,
  type CategoryFile,
} from '../src/data/schema';
import { blockedTerm, checkCategories, checkUniqueIds, type Issue } from './content-rules';

const WORDS_DIR = 'src/data/words';
const PROMPTS_DIR = 'src/data/prompts';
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

// --- prompts ---
let whoCount = 0;
let wyrCount = 0;
const whoFile = join(PROMPTS_DIR, 'who-among.json');
if (existsSync(whoFile)) {
  const who = load(whoFile, WhoAmongSchema);
  if (who) {
    whoCount = who.length;
    issues.push(...checkUniqueIds(whoFile, who));
    for (const p of who) {
      const b = blockedTerm(p.text);
      if (b) issues.push({ file: whoFile, message: `${p.id}: blocked term "${b}"` });
    }
  }
}
const wyrFile = join(PROMPTS_DIR, 'would-you-rather.json');
if (existsSync(wyrFile)) {
  const wyr = load(wyrFile, WouldYouRatherSchema);
  if (wyr) {
    wyrCount = wyr.length;
    issues.push(...checkUniqueIds(wyrFile, wyr));
    for (const p of wyr) {
      const b = blockedTerm(p.a) ?? blockedTerm(p.b);
      if (b) issues.push({ file: wyrFile, message: `${p.id}: blocked term "${b}"` });
    }
  }
}

const words = categories.reduce((n, c) => n + c.data.words.length, 0);
console.log(
  `content: ${categories.length} categories, ${words} words, ${whoCount} who-among, ${wyrCount} would-you-rather`,
);
if (issues.length) {
  for (const i of issues) console.error(`✗ ${i.file}: ${i.message}`);
  console.error(`\n${issues.length} content issue(s) — build stopped.`);
  process.exit(1);
}
console.log('✓ content valid');
