import { describe, expect, it } from 'vitest';
import { confirmPlayer, currentPlayer, nextPlayer, onResume, startReveal } from './engine';

describe('reveal engine', () => {
  it('walks every player exactly once: pass → card → next', () => {
    let s = startReveal(['a', 'b', 'c']);
    const seen: string[] = [];
    while (s.step !== 'done') {
      expect(s.step).toBe('pass');
      s = confirmPlayer(s);
      seen.push(currentPlayer(s)!);
      s = nextPlayer(s);
    }
    expect(seen).toEqual(['a', 'b', 'c']);
    expect(currentPlayer(s)).toBeNull();
  });
  it('cannot skip a card from the pass screen', () => {
    const s = startReveal(['a', 'b']);
    expect(nextPlayer(s)).toBe(s);
  });
  it('resume from card goes back to pass screen of the same player', () => {
    const s = confirmPlayer(nextPlayer(confirmPlayer(startReveal(['a', 'b']))));
    expect(onResume(s)).toEqual({ order: ['a', 'b'], index: 1, step: 'pass' });
  });
  it('rejects empty rounds', () => expect(() => startReveal([])).toThrow());
});
