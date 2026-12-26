import { expect, test } from '@playwright/test';
import { boot, currentLevel, drawRect, failOnPageErrors, game, hook, solveZone, storage, tapCell } from './game';

failOnPageErrors();

const FIRST_RUN = 'infinite-shikaku:first-run';

test('a new player picks a look, learns the rules and starts level 1 with no more dialogs', async ({ page }) => {
  await boot(page, { skipSetup: false });
  await expect(page.locator('#menu-setup')).toBeVisible();
  await page.locator('#setup-themes [data-theme-id="toybox"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'toybox');

  await page.locator('#btn-setup-learn').click();
  const text = page.locator('#lesson-text');
  await expect(text).toContainText('This 4 needs a rectangle of 4 squares');
  await expect(page.locator('#lesson-hint')).toBeVisible();

  // each kind of mistake says what was wrong, and places nothing
  const rects = () => game(page, (g) => g.rects(g.origin) as number);
  await tapCell(page, 'L1', 0, 0);
  await expect(text).toContainText('Press and drag');
  await drawRect(page, 'L1', { r: 0, c: 0, w: 2, h: 1 });
  await expect(text).toHaveText('That has 2 squares, but the number is 4.');
  await drawRect(page, 'L1', { r: 0, c: 0, w: 4, h: 1 });
  await expect(text).toContainText('covers 2 numbers');
  await drawRect(page, 'L1', { r: 4, c: 1, w: 2, h: 1 });
  await expect(text).toContainText('needs a number inside');
  expect(await rects()).toBe(0);

  await drawRect(page, 'L1', { r: 0, c: 0, w: 2, h: 2 });
  await expect(text).toContainText('exactly one number');

  // right size, wrong place: tapping the number takes it back
  await drawRect(page, 'L1', { r: 1, c: 3, w: 1, h: 2 });
  await expect(text).toContainText('Tap the 2 to remove it');
  await page.waitForTimeout(350); // past the tap guard after a gesture
  await tapCell(page, 'L1', 2, 3);
  await expect.poll(rects).toBe(1);
  await expect(text).toContainText('exactly one number');

  await solveZone(page, 'L1');
  await expect(text).toContainText('You solved it');
  // the lesson leaves no save and no statistics
  const stored = await storage(page);
  expect(stored[FIRST_RUN]).toBe('learned');
  expect(Object.keys(stored).filter((k) => k.includes(':infinity:'))).toEqual([]);
  expect(stored['infinite-shikaku:profile']?.zonesSolved ?? 0).toBe(0);

  await page.locator('#btn-lesson-play').click();
  await expect.poll(() => hook(page, 'inGame')).toBe(true);
  await expect(page.locator('#hud-mode')).toContainText('Classic Easy');
  await expect(page.locator('#help-modal')).toBeHidden();
  await expect(page.locator('#coach-modal')).toBeHidden();
  await solveZone(page, await currentLevel(page));

  // the next visit goes straight to the menu
  await page.reload();
  await expect(page.locator('#btn-resume-last')).toBeVisible();
  await expect(page.locator('#menu-setup')).toBeHidden();
});

test('skipping goes to the menu for good, and the tutorial stays in Profile', async ({ page }) => {
  await boot(page);
  await expect(page.locator('#menu-home')).toBeVisible();
  await page.reload();
  await expect(page.locator('#menu-home')).toBeVisible();

  await page.locator('#btn-profile').click();
  await page.locator('#btn-replay-lesson').click();
  await expect(page.locator('#lesson-text')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu-home')).toBeVisible();
  expect((await storage(page))[FIRST_RUN]).toBe('skipped');
});

test('someone who has played before never sees the welcome screen', async ({ page }) => {
  await boot(page);
  await page.evaluate((k) => {
    localStorage.removeItem(k); // as for a player from before the welcome screen existed
    const p = JSON.parse(localStorage.getItem('infinite-shikaku:profile')!);
    localStorage.setItem('infinite-shikaku:profile', JSON.stringify({ ...p, zonesSolved: 3 }));
  }, FIRST_RUN);
  await page.reload();
  await expect(page.locator('#menu-home')).toBeVisible();
  await expect(page.locator('#menu-setup')).toBeHidden();
});

for (const [name, viewport] of Object.entries({ small: { width: 320, height: 568 }, phone: { width: 390, height: 844 }, sideways: { width: 740, height: 360 } })) {
  test(`the lesson board and its card never overlap (${name})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await boot(page, { skipSetup: false });
    for (const id of ['night-windows', 'toybox', 'countryside']) {
      await page.locator(`#setup-themes [data-theme-id="${id}"]`).click();
      await page.waitForTimeout(300); // its fonts arrive
      expect(await page.locator('#menu').evaluate((m) => m.scrollWidth - m.clientWidth), `${id}: nothing sticks out sideways`).toBe(0);
      expect(await page.locator('.setup-card').evaluate((m) => m.scrollWidth - m.clientWidth)).toBe(0);
    }
    await page.locator('#btn-setup-learn').click();
    await expect(page.locator('#lesson-text')).toBeVisible();
    const card = (await page.locator('#lesson-card').boundingBox())!;
    const [x0, y0, x1, y1] = await game(page, (g) => {
      const z = g.zoneInfo(g.origin);
      return [...g.toScreen(z.x0, z.y0), ...g.toScreen(z.x0 + z.size, z.y0 + z.size)] as number[];
    });
    expect(x0).toBeGreaterThanOrEqual(0);
    expect(y0).toBeGreaterThanOrEqual(0);
    expect(y1 <= card.y || x1 <= card.x).toBe(true);
    expect(card.y + card.height).toBeLessThanOrEqual(viewport.height);
    expect((x1 - x0) / 5).toBeGreaterThan(32); // squares big enough for a finger
  });
}

test.describe('an Indonesian phone, as narrow as they come', () => {
  test.use({ locale: 'id-ID', viewport: { width: 320, height: 568 } });
  test('welcomes in Indonesian, switches language on the spot, and every line fits the card', async ({ page }) => {
    await boot(page, { skipSetup: false });
    await expect(page.locator('.setup-card h2')).toHaveText('Selamat datang');
    await page.locator('#setup-language').selectOption('en');
    await expect(page.locator('.setup-card h2')).toHaveText('Welcome');
    await expect(page.locator('#setup-themes')).toContainText('Countryside');
    await page.locator('#setup-language').selectOption('');
    await expect(page.locator('#btn-setup-learn')).toHaveText('Belajar bermain');

    await page.locator('#btn-setup-learn').click();
    const text = page.locator('#lesson-text');
    // the board is placed once, so the card must hold its longest line without growing
    const height = async () => (await page.locator('#lesson-card').boundingBox())!.height;
    const h = await height();
    await expect(text).toContainText('Angka 4 ini');
    await drawRect(page, 'L1', { r: 0, c: 0, w: 2, h: 2 });
    await drawRect(page, 'L1', { r: 1, c: 3, w: 1, h: 2 });
    await expect(text).toContainText('Ketuk angka 2');
    expect(await height()).toBe(h);
    await page.waitForTimeout(350);
    await tapCell(page, 'L1', 2, 3);
    await solveZone(page, 'L1');
    await expect(page.locator('#btn-lesson-play')).toHaveText('Mulai bermain');
    expect(await height()).toBe(h);
  });
});
