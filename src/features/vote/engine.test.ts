import { describe, expect, it } from 'vitest';
import { seededRng } from '../../lib/random';
import {
  currentVoter,
  eligibleTargets,
  startVote,
  voteReducer,
  type VoteAction,
  type VoteSetup,
  type VoteState,
} from './engine';

const rng = seededRng(1);
const base: VoteSetup = {
  mode: 'secret',
  voterIds: ['a', 'b', 'c', 'd'],
  candidateIds: ['a', 'b', 'c', 'd'],
  allowSelf: false,
  revote: true,
  tieRule: 'none',
};
const run = (s: VoteState, ...actions: VoteAction[]) =>
  actions.reduce((acc, a) => voteReducer(acc, a, rng), s);

/** Each voter in turn opens the ballot and votes for targets[i]. */
function castAll(s: VoteState, targets: string[]): VoteState {
  for (const t of targets) {
    const v = currentVoter(s)!;
    s = run(s, { type: 'openBallot' }, { type: 'cast', voterId: v, targetId: t });
  }
  return s;
}

describe('secret vote', () => {
  it('nobody may vote for themselves; eliminated players are not candidates', () => {
    const s = startVote({ ...base, candidateIds: ['a', 'b', 'c'] });
    expect(eligibleTargets(s, 'a')).toEqual(['b', 'c']);
    expect(eligibleTargets(s, 'd')).toEqual(['a', 'b', 'c']);
    const after = run(s, { type: 'openBallot' }, { type: 'cast', voterId: 'a', targetId: 'a' });
    expect(after.ballots).toEqual({});
  });

  it('a voter cannot vote twice or out of turn', () => {
    let s = run(startVote(base), { type: 'openBallot' }, { type: 'cast', voterId: 'a', targetId: 'b' });
    s = run(s, { type: 'openBallot' }, { type: 'cast', voterId: 'a', targetId: 'c' });
    expect(s.ballots).toEqual({ a: 'b' });
    expect(currentVoter(s)).toBe('b');
    s = run(s, { type: 'cast', voterId: 'c', targetId: 'a' });
    expect(Object.keys(s.ballots)).toEqual(['a']);
  });

  it('cannot cast before the ballot is opened', () => {
    const s = run(startVote(base), { type: 'cast', voterId: 'a', targetId: 'b' });
    expect(s.ballots).toEqual({});
  });

  it('clear majority wins', () => {
    const s = castAll(startVote(base), ['b', 'a', 'b', 'b']);
    expect(s.step).toBe('done');
    expect(s.result).toMatchObject({
      winner: 'b',
      decidedBy: 'majority',
      counts: { a: 1, b: 3, c: 0, d: 0 },
    });
  });

  it('tie → revote among tied only → still tied → nobody (tieRule none)', () => {
    let s = castAll(startVote(base), ['b', 'a', 'a', 'b']);
    expect(s.round).toBe(2);
    expect(s.candidates).toEqual(['a', 'b']);
    expect(eligibleTargets(s, 'a')).toEqual(['b']);
    s = castAll(s, ['b', 'a', 'a', 'b']);
    expect(s.result).toMatchObject({ winner: null, decidedBy: 'none', topIds: ['a', 'b'] });
    expect(s.result?.firstRoundCounts).toEqual({ a: 2, b: 2, c: 0, d: 0 });
  });

  it('tie twice with tieRule random picks one of the tied', () => {
    let s = castAll(startVote({ ...base, tieRule: 'random' }), ['b', 'a', 'a', 'b']);
    s = castAll(s, ['b', 'a', 'a', 'b']);
    expect(s.result?.decidedBy).toBe('random');
    expect(['a', 'b']).toContain(s.result?.winner);
  });

  it('revote can resolve the tie', () => {
    let s = castAll(startVote(base), ['b', 'a', 'a', 'b']);
    s = castAll(s, ['b', 'a', 'b', 'b']); // c switches to b
    expect(s.result).toMatchObject({ winner: 'b', decidedBy: 'majority' });
  });

  it('without revote a tie is final immediately', () => {
    const s = castAll(startVote({ ...base, revote: false }), ['b', 'a', 'a', 'b']);
    expect(s.result).toMatchObject({ winner: null, topIds: ['a', 'b'] });
  });

  it('every voter votes exactly once', () => {
    const voters = Array.from({ length: 30 }, (_, i) => `p${i}`);
    let s = startVote({ ...base, voterIds: voters, candidateIds: voters });
    let casts = 0;
    while (s.step !== 'done') {
      const v = currentVoter(s)!;
      s = run(s, { type: 'openBallot' }, { type: 'cast', voterId: v, targetId: eligibleTargets(s, v)[0]! });
      casts++;
    }
    expect(casts).toBe(30);
    expect(Object.keys(s.result!.ballots).sort()).toEqual([...voters].sort());
  });
});

describe('open vote', () => {
  const open = { ...base, mode: 'open' as const };
  it('counts raised hands, capped at the number of voters', () => {
    let s = startVote(open);
    expect(s.step).toBe('open');
    s = run(
      s,
      { type: 'setOpenCount', targetId: 'a', count: 3 },
      { type: 'setOpenCount', targetId: 'b', count: 9 },
    );
    expect(s.openCounts).toMatchObject({ a: 3, b: 1 });
    s = run(s, { type: 'finishOpen' });
    expect(s.result).toMatchObject({ winner: 'a', decidedBy: 'majority' });
  });
  it('no hands → nobody', () => {
    const s = run(startVote(open), { type: 'finishOpen' });
    expect(s.result).toMatchObject({ winner: null, decidedBy: 'none' });
  });
});
