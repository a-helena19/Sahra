import { describe, expect, it } from 'vitest';
import { seededRng } from '../../lib/random';
import { WORDS } from '../../data/words';
import type { VoteResult } from '../vote/engine';
import {
  afterReveal,
  afterUnmask,
  afterVote,
  cardFor,
  createRound,
  maxImpostors,
  newGame,
  nextSpeaker,
  pickImpostors,
  pickSpeakingOrder,
  scoreImpostorRound,
  submitGuess,
  toScore,
  validateConfig,
} from './engine';
import { DEFAULT_IMPOSTOR_CONFIG, type ImpostorConfig } from './types';

const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const players = ids.map((id, i) => ({ id, name: id.toUpperCase(), color: `#00000${i}` }));
const vr = (winner: string | null, ballots: Record<string, string> = {}): VoteResult => ({
  counts: {},
  winner,
  topIds: winner ? [winner] : [],
  decidedBy: winner ? 'majority' : 'none',
  ballots,
});
const base = { playerIds: ids, wordId: 'w', guesses: {}, undercover: false };

describe('setup rules', () => {
  it('max impostors = floor((n-1)/2), at least 1', () => {
    expect(maxImpostors(3)).toBe(1);
    expect(maxImpostors(5)).toBe(2);
    expect(maxImpostors(8)).toBe(3);
  });
  it('validates player count, categories and impostor count', () => {
    const c: ImpostorConfig = { ...DEFAULT_IMPOSTOR_CONFIG, categoryIds: ['animals'] };
    expect(validateConfig(2, c)).not.toBeNull();
    expect(validateConfig(3, c)).toBeNull();
    expect(validateConfig(3, { ...c, categoryIds: [] })).not.toBeNull();
    expect(validateConfig(4, { ...c, impostorCount: 2 })).not.toBeNull();
  });
  it('picks the requested number of distinct impostors, roughly uniformly', () => {
    const counts = Object.fromEntries(ids.map((id) => [id, 0]));
    const rng = seededRng(3);
    for (let i = 0; i < 8000; i++) {
      const imp = pickImpostors(ids, 2, rng);
      expect(new Set(imp).size).toBe(2);
      for (const id of imp) counts[id]!++;
    }
    for (const c of Object.values(counts)) expect(Math.abs(c / 8000 - 0.25)).toBeLessThan(0.03);
  });
  it('speaking order keeps seating order and never starts with an impostor', () => {
    const rng = seededRng(9);
    for (let i = 0; i < 200; i++) {
      const order = pickSpeakingOrder(ids, ['a', 'c'], rng);
      expect(['a', 'c']).not.toContain(order[0]);
      const start = ids.indexOf(order[0]!);
      expect(order).toEqual([...ids.slice(start), ...ids.slice(0, start)]);
    }
  });
});

describe('round & cards', () => {
  const config: ImpostorConfig = {
    ...DEFAULT_IMPOSTOR_CONFIG,
    categoryIds: ['animals'],
    impostorCount: 2,
    hintLevel: 1,
  };
  const round = createRound(players, config, WORDS, new Map(), null, seededRng(1));
  const game = newGame('g', players, config, round);
  const word = WORDS.find((w) => w.id === round.wordId)!;

  it('creates 6 shuffled options containing the word', () => {
    expect(round.options).toHaveLength(6);
    expect(round.options).toContain(round.wordId);
  });
  it('impostor cards never contain the word; regular cards do', () => {
    for (const id of ids) {
      const card = cardFor(game, id, word);
      if (round.impostorIds.includes(id)) {
        expect(card.kind).toBe('impostor');
        expect(JSON.stringify(card)).not.toContain(word.text.ar);
        expect(JSON.stringify(card)).not.toContain(round.wordId);
      } else expect(card).toEqual({ kind: 'word', wordId: round.wordId, categoryId: 'animals' });
    }
  });
  it('hint, category and partners follow the settings', () => {
    const imp = round.impostorIds[0]!;
    expect(cardFor(game, imp, word)).toMatchObject({
      categoryId: 'animals',
      hint: word.hints[0]!.text,
      partners: [],
    });
    const g2 = {
      ...game,
      config: { ...config, showCategory: false, hintLevel: 0 as const, impostorsKnowEachOther: true },
    };
    expect(cardFor(g2, imp, word)).toEqual({
      kind: 'impostor',
      categoryId: null,
      hint: null,
      partners: [round.impostorIds[1]],
    });
  });
  it('undercover: impostors get a related word and look like everyone else', () => {
    const r = createRound(players, { ...config, undercover: true }, WORDS, new Map(), null, seededRng(2));
    const g = newGame('g', players, { ...config, undercover: true }, r);
    const card = cardFor(g, r.impostorIds[0]!, word);
    expect(card).toEqual({ kind: 'word', wordId: r.undercoverWordId, categoryId: r.categoryId });
    expect(r.undercoverWordId).not.toBe(r.wordId);
    expect(r.options).toEqual([]);
  });
});

describe('phases', () => {
  const config: ImpostorConfig = {
    ...DEFAULT_IMPOSTOR_CONFIG,
    categoryIds: ['animals'],
    impostorCount: 2,
    wordRounds: 2,
    discussionMs: null,
  };
  const round = createRound(players, config, WORDS, new Map(), null, seededRng(4));
  it('word rounds: everyone speaks wordRounds times, then the vote', () => {
    let g = afterReveal(newGame('g', players, config, round));
    let turns = 0;
    while (g.phase === 'words') {
      g = nextSpeaker(g);
      turns++;
    }
    expect(turns).toBe(16);
    expect(g.phase).toBe('vote');
    expect(g.vote?.setup.allowSelf).toBe(false);
  });
  it('each impostor guesses once, in order; then the reveal', () => {
    let g = afterUnmask(afterVote({ ...newGame('g', players, config, round), phase: 'vote' }));
    expect(g.phase).toBe('guess');
    const [i1, i2] = round.impostorIds as [string, string];
    expect(submitGuess(g, i2, round.wordId)).toBe(g); // out of turn
    g = submitGuess(g, i1, round.wordId);
    g = submitGuess(g, i1, round.options[0]!); // already guessed
    expect(Object.keys(g.guesses)).toEqual([i1]);
    g = submitGuess(
      g,
      i2,
      round.options.find((o) => o !== round.wordId)!,
    );
    expect(g.phase).toBe('guessReveal');
  });
  it('undercover skips the guess', () => {
    const g = afterUnmask({
      ...newGame('g', players, { ...config, undercover: true }, round),
      vote: { result: vr(null) } as never,
    });
    expect(g.phase).toBe('score');
  });
  it('toScore stores points', () => {
    const g = toScore({ ...newGame('g', players, config, round), vote: { result: vr(null) } as never });
    expect(Object.keys(g.points!)).toHaveLength(8);
  });
});

describe('scoreImpostorRound', () => {
  it('one impostor caught, guessed wrong', () => {
    const p = scoreImpostorRound({
      ...base,
      impostorIds: ['a'],
      vote: vr('a', { b: 'a', c: 'a', d: 'e', a: 'b' }),
    });
    expect(p.a).toBe(0);
    expect(p.b).toBe(2); // voted impostor + team bonus
    expect(p.d).toBe(1); // only team bonus
    expect(p.h).toBe(1);
  });
  it('one impostor caught but guessed the word: +2', () => {
    const p = scoreImpostorRound({ ...base, impostorIds: ['a'], vote: vr('a'), guesses: { a: 'w' } });
    expect(p.a).toBe(2);
  });
  it('one impostor not caught, guessed the word: 3 + 2', () => {
    const p = scoreImpostorRound({
      ...base,
      impostorIds: ['a'],
      vote: vr('b', { c: 'b', d: 'a' }),
      guesses: { a: 'w' },
    });
    expect(p.a).toBe(5);
    expect(p.d).toBe(1); // voted the impostor, no team bonus
    expect(p.c).toBe(0);
  });
  it('two impostors: only the top-voted one is exposed', () => {
    const p = scoreImpostorRound({
      ...base,
      impostorIds: ['a', 'b'],
      vote: vr('a', { c: 'a', d: 'b', e: 'f' }),
      guesses: { b: 'w' },
    });
    expect(p.a).toBe(0);
    expect(p.b).toBe(5);
    expect(p.c).toBe(2);
    expect(p.d).toBe(2);
    expect(p.e).toBe(1);
  });
  it('tie after revote: nobody exposed, every impostor +3, no team bonus', () => {
    const p = scoreImpostorRound({ ...base, impostorIds: ['a', 'b'], vote: vr(null, { c: 'a', d: 'e' }) });
    expect(p.a).toBe(3);
    expect(p.b).toBe(3);
    expect(p.c).toBe(1);
    expect(p.d).toBe(0);
  });
  it('undercover: +4 if not exposed, no guess points', () => {
    const p = scoreImpostorRound({
      ...base,
      undercover: true,
      impostorIds: ['a'],
      vote: vr('b'),
      guesses: { a: 'w' },
    });
    expect(p.a).toBe(4);
    const q = scoreImpostorRound({ ...base, undercover: true, impostorIds: ['a'], vote: vr('a') });
    expect(q.a).toBe(0);
  });
  it('open voting (no ballots): only the team bonus', () => {
    const p = scoreImpostorRound({ ...base, impostorIds: ['a'], vote: vr('a') });
    expect(p.b).toBe(1);
  });
});
