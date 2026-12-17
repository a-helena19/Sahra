import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGameStore } from '../../app/gameStore';
import { addRound } from '../../db/sessions';
import { useSettings } from '../../db/settings';
import { getUsageMap, markUsed } from '../../db/usage';
import { QUESTIONS, questionById } from '../../data/survey';
import { BiText } from '../../components/BiText';
import { PlayerChip } from '../../components/PlayerChip';
import { QuitGame } from '../../components/QuitGame';
import { Button, Screen, StickyFooter } from '../../components/ui';
import { bidi } from '../../lib/bidi';
import { beep } from '../../lib/sound';
import { TeamScores } from '../teams/TeamScores';
import {
  buzz,
  choose,
  currentAnswerer,
  endFeud,
  faceoffAnswer,
  faceoffTurn,
  feudWinner,
  isLastRound,
  newFeudGame,
  other,
  pickQuestion,
  playAnswer,
  showAll,
  startRound,
  stealAnswer,
  strike,
  STRIKES,
  undo,
} from './engine';
import { FeudSetup } from './FeudSetup';
import type { FeudGame, FeudRound, TeamIdx } from './types';

export function FeudScreen() {
  const active = useGameStore((s) => s.active);
  return active?.kind === 'feud' ? <FeudRunning game={active.data} /> : <FeudSetup />;
}

type SetGame = (fn: (g: FeudGame) => FeudGame) => void;

function useSetGame(): SetGame {
  const update = useGameStore((s) => s.update);
  return (fn) => update((a) => (a.kind === 'feud' ? { ...a, data: fn(a.data) } : a));
}

const nameOf = (g: FeudGame, id: string) => g.players.find((p) => p.id === id)!;

/** Picks the least recently used question and starts the next round. */
async function nextQuestion(g: FeudGame, setGame: SetGame) {
  const usage = await getUsageMap();
  const id = pickQuestion(
    QUESTIONS.map((q) => q.id),
    usage,
    g.usedQuestionIds,
  );
  await markUsed(id);
  const values = questionById(id).answers.map((a) => a.points);
  setGame((x) => startRound(x, id, values));
}

function FeudRunning({ game }: { game: FeudGame }) {
  const setGame = useSetGame();
  useEffect(() => {
    if (game.phase === 'round' && !game.round) void nextQuestion(game, setGame);
  }, [game, setGame]);

  if (game.phase === 'end') return <GameEnd game={game} />;
  if (!game.round) return <Screen>…</Screen>;
  if (game.round.stage === 'buzz') return <FaceoffStart game={game} round={game.round} />;
  return <HostBoard game={game} round={game.round} />;
}

function RoundHeader({ game, round }: { game: FeudGame; round: FeudRound }) {
  return (
    <>
      <div className="flex items-center justify-between">
        <QuitGame />
        <span className="text-muted">
          الجولة {round.no} من {game.config.rounds}
          {round.multiplier > 1 && (
            <span className="ms-2 rounded-full bg-accent px-2 font-bold text-black" data-testid="double">
              ×{round.multiplier}
            </span>
          )}
        </span>
      </div>
      <TeamScores teams={game.teams} scores={game.scores} highlight={round.control} />
    </>
  );
}

function QuestionCard({ round }: { round: FeudRound }) {
  const q = questionById(round.questionId);
  return (
    <div className="rounded-3xl bg-feud/30 p-4 ring-2 ring-feud" data-testid="feud-question">
      <BiText ar={q.q.ar} de={q.q.de} size="lg" />
    </div>
  );
}

// ---------- face-off start ----------

function FaceoffStart({ game, round }: { game: FeudGame; round: FeudRound }) {
  const setGame = useSetGame();
  const [buzzer, setBuzzer] = useState(false);
  const [a, b] = round.faceoff.playerIds.map((id) => nameOf(game, id));
  if (buzzer) return <Buzzer game={game} round={round} onDone={(t) => setGame((g) => buzz(g, t))} />;
  return (
    <Screen>
      <RoundHeader game={game} round={round} />
      <BiText ar="المواجهة" de="Duell" size="lg" />
      <div className="flex items-center justify-center gap-3">
        <PlayerChip name={a!.name} color={game.teams[0].color} />
        <span className="text-2xl font-bold">ضد</span>
        <PlayerChip name={b!.name} color={game.teams[1].color} />
      </div>
      <QuestionCard round={round} />
      <p className="text-center text-muted">
        المقدّم يقرأ السؤال بصوت عالي، وبعدين يحط الجوال بين اللاعبين ويضغط «الجرس».
      </p>
      <StickyFooter>
        {game.config.buzzer && (
          <Button onClick={() => setBuzzer(true)} data-testid="open-buzzer">
            🔔 الجرس
          </Button>
        )}
        <p className="text-center text-sm text-muted">{game.config.buzzer ? 'أو: ' : ''}مين كان أسرع؟</p>
        <div className="flex gap-2">
          {([0, 1] as const).map((t) => (
            <Button
              key={t}
              variant="secondary"
              className="flex-1"
              style={{ background: game.teams[t].color, color: '#fff' }}
              onClick={() => setGame((g) => buzz(g, t))}
              data-testid={`first-${t}`}
            >
              {nameOf(game, round.faceoff.playerIds[t]).name}
            </Button>
          ))}
        </div>
      </StickyFooter>
    </Screen>
  );
}

/** Phone flat between the two face-off players: first tap wins. Team 2's half is upside down. */
function Buzzer({ game, round, onDone }: { game: FeudGame; round: FeudRound; onDone: (t: TeamIdx) => void }) {
  const { soundOn } = useSettings();
  const [first, setFirst] = useState<TeamIdx | null>(null);
  const press = (t: TeamIdx) => {
    if (first !== null) return;
    setFirst(t);
    if (soundOn) beep(1046, 300, 0.3);
  };
  if (first !== null) {
    const p = nameOf(game, round.faceoff.playerIds[first]);
    return (
      <section
        className="safe-page fixed inset-0 z-30 flex flex-col items-center justify-center gap-6 text-center"
        style={{ background: game.teams[first].color, color: '#fff' }}
        data-testid="buzz-winner"
      >
        <span className="pop-in text-7xl" aria-hidden>
          ⚡
        </span>
        <BiText ar={`${bidi(p.name)} أسرع!`} de={`${bidi(p.name)} war schneller!`} size="card" />
        <Button className="w-full" onClick={() => onDone(first)}>
          المقدّم ياخذ الجوال
        </Button>
      </section>
    );
  }
  return (
    <section className="fixed inset-0 z-30 flex flex-col" data-testid="buzzer">
      {([1, 0] as const).map((t) => (
        <button
          key={t}
          type="button"
          onPointerDown={() => press(t)}
          data-testid={`buzzer-${t}`}
          className={`flex flex-1 flex-col items-center justify-center gap-2 text-white ${t === 1 ? 'rotate-180' : ''}`}
          style={{ background: game.teams[t].color }}
        >
          <span className="text-7xl" aria-hidden>
            🔔
          </span>
          <span className="text-2xl font-bold">{nameOf(game, round.faceoff.playerIds[t]).name}</span>
          <span lang="de" dir="ltr" className="opacity-80">
            Drück zuerst!
          </span>
        </button>
      ))}
    </section>
  );
}

// ---------- host board ----------

type Flash = { kind: 'hit'; index: number } | { kind: 'x'; strikes: number } | null;

function statusText(game: FeudGame, r: FeudRound): { ar: string; de: string } {
  const team = (t: TeamIdx) => game.teams[t].name;
  switch (r.stage) {
    case 'faceoff': {
      const t = faceoffTurn(r)!;
      const p = bidi(nameOf(game, r.faceoff.playerIds[t]).name);
      return { ar: `${p} يجاوب`, de: `${p} antwortet` };
    }
    case 'choose': {
      const t = team(r.faceoff.winner!);
      return {
        ar: `${t.ar} ربح المواجهة: نلعب ولا نمرّر؟`,
        de: `${t.de} gewinnt das Duell: spielen oder passen?`,
      };
    }
    case 'play': {
      const p = bidi(nameOf(game, currentAnswerer(game)!).name);
      return { ar: `دور ${p} (${team(r.control!).ar})`, de: `${p} ist dran (${team(r.control!).de})` };
    }
    case 'steal': {
      const t = team(other(r.control!));
      return {
        ar: `${t.ar}: تشاوروا، جواب واحد للسرقة!`,
        de: `${t.de}: beratet euch, eine Antwort zum Klauen!`,
      };
    }
    default: {
      const t = team(r.winner!);
      const pts = r.pot * r.multiplier;
      return r.stolen
        ? { ar: `${t.ar} سرق ${pts} نقطة!`, de: `${t.de} klaut ${pts} Punkte!` }
        : { ar: `${t.ar} ربح ${pts} نقطة`, de: `${t.de} gewinnt ${pts} Punkte` };
    }
  }
}

function HostBoard({ game, round: r }: { game: FeudGame; round: FeudRound }) {
  const setGame = useSetGame();
  const { soundOn } = useSettings();
  const [flash, setFlash] = useState<Flash>(null);
  const [board, setBoard] = useState(false);
  const [busy, setBusy] = useState(false);
  const q = questionById(r.questionId);
  const tapAnswers = r.stage === 'faceoff' || r.stage === 'play' || r.stage === 'steal';

  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(null), 1400);
    return () => clearTimeout(id);
  }, [flash]);

  const hit = (i: number) => {
    if (soundOn) {
      beep(880, 120);
      setTimeout(() => beep(1320, 220), 130);
    }
    setFlash({ kind: 'hit', index: i });
    setGame((g) =>
      r.stage === 'faceoff' ? faceoffAnswer(g, i) : r.stage === 'play' ? playAnswer(g, i) : stealAnswer(g, i),
    );
  };
  const miss = () => {
    if (soundOn) beep(150, 450, 0.3);
    setFlash({ kind: 'x', strikes: r.stage === 'play' ? r.strikes + 1 : 1 });
    setGame((g) =>
      r.stage === 'faceoff' ? faceoffAnswer(g, null) : r.stage === 'play' ? strike(g) : stealAnswer(g, null),
    );
  };

  if (board) return <BoardView game={game} round={r} onBack={() => setBoard(false)} />;

  const status = statusText(game, r);
  return (
    <Screen>
      <RoundHeader game={game} round={r} />
      <QuestionCard round={r} />
      <div
        className={`rounded-2xl p-3 text-center ${r.stage === 'result' ? 'pop-in bg-accent text-black' : 'bg-surface-2'}`}
        data-testid={r.stage === 'result' ? 'round-result' : 'feud-status'}
      >
        <BiText ar={status.ar} de={status.de} size="md" />
      </div>
      <div className="flex items-center justify-between px-1">
        <span className="text-3xl text-red-500" data-testid="strikes" aria-label={`${r.strikes} أخطاء`}>
          {'✗'.repeat(r.stage === 'play' || r.stage === 'steal' ? r.strikes : 0)}
          <span className="text-surface-2">{'✗'.repeat(r.stage === 'play' ? STRIKES - r.strikes : 0)}</span>
        </span>
        <span className="text-muted">
          بالجولة:{' '}
          <span className="text-2xl font-bold text-ink tabular-nums" data-testid="pot">
            {r.pot}
          </span>
          {r.multiplier > 1 && ` ×${r.multiplier}`}
        </span>
      </div>

      <ol className="flex flex-col gap-2" data-testid="host-answers">
        {q.answers.map((a, i) => {
          const shown = r.revealed.includes(i);
          return (
            <li key={i}>
              <button
                type="button"
                disabled={shown || !tapAnswers}
                onClick={() => hit(i)}
                data-testid={`answer-${i}`}
                data-revealed={shown}
                className={`flex min-h-14 w-full items-center gap-3 rounded-xl px-3 text-start ${shown ? 'bg-accent text-black' : 'bg-surface'} ${!shown && !tapAnswers ? 'opacity-50' : ''}`}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-black/20 font-bold">
                  {i + 1}
                </span>
                <span className="flex-1">
                  <span className="block font-bold">{a.text.ar}</span>
                  <span lang="de" dir="ltr" className="block text-sm opacity-75">
                    {a.text.de}
                  </span>
                </span>
                <span className="text-xl font-bold tabular-nums">{a.points}</span>
              </button>
            </li>
          );
        })}
      </ol>
      {tapAnswers && <p className="text-center text-sm text-muted">قالوا جواب من اللوحة؟ اضغط عليه.</p>}

      <StickyFooter>
        {tapAnswers && (
          <Button variant="danger" onClick={miss} data-testid="feud-x">
            {r.stage === 'steal' ? '✗ السرقة فشلت' : r.stage === 'faceoff' ? '✗ مش على اللوحة' : '✗ غلط'}
          </Button>
        )}
        {r.stage === 'choose' && (
          <div className="flex gap-2">
            <Button
              className="flex-1"
              onClick={() => setGame((g) => choose(g, true))}
              data-testid="choose-play"
            >
              <BiText ar="نلعب" de="Spielen" size="sm" />
            </Button>
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => setGame((g) => choose(g, false))}
              data-testid="choose-pass"
            >
              <BiText ar="نمرّر" de="Passen" size="sm" />
            </Button>
          </div>
        )}
        {r.stage === 'result' && (
          <>
            {!r.shownAll && r.revealed.length < q.answers.length && (
              <Button variant="secondary" onClick={() => setGame(showAll)}>
                اكشف باقي الأجوبة
              </Button>
            )}
            <Button
              disabled={busy}
              data-testid="next-round"
              onClick={() => {
                if (isLastRound(game)) return setGame(endFeud);
                setBusy(true);
                void nextQuestion(game, setGame).finally(() => setBusy(false));
              }}
            >
              {isLastRound(game) ? 'النتيجة النهائية' : 'الجولة التالية'}
            </Button>
          </>
        )}
        <div className="flex gap-2">
          <Button
            variant="secondary"
            className="flex-1"
            onClick={() => setBoard(true)}
            data-testid="show-board"
          >
            📺 اعرض اللوحة
          </Button>
          {game.undo.length > 0 && (
            <Button variant="secondary" onClick={() => setGame(undo)} data-testid="undo">
              ↶ تراجع
            </Button>
          )}
        </div>
      </StickyFooter>

      {flash && <FlashOverlay game={game} round={r} flash={flash} />}
    </Screen>
  );
}

function FlashOverlay({ round, flash }: { game: FeudGame; round: FeudRound; flash: NonNullable<Flash> }) {
  const q = questionById(round.questionId);
  if (flash.kind === 'x') {
    return (
      <div className="fixed inset-0 z-40 grid place-items-center bg-black/85" data-testid="flash-x">
        <span className="pop-in text-[9rem] font-bold leading-none text-red-500">
          {'✗'.repeat(flash.strikes)}
        </span>
      </div>
    );
  }
  const a = q.answers[flash.index]!;
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/85 p-6" data-testid="flash-hit">
      <div className="pop-in flex flex-col items-center gap-3 rounded-3xl bg-accent p-8 text-black">
        <BiText ar={a.text.ar} de={a.text.de} size="card" />
        <span className="text-6xl font-bold tabular-nums">{a.points}</span>
      </div>
    </div>
  );
}

/** For the room: hidden answers show only their number. */
function BoardView({ game, round: r, onBack }: { game: FeudGame; round: FeudRound; onBack: () => void }) {
  const q = questionById(r.questionId);
  return (
    <section
      className="safe-page fixed inset-0 z-30 flex flex-col gap-3 overflow-y-auto bg-bg"
      data-testid="board-view"
    >
      <TeamScores teams={game.teams} scores={game.scores} highlight={r.control} />
      <BiText ar={q.q.ar} de={q.q.de} size="lg" />
      <ol className="flex flex-col gap-2">
        {q.answers.map((a, i) => {
          const shown = r.revealed.includes(i);
          const late = !shown && r.shownAll;
          return (
            <li
              key={i}
              className={`flex min-h-14 items-center gap-3 rounded-xl px-3 ${shown ? 'bg-accent text-black' : late ? 'bg-surface-2' : 'bg-feud'}`}
              data-testid={`slot-${i}`}
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-black/25 font-bold text-white">
                {i + 1}
              </span>
              {shown || late ? (
                <>
                  <span className="flex-1">
                    <span className="block font-bold">{a.text.ar}</span>
                    <span lang="de" dir="ltr" className="block text-sm opacity-75">
                      {a.text.de}
                    </span>
                  </span>
                  <span className="text-xl font-bold tabular-nums">{shown ? a.points : ''}</span>
                </>
              ) : (
                <span className="flex-1" />
              )}
            </li>
          );
        })}
      </ol>
      <div className="flex items-center justify-between text-xl">
        <span className="text-4xl text-red-500">{'✗'.repeat(r.strikes)}</span>
        <span>
          بالجولة: <b className="tabular-nums">{r.pot}</b>
          {r.multiplier > 1 && ` ×${r.multiplier}`}
        </span>
      </div>
      <Button className="mt-auto" onClick={onBack} data-testid="board-back">
        رجوع للمقدّم
      </Button>
    </section>
  );
}

// ---------- end ----------

function endTitle(game: FeudGame): { ar: string; de: string } {
  const w = feudWinner(game.scores);
  if (w === null) return { ar: 'تعادل!', de: 'Unentschieden!' };
  return { ar: `${game.teams[w].name.ar} فاز`, de: `${game.teams[w].name.de} gewinnt` };
}

function GameEnd({ game }: { game: FeudGame }) {
  const update = useGameStore((s) => s.update);
  const start = useGameStore((s) => s.start);
  const end = useGameStore((s) => s.end);
  const navigate = useNavigate();
  const points = game.points!;
  const w = feudWinner(game.scores);
  const title = endTitle(game);

  useEffect(() => {
    const live = useGameStore.getState().active;
    if (live?.kind !== 'feud' || live.data.recorded) return;
    const title = endTitle(game);
    update((a) => (a.kind === 'feud' ? { ...a, data: { ...a.data, recorded: true } } : a));
    void addRound(game.groupId, 'feud', points, {
      ar: `${title.ar} — ${game.scores[0]} : ${game.scores[1]}`,
      de: `${title.de} – ${game.scores[0]} : ${game.scores[1]}`,
    });
  }, [game, points, update]);

  const members = game.players.filter((p) => p.id in points);
  const rows = [...members].sort((a, b) => points[b.id]! - points[a.id]!);
  return (
    <Screen>
      <div
        className="pop-in rounded-3xl bg-surface-2 p-6 text-center"
        data-testid="winner"
        data-winner={w ?? 'tie'}
      >
        <span className="text-6xl" aria-hidden>
          🏆
        </span>
        <BiText ar={title.ar} de={title.de} size="card" />
      </div>
      <TeamScores teams={game.teams} scores={game.scores} />
      <ol className="flex flex-col gap-2" data-testid="game-points">
        {rows.map((p) => (
          <li key={p.id} className="flex min-h-12 items-center gap-3 rounded-xl bg-surface px-3">
            <PlayerChip name={p.name} color={p.color} size="sm" />
            <span className="ms-auto text-2xl font-bold tabular-nums">
              <span dir="ltr" data-testid={`points-${p.name}`}>
                +{points[p.id]}
              </span>
            </span>
          </li>
        ))}
      </ol>
      <p className="text-center text-sm text-muted">المقدّم: {nameOf(game, game.hostId).name} — شكراً! 🎤</p>
      <div className="mt-auto flex flex-col gap-2">
        <Button
          onClick={() =>
            start({
              kind: 'feud',
              route: '/feud',
              data: newFeudGame(
                game.groupId,
                game.players,
                game.hostId,
                game.config,
                game.teams,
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
