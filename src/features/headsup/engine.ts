import type { Player } from '../../db/types';
import type { Word } from '../../data/words';
import { cryptoRng, type Rng } from '../../lib/random';
import { createTimer, pause, remaining, resume, start } from '../../lib/timing';
import { pickWord } from '../impostor/wordPicker';
import type { Team } from '../teams/engine';
import type { HeadsUpConfig, HeadsUpGame } from './types';

export const MIN_HEADSUP_PLAYERS = 4;
export const MIN_PER_TEAM = 2;
/** Enough words for a fast team in 90 s. */
export const QUEUE_SIZE = 40;

export function validateHeadsUp(n: number, c: HeadsUpConfig): string | null {
  if (n < MIN_HEADSUP_PLAYERS) return `خمّنها تحتاج ${MIN_HEADSUP_PLAYERS} لاعبين على الأقل`;
  if (n < c.teamCount * MIN_PER_TEAM)
    return `${c.teamCount} فرق تحتاج ${c.teamCount * MIN_PER_TEAM} لاعبين على الأقل`;
  if (c.categoryIds.length === 0) return 'اختر فئة واحدة على الأقل';
  return null;
}

export function newHeadsUpGame(
  groupId: string,
  players: Player[],
  config: HeadsUpConfig,
  teams: Team[],
  gameNo = 1,
): HeadsUpGame {
  return {
    groupId,
    gameNo,
    players,
    config,
    teams,
    phase: 'ready',
    round: 1,
    teamIndex: 0,
    holderIdx: Object.fromEntries(teams.map((t) => [t.id, 0])),
    turn: null,
    scores: Object.fromEntries(teams.map((t) => [t.id, 0])),
    history: [],
    usedWordIds: [],
    lastCategoryId: null,
    points: null,
    recorded: false,
  };
}

export const currentTeam = (g: HeadsUpGame): Team => g.teams[g.teamIndex]!;

/** Team members take turns holding the phone. */
export function nextHolder(g: HeadsUpGame): string {
  const t = currentTeam(g);
  return t.playerIds[g.holderIdx[t.id]! % t.playerIds.length]!;
}

/**
 * Words for one turn, least recently used first (spec «خوارزمية عدم التكرار»),
 * never repeating a word from this game, and alternating categories when several are chosen.
 */
export function buildQueue(
  words: readonly Word[],
  opts: Pick<HeadsUpConfig, 'categoryIds' | 'difficulty'> & { lastCategoryId: string | null },
  usage: ReadonlyMap<string, number>,
  exclude: readonly string[],
  count = QUEUE_SIZE,
  rng: Rng = cryptoRng,
): string[] {
  const local = new Map(usage);
  // Excluded and already-queued words count as "just used": picked only once everything else is.
  let stamp = Number.MAX_SAFE_INTEGER - exclude.length - count - 1;
  for (const id of exclude) local.set(id, stamp++);
  const out: string[] = [];
  let last = opts.lastCategoryId;
  const pool = words.filter((w) => opts.categoryIds.includes(w.categoryId));
  const n = Math.min(count, pool.length);
  for (let i = 0; i < n; i++) {
    const w = pickWord(words, { ...opts, lastCategoryId: last }, local, rng);
    out.push(w.id);
    local.set(w.id, stamp++);
    last = w.categoryId;
  }
  return out;
}

export function startTurn(g: HeadsUpGame, queue: string[], now: number): HeadsUpGame {
  if (g.phase !== 'ready' || queue.length === 0) return g;
  return {
    ...g,
    phase: 'playing',
    turn: {
      teamIndex: g.teamIndex,
      holderId: nextHolder(g),
      queue,
      pos: 0,
      results: [],
      timer: start(createTimer(g.config.turnMs), now),
    },
  };
}

export const currentWordId = (g: HeadsUpGame): string | null =>
  g.phase === 'playing' && g.turn ? (g.turn.queue[g.turn.pos] ?? null) : null;

const toReview = (g: HeadsUpGame): HeadsUpGame => ({
  ...g,
  phase: 'review',
  turn: g.turn && { ...g.turn, timer: { ...g.turn.timer, status: 'done', endsAt: null, remainingMs: 0 } },
});

/** «صح» or «تخطّي». A tap after the time ran out does not count. */
export function answer(g: HeadsUpGame, ok: boolean, now: number): HeadsUpGame {
  const t = g.turn;
  if (g.phase !== 'playing' || !t || t.timer.status !== 'running') return g;
  if (remaining(t.timer, now) === 0) return toReview(g);
  const wordId = t.queue[t.pos]!;
  const next: HeadsUpGame = {
    ...g,
    usedWordIds: g.usedWordIds.includes(wordId) ? g.usedWordIds : [...g.usedWordIds, wordId],
    lastCategoryId: wordId.replace(/-\d+$/, ''),
    turn: { ...t, pos: t.pos + 1, results: [...t.results, { wordId, ok }] },
  };
  return t.pos + 1 >= t.queue.length ? toReview(next) : next;
}

/** Call on every tick: when the time is up the turn goes to review. */
export function tickTurn(g: HeadsUpGame, now: number): HeadsUpGame {
  const t = g.turn;
  if (g.phase !== 'playing' || !t || t.timer.status !== 'running') return g;
  if (remaining(t.timer, now) > 0) return g;
  // the word on screen when time ran out was seen too
  const shown = t.queue[t.pos];
  const used = shown && !g.usedWordIds.includes(shown) ? [...g.usedWordIds, shown] : g.usedWordIds;
  return toReview({ ...g, usedWordIds: used });
}

export function pauseTurn(g: HeadsUpGame, now: number): HeadsUpGame {
  if (g.phase !== 'playing' || !g.turn) return g;
  return { ...g, turn: { ...g.turn, timer: pause(g.turn.timer, now) } };
}

export function resumeTurn(g: HeadsUpGame, now: number): HeadsUpGame {
  if (g.phase !== 'playing' || !g.turn) return g;
  return { ...g, turn: { ...g.turn, timer: resume(g.turn.timer, now) } };
}

/** Review screen: fix a wrong tap. */
export function toggleResult(g: HeadsUpGame, i: number): HeadsUpGame {
  if (g.phase !== 'review' || !g.turn?.results[i]) return g;
  const results = g.turn.results.map((r, j) => (j === i ? { ...r, ok: !r.ok } : r));
  return { ...g, turn: { ...g.turn, results } };
}

export const correctCount = (results: { ok: boolean }[]): number => results.filter((r) => r.ok).length;

/** Count the turn, pass to the next team; after the last turn of the last round the game ends. */
export function endTurn(g: HeadsUpGame): HeadsUpGame {
  const t = g.turn;
  if (g.phase !== 'review' || !t) return g;
  const team = g.teams[t.teamIndex]!;
  const scores = { ...g.scores, [team.id]: g.scores[team.id]! + correctCount(t.results) };
  const history = [
    ...g.history,
    { round: g.round, teamId: team.id, holderId: t.holderId, results: t.results },
  ];
  const holderIdx = { ...g.holderIdx, [team.id]: g.holderIdx[team.id]! + 1 };
  const wraps = g.teamIndex + 1 >= g.teams.length;
  const round = wraps ? g.round + 1 : g.round;
  const base = {
    ...g,
    scores,
    history,
    holderIdx,
    turn: null,
    teamIndex: wraps ? 0 : g.teamIndex + 1,
    round,
  };
  if (round > g.config.rounds) {
    const done = { ...base, round: g.config.rounds, phase: 'end' as const };
    return { ...done, points: scoreHeadsUp(done.teams, scores) };
  }
  return { ...base, phase: 'ready' };
}

/** Teams with the most correct words (empty when nobody scored). */
export function winningTeams(teams: Team[], scores: Record<string, number>): Team[] {
  const best = Math.max(...teams.map((t) => scores[t.id] ?? 0));
  return best > 0 ? teams.filter((t) => scores[t.id] === best) : [];
}

/** Spec: +1 per team member for every correct word, +2 more for the winning team (ties: all of them). */
export function scoreHeadsUp(teams: Team[], scores: Record<string, number>): Record<string, number> {
  const winners = new Set(winningTeams(teams, scores).map((t) => t.id));
  const out: Record<string, number> = {};
  for (const t of teams)
    for (const pid of t.playerIds) out[pid] = (scores[t.id] ?? 0) + (winners.has(t.id) ? 2 : 0);
  return out;
}

/** After iOS kills the app mid-turn, the clock must not have kept running. */
export function onResumeHeadsUp(g: HeadsUpGame, now: number): HeadsUpGame {
  return pauseTurn(g, now);
}
