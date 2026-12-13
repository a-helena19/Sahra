import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './dexie';
import {
  addPlayerToGroup,
  createGroup,
  ensureCurrentGroup,
  loadRoster,
  reorderGroup,
  setPlaying,
  shuffleGroup,
} from './players';
import {
  addRound,
  adjustScore,
  getOrCreateCurrentSession,
  lastGains,
  ranking,
  startNewSession,
} from './sessions';
import { seededRng } from '../lib/random';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('players & groups', () => {
  it('creates a default group and adds players with distinct colours', async () => {
    const g = await ensureCurrentGroup();
    for (const n of ['سارة', 'Anna', 'علي']) expect((await addPlayerToGroup(g.id, n)).ok).toBe(true);
    const r = await loadRoster();
    expect(r.entries.map((e) => e.name)).toEqual(['سارة', 'Anna', 'علي']);
    expect(new Set(r.entries.map((e) => e.color)).size).toBe(3);
  });

  it('rejects duplicate names in a group', async () => {
    const g = await ensureCurrentGroup();
    await addPlayerToGroup(g.id, 'Anna');
    expect(await addPlayerToGroup(g.id, ' anna ')).toEqual({ ok: false, reason: 'duplicate' });
  });

  it('reuses a known player in another group', async () => {
    const a = await createGroup('العيلة');
    await addPlayerToGroup(a.id, 'Anna');
    const b = await createGroup('الأصحاب');
    await addPlayerToGroup(b.id, 'Anna');
    expect(await db.players.count()).toBe(1);
  });

  it('toggles who plays today and keeps seating order', async () => {
    const g = await ensureCurrentGroup();
    for (const n of ['a', 'b', 'c', 'd']) await addPlayerToGroup(g.id, n);
    let r = await loadRoster();
    const [a, b, c, d] = r.entries.map((e) => e.id);
    await setPlaying(g.id, b!, false);
    await reorderGroup(g.id, [d!, c!, b!, a!]);
    r = await loadRoster();
    expect(r.playing.map((p) => p.name)).toEqual(['d', 'c', 'a']);
    await expect(reorderGroup(g.id, [a!])).rejects.toThrow();
  });

  it('shuffle is a permutation', async () => {
    const g = await ensureCurrentGroup();
    for (let i = 0; i < 10; i++) await addPlayerToGroup(g.id, `p${i}`);
    await shuffleGroup(g.id, seededRng(3));
    const r = await loadRoster();
    expect(r.entries.map((e) => e.name).sort()).toEqual(Array.from({ length: 10 }, (_, i) => `p${i}`).sort());
  });
});

describe('sessions & scores', () => {
  it('accumulates rounds across games and reports last gains', async () => {
    await addRound('g', 'impostor', { a: 3, b: 1 }, { ar: 'x', de: 'x' });
    const s = await addRound('g', 'mafia', { a: 1, c: 3 }, { ar: 'y', de: 'y' });
    expect(s.scores).toEqual({ a: 4, b: 1, c: 3 });
    expect(lastGains(s)).toEqual({ a: 1, c: 3 });
    expect(ranking(s, ['d', 'b', 'c', 'a']).map((r) => r.id)).toEqual(['a', 'c', 'b', 'd']);
  });

  it('manual edit and new session keep history', async () => {
    const s1 = await addRound('g', 'impostor', { a: 2 }, { ar: 'x', de: 'x' });
    await adjustScore(s1.id, 'a', -1);
    expect((await db.sessions.get(s1.id))?.scores.a).toBe(1);
    const s2 = await startNewSession('g');
    expect((await getOrCreateCurrentSession('g')).id).toBe(s2.id);
    expect(await db.sessions.count()).toBe(2);
  });

  it('switching group starts a separate evening', async () => {
    const s1 = await getOrCreateCurrentSession('g1');
    const s2 = await getOrCreateCurrentSession('g2');
    expect(s1.id).not.toBe(s2.id);
  });
});
