import { useDbQuery } from './live';
import { db } from './dexie';
import type { ImpostorConfig } from '../features/impostor/types';
import type { MafiaConfig } from '../features/mafia/types';
import type { HeadsUpConfig } from '../features/headsup/types';
import type { FeudConfig } from '../features/feud/types';

export interface AppSettings {
  soundOn: boolean;
  /** Minimum cumulative reveal time before «التالي» unlocks. */
  minRevealMs: number;
  /** «نسيت دوري» option after a reveal round. Off by default. */
  forgotRoleEnabled: boolean;
  voteMode: 'secret' | 'open';
  currentGroupId: string | null;
  currentSessionId: string | null;
  /** Last Impostor setup (spec: remember last choices). */
  impostorConfig: ImpostorConfig | null;
  impostorLastCategory: string | null;
  /** Last Mafia setup and human narrator. */
  mafiaConfig: MafiaConfig | null;
  mafiaNarratorId: string | null;
  /** Last Errate es setup. */
  headsupConfig: HeadsUpConfig | null;
  /** Last survey-duel setup and host. */
  feudConfig: FeudConfig | null;
  feudHostId: string | null;
}

export const DEFAULT_SETTINGS: AppSettings = {
  soundOn: true,
  minRevealMs: 1500,
  forgotRoleEnabled: false,
  voteMode: 'secret',
  currentGroupId: null,
  currentSessionId: null,
  impostorConfig: null,
  impostorLastCategory: null,
  mafiaConfig: null,
  mafiaNarratorId: null,
  headsupConfig: null,
  feudConfig: null,
  feudHostId: null,
};

export async function getSetting<K extends keyof AppSettings>(key: K): Promise<AppSettings[K]> {
  const row = await db.settings.get(key);
  return row === undefined ? DEFAULT_SETTINGS[key] : (row.value as AppSettings[K]);
}

export async function setSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]): Promise<void> {
  await db.settings.put({ key, value });
}

/** All settings, defaults filled in. Returns defaults until IndexedDB has answered. */
export function useSettings(): AppSettings {
  return useLoadedSettings() ?? DEFAULT_SETTINGS;
}

/** Like useSettings, but undefined until the stored values are loaded. */
export function useLoadedSettings(): AppSettings | undefined {
  const rows = useDbQuery(() => db.settings.toArray(), []);
  if (!rows) return undefined;
  const out = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
  for (const r of rows) if (r.key in DEFAULT_SETTINGS) out[r.key] = r.value;
  return out as unknown as AppSettings;
}
