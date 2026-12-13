import { expect, test } from '@playwright/test';

test('home renders bilingual title in RTL', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByText('سهرة', { exact: true })).toBeVisible();
  const de = page.getByText('Spieleabend', { exact: true });
  await expect(de).toHaveAttribute('dir', 'ltr');
  await expect(de).toHaveAttribute('lang', 'de');
});

test('manifest is installable (standalone, portrait, icons)', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const manifest = await (await request.get(new URL(href!, page.url()).toString())).json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.orientation).toBe('portrait');
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  const touch = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  expect((await request.get(new URL(touch!, page.url()).toString())).ok()).toBe(true);
});

test('works offline after first load (app, fonts)', async ({ page, context }) => {
  await page.goto('./');
  // First visit: the service worker installs (precaching everything) and activates.
  // With registerType 'prompt' it does not claim this page, so reload to come under its control.
  const state = await page.evaluate(async () => {
    const sw = (await navigator.serviceWorker.ready).active!;
    if (sw.state !== 'activated') {
      await new Promise<void>((r) =>
        sw.addEventListener('statechange', () => sw.state === 'activated' && r()),
      );
    }
    return sw.state;
  });
  expect(state).toBe('activated');
  await page.reload();
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Spieleabend', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  // IndexedDB-backed screens work offline too.
  await page.goto('./#/players');
  await expect(page.getByLabel('اسم اللاعب')).toBeVisible();

  // Fonts came from the precache, not the network.
  const fontsOk = await page.evaluate(async () => {
    await document.fonts.ready;
    return document.fonts.check('16px "Noto Sans Arabic"', 'سهرة') && document.fonts.check('16px Inter', 'Ä');
  });
  expect(fontsOk).toBe(true);
});

test('no requests leave the origin', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.hostname !== 'localhost') external.push(r.url());
  });
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  expect(external).toEqual([]);
});
