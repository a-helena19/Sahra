import { useState, type ReactNode } from 'react';
import { BiText } from './BiText';
import { Button, Screen } from './ui';
import { PassPhoneScreen } from './PassPhoneScreen';
import { RevealCard } from './RevealCard';
import { PlayerChip } from './PlayerChip';
import type { Player } from '../db/types';
import type { RevealState } from '../features/reveal/engine';

/**
 * Renders a reveal round: handover → card → next … → «الكل شاف بطاقته».
 * Controlled: the parent owns (and persists) RevealState.
 */
export function RevealRound({
  state,
  players,
  minRevealMs,
  renderCard,
  onConfirm,
  onNext,
  onStart,
  startLabel = { ar: 'ابدأ اللعبة', de: 'Spiel starten' },
  forgotRoleEnabled = false,
}: {
  state: RevealState;
  players: Record<string, Player>;
  minRevealMs: number;
  renderCard: (playerId: string) => ReactNode;
  onConfirm: () => void;
  onNext: () => void;
  onStart: () => void;
  startLabel?: { ar: string; de: string };
  forgotRoleEnabled?: boolean;
}) {
  if (state.step === 'done') {
    return (
      <AllSeen
        order={state.order}
        players={players}
        minRevealMs={minRevealMs}
        renderCard={renderCard}
        onStart={onStart}
        startLabel={startLabel}
        forgotRoleEnabled={forgotRoleEnabled}
      />
    );
  }
  const p = players[state.order[state.index]!]!;
  if (state.step === 'pass')
    return (
      <PassPhoneScreen key={`pass-${state.index}`} name={p.name} color={p.color} onConfirm={onConfirm} />
    );
  return (
    <RevealCard
      key={`card-${state.index}`}
      name={p.name}
      color={p.color}
      minRevealMs={minRevealMs}
      onNext={onNext}
    >
      {renderCard(p.id)}
    </RevealCard>
  );
}

function AllSeen({
  order,
  players,
  minRevealMs,
  renderCard,
  onStart,
  startLabel,
  forgotRoleEnabled,
}: {
  order: string[];
  players: Record<string, Player>;
  minRevealMs: number;
  renderCard: (id: string) => ReactNode;
  onStart: () => void;
  startLabel: { ar: string; de: string };
  forgotRoleEnabled: boolean;
}) {
  // «نسيت دوري»: local only — not persisted, so an app restart never lands on someone's card.
  const [forgot, setForgot] = useState<{ id: string | null; step: 'pick' | 'pass' | 'card' } | null>(null);

  if (forgot?.step === 'pass' && forgot.id) {
    const p = players[forgot.id]!;
    return (
      <PassPhoneScreen
        name={p.name}
        color={p.color}
        onConfirm={() => setForgot({ ...forgot, step: 'card' })}
      />
    );
  }
  if (forgot?.step === 'card' && forgot.id) {
    const p = players[forgot.id]!;
    return (
      <RevealCard name={p.name} color={p.color} minRevealMs={minRevealMs} onNext={() => setForgot(null)}>
        {renderCard(p.id)}
      </RevealCard>
    );
  }

  return (
    <Screen className="justify-center text-center">
      <BiText ar="الكل شاف بطاقته" de="Alle haben ihre Karte gesehen" size="lg" />
      {forgot?.step === 'pick' ? (
        <>
          <p className="text-muted">مين نسي دوره؟</p>
          <div className="flex flex-wrap justify-center gap-2">
            {order.map((id) => (
              <button key={id} type="button" onClick={() => setForgot({ id, step: 'pass' })}>
                <PlayerChip name={players[id]!.name} color={players[id]!.color} />
              </button>
            ))}
          </div>
          <Button variant="secondary" onClick={() => setForgot(null)}>
            إلغاء
          </Button>
        </>
      ) : (
        <>
          <Button onClick={onStart} className="mt-6">
            <BiText ar={startLabel.ar} de={startLabel.de} size="sm" />
          </Button>
          {forgotRoleEnabled && (
            <Button variant="secondary" onClick={() => setForgot({ id: null, step: 'pick' })}>
              نسيت دوري
            </Button>
          )}
        </>
      )}
    </Screen>
  );
}
