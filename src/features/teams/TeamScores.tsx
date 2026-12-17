import type { Team } from './engine';

/** Team totals in a row of coloured boxes. */
export function TeamScores({
  teams,
  scores,
  highlight,
}: {
  teams: Team[];
  scores: Record<string, number> | number[];
  highlight?: number | null;
}) {
  return (
    <div className="flex gap-2" data-testid="team-scores">
      {teams.map((t, i) => {
        const v = Array.isArray(scores) ? scores[i] : scores[t.id];
        return (
          <div
            key={t.id}
            className={`flex flex-1 flex-col items-center rounded-xl p-2 ${highlight === i ? 'ring-4 ring-white' : ''}`}
            style={{ background: t.color, color: '#fff' }}
          >
            <span className="text-sm font-bold">{t.name.ar}</span>
            <span className="text-3xl font-bold tabular-nums" dir="ltr" data-testid={`team-score-${i}`}>
              {v ?? 0}
            </span>
          </div>
        );
      })}
    </div>
  );
}
