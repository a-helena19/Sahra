import { describe, expect, it } from 'vitest';
import { seededRng } from '../../lib/random';
import { makeTeams, moveToTeam, reconcileTeams, splitTeams, teamsError } from './engine';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);

describe('splitTeams', () => {
  it('keeps every player exactly once and sizes within one', () => {
    for (const [n, k] of [
      [4, 2],
      [7, 2],
      [30, 4],
      [10, 3],
    ] as const) {
      const g = splitTeams(ids(n), k, seededRng(n * k));
      expect(g).toHaveLength(k);
      expect(g.flat().sort()).toEqual(ids(n).sort());
      const sizes = g.map((x) => x.length);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    }
  });

  it('is random: player 0 lands in each team about equally often', () => {
    const rng = seededRng(7);
    const hits = [0, 0];
    for (let i = 0; i < 4000; i++) hits[splitTeams(ids(6), 2, rng)[0]!.includes('p0') ? 0 : 1]!++;
    expect(Math.abs(hits[0]! - 2000)).toBeLessThan(200);
  });
});

describe('manual teams', () => {
  it('moves a player', () => {
    expect(moveToTeam([['a', 'b'], ['c']], 'a', 1)).toEqual([['b'], ['c', 'a']]);
  });

  it('reconciles with the roster and team count', () => {
    expect(reconcileTeams([['a', 'b'], ['c']], ['a', 'c', 'd'], 2)).toEqual([['a', 'd'], ['c']]);
    expect(reconcileTeams([['a'], ['b'], ['c']], ['a', 'b', 'c'], 2)).toEqual([['a', 'c'], ['b']]);
  });

  it('reports too-small teams', () => {
    expect(teamsError([['a'], []], 1)).toMatch(/لاعب واحد/);
    expect(teamsError([['a', 'b'], ['c']], 2)).toMatch(/2 لاعبين/);
    expect(teamsError([['a'], ['b']], 1)).toBeNull();
  });

  it('names and colours teams', () => {
    const t = makeTeams([['a'], ['b']]);
    expect(t.map((x) => x.id)).toEqual(['t0', 't1']);
    expect(t[1]!.name.de).toBe('Team Blau');
  });
});
