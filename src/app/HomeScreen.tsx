import { useEffect, useState } from 'react';
import { BiText } from '../components/BiText';

/** Phase 0 placeholder home: proves install, fonts, RTL/LTR and offline mode. */
export function HomeScreen() {
  const online = useOnline();
  const standalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true);

  return (
    <main className="safe-page mx-auto flex min-h-full max-w-md flex-col gap-6">
      <header className="pt-6 text-center">
        <BiText ar="سهرة" de="Spieleabend" size="card" as="h1" />
      </header>

      <section className="rounded-2xl bg-surface p-5">
        <BiText ar="أهلاً وسهلاً!" de="Herzlich willkommen!" size="lg" />
        <p className="mt-3 text-center text-muted">نسخة تجريبية (المرحلة 0) — الألعاب قادمة قريباً.</p>
      </section>

      <ul className="flex flex-col gap-3 text-lg" data-testid="status">
        <StatusRow ok={online} label={online ? 'متصل بالإنترنت' : 'بدون إنترنت — شغّال عادي'} />
        <StatusRow ok={standalone} label={standalone ? 'مثبّت على الشاشة الرئيسية' : 'مفتوح من المتصفح'} />
      </ul>

      <p className="mt-auto text-center text-sm text-muted" dir="ltr">
        v{__APP_VERSION__}
      </p>
    </main>
  );
}

function StatusRow({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className="flex items-center gap-3 rounded-xl bg-surface-2 px-4 py-3">
      <span
        aria-hidden
        className={`inline-block size-3 rounded-full ${ok ? 'bg-emerald-400' : 'bg-amber-400'}`}
      />
      <span>{label}</span>
    </li>
  );
}

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}
