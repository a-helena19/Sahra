import type { Player } from '../../db/types';
import type { Team } from '../teams/engine';

export interface FeudConfig {
  rounds: 3 | 4 | 5 | 6;
  /** The last round counts double. */
  doubleLast: boolean;
  /** Face-off on the phone: two big buttons, first tap wins. Off: the host decides who was first. */
  buzzer: boolean;
}

export const DEFAULT_FEUD_CONFIG: FeudConfig = { rounds: 5, doubleLast: true, buzzer: true };

export type TeamIdx = 0 | 1;

/** 'buzz' → 'faceoff' → 'choose' (play or pass) → 'play' → ('steal') → 'result'. */
export type FeudStage = 'buzz' | 'faceoff' | 'choose' | 'play' | 'steal' | 'result';

export interface FeudRound {
  no: number;
  questionId: string;
  /** Points of each answer, most popular first (copied from the question). */
  values: number[];
  multiplier: 1 | 2;
  stage: FeudStage;
  /** Answer indices in the order they were revealed. */
  revealed: number[];
  faceoff: {
    playerIds: [string, string];
    first: TeamIdx | null;
    /** null = not on the board. */
    attempts: { team: TeamIdx; index: number | null }[];
    winner: TeamIdx | null;
  };
  control: TeamIdx | null;
  strikes: number;
  /** Sum of revealed answers (before the multiplier). */
  pot: number;
  winner: TeamIdx | null;
  stolen: boolean;
  /** After the round: the rest of the board is shown (no points). */
  shownAll: boolean;
}

type Snapshot = Pick<FeudGame, 'round' | 'scores' | 'roundsWon' | 'faceoffIdx' | 'answerIdx'>;

export interface FeudGame {
  groupId: string;
  gameNo: number;
  /** Everyone, host included (for names). */
  players: Player[];
  hostId: string;
  config: FeudConfig;
  teams: [Team, Team];
  scores: [number, number];
  roundsWon: [number, number];
  /** Next face-off player per team. */
  faceoffIdx: [number, number];
  /** Next answering player per team during play. */
  answerIdx: [number, number];
  usedQuestionIds: string[];
  round: FeudRound | null;
  /** Host mistakes: «تراجع» restores the previous state within the round. */
  undo: Snapshot[];
  phase: 'round' | 'end';
  points: Record<string, number> | null;
  recorded: boolean;
}
