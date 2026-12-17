import { expect, test, type Page } from '@playwright/test';
import { addPlayers, names } from './helpers';

async function setup(page: Page) {
  await addPlayers(page, names(5));
  await page.goto('./');
  await page.getByTestId('game-feud').click();
  await expect(page.getByRole('alert')).toHaveText('اختر المقدّم');
  await page.getByRole('group', { name: 'اختيار المقدّم' }).getByRole('button', { name: 'لاعب 1' }).click();
  await expect(page.getByTestId('team-0').getByRole('button')).toHaveCount(2);
  await expect(page.getByTestId('team-1').getByRole('button')).toHaveCount(2);
  await expect(page.getByTestId('team-0')).not.toContainText('لاعب 1'); // the host does not play
  await page.getByRole('radiogroup', { name: 'عدد الجولات' }).getByRole('radio', { name: '3' }).click();
  await page.getByRole('button', { name: 'ابدأ اللعبة' }).click();
  await expect(page.getByTestId('feud-question')).toBeVisible();
}

/** Points of answer i on the host board. */
const answerPts = async (page: Page, i: number) =>
  Number((await page.getByTestId(`answer-${i}`).locator('span').last().textContent())!.trim());

test('Survey duel: face-off, play, strikes, steal, undo, double round, points', async ({ page }) => {
  test.setTimeout(120_000);
  await setup(page);

  // Round 1 — buzzer on the phone; the red team is faster and names the top answer
  await page.getByTestId('open-buzzer').click();
  await page.getByTestId('buzzer-0').dispatchEvent('pointerdown');
  await expect(page.getByTestId('buzz-winner')).toBeVisible(); // first press wins, the buzzer is gone
  await expect(page.getByTestId('buzzer')).toHaveCount(0);
  await page.getByRole('button', { name: 'المقدّم ياخذ الجوال' }).click();
  await page.getByTestId('answer-0').click();
  await expect(page.getByTestId('flash-hit')).toBeVisible();
  await page.getByTestId('choose-play').click();
  await page.getByTestId('answer-1').click();
  // a mistake by the host, undone
  await page.getByTestId('answer-2').click();
  await page.getByTestId('undo').click();
  await expect(page.getByTestId('answer-2')).toHaveAttribute('data-revealed', 'false');
  for (let s = 1; s <= 3; s++) {
    await page.getByTestId('feud-x').click();
    await expect(page.getByTestId('flash-x')).toBeVisible();
  }
  await expect(page.getByTestId('feud-status')).toContainText('جواب واحد للسرقة');
  // the board for the room hides what is not revealed
  await page.getByTestId('show-board').click();
  await expect(page.getByTestId('slot-0')).toContainText(/\d{2}/);
  await expect(page.getByTestId('slot-3')).toHaveText('4');
  await page.getByTestId('board-back').click();
  const expected = (await answerPts(page, 0)) + (await answerPts(page, 1)) + (await answerPts(page, 3));
  await page.getByTestId('answer-3').click(); // blue steals
  await expect(page.getByTestId('round-result')).toContainText('سرق');
  await expect(page.getByTestId('team-score-1')).toHaveText(String(expected));
  await page.getByRole('button', { name: 'اكشف باقي الأجوبة' }).click();
  await expect(page.getByTestId('team-score-1')).toHaveText(String(expected)); // no points for that
  await page.getByTestId('next-round').click();

  // Round 2 — no buzzer: the host decides; three misses, then the red player hits #2 and red plays and clears the board
  await expect(page.getByTestId('feud-question')).toBeVisible();
  await page.getByTestId('first-1').click();
  await page.getByTestId('feud-x').click();
  await page.getByTestId('feud-x').click();
  await page.getByTestId('feud-x').click();
  await page.getByTestId('answer-1').click();
  await page.getByTestId('choose-play').click();
  const n = await page.getByTestId('host-answers').locator('li').count();
  let pot = await answerPts(page, 1);
  for (let i = 0; i < n; i++) {
    if ((await page.getByTestId(`answer-${i}`).getAttribute('data-revealed')) === 'true') continue;
    pot += await answerPts(page, i);
    await page.getByTestId(`answer-${i}`).click();
  }
  await expect(page.getByTestId('round-result')).toContainText('الفريق الأحمر ربح');
  await expect(page.getByTestId('team-score-0')).toHaveText(String(pot));
  await page.getByTestId('next-round').click();

  // Round 3 counts double; red wins the face-off, three strikes, blue's steal fails
  await expect(page.getByTestId('double')).toHaveText('×2');
  await page.getByTestId('first-0').click();
  const top = await answerPts(page, 0);
  await page.getByTestId('answer-0').click();
  await page.getByTestId('choose-play').click();
  for (let s = 0; s < 3; s++) await page.getByTestId('feud-x').click();
  await page.getByTestId('feud-x').click(); // «السرقة فشلت»
  await expect(page.getByTestId('team-score-0')).toHaveText(String(pot + 2 * top));
  await page.getByRole('button', { name: 'النتيجة النهائية' }).click();

  const red = pot + 2 * top;
  const blue = expected;
  const winner = red > blue ? 0 : red < blue ? 1 : 'tie';
  await expect(page.getByTestId('winner')).toHaveAttribute('data-winner', String(winner));
  // rounds won: red 2, blue 1; +2 for the higher total; the host gets nothing
  const pts = await page.getByTestId('game-points').locator('[data-testid^="points-"]').allTextContents();
  const want =
    winner === 0
      ? ['+1', '+1', '+4', '+4']
      : winner === 1
        ? ['+2', '+2', '+3', '+3']
        : ['+3', '+3', '+4', '+4'];
  expect(pts.sort()).toEqual(want.sort());
  await expect(page.getByTestId('points-لاعب 1')).toHaveCount(0);
});

test('Survey duel: reloading keeps the round where it was', async ({ page }) => {
  await setup(page);
  await page.getByTestId('first-0').click();
  await page.getByTestId('answer-0').click();
  await expect(page.getByTestId('choose-play')).toBeVisible();
  const q = await page.getByTestId('feud-question').textContent();
  await page.reload();
  await expect(page.getByTestId('feud-question')).toHaveText(q!);
  await expect(page.getByTestId('choose-play')).toBeVisible();
  await expect(page.getByTestId('answer-0')).toHaveAttribute('data-revealed', 'true');
});
