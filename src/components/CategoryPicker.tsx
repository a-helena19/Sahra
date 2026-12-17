import { CATEGORIES } from '../data/words';

/** «الكل» plus a grid of word-bank categories (used by Impostor and Errate es). */
export function CategoryPicker({
  value,
  onChange,
  activeClass,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  /** Tailwind classes for a selected tile, in the game's colour. */
  activeClass: string;
}) {
  const allSelected = value.length === CATEGORIES.length;
  return (
    <>
      <button
        type="button"
        aria-pressed={allSelected}
        onClick={() => onChange(allSelected ? [] : CATEGORIES.map((x) => x.id))}
        className={`min-h-11 rounded-xl px-4 ${allSelected ? 'bg-accent font-bold text-black' : 'bg-surface-2'}`}
      >
        الكل
      </button>
      <div className="grid grid-cols-3 gap-2">
        {CATEGORIES.map((cat) => {
          const on = value.includes(cat.id);
          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((x) => x !== cat.id) : [...value, cat.id])}
              className={`flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl p-1 text-center text-sm ${on ? activeClass : 'bg-surface-2 opacity-60'}`}
            >
              <span className="text-2xl" aria-hidden>
                {cat.icon}
              </span>
              <span className="leading-tight">{cat.name.ar}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
