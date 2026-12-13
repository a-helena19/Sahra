import type { ReactNode } from 'react';
import { BiText } from './BiText';
import { HoldButton } from './HoldButton';
import { textOn } from '../features/players/colors';
import { bidi } from '../lib/bidi';

/**
 * «سلّم الجوال لـ [الاسم]» in the player's colour.
 * mode "tap": «أنا [الاسم]» button. mode "hold": long-press to open (ballots).
 */
export function PassPhoneScreen({
  name: rawName,
  color,
  onConfirm,
  mode = 'tap',
  holdLabel,
  note,
}: {
  name: string;
  color: string;
  onConfirm: () => void;
  mode?: 'tap' | 'hold';
  holdLabel?: { ar: string; de: string };
  note?: ReactNode;
}) {
  const fg = textOn(color);
  const name = bidi(rawName);
  return (
    <section
      data-testid="pass-screen"
      className="safe-page fixed inset-0 z-30 flex flex-col items-center justify-between gap-6 text-center"
      style={{ background: color, color: fg }}
    >
      <div className="pt-8">{note}</div>
      <div className="flex flex-col items-center gap-4">
        <BiText ar={`سلّم الجوال لـ ${name}`} de={`Gib das Handy an ${name}`} size="lg" />
        <span className="text-6xl" aria-hidden>
          📱
        </span>
      </div>
      {mode === 'tap' ? (
        <button
          type="button"
          onClick={onConfirm}
          className="btn mb-4 w-full max-w-sm rounded-2xl bg-black/80 px-5 py-3 text-white"
        >
          <BiText ar={`أنا ${name}`} de={`Ich bin ${name}`} size="md" />
        </button>
      ) : (
        <HoldButton
          onHold={onConfirm}
          testId="hold-open"
          className="btn mb-4 w-full max-w-sm rounded-2xl bg-black/80 px-5 py-3 text-white"
        >
          <BiText
            ar={holdLabel?.ar ?? `${name}: اضغط مطولاً للفتح`}
            de={holdLabel?.de ?? `${name}: Zum Öffnen gedrückt halten`}
            size="md"
          />
        </HoldButton>
      )}
    </section>
  );
}
