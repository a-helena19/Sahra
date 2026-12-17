import type { Player } from '../../db/types';
import { cryptoRng, type Rng } from '../../lib/random';
import type { Team } from '../teams/engine';
import type { FeudConfig, FeudGame, FeudRound, TeamIdx } from './types';

/** Host + one player per team. */
export const MIN_FEUD_PLAYERS = 3;
export const STRIKES = 3;
const UNDO_LIMIT = 40;

export const other = (t: TeamIdx): TeamIdx => (t === 0 ? 1 : 0);

export function validateFeud(n: number, hostId: string | null, groups: string[][]): string | null {
  if (n < MIN_FEUD_PLAYERS)
    return `تحدّي الاستطلاع يحتاج ${MIN_FEUD_PLAYERS} لاعبين على الأقل (مقدّم + فريقين)`;
  if (!hostId) return 'اختر المقدّم';
  if (groups.some((g) => g.length === 0)) return 'كل فريق لازم يكون فيه لاعب واحد على الأقل';
  return null;
}

export function newFeudGame(
  groupId: string,
  players: Player[],
  hostId: string,
  config: FeudConfig,
  teams: [Team, Team],
  gameNo = 1,
): FeudGame {
  return {
    groupId,
    gameNo,
    players,
    hostId,
    config,
    teams,
    scores: [0, 0],
    roundsWon: [0, 0],
    faceoffIdx: [0, 0],
    answerIdx: [0, 0],
    usedQuestionIds: [],
    round: null,
    undo: [],
    phase: 'round',
    points: null,
    recorded: false,
  };
}

const memberAt = (t: Team, i: number) => t.playerIds[i % t.playerIds.length]!;

/** Least recently used question, never one already asked in this game (spec «خوارزمية عدم التكرار»). */
export function pickQuestion(
  ids: readonly string[],
  usage: ReadonlyMap<string, number>,
  exclude: readonly string[],
  rng: Rng = cryptoRng,
): string {
  let pool = ids.filter((id) => !exclude.includes(id));
  if (pool.length === 0) pool = [...ids];
  const unused = pool.filter((id) => !usage.get(id));
  if (unused.length > 0) return unused[rng.int(unused.length)]!;
  const sorted = [...pool].sort((a, b) => usage.get(a)! - usage.get(b)!);
  return sorted[rng.int(Math.max(1, Math.ceil(sorted.length * 0.2)))]!;
}

export const isLastRound = (g: FeudGame): boolean => (g.round?.no ?? 0) >= g.config.rounds;

export function startRound(g: FeudGame, questionId: string, values: number[]): FeudGame {
  if (g.phase !== 'round' || (g.round && g.round.stage !== 'result')) return g;
  const no = (g.round?.no ?? 0) + 1;
  if (no > g.config.rounds) return g;
  const round: FeudRound = {
    no,
    questionId,
    values,
    multiplier: g.config.doubleLast && no === g.config.rounds && no > 1 ? 2 : 1,
    stage: 'buzz',
    revealed: [],
    faceoff: {
      playerIds: [memberAt(g.teams[0], g.faceoffIdx[0]), memberAt(g.teams[1], g.faceoffIdx[1])],
      first: null,
      attempts: [],
      winner: null,
    },
    control: null,
    strikes: 0,
    pot: 0,
    winner: null,
    stolen: false,
    shownAll: false,
  };
  return {
    ...g,
    round,
    usedQuestionIds: [...g.usedQuestionIds, questionId],
    faceoffIdx: [g.faceoffIdx[0] + 1, g.faceoffIdx[1] + 1],
    undo: [],
  };
}

/** Saves the state before a host action so «تراجع» can restore it. */
function recorded(g: FeudGame, next: FeudGame): FeudGame {
  if (next === g) return g;
  const snap = {
    round: g.round,
    scores: g.scores,
    roundsWon: g.roundsWon,
    faceoffIdx: g.faceoffIdx,
    answerIdx: g.answerIdx,
  };
  return { ...next, undo: [...g.undo, snap].slice(-UNDO_LIMIT) };
}

export function undo(g: FeudGame): FeudGame {
  const snap = g.undo.at(-1);
  if (!snap || g.phase !== 'round') return g;
  return { ...g, ...snap, undo: g.undo.slice(0, -1) };
}

const canReveal = (r: FeudRound, i: number) => i >= 0 && i < r.values.length && !r.revealed.includes(i);
const reveal = (r: FeudRound, i: number): FeudRound => ({
  ...r,
  revealed: [...r.revealed, i],
  pot: r.pot + r.values[i]!,
});
const allRevealed = (r: FeudRound) => r.revealed.length >= r.values.length;

/** The team takes the pot (× multiplier) and the round. */
function finish(g: FeudGame, r: FeudRound, winner: TeamIdx, stolen = false): FeudGame {
  const scores: [number, number] = [...g.scores];
  scores[winner] += r.pot * r.multiplier;
  const roundsWon: [number, number] = [...g.roundsWon];
  roundsWon[winner] += 1;
  return { ...g, scores, roundsWon, round: { ...r, stage: 'result', winner, stolen } };
}

/** Face-off: who was first (buzzer or the host's call). */
export function buzz(g: FeudGame, team: TeamIdx): FeudGame {
  const r = g.round;
  if (!r || r.stage !== 'buzz') return g;
  return recorded(g, { ...g, round: { ...r, stage: 'faceoff', faceoff: { ...r.faceoff, first: team } } });
}

/** Whose turn it is in the face-off (the two players alternate, first buzzer first). */
export function faceoffTurn(r: FeudRound): TeamIdx | null {
  if (r.stage !== 'faceoff' || r.faceoff.first === null) return null;
  return r.faceoff.attempts.length % 2 === 0 ? r.faceoff.first : other(r.faceoff.first);
}

/**
 * A face-off answer: the board index, or null when it is not on the board.
 * The top answer wins at once; otherwise, after both answered, the higher answer wins;
 * if both missed they go on, and the next answer on the board wins.
 */
export function faceoffAnswer(g: FeudGame, index: number | null): FeudGame {
  const r = g.round;
  const team = r && faceoffTurn(r);
  if (!r || team === null || team === undefined) return g;
  if (index !== null && !canReveal(r, index)) return g;
  const attempts = [...r.faceoff.attempts, { team, index }];
  let next: FeudRound = { ...r, faceoff: { ...r.faceoff, attempts } };
  if (index !== null) next = reveal(next, index);

  let winner: TeamIdx | null = null;
  const n = attempts.length;
  const best = r.values.findIndex((_, i) => !r.revealed.includes(i)); // top answer still hidden
  if (n === 1) {
    if (index !== null && index === best) winner = team;
  } else if (n === 2) {
    const hits = attempts.filter((a) => a.index !== null);
    if (hits.length) winner = hits.reduce((a, b) => (b.index! < a.index! ? b : a)).team;
  } else if (index !== null) {
    winner = team;
  }

  if (winner === null) return recorded(g, { ...g, round: next });
  next = { ...next, faceoff: { ...next.faceoff, winner } };
  if (allRevealed(next)) return recorded(g, finish(g, next, winner));
  return recorded(g, { ...g, round: { ...next, stage: 'choose' } });
}

/** The face-off winners play the question, or pass it to the other team. */
export function choose(g: FeudGame, play: boolean): FeudGame {
  const r = g.round;
  if (!r || r.stage !== 'choose' || r.faceoff.winner === null) return g;
  const control = play ? r.faceoff.winner : other(r.faceoff.winner);
  return recorded(g, { ...g, round: { ...r, stage: 'play', control, strikes: 0 } });
}

/** Team member who answers now (members take turns). */
export function currentAnswerer(g: FeudGame): string | null {
  const r = g.round;
  if (!r || r.stage !== 'play' || r.control === null) return null;
  return memberAt(g.teams[r.control], g.answerIdx[r.control]);
}

const nextAnswerer = (g: FeudGame, t: TeamIdx): [number, number] => {
  const a: [number, number] = [...g.answerIdx];
  a[t] += 1;
  return a;
};

/** During play: the answer is on the board. Clearing the board wins the round. */
export function playAnswer(g: FeudGame, index: number): FeudGame {
  const r = g.round;
  if (!r || r.stage !== 'play' || r.control === null || !canReveal(r, index)) return g;
  const next = reveal(r, index);
  const base = { ...g, answerIdx: nextAnswerer(g, r.control) };
  if (allRevealed(next)) return recorded(g, finish(base, next, r.control));
  return recorded(g, { ...base, round: next });
}

/** During play: a wrong answer. The third strike hands the other team one chance to steal. */
export function strike(g: FeudGame): FeudGame {
  const r = g.round;
  if (!r || r.stage !== 'play' || r.control === null) return g;
  const strikes = r.strikes + 1;
  return recorded(g, {
    ...g,
    answerIdx: nextAnswerer(g, r.control),
    round: { ...r, strikes, stage: strikes >= STRIKES ? 'steal' : 'play' },
  });
}

/** The other team's single steal answer: right takes the whole pot, wrong leaves it to the playing team. */
export function stealAnswer(g: FeudGame, index: number | null): FeudGame {
  const r = g.round;
  if (!r || r.stage !== 'steal' || r.control === null) return g;
  if (index === null) return recorded(g, finish(g, r, r.control));
  if (!canReveal(r, index)) return g;
  return recorded(g, finish(g, reveal(r, index), other(r.control), true));
}

/** After the round: show the remaining answers (no points). */
export function showAll(g: FeudGame): FeudGame {
  const r = g.round;
  if (!r || r.stage !== 'result') return g;
  return { ...g, round: { ...r, shownAll: true } };
}

/** After the last round's result. */
export function endFeud(g: FeudGame): FeudGame {
  if (g.round?.stage !== 'result' || !isLastRound(g)) return g;
  return { ...g, phase: 'end', undo: [], points: scoreFeud(g.teams, g.scores, g.roundsWon) };
}

/** null = tie. */
export function feudWinner(scores: [number, number]): TeamIdx | null {
  if (scores[0] === scores[1]) return null;
  return scores[0] > scores[1] ? 0 : 1;
}

/**
 * Scoreboard points (DECISIONS): every team member +1 per round the team won,
 * and +2 more for the team with the higher total (a tie with points: both). The host gets nothing.
 */
export function scoreFeud(
  teams: [Team, Team],
  scores: [number, number],
  roundsWon: [number, number],
): Record<string, number> {
  const w = feudWinner(scores);
  const out: Record<string, number> = {};
  teams.forEach((t, i) => {
    const bonus = w === i || (w === null && scores[0] > 0) ? 2 : 0;
    for (const pid of t.playerIds) out[pid] = roundsWon[i]! + bonus;
  });
  return out;
}
