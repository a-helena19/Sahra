import type { ElementType } from 'react';

export type Bi = { ar: string; de: string };

interface BiTextProps {
  ar: string;
  de: string;
  /** Visual size preset. `card` = 36px Arabic / 24px German (spec); `huge` for Errate es. */
  size?: 'sm' | 'md' | 'lg' | 'card' | 'huge';
  as?: ElementType;
  className?: string;
}

const sizes = {
  sm: { ar: 'text-base', de: 'text-sm' },
  md: { ar: 'text-xl', de: 'text-base' },
  lg: { ar: 'text-2xl', de: 'text-lg' },
  card: { ar: 'text-[36px] leading-tight', de: 'text-[24px] leading-snug' },
  /** Errate es: readable from across the room. */
  huge: { ar: 'text-[64px] leading-tight', de: 'text-[38px] leading-snug' },
} as const;

/** Arabic on top (RTL, larger), German underneath (LTR, slightly smaller). */
export function BiText({ ar, de, size = 'md', as: Tag = 'div', className = '' }: BiTextProps) {
  const s = sizes[size];
  return (
    <Tag className={`flex flex-col items-center text-center ${className}`}>
      <span lang="ar" dir="rtl" className={`font-ar font-bold ${s.ar}`}>
        {ar}
      </span>
      <span lang="de" dir="ltr" className={`font-de break-words hyphens-auto opacity-80 ${s.de}`}>
        {de}
      </span>
    </Tag>
  );
}
