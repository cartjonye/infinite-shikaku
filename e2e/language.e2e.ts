import { expect, test, type Page } from '@playwright/test';
import { boot, currentLevel, failOnPageErrors, game, hook, newClassic, passFirstTimeGuides, solveZone, storage } from './game';

failOnPageErrors();

const lang = (page: Page) => page.locator('html').getAttribute('lang');

test.describe('an Indonesian device', () => {
  test.use({ locale: 'id-ID' });

  test('starts in Indonesian, on the menu, the board and the results', async ({ page }) => {
    await boot(page);
    expect(await lang(page)).toBe('id');
    await expect(page.locator('.style-btn[data-style="timeattack"]')).toContainText('Kejar Waktu');
    await newClassic(page, 'easy');
    await expect(page.locator('#help-modal h2')).toHaveText('Cara bermain');
    await passFirstTimeGuides(page);
    await expect(page.locator('#hud-mode')).toHaveText('Klasik Mudah');
    await solveZone(page, await currentLevel(page));
    await expect(page.locator('#solve-card')).toContainText('Selesai dalam');
    await page.locator('#btn-pause').click();
    await expect(page.locator('#stats-grid')).toContainText('Zona selesai');
    await page.locator('#btn-menu').click();
    await page.locator('#btn-back').click();

    await page.locator('.style-btn[data-style="timeattack"]').click();
    await page.locator('#btn-run-start').click();
    await expect.poll(() => hook(page, 'countdown')).toBe(true);
    await game(page, (g) => g.skipCountdown());
    await game(page, (g) => {
      g.run.area = 12345;
      g.fastForward(10 * 60_000);
    });
    await expect(page.locator('#results-score')).toHaveText('12.345 m²');
  });

  test('a picked language wins over the device, survives a reload, and can be undone', async ({ page }) => {
    await boot(page);
    await page.locator('#btn-profile').click();
    const picker = page.locator('#language-picker');
    await expect(picker.locator('option').first()).toHaveText('Bahasa perangkat (Bahasa Indonesia)');
    await picker.selectOption('en');
    await expect(page.locator('#menu-profile h2')).toHaveText('Profile');
    await expect(page.locator('#profile-grid')).toContainText('Area cleared');
    await expect(page.locator('#theme-picker')).toContainText('Countryside');
    await boot(page);
    expect(await lang(page)).toBe('en');
    await page.locator('#btn-profile').click();
    await expect(picker).toHaveValue('en');
    await picker.selectOption('');
    await expect(page.locator('#menu-profile h2')).toHaveText('Profil');
    expect(await storage(page)).not.toHaveProperty(['infinite-shikaku:language']);
  });
});

/** Texts that run out of their button, pill, title or the screen. */
const spilling = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button, .pill, .hm-word, .hm-style, .style-title, .style-name, .mode-tile-name, .mode-tile-hook, .tc-name, .results-score, .stat, h2, #language-picker')]
      .filter((e) => {
        const b = e.getBoundingClientRect();
        return b.width > 0 && (e.scrollWidth > e.clientWidth + 1 || b.left < -0.5 || b.right > innerWidth + 0.5);
      })
      .map((e) => `${e.id || e.className}: ${e.textContent!.trim()}`),
  );

test.describe('Indonesian fits a narrow phone', () => {
  test.use({ locale: 'id-ID', viewport: { width: 320, height: 640 } });
  for (const theme of ['countryside', 'night-windows', 'tetromino'])
    test(`in ${theme}`, async ({ page }) => {
      await boot(page);
      const fits = (where: string) => expect.poll(() => spilling(page), where).toEqual([]);
      await page.locator('#btn-profile').click();
      await page.locator(`#theme-picker .theme-card[data-theme-id="${theme}"]`).click();
      await page.evaluate(() => document.fonts.ready);
      await fits('profile');
      await page.locator('#btn-profile-back').click();
      await fits('menu');
      for (const style of ['infinity', 'timeattack', 'survival']) {
        await page.locator(`.style-btn[data-style="${style}"]`).click();
        await fits(style);
        await page.locator('#btn-back').click();
      }
      await newClassic(page, 'medium');
      await fits('how to play');
      await passFirstTimeGuides(page);
      await currentLevel(page);
      await fits('board');
      await page.locator('#btn-pause').click();
      await fits('pause');
      await page.locator('#btn-menu').click();
      await page.locator('#btn-back').click();
      await page.locator('.style-btn[data-style="survival"]').click();
      await page.locator('#btn-run-start').click();
      await expect.poll(() => hook(page, 'countdown')).toBe(true);
      await game(page, (g) => g.skipCountdown());
      await fits('run');
      await page.locator('#btn-pause').click();
      await fits('run pause');
      await page.locator('#btn-run-surrender').click();
      await fits('question');
      await page.locator('#confirm-ok').click();
      await fits('results');
    });
});

test.describe('a device in a language the game does not have', () => {
  test.use({ locale: 'tlh' });
  test('starts in English', async ({ page }) => {
    await boot(page);
    expect(await lang(page)).toBe('en');
    await expect(page.locator('#btn-profile')).toContainText('Profile');
  });
});
