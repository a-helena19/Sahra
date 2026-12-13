import type { Rng } from '../../lib/random';
import { pickOne } from '../../lib/random';

/**
 * Voting via the phone.
 * - secret: every voter gets the phone in turn (pass → long-press ballot → pick → confirm).
 * - open: one person enters the number of raised hands per candidate.
 * Ties: one revote among the tied candidates (if `revote`), then `tieRule` decides.
 */
export type VoteMode = 'secret' | 'open';
export type TieRule = 'none' | 'random';

export interface VoteSetup {
  mode: VoteMode;
  /** In voting order (seating order). Eliminated players are simply not listed. */
  voterIds: string[];
  candidateIds: string[];
  allowSelf: boolean;
  /** One revote among the tied before applying tieRule. */
  revote: boolean;
  tieRule: TieRule;
}

export interface VoteResult {
  counts: Record<string, number>;
  /** Top-voted candidate after tie handling, or null (nobody). */
  winner: string | null;
  /** Candidates sharing the top count in the final round (≥2 means it ended in a tie). */
  topIds: string[];
  decidedBy: 'majority' | 'random' | 'none';
  /** Final ballots per voter (secret mode only). */
  ballots: Record<string, string>;
  /** Counts of the first round when a revote happened. */
  firstRoundCounts?: Record<string, number>;
}

export interface VoteState {
  setup: VoteSetup;
  round: 1 | 2;
  candidates: string[];
  voterIndex: number;
  step: 'pass' | 'ballot' | 'open' | 'done';
  ballots: Record<string, string>;
  openCounts: Record<string, number>;
  firstRoundCounts?: Record<string, number>;
  result: VoteResult | null;
}

export type VoteAction =
  | { type: 'openBallot' }
  | { type: 'cast'; voterId: string; targetId: string }
  | { type: 'setOpenCount'; targetId: string; count: number }
  | { type: 'finishOpen' };

export function startVote(setup: VoteSetup): VoteState {
  if (setup.voterIds.length === 0) throw new Error('startVote: no voters');
  if (setup.candidateIds.length === 0) throw new Error('startVote: no candidates');
  return beginRound(setup, 1, [...setup.candidateIds], undefined);
}

function beginRound(
  setup: VoteSetup,
  round: 1 | 2,
  candidates: string[],
  firstRoundCounts: Record<string, number> | undefined,
): VoteState {
  return {
    setup,
    round,
    candidates,
    voterIndex: 0,
    step: setup.mode === 'secret' ? 'pass' : 'open',
    ballots: {},
    openCounts: Object.fromEntries(candidates.map((c) => [c, 0])),
    firstRoundCounts,
    result: null,
  };
}

/** Who this voter may vote for in the current round. */
export function eligibleTargets(state: Pick<VoteState, 'candidates' | 'setup'>, voterId: string): string[] {
  return state.candidates.filter((c) => state.setup.allowSelf || c !== voterId);
}

export function currentVoter(state: VoteState): string | null {
  if (state.step !== 'pass' && state.step !== 'ballot') return null;
  return state.setup.voterIds[state.voterIndex] ?? null;
}

export function tally(candidates: string[], ballots: Record<string, string>): Record<string, number> {
  const counts = Object.fromEntries(candidates.map((c) => [c, 0])) as Record<string, number>;
  for (const t of Object.values(ballots)) if (t in counts) counts[t]!++;
  return counts;
}

export function topOf(counts: Record<string, number>): string[] {
  const max = Math.max(0, ...Object.values(counts));
  if (max === 0) return [];
  return Object.keys(counts).filter((k) => counts[k] === max);
}

export function voteReducer(state: VoteState, action: VoteAction, rng: Rng): VoteState {
  switch (action.type) {
    case 'openBallot':
      return state.step === 'pass' ? { ...state, step: 'ballot' } : state;

    case 'cast': {
      if (state.step !== 'ballot') return state;
      const voter = currentVoter(state);
      if (voter !== action.voterId) return state; // wrong person / already voted
      if (action.voterId in state.ballots) return state;
      if (!eligibleTargets(state, voter).includes(action.targetId)) return state;
      const ballots = { ...state.ballots, [voter]: action.targetId };
      const voterIndex = state.voterIndex + 1;
      if (voterIndex < state.setup.voterIds.length) return { ...state, ballots, voterIndex, step: 'pass' };
      return finishRound({ ...state, ballots, voterIndex }, tally(state.candidates, ballots), rng);
    }

    case 'setOpenCount': {
      if (state.step !== 'open' || !state.candidates.includes(action.targetId)) return state;
      const others = Object.entries(state.openCounts)
        .filter(([k]) => k !== action.targetId)
        .reduce((n, [, v]) => n + v, 0);
      const max = state.setup.voterIds.length - others;
      const count = Math.max(0, Math.min(Math.floor(action.count), max));
      return { ...state, openCounts: { ...state.openCounts, [action.targetId]: count } };
    }

    case 'finishOpen':
      return state.step === 'open' ? finishRound(state, { ...state.openCounts }, rng) : state;
  }
}

function finishRound(state: VoteState, counts: Record<string, number>, rng: Rng): VoteState {
  const top = topOf(counts);
  const done = (winner: string | null, decidedBy: VoteResult['decidedBy']): VoteState => ({
    ...state,
    step: 'done',
    result: {
      counts,
      winner,
      topIds: top,
      decidedBy,
      ballots: state.ballots,
      firstRoundCounts: state.firstRoundCounts,
    },
  });

  if (top.length === 1) return done(top[0]!, 'majority');
  if (top.length === 0) return done(null, 'none');
  if (state.round === 1 && state.setup.revote) return beginRound(state.setup, 2, top, counts);
  if (state.setup.tieRule === 'random') return done(pickOne(top, rng), 'random');
  return done(null, 'none');
}

/** After an app restart, an open ballot goes back to the voter's handover screen. */
export function onResumeVote(s: VoteState): VoteState {
  return s.step === 'ballot' ? { ...s, step: 'pass' } : s;
}
