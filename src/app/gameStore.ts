import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { DemoGame } from '../features/demo/types';
import type { ImpostorGame } from '../features/impostor/types';
import type { MafiaGame } from '../features/mafia/types';
import { closePanel } from '../features/mafia/engine';
import { onResume } from '../features/reveal/engine';
import { onResumeVote } from '../features/vote/engine';

/** The game in progress. Persisted after every change so iOS killing the app loses nothing. */
export type ActiveGame =
  | { kind: 'demo'; route: '/demo'; data: DemoGame }
  | { kind: 'impostor'; route: '/impostor'; data: ImpostorGame }
  | { kind: 'mafia'; route: '/mafia'; data: MafiaGame };

interface GameStore {
  active: ActiveGame | null;
  start: (g: ActiveGame) => void;
  update: (fn: (g: ActiveGame) => ActiveGame) => void;
  end: () => void;
}

/** Never resume straight into a secret screen (card, ballot). */
export function sanitizeOnResume(g: ActiveGame | null): ActiveGame | null {
  if (!g) return g;
  const d = g.data;
  const data = { ...d, reveal: onResume(d.reveal), vote: d.vote ? onResumeVote(d.vote) : null };
  // A night panel is secret too: back to that player's handover screen.
  if (g.kind === 'mafia') return { ...g, data: closePanel(data as MafiaGame) };
  return { ...g, data } as ActiveGame;
}

export const useGameStore = create<GameStore>()(
  persist(
    (set) => ({
      active: null,
      start: (g) => set({ active: g }),
      update: (fn) => set((s) => (s.active ? { active: fn(s.active) } : s)),
      end: () => set({ active: null }),
    }),
    {
      name: 'sahra-active-game',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ active: s.active }),
      merge: (persisted, current) => ({
        ...current,
        active: sanitizeOnResume((persisted as { active?: ActiveGame | null } | undefined)?.active ?? null),
      }),
    },
  ),
);
