import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGameStore } from '../../app/gameStore';
import { addRound } from '../../db/sessions';
import { useSettings } from '../../db/settings';
import type { Player } from '../../db/types';
import { categoryById, wordById, type Word } from '../../data/words';
import { BiText } from '../../components/BiText';
import { PlayerChip } from '../../components/PlayerChip';
import { RevealRound } from '../../components/RevealRound';
import { QuitGame } from '../../components/QuitGame';
import { Timer } from '../../components/Timer';
import { VoteFlow } from '../../components/VoteFlow';
import { Button, Screen } from '../../components/ui';
import { bidi } from '../../lib/bidi';
import { cryptoRng } from '../../lib/random';
import { textOn } from '../players/colors';
import { confirmPlayer, nextPlayer } from '../reveal/engine';
import { voteReducer, type VoteAction } from '../vote/engine';
import {
  afterReveal,
  afterUnmask,
  afterVote,
  cardFor,
  nextSpeaker,
  submitGuess,
  toScore,
  toVote,
} from './engine';
import { ImpostorSetup } from './ImpostorSetup';
import { startImpostorRound } from './start';
import type { ImpostorGame } from './types';

export function ImpostorScreen() {
  const active = useGameStore((s) => s.active);
  return active?.kind === 'impostor' ? <ImpostorRunning game={active.data} /> : <ImpostorSetup />;
}

const names = (ids: string[], players: Record<string, Player>) =>
  ids.map((id) => players[id]!.name).join('، ');

function ImpostorRunning({ game }: { game: ImpostorGame }) {
  const update = useGameStore((s) => s.update);
  const settings = useSettings();
  const players: Record<string, Player> = Object.fromEntries(game.players.map((p) => [p.id, p]));
  const word = wordById(game.round.wordId);
  const set = (fn: (g: ImpostorGame) => ImpostorGame) =>
    update((a) => (a.kind === 'impostor' ? { ...a, data: fn(a.data) } : a));

  switch (game.phase) {
    case 'reveal':
      return (
        <RevealRound
          state={game.reveal}
          players={players}
          minRevealMs={settings.minRevealMs}
          forgotRoleEnabled={settings.forgotRoleEnabled}
          renderCard={(id) => <ImpostorCard game={game} playerId={id} word={word} players={players} />}
          onConfirm={() => set((g) => ({ ...g, reveal: confirmPlayer(g.reveal) }))}
          onNext={() => set((g) => ({ ...g, reveal: nextPlayer(g.reveal) }))}
          onStart={() => set(afterReveal)}
          startLabel={{ ar: 'ابدأ جولة الكلمات', de: 'Wortrunde starten' }}
        />
      );
    case 'words':
      return <WordsTurn game={game} players={players} onNext={() => set(nextSpeaker)} />;
    case 'discuss':
      return (
        <Screen>
          <QuitGame />
          <BiText ar="نقاش حر" de="Freie Diskussion" size="lg" />
          <Timer initialMs={game.config.discussionMs ?? 120_000} />
          <Button className="mt-auto" onClick={() => set(toVote)}>
            <BiText ar="للتصويت" de="Zur Abstimmung" size="sm" />
          </Button>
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
          onContinue={() => set(afterVote)}
        />
      );
    case 'unmask':
      return <Unmask game={game} players={players} onContinue={() => set(afterUnmask)} />;
    case 'guess':
      return <Guess game={game} players={players} onGuess={(imp, w) => set((g) => submitGuess(g, imp, w))} />;
    case 'guessReveal':
      return <GuessReveal game={game} players={players} word={word} onContinue={() => set(toScore)} />;
    case 'score':
      return <RoundScore game={game} players={players} word={word} />;
  }
}

/** The secret card content. Built from cardFor(), so impostors never receive the word. */
function ImpostorCard({
  game,
  playerId,
  word,
  players,
}: {
  game: ImpostorGame;
  playerId: string;
  word: Word;
  players: Record<string, Player>;
}) {
  const card = cardFor(game, playerId, word);
  if (card.kind === 'word') {
    const w = card.wordId === word.id ? word : wordById(card.wordId);
    const cat = categoryById(card.categoryId);
    return (
      <div className="flex flex-col items-center gap-4" data-testid="card-word">
        <BiText ar={`${cat.icon} ${cat.name.ar}`} de={cat.name.de} size="sm" className="text-muted" />
        <BiText ar={w.text.ar} de={w.text.de} size="card" />
      </div>
    );
  }
  const cat = card.categoryId ? categoryById(card.categoryId) : null;
  return (
    <div className="flex flex-col items-center gap-3" data-testid="card-impostor">
      <span className="text-4xl" aria-hidden>
        🕵️
      </span>
      <BiText ar="أنت الامبوستر" de="Du bist der Impostor" size="card" className="text-red-400" />
      {cat && <BiText ar={`الفئة: ${cat.name.ar}`} de={`Kategorie: ${cat.name.de}`} size="sm" />}
      {card.hint && <BiText ar={`تلميح: ${card.hint.ar}`} de={`Hinweis: ${card.hint.de}`} size="lg" />}
      {card.partners.length > 0 && (
        <BiText
          ar={`معك: ${bidi(names(card.partners, players))}`}
          de={`Mit dir: ${bidi(names(card.partners, players))}`}
          size="sm"
        />
      )}
    </div>
  );
}

function WordsTurn({
  game,
  players,
  onNext,
}: {
  game: ImpostorGame;
  players: Record<string, Player>;
  onNext: () => void;
}) {
  const { round, index } = game.wordTurn;
  const id = game.round.speakingOrder[index]!;
  const p = players[id]!;
  return (
    <Screen className="text-center">
      <QuitGame />
      <p className="text-muted" data-testid="word-round">
        جولة الكلمات {round} من {game.config.wordRounds}
      </p>
      <div
        className="flex flex-1 flex-col items-center justify-center gap-6 rounded-3xl p-6"
        style={{ background: p.color, color: textOn(p.color) }}
      >
        <BiText ar="الدور على" de="Jetzt ist dran" size="md" />
        <span className="text-6xl font-bold break-all" data-testid="current-speaker">
          {p.name}
        </span>
        <BiText ar="قول كلمة وحدة مرتبطة" de="Sag ein passendes Wort" size="md" />
        {game.config.perPlayerMs && <TurnTimer key={`${round}-${index}`} ms={game.config.perPlayerMs} />}
      </div>
      <ol className="flex flex-wrap justify-center gap-1" aria-label="ترتيب الكلام">
        {game.round.speakingOrder.map((sid, i) => (
          <li key={sid} className={i === index ? '' : 'opacity-40'}>
            <PlayerChip name={players[sid]!.name} color={players[sid]!.color} size="sm" />
          </li>
        ))}
      </ol>
      <Button onClick={onNext}>
        <BiText ar="التالي" de="Weiter" size="sm" />
      </Button>
    </Screen>
  );
}

function TurnTimer({ ms }: { ms: number }) {
  const [left, setLeft] = useState(ms);
  useEffect(() => {
    const end = Date.now() + ms;
    const id = setInterval(() => setLeft(Math.max(0, end - Date.now())), 200);
    return () => clearInterval(id);
  }, [ms]);
  return (
    <div className="w-full">
      <div className="h-3 overflow-hidden rounded-full bg-black/30">
        <div
          className="h-full bg-white transition-[width] duration-200"
          style={{ width: `${(left / ms) * 100}%` }}
        />
      </div>
      <p className="mt-1 tabular-nums" dir="ltr">
        {Math.ceil(left / 1000)} s
      </p>
    </div>
  );
}

function Unmask({
  game,
  players,
  onContinue,
}: {
  game: ImpostorGame;
  players: Record<string, Player>;
  onContinue: () => void;
}) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShown(true), 1500);
    return () => clearTimeout(t);
  }, []);
  const exposed = game.vote?.result?.winner ?? null;
  const multi = game.round.impostorIds.length > 1;
  return (
    <Screen className="justify-center text-center">
      <BiText
        ar={multi ? 'الامبوسترز كانوا…' : 'الامبوستر كان…'}
        de={multi ? 'Die Impostoren waren …' : 'Der Impostor war …'}
        size="lg"
      />
      {!shown ? (
        <p className="pulse-dots text-6xl" aria-hidden>
          🥁
        </p>
      ) : (
        <ul className="flex flex-col items-center gap-4" data-testid="unmasked">
          {game.round.impostorIds.map((id, i) => {
            const p = players[id]!;
            const caught = exposed === id;
            return (
              <li
                key={id}
                className="pop-in flex flex-col items-center gap-2"
                style={{ animationDelay: `${i * 700}ms` }}
              >
                <span
                  className="rounded-3xl px-8 py-4 text-4xl font-bold"
                  style={{ background: p.color, color: textOn(p.color) }}
                >
                  🕵️ {p.name}
                </span>
                <BiText
                  ar={caught ? 'انكشف!' : 'نجا!'}
                  de={caught ? 'Erwischt!' : 'Entkommen!'}
                  size="md"
                  className={caught ? 'text-emerald-400' : 'text-red-400'}
                />
              </li>
            );
          })}
        </ul>
      )}
      {shown && game.config.undercover && (
        <div className="rounded-2xl bg-surface p-4">
          <BiText
            ar={`كلمة الكل: ${wordById(game.round.wordId).text.ar}`}
            de={`Wort: ${wordById(game.round.wordId).text.de}`}
            size="md"
          />
          <BiText
            ar={`كلمة المتخفّي: ${wordById(game.round.undercoverWordId!).text.ar}`}
            de={`Wort des Undercover: ${wordById(game.round.undercoverWordId!).text.de}`}
            size="sm"
            className="mt-2"
          />
        </div>
      )}
      {shown && (
        <Button className="mt-4" onClick={onContinue}>
          <BiText
            ar={game.config.undercover ? 'النقاط' : 'تخمين الكلمة'}
            de={game.config.undercover ? 'Punkte' : 'Wort raten'}
            size="sm"
          />
        </Button>
      )}
    </Screen>
  );
}

function Guess({
  game,
  players,
  onGuess,
}: {
  game: ImpostorGame;
  players: Record<string, Player>;
  onGuess: (impostorId: string, wordId: string) => void;
}) {
  const impId = game.round.impostorIds[game.guessIndex]!;
  return (
    <GuessPicker
      key={impId}
      impostor={players[impId]!}
      options={game.round.options}
      onGuess={(w) => onGuess(impId, w)}
    />
  );
}

function GuessPicker({
  impostor,
  options,
  onGuess,
}: {
  impostor: Player;
  options: string[];
  onGuess: (wordId: string) => void;
}) {
  const [choice, setChoice] = useState<string | null>(null);
  return (
    <Screen>
      <div
        className="rounded-2xl p-3 text-center"
        style={{ background: impostor.color, color: textOn(impostor.color) }}
      >
        <BiText
          ar={`${bidi(impostor.name)} يخمّن الكلمة`}
          de={`${bidi(impostor.name)} rät das Wort`}
          size="lg"
        />
      </div>
      <ul className="grid grid-cols-2 gap-2" data-testid="guess-options">
        {options.map((id) => {
          const w = wordById(id);
          return (
            <li key={id}>
              <button
                type="button"
                aria-pressed={choice === id}
                onClick={() => setChoice(id)}
                className={`flex min-h-24 w-full items-center justify-center rounded-2xl p-2 ${choice === id ? 'bg-impostor ring-4 ring-accent' : 'bg-surface'}`}
              >
                <BiText ar={w.text.ar} de={w.text.de} size="md" />
              </button>
            </li>
          );
        })}
      </ul>
      <Button className="mt-auto" disabled={!choice} onClick={() => choice && onGuess(choice)}>
        <BiText ar="تأكيد التخمين" de="Tipp bestätigen" size="sm" />
      </Button>
    </Screen>
  );
}

function GuessReveal({
  game,
  players,
  word,
  onContinue,
}: {
  game: ImpostorGame;
  players: Record<string, Player>;
  word: Word;
  onContinue: () => void;
}) {
  return (
    <Screen className="justify-center text-center">
      <BiText ar="الكلمة كانت" de="Das Wort war" size="md" />
      <div className="pop-in rounded-3xl bg-surface-2 p-6" data-testid="the-word">
        <BiText ar={word.text.ar} de={word.text.de} size="card" />
      </div>
      <ul className="flex flex-col gap-2">
        {game.round.impostorIds.map((id) => {
          const g = game.guesses[id];
          const right = g === word.id;
          return (
            <li key={id} className="flex items-center justify-between gap-3 rounded-xl bg-surface p-3">
              <PlayerChip name={players[id]!.name} color={players[id]!.color} size="sm" />
              <span>{g ? wordById(g).text.ar : '—'}</span>
              <span className={right ? 'text-emerald-400' : 'text-red-400'}>{right ? '✓ +2' : '✗'}</span>
            </li>
          );
        })}
      </ul>
      <Button className="mt-4" onClick={onContinue}>
        <BiText ar="النقاط" de="Punkte" size="sm" />
      </Button>
    </Screen>
  );
}

function RoundScore({
  game,
  players,
  word,
}: {
  game: ImpostorGame;
  players: Record<string, Player>;
  word: Word;
}) {
  const update = useGameStore((s) => s.update);
  const end = useGameStore((s) => s.end);
  const start = useGameStore((s) => s.start);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const points = game.points;

  // Add this round to the evening's scoreboard exactly once.
  useEffect(() => {
    // Read the live store, not the render's props: StrictMode runs effects twice.
    const live = useGameStore.getState().active;
    if (!points || live?.kind !== 'impostor' || live.data.recorded) return;
    update((a) => (a.kind === 'impostor' ? { ...a, data: { ...a.data, recorded: true } } : a));
    const imp = names(game.round.impostorIds, players);
    void addRound(game.groupId, 'impostor', points, {
      ar: `الكلمة: ${word.text.ar} — الامبوستر: ${bidi(imp)}`,
      de: `Wort: ${word.text.de} – Impostor: ${bidi(imp)}`,
    });
  }, [game, players, points, update, word]);

  const rows = [...game.players].sort((a, b) => (points?.[b.id] ?? 0) - (points?.[a.id] ?? 0));

  async function again() {
    setBusy(true);
    try {
      start({
        kind: 'impostor',
        route: '/impostor',
        data: await startImpostorRound(game.groupId, game.players, game.config, game.roundNo + 1),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <BiText ar={`نقاط الجولة ${game.roundNo}`} de={`Punkte Runde ${game.roundNo}`} size="lg" />
      <ol className="flex flex-col gap-2" data-testid="round-points">
        {rows.map((p) => (
          <li key={p.id} className="flex min-h-12 items-center gap-3 rounded-xl bg-surface px-3">
            <PlayerChip name={p.name} color={p.color} size="sm" />
            {game.round.impostorIds.includes(p.id) && <span aria-label="امبوستر">🕵️</span>}
            <span
              className="ms-auto text-2xl font-bold tabular-nums"
              dir="ltr"
              data-testid={`points-${p.name}`}
            >
              +{points?.[p.id] ?? 0}
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-auto flex flex-col gap-2">
        <Button disabled={busy} onClick={() => void again()}>
          <BiText ar="جولة جديدة" de="Neue Runde" size="sm" />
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
