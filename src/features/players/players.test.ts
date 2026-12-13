import { describe, expect, it } from 'vitest';
import { PLAYER_PALETTE, nextColor, textOn } from './colors';
import { checkName } from './names';

describe('colors', () => {
  it('assigns distinct colours for 30+ players', () => {
    const used: string[] = [];
    for (let i = 0; i < 40; i++) used.push(nextColor(used));
    expect(new Set(used).size).toBe(40);
    expect(used.slice(0, PLAYER_PALETTE.length)).toEqual([...PLAYER_PALETTE]);
  });
  it('reuses a freed colour first', () => {
    expect(nextColor(PLAYER_PALETTE.filter((c) => c !== '#3498db'))).toBe('#3498db');
  });
  it('picks readable text colour', () => {
    expect(textOn('#f1c40f')).toBe('#000');
    expect(textOn('#5c6bc0')).toBe('#fff');
  });
});

describe('names', () => {
  it('trims and rejects empty', () => {
    expect(checkName('  سارة   علي ', [])).toEqual({ ok: true, name: 'سارة علي' });
    expect(checkName('   ', [])).toEqual({ ok: false, reason: 'empty' });
  });
  it('rejects duplicates ignoring case, spaces and hamza', () => {
    expect(checkName('anna', ['Anna'])).toMatchObject({ reason: 'duplicate' });
    expect(checkName('احمد', ['أحمد'])).toMatchObject({ reason: 'duplicate' });
    expect(checkName('Anna ', ['Hanna'])).toMatchObject({ ok: true });
  });
});
