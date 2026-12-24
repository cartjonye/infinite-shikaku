import { expect, test, type Page } from '@playwright/test';
import { boot, currentLevel, failOnPageErrors, game, hook, newClassic, passFirstTimeGuides, solveZone, storage } from './game';

failOnPageErrors();

const openProfile = async (page: Page) => {
  await page.locator('#btn-profile').click();
  await expect(page.locator('#theme-picker .theme-card')).toHaveCount(9);
};
const pick = (page: Page, id: string) => page.locator(`#theme-picker .theme-card[data-theme-id="${id}"]`);
/** The board canvas pixel at (2, 2), read from the canvas itself (the menu blurs it with CSS). */
const boardPixel = (page: Page) =>
  page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('#board')!;
    return [...c.getContext('2d')!.getImageData(2, 2, 1, 1).data.slice(0, 3)];
  });

test('picking a theme restyles everything at once and survives a reload', async ({ page }) => {
  await boot(page);
  await openProfile(page);
  await expect(pick(page, 'countryside')).toHaveAttribute('aria-checked', 'true');
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('countryside');

  await pick(page, 'paper').click();
  await expect(pick(page, 'paper')).toHaveAttribute('aria-checked', 'true');
  await expect(pick(page, 'countryside')).toHaveAttribute('aria-checked', 'false');
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('paper');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(244, 239, 230)');
  expect(await page.evaluate(() => document.querySelector('meta[name="theme-color"]')!.getAttribute('content'))).toBe('#f4efe6');
  // the board behind the menu repaints in Paper's colours (the corner is ground or fog)
  const paperSurfaces = ['239,232,220', '233,225,211', '227,218,203']; // board bg, fog, fogNear
  await expect.poll(async () => paperSurfaces.includes((await boardPixel(page)).join(','))).toBe(true);
  expect((await storage(page))['infinite-shikaku:theme']).toBe('paper');

  await page.reload();
  // the loading screen already had Paper's colours, before any game code ran
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--boot-bg').trim())).toBe('#f4efe6');
  await boot(page);
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('paper');
  await openProfile(page);
  await expect(pick(page, 'paper')).toHaveAttribute('aria-checked', 'true');

  // a radio group: arrow keys move the choice
  await pick(page, 'paper').focus();
  await page.keyboard.press('ArrowRight');
  await expect(pick(page, 'neon')).toHaveAttribute('aria-checked', 'true');
  await expect(pick(page, 'neon')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(pick(page, 'classic')).toHaveAttribute('aria-checked', 'true');
  await pick(page, 'countryside').click();
  await page.keyboard.press('ArrowLeft'); // wraps round to the last
  await expect(pick(page, 'high-contrast')).toHaveAttribute('aria-checked', 'true');

  expect((await storage(page))['infinite-shikaku:theme']).toBe('high-contrast');
});

for (const id of ['neon', 'tetromino']) {
  test(`a level plays in ${id} (${id === 'neon' ? 'glowing' : 'bevelled'} pieces)`, async ({ page }) => {
    await boot(page);
    await openProfile(page);
    await pick(page, id).click();
    await page.locator('#btn-profile-back').click();
    await newClassic(page, 'easy');
    await passFirstTimeGuides(page);
    const key = await currentLevel(page);
    await solveZone(page, key);
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(id);
  });
}

test('the brand follows the theme: logo, tab icon and the next loading screen', async ({ page }) => {
  await boot(page);
  await openProfile(page);
  const rx = () => page.evaluate(() => [...new Set([...document.querySelectorAll('#menu-logo rect')].map((r) => r.getAttribute('rx')))]);
  await pick(page, 'classic').click();
  expect(await rx()).toEqual(['2', '2.5']); // Classic: rounded
  await pick(page, 'tetromino').click();
  expect(await rx()).toEqual(['0']); // square blocks, at once
  expect(await page.evaluate(() => document.documentElement.dataset.pieceStyle)).toBe('bevel');
  const icon = await page.evaluate(() => decodeURIComponent(document.querySelector('link[rel="icon"]')!.getAttribute('href')!));
  expect(icon).toContain('data:image/svg+xml');
  expect(icon).toContain('fill="#0e0f1a"');

  // hold the next launch on its loading screen by delaying the game script
  await page.route('**/assets/main-*.js', async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.reload();
  await page.waitForSelector('#boot .boot-art svg');
  const loading = await page.evaluate(() => ({
    rx: [...new Set([...document.querySelectorAll('#boot .boot-art rect')].map((r) => r.getAttribute('rx')))],
    art1: getComputedStyle(document.documentElement).getPropertyValue('--art-1').trim(),
    bg: getComputedStyle(document.getElementById('boot')!).backgroundColor,
  }));
  expect(loading).toEqual({ rx: ['0'], art1: '#3fb6ff', bg: 'rgb(14, 15, 26)' });
  await boot(page);
});

for (const [id, size] of [['countryside', '36 m²'], ['toybox', '36 cubes'], ['night-windows', '36 rooms']]) {
  test(`${id}: pictures on every screen, the solved board celebrates, and a tap moves on`, async ({ page }) => {
    await boot(page);
    await openProfile(page);
    await pick(page, id).click();
    await page.locator('#btn-profile-back').click();
    await expect(page.locator('#menu-scene svg')).toBeVisible();
    await expect(page.locator('#btn-resume-last')).toBeHidden(); // nothing to continue yet

    await newClassic(page, 'easy');
    await passFirstTimeGuides(page);
    await solveZone(page, await currentLevel(page));
    await expect(page.locator('#solve-card')).toHaveClass(/show/);
    await expect(page.locator('#solve-card')).toContainText(`${size} cleared`);
    expect(await hook(page, 'current')).toBe('L1');
    await page.mouse.click(20, 400); // skip the rest of the celebration
    await expect.poll(() => hook(page, 'current')).toBe('L2');
    await expect(page.locator('#solve-card')).not.toHaveClass(/show/);

    await page.locator('#btn-pause').click();
    await expect(page.locator('#pause-modal .scene-banner svg')).toBeVisible();
    await page.locator('#btn-menu').click();
    await page.locator('#btn-back').click();
    // Continue on the main menu goes straight back to the level
    await expect(page.locator('#btn-resume-last')).toContainText('level 2');
    await page.locator('#btn-resume-last').click();
    await expect.poll(() => hook(page, 'inGame')).toBe(true);
    expect(await currentLevel(page)).toBe('L2');
  });
}

test('the profile area switches unit as soon as a theme is picked', async ({ page }) => {
  await boot(page);
  await openProfile(page);
  await expect(page.locator('#profile-grid')).toContainText('0 m²');
  await pick(page, 'night-windows').click();
  await expect(page.locator('#profile-grid')).toContainText('0 rooms');
  await expect(pick(page, 'night-windows')).toBeFocused();
});

test('plain themes keep the quick pace and show no pictures', async ({ page }) => {
  await boot(page);
  await openProfile(page);
  await pick(page, 'classic').click();
  await page.locator('#btn-profile-back').click();
  await expect(page.locator('#menu-scene')).toBeHidden();
  await newClassic(page, 'easy');
  await passFirstTimeGuides(page);
  await solveZone(page, await currentLevel(page));
  await expect(page.locator('#solve-card')).toBeHidden();
  await expect.poll(() => hook(page, 'current')).toBe('L2');
});

/** Every fitted text on screen fits its box (src/fit.ts); returns the ones that do not. */
const overflowing = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.hm-word, .hm-style, .menu-title, .style-title, .style-name, .mode-tile-name, .tc-name, .results-score')]
      .filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 0.5)
      .map((e) => `${e.className}: ${e.textContent} (${e.scrollWidth} > ${e.clientWidth})`),
  );

test('a five-figure Time Attack score fits a narrow phone in Tetromino', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await boot(page);
  await openProfile(page);
  await pick(page, 'tetromino').click();
  await page.locator('#btn-profile-back').click();
  await page.locator('.style-btn[data-style="timeattack"]').click();
  await page.locator('#btn-run-start').click();
  await page.locator('#btn-coach-ok').click();
  await expect.poll(() => hook(page, 'countdown')).toBe(true);
  await game(page, (g) => g.skipCountdown());
  await game(page, (g) => {
    g.run.area = 12345;
    g.fastForward(10 * 60_000);
  });
  await expect(page.locator('#results-score')).toHaveText('12,345 blocks');
  await expect.poll(() => overflowing(page)).toEqual([]);
});

test.describe('text fits in the widest theme font (Tetromino)', () => {
  for (const width of [412, 320]) {
    test(`at ${width} px wide`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await boot(page);
      await openProfile(page);
      await pick(page, 'tetromino').click();
      // fitting runs on the next frame, and again when a font arrives
      await expect.poll(() => overflowing(page)).toEqual([]);
      await page.locator('#btn-profile-back').click();
      await expect.poll(() => overflowing(page)).toEqual([]);

      // the case from the bug report: Classic Medium in the HUD
      await newClassic(page, 'medium');
      await passFirstTimeGuides(page);
      await currentLevel(page);
      await expect.poll(() => overflowing(page)).toEqual([]);
      const box = (sel: string) => page.locator(sel).boundingBox();
      const [word, timer, actions] = [await box('.hm-word'), await box('#timer'), await box('.actions')];
      if (width > 340) {
        // one row: wordmark, timer and buttons side by side, never overlapping
        expect(word!.x + word!.width).toBeLessThanOrEqual(timer!.x);
        expect(timer!.x + timer!.width).toBeLessThanOrEqual(actions!.x);
      } else {
        // very narrow: the timer moves to a second row, below the wordmark and buttons
        expect(timer!.y).toBeGreaterThanOrEqual(Math.max(word!.y + word!.height, actions!.y + actions!.height) - 1);
      }
    });
  }
});
