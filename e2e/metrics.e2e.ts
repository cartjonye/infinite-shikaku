import { expect, test, type Page } from '@playwright/test';
import { boot, currentLevel, failOnPageErrors, game, hook, newClassic, passFirstTimeGuides, solveZone } from './game';

failOnPageErrors();

/** Label → value of the metric rows in a stats list. */
const metrics = (page: Page, sel: string) =>
  page.evaluate(
    (s) => Object.fromEntries([...document.querySelectorAll(`${s} .stat`)].map((r) => [r.querySelector('.stat-k')!.textContent, r.querySelector('.stat-v')!.textContent])),
    sel,
  );
const text = (page: Page, sel: string) => page.locator(sel).innerText();

test('Focused Time Attack: no repeated size, zone count or time', async ({ page }) => {
  await boot(page);
  await page.locator('.style-btn[data-style="timeattack"]').click();
  await page.locator('#run-cards .mode-tile[data-mode="focused"]').click();
  await page.locator('#run-sizes .seg-btn[data-size="8"]').click();
  await page.locator('#run-minutes .seg-btn[data-minutes="2"]').click();
  await page.locator('#btn-run-start').click();
  await page.locator('#btn-coach-ok').click();
  await expect.poll(() => hook(page, 'countdown')).toBe(true);
  await game(page, (g) => g.skipCountdown());
  await solveZone(page, await currentLevel(page));

  // top bar: the area only; the zone count is the gold counter
  await expect(page.locator('#run-pills')).toHaveText('64 m²');
  await expect(page.locator('#solved-count')).toHaveText('1');
  // Focused: the wordmark names the size, so the zone pills don't
  expect(await text(page, '#zone-label')).not.toContain('8×8');

  await page.keyboard.press('Escape');
  await expect(page.locator('#run-pause-modal')).toBeVisible();
  const m = await metrics(page, '#run-pause-stats');
  // no "Time played" (length minus time left), no one-row table; one solve, so its time once
  expect(Object.keys(m)).toEqual(['Time left', 'Area cleared', 'Zones solved', 'Best solve']);
  expect(await page.locator('#run-pause-sizes table').count()).toBe(0);
  await page.locator('#btn-run-resume').click();
  await expect.poll(() => hook(page, 'countdown')).toBe(true);
  await game(page, (g) => g.skipCountdown());

  await game(page, (g) => g.fastForward(10 * 60_000));
  await expect(page.locator('#results-modal')).toBeVisible();
  const pills = await text(page, '#results-pills');
  expect(pills).toContain('1 zone');
  expect(pills).not.toContain('Biggest');
  // one size: no table repeating the score
  expect(await page.locator('#results-sizes table').count()).toBe(0);
  await expect(page.locator('#results-score')).toHaveText('64 m²');
});

test('Classic Infinity: no "level reached", no repeated option in the mode sheet', async ({ page }) => {
  await boot(page);
  await newClassic(page, 'easy');
  await passFirstTimeGuides(page);
  await solveZone(page, await currentLevel(page));
  await expect.poll(() => hook(page, 'current')).toBe('L2');
  // Classic keeps the size pill: sizes change from level to level
  await expect(page.locator('#zone-label')).toContainText('Level 2');
  await expect(page.locator('#zone-label')).toContainText('6×6');

  await page.keyboard.press('Escape');
  await expect(page.locator('#pause-modal')).toBeVisible();
  const m = await metrics(page, '#stats-grid');
  expect(m['Zones solved']).toBe('1');
  expect(Object.keys(m)).not.toContain('Level reached');
  // one solve so far: no size table, and no best or average (both are "Time solving")
  expect(Object.keys(m)).toEqual(['Zones solved', 'Area cleared', 'Time solving', 'Total play time']);
  expect(await page.locator('#stats-sizes table').count()).toBe(0);

  await page.locator('#btn-menu').click();
  // Back to menu returns to the Infinity screen the game was started from
  await expect(page.locator('#infinity-panel')).toBeVisible();
  await page.locator('#infinity-panel .mode-tile[data-mode="classic"]').click();
  const save = await text(page, '#mode-sheet-save');
  expect(save).toContain('Level 2');
  expect(save).not.toContain('Easy'); // the picker below already shows it
});

test('Focused Infinity: the pause shows best and average instead of a one-row table', async ({ page }) => {
  await boot(page);
  await page.locator('.style-btn[data-style="infinity"]').click();
  await page.locator('#infinity-panel .mode-tile[data-mode="focused"]').click();
  await page.locator('#mode-sheet-option-seg .seg-btn[data-size="8"]').click();
  await page.locator('#btn-mode-new').click();
  await passFirstTimeGuides(page);
  const key = await currentLevel(page);
  await expect(page.locator('#zone-label')).toHaveText(/Level 1/);
  expect(await text(page, '#zone-label')).not.toContain('8×8');
  await solveZone(page, key);
  await expect.poll(() => hook(page, 'current')).toBe('L2');
  await solveZone(page, await currentLevel(page));
  await page.keyboard.press('Escape');
  const m = await metrics(page, '#stats-grid');
  expect(m['Zones solved']).toBe('2');
  expect(Object.keys(m)).toEqual(['Zones solved', 'Area cleared', 'Time solving', 'Total play time', 'Best solve', 'Average solve']);
  expect(await page.locator('#stats-sizes table').count()).toBe(0);
});
