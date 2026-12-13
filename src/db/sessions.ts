import { useDbQuery } from './live';
import { db } from './dexie';
import { getSetting, setSetting } from './settings';
import type { Bi, GameId, RoundLog, Session } from './types';
import { randomId } from '../lib/random';

/** Pure: add a round's points to a session. */
export function applyRound(session: Session, round: RoundLog): Session {
  const scores = { ...session.scores };
  for (const [pid, pts] of Object.entries(round.points)) scores[pid] = (scores[pid] ?? 0) + pts;
  return { ...session, scores, rounds: [...session.rounds, round] };
}

/** Pure: points each player got in the most recent round (for «آخر نقاط»). */
export function lastGains(session: Session): Record<string, number> {
  return session.rounds.at(-1)?.points ?? {};
}

/** Pure: players sorted by score (desc), ties by name order given. */
export function ranking(session: Session, playerIds: string[]): { id: string; score: number }[] {
  const ids = [...new Set([...playerIds, ...Object.keys(session.scores)])];
  return ids
    .map((id, i) => ({ id, score: session.scores[id] ?? 0, i }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map(({ id, score }) => ({ id, score }));
}

export function newSessionObject(groupId: string, now = Date.now()): Session {
  return { id: randomId(), groupId, startedAt: now, scores: {}, rounds: [] };
}

/** The evening in progress for this group; created if missing or belonging to another group. */
export async function getOrCreateCurrentSession(groupId: string): Promise<Session> {
  return db.transaction('rw', db.sessions, db.settings, async () => {
    const id = await getSetting('currentSessionId');
    const s = id ? await db.sessions.get(id) : undefined;
    if (s && s.groupId === groupId) return s;
    const fresh = newSessionObject(groupId);
    await db.sessions.add(fresh);
    await setSetting('currentSessionId', fresh.id);
    return fresh;
  });
}

/** «سهرة جديدة»: the old one stays in history, scores start from zero. */
export async function startNewSession(groupId: string): Promise<Session> {
  const fresh = newSessionObject(groupId);
  await db.transaction('rw', db.sessions, db.settings, async () => {
    await db.sessions.add(fresh);
    await setSetting('currentSessionId', fresh.id);
  });
  return fresh;
}

/** Every game calls this at the end of a round. */
export async function addRound(
  groupId: string,
  game: GameId,
  points: Record<string, number>,
  summary: Bi,
): Promise<Session> {
  return db.transaction('rw', db.sessions, db.settings, async () => {
    const s = await getOrCreateCurrentSession(groupId);
    const next = applyRound(s, { id: randomId(), game, at: Date.now(), points, summary });
    await db.sessions.put(next);
    return next;
  });
}

/** Manual correction (does not create a round). */
export async function adjustScore(sessionId: string, playerId: string, delta: number): Promise<void> {
  await db.transaction('rw', db.sessions, async () => {
    const s = await db.sessions.get(sessionId);
    if (!s) return;
    await db.sessions.update(sessionId, {
      scores: { ...s.scores, [playerId]: (s.scores[playerId] ?? 0) + delta },
    });
  });
}

export function useCurrentSession(groupId: string | undefined): Session | undefined {
  return useDbQuery(async () => {
    if (!groupId) return undefined;
    const id = await getSetting('currentSessionId');
    const s = id ? await db.sessions.get(id) : undefined;
    return s && s.groupId === groupId ? s : newSessionObject(groupId, 0);
  }, [groupId]);
}

export function useSessionHistory(): Session[] | undefined {
  return useDbQuery(() => db.sessions.orderBy('startedAt').reverse().toArray(), []);
}
