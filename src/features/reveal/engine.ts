/** Pass-the-phone reveal round. Pure state machine; UI only renders it. */
export interface RevealState {
  order: string[];
  index: number;
  /** pass = handover screen, card = card for order[index], done = everyone has seen. */
  step: 'pass' | 'card' | 'done';
}

export function startReveal(order: string[]): RevealState {
  if (order.length === 0) throw new Error('startReveal: no players');
  return { order: [...order], index: 0, step: 'pass' };
}

/** «أنا [الاسم]» pressed. */
export function confirmPlayer(s: RevealState): RevealState {
  if (s.step !== 'pass') return s;
  return { ...s, step: 'card' };
}

/** «التالي» pressed (only possible after the card was revealed long enough). No way back. */
export function nextPlayer(s: RevealState): RevealState {
  if (s.step !== 'card') return s;
  const index = s.index + 1;
  return index >= s.order.length
    ? { ...s, index: s.order.length, step: 'done' }
    : { ...s, index, step: 'pass' };
}

export function currentPlayer(s: RevealState): string | null {
  return s.step === 'done' ? null : (s.order[s.index] ?? null);
}

/**
 * After an app restart the card is never shown directly:
 * a player who was looking at their card is sent back to their handover screen.
 */
export function onResume(s: RevealState): RevealState {
  return s.step === 'card' ? { ...s, step: 'pass' } : s;
}
