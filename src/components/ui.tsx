import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function Screen({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <main className={`safe-page mx-auto flex min-h-full w-full max-w-md flex-col gap-4 ${className}`}>
      {children}
    </main>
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
