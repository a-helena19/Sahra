import { describe, expect, it } from 'vitest';
import type { Word } from '../../data/words';
import { seededRng } from '../../lib/random';
import { makeTeams } from '../teams/engine';
import {
  answer,
  buildQueue,
  currentWordId,
  endTurn,
  newHeadsUpGame,
  nextHolder,
  onResumeHeadsUp,
  resumeTurn,
  scoreHeadsUp,
  startTurn,
  tickTurn,
  toggleResult,
  validateHeadsUp,
} from './engine';
import { readTilt } from './tilt';
import { DEFAULT_HEADSUP_CONFIG, type HeadsUpConfig, type HeadsUpGame } from './types';

const word = (cat: string, i: number): Word => ({
  id: `${cat}-${String(i).padStart(3, '0')}`,
  categoryId: cat,
  text: { ar: `${cat}${i}`, de: `${cat}${i}` },
  hints: [],
  difficulty: 1,
});
const WORDS = [
  ...Array.from({ length: 50 }, (_, i) => word('cat-a', i + 1)),
  ...Array.from({ length: 50 }, (_, i) => word('cat-b', i + 1)),
];
const players = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id, color: '#000' }));
const config: HeadsUpConfig = { ...DEFAULT_HEADSUP_CONFIG, rounds: 2, categoryIds: ['cat-a', 'cat-b'] };
const teams = makeTeams([
  ['a', 'b', 'c'],
  ['d', 'e'],
]);
const game = (c: HeadsUpConfig = config) => newHeadsUpGame('g', players, c, teams);
const q = (n = 10) => WORDS.slice(0, n).map((w) => w.id);

describe('validateHeadsUp', () => {
  it('needs 4 players, 2 per team and a category', () => {
    expect(validateHeadsUp(3, config)).toMatch(/4 لاعبين/);
    expect(validateHeadsUp(5, { ...config, teamCount: 3 })).toMatch(/6 لاعبين/);
    expect(validateHeadsUp(4, { ...config, categoryIds: [] })).toMatch(/فئة/);
    expect(validateHeadsUp(4, config)).toBeNull();
  });
});

describe('buildQueue', () => {
  it('has no repeats, skips words of this game and alternates categories', () => {
    const exclude = WORDS.slice(0, 10).map((w) => w.id);
    const out = buildQueue(WORDS, { ...config, lastCategoryId: null }, new Map(), exclude, 40, seededRng(1));
    expect(out).toHaveLength(40);
    expect(new Set(out).size).toBe(40);
    expect(out.some((id) => exclude.includes(id))).toBe(false);
    for (let i = 1; i < out.length; i++) expect(out[i]!.slice(0, 5)).not.toBe(out[i - 1]!.slice(0, 5));
  });

  it('prefers words not used in earlier evenings', () => {
    const usage = new Map(
      WORDS.filter((w) => w.categoryId === 'cat-a')
        .slice(0, 40)
        .map((w, i) => [w.id, i + 1]),
    );
    const out = buildQueue(
      WORDS,
      { ...config, categoryIds: ['cat-a'], lastCategoryId: null },
      usage,
      [],
      10,
      seededRng(2),
    );
    expect(out.every((id) => !usage.has(id))).toBe(true);
  });

  it('does not loop forever when the pool is small', () => {
    const out = buildQueue(
      WORDS.slice(0, 5),
      { ...config, categoryIds: ['cat-a'], lastCategoryId: null },
      new Map(),
      [],
      40,
      seededRng(3),
    );
    expect(out).toHaveLength(5);
  });
});

describe('a turn', () => {
  it('counts taps, ignores taps after time-up, and stops at 0', () => {
    let g = startTurn(game(), q(), 0);
    expect(g.phase).toBe('playing');
    expect(g.turn!.holderId).toBe('a');
    expect(currentWordId(g)).toBe(q()[0]);
    g = answer(g, true, 1000);
    g = answer(g, false, 2000);
    g = answer(g, true, 3000);
    expect(g.turn!.results.map((r) => r.ok)).toEqual([true, false, true]);
    expect(g.usedWordIds).toHaveLength(3);
    expect(tickTurn(g, 59_999).phase).toBe('playing');
    g = tickTurn(g, 60_000);
    expect(g.phase).toBe('review');
    expect(g.usedWordIds).toHaveLength(4); // the word on screen at time-up was seen
    expect(answer(g, true, 60_001)).toBe(g);
  });

  it('a tap exactly at time-up goes to review without counting', () => {
    const g = answer(startTurn(game(), q(), 0), true, 60_000);
    expect(g.phase).toBe('review');
    expect(g.turn!.results).toHaveLength(0);
  });

  it('ends early when the words run out', () => {
    let g = startTurn(game(), q(2), 0);
    g = answer(answer(g, true, 1), true, 2);
    expect(g.phase).toBe('review');
  });

  it('review can fix a wrong tap', () => {
    let g = startTurn(game(), q(), 0);
    g = tickTurn(answer(g, false, 1), 60_000);
    g = toggleResult(g, 0);
    expect(g.turn!.results[0]!.ok).toBe(true);
  });

  it('pauses when the app is resumed after being killed', () => {
    let g = startTurn(game(), q(), 0);
    g = onResumeHeadsUp(g, 20_000);
    expect(g.turn!.timer.status).toBe('paused');
    expect(g.turn!.timer.remainingMs).toBe(40_000);
    g = resumeTurn(g, 500_000);
    expect(tickTurn(g, 539_999).phase).toBe('playing');
    expect(tickTurn(g, 540_000).phase).toBe('review');
  });
});

/** Plays one turn with `ok` correct answers. */
function play(g: HeadsUpGame, ok: number): HeadsUpGame {
  let x = startTurn(g, q(), 0);
  for (let i = 0; i < ok; i++) x = answer(x, true, i + 1);
  return endTurn(tickTurn(x, 60_000));
}

describe('a whole game', () => {
  it('alternates teams, rotates holders and scores per spec', () => {
    let g = game();
    const holders: string[] = [];
    for (const ok of [3, 1, 2, 4]) {
      holders.push(nextHolder(g));
      g = play(g, ok);
    }
    expect(holders).toEqual(['a', 'd', 'b', 'e']);
    expect(g.phase).toBe('end');
    expect(g.scores).toEqual({ t0: 5, t1: 5 });
    // tie: both teams get the +2
    expect(g.points).toEqual({ a: 7, b: 7, c: 7, d: 7, e: 7 });
  });

  it('only the winner gets +2; nobody gets it when nobody scored', () => {
    expect(scoreHeadsUp(teams, { t0: 4, t1: 2 })).toEqual({ a: 6, b: 6, c: 6, d: 2, e: 2 });
    expect(scoreHeadsUp(teams, { t0: 0, t1: 0 })).toEqual({ a: 0, b: 0, c: 0, d: 0, e: 0 });
  });
});

describe('readTilt', () => {
  it('needs to be upright before a tilt counts, then fires once', () => {
    let s = { armed: false };
    expect(readTilt(170, s).action).toBeNull(); // not armed yet
    s = readTilt(90, s).state;
    const down = readTilt(-175, s);
    expect(down.action).toBe('correct');
    expect(readTilt(-178, down.state).action).toBeNull(); // still down: no repeat
    s = readTilt(85, down.state).state;
    expect(readTilt(10, s).action).toBe('skip');
    expect(readTilt(null, s).action).toBeNull();
    expect(readTilt(140, s).action).toBeNull(); // between upright and down: nothing
  });
});
