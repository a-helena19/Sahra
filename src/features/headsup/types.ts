import type { Player } from '../../db/types';
import type { TimerState } from '../../lib/timing';
import type { Difficulty } from '../impostor/types';
import type { Team } from '../teams/engine';

/** How the team gives clues (only changes the instruction on screen). */
export type HeadsUpMode = 'describe' | 'act' | 'oneWord';

export interface HeadsUpConfig {
  teamCount: 2 | 3 | 4;
  mode: HeadsUpMode;
  turnMs: 30_000 | 60_000 | 90_000;
  /** Turns per team. */
  rounds: number;
  /** Tilt the phone (down = correct, up = skip) in addition to the buttons. */
  tilt: boolean;
  categoryIds: string[];
  difficulty: Difficulty;
}

export const DEFAULT_HEADSUP_CONFIG: HeadsUpConfig = {
  teamCount: 2,
  mode: 'describe',
  turnMs: 60_000,
  rounds: 3,
  tilt: false,
  categoryIds: [],
  difficulty: 'mixed',
};

export interface TurnResult {
  wordId: string;
  ok: boolean;
}

export interface HeadsUpTurn {
  teamIndex: number;
  /** The player with the phone on their forehead, who guesses. */
  holderId: string;
  /** Words prepared for this turn, least recently used first. */
  queue: string[];
  /** Index of the word on screen. */
  pos: number;
  results: TurnResult[];
  timer: TimerState;
}

export interface HeadsUpGame {
  groupId: string;
  gameNo: number;
  players: Player[];
  config: HeadsUpConfig;
  teams: Team[];
  /** 'ready': hand the phone to the next holder · 'playing' · 'review': fix taps, then next team. */
  phase: 'ready' | 'playing' | 'review' | 'end';
  /** 1-based; every team plays once per round. */
  round: number;
  teamIndex: number;
  /** Next holder per team (index into its players, wraps around). */
  holderIdx: Record<string, number>;
  turn: HeadsUpTurn | null;
  /** Correct words per team. */
  scores: Record<string, number>;
  history: { round: number; teamId: string; holderId: string; results: TurnResult[] }[];
  /** Words shown in this game, so a later turn never repeats them. */
  usedWordIds: string[];
  lastCategoryId: string | null;
  points: Record<string, number> | null;
  recorded: boolean;
}
