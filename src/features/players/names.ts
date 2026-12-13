/** Name rules: trimmed, collapsed spaces, unique (case/diacritics-insensitive). */
export function cleanName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

export function nameKey(name: string): string {
  return cleanName(name).normalize('NFC').replace(/[ً-ٰٟـ]/g, '').replace(/[أإآ]/g, 'ا').toLocaleLowerCase();
}

export type NameCheck = { ok: true; name: string } | { ok: false; reason: 'empty' | 'duplicate' | 'tooLong' };

export const MAX_NAME_LENGTH = 24;

export function checkName(raw: string, existing: string[]): NameCheck {
  const name = cleanName(raw);
  if (!name) return { ok: false, reason: 'empty' };
  if (name.length > MAX_NAME_LENGTH) return { ok: false, reason: 'tooLong' };
  const key = nameKey(name);
  if (existing.some((n) => nameKey(n) === key)) return { ok: false, reason: 'duplicate' };
  return { ok: true, name };
}
