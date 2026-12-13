import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Long-press (default 300 ms) to trigger. Releasing early cancels. Single finger only. */
export function HoldButton({
  onHold,
  holdMs = 300,
  children,
  className = '',
  testId,
}: {
  onHold: () => void;
  holdMs?: number;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointers = useRef(new Set<number>());
  const [pressing, setPressing] = useState(false);

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setPressing(false);
  };
  useEffect(() => cancel, []);

  return (
    <button
      type="button"
      data-testid={testId}
      className={`reveal-card relative overflow-hidden ${className}`}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        pointers.current.add(e.pointerId ?? 0);
        if (pointers.current.size > 1) return cancel();
        setPressing(true);
        timer.current = setTimeout(() => {
          timer.current = null;
          setPressing(false);
          onHold();
        }, holdMs);
      }}
      onPointerUp={(e) => {
        pointers.current.delete(e.pointerId ?? 0);
        cancel();
      }}
      onPointerCancel={(e) => {
        pointers.current.delete(e.pointerId ?? 0);
        cancel();
      }}
      onPointerLeave={(e) => {
        pointers.current.delete(e.pointerId ?? 0);
        cancel();
      }}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 start-0 bg-white/20"
        style={{
          width: pressing ? '100%' : '0%',
          transition: pressing ? `width ${holdMs}ms linear` : 'none',
        }}
      />
      <span className="relative">{children}</span>
    </button>
  );
}
