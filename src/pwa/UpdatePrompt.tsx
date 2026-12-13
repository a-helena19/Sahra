import { useRegisterSW } from 'virtual:pwa-register/react';
import { useGameStore } from '../app/gameStore';

/**
 * Service worker registration with registerType 'prompt':
 * a new version is never activated automatically (so a running game is never interrupted);
 * the user taps "تحديث الآن".
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  const inGame = useGameStore((st) => st.active !== null);

  // Never offer an update in the middle of a game (it would reload the page).
  if (!needRefresh || inGame) return null;

  return (
    <div
      role="alertdialog"
      aria-live="polite"
      className="safe-page fixed inset-x-0 bottom-0 z-50 flex flex-col gap-3 bg-surface-2 shadow-2xl"
    >
      <p className="text-center text-lg">تحديث متاح — تحديث الآن؟</p>
      <div className="flex gap-3">
        <button
          type="button"
          className="btn flex-1 rounded-xl bg-accent font-bold text-black"
          onClick={() => void updateServiceWorker(true)}
        >
          تحديث الآن
        </button>
        <button
          type="button"
          className="btn flex-1 rounded-xl bg-surface"
          onClick={() => setNeedRefresh(false)}
        >
          لاحقاً
        </button>
      </div>
    </div>
  );
}
