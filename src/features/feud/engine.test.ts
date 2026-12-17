import { describe, expect, it } from 'vitest';
import { seededRng } from '../../lib/random';
import { makeTeams, type Team } from '../teams/engine';
import {
  buzz,
  choose,
  currentAnswerer,
  endFeud,
  faceoffAnswer,
  faceoffTurn,
  isLastRound,
  newFeudGame,
  pickQuestion,
  playAnswer,
  scoreFeud,
  showAll,
  startRound,
  stealAnswer,
  strike,
  undo,
  validateFeud,
} from './engine';
import { DEFAULT_FEUD_CONFIG, type FeudGame } from './types';

const players = ['h', 'a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id, color: '#000' }));
const teams = makeTeams([
  ['a', 'b', 'c'],
  ['d', 'e'],
]) as [Team, Team];
const VALUES = [40, 25, 15, 10, 6];
const game = (rounds: 3 | 4 | 5 | 6 = 3) =>
  newFeudGame('g', players, 'h', { ...DEFAULT_FEUD_CONFIG, rounds }, teams);
const round = (g: FeudGame, q = 'feud-001') => startRound(g, q, VALUES);

describe('validateFeud', () => {
  it('needs a host and a player in each team', () => {
    expect(validateFeud(2, 'h', [['a'], []])).toMatch(/3 لاعبين/);
    expect(validateFeud(3, null, [['a'], ['b']])).toMatch(/المقدّم/);
    expect(validateFeud(3, 'h', [['a', 'b'], []])).toMatch(/لاعب واحد/);
    expect(validateFeud(3, 'h', [['a'], ['b']])).toBeNull();
  });
});

describe('pickQuestion', () => {
  const ids = Array.from({ length: 50 }, (_, i) => `feud-${String(i + 1).padStart(3, '0')}`);
  it('never repeats before every question was asked', () => {
    const usage = new Map<string, number>();
    const rng = seededRng(4);
    for (let i = 0; i < 50; i++) {
      const id = pickQuestion(ids, usage, [], rng);
      expect(usage.has(id)).toBe(false);
      usage.set(id, i + 1);
    }
    // then only from the oldest 20 %
    for (let i = 0; i < 100; i++)
      expect(usage.get(pickQuestion(ids, usage, [], rng))!).toBeLessThanOrEqual(10);
  });
  it('skips questions already asked in this game', () => {
    expect(pickQuestion(ids.slice(0, 2), new Map(), ['feud-001'], seededRng(1))).toBe('feud-002');
  });
});

describe('face-off', () => {
  it('the top answer wins at once', () => {
    let g = round(game());
    expect(g.round!.faceoff.playerIds).toEqual(['a', 'd']);
    g = buzz(g, 1);
    expect(faceoffTurn(g.round!)).toBe(1);
    g = faceoffAnswer(g, 0);
    expect(g.round!.stage).toBe('choose');
    expect(g.round!.faceoff.winner).toBe(1);
    expect(g.round!.pot).toBe(40);
  });

  it('otherwise the higher of the two answers wins', () => {
    let g = buzz(round(game()), 0);
    g = faceoffAnswer(g, 2); // team 0: #3
    expect(g.round!.stage).toBe('faceoff');
    expect(faceoffTurn(g.round!)).toBe(1);
    g = faceoffAnswer(g, 1); // team 1: #2 beats #3
    expect(g.round!.faceoff.winner).toBe(1);
    expect(g.round!.pot).toBe(40);
  });

  it('the first answer wins when the second misses', () => {
    let g = buzz(round(game()), 0);
    g = faceoffAnswer(faceoffAnswer(g, 3), null);
    expect(g.round!.faceoff.winner).toBe(0);
  });

  it('after two misses the next answer on the board wins', () => {
    let g = buzz(round(game()), 1);
    g = faceoffAnswer(faceoffAnswer(g, null), null);
    expect(g.round!.stage).toBe('faceoff');
    expect(faceoffTurn(g.round!)).toBe(1);
    g = faceoffAnswer(g, null);
    g = faceoffAnswer(g, 4);
    expect(g.round!.faceoff.winner).toBe(0);
  });

  it('ignores an answer that is already on the board', () => {
    let g = buzz(round(game()), 0);
    g = faceoffAnswer(g, 2);
    expect(faceoffAnswer(g, 2)).toBe(g);
  });
});

/** Face-off won by `team` with answer #2, then play. */
const toPlay = (team: 0 | 1, play = true) =>
  choose(faceoffAnswer(faceoffAnswer(buzz(round(game()), team), 1), null), play);

describe('play and steal', () => {
  it('play or pass decides who answers', () => {
    expect(toPlay(0).round!.control).toBe(0);
    expect(toPlay(0, false).round!.control).toBe(1);
  });

  it('clearing the board wins the pot; members take turns', () => {
    let g = toPlay(0);
    const who: string[] = [];
    for (const i of [0, 2, 3, 4]) {
      who.push(currentAnswerer(g)!);
      g = playAnswer(g, i);
    }
    expect(who).toEqual(['a', 'b', 'c', 'a']);
    expect(g.round!.stage).toBe('result');
    expect(g.round!.winner).toBe(0);
    expect(g.scores).toEqual([96, 0]);
    expect(g.roundsWon).toEqual([1, 0]);
  });

  it('three strikes, then a correct steal takes the whole pot', () => {
    let g = toPlay(0);
    g = playAnswer(g, 0); // pot 25 + 40
    g = strike(strike(g));
    expect(g.round!.stage).toBe('play');
    g = strike(g);
    expect(g.round!.stage).toBe('steal');
    g = stealAnswer(g, 4);
    expect(g.round!.winner).toBe(1);
    expect(g.round!.stolen).toBe(true);
    expect(g.scores).toEqual([0, 71]);
  });

  it('a failed steal leaves the pot to the playing team', () => {
    let g = strike(strike(strike(playAnswer(toPlay(1), 0))));
    g = stealAnswer(g, null);
    expect(g.round!.winner).toBe(1);
    expect(g.scores).toEqual([0, 65]);
  });

  it('show-all after the round gives no points', () => {
    const g = showAll(stealAnswer(strike(strike(strike(toPlay(0)))), null));
    expect(g.round!.shownAll).toBe(true);
    expect(g.scores).toEqual([25, 0]);
  });

  it('undo restores the state before each host action', () => {
    let g = toPlay(0);
    const before = g;
    g = strike(g);
    g = playAnswer(g, 0);
    g = undo(undo(g));
    expect(g.round).toEqual(before.round);
    expect(g.answerIdx).toEqual(before.answerIdx);
  });

  it('undo also takes back a won round', () => {
    let g = toPlay(0);
    for (const i of [0, 2, 3]) g = playAnswer(g, i);
    g = playAnswer(g, 4);
    expect(g.scores[0]).toBe(96);
    g = undo(g);
    expect(g.scores).toEqual([0, 0]);
    expect(g.round!.stage).toBe('play');
  });
});

describe('a whole game', () => {
  it('doubles the last round, rotates face-off players and ends', () => {
    let g = game(3);
    const faceoffs: string[][] = [];
    const winOne = (team: 0 | 1, q: string) => {
      g = startRound(g, q, VALUES);
      faceoffs.push([...g.round!.faceoff.playerIds]);
      g = faceoffAnswer(buzz(g, team), 0);
      g = choose(g, true);
      g = stealAnswer(strike(strike(strike(g))), null);
    };
    winOne(0, 'q1');
    expect(isLastRound(g)).toBe(false);
    winOne(1, 'q2');
    winOne(0, 'q3');
    expect(g.round!.multiplier).toBe(2);
    expect(faceoffs).toEqual([
      ['a', 'd'],
      ['b', 'e'],
      ['c', 'd'],
    ]);
    expect(g.scores).toEqual([40 + 80, 40]);
    expect(startRound(g, 'q4', VALUES)).toBe(g);
    g = endFeud(g);
    expect(g.phase).toBe('end');
    expect(g.points).toEqual({ a: 4, b: 4, c: 4, d: 1, e: 1 });
    expect(g.points!.h).toBeUndefined();
  });

  it('a tie gives both teams the bonus', () => {
    expect(scoreFeud(teams, [50, 50], [1, 1])).toEqual({ a: 3, b: 3, c: 3, d: 3, e: 3 });
    expect(scoreFeud(teams, [0, 0], [0, 0])).toEqual({ a: 0, b: 0, c: 0, d: 0, e: 0 });
  });
});
