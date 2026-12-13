import { db } from './dexie';

/** lastUsedAt per item id (0 = never used). */
export async function getUsageMap(): Promise<Map<string, number>> {
  const rows = await db.usage.toArray();
  return new Map(rows.map((r) => [r.itemId, r.lastUsedAt]));
}

/** Spec: update usage as soon as the round starts. */
export async function markUsed(itemId: string, now = Date.now()): Promise<void> {
  await db.transaction('rw', db.usage, async () => {
    const cur = await db.usage.get(itemId);
    await db.usage.put({ itemId, lastUsedAt: now, timesUsed: (cur?.timesUsed ?? 0) + 1 });
  });
}
