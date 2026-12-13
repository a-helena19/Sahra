import { expect, test, type Page } from '@playwright/test';
import { addPlayers, holdCard, holdOpen, names } from './helpers';

/** Reads every player's card during the reveal round; returns impostors and the word. */
async function revealAll(page: Page, list: string[]) {
  const impostors: string[] = [];
  const words = new Set<string>();
  for (let i = 0; i < list.length; i++) {
    const pass = page.getByTestId('pass-screen');
    await expect(pass).toBeVisible();
    const text = (await pass.textContent())!;
    const name = list.find((n) => text.includes(`\u2068${n}\u2069`))!;
    expect(name).toBeTruthy();
    await page.getByRole('button', { name: /^أنا/ }).click();
    await expect(page.getByRole('button', { name: /التالي/ })).toBeDisabled();
    await holdCard(page, 300 + 1600, async () => {
      const secret = page.getByTestId('secret');
      if (await secret.getByTestId('card-impostor').count()) {
        impostors.push(name);
        await expect(secret).toContainText('أنت الامبوستر');
        await expect(secret).toContainText('Du bist der Impostor');
      } else {
        words.add((await secret.getByTestId('card-word').locator('span[lang=ar]').nth(1).textContent())!);
      }
    });
    await page.getByRole('button', { name: /التالي/ }).click();
  }
  return { impostors, words: [...words] };
}

test('Impostor: full round with 8 players and 2 impostors, from setup to points', async ({ page }) => {
  test.setTimeout(240_000);
  const list = names(8);
  await addPlayers(page, list);

  // Setup
  await page.goto('./');
  await page.getByTestId('game-impostor').click();
  await page.getByRole('button', { name: 'عدد الامبوسترز زائد' }).click();
  await expect(page.getByTestId('impostor-summary')).toHaveText('8 لاعب: 2 امبوستر، 6 عاديين');
  await page.getByRole('radiogroup', { name: 'مؤقت النقاش' }).getByRole('radio', { name: 'بدون' }).click();
  await page.getByRole('button', { name: 'ابدأ الجولة' }).click();

  // Reveal: exactly 2 impostors, everyone else sees the same word, impostors never see it
  const { impostors, words } = await revealAll(page, list);
  expect(impostors).toHaveLength(2);
  expect(words).toHaveLength(1);
  const word = words[0]!;
  await page.getByRole('button', { name: /ابدأ جولة الكلمات/ }).click();

  // Word round: first speaker is never an impostor; 8 turns, then straight to the vote
  await expect(page.getByTestId('current-speaker')).toBeVisible();
  expect(impostors).not.toContain(await page.getByTestId('current-speaker').textContent());
  for (let i = 0; i < 8; i++) await page.getByRole('button', { name: /التالي/ }).click();

  // Secret vote: everybody votes for the first impostor (who votes for a regular player)
  const [caught, free] = impostors as [string, string];
  const regular = list.find((n) => !impostors.includes(n))!;
  for (let i = 0; i < 8; i++) {
    const text = (await page.getByTestId('pass-screen').textContent())!;
    const voter = list.find((n) => text.includes(`\u2068${n}\u2069`))!;
    await holdOpen(page);
    const target = voter === caught ? regular : caught;
    await page.getByTestId('ballot').getByRole('button', { name: target, exact: true }).click();
    await page.getByRole('button', { name: /تأكيد/ }).click();
  }
  await expect(page.getByTestId('vote-outcome')).toContainText(caught);
  await page.getByRole('button', { name: /متابعة/ }).click();

  // Dramatic unmask: both impostors shown, first one caught
  const unmasked = page.getByTestId('unmasked');
  await expect(unmasked).toContainText(caught);
  await expect(unmasked).toContainText(free);
  await expect(unmasked).toContainText('انكشف!');
  await expect(unmasked).toContainText('نجا!');
  await page.getByRole('button', { name: /تخمين الكلمة/ }).click();

  // Guess: first guesser picks the right word, second a wrong one
  const guessers: string[] = [];
  for (let i = 0; i < 2; i++) {
    const heading = (await page.locator('main').first().textContent())!;
    const guesser = impostors.find((n) => heading.includes(`\u2068${n}\u2069 يخمّن`))!;
    guessers.push(guesser);
    const options = page.getByTestId('guess-options').getByRole('button');
    await expect(options).toHaveCount(6);
    const right = options.filter({ has: page.getByText(word, { exact: true }) });
    await (
      i === 0 ? right : options.filter({ hasNot: page.getByText(word, { exact: true }) }).first()
    ).click();
    await page.getByRole('button', { name: /تأكيد التخمين/ }).click();
  }
  await expect(page.getByTestId('the-word')).toContainText(word);
  await page.getByRole('button', { name: /النقاط/ }).click();

  // Points (spec table)
  const [firstGuesser] = guessers as [string, string];
  const expected: Record<string, number> = {};
  for (const n of list) expected[n] = 2; // voted an impostor +1, top-voted was an impostor +1
  expected[caught] = caught === firstGuesser ? 2 : 0;
  expected[free] = 3 + (free === firstGuesser ? 2 : 0);
  for (const n of list) await expect(page.getByTestId(`points-${n}`)).toHaveText(`+${expected[n]}`);

  // Added to the evening's scoreboard (once)
  await page.getByRole('button', { name: 'لوحة النقاط' }).click();
  for (const n of list) await expect(page.getByTestId(`score-${n}`)).toHaveText(String(expected[n]));
  await page.reload();
  for (const n of list) await expect(page.getByTestId(`score-${n}`)).toHaveText(String(expected[n]));

  // New round with the same settings
  await page.goto('./#/impostor');
  await page.getByRole('button', { name: /جولة جديدة/ }).click();
  await expect(page.getByTestId('pass-screen')).toBeVisible();
});

test('Impostor setup: limits and remembered choices', async ({ page }) => {
  await addPlayers(page, names(3));
  await page.goto('./#/impostor');
  await expect(page.getByRole('button', { name: 'عدد الامبوسترز زائد' })).toBeDisabled(); // max 1 with 3 players
  await page.getByRole('button', { name: 'الكل', exact: true }).click(); // deselect all
  await expect(page.getByRole('alert')).toHaveText('اختر فئة واحدة على الأقل');
  await expect(page.getByRole('button', { name: 'ابدأ الجولة' })).toBeDisabled();
  await page.getByRole('button', { name: /حيوانات/ }).click();
  await page.getByRole('radiogroup', { name: 'التلميح' }).getByRole('radio', { name: 'غامض' }).click();
  await page.getByRole('button', { name: 'ابدأ الجولة' }).click();
  await expect(page.getByTestId('pass-screen')).toBeVisible();

  // End the game (in-app navigation; a reload would resume the game); the setup remembers the last choices
  await page.evaluate(() => (location.hash = '#/'));
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'إنهاء' }).click();
  await page.goto('./#/impostor');
  await expect(
    page.getByRole('radiogroup', { name: 'التلميح' }).getByRole('radio', { name: 'غامض' }),
  ).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('button', { name: /حيوانات/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /مهن/ })).toHaveAttribute('aria-pressed', 'false');
});

test('Impostor resume: reload mid-vote keeps the game', async ({ page }) => {
  await addPlayers(page, names(4));
  await page.goto('./#/impostor');
  await page.getByRole('radiogroup', { name: 'مؤقت النقاش' }).getByRole('radio', { name: 'بدون' }).click();
  await page.getByRole('button', { name: 'ابدأ الجولة' }).click();
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: /^أنا/ }).click();
    await holdCard(page, 300 + 1600);
    await page.getByRole('button', { name: /التالي/ }).click();
  }
  await page.getByRole('button', { name: /ابدأ جولة الكلمات/ }).click();
  const speaker = await page.getByTestId('current-speaker').textContent();
  await page.reload();
  await expect(page.getByTestId('current-speaker')).toHaveText(speaker!);
  await page.goto('./'); // relaunch at start URL
  await expect(page).toHaveURL(/#\/impostor$/);
});

test('Impostor setup: the start button never covers the last option', async ({ page }) => {
  await addPlayers(page, names(3));
  await page.goto('./#/impostor');
  const last = page.getByRole('radiogroup', { name: 'التصويت' });
  await last.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const opt = (await last.boundingBox())!;
  const btn = (await page.getByRole('button', { name: 'ابدأ الجولة' }).boundingBox())!;
  expect(opt.y + opt.height).toBeLessThanOrEqual(btn.y);
  await last.getByRole('radio').last().click(); // clickable, not intercepted
  await expect(last.getByRole('radio').last()).toHaveAttribute('aria-checked', 'true');
});
