import { Link } from 'react-router-dom';
import { BiText } from '../components/BiText';
import { Button, Screen } from '../components/ui';
import { useGameStore } from './gameStore';
import { useRoster } from '../db/players';

interface GameTile {
  id: string;
  ar: string;
  de: string;
  line: string;
  players: string;
  color: string;
  to?: string;
}

const GAMES: GameTile[] = [
  {
    id: 'impostor',
    ar: 'امبوستر',
    de: 'Impostor',
    line: 'الكل يعرف الكلمة… إلا واحد',
    players: '3+',
    color: 'var(--color-impostor)',
    to: '/impostor',
  },
  {
    id: 'mafia',
    ar: 'مافيا',
    de: 'Mafia',
    line: 'المدينة ضد المافيا',
    players: '5+',
    color: 'var(--color-mafia)',
    to: '/mafia',
  },
  {
    id: 'headsup',
    ar: 'خمّنها',
    de: 'Errate es',
    line: 'الجوال على الجبين',
    players: '4+',
    color: 'var(--color-headsup)',
  },
  {
    id: 'whoAmong',
    ar: 'مين فينا؟',
    de: 'Wer von uns?',
    line: 'صوّت على أصحابك',
    players: '4+',
    color: 'var(--color-whoamong)',
  },
  {
    id: 'wyr',
    ar: 'لو خيّروك',
    de: 'Würdest du eher?',
    line: 'خياران وتوقّع الأغلبية',
    players: '3+',
    color: 'var(--color-wyr)',
  },
];

export function HomeScreen() {
  const active = useGameStore((s) => s.active);
  const end = useGameStore((s) => s.end);
  const roster = useRoster();

  return (
    <Screen>
      <header className="pt-4 text-center">
        <BiText ar="سهرة" de="Spieleabend" size="card" as="h1" />
      </header>

      {active && (
        <section
          className="flex flex-col gap-2 rounded-2xl bg-accent/15 p-4 ring-2 ring-accent"
          data-testid="resume-banner"
        >
          <p className="text-lg font-bold">في لعبة جارية</p>
          <div className="flex gap-2">
            <Link
              to={active.route}
              className="btn grid flex-1 place-items-center rounded-2xl bg-accent font-bold text-black"
            >
              متابعة اللعبة
            </Link>
            <Button variant="secondary" onClick={() => window.confirm('إنهاء اللعبة الجارية؟') && end()}>
              إنهاء
            </Button>
          </div>
        </section>
      )}

      <div className="grid grid-cols-3 gap-2">
        <NavTile
          to="/players"
          icon="👥"
          label="اللاعبون"
          sub={roster ? `${roster.playing.length} يلعب` : ''}
        />
        <NavTile to="/scores" icon="🏆" label="النقاط" />
        <NavTile to="/settings" icon="⚙️" label="الإعدادات" />
      </div>

      <ul className="flex flex-col gap-3">
        {GAMES.map((g) => {
          const body = (
            <>
              <div className="flex-1">
                <p className="text-xl font-bold">
                  {g.ar}{' '}
                  <span lang="de" dir="ltr" className="font-de text-base font-normal text-muted">
                    · {g.de}
                  </span>
                </p>
                <p className="text-muted">{g.line}</p>
              </div>
              <span className="text-sm text-muted">
                <span dir="ltr">{g.players}</span>
                {g.to ? '' : ' · قريباً'}
              </span>
            </>
          );
          const cls = 'flex items-center gap-4 rounded-2xl bg-surface p-4';
          const style = { borderInlineStart: `6px solid ${g.color}` };
          return (
            <li key={g.id}>
              {g.to ? (
                <Link to={g.to} className={cls} style={style} data-testid={`game-${g.id}`}>
                  {body}
                </Link>
              ) : (
                <div className={`${cls} opacity-60`} style={style}>
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <Link
        to="/demo"
        className="btn grid place-items-center rounded-2xl border-2 border-dashed border-accent text-lg text-accent"
      >
        جولة تجريبية (كشف + تصويت)
      </Link>

      <p className="mt-auto text-center text-sm text-muted" dir="ltr">
        v{__APP_VERSION__}
      </p>
    </Screen>
  );
}

function NavTile({ to, icon, label, sub }: { to: string; icon: string; label: string; sub?: string }) {
  return (
    <Link
      to={to}
      className="flex min-h-20 flex-col items-center justify-center rounded-2xl bg-surface-2 p-2 text-center"
    >
      <span className="text-2xl" aria-hidden>
        {icon}
      </span>
      <span className="font-bold">{label}</span>
      {sub ? <span className="text-xs text-muted">{sub}</span> : null}
    </Link>
  );
}
