import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BiText } from './BiText';
import { textOn } from '../features/players/colors';
import { useBlockBack } from '../lib/useBlockBack';

export const HOLD_TO_FLIP_MS = 300;

/**
 * The anti-cheat reveal card.
 * - Long-press 300 ms flips it; lifting the finger (or a 2nd finger, leaving the app, pointercancel) hides it at once.
 * - The secret `children` are only in the DOM while the card is revealed.
 * - «التالي» stays disabled until the card was revealed for `minRevealMs` in total (progress ring).
 * - Browser back is blocked while this screen is shown.
 */
export function RevealCard({
  name,
  color,
  minRevealMs,
  onNext,
  children,
}: {
  name: string;
  color: string;
  minRevealMs: number;
  onNext: () => void;
  children: ReactNode;
}) {
  useBlockBack(true);
  const [revealed, setRevealed] = useState(false);
  const [shownMs, setShownMs] = useState(0);
  const accumulated = useRef(0);
  const revealStart = useRef<number | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointers = useRef(new Set<number>());
  const blocked = useRef(false); // multi-touch: stay hidden until every finger is lifted

  const hide = useCallback(() => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    if (revealStart.current !== null) {
      accumulated.current += Date.now() - revealStart.current;
      revealStart.current = null;
      setShownMs(accumulated.current);
    }
    setRevealed(false);
  }, []);

  // Hide on app switch / lock / page unload.
  useEffect(() => {
    const onVis = () => document.visibilityState !== 'visible' && hide();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', hide);
    window.addEventListener('blur', hide);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('blur', hide);
      if (holdTimer.current) clearTimeout(holdTimer.current);
    };
  }, [hide]);

  // Progress while revealed.
  useEffect(() => {
    if (!revealed) return;
    const id = setInterval(() => {
      if (revealStart.current !== null) setShownMs(accumulated.current + Date.now() - revealStart.current);
    }, 50);
    return () => clearInterval(id);
  }, [revealed]);

  const unlocked = shownMs >= minRevealMs;
  const progress = Math.min(1, minRevealMs <= 0 ? 1 : shownMs / minRevealMs);

  const release = (id: number) => {
    pointers.current.delete(id);
    if (pointers.current.size === 0) blocked.current = false;
    hide();
  };

  const fg = textOn(color);

  return (
    <section className="safe-page fixed inset-0 z-30 flex flex-col items-center justify-between gap-4 bg-bg">
      <div
        data-testid="reveal-card"
        data-revealed={revealed}
        className="reveal-card relative mt-4 w-full max-w-sm flex-1 [perspective:1200px]"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          pointers.current.add(e.pointerId ?? 0);
          if (pointers.current.size > 1) {
            blocked.current = true;
            hide();
            return;
          }
          if (blocked.current) return;
          if (holdTimer.current) clearTimeout(holdTimer.current);
          holdTimer.current = setTimeout(() => {
            holdTimer.current = null;
            revealStart.current = Date.now();
            setRevealed(true);
          }, HOLD_TO_FLIP_MS);
        }}
        onPointerUp={(e) => release(e.pointerId ?? 0)}
        onPointerCancel={(e) => release(e.pointerId ?? 0)}
        onPointerLeave={(e) => release(e.pointerId ?? 0)}
      >
        <div
          className="relative size-full transition-transform duration-[350ms] [transform-style:preserve-3d]"
          style={{ transform: revealed ? 'rotateY(180deg)' : 'none' }}
        >
          {/* Front: name only */}
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-6 rounded-3xl p-6 text-center [backface-visibility:hidden]"
            style={{ background: color, color: fg }}
          >
            <span className="text-4xl font-bold">{name}</span>
            <span className="text-7xl" aria-hidden>
              🂠
            </span>
            <BiText ar="اضغط مطولاً للكشف" de="Zum Aufdecken gedrückt halten" size="md" />
          </div>
          {/* Back: secret content, mounted only while revealed */}
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-hidden rounded-3xl bg-surface-2 p-6 text-center [backface-visibility:hidden] [transform:rotateY(180deg)]"
            style={{ boxShadow: `inset 0 0 0 6px ${color}` }}
          >
            {revealed && <div data-testid="secret">{children}</div>}
          </div>
        </div>
      </div>

      <NextRing progress={progress} disabled={!unlocked} onClick={onNext} />
    </section>
  );
}

function NextRing({
  progress,
  disabled,
  onClick,
}: {
  progress: number;
  disabled: boolean;
  onClick: () => void;
}) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative mb-2 grid size-32 place-items-center">
      <svg className="absolute inset-0 -rotate-90" viewBox="0 0 120 120" aria-hidden>
        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--color-surface-2)" strokeWidth="8" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - progress)}
        />
      </svg>
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className="relative grid size-24 place-items-center rounded-full bg-accent text-black transition-opacity disabled:bg-surface disabled:text-muted"
      >
        <BiText ar="التالي" de="Weiter" size="sm" />
      </button>
    </div>
  );
}
