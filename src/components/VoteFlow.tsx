import { useEffect, useState } from 'react';
import { BiText } from './BiText';
import { Button, Screen } from './ui';
import { PassPhoneScreen } from './PassPhoneScreen';
import { PlayerChip } from './PlayerChip';
import { textOn } from '../features/players/colors';
import type { Bi, Player } from '../db/types';
import { DEFAULT_VOTE_PROMPT } from '../data/strings/cards';
import { bidi } from '../lib/bidi';
import {
  currentVoter,
  eligibleTargets,
  type VoteAction,
  type VoteResult,
  type VoteState,
} from '../features/vote/engine';

/** Controlled voting UI; the parent persists VoteState and applies actions with voteReducer. */
export function VoteFlow({
  state,
  dispatch,
  players,
  prompt = DEFAULT_VOTE_PROMPT,
  onContinue,
}: {
  state: VoteState;
  dispatch: (a: VoteAction) => void;
  players: Record<string, Player>;
  prompt?: Bi;
  onContinue: (result: VoteResult) => void;
}) {
  if (state.step === 'done' && state.result) {
    return (
      <VoteResultView result={state.result} players={players} onContinue={() => onContinue(state.result!)} />
    );
  }
  if (state.step === 'open')
    return <OpenVote state={state} dispatch={dispatch} players={players} prompt={prompt} />;

  const voterId = currentVoter(state)!;
  const voter = players[voterId]!;
  const revoteNote =
    state.round === 2 ? (
      <div className="rounded-2xl bg-black/70 px-4 py-3 text-white">
        <BiText ar="تعادل! إعادة التصويت بين:" de="Gleichstand! Neue Abstimmung zwischen:" size="sm" />
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {state.candidates.map((id) => (
            <PlayerChip key={id} name={players[id]!.name} color={players[id]!.color} size="sm" />
          ))}
        </div>
      </div>
    ) : null;

  if (state.step === 'pass') {
    return (
      <PassPhoneScreen
        key={`vote-pass-${state.round}-${state.voterIndex}`}
        name={voter.name}
        color={voter.color}
        mode="hold"
        holdLabel={{ ar: 'اضغط مطولاً لفتح الورقة', de: 'Gedrückt halten, um den Zettel zu öffnen' }}
        onConfirm={() => dispatch({ type: 'openBallot' })}
        note={revoteNote}
      />
    );
  }

  return (
    <Ballot
      key={`ballot-${state.round}-${state.voterIndex}`}
      voter={voter}
      targets={eligibleTargets(state, voterId).map((id) => players[id]!)}
      prompt={prompt}
      onCast={(targetId) => dispatch({ type: 'cast', voterId, targetId })}
    />
  );
}

function Ballot({
  voter,
  targets,
  prompt,
  onCast,
}: {
  voter: Player;
  targets: Player[];
  prompt: Bi;
  onCast: (id: string) => void;
}) {
  const [choice, setChoice] = useState<string | null>(null);
  const chosen = targets.find((t) => t.id === choice);
  return (
    <section
      data-testid="ballot"
      className="safe-page fixed inset-0 z-30 flex flex-col gap-3 overflow-y-auto bg-bg"
    >
      <p className="text-center text-muted">{voter.name}</p>
      <BiText ar={prompt.ar} de={prompt.de} size="lg" />
      <ul className="flex flex-col gap-2 pb-28">
        {targets.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              aria-pressed={choice === t.id}
              onClick={() => setChoice(t.id)}
              className={`btn flex w-full items-center gap-3 rounded-2xl px-4 text-start text-lg ${choice === t.id ? 'ring-4 ring-accent' : ''}`}
              style={{
                background: choice === t.id ? t.color : 'var(--color-surface)',
                color: choice === t.id ? textOn(t.color) : undefined,
              }}
            >
              <span className="size-4 rounded-full" style={{ background: t.color }} aria-hidden />
              {t.name}
            </button>
          </li>
        ))}
      </ul>
      <div className="safe-page fixed inset-x-0 bottom-0 bg-bg/95">
        <Button className="w-full" disabled={!chosen} onClick={() => chosen && onCast(chosen.id)}>
          <BiText
            ar={chosen ? `تأكيد: ${bidi(chosen.name)}` : 'اختر اسماً'}
            de={chosen ? `Bestätigen: ${bidi(chosen.name)}` : 'Wähle einen Namen'}
            size="sm"
          />
        </Button>
      </div>
    </section>
  );
}

function OpenVote({
  state,
  dispatch,
  players,
  prompt,
}: {
  state: VoteState;
  dispatch: (a: VoteAction) => void;
  players: Record<string, Player>;
  prompt: Bi;
}) {
  const used = Object.values(state.openCounts).reduce((a, b) => a + b, 0);
  const left = state.setup.voterIds.length - used;
  return (
    <Screen>
      <BiText ar={prompt.ar} de={prompt.de} size="lg" />
      {state.round === 2 && (
        <BiText
          ar="تعادل! إعادة التصويت"
          de="Gleichstand! Neue Abstimmung"
          size="sm"
          className="text-amber-400"
        />
      )}
      <p className="text-center text-muted">عدد الأيدي المرفوعة لكل اسم — باقي {left} صوت</p>
      <ul className="flex flex-col gap-2 pb-28">
        {state.candidates.map((id) => {
          const n = state.openCounts[id] ?? 0;
          return (
            <li key={id} className="flex min-h-14 items-center gap-2 rounded-2xl bg-surface px-3">
              <span className="size-4 rounded-full" style={{ background: players[id]!.color }} aria-hidden />
              <span className="flex-1 text-lg">{players[id]!.name}</span>
              <button
                type="button"
                aria-label={`ناقص صوت لـ ${players[id]!.name}`}
                className="size-12 rounded-full bg-surface-2 text-2xl"
                onClick={() => dispatch({ type: 'setOpenCount', targetId: id, count: n - 1 })}
              >
                −
              </button>
              <span className="w-8 text-center text-2xl font-bold tabular-nums">{n}</span>
              <button
                type="button"
                aria-label={`زيد صوت لـ ${players[id]!.name}`}
                className="size-12 rounded-full bg-accent text-2xl text-black disabled:opacity-40"
                disabled={left === 0}
                onClick={() => dispatch({ type: 'setOpenCount', targetId: id, count: n + 1 })}
              >
                +
              </button>
            </li>
          );
        })}
      </ul>
      <div className="safe-page fixed inset-x-0 bottom-0 bg-bg/95">
        <Button className="w-full" onClick={() => dispatch({ type: 'finishOpen' })}>
          <BiText ar="النتيجة" de="Ergebnis" size="sm" />
        </Button>
      </div>
    </Screen>
  );
}

/** Animated counters, then the top name. */
export function VoteResultView({
  result,
  players,
  onContinue,
}: {
  result: VoteResult;
  players: Record<string, Player>;
  onContinue: () => void;
}) {
  const [t, setT] = useState(0); // 0..1 animation progress
  useEffect(() => {
    const start = Date.now();
    const id = setInterval(() => {
      const p = Math.min(1, (Date.now() - start) / 1200);
      setT(p);
      if (p >= 1) clearInterval(id);
    }, 40);
    return () => clearInterval(id);
  }, []);

  const rows = Object.entries(result.counts).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...rows.map(([, n]) => n));
  const winner = result.winner ? players[result.winner] : null;

  return (
    <Screen>
      <BiText ar="نتيجة التصويت" de="Abstimmungsergebnis" size="lg" />
      <ul className="flex flex-col gap-2" data-testid="vote-counts">
        {rows.map(([id, n]) => (
          <li
            key={id}
            className="relative flex min-h-12 items-center overflow-hidden rounded-xl bg-surface px-3"
          >
            <span
              className="absolute inset-y-0 start-0 opacity-40"
              style={{ width: `${((n * t) / max) * 100}%`, background: players[id]!.color }}
            />
            <span className="relative flex-1 text-lg">{players[id]!.name}</span>
            <span className="relative text-2xl font-bold tabular-nums">{Math.round(n * t)}</span>
          </li>
        ))}
      </ul>
      {t >= 1 && (
        <div className="mt-2 flex flex-col items-center gap-3 text-center" data-testid="vote-outcome">
          {winner ? (
            <>
              <BiText ar="الأكثر أصواتاً" de="Die meisten Stimmen" size="md" />
              <PlayerChip name={winner.name} color={winner.color} />
              {result.decidedBy === 'random' && (
                <BiText ar="(تعادل — اختيار عشوائي)" de="(Gleichstand – Zufallsauswahl)" size="sm" />
              )}
            </>
          ) : (
            <BiText ar="تعادل — ما حدا انختار" de="Gleichstand – niemand wurde gewählt" size="md" />
          )}
          <Button className="mt-4 w-full" onClick={onContinue}>
            <BiText ar="متابعة" de="Weiter" size="sm" />
          </Button>
        </div>
      )}
    </Screen>
  );
}
