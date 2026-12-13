export type Bi = { ar: string; de: string };

export interface Player {
  id: string;
  name: string;
  color: string;
}

export interface Group {
  id: string;
  name: string;
  /** Seating order. */
  playerIds: string[];
  /** Players in this group who are not playing today (toggle off). Not in the spec model; see DECISIONS.md. */
  inactiveIds: string[];
  updatedAt: number;
}

export type GameId = 'mafia' | 'impostor' | 'headsup' | 'whoAmong' | 'wouldYouRather';

export interface RoundLog {
  id: string;
  game: GameId;
  at: number;
  points: Record<string, number>;
  summary: Bi;
}

/** One evening: collects points across all games. */
export interface Session {
  id: string;
  groupId: string;
  startedAt: number;
  scores: Record<string, number>;
  rounds: RoundLog[];
}

export interface Usage {
  itemId: string;
  lastUsedAt: number;
  timesUsed: number;
}

export interface SettingRow {
  key: string;
  value: unknown;
}
