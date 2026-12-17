import { useState } from 'react';
import type { Player, Session } from '../db/types';
import { lastGains, ranking } from '../db/sessions';
import { textOn } from '../features/players/colors';

/**
 * Ranking for the current evening with the latest gain next to each name; optional manual edit.
 * While editing, rows keep their place so a fast second tap never lands on another player.
 */
export function Scoreboard({
  session,
  players,
  playerIds,
  editable = false,
  onAdjust,
}: {
  session: Session;
  players: Record<string, Player>;
  playerIds: string[];
  editable?: boolean;
  onAdjust?: (playerId: string, delta: number) => void;
}) {
  const gains = lastGains(session);
  const sorted = ranking(session, playerIds).filter((r) => players[r.id]);
  const [frozen, setFrozen] = useState<string[] | null>(null);
  if (editable && !frozen) setFrozen(sorted.map((r) => r.id));
  if (!editable && frozen) setFrozen(null);
  const place = (id: string) => (frozen?.includes(id) ? frozen.indexOf(id) : Infinity);
  const rows = frozen ? [...sorted].sort((a, b) => place(a.id) - place(b.id)) : sorted;
  // Competition ranking: equal scores share a place (1, 2, 2, 4).
  const ranks = rows.map((r) => sorted.findIndex((x) => x.score === r.score) + 1);
  return (
    <ol className="flex flex-col gap-2" data-testid="scoreboard">
      {rows.map((r, i) => {
        const rank = ranks[i];
        const p = players[r.id]!;
        const g = gains[r.id];
        return (
          <li key={r.id} className="flex min-h-14 items-center gap-3 rounded-2xl bg-surface px-3">
            <span className="w-6 text-center text-muted tabular-nums">{rank}</span>
            <span
              className="grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold"
              style={{ background: p.color, color: textOn(p.color) }}
              aria-hidden
            >
              {p.name.slice(0, 1)}
            </span>
            <span className="flex-1 truncate text-lg">{p.name}</span>
            {g ? (
              <span
                className={`text-sm tabular-nums ${g > 0 ? 'text-emerald-400' : 'text-red-400'}`}
                dir="ltr"
              >
                {g > 0 ? `+${g}` : g}
              </span>
            ) : null}
            {editable && (
              <button
                type="button"
                aria-label={`ناقص نقطة لـ ${p.name}`}
                className="size-11 rounded-full bg-surface-2 text-xl"
                onClick={() => onAdjust?.(r.id, -1)}
              >
                −
              </button>
            )}
            <span
              className="w-10 text-center text-2xl font-bold tabular-nums"
              data-testid={`score-${p.name}`}
            >
              {r.score}
            </span>
            {editable && (
              <button
                type="button"
                aria-label={`زيد نقطة لـ ${p.name}`}
                className="size-11 rounded-full bg-surface-2 text-xl"
                onClick={() => onAdjust?.(r.id, 1)}
              >
                +
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
