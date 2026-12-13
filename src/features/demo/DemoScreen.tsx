import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useGameStore } from '../../app/gameStore';
import { useRoster } from '../../db/players';
import { useSettings } from '../../db/settings';
import type { Bi, Player } from '../../db/types';
import { BiText } from '../../components/BiText';
import { RevealRound } from '../../components/RevealRound';
import { Timer } from '../../components/Timer';
import { VoteFlow } from '../../components/VoteFlow';
import { Button, Screen, TopBar } from '../../components/ui';
import { PlayerChip } from '../../components/PlayerChip';
import { cryptoRng, pickOne } from '../../lib/random';
import { confirmPlayer, nextPlayer, startReveal } from '../reveal/engine';
import { startVote, voteReducer, type VoteAction } from '../vote/engine';
import type { DemoGame } from './types';

const DEMO_WORDS: Bi[] = [
  { ar: 'قهوة', de: 'Kaffee' },
  { ar: 'بطريق', de: 'Pinguin' },
  { ar: 'طيارة', de: 'Flugzeug' },
  { ar: 'شمسية', de: 'Regenschirm' },
  { ar: 'كنافة', de: 'Kanafeh' },
  { ar: 'دراجة', de: 'Fahrrad' },
  { ar: 'قلعة', de: 'Burg' },
  { ar: 'فيل', de: 'Elefant' },
  { ar: 'مكتبة', de: 'Bibliothek' },
  { ar: 'بركان', de: 'Vulkan' },
];

export const MIN_DEMO_PLAYERS = 3;

export function DemoScreen() {
  const active = useGameStore((s) => s.active);
  const game = active?.kind === 'demo' ? active.data : null;
  return game ? <DemoRunning game={game} /> : <DemoSetup />;
}

function DemoSetup() {
  const roster = useRoster();
  const settings = useSettings();
  const start = useGameStore((s) => s.start);
  const [mode, setMode] = useState<'secret' | 'open' | null>(null);
  if (!roster) return <Screen>…</Screen>;
  const players = roster.playing;
  const voteMode = mode ?? settings.voteMode;
  const enough = players.length >= MIN_DEMO_PLAYERS;

  function begin() {
    const cards = Object.fromEntries(players.map((p) => [p.id, pickOne(DEMO_WORDS, cryptoRng)]));
    const data: DemoGame = {
      groupId: roster!.group.id,
      players,
      cards,
      phase: 'reveal',
      reveal: startReveal(players.map((p) => p.id)),
      vote: null,
      voteMode,
    };
    start({ kind: 'demo', route: '/demo', data });
  }

  return (
    <Screen>
      <TopBar title="جولة تجريبية" />
      <p className="text-muted">
        كل لاعب يكشف بطاقة فيها كلمة عشوائية، ثم مؤقت نقاش، ثم تصويت. الجولة لا تُحسب في النقاط.
      </p>
      <div className="flex flex-wrap gap-2">
        {players.map((p) => (
          <PlayerChip key={p.id} name={p.name} color={p.color} size="sm" />
        ))}
      </div>
      <div className="flex gap-1 self-start rounded-full bg-surface-2 p-1">
        {(['secret', 'open'] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={voteMode === m}
            onClick={() => setMode(m)}
            className={`min-h-10 rounded-full px-4 ${voteMode === m ? 'bg-accent font-bold text-black' : ''}`}
          >
            تصويت {m === 'secret' ? 'سري' : 'مفتوح'}
          </button>
        ))}
      </div>
      {!enough && (
        <p className="text-amber-400">
          تحتاج {MIN_DEMO_PLAYERS} لاعبين على الأقل.{' '}
          <Link to="/players" className="underline">
            أضف لاعبين
          </Link>
        </p>
      )}
      <Button disabled={!enough} onClick={begin} className="mt-auto">
        ابدأ ({players.length} لاعب)
      </Button>
    </Screen>
  );
}

function DemoRunning({ game }: { game: DemoGame }) {
  const update = useGameStore((s) => s.update);
  const end = useGameStore((s) => s.end);
  const settings = useSettings();
  const navigate = useNavigate();
  const players: Record<string, Player> = Object.fromEntries(game.players.map((p) => [p.id, p]));

  const set = (fn: (d: DemoGame) => DemoGame) =>
    update((g) => (g.kind === 'demo' ? { ...g, data: fn(g.data) } : g));

  const dispatchVote = (a: VoteAction) =>
    set((d) => (d.vote ? { ...d, vote: voteReducer(d.vote, a, cryptoRng) } : d));

  function finish() {
    end();
    navigate('/', { replace: true });
  }

  switch (game.phase) {
    case 'reveal':
      return (
        <RevealRound
          state={game.reveal}
          players={players}
          minRevealMs={settings.minRevealMs}
          forgotRoleEnabled={settings.forgotRoleEnabled}
          renderCard={(id) => <DemoCard word={game.cards[id]!} />}
          onConfirm={() => set((d) => ({ ...d, reveal: confirmPlayer(d.reveal) }))}
          onNext={() => set((d) => ({ ...d, reveal: nextPlayer(d.reveal) }))}
          onStart={() => set((d) => ({ ...d, phase: 'discuss' }))}
          startLabel={{ ar: 'للنقاش', de: 'Zur Diskussion' }}
        />
      );
    case 'discuss':
      return (
        <Screen>
          <TopBar title="نقاش" />
          <BiText ar="ناقشوا!" de="Diskutiert!" size="lg" />
          <Timer initialMs={60_000} />
          <Button
            className="mt-auto"
            onClick={() =>
              set((d) => ({
                ...d,
                phase: 'vote',
                vote: startVote({
                  mode: d.voteMode,
                  voterIds: d.players.map((p) => p.id),
                  candidateIds: d.players.map((p) => p.id),
                  allowSelf: false,
                  revote: true,
                  tieRule: 'none',
                }),
              }))
            }
          >
            <BiText ar="للتصويت" de="Zur Abstimmung" size="sm" />
          </Button>
        </Screen>
      );
    case 'vote':
      return (
        <VoteFlow
          state={game.vote!}
          dispatch={dispatchVote}
          players={players}
          onContinue={() => set((d) => ({ ...d, phase: 'finished' }))}
        />
      );
    case 'finished':
      return (
        <Screen className="justify-center text-center">
          <BiText ar="انتهت الجولة التجريبية" de="Testrunde beendet" size="lg" />
          <Button onClick={finish}>الرئيسية</Button>
        </Screen>
      );
  }
}

function DemoCard({ word }: { word: Bi }) {
  return (
    <div className="flex flex-col items-center gap-4">
      <BiText ar="بطاقة تجريبية" de="Testkarte" size="sm" className="text-muted" />
      <BiText ar={word.ar} de={word.de} size="card" />
    </div>
  );
}
