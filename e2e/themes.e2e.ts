import { expect, test, type Page } from '@playwright/test';
import { boot, currentLevel, failOnPageErrors, newClassic, passFirstTimeGuides, solveZone, storage } from './game';

failOnPageErrors();

const openProfile = async (page: Page) => {
  await page.locator('#btn-profile').click();
  await expect(page.locator('#theme-picker .theme-card')).toHaveCount(6);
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
  await expect(pick(page, 'classic')).toHaveAttribute('aria-checked', 'true');
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('classic');

  await pick(page, 'paper').click();
  await expect(pick(page, 'paper')).toHaveAttribute('aria-checked', 'true');
  await expect(pick(page, 'classic')).toHaveAttribute('aria-checked', 'false');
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
