import Dexie, { type EntityTable } from 'dexie';
import type { Group, Player, Session, SettingRow, Usage } from './types';
import { notifyDbChanged } from './live';

export class SahraDb extends Dexie {
  players!: EntityTable<Player, 'id'>;
  groups!: EntityTable<Group, 'id'>;
  sessions!: EntityTable<Session, 'id'>;
  usage!: EntityTable<Usage, 'itemId'>;
  settings!: EntityTable<SettingRow, 'key'>;

  constructor(name = 'sahra') {
    super(name);
    this.version(1).stores({
      players: 'id, name',
      groups: 'id, name, updatedAt',
      sessions: 'id, groupId, startedAt',
      usage: 'itemId, lastUsedAt',
      settings: 'key',
    });
    // Tell the UI about every write (drives useDbQuery).
    this.use({
      stack: 'dbcore',
      name: 'notify-ui',
      create: (down) => ({
        ...down,
        table: (tableName) => {
          const table = down.table(tableName);
          return {
            ...table,
            mutate: async (req) => {
              const res = await table.mutate(req);
              notifyDbChanged();
              return res;
            },
          };
        },
      }),
    });
  }
}

export const db = new SahraDb();
