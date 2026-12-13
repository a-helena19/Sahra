import { useEffect } from 'react';
import { useDbQuery } from './live';
import { db } from './dexie';
import { getSetting, setSetting } from './settings';
import type { Group, Player } from './types';
import { nextColor } from '../features/players/colors';
import { checkName, nameKey, type NameCheck } from '../features/players/names';
import { cryptoRng, randomId, shuffle, type Rng } from '../lib/random';

export const DEFAULT_GROUP_NAME = 'مجموعتي';

/** Current group, created on first use. */
export async function ensureCurrentGroup(): Promise<Group> {
  return db.transaction('rw', db.groups, db.settings, async () => {
    const id = await getSetting('currentGroupId');
    const existing = id ? await db.groups.get(id) : undefined;
    if (existing) return existing;
    const first = await db.groups.orderBy('updatedAt').last();
    if (first) {
      await setSetting('currentGroupId', first.id);
      return first;
    }
    return createGroup(DEFAULT_GROUP_NAME);
  });
}

export async function createGroup(name: string, playerIds: string[] = []): Promise<Group> {
  const group: Group = {
    id: randomId(),
    name: name.trim() || DEFAULT_GROUP_NAME,
    playerIds,
    inactiveIds: [],
    updatedAt: Date.now(),
  };
  await db.groups.add(group);
  await setSetting('currentGroupId', group.id);
  return group;
}

export async function selectGroup(groupId: string): Promise<void> {
  await setSetting('currentGroupId', groupId);
}

export async function renameGroup(groupId: string, name: string): Promise<void> {
  const n = name.trim();
  if (n) await db.groups.update(groupId, { name: n, updatedAt: Date.now() });
}

/** Deletes a group (players stay known). Always leaves at least one group. */
export async function deleteGroup(groupId: string): Promise<void> {
  await db.transaction('rw', db.groups, db.settings, async () => {
    await db.groups.delete(groupId);
    if ((await getSetting('currentGroupId')) === groupId) {
      const other = await db.groups.orderBy('updatedAt').last();
      await setSetting('currentGroupId', other?.id ?? null);
    }
  });
  await ensureCurrentGroup();
}

/**
 * Adds a name to a group. Names are unique inside a group.
 * A name already known from another group reuses that player (same colour, same scores).
 */
export async function addPlayerToGroup(groupId: string, rawName: string): Promise<NameCheck> {
  return db.transaction('rw', db.groups, db.players, async () => {
    const group = await db.groups.get(groupId);
    if (!group) throw new Error('group not found');
    const members = (await db.players.bulkGet(group.playerIds)).filter((p): p is Player => !!p);
    const check = checkName(
      rawName,
      members.map((p) => p.name),
    );
    if (!check.ok) return check;

    const key = nameKey(check.name);
    let player = (await db.players.toArray()).find((p) => nameKey(p.name) === key);
    if (!player || members.some((m) => m.color === player!.color)) {
      const color = nextColor(members.map((m) => m.color));
      if (player) await db.players.update(player.id, { color });
      player = player ? { ...player, color } : { id: randomId(), name: check.name, color };
      await db.players.put(player);
    }
    await db.groups.update(groupId, { playerIds: [...group.playerIds, player.id], updatedAt: Date.now() });
    return check;
  });
}

export async function removeFromGroup(groupId: string, playerId: string): Promise<void> {
  const g = await db.groups.get(groupId);
  if (!g) return;
  await db.groups.update(groupId, {
    playerIds: g.playerIds.filter((id) => id !== playerId),
    inactiveIds: g.inactiveIds.filter((id) => id !== playerId),
    updatedAt: Date.now(),
  });
}

export async function setPlaying(groupId: string, playerId: string, playing: boolean): Promise<void> {
  const g = await db.groups.get(groupId);
  if (!g) return;
  const off = new Set(g.inactiveIds);
  if (playing) off.delete(playerId);
  else off.add(playerId);
  await db.groups.update(groupId, { inactiveIds: [...off], updatedAt: Date.now() });
}

export async function reorderGroup(groupId: string, playerIds: string[]): Promise<void> {
  const g = await db.groups.get(groupId);
  if (!g) return;
  const same = playerIds.length === g.playerIds.length && playerIds.every((id) => g.playerIds.includes(id));
  if (!same) throw new Error('reorderGroup: ids must be a permutation of the group');
  await db.groups.update(groupId, { playerIds, updatedAt: Date.now() });
}

/** «ترتيب عشوائي» for the seating order. */
export async function shuffleGroup(groupId: string, rng: Rng = cryptoRng): Promise<void> {
  const g = await db.groups.get(groupId);
  if (g) await reorderGroup(groupId, shuffle(g.playerIds, rng));
}

export interface RosterEntry extends Player {
  playing: boolean;
}

export interface Roster {
  group: Group;
  groups: Group[];
  entries: RosterEntry[];
  /** Playing today, in seating order. */
  playing: Player[];
}

/** Read-only (safe inside liveQuery). Undefined until ensureCurrentGroup() has run once. */
export async function readRoster(): Promise<Roster | undefined> {
  const id = await getSetting('currentGroupId');
  const group = id ? await db.groups.get(id) : undefined;
  if (!group) return undefined;
  const groups = await db.groups.orderBy('name').toArray();
  const players = await db.players.bulkGet(group.playerIds);
  const off = new Set(group.inactiveIds);
  const entries = players.filter((p): p is Player => !!p).map((p) => ({ ...p, playing: !off.has(p.id) }));
  return {
    group,
    groups,
    entries,
    playing: entries.filter((e) => e.playing).map((e) => ({ id: e.id, name: e.name, color: e.color })),
  };
}

export async function loadRoster(): Promise<Roster> {
  await ensureCurrentGroup();
  return (await readRoster())!;
}

/** Live roster of the current group (undefined while loading). */
export function useRoster(): Roster | undefined {
  const roster = useDbQuery(readRoster, []);
  useEffect(() => {
    if (roster === undefined) void ensureCurrentGroup();
  }, [roster]);
  return roster;
}
