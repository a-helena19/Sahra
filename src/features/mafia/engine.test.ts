import { describe, expect, it } from 'vitest';
import { seededRng } from '../../lib/random';
import type { Player } from '../../db/types';
import {
  afterDayVote,
  afterMorning,
  afterReveal,
  afterVoteResult,
  aliveIds,
  applyDayVote,
  applyNight,
  assignRoles,
  checkWinner,
  doctorTargets,
  hunterShoot,
  narratorNext,
  narratorRecord,
  narratorScript,
  newMafiaGame,
  openPanel,
  resolveNight,
  roleCounts,
  scoreMafiaGame,
  startNight,
  submitPanel,
  summaryLine,
  toDayVote,
  validateMafiaConfig,
} from './engine';
import {
  DEFAULT_MAFIA_CONFIG,
  emptyActions,
  type MafiaConfig,
  type MafiaGame,
  type MafiaRole,
} from './types';
import type { VoteResult } from '../vote/engine';

const mk = (n: number): Player[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, color: '#888' }));
const rng = () => seededRng(7);

/** A game with fixed roles: roles[i] belongs to p{i}. */
function fixed(roles: MafiaRole[], config: Partial<MafiaConfig> = {}): MafiaGame {
  const players = mk(roles.length);
  const g = newMafiaGame('g', players, null, { ...DEFAULT_MAFIA_CONFIG, ...config }, rng());
  return { ...g, roles: Object.fromEntries(roles.map((r, i) => [`p${i}`, r])) };
}
const night = (_g: MafiaGame, a: Partial<ReturnType<typeof emptyActions>>) => ({ ...emptyActions(), ...a });
const voteResult = (winner: string | null, ballots: Record<string, string> = {}): VoteResult => ({
  counts: {},
  winner,
  topIds: winner ? [winner] : [],
  decidedBy: winner ? 'majority' : 'none',
  ballots,
});

describe('setup', () => {
  it('defaults to max(1, floor(n/4)) mafia', () => {
    expect(roleCounts(5, DEFAULT_MAFIA_CONFIG).mafia).toBe(1);
    expect(roleCounts(12, DEFAULT_MAFIA_CONFIG).mafia).toBe(3);
    expect(roleCounts(30, DEFAULT_MAFIA_CONFIG).mafia).toBe(7);
  });
  it('shows the live summary from the spec', () => {
    expect(summaryLine(12, DEFAULT_MAFIA_CONFIG)).toBe('12 لاعب: 3 مافيا، 1 طبيب، 1 محقق، 7 مواطنين');
  });
  it('rejects invalid line-ups', () => {
    expect(validateMafiaConfig(4, DEFAULT_MAFIA_CONFIG)).toMatch(/5 لاعبين/);
    expect(validateMafiaConfig(6, { ...DEFAULT_MAFIA_CONFIG, mafiaCount: 3 })).toMatch(/أقل من نص/);
    expect(validateMafiaConfig(5, { ...DEFAULT_MAFIA_CONFIG, doctors: 3, detectives: 2 })).toMatch(/أكثر/);
    expect(validateMafiaConfig(5, DEFAULT_MAFIA_CONFIG)).toBeNull();
    expect(validateMafiaConfig(7, { ...DEFAULT_MAFIA_CONFIG, mafiaCount: 3 })).toBeNull();
  });
});

describe('assignRoles', () => {
  it('always deals the right counts', () => {
    const c: MafiaConfig = {
      ...DEFAULT_MAFIA_CONFIG,
      godfather: true,
      hunter: true,
      jester: true,
      doctors: 2,
    };
    for (let n = 7; n <= 30; n++) {
      const roles = Object.values(
        assignRoles(
          mk(n).map((p) => p.id),
          c,
          seededRng(n),
        ),
      );
      const k = roleCounts(n, c);
      const count = (r: MafiaRole) => roles.filter((x) => x === r).length;
      expect(roles).toHaveLength(n);
      expect(count('mafia') + count('godfather')).toBe(k.mafia);
      expect(count('godfather')).toBe(1);
      expect(count('doctor')).toBe(2);
      expect(count('detective')).toBe(1);
      expect(count('hunter')).toBe(1);
      expect(count('jester')).toBe(1);
      expect(count('citizen')).toBe(k.citizens);
    }
  });
  it('is fair: every seat becomes mafia equally often over 10,000 deals', () => {
    const ids = mk(12).map((p) => p.id);
    const hits = Object.fromEntries(ids.map((id) => [id, 0]));
    const r = seededRng(42);
    const runs = 10_000;
    for (let i = 0; i < runs; i++) {
      const roles = assignRoles(ids, DEFAULT_MAFIA_CONFIG, r);
      for (const id of ids) if (roles[id] === 'mafia') hits[id]!++;
    }
    const expected = (runs * 3) / 12; // 2500
    for (const id of ids) expect(Math.abs(hits[id]! - expected)).toBeLessThan(expected * 0.08);
  });
});

describe('resolveNight', () => {
  // p0 mafia, p1 mafia, p2 doctor, p3 detective, p4..p7 citizens
  const base = fixed(['mafia', 'mafia', 'doctor', 'detective', 'citizen', 'citizen', 'citizen', 'citizen']);

  it('kills the mafia target', () => {
    const out = resolveNight(base, night(base, { mafiaPicks: { p0: 'p4', p1: 'p4' } }), rng());
    expect(out).toMatchObject({ mafiaTarget: 'p4', killed: 'p4', saved: false, savers: [] });
  });
  it('doctor protecting the victim saves them', () => {
    const out = resolveNight(
      base,
      night(base, { mafiaPicks: { p0: 'p4', p1: 'p4' }, doctorSaves: { p2: 'p4' } }),
    );
    expect(out).toMatchObject({ killed: null, saved: true, savers: ['p2'] });
  });
  it('doctor protecting someone else does not save', () => {
    const out = resolveNight(base, night(base, { mafiaPicks: { p0: 'p4' }, doctorSaves: { p2: 'p5' } }));
    expect(out).toMatchObject({ killed: 'p4', saved: false });
  });
  it('mafia tie is broken at random among the tied', () => {
    const seen = new Set<string>();
    for (let s = 0; s < 40; s++) {
      const out = resolveNight(base, night(base, { mafiaPicks: { p0: 'p4', p1: 'p5' } }), seededRng(s));
      seen.add(out.killed!);
    }
    expect([...seen].sort()).toEqual(['p4', 'p5']);
  });
  it('majority of mafia picks wins', () => {
    const g = fixed(['mafia', 'mafia', 'mafia', 'citizen', 'citizen', 'citizen', 'citizen', 'citizen']);
    const out = resolveNight(g, night(g, { mafiaPicks: { p0: 'p4', p1: 'p5', p2: 'p5' } }));
    expect(out.killed).toBe('p5');
  });
  it('mafia cannot target mafia or dead players', () => {
    const g = { ...base, dead: { p5: { cause: 'night' as const, at: 1 } } };
    expect(resolveNight(g, night(g, { mafiaPicks: { p0: 'p1', p1: 'p5' } })).killed).toBeNull();
  });
  it('detective sees mafia, but the godfather looks innocent', () => {
    const g = fixed([
      'godfather',
      'mafia',
      'doctor',
      'detective',
      'detective',
      'citizen',
      'citizen',
      'citizen',
      'citizen',
    ]);
    const out = resolveNight(g, night(g, { checks: { p3: 'p0', p4: 'p1' } }));
    expect(out.checks).toEqual([
      { night: 1, detectiveId: 'p3', targetId: 'p0', isMafia: false },
      { night: 1, detectiveId: 'p4', targetId: 'p1', isMafia: true },
    ]);
  });
  it('doctor may protect themself only once (setting «مرة واحدة»)', () => {
    let g = startNight(base, rng());
    g = {
      ...g,
      night: { ...g.night!, actions: night(g, { mafiaPicks: { p0: 'p2' }, doctorSaves: { p2: 'p2' } }) },
    };
    expect(resolveNight(g, g.night!.actions).saved).toBe(true);
    g = afterMorning(applyNight(g, rng()));
    // night 2: someone else in between is not needed — the second self-protection is invalid anyway
    g = startNight({ ...g, phase: 'day' }, rng());
    g = startNight(g, rng()); // night 2
    expect(doctorTargets(g, 'p2', g.night!.night)).not.toContain('p2');
    const out = resolveNight(g, night(g, { mafiaPicks: { p0: 'p2' }, doctorSaves: { p2: 'p2' } }));
    expect(out).toMatchObject({ killed: 'p2', saved: false });
  });
  it('doctor may never protect themself with «أبداً»', () => {
    const g = startNight(
      fixed(['mafia', 'doctor', 'citizen', 'citizen', 'citizen'], { doctorSelf: 'never' }),
      rng(),
    );
    expect(doctorTargets(g, 'p1', 1)).not.toContain('p1');
    expect(resolveNight(g, night(g, { mafiaPicks: { p0: 'p1' }, doctorSaves: { p1: 'p1' } })).killed).toBe(
      'p1',
    );
  });
  it('doctor cannot protect the same person two nights in a row', () => {
    let g = startNight(base, rng());
    g = {
      ...g,
      night: { ...g.night!, actions: night(g, { mafiaPicks: { p0: 'p6' }, doctorSaves: { p2: 'p4' } }) },
    };
    g = startNight(afterMorning(applyNight(g, rng())), rng()); // night 2
    expect(doctorTargets(g, 'p2', 2)).not.toContain('p4');
    expect(resolveNight(g, night(g, { mafiaPicks: { p0: 'p4' }, doctorSaves: { p2: 'p4' } })).killed).toBe(
      'p4',
    );
    g = {
      ...g,
      night: { ...g.night!, actions: night(g, { mafiaPicks: { p0: 'p7' }, doctorSaves: { p2: 'p5' } }) },
    };
    g = startNight(afterMorning(applyNight(g, rng())), rng()); // night 3: p4 allowed again
    expect(doctorTargets(g, 'p2', 3)).toContain('p4');
  });
  it('dead doctors and detectives do nothing', () => {
    const g = {
      ...base,
      dead: { p2: { cause: 'night' as const, at: 1 }, p3: { cause: 'vote' as const, at: 1 } },
    };
    const out = resolveNight(
      g,
      night(g, { mafiaPicks: { p0: 'p4' }, doctorSaves: { p2: 'p4' }, checks: { p3: 'p0' } }),
    );
    expect(out).toMatchObject({ killed: 'p4', saved: false, checks: [] });
  });
});

describe('checkWinner', () => {
  const dead = (ids: string[], cause: 'night' | 'vote' | 'hunter' = 'night') =>
    Object.fromEntries(ids.map((id) => [id, { cause, at: 1 }]));
  const g = fixed(['mafia', 'godfather', 'doctor', 'citizen', 'citizen', 'jester', 'hunter']);

  it('nobody at the start', () => expect(checkWinner(g)).toBeNull());
  it('town when all mafia (godfather included) are out', () => {
    expect(checkWinner({ ...g, dead: dead(['p0']) })).toBeNull();
    expect(checkWinner({ ...g, dead: dead(['p0', 'p1'], 'vote') })).toBe('town');
  });
  it('mafia when they equal the rest of the living', () => {
    expect(checkWinner({ ...g, dead: dead(['p2', 'p3']) })).toBeNull(); // 2 vs 3
    expect(checkWinner({ ...g, dead: dead(['p2', 'p3', 'p4']) })).toBe('mafia'); // 2 vs 2 = equal
    expect(
      checkWinner({ ...g, dead: { ...dead(['p2', 'p3', 'p4']), p0: { cause: 'vote', at: 2 } } }),
    ).toBeNull();
  });
  it('jester wins alone when voted out — not when killed at night', () => {
    expect(checkWinner({ ...g, dead: dead(['p5'], 'vote') })).toBe('jester');
    expect(checkWinner({ ...g, dead: dead(['p5'], 'night') })).toBeNull();
    expect(checkWinner({ ...g, dead: dead(['p5'], 'hunter') })).toBeNull();
  });
  it('hunter shot can decide the game', () => {
    let h = afterDayVote({ ...g, dead: dead(['p0']), day: 1 }, voteResult('p6'));
    h = afterVoteResult(h, rng());
    expect(h.phase).toBe('hunter');
    const end = hunterShoot(h, 'p1', rng());
    expect(end.winner).toBe('town');
    expect(end.phase).toBe('end');
  });
  it('hunter killed at night shoots before the day', () => {
    let h = startNight(g, rng());
    h = { ...h, night: { ...h.night!, actions: night(h, { mafiaPicks: { p0: 'p6', p1: 'p6' } }) } };
    h = afterMorning(applyNight(h, rng()));
    expect(h.phase).toBe('hunter');
    expect(h.hunter).toEqual({ hunterId: 'p6', then: 'day' });
    const d = hunterShoot(h, 'p3', rng());
    expect(d.phase).toBe('day');
    expect(aliveIds(d)).not.toContain('p3');
  });
});

describe('day vote', () => {
  const g = {
    ...fixed(['mafia', 'doctor', 'citizen', 'citizen', 'citizen', 'citizen']),
    dead: { p5: { cause: 'night' as const, at: 1 } },
  };
  it('ignores votes for oneself, from the dead and for the dead', () => {
    expect(applyDayVote(g, { p0: 'p0', p5: 'p2', p1: 'p5', p2: 'p3' }, 'none')).toEqual({
      eliminated: 'p3',
      tie: false,
    });
  });
  it('tie: nobody, or random among the tied', () => {
    expect(applyDayVote(g, { p0: 'p2', p1: 'p3' }, 'none')).toEqual({ tie: true });
    const r = applyDayVote(g, { p0: 'p2', p1: 'p3' }, 'random', rng());
    expect(r.tie).toBe(true);
    expect(['p2', 'p3']).toContain(r.eliminated);
  });
  it('only the living vote and can be voted for', () => {
    const v = toDayVote(g).vote!;
    expect(v.setup.voterIds).not.toContain('p5');
    expect(v.setup.candidateIds).not.toContain('p5');
    expect(v.setup.allowSelf).toBe(false);
  });
  it('human narrator counts hands (open vote)', () => {
    expect(toDayVote({ ...g, config: { ...g.config, narrator: 'human' } }).vote!.setup.mode).toBe('open');
  });
});

describe('scoreMafiaGame', () => {
  it('applies the spec table', () => {
    // p0 mafia, p1 godfather, p2 doctor, p3 detective, p4 citizen, p5 citizen, p6 jester
    let g = fixed(['mafia', 'godfather', 'doctor', 'detective', 'citizen', 'citizen', 'jester']);
    // night 1: mafia attack p4, doctor saves p4, detective finds p0
    g = startNight(g, rng());
    g = {
      ...g,
      night: {
        ...g.night!,
        actions: night(g, {
          mafiaPicks: { p0: 'p4', p1: 'p4' },
          doctorSaves: { p2: 'p4' },
          checks: { p3: 'p0' },
        }),
      },
    };
    g = afterMorning(applyNight(g, rng()));
    // day 1: p2,p3,p4 vote p0 (mafia), p5 votes p6, p0,p1 vote p5 → p0 out
    g = afterDayVote(
      toDayVote(g),
      voteResult('p0', { p2: 'p0', p3: 'p0', p4: 'p0', p5: 'p6', p0: 'p5', p1: 'p5', p6: 'p0' }),
    );
    g = afterVoteResult(g, rng());
    // night 2: godfather kills p5, detective checks godfather (looks innocent)
    g = {
      ...g,
      night: { ...g.night!, actions: night(g, { mafiaPicks: { p1: 'p5' }, checks: { p3: 'p1' } }) },
    };
    g = afterMorning(applyNight(g, rng()));
    // day 2: everyone votes the godfather → town wins
    g = afterDayVote(toDayVote(g), voteResult('p1', { p2: 'p1', p3: 'p1', p4: 'p1', p6: 'p1', p1: 'p4' }));
    g = afterVoteResult(g, rng());
    expect(g.winner).toBe('town');
    expect(g.phase).toBe('end');
    expect(g.points).toEqual({
      p0: 0, // mafia, lost, out
      p1: 0, // godfather, lost, out
      p2: 3 + 1 + 1 + 1 + 1, // won, alive, 1 save, 2 votes against mafia
      p3: 3 + 1 + 1 + 1 + 1, // won, alive, found 1 mafia, 2 votes
      p4: 3 + 1 + 2, // won, alive, 2 votes
      p5: 3, // won but dead; voted for the jester
      p6: 1, // jester lost, alive; votes against mafia don't count (not town)
    });
  });
  it('jester gets +3 (winning team of one) and +5', () => {
    const g = fixed(['mafia', 'citizen', 'citizen', 'citizen', 'jester']);
    const end = afterVoteResult(afterDayVote({ ...g, day: 1 }, voteResult('p4')), rng());
    expect(end.winner).toBe('jester');
    expect(scoreMafiaGame(end)).toEqual({ p0: 1, p1: 1, p2: 1, p3: 1, p4: 8 });
  });
});

describe('night flow', () => {
  it('app narrator: phone visits every living player once, in a new random order each night', () => {
    let g = fixed(['mafia', 'doctor', 'detective', 'citizen', 'citizen', 'citizen']);
    g = afterReveal(g, seededRng(1));
    expect(g.phase).toBe('night');
    expect([...g.night!.order].sort()).toEqual(aliveIds(g).sort());
    const first = g.night!.order;
    const targets: Record<string, string> = { p0: 'p3', p1: 'p4', p2: 'p0', p3: 'p0', p4: 'p0', p5: 'p0' };
    for (const id of first) {
      g = openPanel(g);
      g = submitPanel(g, targets[id]!);
    }
    expect(g.night!.step).toBe('done');
    g = applyNight(g, rng());
    expect(g.lastNight!.killed).toBe('p3');
    expect(g.lastNight!.checks[0]!.isMafia).toBe(true);
    expect(g.history.suspicions[0]).toEqual({ p3: 'p0', p4: 'p0', p5: 'p0' });
    const next = startNight(afterMorning(g), seededRng(99));
    expect(next.night!.order).not.toContain('p3');
    expect(next.night!.order).not.toEqual(first.filter((x) => x !== 'p3'));
  });
  it('a panel without a valid choice does not advance', () => {
    let g = startNight(fixed(['mafia', 'citizen', 'citizen', 'citizen', 'citizen']), rng());
    g = openPanel(g);
    const actor = g.night!.order[0]!;
    expect(submitPanel(g, actor)).toBe(g); // nobody can pick themself
  });
  it('human narrator: script lists every role step, records choices, resolves', () => {
    let g = fixed(['mafia', 'mafia', 'doctor', 'detective', 'citizen', 'citizen', 'citizen'], {
      narrator: 'human',
    });
    g = afterReveal(g);
    expect(g.phase).toBe('handToNarrator');
    g = startNight(g, rng());
    expect(narratorScript(g).map((s) => s.kind)).toEqual(['sleep', 'mafia', 'doctor', 'detective', 'wake']);
    g = narratorNext(g);
    g = narratorRecord(g, 'p5');
    g = narratorRecord(g, 'p4'); // narrator changed their mind: one mafia choice only
    g = narratorNext(g);
    g = narratorRecord(g, 'p4');
    g = narratorNext(g);
    g = narratorRecord(g, 'p0');
    g = narratorNext(g);
    g = narratorNext(g);
    expect(g.night!.step).toBe('done');
    const out = applyNight(g, rng()).lastNight!;
    expect(out).toMatchObject({ killed: null, saved: true, mafiaTarget: 'p4' });
    expect(out.checks[0]!.isMafia).toBe(true);
  });
});
