import { useState } from 'react';
import { db } from '../../db/dexie';
import { useDbQuery } from '../../db/live';
import { useRoster } from '../../db/players';
import {
  adjustScore,
  getOrCreateCurrentSession,
  ranking,
  startNewSession,
  useCurrentSession,
  useSessionHistory,
} from '../../db/sessions';
import type { Player } from '../../db/types';
import { Scoreboard } from '../../components/Scoreboard';
import { Button, Screen, TopBar } from '../../components/ui';

const GAME_NAMES = {
  mafia: 'مافيا',
  impostor: 'امبوستر',
  headsup: 'خمّنها',
  whoAmong: 'مين فينا',
  wouldYouRather: 'لو خيّروك',
} as const;

export function ScoresScreen() {
  const roster = useRoster();
  const session = useCurrentSession(roster?.group.id);
  const history = useSessionHistory();
  const allPlayers = useDbQuery(() => db.players.toArray(), []);
  const [editing, setEditing] = useState(false);

  if (!roster || !session || !allPlayers) return <Screen>…</Screen>;
  const players: Record<string, Player> = Object.fromEntries(allPlayers.map((p) => [p.id, p]));
  const groupId = roster.group.id;

  async function onAdjust(pid: string, delta: number) {
    const s = await getOrCreateCurrentSession(groupId);
    await adjustScore(s.id, pid, delta);
  }

  async function onNewSession() {
    if (window.confirm('سهرة جديدة؟ النقاط الحالية تُحفظ في السجل وتبدأ من الصفر.'))
      await startNewSession(groupId);
  }

  const past = (history ?? []).filter(
    (s) => s.id !== session.id && s.rounds.length + Object.keys(s.scores).length > 0,
  );

  return (
    <Screen>
      <TopBar
        title="النقاط"
        end={
          <Button
            variant="secondary"
            className="min-h-11! text-base"
            onClick={() => setEditing((e) => !e)}
            aria-pressed={editing}
          >
            {editing ? 'تم' : 'تعديل'}
          </Button>
        }
      />
      <p className="text-muted">
        سهرة «{roster.group.name}» — {session.rounds.length} جولة
      </p>
      <Scoreboard
        session={session}
        players={players}
        playerIds={roster.playing.map((p) => p.id)}
        editable={editing}
        onAdjust={(id, d) => void onAdjust(id, d)}
      />
      {session.rounds.length > 0 && (
        <details className="rounded-2xl bg-surface p-4">
          <summary className="cursor-pointer text-lg">الجولات</summary>
          <ol className="mt-2 flex flex-col gap-1 text-muted">
            {[...session.rounds].reverse().map((r) => (
              <li key={r.id}>
                {GAME_NAMES[r.game]} — {r.summary.ar}
              </li>
            ))}
          </ol>
        </details>
      )}
      <Button variant="secondary" onClick={() => void onNewSession()}>
        سهرة جديدة
      </Button>

      {past.length > 0 && (
        <section className="mt-4 flex flex-col gap-2">
          <h2 className="text-xl font-bold">السجل</h2>
          {past.map((s) => {
            const top = ranking(s, [])[0];
            return (
              <div key={s.id} className="rounded-2xl bg-surface p-3">
                <p>
                  {new Date(s.startedAt).toLocaleDateString('ar', { dateStyle: 'medium' })} —{' '}
                  {s.rounds.length} جولة
                </p>
                {top && players[top.id] && (
                  <p className="text-muted">
                    الأول: {players[top.id]!.name} ({top.score})
                  </p>
                )}
              </div>
            );
          })}
        </section>
      )}
    </Screen>
  );
}
