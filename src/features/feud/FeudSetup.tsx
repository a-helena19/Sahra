import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGameStore } from '../../app/gameStore';
import { useRoster } from '../../db/players';
import { setSetting, useLoadedSettings } from '../../db/settings';
import { PlayerChip } from '../../components/PlayerChip';
import { Button, Field, Screen, Segmented, StickyFooter, Toggle, TopBar } from '../../components/ui';
import { makeTeams, moveToTeam, reconcileTeams, splitTeams, type Team } from '../teams/engine';
import { TeamPicker } from '../teams/TeamPicker';
import { newFeudGame, validateFeud } from './engine';
import { DEFAULT_FEUD_CONFIG, type FeudConfig } from './types';

export function FeudSetup() {
  const roster = useRoster();
  const settings = useLoadedSettings();
  const start = useGameStore((s) => s.start);
  const [edited, setConfig] = useState<FeudConfig | null>(null);
  const [host, setHost] = useState<string | null | undefined>(undefined);
  const [groups, setGroups] = useState<string[][]>([]);

  if (!roster || !settings) return <Screen>…</Screen>;
  const c = edited ?? { ...DEFAULT_FEUD_CONFIG, ...settings.feudConfig };
  const all = roster.playing;
  const savedHost = all.some((p) => p.id === settings.feudHostId) ? settings.feudHostId : null;
  const hostId = host === undefined ? savedHost : host;
  const ids = all.filter((p) => p.id !== hostId).map((p) => p.id);
  const byId = Object.fromEntries(all.map((p) => [p.id, p]));
  const teams = reconcileTeams(groups.length ? groups : splitTeams(ids, 2), ids, 2);
  if (groups.length === 0 && ids.length > 0) setGroups(teams);
  const error = validateFeud(all.length, hostId, teams);
  const set = (patch: Partial<FeudConfig>) => setConfig({ ...c, ...patch });

  async function begin() {
    await Promise.all([setSetting('feudConfig', c), setSetting('feudHostId', hostId)]);
    start({
      kind: 'feud',
      route: '/feud',
      data: newFeudGame(roster!.group.id, all, hostId!, c, makeTeams(teams) as [Team, Team]),
    });
  }

  return (
    <Screen>
      <TopBar title="تحدّي الاستطلاع" />
      <details className="rounded-2xl bg-surface p-4">
        <summary className="cursor-pointer text-lg font-bold">طريقة اللعب</summary>
        <ol className="mt-2 list-decimal space-y-1 ps-5 text-muted">
          <li>المقدّم يمسك الجوال ويقرأ السؤال. اللوحة فيها أشهر أجوبة الناس، كل جواب بنقاطه.</li>
          <li>المواجهة: لاعب من كل فريق. مين أسرع يضغط الجرس بيجاوب أول؛ الجواب الأعلى بيربح.</li>
          <li>الفريق الرابح يقرّر: يلعب السؤال أو يمرّره للفريق الثاني.</li>
          <li>أعضاء الفريق يجاوبوا بالدور. كل جواب مش على اللوحة = ✗. ثلاث ✗ والدور بيروح.</li>
          <li>الفريق الثاني يتشاور وعنده جواب واحد ليسرق كل نقاط الجولة.</li>
        </ol>
        <p className="mt-2 text-sm text-muted">
          نقاط السهرة: كل جولة يربحها الفريق = +1 لكل لاعب فيه · الفريق صاحب المجموع الأعلى +2 زيادة · المقدّم
          بدون نقاط
        </p>
      </details>

      <Field label="المقدّم" hint="بيمسك الجوال، بيشوف الأجوبة، وما بيلعب.">
        <div className="flex flex-wrap gap-2" role="group" aria-label="اختيار المقدّم">
          {all.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={p.id === hostId}
              onClick={() => {
                setHost(p.id);
                setGroups([]);
              }}
              className={`rounded-full ${p.id === hostId ? 'ring-4 ring-accent' : 'opacity-70'}`}
            >
              <PlayerChip name={p.name} color={p.color} size="sm" />
            </button>
          ))}
        </div>
        <Link to="/players" className="text-accent underline">
          تعديل اللاعبين
        </Link>
      </Field>

      {hostId && (
        <Field label="الفريقان">
          <TeamPicker
            players={byId}
            groups={teams}
            onShuffle={() => setGroups(splitTeams(ids, 2))}
            onMove={(pid, to) => setGroups(moveToTeam(teams, pid, to))}
          />
        </Field>
      )}

      <Field label="عدد الجولات">
        <Segmented
          label="عدد الجولات"
          value={c.rounds}
          onChange={(v) => set({ rounds: v })}
          options={([3, 4, 5, 6] as const).map((v) => ({ value: v, label: String(v) }))}
        />
      </Field>

      <Field label="آخر جولة نقاطها دبل">
        <Toggle checked={c.doubleLast} onChange={(v) => set({ doubleLast: v })} label="آخر جولة دبل" />
      </Field>

      <Field
        label="جرس على الجوال"
        hint="بالمواجهة: الجوال على الطاولة بين اللاعبين ومين أسرع يضغط. بدونه: المقدّم يقرّر مين كان أسرع."
      >
        <Toggle checked={c.buzzer} onChange={(v) => set({ buzzer: v })} label="جرس على الجوال" />
      </Field>

      <StickyFooter>
        {error && (
          <p role="alert" className="text-center text-amber-400">
            {error}
          </p>
        )}
        <Button disabled={!!error} onClick={() => void begin()}>
          ابدأ اللعبة
        </Button>
      </StickyFooter>
    </Screen>
  );
}
