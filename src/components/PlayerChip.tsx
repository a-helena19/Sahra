import { textOn } from '../features/players/colors';

export function PlayerChip({
  name,
  color,
  struck = false,
  size = 'md',
}: {
  name: string;
  color: string;
  struck?: boolean;
  size?: 'sm' | 'md';
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full font-bold ${size === 'sm' ? 'px-3 py-1 text-sm' : 'px-4 py-1.5 text-lg'} ${struck ? 'line-through opacity-40' : ''}`}
      style={{ background: color, color: textOn(color) }}
    >
      {name}
    </span>
  );
}
