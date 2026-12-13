import { useState } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VoteFlow } from './VoteFlow';
import { startVote, voteReducer, type VoteResult, type VoteSetup } from '../features/vote/engine';
import { seededRng } from '../lib/random';
import type { Player } from '../db/types';

const PLAYERS: Player[] = [
  { id: 'a', name: 'Anna', color: '#e74c3c' },
  { id: 'b', name: 'سارة', color: '#3498db' },
  { id: 'c', name: 'Omar', color: '#2ecc71' },
  { id: 'd', name: 'ليلى', color: '#f1c40f' },
];
const byId = Object.fromEntries(PLAYERS.map((p) => [p.id, p]));

function Harness({ setup, onDone }: { setup: VoteSetup; onDone: (r: VoteResult) => void }) {
  const [state, setState] = useState(() => startVote(setup));
  const rng = seededRng(7);
  return (
    <VoteFlow
      state={state}
      dispatch={(a) => setState((s) => voteReducer(s, a, rng))}
      players={byId}
      onContinue={onDone}
    />
  );
}

const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function openBallot() {
  const hold = screen.getByTestId('hold-open');
  fireEvent.pointerDown(hold, { pointerId: 1 });
  advance(300);
  fireEvent.pointerUp(hold, { pointerId: 1 });
}

describe('VoteFlow (secret)', () => {
  it('every player votes exactly once, never for themselves, and the screen clears between voters', () => {
    const onDone = vi.fn();
    render(
      <Harness
        setup={{
          mode: 'secret',
          voterIds: ['a', 'b', 'c', 'd'],
          candidateIds: ['a', 'b', 'c', 'd'],
          allowSelf: false,
          revote: true,
          tieRule: 'none',
        }}
        onDone={onDone}
      />,
    );
    const voters: string[] = [];
    const picks = ['سارة', 'Anna', 'سارة', 'سارة'];
    for (const pick of picks) {
      const pass = screen.getByTestId('pass-screen');
      const voter = PLAYERS.find((p) => pass.textContent!.includes(`سلّم الجوال لـ \u2068${p.name}\u2069`))!;
      voters.push(voter.id);
      expect(screen.queryByTestId('ballot')).toBeNull();
      openBallot();
      const ballot = screen.getByTestId('ballot');
      const options = within(ballot).getAllByRole('button', { pressed: false });
      expect(options.map((o) => o.textContent)).not.toContain(voter.name);
      // nothing can be confirmed before choosing
      expect(within(ballot).getByRole('button', { name: /اختر اسماً/ })).toBeDisabled();
      fireEvent.click(within(ballot).getByRole('button', { name: pick }));
      fireEvent.click(within(ballot).getByRole('button', { name: /تأكيد/ }));
      expect(screen.queryByTestId('ballot')).toBeNull();
    }
    expect(voters).toEqual(['a', 'b', 'c', 'd']);

    advance(1500);
    expect(within(screen.getByTestId('vote-outcome')).getByText('سارة')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /متابعة/ }));
    const result = onDone.mock.calls[0]![0] as VoteResult;
    expect(Object.keys(result.ballots)).toEqual(['a', 'b', 'c', 'd']);
    expect(result.counts).toEqual({ a: 1, b: 3, c: 0, d: 0 });
  });

  it('a short tap on the handover screen does not open the ballot', () => {
    render(
      <Harness
        setup={{
          mode: 'secret',
          voterIds: ['a', 'b'],
          candidateIds: ['a', 'b'],
          allowSelf: false,
          revote: true,
          tieRule: 'none',
        }}
        onDone={vi.fn()}
      />,
    );
    const hold = screen.getByTestId('hold-open');
    fireEvent.pointerDown(hold, { pointerId: 1 });
    advance(150);
    fireEvent.pointerUp(hold, { pointerId: 1 });
    advance(500);
    expect(screen.queryByTestId('ballot')).toBeNull();
  });
});

describe('VoteFlow (open)', () => {
  it('counts hands per name and shows the result', () => {
    const onDone = vi.fn();
    render(
      <Harness
        setup={{
          mode: 'open',
          voterIds: ['a', 'b', 'c'],
          candidateIds: ['a', 'b', 'c'],
          allowSelf: false,
          revote: true,
          tieRule: 'none',
        }}
        onDone={onDone}
      />,
    );
    const plusOmar = screen.getByRole('button', { name: 'زيد صوت لـ Omar' });
    fireEvent.click(plusOmar);
    fireEvent.click(plusOmar);
    fireEvent.click(screen.getByRole('button', { name: 'زيد صوت لـ Anna' }));
    expect(plusOmar).toBeDisabled(); // 3 voters used up
    fireEvent.click(screen.getByRole('button', { name: /النتيجة/ }));
    advance(1500);
    expect(within(screen.getByTestId('vote-outcome')).getByText('Omar')).toBeInTheDocument();
  });
});
