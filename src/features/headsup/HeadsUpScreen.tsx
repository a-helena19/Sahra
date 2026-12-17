import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGameStore } from '../../app/gameStore';
import { addRound } from '../../db/sessions';
import { useSettings } from '../../db/settings';
import { getUsageMap, markUsed } from '../../db/usage';
import { categoryById, WORDS, wordById } from '../../data/words';
import { BiText } from '../../components/BiText';
import { PlayerChip } from '../../components/PlayerChip';
import { QuitGame } from '../../components/QuitGame';
import { Button, Screen, StickyFooter } from '../../components/ui';
import { bidi } from '../../lib/bidi';
import { beep, sounds } from '../../lib/sound';
import { crossedWarning, formatMs, remaining } from '../../lib/timing';
import { useBlockBack } from '../../lib/useBlockBack';
import { useWakeLock } from '../../lib/wakeLock';
import { TeamScores } from '../teams/TeamScores';
import {
  answer,
  buildQueue,
  correctCount,
  currentTeam,
  currentWordId,
  endTurn,
  newHeadsUpGame,
  nextHolder,
  pauseTurn,
  resumeTurn,
  startTurn,
  tickTurn,
  toggleResult,
  winningTeams,
} from './engine';
import { HeadsUpSetup } from './HeadsUpSetup';
import type { HeadsUpGame, HeadsUpMode } from './types';
import { requestTiltPermission, useTilt } from './useTilt';

export function HeadsUpScreen() {
  const active = useGameStore((s) => s.active);
  return active?.kind === 'headsup' ? <HeadsUpRunning game={active.data} /> : <HeadsUpSetup />;
}

type SetGame = (fn: (g: HeadsUpGame) => HeadsUpGame) => void;

function useSetGame(): SetGame {
  const update = useGameStore((s) => s.update);
  return (fn) => update((a) => (a.kind === 'headsup' ? { ...a, data: fn(a.data) } : a));
}

const MODE_TEXT: Record<HeadsUpMode, { ar: string; de: string }> = {
  describe: { ar: 'الفريق يوصف بالكلام', de: 'Das Team beschreibt mit Worten' },
  act: { ar: 'الفريق يمثّل بدون كلام', de: 'Das Team spielt es pantomimisch vor' },
  oneWord: { ar: 'الفريق يقول كلمة وحدة بس كل مرة', de: 'Das Team sagt jeweils nur ein Wort' },
};

function HeadsUpRunning({ game }: { game: HeadsUpGame }) {
  if (game.phase === 'playing') return <Playing game={game} />;
  if (game.phase === 'review') return <Review game={game} />;
  if (game.phase === 'end') return <GameEnd game={game} />;
  return <Ready game={game} />;
}

function Ready({ game }: { game: HeadsUpGame }) {
  const setGame = useSetGame();
  const [count, setCount] = useState<number | null>(null);
  const [tiltOk, setTiltOk] = useState<boolean | null>(null);
  const queue = useRef<string[] | null>(null);
  const team = currentTeam(game);
  const holder = game.players.find((p) => p.id === nextHolder(game))!;

  // 3-2-1, then the turn starts
  useEffect(() => {
    if (count === null) return;
    if (count === 0) {
      const q = queue.current;
      if (q) setGame((g) => startTurn(g, q, Date.now()));
      return;
    }
    beep(660, 90);
    const id = setTimeout(() => setCount(count - 1), 800);
    return () => clearTimeout(id);
  }, [count, setGame]);

  async function go() {
    if (game.config.tilt) setTiltOk(await requestTiltPermission());
    const usage = await getUsageMap();
    queue.current = buildQueue(
      WORDS,
      { ...game.config, lastCategoryId: game.lastCategoryId },
      usage,
      game.usedWordIds,
    );
    setCount(3);
  }

  if (count !== null) {
    return (
      <section
        className="safe-page fixed inset-0 z-30 grid place-items-center"
        style={{ background: team.color, color: '#fff' }}
        data-testid="countdown"
      >
        <span className="pop-in text-[10rem] font-bold tabular-nums" key={count}>
          {count || '🚀'}
        </span>
      </section>
    );
  }

  return (
    <Screen>
      <QuitGame />
      <p className="text-center text-muted">
        الجولة {game.round} من {game.config.rounds}
      </p>
      <TeamScores teams={game.teams} scores={game.scores} highlight={game.teamIndex} />
      <div
        className="flex flex-col items-center gap-4 rounded-3xl p-6 text-center"
        style={{ background: team.color, color: '#fff' }}
        data-testid="ready"
      >
        <BiText ar={`دور ${team.name.ar}`} de={`${team.name.de} ist dran`} size="lg" />
        <PlayerChip name={holder.name} color={holder.color} />
        <BiText
          ar={`${bidi(holder.name)}، حط الجوال على جبينك والشاشة لبرّا`}
          de={`${bidi(holder.name)}, halte das Handy an die Stirn, Display nach außen`}
          size="sm"
        />
        <BiText ar={MODE_TEXT[game.config.mode].ar} de={MODE_TEXT[game.config.mode].de} size="sm" />
      </div>
      {game.config.tilt && tiltOk === false && (
        <p role="alert" className="text-center text-amber-400">
          الإمالة مش مسموحة على هذا الجوال — استعمل الأزرار.
        </p>
      )}
      <StickyFooter>
        <Button onClick={() => void go()}>
          <BiText ar="ابدأ" de="Los" size="sm" />
        </Button>
      </StickyFooter>
    </Screen>
  );
}

function Playing({ game }: { game: HeadsUpGame }) {
  const setGame = useSetGame();
  const { soundOn } = useSettings();
  const [now, setNow] = useState(() => Date.now());
  const [flash, setFlash] = useState<'ok' | 'skip' | null>(null);
  const turn = game.turn!;
  const team = game.teams[turn.teamIndex]!;
  const wordId = currentWordId(game);
  const paused = turn.timer.status === 'paused';
  const left = remaining(turn.timer, now);
  const prevLeft = useRef(left);
  const lastTap = useRef(0);

  useBlockBack();
  useWakeLock(!paused);

  // clock: warning beep at 10 s, done sound and review at 0
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      const n = Date.now();
      setNow(n);
      const r = remaining(turn.timer, n);
      if (soundOn && crossedWarning(prevLeft.current, r)) sounds.warning();
      prevLeft.current = r;
      if (r === 0) {
        if (soundOn) sounds.done();
        setGame((g) => tickTurn(g, n));
      }
    }, 200);
    return () => clearInterval(id);
  }, [paused, turn.timer, soundOn, setGame]);

  // spec: usage is recorded as soon as a word is in play
  useEffect(() => {
    if (wordId) void markUsed(wordId);
  }, [wordId]);

  // leaving the app pauses the turn
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') setGame((g) => pauseTurn(g, Date.now()));
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
    };
  }, [setGame]);

  const act = (ok: boolean) => {
    const n = Date.now();
    if (paused || n - lastTap.current < 400) return; // no double counting
    lastTap.current = n;
    if (soundOn) beep(ok ? 988 : 330, 140);
    setFlash(ok ? 'ok' : 'skip');
    setTimeout(() => setFlash(null), 350);
    setGame((g) => answer(g, ok, n));
  };
  useTilt(game.config.tilt && !paused, (a) => act(a === 'correct'));

  const w = wordId ? wordById(wordId) : null;
  return (
    <section
      className="safe-page fixed inset-0 z-30 flex flex-col gap-3 text-center transition-colors"
      style={{
        background: flash === 'ok' ? '#15803d' : flash === 'skip' ? '#b45309' : team.color,
        color: '#fff',
      }}
      data-testid="playing"
    >
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label="إيقاف مؤقت"
          className="grid size-12 place-items-center rounded-full bg-black/25 text-2xl"
          onClick={() => setGame((g) => pauseTurn(g, Date.now()))}
        >
          ⏸
        </button>
        <span
          dir="ltr"
          role="timer"
          className={`text-5xl font-bold tabular-nums ${left <= 10_000 ? 'animate-pulse' : ''}`}
        >
          {formatMs(left)}
        </span>
        <span
          className="grid size-12 place-items-center rounded-full bg-black/25 text-xl font-bold"
          data-testid="turn-correct"
        >
          {correctCount(turn.results)}
        </span>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-2" data-testid="hu-word">
        {w && (
          <>
            <span className="text-sm opacity-80">
              {categoryById(w.categoryId).icon} {categoryById(w.categoryId).name.ar}
            </span>
            <BiText ar={w.text.ar} de={w.text.de} size="huge" />
          </>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 pb-2">
        <button
          type="button"
          onClick={() => act(false)}
          className="min-h-32 rounded-3xl bg-amber-600 text-2xl font-bold"
          data-testid="hu-skip"
        >
          <BiText ar="تخطّي" de="Überspringen" size="md" />
        </button>
        <button
          type="button"
          onClick={() => act(true)}
          className="min-h-32 rounded-3xl bg-green-600 text-2xl font-bold"
          data-testid="hu-correct"
        >
          <BiText ar="صح ✓" de="Richtig" size="md" />
        </button>
      </div>

      {paused && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-6 bg-black/90 p-6">
          <BiText ar="متوقّف" de="Pausiert" size="card" />
          <p className="text-6xl font-bold tabular-nums" dir="ltr">
            {formatMs(left)}
          </p>
          <Button className="w-full" onClick={() => setGame((g) => resumeTurn(g, Date.now()))}>
            <BiText ar="كمّل" de="Weiter" size="sm" />
          </Button>
        </div>
      )}
    </section>
  );
}

function Review({ game }: { game: HeadsUpGame }) {
  const setGame = useSetGame();
  const turn = game.turn!;
  const team = game.teams[turn.teamIndex]!;
  const ok = correctCount(turn.results);
  const last = game.round === game.config.rounds && turn.teamIndex === game.teams.length - 1;
  return (
    <Screen>
      <div
        className="rounded-3xl p-4 text-center"
        style={{ background: team.color, color: '#fff' }}
        data-testid="review"
      >
        <BiText ar="خلص الوقت!" de="Zeit ist um!" size="lg" />
        <p className="mt-2 text-5xl font-bold tabular-nums" data-testid="review-count">
          {ok}
        </p>
        <BiText ar={`${team.name.ar}: كلمات صح`} de={`${team.name.de}: richtige Wörter`} size="sm" />
      </div>
      <p className="text-center text-sm text-muted">ضغطة غلط؟ اضغط على الكلمة لتصلّحها.</p>
      <ul className="flex flex-col gap-2" data-testid="review-list">
        {turn.results.map((r, i) => {
          const w = wordById(r.wordId);
          return (
            <li key={r.wordId}>
              <button
                type="button"
                aria-pressed={r.ok}
                onClick={() => setGame((g) => toggleResult(g, i))}
                className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-4 ${r.ok ? 'bg-green-700/60' : 'bg-surface'}`}
              >
                <span className="text-xl" aria-hidden>
                  {r.ok ? '✓' : '↷'}
                </span>
                <span className="font-bold">{w.text.ar}</span>
                <span lang="de" dir="ltr" className="text-sm text-muted">
                  {w.text.de}
                </span>
              </button>
            </li>
          );
        })}
        {turn.results.length === 0 && <li className="text-center text-muted">ولا كلمة هالمرة.</li>}
      </ul>
      <StickyFooter>
        <Button onClick={() => setGame(endTurn)}>{last ? 'النتيجة' : 'الفريق التالي'}</Button>
      </StickyFooter>
    </Screen>
  );
}

function endTitle(game: HeadsUpGame): { ar: string; de: string } {
  const winners = winningTeams(game.teams, game.scores);
  if (winners.length === 0) return { ar: 'ولا فريق سجّل', de: 'Kein Team hat gepunktet' };
  if (winners.length > 1) return { ar: 'تعادل!', de: 'Unentschieden!' };
  return { ar: `${winners[0]!.name.ar} فاز`, de: `${winners[0]!.name.de} gewinnt` };
}

function GameEnd({ game }: { game: HeadsUpGame }) {
  const update = useGameStore((s) => s.update);
  const start = useGameStore((s) => s.start);
  const end = useGameStore((s) => s.end);
  const navigate = useNavigate();
  const points = game.points!;
  const title = endTitle(game);

  // Add to the evening's scoreboard exactly once.
  useEffect(() => {
    const live = useGameStore.getState().active;
    if (live?.kind !== 'headsup' || live.data.recorded) return;
    update((a) => (a.kind === 'headsup' ? { ...a, data: { ...a.data, recorded: true } } : a));
    const title = endTitle(game);
    const line = game.teams.map((t) => `${t.name.ar} ${game.scores[t.id]}`).join(' · ');
    const lineDe = game.teams.map((t) => `${t.name.de} ${game.scores[t.id]}`).join(' · ');
    void addRound(game.groupId, 'headsup', points, {
      ar: `${title.ar} — ${line}`,
      de: `${title.de} – ${lineDe}`,
    });
  }, [game, points, update]);

  const rows = [...game.players].sort((a, b) => (points[b.id] ?? 0) - (points[a.id] ?? 0));
  return (
    <Screen>
      <div className="pop-in rounded-3xl bg-surface-2 p-6 text-center" data-testid="winner">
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
                +{points[p.id] ?? 0}
              </span>
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-auto flex flex-col gap-2">
        <Button
          onClick={() =>
            start({
              kind: 'headsup',
              route: '/headsup',
              data: newHeadsUpGame(game.groupId, game.players, game.config, game.teams, game.gameNo + 1),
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
