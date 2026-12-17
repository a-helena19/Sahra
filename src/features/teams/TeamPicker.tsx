import type { Player } from '../../db/types';
import { PlayerChip } from '../../components/PlayerChip';
import { Button } from '../../components/ui';
import { TEAM_STYLES } from './engine';

/** Teams on the setup screen: «توزيع عشوائي», or tap a player to move them to the next team. */
export function TeamPicker({
  players,
  groups,
  onShuffle,
  onMove,
}: {
  players: Record<string, Player>;
  groups: string[][];
  onShuffle: () => void;
  onMove: (playerId: string, to: number) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Button variant="secondary" onClick={onShuffle}>
        🔀 توزيع عشوائي
      </Button>
      {groups.map((ids, i) => {
        const style = TEAM_STYLES[i]!;
        return (
          <div
            key={i}
            data-testid={`team-${i}`}
            className="flex flex-col gap-2 rounded-xl bg-surface-2 p-3"
            style={{ borderInlineStart: `6px solid ${style.color}` }}
          >
            <p className="font-bold">
              {style.name.ar} <span className="text-sm font-normal text-muted">({ids.length})</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {ids.map((id) => {
                const p = players[id];
                if (!p) return null;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-label={`انقل ${p.name} للفريق التالي`}
                    onClick={() => onMove(id, (i + 1) % groups.length)}
                  >
                    <PlayerChip name={p.name} color={p.color} size="sm" />
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      <p className="text-sm text-muted">اضغط على اسم لاعب لتنقله للفريق التالي.</p>
    </div>
  );
}
