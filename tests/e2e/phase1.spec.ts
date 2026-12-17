import { expect, test } from '@playwright/test';
import { addPlayers, holdCard, holdOpen, names, seedDemo } from './helpers';

test('reveal round with 20 players: «التالي» locked until revealed, secret only while held', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const list = names(20);
  await addPlayers(page, list);
  await page.goto('./#/demo');
  await page.getByRole('button', { name: /ابدأ \(20 لاعب\)/ }).click();

  for (const name of list) {
    await expect(page.getByTestId('pass-screen')).toContainText(`سلّم الجوال لـ \u2068${name}\u2069`);
    await page.getByRole('button', { name: /^أنا/ }).filter({ hasText: name }).click();

    const next = page.getByRole('button', { name: /التالي/ });
    await expect(next).toBeDisabled();
    await expect(page.getByTestId('secret')).toHaveCount(0);
    await next.click({ force: true }); // a forced tap does nothing
    await expect(page.getByTestId('reveal-card')).toBeVisible();

    await holdCard(page, 300 + 1600, async () => {
      await expect(page.getByTestId('secret')).toContainText('بطاقة تجريبية');
    });
    await expect(page.getByTestId('secret')).toHaveCount(0); // hidden again on release
    await expect(next).toBeEnabled();
    await next.click();
  }
  await expect(page.getByText('الكل شاف بطاقته')).toBeVisible();
});

test('browser back does not leave the reveal card', async ({ page }) => {
  await addPlayers(page, names(3));
  await page.goto('./#/demo');
  await page.getByRole('button', { name: /ابدأ/ }).click();
  await page.getByRole('button', { name: /^أنا/ }).click();
  await expect(page.getByTestId('reveal-card')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('reveal-card')).toBeVisible();
});

test('30 players: list scrolls, toggles work and a secret vote completes', async ({ page }) => {
  test.setTimeout(180_000);
  await addPlayers(page, names(30));
  await expect(page.getByTestId('playing-count')).toHaveText('يلعب 30 من 30');
  const last = page.getByTestId('player-row').last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  await last.getByRole('switch').click();
  await expect(page.getByTestId('playing-count')).toHaveText('يلعب 29 من 30');
  await expect(page.getByLabel('اسم اللاعب')).not.toBeInViewport();

  const players = await seedDemo(page, 30, 'vote');
  for (let i = 0; i < players.length; i++) {
    await expect(page.getByTestId('pass-screen')).toContainText(players[i]!.name);
    await holdOpen(page);
    const ballot = page.getByTestId('ballot');
    // everyone votes for the last player (the last player votes for the first)
    const target = i === players.length - 1 ? players[0]! : players[players.length - 1]!;
    const option = ballot.getByRole('button', { name: target.name, exact: true });
    await option.scrollIntoViewIfNeeded();
    await option.click();
    await ballot.getByRole('button', { name: /تأكيد/ }).click();
  }
  await expect(page.getByTestId('vote-outcome')).toContainText(players[29]!.name);
  await expect(page.getByTestId('vote-counts').locator('li').first()).toContainText('29');
});

test('resume: reload or relaunch mid-game returns to the same handover screen, never the card', async ({
  page,
}) => {
  const list = names(4);
  await addPlayers(page, list);
  await page.goto('./#/demo');
  await page.getByRole('button', { name: /ابدأ/ }).click();

  for (const name of list.slice(0, 2)) {
    await page.getByRole('button', { name: /^أنا/ }).filter({ hasText: name }).click();
    await holdCard(page, 300 + 1600);
    await page.getByRole('button', { name: /التالي/ }).click();
  }
  // third player is looking at their card…
  await page.getByRole('button', { name: /^أنا/ }).filter({ hasText: 'لاعب 3' }).click();
  await expect(page.getByTestId('reveal-card')).toBeVisible();

  await page.reload();
  await expect(page.getByTestId('pass-screen')).toContainText('سلّم الجوال لـ \u2068لاعب 3\u2069');

  // iOS relaunch opens the start URL (no hash): the app jumps back into the game.
  await page.goto('./');
  await expect(page).toHaveURL(/#\/demo$/);
  await expect(page.getByTestId('pass-screen')).toContainText('سلّم الجوال لـ \u2068لاعب 3\u2069');
});

test('resume mid-vote: an open ballot is closed after reload', async ({ page }) => {
  await seedDemo(page, 4, 'vote');
  await holdOpen(page);
  await page.getByTestId('ballot').getByRole('button', { name: 'لاعب 2', exact: true }).click();
  await page.getByRole('button', { name: /تأكيد/ }).click();
  await holdOpen(page); // voter 2 opens the ballot
  await expect(page.getByTestId('ballot')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('ballot')).toHaveCount(0);
  await expect(page.getByTestId('pass-screen')).toContainText('لاعب 2');
});

test('open vote, tie → revote among the tied', async ({ page }) => {
  await seedDemo(page, 4, 'vote', 'open');
  await page.getByRole('button', { name: 'زيد صوت لـ لاعب 1' }).click();
  await page.getByRole('button', { name: 'زيد صوت لـ لاعب 1' }).click();
  await page.getByRole('button', { name: 'زيد صوت لـ لاعب 2' }).click();
  await page.getByRole('button', { name: 'زيد صوت لـ لاعب 2' }).click();
  await page.getByRole('button', { name: /النتيجة/ }).click();
  await expect(page.getByText('تعادل! إعادة التصويت')).toBeVisible();
  await expect(page.getByRole('button', { name: /زيد صوت/ })).toHaveCount(2);
});

test('groups: duplicate names rejected, separate groups, shuffle keeps everyone', async ({ page }) => {
  await addPlayers(page, ['Anna', 'سارة', 'Omar']);
  const input = page.getByLabel('اسم اللاعب');
  await input.fill('anna');
  await input.press('Enter');
  await expect(page.getByRole('alert')).toHaveText('هذا الاسم موجود في المجموعة');
  await expect(page.getByTestId('player-row')).toHaveCount(3);

  await page.getByRole('button', { name: 'ترتيب عشوائي' }).click();
  await expect(page.getByTestId('player-row')).toHaveCount(3);

  page.once('dialog', (d) => void d.accept('الأصحاب'));
  await page.getByRole('button', { name: '+ مجموعة جديدة' }).click();
  await expect(page.getByRole('button', { name: 'الأصحاب', pressed: true })).toBeVisible();
  await expect(page.getByTestId('player-row')).toHaveCount(0);
  await page.getByRole('button', { name: 'مجموعتي' }).click();
  await expect(page.getByTestId('player-row')).toHaveCount(3);
});

test('scoreboard: manual edit and new evening', async ({ page }) => {
  await addPlayers(page, ['Anna', 'سارة', 'Omar']);
  await page.goto('./#/scores');
  await page.getByRole('button', { name: 'تعديل' }).click();
  const rows = page.getByTestId('scoreboard').locator('li');
  const before = await rows.allTextContents();
  await page.getByRole('button', { name: 'زيد نقطة لـ سارة' }).click();
  await page.getByRole('button', { name: 'زيد نقطة لـ سارة' }).click();
  await expect(page.getByTestId('score-سارة')).toHaveText('2');
  // rows stay in place while editing (a fast second tap must not hit another player)…
  expect((await rows.allTextContents()).map((t) => t.replace(/[\d+−-]/g, ''))).toEqual(
    before.map((t) => t.replace(/[\d+−-]/g, '')),
  );
  // …and are ranked again when editing is done
  await page.getByRole('button', { name: 'تم' }).click();
  await expect(rows.first()).toContainText('سارة');
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'سهرة جديدة' }).click();
  await expect(page.getByTestId('score-سارة')).toHaveText('0');
  await expect(page.getByText('السجل')).toBeVisible();
});
