import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGameStore } from '../../app/gameStore';
import { useRoster } from '../../db/players';
import { setSetting, useLoadedSettings } from '../../db/settings';
import { PlayerChip } from '../../components/PlayerChip';
import { Button, Field, Screen, Segmented, Stepper, StickyFooter, Toggle, TopBar } from '../../components/ui';
import { newMafiaGame, roleCounts, summaryLine, validateMafiaConfig } from './engine';
import { DEFAULT_MAFIA_CONFIG, type MafiaConfig } from './types';

export function MafiaSetup() {
  const roster = useRoster();
  const settings = useLoadedSettings();
  const start = useGameStore((s) => s.start);
  const [edited, setConfig] = useState<MafiaConfig | null>(null);
  const [narratorPick, setNarrator] = useState<string | null | undefined>(undefined);
  // Until the user changes something, start from the last saved choices, else defaults.
  const config =
    edited ??
    (settings
      ? { ...DEFAULT_MAFIA_CONFIG, voteMode: settings.voteMode, ...(settings.mafiaConfig ?? {}) }
      : null);

  if (!roster || !config) return <Screen>…</Screen>;
  const c = config;
  const human = c.narrator === 'human';
  const savedNarrator = narratorPick === undefined ? settings?.mafiaNarratorId : narratorPick;
  const narrator = human ? (roster.playing.find((p) => p.id === savedNarrator) ?? null) : null;
  const players = roster.playing.filter((p) => p.id !== narrator?.id);
  const n = players.length;
  const k = roleCounts(n, c);
  const error = human && !narrator ? 'اختر الراوي' : validateMafiaConfig(n, c);
  const set = (patch: Partial<MafiaConfig>) => setConfig({ ...c, ...patch });
  const maxMafia = Math.max(1, Math.floor((n - 1) / 2));

  async function begin() {
    await setSetting('mafiaConfig', c);
    await setSetting('mafiaNarratorId', narrator?.id ?? null);
    start({ kind: 'mafia', route: '/mafia', data: newMafiaGame(roster!.group.id, players, narrator, c) });
  }

  return (
    <Screen>
      <TopBar title="مافيا" />
      <Rules />

      <Field label={`اللاعبون (${n})`}>
        <p className="text-muted" data-testid="mafia-summary">
          {summaryLine(n, c)}
        </p>
        <Link to="/players" className="text-accent underline">
          تعديل اللاعبين
        </Link>
      </Field>

      <Field label="الراوي">
        <Segmented
          label="الراوي"
          value={c.narrator}
          onChange={(v) => set({ narrator: v })}
          options={[
            { value: 'app', label: 'التطبيق هو الراوي' },
            { value: 'human', label: 'راوٍ إنسان' },
          ]}
        />
        {human && (
          <>
            <span className="text-sm text-muted">مين الراوي؟ (ما بيلعب)</span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="اختيار الراوي">
              {roster.playing.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={narrator?.id === p.id}
                  onClick={() => setNarrator(p.id)}
                  className={`rounded-full ${narrator?.id === p.id ? 'ring-4 ring-accent' : 'opacity-60'}`}
                >
                  <PlayerChip name={p.name} color={p.color} size="sm" />
                </button>
              ))}
            </div>
          </>
        )}
      </Field>

      <Field label="عدد المافيا" hint={`افتراضياً ربع اللاعبين، ولازم يكون أقل من النص (حتى ${maxMafia})`}>
        <Stepper
          label="عدد المافيا"
          value={k.mafia}
          min={1}
          max={maxMafia}
          onChange={(v) => set({ mafiaCount: v })}
        />
      </Field>

      <Field label="الأطباء والمحققين">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>🩺 أطباء</span>
          <Stepper
            label="عدد الأطباء"
            value={c.doctors}
            min={0}
            max={3}
            onChange={(v) => set({ doctors: v })}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>🔎 محققين</span>
          <Stepper
            label="عدد المحققين"
            value={c.detectives}
            min={0}
            max={3}
            onChange={(v) => set({ detectives: v })}
          />
        </div>
      </Field>

      <Field label="أدوار اختيارية">
        <Row label="🎩 عرّاب — يظهر للمحقق كمواطن">
          <Toggle checked={c.godfather} onChange={(v) => set({ godfather: v })} label="عرّاب" />
        </Row>
        <Row label="🏹 صيّاد — لما يطلع ياخذ واحد معه">
          <Toggle checked={c.hunter} onChange={(v) => set({ hunter: v })} label="صيّاد" />
        </Row>
        <Row label="🃏 مهرّج — يفوز لو طردته المدينة">
          <Toggle checked={c.jester} onChange={(v) => set({ jester: v })} label="مهرّج" />
        </Row>
      </Field>

      <Field label="القواعد">
        <Row label="كشف دور اللي بيطلع">
          <Toggle
            checked={c.revealRoleOnExit}
            onChange={(v) => set({ revealRoleOnExit: v })}
            label="كشف الدور"
          />
        </Row>
        <Row label="إعلان إنقاذ الطبيب صباحاً">
          <Toggle checked={c.announceSave} onChange={(v) => set({ announceSave: v })} label="إعلان الإنقاذ" />
        </Row>
        <span>الطبيب يحمي نفسه</span>
        <Segmented
          label="الطبيب يحمي نفسه"
          value={c.doctorSelf}
          onChange={(v) => set({ doctorSelf: v })}
          options={[
            { value: 'once', label: 'مرة واحدة' },
            { value: 'never', label: 'أبداً' },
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
            { value: 120_000, label: '2 د' },
            { value: 180_000, label: '3 د' },
            { value: 300_000, label: '5 د' },
          ]}
        />
      </Field>

      <Field label="التصويت" hint={human ? 'مع راوٍ إنسان: الراوي يعدّ الأيادي' : undefined}>
        {!human && (
          <Segmented
            label="التصويت"
            value={c.voteMode}
            onChange={(v) => set({ voteMode: v })}
            options={[
              { value: 'secret', label: 'سري' },
              { value: 'open', label: 'مفتوح' },
            ]}
          />
        )}
        <span>عند التعادل</span>
        <Segmented
          label="عند التعادل"
          value={c.tie}
          onChange={(v) => set({ tie: v })}
          options={[
            { value: 'revote-none', label: 'إعادة، ثم ما حدا' },
            { value: 'revote-random', label: 'إعادة، ثم قرعة' },
            { value: 'none-direct', label: 'ما حدا يطلع' },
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

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span>{label}</span>
      {children}
    </div>
  );
}

function Rules() {
  return (
    <details className="rounded-2xl bg-surface p-4">
      <summary className="cursor-pointer text-lg font-bold">طريقة اللعب</summary>
      <div className="mt-3 flex flex-col gap-2 text-muted">
        <p>فريقان: المافيا تقتل سراً كل ليلة، والمدينة تحاول تكشفهم وتطردهم بالتصويت بالنهار.</p>
        <p>
          بالليل الجوال يمر على كل الأحياء بترتيب عشوائي. كل واحد يفتح لوحته بضغطة مطوّلة ويختار — حتى المواطن،
          حتى ما حدا يعرف مين عنده دور. كل لوحة تحتاج 5 ثواني على الأقل.
        </p>
        <p>المدينة تفوز لما تطلع كل المافيا. المافيا تفوز لما يصير عددها مثل باقي الأحياء أو أكثر.</p>
        <p className="font-bold text-ink">النقاط</p>
        <ul className="list-inside list-disc">
          <li>كل واحد بالفريق الفائز (حي أو طالع): +3</li>
          <li>بقي حي للنهاية: +1</li>
          <li>المحقق: كل مافيا كشفه: +1</li>
          <li>الطبيب: كل إنقاذ ناجح: +1</li>
          <li>من المدينة: كل صوت بالنهار ضد مافيا: +1</li>
          <li>المهرّج إذا فاز: +5</li>
        </ul>
      </div>
    </details>
  );
}
