import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RevealCard } from './RevealCard';

const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

function setup(minRevealMs = 1500) {
  const onNext = vi.fn();
  render(
    <RevealCard name="سارة" color="#e74c3c" minRevealMs={minRevealMs} onNext={onNext}>
      <span>SECRET-ROLE</span>
    </RevealCard>,
  );
  const card = screen.getByTestId('reveal-card');
  const next = () => screen.getByRole('button', { name: /التالي/ });
  return { card, next, onNext };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
});

describe('RevealCard', () => {
  it('shows only the name before pressing; secret is not in the DOM', () => {
    setup();
    expect(screen.getByText('سارة')).toBeInTheDocument();
    expect(screen.queryByText('SECRET-ROLE')).toBeNull();
    expect(document.body.textContent).not.toContain('SECRET-ROLE');
  });

  it('needs a 300 ms long-press to reveal, and hides immediately on release', () => {
    const { card } = setup();
    fireEvent.pointerDown(card, { pointerId: 1 });
    advance(299);
    expect(screen.queryByText('SECRET-ROLE')).toBeNull();
    advance(1);
    expect(screen.getByText('SECRET-ROLE')).toBeInTheDocument();
    fireEvent.pointerUp(card, { pointerId: 1 });
    expect(screen.queryByText('SECRET-ROLE')).toBeNull();
  });

  it('a short tap never reveals', () => {
    const { card } = setup();
    fireEvent.pointerDown(card, { pointerId: 1 });
    advance(200);
    fireEvent.pointerUp(card, { pointerId: 1 });
    advance(500);
    expect(screen.queryByText('SECRET-ROLE')).toBeNull();
  });

  it('«التالي» stays disabled until 1.5 s of cumulative reveal time', () => {
    const { card, next, onNext } = setup();
    expect(next()).toBeDisabled();
    fireEvent.click(next());
    expect(onNext).not.toHaveBeenCalled();

    // 0.8 s visible, then released
    fireEvent.pointerDown(card, { pointerId: 1 });
    advance(300 + 800);
    fireEvent.pointerUp(card, { pointerId: 1 });
    expect(next()).toBeDisabled();

    // another 0.6 s → 1.4 s total
    fireEvent.pointerDown(card, { pointerId: 1 });
    advance(300 + 600);
    fireEvent.pointerUp(card, { pointerId: 1 });
    expect(next()).toBeDisabled();

    // +0.2 s → 1.6 s total
    fireEvent.pointerDown(card, { pointerId: 1 });
    advance(300 + 200);
    fireEvent.pointerUp(card, { pointerId: 1 });
    expect(next()).toBeEnabled();
    fireEvent.click(next());
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('respects a custom minimum reveal time', () => {
    const { card, next } = setup(3000);
    fireEvent.pointerDown(card, { pointerId: 1 });
    advance(300 + 2000);
    expect(next()).toBeDisabled();
    advance(1000);
    expect(next()).toBeEnabled();
  });

  it('hides when the app goes to the background', () => {
    const { card } = setup();
    fireEvent.pointerDown(card, { pointerId: 1 });
    advance(300);
    expect(screen.getByText('SECRET-ROLE')).toBeInTheDocument();
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.queryByText('SECRET-ROLE')).toBeNull();
  });

  it('hides on pagehide and pointercancel', () => {
    const { card } = setup();
    fireEvent.pointerDown(card, { pointerId: 1 });
    advance(300);
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(screen.queryByText('SECRET-ROLE')).toBeNull();

    fireEvent.pointerDown(card, { pointerId: 1 });
    advance(300);
    fireEvent.pointerCancel(card, { pointerId: 1 });
    expect(screen.queryByText('SECRET-ROLE')).toBeNull();
  });

  it('ignores multi-finger touches', () => {
    const { card } = setup();
    fireEvent.pointerDown(card, { pointerId: 1 });
    advance(300);
    fireEvent.pointerDown(card, { pointerId: 2 });
    expect(screen.queryByText('SECRET-ROLE')).toBeNull();
    // still blocked while a finger remains
    advance(1000);
    expect(screen.queryByText('SECRET-ROLE')).toBeNull();
  });

  it('suppresses the long-press context menu', () => {
    const { card } = setup();
    expect(fireEvent.contextMenu(card)).toBe(false);
  });
});
