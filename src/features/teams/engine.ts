import type { Bi } from '../../db/types';
import { cryptoRng, shuffle, type Rng } from '../../lib/random';

/** A team in Errate es or the survey duel. Team ids are stable: "t0", "t1", … */
export interface Team {
  id: string;
  name: Bi;
  color: string;
  playerIds: string[];
}

export const TEAM_STYLES: { name: Bi; color: string }[] = [
  { name: { ar: 'الفريق الأحمر', de: 'Team Rot' }, color: '#d6453d' },
  { name: { ar: 'الفريق الأزرق', de: 'Team Blau' }, color: '#2f7de1' },
  { name: { ar: 'الفريق الأخضر', de: 'Team Grün' }, color: '#2fa36b' },
  { name: { ar: 'الفريق الأصفر', de: 'Team Gelb' }, color: '#e0a526' },
];

/** Random, balanced split: team sizes differ by at most one. */
export function splitTeams(playerIds: readonly string[], count: number, rng: Rng = cryptoRng): string[][] {
  const out: string[][] = Array.from({ length: count }, () => []);
  shuffle(playerIds, rng).forEach((id, i) => out[i % count]!.push(id));
  return out;
}

export function makeTeams(groups: readonly string[][]): Team[] {
  return groups.map((playerIds, i) => ({ id: `t${i}`, ...TEAM_STYLES[i]!, playerIds: [...playerIds] }));
}

/** Manual editing: move one player to another team. */
export function moveToTeam(groups: readonly string[][], playerId: string, to: number): string[][] {
  return groups.map((g, i) => {
    const rest = g.filter((id) => id !== playerId);
    return i === to ? [...rest, playerId] : rest;
  });
}

/**
 * Keeps an edited split in step with the roster: drops players who left,
 * puts newcomers into the smallest team, and fits the team count.
 */
export function reconcileTeams(
  groups: readonly string[][],
  playerIds: readonly string[],
  count: number,
): string[][] {
  const keep = new Set(playerIds);
  const out: string[][] = Array.from({ length: count }, (_, i) =>
    (groups[i] ?? []).filter((id) => keep.has(id)),
  );
  // players from removed teams, and new players, join the smallest team
  const placed = new Set(out.flat());
  for (const id of playerIds) {
    if (placed.has(id)) continue;
    const smallest = out.reduce((best, g, i) => (g.length < out[best]!.length ? i : best), 0);
    out[smallest]!.push(id);
    placed.add(id);
  }
  return out;
}

/** Arabic error for the setup screen, or null when every team has enough players. */
export function teamsError(groups: readonly string[][], minPerTeam: number): string | null {
  if (groups.some((g) => g.length < minPerTeam)) {
    return minPerTeam === 1
      ? 'كل فريق لازم يكون فيه لاعب واحد على الأقل'
      : `كل فريق لازم يكون فيه ${minPerTeam} لاعبين على الأقل`;
  }
  return null;
}
