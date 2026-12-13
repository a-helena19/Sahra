import { useNavigate } from 'react-router-dom';
import { useGameStore } from '../app/gameStore';

/** Small «إنهاء اللعبة» link for non-secret game screens (never on cards or ballots). */
export function QuitGame() {
  const end = useGameStore((s) => s.end);
  const navigate = useNavigate();
  return (
    <button
      type="button"
      className="self-start text-sm text-muted underline"
      onClick={() => {
        if (window.confirm('إنهاء اللعبة؟ هذه الجولة لن تُحسب.')) {
          end();
          navigate('/', { replace: true });
        }
      }}
    >
      إنهاء اللعبة
    </button>
  );
}
