import { expect, test, type Page } from '@playwright/test';
import { addPlayers, names } from './helpers';

async function setup(page: Page) {
  await page.clock.install(); // time runs normally; lets us jump to the end of a turn
  await addPlayers(page, names(4));
  await page.goto('./');
  await page.getByTestId('game-headsup').click();
  await page.getByRole('radiogroup', { name: 'وقت الدور' }).getByRole('radio', { name: '30 ث' }).click();
  await page.getByRole('button', { name: 'عدد الجولات ناقص' }).click();
  await page.getByRole('button', { name: 'عدد الجولات ناقص' }).click();
  await expect(page.getByTestId('stepper-عدد الجولات')).toHaveText('1');
  await expect(page.getByTestId('team-0').getByRole('button')).toHaveCount(2);
  await expect(page.getByTestId('team-1').getByRole('button')).toHaveCount(2);
  await page.getByRole('button', { name: 'ابدأ اللعبة' }).click();
}

async function startTurn(page: Page) {
  await expect(page.getByTestId('ready')).toBeVisible();
  await page.getByRole('button', { name: /ابدأ/ }).click();
  await expect(page.getByTestId('playing')).toBeVisible({ timeout: 10_000 });
}

async function tap(page: Page, id: 'hu-correct' | 'hu-skip') {
  const before = await page.getByTestId('hu-word').textContent();
  await page.getByTestId(id).click();
  await expect(page.getByTestId('hu-word')).not.toHaveText(before!); // next word
  await page.waitForTimeout(450); // double-tap guard
}

test('Errate es: two teams play a round; review fixes a tap; points per spec', async ({ page }) => {
  test.setTimeout(120_000);
  await setup(page);

  // team 1
  await startTurn(page);
  const words = new Set<string>();
  words.add((await page.getByTestId('hu-word').textContent())!);
  await tap(page, 'hu-correct');
  words.add((await page.getByTestId('hu-word').textContent())!);
  await tap(page, 'hu-skip');
  words.add((await page.getByTestId('hu-word').textContent())!);
  await tap(page, 'hu-correct');
  await expect(page.getByTestId('turn-correct')).toHaveText('2');
  await page.clock.fastForward(31_000);
  await expect(page.getByTestId('review')).toBeVisible();
  await expect(page.getByTestId('review-count')).toHaveText('2');
  // the skipped word was actually guessed: fix it
  await page.getByTestId('review-list').getByRole('button', { pressed: false }).click();
  await expect(page.getByTestId('review-count')).toHaveText('3');
  await page.getByRole('button', { name: 'الفريق التالي' }).click();

  // team 2: words of this game never come back
  await startTurn(page);
  expect(words.has((await page.getByTestId('hu-word').textContent())!)).toBe(false);
  await tap(page, 'hu-correct');
  await page.clock.fastForward(31_000);
  await expect(page.getByTestId('review-count')).toHaveText('1');
  await page.getByRole('button', { name: 'النتيجة' }).click();

  await expect(page.getByTestId('winner')).toContainText('الفريق الأحمر فاز');
  await expect(page.getByTestId('team-score-0')).toHaveText('3');
  await expect(page.getByTestId('team-score-1')).toHaveText('1');
  // +1 per correct word for each member, +2 for the winners
  const pts = await page.getByTestId('game-points').locator('[data-testid^="points-"]').allTextContents();
  expect(pts.sort()).toEqual(['+1', '+1', '+5', '+5']);

  await page.getByRole('button', { name: 'لوحة النقاط' }).click();
  await expect(page.getByText(/— 1 جولة/)).toBeVisible();
  await page.getByText('الجولات', { exact: true }).click();
  await expect(page.getByText(/^خمّنها — الفريق الأحمر فاز/)).toBeVisible();
});

test('Errate es: reloading mid-turn pauses the clock instead of losing the turn', async ({ page }) => {
  await setup(page);
  await startTurn(page);
  await tap(page, 'hu-correct');
  await page.reload();
  await expect(page.getByTestId('playing')).toBeVisible();
  await expect(page.getByText('متوقّف')).toBeVisible();
  await expect(page.getByTestId('turn-correct')).toHaveText('1');
  await page.getByRole('button', { name: /كمّل/ }).click();
  await expect(page.getByText('متوقّف')).toBeHidden();
  await tap(page, 'hu-correct');
  await expect(page.getByTestId('turn-correct')).toHaveText('2');
});
