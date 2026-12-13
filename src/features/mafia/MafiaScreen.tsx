import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGameStore } from '../../app/gameStore';
import { addRound } from '../../db/sessions';
import { useSettings } from '../../db/settings';
import type { Player } from '../../db/types';
import { BiText } from '../../components/BiText';
import { PassPhoneScreen } from '../../components/PassPhoneScreen';
import { PlayerChip } from '../../components/PlayerChip';
import { QuitGame } from '../../components/QuitGame';
import { RevealRound } from '../../components/RevealRound';
import { Timer } from '../../components/Timer';
import { VoteFlow } from '../../components/VoteFlow';
import { Button, Screen, StickyFooter } from '../../components/ui';
import { bidi } from '../../lib/bidi';
import { cryptoRng } from '../../lib/random';
import { useBlockBack } from '../../lib/useBlockBack';
import { textOn } from '../players/colors';
import { confirmPlayer, nextPlayer } from '../reveal/engine';
import { voteReducer, type VoteAction } from '../vote/engine';
import {
  afterDayVote,
  afterMorning,
  afterReveal,
  afterVoteResult,
  aliveIds,
  applyNight,
  closePanel,
  doctorTargets,
  hunterShoot,
  isAlive,
  looksLikeMafia,
  mafiaTargets,
  mafiaTeam,
  mostSuspected,
  narratorNext,
  narratorRecord,
  narratorScript,
  newMafiaGame,
  nightTaskOf,
  openPanel,
  otherAlive,
  ROLE_ICONS,
  ROLE_NAMES,
  startNight,
  submitPanel,
  teamOf,
  toDayVote,
} from './engine';
import { MafiaSetup } from './MafiaSetup';
import type { MafiaGame, MafiaRole, Winner } from './types';

/** Minimum time a night panel stays open (spec: so the time taken reveals nothing). */
export const NIGHT_PANEL_MS = 5000;

export function MafiaScreen() {
  const active = useGameStore((s) => s.active);
  return active?.kind === 'mafia' ? <MafiaRunning game={active.data} /> : <MafiaSetup />;
}

type Players = Record<string, Player>;
type SetGame = (fn: (g: MafiaGame) => MafiaGame) => void;

const ROLE_TEXT: Record<MafiaRole, { ar: string; de: string }> = {
  mafia: { ar: 'تختار مع فريقك ضحية كل ليلة', de: 'Wählt jede Nacht mit deinem Team ein Opfer' },
  godfather: { ar: 'مافيا، بس المحقق بيشوفك مواطن', de: 'Mafia – der Detektiv sieht dich als Bürger' },
  doctor: { ar: 'تحمي شخص واحد كل ليلة', de: 'Beschützt jede Nacht eine Person' },
  detective: { ar: 'تفحص شخص كل ليلة: مافيا أو لا', de: 'Prüfst jede Nacht eine Person: Mafia oder nicht' },
  citizen: { ar: 'ناقش وصوّت واكشف المافيا', de: 'Diskutiere, stimme ab, finde die Mafia' },
  hunter: { ar: 'لما تطلع، بتاخذ حدا معك', de: 'Wenn du rausfliegst, nimmst du jemanden mit' },
  jester: { ar: 'هدفك إن المدينة تطردك بالتصويت', de: 'Dein Ziel: von der Stadt rausgewählt werden' },
};

const WINNER_TEXT: Record<Winner, { ar: string; de: string; icon: string }> = {
  town: { ar: 'المدينة فازت', de: 'Die Stadt gewinnt', icon: '🏙️' },
  mafia: { ar: 'المافيا فازت', de: 'Die Mafia gewinnt', icon: '🔫' },
  jester: { ar: 'المهرّج فاز', de: 'Der Narr gewinnt', icon: '🃏' },
};

const names = (ids: string[], players: Players) => ids.map((id) => players[id]!.name).join('، ');

function MafiaRunning({ game }: { game: MafiaGame }) {
  const update = useGameStore((s) => s.update);
  const settings = useSettings();
  const players: Players = Object.fromEntries(game.players.map((p) => [p.id, p]));
  const set: SetGame = (fn) => update((a) => (a.kind === 'mafia' ? { ...a, data: fn(a.data) } : a));
  const human = game.config.narrator === 'human';

  switch (game.phase) {
    case 'reveal':
      return (
        <RevealRound
          state={game.reveal}
          players={players}
          minRevealMs={settings.minRevealMs}
          forgotRoleEnabled={settings.forgotRoleEnabled}
          renderCard={(id) => <RoleCard game={game} playerId={id} players={players} />}
          onConfirm={() => set((g) => ({ ...g, reveal: confirmPlayer(g.reveal) }))}
          onNext={() => set((g) => ({ ...g, reveal: nextPlayer(g.reveal) }))}
          onStart={() => set((g) => afterReveal(g))}
          startLabel={
            human
              ? { ar: 'سلّموا الجوال للراوي', de: 'Handy an die Erzählerin / den Erzähler' }
              : { ar: 'ابدأ الليل', de: 'Nacht beginnen' }
          }
        />
      );
    case 'handToNarrator':
      return (
        <Screen className="justify-center text-center">
          <BiText
            ar={`سلّموا الجوال للراوي: ${bidi(game.narrator!.name)}`}
            de={`Gebt das Handy an: ${bidi(game.narrator!.name)}`}
            size="lg"
          />
          <Button className="mt-6" onClick={() => set((g) => startNight(g))}>
            <BiText ar="أنا الراوي — ابدأ الليل" de="Ich erzähle – Nacht beginnen" size="sm" />
          </Button>
        </Screen>
      );
    case 'night':
      return human ? (
        <NarratorNight game={game} players={players} set={set} />
      ) : (
        <AppNight game={game} players={players} set={set} />
      );
    case 'morning':
      return <Morning game={game} players={players} onContinue={() => set(afterMorning)} />;
    case 'hunter':
      return <Hunter game={game} players={players} onShoot={(id) => set((g) => hunterShoot(g, id))} />;
    case 'day':
      return (
        <Screen>
          <QuitGame />
          <BiText ar={`☀️ النهار ${game.day}`} de={`Tag ${game.day}`} size="lg" />
          <Roster game={game} players={players} />
          {game.config.discussionMs && <Timer initialMs={game.config.discussionMs} />}
          {human && <NarratorBoard game={game} players={players} />}
          <StickyFooter>
            <Button onClick={() => set(toDayVote)}>
              <BiText ar="للتصويت" de="Zur Abstimmung" size="sm" />
            </Button>
          </StickyFooter>
        </Screen>
      );
    case 'vote':
      return (
        <VoteFlow
          state={game.vote!}
          dispatch={(a: VoteAction) =>
            set((g) => ({ ...g, vote: g.vote ? voteReducer(g.vote, a, cryptoRng) : g.vote }))
          }
          players={players}
          prompt={{ ar: 'مين بدك تطلّع من اللعبة؟', de: 'Wen willst du rauswählen?' }}
          onContinue={(result) => set((g) => afterDayVote(g, result))}
        />
      );
    case 'voteResult':
      return <VoteOut game={game} players={players} onContinue={() => set((g) => afterVoteResult(g))} />;
    case 'end':
      return <GameEnd game={game} players={players} />;
  }
}

/** Reveal card. Mafia members see their team. */
function RoleCard({ game, playerId, players }: { game: MafiaGame; playerId: string; players: Players }) {
  const role = game.roles[playerId]!;
  const team = teamOf(role);
  const partners = team === 'mafia' ? mafiaTeam(game).filter((id) => id !== playerId) : [];
  return (
    <div className="flex flex-col items-center gap-3" data-testid="mafia-card" data-role={role}>
      <span className="text-5xl" aria-hidden>
        {ROLE_ICONS[role]}
      </span>
      <BiText
        ar={`أنت: ${ROLE_NAMES[role].ar}`}
        de={`Du bist: ${ROLE_NAMES[role].de}`}
        size="card"
        className={team === 'mafia' ? 'text-red-400' : ''}
      />
      <BiText ar={ROLE_TEXT[role].ar} de={ROLE_TEXT[role].de} size="sm" className="text-muted" />
      {partners.length > 0 && (
        <BiText
          ar={`فريقك: ${partners.map((id) => `${bidi(players[id]!.name)} (${ROLE_NAMES[game.roles[id]!].ar})`).join('، ')}`}
          de={`Dein Team: ${partners.map((id) => `${bidi(players[id]!.name)} (${ROLE_NAMES[game.roles[id]!].de})`).join(', ')}`}
          size="md"
        />
      )}
    </div>
  );
}

// ---------- night: app narrator ----------

function AppNight({ game, players, set }: { game: MafiaGame; players: Players; set: SetGame }) {
  const n = game.night!;
  if (n.step === 'done')
    return (
      <Screen className="justify-center text-center">
        <span className="text-6xl" aria-hidden>
          🌅
        </span>
        <BiText ar="الكل يفتح عيونه" de="Alle öffnen die Augen" size="lg" />
        <Button className="mt-6" onClick={() => set((g) => applyNight(g))}>
          <BiText ar="إعلان الصباح" de="Morgen verkünden" size="sm" />
        </Button>
      </Screen>
    );
  const actorId = n.order[n.index]!;
  const p = players[actorId]!;
  if (n.step === 'pass')
    return (
      <PassPhoneScreen
        key={`night-${n.night}-${n.index}`}
        name={p.name}
        color={p.color}
        mode="hold"
        onConfirm={() => set(openPanel)}
        note={
          <BiText
            ar={`🌙 الليلة ${n.night} — ${n.index + 1} من ${n.order.length}`}
            de={`Nacht ${n.night} – ${n.index + 1} von ${n.order.length}`}
            size="sm"
          />
        }
      />
    );
  return (
    <NightPanel
      key={`panel-${n.night}-${n.index}`}
      game={game}
      actorId={actorId}
      players={players}
      onSubmit={(t) => set((g) => submitPanel(g, t))}
      onHide={() => set(closePanel)}
    />
  );
}

/** Every panel looks alike (a name list + «تم» after 5 s), so onlookers learn nothing. */
function NightPanel({
  game,
  actorId,
  players,
  onSubmit,
  onHide,
}: {
  game: MafiaGame;
  actorId: string;
  players: Players;
  onSubmit: (targetId: string) => void;
  onHide: () => void;
}) {
  useBlockBack(true);
  const [choice, setChoice] = useState<string | null>(null);
  const [openedAt] = useState(() => Date.now());
  const [now, setNow] = useState(openedAt);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    const hide = () => document.visibilityState === 'hidden' && onHide();
    const leave = () => onHide();
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', leave);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', leave);
    };
  }, [onHide]);

  const night = game.night!.night;
  const role = game.roles[actorId]!;
  const task = nightTaskOf(role);
  const left = Math.max(0, NIGHT_PANEL_MS - (now - openedAt));
  const me = players[actorId]!;

  let title: { ar: string; de: string };
  let targets: string[];
  let extra: ReactNode = null;
  switch (task) {
    case 'mafia': {
      title = { ar: '🔫 مين الضحية الليلة؟', de: 'Wer ist heute Nacht das Opfer?' };
      targets = mafiaTargets(game);
      const picks = game.night!.actions.mafiaPicks;
      const partners = mafiaTeam(game).filter((id) => id !== actorId && isAlive(game, id));
      extra = partners.length > 0 && (
        <ul className="rounded-2xl bg-mafia/40 p-3 text-sm" data-testid="partner-picks">
          {partners.map((id) => (
            <li key={id}>
              {players[id]!.name}: {picks[id] ? `اختار ${players[picks[id]]!.name}` : 'لسا ما اختار'}
            </li>
          ))}
        </ul>
      );
      break;
    }
    case 'doctor':
      title = { ar: '🩺 مين بدك تحمي الليلة؟', de: 'Wen beschützt du heute Nacht?' };
      targets = doctorTargets(game, actorId, night);
      break;
    case 'detective':
      title = { ar: '🔎 مين بدك تفحص؟', de: 'Wen willst du prüfen?' };
      targets = otherAlive(game, actorId);
      extra = choice && <Peek mafia={looksLikeMafia(game, choice)} name={players[choice]!.name} />;
      break;
    case 'suspect':
      title = { ar: '🤔 مين بتشك فيه؟', de: 'Wen verdächtigst du?' };
      targets = otherAlive(game, actorId);
      break;
  }

  return (
    <section
      data-testid="night-panel"
      data-task={task}
      className="safe-page fixed inset-0 z-30 flex flex-col gap-3 overflow-y-auto bg-bg"
    >
      <p className="text-center text-muted">
        {me.name} · {ROLE_ICONS[role]} {ROLE_NAMES[role].ar}
      </p>
      <BiText ar={title.ar} de={title.de} size="lg" />
      {extra}
      <ul className="grid grid-cols-2 gap-2" data-testid="night-targets">
        {targets.map((id) => {
          const t = players[id]!;
          const on = choice === id;
          return (
            <li key={id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => setChoice(id)}
                className={`btn w-full rounded-2xl px-3 text-lg ${on ? 'ring-4 ring-accent' : ''}`}
                style={{
                  background: on ? t.color : 'var(--color-surface)',
                  color: on ? textOn(t.color) : undefined,
                }}
              >
                {t.name}
              </button>
            </li>
          );
        })}
      </ul>
      <StickyFooter>
        <Button disabled={!choice || left > 0} onClick={() => choice && onSubmit(choice)}>
          {left > 0 ? `تم (${Math.ceil(left / 1000)})` : 'تم'}
        </Button>
      </StickyFooter>
    </section>
  );
}

/** Detective result, visible only while pressed. */
function Peek({ mafia, name }: { mafia: boolean; name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      data-testid="peek"
      className="reveal-card btn min-h-24 rounded-2xl bg-surface-2 px-4"
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={() => setOpen(true)}
      onPointerUp={() => setOpen(false)}
      onPointerLeave={() => setOpen(false)}
      onPointerCancel={() => setOpen(false)}
    >
      {open ? (
        <span data-testid="peek-result" data-mafia={mafia}>
          <BiText
            ar={mafia ? `${name}: مافيا` : `${name}: مو مافيا`}
            de={mafia ? 'Mafia' : 'Keine Mafia'}
            size="lg"
            className={mafia ? 'text-red-400' : 'text-emerald-400'}
          />
        </span>
      ) : (
        <BiText ar="اضغط مطولاً لتشوف النتيجة" de="Gedrückt halten für das Ergebnis" size="sm" />
      )}
    </button>
  );
}

// ---------- night: human narrator ----------

const SCRIPT_TEXT = {
  sleep: { ar: 'الكل يغمّض عيونه', de: 'Alle schließen die Augen' },
  mafia: { ar: 'المافيا تفتح عيونها وتختار ضحية', de: 'Die Mafia öffnet die Augen und wählt ein Opfer' },
  doctor: {
    ar: 'الطبيب يفتح عيونه ويختار مين يحمي',
    de: 'Der Arzt öffnet die Augen und wählt, wen er schützt',
  },
  detective: {
    ar: 'المحقق يفتح عيونه ويختار مين يفحص',
    de: 'Der Detektiv öffnet die Augen und wählt, wen er prüft',
  },
  wake: { ar: 'الكل يفتح عيونه', de: 'Alle öffnen die Augen' },
};
const SCRIPT_CLOSE = {
  mafia: { ar: 'المافيا تغمّض عيونها', de: 'Die Mafia schließt die Augen' },
  doctor: { ar: 'الطبيب يغمّض عيونه', de: 'Der Arzt schließt die Augen' },
  detective: { ar: 'المحقق يغمّض عيونه', de: 'Der Detektiv schließt die Augen' },
};

function NarratorNight({ game, players, set }: { game: MafiaGame; players: Players; set: SetGame }) {
  const n = game.night!;
  const script = narratorScript(game);
  const step = script[Math.min(n.scriptIndex, script.length - 1)]!;
  const a = n.actions;

  let actor: string | undefined;
  let targets: string[] = [];
  let chosen: string | undefined;
  if (step.kind === 'mafia') {
    actor = mafiaTeam(game).find((id) => isAlive(game, id));
    targets = mafiaTargets(game);
    chosen = actor && a.mafiaPicks[actor];
  } else if (step.kind === 'doctor') {
    actor = step.actorId;
    targets = doctorTargets(game, actor, n.night);
    chosen = a.doctorSaves[actor];
  } else if (step.kind === 'detective') {
    actor = step.actorId;
    targets = otherAlive(game, actor);
    chosen = a.checks[actor];
  }
  const acting = step.kind !== 'sleep' && step.kind !== 'wake' && step.alive;
  const needsChoice = acting && !chosen;

  return (
    <Screen>
      <p className="text-center text-muted" data-testid="script-step">
        🌙 الليلة {n.night} · {n.scriptIndex + 1}/{script.length}
      </p>
      <div className="rounded-3xl bg-surface-2 p-5 text-center">
        <p className="mb-2 text-sm text-muted">اقرأ بصوت عالٍ / Laut vorlesen</p>
        <BiText ar={SCRIPT_TEXT[step.kind].ar} de={SCRIPT_TEXT[step.kind].de} size="lg" />
      </div>
      {step.kind !== 'sleep' && step.kind !== 'wake' && !step.alive && (
        <p className="text-center text-amber-400">
          هذا الدور طلع من اللعبة. استنى شوي وكمّل، حتى ما حدا يعرف.
        </p>
      )}
      {acting && (
        <>
          {actor && step.kind !== 'mafia' && (
            <p className="text-center text-muted">
              {ROLE_ICONS[game.roles[actor]!]} {players[actor]!.name}
            </p>
          )}
          <ul className="grid grid-cols-2 gap-2" data-testid="night-targets">
            {targets.map((id) => (
              <li key={id}>
                <button
                  type="button"
                  aria-pressed={chosen === id}
                  onClick={() => set((g) => narratorRecord(g, id))}
                  className={`btn w-full rounded-2xl px-3 ${chosen === id ? 'bg-accent font-bold text-black' : 'bg-surface'}`}
                >
                  {players[id]!.name}
                </button>
              </li>
            ))}
          </ul>
          {step.kind === 'detective' && chosen && (
            <p className="text-center text-2xl font-bold" data-testid="narrator-check">
              {looksLikeMafia(game, chosen) ? '👍 مافيا / Mafia' : '👎 مو مافيا / Keine Mafia'}
            </p>
          )}
          {chosen && (
            <div className="rounded-2xl bg-surface p-3 text-center">
              <BiText ar={SCRIPT_CLOSE[step.kind].ar} de={SCRIPT_CLOSE[step.kind].de} size="sm" />
            </div>
          )}
        </>
      )}
      <NarratorBoard game={game} players={players} />
      <StickyFooter>
        {step.kind === 'wake' ? (
          <Button onClick={() => set((g) => applyNight(narratorNext(g)))}>
            <BiText ar="إعلان الصباح" de="Morgen verkünden" size="sm" />
          </Button>
        ) : (
          <Button disabled={needsChoice} onClick={() => set(narratorNext)}>
            <BiText ar="التالي" de="Weiter" size="sm" />
          </Button>
        )}
      </StickyFooter>
    </Screen>
  );
}

/** Human narrator only: every role at a glance. */
function NarratorBoard({ game }: { game: MafiaGame; players?: Players }) {
  return (
    <details className="rounded-2xl bg-surface p-3" data-testid="narrator-board">
      <summary className="cursor-pointer font-bold">لوحة الراوي (كل الأدوار)</summary>
      <ul className="mt-2 flex flex-col gap-1">
        {game.players.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-2">
            <PlayerChip name={p.name} color={p.color} size="sm" struck={!isAlive(game, p.id)} />
            <span>
              {ROLE_ICONS[game.roles[p.id]!]} {ROLE_NAMES[game.roles[p.id]!].ar}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

// ---------- day ----------

function Roster({ game, players }: { game: MafiaGame; players: Players }) {
  return (
    <ul className="flex flex-wrap justify-center gap-2" aria-label="اللاعبون" data-testid="roster">
      {game.players.map((p) => (
        <li key={p.id}>
          <PlayerChip name={players[p.id]!.name} color={p.color} size="sm" struck={!isAlive(game, p.id)} />
        </li>
      ))}
    </ul>
  );
}

function RoleLine({ game, id }: { game: MafiaGame; id: string }) {
  const r = game.roles[id]!;
  return (
    <BiText
      ar={`كان: ${ROLE_ICONS[r]} ${ROLE_NAMES[r].ar}`}
      de={`war: ${ROLE_NAMES[r].de}`}
      size="md"
      className="text-muted"
    />
  );
}

function Morning({
  game,
  players,
  onContinue,
}: {
  game: MafiaGame;
  players: Players;
  onContinue: () => void;
}) {
  const out = game.lastNight!;
  const killed = out.killed ? players[out.killed]! : null;
  return (
    <Screen className="justify-center text-center">
      <span className="text-6xl" aria-hidden>
        ☀️
      </span>
      <BiText ar={`صباح الخير — اليوم ${game.day}`} de={`Guten Morgen – Tag ${game.day}`} size="lg" />
      <div className="pop-in rounded-3xl bg-surface-2 p-6" data-testid="morning">
        {killed ? (
          <>
            <BiText ar={`قُتل ${bidi(killed.name)}`} de={`${bidi(killed.name)} wurde getötet`} size="card" />
            {game.config.revealRoleOnExit && <RoleLine game={game} id={killed.id} />}
          </>
        ) : (
          <BiText ar="ما حدا مات الليلة" de="Niemand ist gestorben" size="card" />
        )}
      </div>
      {out.saved && game.config.announceSave && (
        <BiText
          ar="حاولت المافيا القتل بس الطبيب أنقذ الضحية"
          de="Die Mafia hat es versucht, aber der Arzt hat das Opfer gerettet"
          size="md"
          className="text-emerald-400"
        />
      )}
      <Button className="mt-6" onClick={onContinue}>
        <BiText ar="متابعة" de="Weiter" size="sm" />
      </Button>
    </Screen>
  );
}

function VoteOut({
  game,
  players,
  onContinue,
}: {
  game: MafiaGame;
  players: Players;
  onContinue: () => void;
}) {
  const id = game.lastEliminated?.id ?? null;
  const p = id ? players[id]! : null;
  return (
    <Screen className="justify-center text-center">
      <div className="pop-in rounded-3xl bg-surface-2 p-6" data-testid="vote-out">
        {p ? (
          <>
            <BiText ar={`${bidi(p.name)} طلع من اللعبة`} de={`${bidi(p.name)} ist raus`} size="card" />
            {(game.config.revealRoleOnExit || game.roles[p.id] === 'jester') && (
              <RoleLine game={game} id={p.id} />
            )}
          </>
        ) : (
          <BiText ar="ما حدا طلع" de="Niemand ist raus" size="card" />
        )}
      </div>
      <Button className="mt-6" onClick={onContinue}>
        <BiText ar="متابعة" de="Weiter" size="sm" />
      </Button>
    </Screen>
  );
}

function Hunter({
  game,
  players,
  onShoot,
}: {
  game: MafiaGame;
  players: Players;
  onShoot: (id: string) => void;
}) {
  const hunter = players[game.hunter!.hunterId]!;
  const [choice, setChoice] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  if (shown && choice) {
    const p = players[choice]!;
    return (
      <Screen className="justify-center text-center">
        <div className="pop-in rounded-3xl bg-surface-2 p-6" data-testid="hunter-shot">
          <BiText
            ar={`🏹 ${bidi(p.name)} طلع مع الصيّاد`}
            de={`${bidi(p.name)} geht mit dem Jäger`}
            size="lg"
          />
          {game.config.revealRoleOnExit && <RoleLine game={game} id={p.id} />}
        </div>
        <Button className="mt-6" onClick={() => onShoot(choice)}>
          <BiText ar="متابعة" de="Weiter" size="sm" />
        </Button>
      </Screen>
    );
  }
  return (
    <Screen>
      <BiText
        ar={`🏹 الصيّاد ${bidi(hunter.name)} ياخذ حدا معه`}
        de={`Der Jäger ${bidi(hunter.name)} nimmt jemanden mit`}
        size="lg"
      />
      <ul className="grid grid-cols-2 gap-2" data-testid="hunter-targets">
        {aliveIds(game).map((id) => (
          <li key={id}>
            <button
              type="button"
              aria-pressed={choice === id}
              onClick={() => setChoice(id)}
              className={`btn w-full rounded-2xl px-3 ${choice === id ? 'bg-accent font-bold text-black' : 'bg-surface'}`}
            >
              {players[id]!.name}
            </button>
          </li>
        ))}
      </ul>
      <StickyFooter>
        <Button disabled={!choice} onClick={() => setShown(true)}>
          تأكيد
        </Button>
      </StickyFooter>
    </Screen>
  );
}

// ---------- end ----------

function GameEnd({ game, players }: { game: MafiaGame; players: Players }) {
  const update = useGameStore((s) => s.update);
  const start = useGameStore((s) => s.start);
  const end = useGameStore((s) => s.end);
  const navigate = useNavigate();
  const points = game.points;
  const w = WINNER_TEXT[game.winner!];

  // Add this game to the evening's scoreboard exactly once.
  useEffect(() => {
    const live = useGameStore.getState().active;
    if (!points || live?.kind !== 'mafia' || live.data.recorded) return;
    update((a) => (a.kind === 'mafia' ? { ...a, data: { ...a.data, recorded: true } } : a));
    const mafia = names(mafiaTeam(game), players);
    void addRound(game.groupId, 'mafia', points, {
      ar: `${w.ar} — المافيا: ${bidi(mafia)}`,
      de: `${w.de} – Mafia: ${bidi(mafia)}`,
    });
  }, [game, players, points, update, w]);

  const sus = mostSuspected(game);
  const rows = [...game.players].sort((a, b) => (points?.[b.id] ?? 0) - (points?.[a.id] ?? 0));

  return (
    <Screen>
      <div
        className="pop-in rounded-3xl bg-surface-2 p-6 text-center"
        data-testid="winner"
        data-winner={game.winner}
      >
        <span className="text-6xl" aria-hidden>
          {w.icon}
        </span>
        <BiText ar={w.ar} de={w.de} size="card" />
      </div>
      <ol className="flex flex-col gap-2" data-testid="game-points">
        {rows.map((p) => {
          const r = game.roles[p.id]!;
          return (
            <li key={p.id} className="flex min-h-12 items-center gap-3 rounded-xl bg-surface px-3">
              <PlayerChip name={p.name} color={p.color} size="sm" struck={!isAlive(game, p.id)} />
              <span className="text-sm text-muted">
                {ROLE_ICONS[r]} {ROLE_NAMES[r].ar}
              </span>
              <span className="ms-auto text-2xl font-bold tabular-nums">
                <span dir="ltr" data-testid={`points-${p.name}`}>
                  +{points?.[p.id] ?? 0}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      {sus && (
        <p className="text-center text-muted">
          🤔 أكثر واحد انشك فيه بالليل: {players[sus.id]!.name} ({sus.count})
        </p>
      )}
      <div className="mt-auto flex flex-col gap-2">
        <Button
          onClick={() =>
            start({
              kind: 'mafia',
              route: '/mafia',
              data: newMafiaGame(
                game.groupId,
                game.players,
                game.narrator,
                game.config,
                cryptoRng,
                game.gameNo + 1,
              ),
            })
          }
        >
          <BiText ar="لعبة جديدة" de="Neues Spiel" size="sm" />
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => navigate('/scores')}>
            لوحة النقاط
          </Button>
          <Button
            variant="secondary"
            className="flex-1"
            onClick={() => {
              end();
              navigate('/', { replace: true });
            }}
          >
            إنهاء
          </Button>
        </div>
      </div>
    </Screen>
  );
}
