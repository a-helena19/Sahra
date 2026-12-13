import type { Player } from '../../db/types';
import type { Word } from '../../data/words';
import { cryptoRng, pickOne, sample, shuffle, type Rng } from '../../lib/random';
import { startReveal } from '../reveal/engine';
import { startVote, type VoteResult } from '../vote/engine';
import { pickDistractors, pickUndercoverWord, pickWord } from './wordPicker';
import type { ImpostorConfig, ImpostorGame, ImpostorRound } from './types';

export const MIN_IMPOSTOR_PLAYERS = 3;

/** Spec: 1 … floor((n − 1) / 2). */
export function maxImpostors(n: number): number {
  return Math.max(1, Math.floor((n - 1) / 2));
}

export function validateConfig(n: number, c: ImpostorConfig): string | null {
  if (n < MIN_IMPOSTOR_PLAYERS) return `تحتاج ${MIN_IMPOSTOR_PLAYERS} لاعبين على الأقل`;
  if (c.categoryIds.length === 0) return 'اختر فئة واحدة على الأقل';
  if (c.impostorCount < 1 || c.impostorCount > maxImpostors(n))
    return `عدد الامبوسترز بين 1 و ${maxImpostors(n)}`;
  return null;
}

export function pickImpostors(playerIds: readonly string[], count: number, rng: Rng = cryptoRng): string[] {
  return sample(playerIds, count, rng);
}

/** Seating order, starting with a random non-impostor (spec: the impostor never starts round 1). */
export function pickSpeakingOrder(
  seating: readonly string[],
  impostorIds: readonly string[],
  rng: Rng = cryptoRng,
): string[] {
  const regulars = seating.filter((id) => !impostorIds.includes(id));
  const first = pickOne(regulars.length ? regulars : seating, rng);
  const i = seating.indexOf(first);
  return [...seating.slice(i), ...seating.slice(0, i)];
}

export function createRound(
  players: readonly Player[],
  config: ImpostorConfig,
  allWords: readonly Word[],
  usage: ReadonlyMap<string, number>,
  lastCategoryId: string | null,
  rng: Rng = cryptoRng,
): ImpostorRound {
  const word = pickWord(
    allWords,
    { categoryIds: config.categoryIds, difficulty: config.difficulty, lastCategoryId },
    usage,
    rng,
  );
  const ids = players.map((p) => p.id);
  const impostorIds = pickImpostors(ids, config.impostorCount, rng);
  return {
    wordId: word.id,
    undercoverWordId: config.undercover ? pickUndercoverWord(word, allWords, rng).id : null,
    categoryId: word.categoryId,
    impostorIds,
    speakingOrder: pickSpeakingOrder(ids, impostorIds, rng),
    options: config.undercover
      ? []
      : shuffle([word, ...pickDistractors(word, allWords, 5, rng)], rng).map((w) => w.id),
  };
}

export function newGame(
  groupId: string,
  players: Player[],
  config: ImpostorConfig,
  round: ImpostorRound,
  roundNo = 1,
): ImpostorGame {
  return {
    groupId,
    players,
    config,
    roundNo,
    round,
    phase: 'reveal',
    reveal: startReveal(players.map((p) => p.id)),
    wordTurn: { round: 1, index: 0 },
    vote: null,
    guessIndex: 0,
    guesses: {},
    points: null,
    recorded: false,
  };
}

/** What a player's card shows. Impostors never get the word (except the related word in undercover mode). */
export type CardView =
  | { kind: 'word'; wordId: string; categoryId: string }
  | {
      kind: 'impostor';
      categoryId: string | null;
      hint: { ar: string; de: string } | null;
      partners: string[];
    };

export function cardFor(game: ImpostorGame, playerId: string, word: Word): CardView {
  const { round, config } = game;
  if (!round.impostorIds.includes(playerId))
    return { kind: 'word', wordId: round.wordId, categoryId: round.categoryId };
  if (config.undercover)
    return { kind: 'word', wordId: round.undercoverWordId!, categoryId: round.categoryId };
  const hint =
    config.hintLevel === 0 ? null : (word.hints.find((h) => h.level === config.hintLevel)?.text ?? null);
  return {
    kind: 'impostor',
    categoryId: config.showCategory ? round.categoryId : null,
    hint,
    partners: config.impostorsKnowEachOther ? round.impostorIds.filter((id) => id !== playerId) : [],
  };
}

// ---- phase transitions (pure) ----

export function afterReveal(g: ImpostorGame): ImpostorGame {
  return { ...g, phase: 'words', wordTurn: { round: 1, index: 0 } };
}

export function nextSpeaker(g: ImpostorGame): ImpostorGame {
  const n = g.round.speakingOrder.length;
  let { round, index } = g.wordTurn;
  index++;
  if (index >= n) {
    index = 0;
    round++;
  }
  if (round > g.config.wordRounds) return g.config.discussionMs ? { ...g, phase: 'discuss' } : toVote(g);
  return { ...g, wordTurn: { round, index } };
}

export function toVote(g: ImpostorGame): ImpostorGame {
  const ids = g.players.map((p) => p.id);
  return {
    ...g,
    phase: 'vote',
    vote: startVote({
      mode: g.config.voteMode,
      voterIds: ids,
      candidateIds: ids,
      allowSelf: false,
      revote: true,
      tieRule: 'none',
    }),
  };
}

export function afterVote(g: ImpostorGame): ImpostorGame {
  return { ...g, phase: 'unmask' };
}

export function afterUnmask(g: ImpostorGame): ImpostorGame {
  if (g.config.undercover) return toScore(g);
  return { ...g, phase: 'guess', guessIndex: 0, guesses: {} };
}

export function submitGuess(g: ImpostorGame, impostorId: string, wordId: string): ImpostorGame {
  if (g.phase !== 'guess' || g.round.impostorIds[g.guessIndex] !== impostorId) return g;
  if (!g.round.options.includes(wordId)) return g;
  const guesses = { ...g.guesses, [impostorId]: wordId };
  const guessIndex = g.guessIndex + 1;
  if (guessIndex < g.round.impostorIds.length) return { ...g, guesses, guessIndex };
  return { ...g, guesses, guessIndex, phase: 'guessReveal' };
}

export function toScore(g: ImpostorGame): ImpostorGame {
  const result = g.vote?.result;
  if (!result) throw new Error('toScore: no vote result');
  return {
    ...g,
    phase: 'score',
    points: scoreImpostorRound({
      playerIds: g.players.map((p) => p.id),
      impostorIds: g.round.impostorIds,
      vote: result,
      guesses: g.guesses,
      wordId: g.round.wordId,
      undercover: g.config.undercover,
    }),
  };
}

// ---- scoring ----

export interface ScoreInput {
  playerIds: readonly string[];
  impostorIds: readonly string[];
  vote: VoteResult;
  guesses: Readonly<Record<string, string>>;
  wordId: string;
  undercover: boolean;
}

/**
 * Spec scoring:
 * - regular player who voted for an impostor: +1 (final-round ballots; open voting has no ballots)
 * - every regular player, if the top-voted player is an impostor: +1
 * - impostor who was not the top-voted player: +3 (undercover: +4)
 * - impostor who guessed the word (even if exposed): +2 (no guessing in undercover mode)
 * A tie that survives the revote exposes nobody.
 */
export function scoreImpostorRound(r: ScoreInput): Record<string, number> {
  const exposed = r.vote.winner;
  const topIsImpostor = exposed !== null && r.impostorIds.includes(exposed);
  const pts: Record<string, number> = {};
  for (const id of r.playerIds) {
    let p = 0;
    if (r.impostorIds.includes(id)) {
      if (exposed !== id) p += r.undercover ? 4 : 3;
      if (!r.undercover && r.guesses[id] === r.wordId) p += 2;
    } else {
      const ballot = r.vote.ballots[id];
      if (ballot !== undefined && r.impostorIds.includes(ballot)) p += 1;
      if (topIsImpostor) p += 1;
    }
    pts[id] = p;
  }
  return pts;
}
