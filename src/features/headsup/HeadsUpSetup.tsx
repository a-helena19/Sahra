import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGameStore } from '../../app/gameStore';
import { useRoster } from '../../db/players';
import { setSetting, useLoadedSettings } from '../../db/settings';
import { CategoryPicker } from '../../components/CategoryPicker';
import { initialCategories } from '../../data/words';
import { Button, Field, Screen, Segmented, Stepper, StickyFooter, Toggle, TopBar } from '../../components/ui';
import { makeTeams, moveToTeam, reconcileTeams, splitTeams } from '../teams/engine';
import { TeamPicker } from '../teams/TeamPicker';
import { newHeadsUpGame, validateHeadsUp } from './engine';
import { DEFAULT_HEADSUP_CONFIG, type HeadsUpConfig } from './types';

export function HeadsUpSetup() {
  const roster = useRoster();
  const settings = useLoadedSettings();
  const start = useGameStore((s) => s.start);
  const [edited, setConfig] = useState<HeadsUpConfig | null>(null);
  const [groups, setGroups] = useState<string[][]>([]);
  // Until the user changes something, start from the last saved choices, else defaults.
  const config =
    edited ??
    (settings
      ? {
          ...DEFAULT_HEADSUP_CONFIG,
          ...settings.headsupConfig,
          categoryIds: initialCategories(settings.headsupConfig?.categoryIds),
        }
      : null);

  if (!roster || !config) return <Screen>…</Screen>;
  const c = config;
  const ids = roster.playing.map((p) => p.id);
  const byId = Object.fromEntries(roster.playing.map((p) => [p.id, p]));
  const teams = reconcileTeams(groups.length ? groups : splitTeams(ids, c.teamCount), ids, c.teamCount);
  if (groups.length === 0 && ids.length > 0) setGroups(teams);
  const error = validateHeadsUp(ids.length, c);
  const set = (patch: Partial<HeadsUpConfig>) => setConfig({ ...c, ...patch });

  async function begin() {
    await setSetting('headsupConfig', c);
    start({
      kind: 'headsup',
      route: '/headsup',
      data: newHeadsUpGame(roster!.group.id, roster!.playing, c, makeTeams(teams)),
    });
  }

  return (
    <Screen>
      <TopBar title="خمّنها" />
      <details className="rounded-2xl bg-surface p-4">
        <summary className="cursor-pointer text-lg font-bold">طريقة اللعب</summary>
        <ol className="mt-2 list-decimal space-y-1 ps-5 text-muted">
          <li>لاعب من الفريق يحط الجوال على جبينه والشاشة لبرّا، وما بيشوف الكلمة.</li>
          <li>فريقه يوصف أو يمثّل الكلمة، وهو يحاول يخمّنها قبل ما يخلص الوقت.</li>
          <li>خمّنها؟ «صح». صعبة؟ «تخطّي». (أو أمِل الجوال: لتحت صح، لفوق تخطّي.)</li>
          <li>الفرق تتبادل الدور، وكل مرة يمسك الجوال لاعب ثاني من الفريق.</li>
        </ol>
        <p className="mt-2 text-sm text-muted">
          النقاط: كل كلمة صح = +1 لكل لاعب بالفريق · الفريق الفائز +2 زيادة
        </p>
      </details>

      <Field label={`اللاعبون (${ids.length})`}>
        <Link to="/players" className="text-accent underline">
          تعديل اللاعبين
        </Link>
      </Field>

      <Field label="عدد الفرق">
        <Segmented
          label="عدد الفرق"
          value={c.teamCount}
          onChange={(v) => {
            set({ teamCount: v });
            setGroups(splitTeams(ids, v));
          }}
          options={[2, 3, 4].map((v) => ({ value: v as 2 | 3 | 4, label: String(v) }))}
        />
      </Field>

      <Field label="الفرق">
        <TeamPicker
          players={byId}
          groups={teams}
          onShuffle={() => setGroups(splitTeams(ids, c.teamCount))}
          onMove={(pid, to) => setGroups(moveToTeam(teams, pid, to))}
        />
      </Field>

      <Field label="طريقة الوصف">
        <Segmented
          label="طريقة الوصف"
          value={c.mode}
          onChange={(v) => set({ mode: v })}
          options={[
            { value: 'describe', label: 'وصف بالكلام' },
            { value: 'act', label: 'تمثيل' },
            { value: 'oneWord', label: 'كلمة وحدة' },
          ]}
        />
      </Field>

      <Field label="وقت الدور">
        <Segmented
          label="وقت الدور"
          value={c.turnMs}
          onChange={(v) => set({ turnMs: v })}
          options={[
            { value: 30_000 as const, label: '30 ث' },
            { value: 60_000 as const, label: '60 ث' },
            { value: 90_000 as const, label: '90 ث' },
          ]}
        />
      </Field>

      <Field label="عدد الجولات" hint="بكل جولة كل فريق بيلعب مرة">
        <Stepper label="عدد الجولات" value={c.rounds} min={1} max={6} onChange={(v) => set({ rounds: v })} />
      </Field>

      <Field label="التحكم بالإمالة" hint="أمِل الجوال لتحت = صح، لفوق = تخطّي. الآيفون بيطلب إذن أول مرة.">
        <Toggle checked={c.tilt} onChange={(v) => set({ tilt: v })} label="التحكم بالإمالة" />
      </Field>

      <Field label="الفئات">
        <CategoryPicker
          value={c.categoryIds}
          onChange={(categoryIds) => set({ categoryIds })}
          activeClass="bg-headsup/70 ring-2 ring-headsup"
        />
      </Field>

      <Field label="الصعوبة">
        <Segmented
          label="الصعوبة"
          value={c.difficulty}
          onChange={(v) => set({ difficulty: v })}
          options={[
            { value: 'easy', label: 'سهل' },
            { value: 'medium', label: 'متوسط' },
            { value: 'hard', label: 'صعب' },
            { value: 'mixed', label: 'مختلط' },
          ]}
        />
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
