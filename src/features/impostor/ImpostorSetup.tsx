import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGameStore } from '../../app/gameStore';
import { useRoster } from '../../db/players';
import { setSetting, useLoadedSettings } from '../../db/settings';
import { CATEGORIES } from '../../data/words';
import { Button, Field, Screen, Segmented, Stepper, Toggle, TopBar } from '../../components/ui';
import { maxImpostors, validateConfig } from './engine';
import { startImpostorRound } from './start';
import { DEFAULT_IMPOSTOR_CONFIG, type ImpostorConfig } from './types';

export function ImpostorSetup() {
  const roster = useRoster();
  const settings = useLoadedSettings();
  const start = useGameStore((s) => s.start);
  const [edited, setConfig] = useState<ImpostorConfig | null>(null);
  const [busy, setBusy] = useState(false);
  // Until the user changes something, start from the last saved choices (spec), else defaults.
  const config = edited ?? (settings ? initialConfig(settings.impostorConfig, settings.voteMode) : null);

  if (!roster || !config) return <Screen>…</Screen>;
  const n = roster.playing.length;
  const max = maxImpostors(n);
  const c = { ...config, impostorCount: Math.min(config.impostorCount, max) };
  const error = validateConfig(n, c);
  const set = (patch: Partial<ImpostorConfig>) => setConfig({ ...c, ...patch });
  const allSelected = c.categoryIds.length === CATEGORIES.length;

  async function begin() {
    setBusy(true);
    try {
      await setSetting('impostorConfig', c);
      const data = await startImpostorRound(roster!.group.id, roster!.playing, c);
      start({ kind: 'impostor', route: '/impostor', data });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen className="pb-28">
      <TopBar title="امبوستر" />
      <Rules />

      <Field label={`اللاعبون (${n})`}>
        <p className="text-muted" data-testid="impostor-summary">
          {n} لاعب: {c.impostorCount} امبوستر، {Math.max(0, n - c.impostorCount)} عاديين
        </p>
        <Link to="/players" className="text-accent underline">
          تعديل اللاعبين
        </Link>
      </Field>

      <Field label="الفئات">
        <button
          type="button"
          aria-pressed={allSelected}
          onClick={() => set({ categoryIds: allSelected ? [] : CATEGORIES.map((x) => x.id) })}
          className={`min-h-11 rounded-xl px-4 ${allSelected ? 'bg-accent font-bold text-black' : 'bg-surface-2'}`}
        >
          الكل
        </button>
        <div className="grid grid-cols-3 gap-2">
          {CATEGORIES.map((cat) => {
            const on = c.categoryIds.includes(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  set({
                    categoryIds: on ? c.categoryIds.filter((x) => x !== cat.id) : [...c.categoryIds, cat.id],
                  })
                }
                className={`flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl p-1 text-center text-sm ${on ? 'bg-impostor/70 ring-2 ring-impostor' : 'bg-surface-2 opacity-60'}`}
              >
                <span className="text-2xl" aria-hidden>
                  {cat.icon}
                </span>
                <span className="leading-tight">{cat.name.ar}</span>
              </button>
            );
          })}
        </div>
      </Field>

      <Field label="عدد الامبوسترز" hint={`من 1 حتى ${max}`}>
        <Stepper
          label="عدد الامبوسترز"
          value={c.impostorCount}
          min={1}
          max={max}
          onChange={(v) => set({ impostorCount: v })}
        />
      </Field>

      <Field label="وضع «المتخفّي»" hint="الامبوستر ياخذ كلمة قريبة بدل «أنت الامبوستر»، وما بيعرف إنه هو">
        <Toggle checked={c.undercover} onChange={(v) => set({ undercover: v })} label="وضع المتخفّي" />
      </Field>

      {!c.undercover && (
        <>
          <Field label="التلميح للامبوستر">
            <Segmented
              label="التلميح"
              value={c.hintLevel}
              onChange={(v) => set({ hintLevel: v })}
              options={[
                { value: 0, label: 'مطفأ' },
                { value: 1, label: 'غامض' },
                { value: 2, label: 'أوضح قليلاً' },
              ]}
            />
          </Field>
          <Field label="إظهار اسم الفئة للامبوستر">
            <Toggle checked={c.showCategory} onChange={(v) => set({ showCategory: v })} label="إظهار الفئة" />
          </Field>
          {c.impostorCount > 1 && (
            <Field label="الامبوسترز يعرفون بعضهم">
              <Toggle
                checked={c.impostorsKnowEachOther}
                onChange={(v) => set({ impostorsKnowEachOther: v })}
                label="يعرفون بعضهم"
              />
            </Field>
          )}
        </>
      )}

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

      <Field label="جولات الكلمات قبل التصويت">
        <Segmented
          label="جولات الكلمات"
          value={c.wordRounds}
          onChange={(v) => set({ wordRounds: v })}
          options={[1, 2, 3].map((v) => ({ value: v as 1 | 2 | 3, label: String(v) }))}
        />
      </Field>

      <Field label="مؤقت لكل لاعب">
        <Segmented
          label="مؤقت لكل لاعب"
          value={c.perPlayerMs ?? 0}
          onChange={(v) => set({ perPlayerMs: v || null })}
          options={[
            { value: 0, label: 'بدون' },
            { value: 15_000, label: '15 ث' },
            { value: 30_000, label: '30 ث' },
          ]}
        />
      </Field>

      <Field label="مؤقت النقاش">
        <Segmented
          label="مؤقت النقاش"
          value={c.discussionMs ?? 0}
          onChange={(v) => set({ discussionMs: v || null })}
          options={[
            { value: 0, label: 'بدون' },
            { value: 60_000, label: '1 د' },
            { value: 120_000, label: '2 د' },
            { value: 180_000, label: '3 د' },
            { value: 300_000, label: '5 د' },
          ]}
        />
      </Field>

      <Field label="التصويت">
        <Segmented
          label="التصويت"
          value={c.voteMode}
          onChange={(v) => set({ voteMode: v })}
          options={[
            { value: 'secret', label: 'سري' },
            { value: 'open', label: 'مفتوح' },
          ]}
        />
      </Field>

      <div className="safe-page fixed inset-x-0 bottom-0 z-10 mx-auto flex max-w-md flex-col gap-1 bg-bg/95">
        {error && (
          <p role="alert" className="text-center text-amber-400">
            {error}
          </p>
        )}
        <Button disabled={!!error || busy} onClick={() => void begin()}>
          ابدأ الجولة
        </Button>
      </div>
    </Screen>
  );
}

function Rules() {
  return (
    <details className="rounded-2xl bg-surface p-4">
      <summary className="cursor-pointer text-lg font-bold">طريقة اللعب</summary>
      <ol className="mt-2 list-decimal space-y-1 ps-5 text-muted">
        <li>الكل ياخذ نفس الكلمة، إلا الامبوستر: هو بيعرف إنه الامبوستر بس (وممكن الفئة أو تلميح).</li>
        <li>كل واحد بدوره بيقول كلمة وحدة مرتبطة بالكلمة — مش واضحة كثير حتى ما يعرفها الامبوستر.</li>
        <li>بعدين نقاش وتصويت: مين الامبوستر؟</li>
        <li>بالآخر الامبوستر بيحاول يخمّن الكلمة من 6 خيارات.</li>
      </ol>
      <p className="mt-2 text-sm text-muted">
        النقاط: صوّتت لامبوستر +1 · الامبوستر طلع الأعلى أصواتاً: كل العاديين +1 · امبوستر ما انكشف +3 · خمّن
        الكلمة صح +2 · المتخفّي ما انكشف +4
      </p>
    </details>
  );
}

function initialConfig(saved: ImpostorConfig | null, voteMode: ImpostorConfig['voteMode']): ImpostorConfig {
  if (!saved) return { ...DEFAULT_IMPOSTOR_CONFIG, categoryIds: CATEGORIES.map((c) => c.id), voteMode };
  return {
    ...DEFAULT_IMPOSTOR_CONFIG,
    ...saved,
    categoryIds: saved.categoryIds.filter((id) => CATEGORIES.some((c) => c.id === id)),
  };
}
