import type { Player } from '../../db/types';
import type { RevealState } from '../reveal/engine';
import type { VoteState } from '../vote/engine';

export type Difficulty = 'easy' | 'medium' | 'hard' | 'mixed';

export interface ImpostorConfig {
  categoryIds: string[];
  impostorCount: number;
  /** 0 = no hint, 1 = vague, 2 = a bit clearer. */
  hintLevel: 0 | 1 | 2;
  showCategory: boolean;
  impostorsKnowEachOther: boolean;
  wordRounds: 1 | 2 | 3;
  difficulty: Difficulty;
  /** «المتخفّي»: impostors get a related word and don't know they are the impostor. */
  undercover: boolean;
  voteMode: 'secret' | 'open';
  /** null = no discussion timer. */
  discussionMs: number | null;
  /** null = no per-player timer in the word round. */
  perPlayerMs: number | null;
}

export const DEFAULT_IMPOSTOR_CONFIG: ImpostorConfig = {
  categoryIds: [],
  impostorCount: 1,
  hintLevel: 0,
  showCategory: true,
  impostorsKnowEachOther: false,
  wordRounds: 1,
  difficulty: 'mixed',
  undercover: false,
  voteMode: 'secret',
  discussionMs: 120_000,
  perPlayerMs: null,
};

export interface ImpostorRound {
  wordId: string;
  /** Undercover mode: the related word the impostors see. */
  undercoverWordId: string | null;
  categoryId: string;
  impostorIds: string[];
  speakingOrder: string[];
  /** Six shuffled word ids for the impostors' guess (empty in undercover mode). */
  options: string[];
}

export type ImpostorPhase =
  'reveal' | 'words' | 'discuss' | 'vote' | 'unmask' | 'guess' | 'guessReveal' | 'score';

export interface ImpostorGame {
  groupId: string;
  players: Player[];
  config: ImpostorConfig;
  roundNo: number;
  round: ImpostorRound;
  phase: ImpostorPhase;
  reveal: RevealState;
  wordTurn: { round: number; index: number };
  vote: VoteState | null;
  /** Which impostor (index in round.impostorIds) is guessing. */
  guessIndex: number;
  guesses: Record<string, string>;
  points: Record<string, number> | null;
  /** Points were added to the evening's scoreboard. */
  recorded: boolean;
}
