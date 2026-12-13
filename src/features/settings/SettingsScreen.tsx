import { setSetting, useSettings } from '../../db/settings';
import { Screen, Toggle, TopBar } from '../../components/ui';

export function SettingsScreen() {
  const s = useSettings();
  return (
    <Screen>
      <TopBar title="الإعدادات" />
      <Row label="الصوت">
        <Toggle checked={s.soundOn} onChange={(v) => void setSetting('soundOn', v)} label="الصوت" />
      </Row>
      <div className="rounded-2xl bg-surface p-4">
        <label htmlFor="minReveal" className="flex justify-between text-lg">
          <span>مدة الكشف الدنيا</span>
          <span className="tabular-nums" dir="ltr">
            {(s.minRevealMs / 1000).toFixed(1)} s
          </span>
        </label>
        <input
          id="minReveal"
          type="range"
          min={1000}
          max={5000}
          step={500}
          value={s.minRevealMs}
          onChange={(e) => void setSetting('minRevealMs', Number(e.target.value))}
          className="mt-3 w-full accent-[var(--color-accent)]"
        />
        <p className="mt-1 text-sm text-muted">زر «التالي» يبقى معطّلاً حتى تُكشف البطاقة هذه المدة.</p>
      </div>
      <Row label="خيار «نسيت دوري»">
        <Toggle
          checked={s.forgotRoleEnabled}
          onChange={(v) => void setSetting('forgotRoleEnabled', v)}
          label="نسيت دوري"
        />
      </Row>
      <Row label="نوع التصويت الافتراضي">
        <div className="flex gap-1 rounded-full bg-surface-2 p-1">
          {(['secret', 'open'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={s.voteMode === m}
              onClick={() => void setSetting('voteMode', m)}
              className={`min-h-10 rounded-full px-4 ${s.voteMode === m ? 'bg-accent font-bold text-black' : ''}`}
            >
              {m === 'secret' ? 'سري' : 'مفتوح'}
            </button>
          ))}
        </div>
      </Row>
    </Screen>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-16 items-center justify-between gap-3 rounded-2xl bg-surface px-4">
      <span className="text-lg">{label}</span>
      {children}
    </div>
  );
}
