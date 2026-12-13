import type { Player } from '../../db/types';
import type { RevealState } from '../reveal/engine';
import type { TieRule, VoteMode, VoteState } from '../vote/engine';

export type MafiaRole = 'mafia' | 'godfather' | 'doctor' | 'detective' | 'citizen' | 'hunter' | 'jester';
export type Team = 'mafia' | 'town' | 'jester';
export type Winner = Team;

export interface MafiaConfig {
  /** Mafia team size including the godfather; null = automatic max(1, floor(n/4)). */
  mafiaCount: number | null;
  doctors: number;
  detectives: number;
  godfather: boolean;
  hunter: boolean;
  jester: boolean;
  narrator: 'app' | 'human';
  revealRoleOnExit: boolean;
  doctorSelf: 'once' | 'never';
  announceSave: boolean;
  discussionMs: number | null;
  voteMode: VoteMode;
  /** Day-vote ties: one revote among the tied, then nobody / random. 'none-direct' = no revote. */
  tie: 'revote-none' | 'revote-random' | 'none-direct';
}

export const DEFAULT_MAFIA_CONFIG: MafiaConfig = {
  mafiaCount: null,
  doctors: 1,
  detectives: 1,
  godfather: false,
  hunter: false,
  jester: false,
  narrator: 'app',
  revealRoleOnExit: true,
  doctorSelf: 'once',
  announceSave: true,
  discussionMs: 180_000,
  voteMode: 'secret',
  tie: 'revote-none',
};

export function tieSetup(tie: MafiaConfig['tie']): { revote: boolean; tieRule: TieRule } {
  return { revote: tie !== 'none-direct', tieRule: tie === 'revote-random' ? 'random' : 'none' };
}

/** One night's choices. Keys are the acting players. */
export interface NightActions {
  mafiaPicks: Record<string, string>;
  doctorSaves: Record<string, string>;
  checks: Record<string, string>;
  /** Fake question for players without a night action («مين بتشك فيه؟»). Fun stats only. */
  suspicions: Record<string, string>;
}

export const emptyActions = (): NightActions => ({
  mafiaPicks: {},
  doctorSaves: {},
  checks: {},
  suspicions: {},
});

export interface Check {
  night: number;
  detectiveId: string;
  targetId: string;
  isMafia: boolean;
}

export interface NightOutcome {
  night: number;
  mafiaTarget: string | null;
  killed: string | null;
  saved: boolean;
  /** Doctors whose protection stopped the kill. */
  savers: string[];
  checks: Check[];
}

export interface NightState {
  night: number;
  /** App narrator: every living player in a new random order. */
  order: string[];
  index: number;
  step: 'pass' | 'panel' | 'done';
  /** Human narrator: index into the narrator script. */
  scriptIndex: number;
  actions: NightActions;
}

export type DeathCause = 'night' | 'vote' | 'hunter';

export type MafiaPhase =
  'reveal' | 'handToNarrator' | 'night' | 'morning' | 'day' | 'vote' | 'voteResult' | 'hunter' | 'end';

export interface MafiaGame {
  groupId: string;
  gameNo: number;
  /** Playing players (never the human narrator), seating order. */
  players: Player[];
  narrator: Player | null;
  config: MafiaConfig;
  roles: Record<string, MafiaRole>;
  phase: MafiaPhase;
  reveal: RevealState;
  night: NightState | null;
  lastNight: NightOutcome | null;
  vote: VoteState | null;
  /** Result of the last day vote. */
  lastEliminated: { id: string | null; day: number } | null;
  /** Pending hunter shot and where the game continues afterwards. */
  hunter: { hunterId: string; then: 'day' | 'night' } | null;
  day: number;
  dead: Record<string, { cause: DeathCause; at: number }>;
  history: {
    nights: NightOutcome[];
    /** Final ballots per day (secret voting only). */
    dayBallots: Record<string, string>[];
    suspicions: Record<string, string>[];
    doctorTargets: { night: number; doctorId: string; targetId: string }[];
  };
  winner: Winner | null;
  points: Record<string, number> | null;
  recorded: boolean;
}
