import type { Player } from '../../db/types';
import { cryptoRng, pickOne, shuffle, type Rng } from '../../lib/random';
import { startReveal } from '../reveal/engine';
import { startVote, tally, topOf, type TieRule, type VoteResult } from '../vote/engine';
import {
  emptyActions,
  tieSetup,
  type Check,
  type MafiaConfig,
  type MafiaGame,
  type MafiaRole,
  type NightActions,
  type NightOutcome,
  type NightState,
  type Team,
  type Winner,
} from './types';

/** Pure Mafia rules. The UI only renders MafiaGame and calls these transitions. */

export const MIN_MAFIA_PLAYERS = 5;

export const ROLE_NAMES: Record<MafiaRole, { ar: string; de: string }> = {
  mafia: { ar: 'مافيا', de: 'Mafia' },
  godfather: { ar: 'عرّاب', de: 'Pate' },
  doctor: { ar: 'طبيب', de: 'Arzt' },
  detective: { ar: 'محقق', de: 'Detektiv' },
  citizen: { ar: 'مواطن صالح', de: 'Bürger' },
  hunter: { ar: 'صيّاد', de: 'Jäger' },
  jester: { ar: 'مهرّج', de: 'Narr' },
};

export const ROLE_ICONS: Record<MafiaRole, string> = {
  mafia: '🔫',
  godfather: '🎩',
  doctor: '🩺',
  detective: '🔎',
  citizen: '🏠',
  hunter: '🏹',
  jester: '🃏',
};

export function teamOf(role: MafiaRole): Team {
  if (role === 'mafia' || role === 'godfather') return 'mafia';
  if (role === 'jester') return 'jester';
  return 'town';
}

export const defaultMafiaCount = (n: number) => Math.max(1, Math.floor(n / 4));

export interface RoleCounts {
  mafia: number; // whole mafia team, godfather included
  godfather: number;
  doctors: number;
  detectives: number;
  hunter: number;
  jester: number;
  citizens: number;
}

export function roleCounts(n: number, c: MafiaConfig): RoleCounts {
  const mafia = c.mafiaCount ?? defaultMafiaCount(n);
  const godfather = c.godfather ? 1 : 0;
  const hunter = c.hunter ? 1 : 0;
  const jester = c.jester ? 1 : 0;
  const citizens = n - mafia - c.doctors - c.detectives - hunter - jester;
  return { mafia, godfather, doctors: c.doctors, detectives: c.detectives, hunter, jester, citizens };
}

/** Arabic error for the setup screen, or null when the line-up is valid. */
export function validateMafiaConfig(n: number, c: MafiaConfig): string | null {
  if (n < MIN_MAFIA_PLAYERS) return `المافيا تحتاج ${MIN_MAFIA_PLAYERS} لاعبين على الأقل`;
  const k = roleCounts(n, c);
  if (k.mafia < 1) return 'لازم يكون في مافيا واحد على الأقل';
  if (k.mafia * 2 >= n) return 'عدد المافيا لازم يكون أقل من نص اللاعبين';
  if (k.citizens < 0) return 'الأدوار أكثر من عدد اللاعبين';
  return null;
}

/** «12 لاعب: 3 مافيا، 1 طبيب، 1 محقق، 7 مواطنين» */
export function summaryLine(n: number, c: MafiaConfig): string {
  const k = roleCounts(n, c);
  const parts = [`${k.mafia} مافيا${k.godfather ? ' (منهم عرّاب)' : ''}`];
  if (k.doctors) parts.push(`${k.doctors} طبيب`);
  if (k.detectives) parts.push(`${k.detectives} محقق`);
  if (k.hunter) parts.push('1 صيّاد');
  if (k.jester) parts.push('1 مهرّج');
  parts.push(`${Math.max(0, k.citizens)} مواطنين`);
  return `${n} لاعب: ${parts.join('، ')}`;
}

/** Uniformly random roles: shuffle the players (Fisher–Yates), then deal the role list. */
export function assignRoles(
  playerIds: string[],
  c: MafiaConfig,
  rng: Rng = cryptoRng,
): Record<string, MafiaRole> {
  const k = roleCounts(playerIds.length, c);
  const deck: MafiaRole[] = [
    ...Array<MafiaRole>(k.godfather).fill('godfather'),
    ...Array<MafiaRole>(k.mafia - k.godfather).fill('mafia'),
    ...Array<MafiaRole>(k.doctors).fill('doctor'),
    ...Array<MafiaRole>(k.detectives).fill('detective'),
    ...Array<MafiaRole>(k.hunter).fill('hunter'),
    ...Array<MafiaRole>(k.jester).fill('jester'),
    ...Array<MafiaRole>(Math.max(0, k.citizens)).fill('citizen'),
  ];
  const ids = shuffle(playerIds, rng);
  return Object.fromEntries(ids.map((id, i) => [id, deck[i]!]));
}

export function newMafiaGame(
  groupId: string,
  players: Player[],
  narrator: Player | null,
  config: MafiaConfig,
  rng: Rng = cryptoRng,
  gameNo = 1,
): MafiaGame {
  const roles = assignRoles(
    players.map((p) => p.id),
    config,
    rng,
  );
  return {
    groupId,
    gameNo,
    players,
    narrator,
    config,
    roles,
    phase: 'reveal',
    reveal: startReveal(players.map((p) => p.id)),
    night: null,
    lastNight: null,
    vote: null,
    lastEliminated: null,
    hunter: null,
    day: 0,
    dead: {},
    history: { nights: [], dayBallots: [], suspicions: [], doctorTargets: [] },
    winner: null,
    points: null,
    recorded: false,
  };
}

// ---------- queries ----------

export const isAlive = (g: MafiaGame, id: string) => !(id in g.dead);
export const aliveIds = (g: MafiaGame) => g.players.map((p) => p.id).filter((id) => isAlive(g, id));
export const mafiaTeam = (g: MafiaGame) =>
  g.players.map((p) => p.id).filter((id) => teamOf(g.roles[id]!) === 'mafia');

/** What a player does at night. Players without an ability get the fake suspicion question. */
export type NightTask = 'mafia' | 'doctor' | 'detective' | 'suspect';
export function nightTaskOf(role: MafiaRole): NightTask {
  if (role === 'mafia' || role === 'godfather') return 'mafia';
  if (role === 'doctor' || role === 'detective') return role;
  return 'suspect';
}

export function mafiaTargets(g: MafiaGame): string[] {
  return aliveIds(g).filter((id) => teamOf(g.roles[id]!) !== 'mafia');
}

/** Not the same person two nights in a row; self only if allowed and not used yet. */
export function doctorTargets(g: MafiaGame, doctorId: string, night: number): string[] {
  const mine = g.history.doctorTargets.filter((t) => t.doctorId === doctorId);
  const last = mine.find((t) => t.night === night - 1)?.targetId;
  const selfUsed = mine.some((t) => t.targetId === doctorId);
  const selfOk = g.config.doctorSelf === 'once' && !selfUsed;
  return aliveIds(g).filter((id) => id !== last && (id !== doctorId || selfOk));
}

export const otherAlive = (g: MafiaGame, playerId: string) => aliveIds(g).filter((id) => id !== playerId);

/** The detective's answer. The godfather looks like a citizen. */
export const looksLikeMafia = (g: MafiaGame, id: string) => g.roles[id] === 'mafia';

// ---------- night ----------

export function startNight(g: MafiaGame, rng: Rng = cryptoRng): MafiaGame {
  const night: NightState = {
    night: g.day + 1,
    order: shuffle(aliveIds(g), rng),
    index: 0,
    step: 'pass',
    scriptIndex: 0,
    actions: emptyActions(),
  };
  return { ...g, phase: 'night', night, vote: null };
}

/** Stores one player's night choice (ignored if not allowed). */
export function recordNightAction(g: MafiaGame, actorId: string, targetId: string): NightActions {
  const n = g.night!;
  const a = n.actions;
  const task = nightTaskOf(g.roles[actorId]!);
  if (!isAlive(g, actorId)) return a;
  switch (task) {
    case 'mafia':
      return mafiaTargets(g).includes(targetId)
        ? { ...a, mafiaPicks: { ...a.mafiaPicks, [actorId]: targetId } }
        : a;
    case 'doctor':
      return doctorTargets(g, actorId, n.night).includes(targetId)
        ? { ...a, doctorSaves: { ...a.doctorSaves, [actorId]: targetId } }
        : a;
    case 'detective':
      return otherAlive(g, actorId).includes(targetId)
        ? { ...a, checks: { ...a.checks, [actorId]: targetId } }
        : a;
    case 'suspect':
      return otherAlive(g, actorId).includes(targetId)
        ? { ...a, suspicions: { ...a.suspicions, [actorId]: targetId } }
        : a;
  }
}

/** App narrator: the current player opens their panel (long-press). */
export function openPanel(g: MafiaGame): MafiaGame {
  return g.night?.step === 'pass' ? { ...g, night: { ...g.night, step: 'panel' } } : g;
}

/** Back to the handover screen (app hidden / panel closed without choosing). */
export function closePanel(g: MafiaGame): MafiaGame {
  return g.night?.step === 'panel' ? { ...g, night: { ...g.night, step: 'pass' } } : g;
}

/** App narrator: «تم» on a panel. */
export function submitPanel(g: MafiaGame, targetId: string): MafiaGame {
  const n = g.night;
  if (!n || n.step !== 'panel') return g;
  const actorId = n.order[n.index]!;
  const actions = recordNightAction(g, actorId, targetId);
  if (actions === n.actions) return g;
  const index = n.index + 1;
  return {
    ...g,
    night: { ...n, actions, index, step: index >= n.order.length ? 'done' : 'pass' },
  };
}

/** Human narrator: steps of the night script, in order. */
export type ScriptStep =
  | { kind: 'sleep' }
  | { kind: 'mafia'; alive: boolean }
  | { kind: 'doctor'; actorId: string; alive: boolean }
  | { kind: 'detective'; actorId: string; alive: boolean }
  | { kind: 'wake' };

export function narratorScript(g: MafiaGame): ScriptStep[] {
  const ids = g.players.map((p) => p.id);
  return [
    { kind: 'sleep' },
    { kind: 'mafia', alive: mafiaTeam(g).some((id) => isAlive(g, id)) },
    ...ids
      .filter((id) => g.roles[id] === 'doctor')
      .map((actorId) => ({ kind: 'doctor' as const, actorId, alive: isAlive(g, actorId) })),
    ...ids
      .filter((id) => g.roles[id] === 'detective')
      .map((actorId) => ({ kind: 'detective' as const, actorId, alive: isAlive(g, actorId) })),
    { kind: 'wake' },
  ];
}

/** Human narrator: record the choice for the current step (mafia choice is stored under one living mafioso). */
export function narratorRecord(g: MafiaGame, targetId: string): MafiaGame {
  const n = g.night!;
  const step = narratorScript(g)[n.scriptIndex];
  if (!step) return g;
  let actor: string | undefined;
  if (step.kind === 'mafia') actor = mafiaTeam(g).find((id) => isAlive(g, id));
  else if (step.kind === 'doctor' || step.kind === 'detective') actor = step.actorId;
  if (!actor) return g;
  const base: NightActions = step.kind === 'mafia' ? { ...n.actions, mafiaPicks: {} } : n.actions; // one mafia choice
  const actions = recordNightAction({ ...g, night: { ...n, actions: base } }, actor, targetId);
  return { ...g, night: { ...n, actions } };
}

export function narratorNext(g: MafiaGame): MafiaGame {
  const n = g.night!;
  const steps = narratorScript(g);
  const index = n.scriptIndex + 1;
  return { ...g, night: { ...n, scriptIndex: index, step: index >= steps.length ? 'done' : 'pass' } };
}

/**
 * Spec: resolveNight(state, nightActions) → { killed?, saved, checks }.
 * Victim = most-picked by the mafia (tie → random). A valid doctor protection on the victim saves them.
 */
export function resolveNight(g: MafiaGame, actions: NightActions, rng: Rng = cryptoRng): NightOutcome {
  const night = g.night?.night ?? g.day + 1;
  const targets = mafiaTargets(g);
  const picks: Record<string, string> = {};
  for (const [m, t] of Object.entries(actions.mafiaPicks))
    if (isAlive(g, m) && teamOf(g.roles[m]!) === 'mafia' && targets.includes(t)) picks[m] = t;
  const top = topOf(tally(targets, picks));
  const mafiaTarget = top.length ? pickOne(top, rng) : null;

  const savers = Object.entries(actions.doctorSaves)
    .filter(
      ([d, t]) =>
        g.roles[d] === 'doctor' &&
        isAlive(g, d) &&
        t === mafiaTarget &&
        doctorTargets(g, d, night).includes(t),
    )
    .map(([d]) => d);
  const saved = mafiaTarget !== null && savers.length > 0;

  const checks: Check[] = Object.entries(actions.checks)
    .filter(([d, t]) => g.roles[d] === 'detective' && isAlive(g, d) && otherAlive(g, d).includes(t))
    .map(([detectiveId, targetId]) => ({
      night,
      detectiveId,
      targetId,
      isMafia: looksLikeMafia(g, targetId),
    }));

  return { night, mafiaTarget, killed: saved ? null : mafiaTarget, saved, savers, checks };
}

/** Ends the night: applies the outcome and goes to the morning announcement. */
export function applyNight(g: MafiaGame, rng: Rng = cryptoRng): MafiaGame {
  const n = g.night!;
  const out = resolveNight(g, n.actions, rng);
  const dead = out.killed ? { ...g.dead, [out.killed]: { cause: 'night' as const, at: out.night } } : g.dead;
  const protections = [
    ...g.history.doctorTargets,
    ...Object.entries(n.actions.doctorSaves)
      .filter(([d, t]) => isAlive(g, d) && doctorTargets(g, d, out.night).includes(t))
      .map(([doctorId, targetId]) => ({ night: out.night, doctorId, targetId })),
  ];
  return {
    ...g,
    phase: 'morning',
    day: out.night,
    dead,
    lastNight: out,
    night: { ...n, step: 'done' },
    history: {
      ...g.history,
      nights: [...g.history.nights, out],
      suspicions: [...g.history.suspicions, n.actions.suspicions],
      doctorTargets: protections,
    },
  };
}

/** After the morning announcement: hunter shot, win check, then the day. */
export function afterMorning(g: MafiaGame): MafiaGame {
  const killed = g.lastNight?.killed;
  if (killed && g.roles[killed] === 'hunter')
    return { ...g, phase: 'hunter', hunter: { hunterId: killed, then: 'day' } };
  return finishOr(g, { ...g, phase: 'day' });
}

// ---------- day ----------

export function toDayVote(g: MafiaGame): MafiaGame {
  const alive = aliveIds(g);
  const human = g.config.narrator === 'human';
  return {
    ...g,
    phase: 'vote',
    vote: startVote({
      // The human narrator holds the phone, so they count raised hands.
      mode: human ? 'open' : g.config.voteMode,
      voterIds: alive,
      candidateIds: alive,
      allowSelf: false,
      ...tieSetup(g.config.tie),
    }),
  };
}

/** Spec: applyDayVote(state, votes, tieRule, rng) for one round of ballots (no revote). */
export function applyDayVote(
  g: MafiaGame,
  votes: Record<string, string>,
  tieRule: TieRule,
  rng: Rng = cryptoRng,
): { eliminated?: string; tie: boolean } {
  const alive = aliveIds(g);
  const valid = Object.fromEntries(
    Object.entries(votes).filter(([v, t]) => alive.includes(v) && alive.includes(t) && v !== t),
  );
  const top = topOf(tally(alive, valid));
  if (top.length === 1) return { eliminated: top[0]!, tie: false };
  if (top.length === 0) return { tie: false };
  return tieRule === 'random' ? { eliminated: pickOne(top, rng), tie: true } : { tie: true };
}

/** Stores the vote result and shows who leaves. */
export function afterDayVote(g: MafiaGame, result: VoteResult): MafiaGame {
  const id = result.winner;
  const dead = id ? { ...g.dead, [id]: { cause: 'vote' as const, at: g.day } } : g.dead;
  return {
    ...g,
    phase: 'voteResult',
    dead,
    lastEliminated: { id, day: g.day },
    history: { ...g.history, dayBallots: [...g.history.dayBallots, result.ballots] },
  };
}

export function afterVoteResult(g: MafiaGame, rng: Rng = cryptoRng): MafiaGame {
  const id = g.lastEliminated?.id;
  if (id && g.roles[id] === 'hunter')
    return { ...g, phase: 'hunter', hunter: { hunterId: id, then: 'night' } };
  return finishOr(g, startNight(g, rng));
}

/** The hunter takes one living player with them. */
export function hunterShoot(g: MafiaGame, targetId: string, rng: Rng = cryptoRng): MafiaGame {
  const h = g.hunter;
  if (!h || !isAlive(g, targetId)) return g;
  const shot = {
    ...g,
    hunter: null,
    dead: { ...g.dead, [targetId]: { cause: 'hunter' as const, at: g.day } },
  };
  return finishOr(shot, h.then === 'day' ? { ...shot, phase: 'day' } : startNight(shot, rng));
}

// ---------- end ----------

/** Spec: jester voted out → jester; no mafia left → town; mafia ≥ everyone else alive → mafia. */
export function checkWinner(g: MafiaGame): Winner | null {
  for (const [id, d] of Object.entries(g.dead))
    if (d.cause === 'vote' && g.roles[id] === 'jester') return 'jester';
  const alive = aliveIds(g);
  const mafia = alive.filter((id) => teamOf(g.roles[id]!) === 'mafia').length;
  if (mafia === 0) return 'town';
  if (mafia >= alive.length - mafia) return 'mafia';
  return null;
}

function finishOr(g: MafiaGame, next: MafiaGame): MafiaGame {
  const winner = checkWinner(g);
  if (!winner) return next;
  const ended = { ...g, winner, phase: 'end' as const, hunter: null, vote: null };
  return { ...ended, points: scoreMafiaGame(ended) };
}

/** Spec points table. */
export function scoreMafiaGame(g: MafiaGame): Record<string, number> {
  const pts: Record<string, number> = {};
  const winner = g.winner;
  for (const p of g.players) {
    const id = p.id;
    const role = g.roles[id]!;
    const team = teamOf(role);
    let s = 0;
    if (winner && team === winner) s += 3;
    if (isAlive(g, id)) s += 1;
    if (role === 'detective') {
      const found = new Set(
        g.history.nights
          .flatMap((n) => n.checks)
          .filter((c) => c.detectiveId === id && c.isMafia)
          .map((c) => c.targetId),
      );
      s += found.size;
    }
    if (role === 'doctor') s += g.history.nights.filter((n) => n.savers.includes(id)).length;
    if (team === 'town')
      for (const ballots of g.history.dayBallots) {
        const t = ballots[id];
        if (t && teamOf(g.roles[t]!) === 'mafia') s += 1;
      }
    if (role === 'jester' && winner === 'jester') s += 5;
    pts[id] = s;
  }
  return pts;
}

/** «أكثر واحد انشك فيه»: most-named player in the fake night question. */
export function mostSuspected(g: MafiaGame): { id: string; count: number } | null {
  const counts: Record<string, number> = {};
  for (const night of g.history.suspicions)
    for (const t of Object.values(night)) counts[t] = (counts[t] ?? 0) + 1;
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return best ? { id: best[0], count: best[1] } : null;
}

/** After the reveal round. */
export function afterReveal(g: MafiaGame, rng: Rng = cryptoRng): MafiaGame {
  return g.config.narrator === 'human' ? { ...g, phase: 'handToNarrator' } : startNight(g, rng);
}
