import { expect, type Page } from '@playwright/test';
import { startReveal } from '../../src/features/reveal/engine';
import { startVote } from '../../src/features/vote/engine';
import type { DemoGame } from '../../src/features/demo/types';
import { PLAYER_PALETTE } from '../../src/features/players/colors';

export async function addPlayers(page: Page, names: string[]) {
  await page.goto('./#/players');
  const input = page.getByLabel('اسم اللاعب');
  for (const n of names) {
    await input.fill(n);
    await input.press('Enter');
  }
  // WebKit's IndexedDB on Windows CI is slow with many queued writes: allow time to settle.
  await expect(page.getByTestId('player-row')).toHaveCount(names.length, { timeout: 20_000 });
  // focus stays in the field for the next name
  await expect(input).toBeFocused();
}

/** Long-press the reveal card for `ms` (includes the 300 ms flip delay). */
export async function holdCard(page: Page, ms: number, whileHeld?: () => Promise<void>) {
  const box = (await page.getByTestId('reveal-card').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  if (whileHeld) await whileHeld();
  await page.mouse.up();
}

export async function holdOpen(page: Page) {
  const box = (await page.getByTestId('hold-open').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(450);
  await page.mouse.up();
}

export function names(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `لاعب ${i + 1}`);
}

/** Put a demo game straight into localStorage (as if the app had saved it), then load the app. */
export async function seedDemo(
  page: Page,
  n: number,
  phase: DemoGame['phase'],
  mode: 'secret' | 'open' = 'secret',
) {
  const players = names(n).map((name, i) => ({
    id: `p${i}`,
    name,
    color: PLAYER_PALETTE[i % PLAYER_PALETTE.length]!,
  }));
  const ids = players.map((p) => p.id);
  const data: DemoGame = {
    groupId: 'g',
    players,
    cards: Object.fromEntries(ids.map((id) => [id, { ar: 'قهوة', de: 'Kaffee' }])),
    phase,
    reveal: { ...startReveal(ids), step: 'done', index: ids.length },
    vote:
      phase === 'vote'
        ? startVote({
            mode,
            voterIds: ids,
            candidateIds: ids,
            allowSelf: false,
            revote: true,
            tieRule: 'none',
          })
        : null,
    voteMode: mode,
  };
  await page.goto('./');
  await page.evaluate(
    (v) => localStorage.setItem('sahra-active-game', v),
    JSON.stringify({ state: { active: { kind: 'demo', route: '/demo', data } }, version: 1 }),
  );
  await page.goto('./#/demo');
  await page.reload();
  return players;
}
