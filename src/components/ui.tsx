import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function Screen({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <main className={`safe-page mx-auto flex min-h-full w-full max-w-md flex-col gap-4 ${className}`}>
      {children}
    </main>
  );
}

/**
 * Bottom action bar that stays visible while scrolling but takes up space in the page flow,
 * so it can never cover the last item (a fixed bar did, see DECISIONS #42).
 */
export function StickyFooter({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`sticky bottom-0 z-10 -mx-4 mt-auto flex flex-col gap-1 bg-bg/95 px-4 pt-2 pb-[max(env(safe-area-inset-bottom),1rem)] -mb-[max(env(safe-area-inset-bottom),1rem)] backdrop-blur ${className}`}
    >
      {children}
    </div>
  );
}

export function TopBar({ title, back = '/', end }: { title: string; back?: string | null; end?: ReactNode }) {
  return (
    <header className="flex min-h-14 items-center gap-3">
      {back !== null && (
        <Link
          to={back}
          aria-label="رجوع"
          className="grid size-12 place-items-center rounded-full bg-surface text-2xl"
        >
          →
        </Link>
      )}
      <h1 className="flex-1 text-2xl font-bold">{title}</h1>
      {end}
    </header>
  );
}

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';
const variants: Record<Variant, string> = {
  primary: 'bg-accent text-black font-bold',
  secondary: 'bg-surface-2 text-ink',
  danger: 'bg-red-700 text-white font-bold',
  ghost: 'bg-transparent text-ink underline-offset-4',
};

export function Button({
  variant = 'primary',
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...rest}
      className={`btn rounded-2xl px-5 text-lg transition-opacity disabled:opacity-40 ${variants[variant]} ${className}`}
    />
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${checked ? 'bg-emerald-500' : 'bg-surface'}`}
    >
      <span
        className={`absolute top-1 size-6 rounded-full bg-white transition-all ${checked ? 'start-7' : 'start-1'}`}
      />
    </button>
  );
}

/** Pill-style single choice. */
export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1 rounded-2xl bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-10 flex-1 rounded-xl px-3 ${value === o.value ? 'bg-accent font-bold text-black' : ''}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
}) {
  return (
    <div className="flex items-center gap-3" role="group" aria-label={label}>
      <button
        type="button"
        aria-label={`${label} ناقص`}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
        className="size-11 rounded-full bg-surface-2 text-2xl disabled:opacity-30"
      >
        −
      </button>
      <span className="w-8 text-center text-2xl font-bold tabular-nums" data-testid={`stepper-${label}`}>
        {value}
      </span>
      <button
        type="button"
        aria-label={`${label} زائد`}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        className="size-11 rounded-full bg-surface-2 text-2xl disabled:opacity-30"
      >
        +
      </button>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-surface p-4">
      <span className="text-lg font-bold">{label}</span>
      {children}
      {hint && <span className="text-sm text-muted">{hint}</span>}
    </div>
  );
}
