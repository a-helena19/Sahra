import type { Bi, Player } from '../../db/types';
import type { RevealState } from '../reveal/engine';
import type { VoteState } from '../vote/engine';

/** Phase-1 test round: reveal cards → timer → vote → result. Not scored. */
export interface DemoGame {
  groupId: string;
  players: Player[];
  cards: Record<string, Bi>;
  phase: 'reveal' | 'discuss' | 'vote' | 'finished';
  reveal: RevealState;
  vote: VoteState | null;
  voteMode: 'secret' | 'open';
}
