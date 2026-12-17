import { expect, test, type Page } from '@playwright/test';
import { addPlayers, holdCard, holdOpen, names } from './helpers';

const iso = (n: string) => `⁨${n}⁩`;
const who = async (page: Page, list: string[]) => {
  const text = (await page.getByTestId('pass-screen').textContent())!;
  const name = list.find((n) => text.includes(iso(n)));
  expect(name, 'name on the handover screen').toBeTruthy();
  return name!;
};

/** Reveal round: every player reads their card. Returns name → role. */
async function revealRoles(page: Page, list: string[]) {
  const roles: Record<string, string> = {};
  for (let i = 0; i < list.length; i++) {
    const name = await who(page, list);
    await page.getByRole('button', { name: /^أنا/ }).click();
    await holdCard(page, 300 + 1600, async () => {
      roles[name] = (await page.getByTestId('mafia-card').getAttribute('data-role'))!;
    });
    await page.getByRole('button', { name: /التالي/ }).click();
  }
  return roles;
}

async function pick(page: Page, scope: string, name: string) {
  await page.getByTestId(scope).getByRole('button', { name, exact: true }).click();
}

test('Mafia (app narrator): full game with 12 players until a team wins', async ({ page }) => {
  test.setTimeout(420_000);
  await page.clock.install(); // time runs normally; lets us skip each panel's 5 s wait
  const list = names(12);
  await addPlayers(page, list);

  await page.goto('./');
  await page.getByTestId('game-mafia').click();
  await expect(page.getByTestId('mafia-summary')).toHaveText('12 لاعب: 3 مافيا، 1 طبيب، 1 محقق، 7 مواطنين');
  await page.getByRole('radiogroup', { name: 'مؤقت النقاش' }).getByRole('radio', { name: 'بدون' }).click();
  await page.getByRole('radiogroup', { name: 'التصويت' }).getByRole('radio', { name: 'سري' }).click();
  await page.getByRole('button', { name: 'ابدأ اللعبة' }).click();

  const roles = await revealRoles(page, list);
  const byRole = (r: string) => list.filter((n) => roles[n] === r);
  expect(byRole('mafia')).toHaveLength(3);
  expect(byRole('doctor')).toHaveLength(1);
  expect(byRole('detective')).toHaveLength(1);
  expect(byRole('citizen')).toHaveLength(7);
  const [detective] = byRole('detective') as [string];
  await page.getByRole('button', { name: /ابدأ الليل/ }).click();

  const alive = new Set(list);
  const checked = new Set<string>();
  const ballots: Record<string, string>[] = [];

  for (let night = 1; night <= 3; night++) {
    const victim = byRole('citizen').find((n) => alive.has(n))!;
    // Night: the phone visits every living player once
    for (let i = 0; i < alive.size; i++) {
      const name = await who(page, list);
      expect(alive.has(name)).toBe(true);
      await holdOpen(page);
      const panel = page.getByTestId('night-panel');
      await expect(panel).toBeVisible();
      const done = page.getByRole('button', { name: /^تم/ });
      await expect(done).toBeDisabled(); // 5 s minimum, checked as soon as the panel opens
      const task = await panel.getAttribute('data-task');
      if (task === 'mafia') await pick(page, 'night-targets', victim);
      else if (task === 'doctor') {
        // only the names the app offers (not last night's patient, not self twice)
        const offered = await page.getByTestId('night-targets').getByRole('button').allTextContents();
        await pick(
          page,
          'night-targets',
          offered.find((n) => n !== victim)!,
        );
      } else if (task === 'detective') {
        const target = byRole('mafia').find((n) => alive.has(n) && !checked.has(n))!;
        checked.add(target);
        await pick(page, 'night-targets', target);
        const peek = (await page.getByTestId('peek').boundingBox())!;
        await page.mouse.move(peek.x + 20, peek.y + 20);
        await page.mouse.down();
        await expect(page.getByTestId('peek-result')).toHaveAttribute('data-mafia', 'true');
        await page.mouse.up();
        await expect(page.getByTestId('peek-result')).toHaveCount(0);
      } else {
        await pick(
          page,
          'night-targets',
          [...alive].find((n) => n !== name)!,
        );
      }
      await page.clock.fastForward(5000);
      await done.click();
    }
    await page.getByRole('button', { name: /إعلان الصباح/ }).click();
    await expect(page.getByTestId('morning')).toContainText(`قُتل ${iso(victim)}`);
    await expect(page.getByTestId('morning')).toContainText('مواطن صالح');
    alive.delete(victim);
    await page.getByRole('button', { name: /متابعة/ }).click();

    // Day: everyone in town votes for a mafioso; the mafia votes for a citizen
    await page.getByRole('button', { name: /للتصويت/ }).click();
    const target = byRole('mafia').find((n) => alive.has(n))!;
    const day: Record<string, string> = {};
    for (let i = 0; i < alive.size; i++) {
      const voter = await who(page, list);
      await holdOpen(page);
      const vote =
        roles[voter] === 'mafia' ? byRole('citizen').find((n) => alive.has(n) && n !== voter)! : target;
      day[voter] = vote;
      await pick(page, 'ballot', vote);
      await page.getByRole('button', { name: /تأكيد/ }).click();
    }
    ballots.push(day);
    await expect(page.getByTestId('vote-outcome')).toContainText(target);
    await page.getByRole('button', { name: /متابعة/ }).click();
    await expect(page.getByTestId('vote-out')).toContainText(`${iso(target)} طلع من اللعبة`);
    await expect(page.getByTestId('vote-out')).toContainText('مافيا');
    alive.delete(target);
    await page.getByRole('button', { name: /متابعة/ }).click();
  }

  // Town wins after the third mafioso is voted out
  await expect(page.getByTestId('winner')).toHaveAttribute('data-winner', 'town');
  await expect(page.getByTestId('winner')).toContainText('المدينة فازت');

  // Points (spec table)
  const expected: Record<string, number> = {};
  for (const n of list) {
    const town = roles[n] !== 'mafia';
    let s = (town ? 3 : 0) + (alive.has(n) ? 1 : 0);
    if (town) for (const d of ballots) if (d[n] && roles[d[n]] === 'mafia') s += 1;
    if (n === detective) s += checked.size;
    expected[n] = s;
  }
  expect(expected[detective]).toBe(3 + 1 + 3 + 3);
  for (const n of list) await expect(page.getByTestId(`points-${n}`)).toHaveText(`+${expected[n]}`);

  await page.getByRole('button', { name: 'لوحة النقاط' }).click();
  for (const n of list) await expect(page.getByTestId(`score-${n}`)).toHaveText(String(expected[n]));
});

test('Mafia (human narrator): narrator records the night, doctor saves, town wins', async ({ page }) => {
  test.setTimeout(180_000);
  const list = names(7);
  const narrator = list[6]!;
  const players = list.slice(0, 6);
  await addPlayers(page, list);
  await page.goto('./#/mafia');
  await page.getByRole('radiogroup', { name: 'الراوي' }).getByRole('radio', { name: 'راوٍ إنسان' }).click();
  await expect(page.getByRole('alert')).toHaveText('اختر الراوي');
  await page.getByRole('group', { name: 'اختيار الراوي' }).getByText(narrator, { exact: true }).click();
  await expect(page.getByTestId('mafia-summary')).toHaveText('6 لاعب: 1 مافيا، 1 طبيب، 1 محقق، 3 مواطنين');
  await page.getByRole('radiogroup', { name: 'مؤقت النقاش' }).getByRole('radio', { name: 'بدون' }).click();
  await page.getByRole('button', { name: 'ابدأ اللعبة' }).click();

  const roles = await revealRoles(page, players);
  expect(Object.keys(roles)).not.toContain(narrator);
  const mafia = players.find((n) => roles[n] === 'mafia')!;
  const citizen = players.find((n) => roles[n] === 'citizen')!;
  await page.getByRole('button', { name: /سلّموا الجوال للراوي/ }).click();
  await page.getByRole('button', { name: /أنا الراوي/ }).click();

  // Script: sleep → mafia → doctor → detective → wake
  await expect(page.getByText('الكل يغمّض عيونه')).toBeVisible();
  await page.getByRole('button', { name: /التالي/ }).click();
  await expect(page.getByText('المافيا تفتح عيونها وتختار ضحية')).toBeVisible();
  await expect(page.getByRole('button', { name: /التالي/ })).toBeDisabled();
  await pick(page, 'night-targets', citizen);
  await page.getByRole('button', { name: /التالي/ }).click();
  await pick(page, 'night-targets', citizen); // doctor saves the victim
  await page.getByRole('button', { name: /التالي/ }).click();
  await pick(page, 'night-targets', mafia);
  await expect(page.getByTestId('narrator-check')).toContainText('مافيا');
  await page.getByRole('button', { name: /التالي/ }).click();
  await page.getByRole('button', { name: /إعلان الصباح/ }).click();
  await expect(page.getByTestId('morning')).toContainText('ما حدا مات الليلة');
  await expect(page.getByText('حاولت المافيا القتل بس الطبيب أنقذ الضحية')).toBeVisible();
  await page.getByRole('button', { name: /متابعة/ }).click();

  // Day: narrator counts raised hands
  await page.getByTestId('narrator-board').locator('summary').click();
  await expect(page.getByTestId('narrator-board')).toContainText(mafia);
  await page.getByRole('button', { name: /للتصويت/ }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: `زيد صوت لـ ${mafia}` }).click();
  await page.getByRole('button', { name: /النتيجة/ }).click();
  await page.getByRole('button', { name: /متابعة/ }).click();
  await expect(page.getByTestId('vote-out')).toContainText(mafia);
  await page.getByRole('button', { name: /متابعة/ }).click();
  await expect(page.getByTestId('winner')).toHaveAttribute('data-winner', 'town');
  await expect(page.getByTestId(`points-${narrator}`)).toHaveCount(0); // the narrator does not play
});

test('Mafia resume: reload during a night panel goes back to that player’s handover screen', async ({
  page,
}) => {
  await addPlayers(page, names(5));
  await page.goto('./#/mafia');
  await page.getByRole('button', { name: 'ابدأ اللعبة' }).click();
  await revealRoles(page, names(5));
  await page.getByRole('button', { name: /ابدأ الليل/ }).click();
  const name = await who(page, names(5));
  await holdOpen(page);
  await expect(page.getByTestId('night-panel')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('night-panel')).toHaveCount(0);
  expect(await who(page, names(5))).toBe(name);
});
