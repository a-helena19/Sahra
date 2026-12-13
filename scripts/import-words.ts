// Converts a compact authoring file into one JSON file per category (the format in SPEC.md).
// Usage: npx tsx scripts/import-words.ts <file.txt>
//
// File format (UTF-8):
//   #<categoryId>|<icon>|<name ar>|<name de>
//   <ar>|<de>|<hint1 ar>|<hint1 de>|<hint2 ar>|<hint2 de>|<difficulty 1-3>[|<arAlt>]
// Lines starting with "//" and empty lines are ignored. Word ids: <categoryId>-001, -002, …
import { readFileSync, writeFileSync } from 'node:fs';
import { CategoryFileSchema, type CategoryFile } from '../src/data/schema';

const src = process.argv[2];
if (!src) throw new Error('usage: import-words.ts <file.txt>');

const files: CategoryFile[] = [];
let current: CategoryFile | null = null;

for (const [i, raw] of readFileSync(src, 'utf8').split(/\r?\n/).entries()) {
  const line = raw.trim();
  if (!line || line.startsWith('//')) continue;
  const f = line
    .replace(/^#/, '')
    .split('|')
    .map((s) => s.trim());
  if (line.startsWith('#')) {
    const [id, icon, ar, de] = f;
    current = { category: { id: id!, icon: icon!, name: { ar: ar!, de: de! } }, words: [] };
    files.push(current);
    continue;
  }
  if (!current) throw new Error(`line ${i + 1}: word before any #category header`);
  if (f.length < 7) throw new Error(`line ${i + 1}: expected 7-8 fields, got ${f.length}: ${line}`);
  const [ar, de, h1ar, h1de, h2ar, h2de, d, arAlt] = f;
  current.words.push({
    id: `${current.category.id}-${String(current.words.length + 1).padStart(3, '0')}`,
    text: { ar: ar!, de: de!, ...(arAlt ? { arAlt } : {}) },
    hints: [
      { level: 1, text: { ar: h1ar!, de: h1de! } },
      { level: 2, text: { ar: h2ar!, de: h2de! } },
    ],
    difficulty: Number(d) as 1 | 2 | 3,
  });
}

const indexFile = 'src/data/words/categories.json';
const index = JSON.parse(readFileSync(indexFile, 'utf8')) as string[];
for (const file of files) {
  const parsed = CategoryFileSchema.parse(file);
  writeFileSync(`src/data/words/${parsed.category.id}.json`, JSON.stringify(parsed, null, 2) + '\n');
  if (!index.includes(parsed.category.id)) index.push(parsed.category.id);
  console.log(`${parsed.category.id}: ${parsed.words.length} words`);
}
writeFileSync(indexFile, JSON.stringify(index, null, 2) + '\n');
