import { expect, test } from '@playwright/test';
import { boot, currentLevel, failOnPageErrors, game, hook, solveZone, storage } from './game';

failOnPageErrors();

test('Time Attack: a run counts area, ends on time and keeps the best', async ({ page }) => {
  await boot(page);
  await page.locator('.style-btn[data-style="timeattack"]').click();
  await page.locator('#run-cards .mode-tile[data-mode="classic"]').click();
  await page.locator('#run-diffs .seg-btn[data-diff="easy"]').click();
  await page.locator('#run-minutes .seg-btn[data-minutes="2"]').click();
  await page.locator('#btn-run-start').click();

  // first time: the controls card, then the countdown
  await expect(page.locator('#coach-modal')).toBeVisible();
  await page.locator('#btn-coach-ok').click();
  await expect.poll(() => hook(page, 'countdown')).toBe(true);
  expect(await game(page, (g) => g.run.clockMs)).toBe(120_000);
  await game(page, (g) => g.skipCountdown());

  const key = await currentLevel(page);
  await solveZone(page, key);
  await expect.poll(() => game(page, (g) => g.run.zones)).toBe(1);
  expect(await game(page, (g) => g.run.area)).toBe(36);

  await game(page, (g) => g.fastForward(10 * 60_000));
  await expect.poll(() => hook(page, 'runPhase')).toBe('over');
  await expect(page.locator('#results-modal')).toBeVisible();
  await expect(page.locator('#results-badge')).toBeVisible();
  await expect.poll(async () => (await storage(page))['infinite-shikaku:records']?.['ta:classic-easy:2']).toMatchObject({ area: 36, zones: 1 });
  // Time Attack is never saved as a game
  expect(Object.keys(await storage(page)).filter((k) => k.includes(':infinity:') || k.includes(':survival:'))).toEqual([]);

  await page.locator('#btn-results-menu').click();
  await expect(page.locator('#menu')).toBeVisible();
});

test('Seeded: codes are checked as you type, and seeded games are never saved', async ({ page }) => {
  await boot(page);
  await page.locator('#btn-seeded').click();
  const input = page.locator('#seed-input');
  const play = page.locator('#btn-seed-play');

  await input.fill('not a seed');
  await expect(play).toBeDisabled();
  await expect(page.locator('#seed-preview')).toContainText('Not a valid seed');

  await input.fill('6FC08_ABC'); // an old numeric-schema code still plays, with a note
  await expect(play).toBeEnabled();
  await expect(page.locator('#seed-preview')).toContainText('From another version');

  await input.fill('a1fc08_abc');
  await expect(play).toBeEnabled();
  await expect(page.locator('#seed-preview')).not.toContainText('From another version');
  await play.click();
  await expect.poll(() => hook(page, 'inGame')).toBe(true);
  expect(await game(page, (g) => ({ mode: g.save.mode, size: g.save.size, seed: g.save.seed }))).toEqual({
    mode: 'focused',
    size: 8,
    seed: parseInt('ABC', 36),
  });

  // the controls card shows once, even here
  await expect(page.locator('#coach-modal')).toBeVisible();
  await page.locator('#btn-coach-ok').click();
  const key = await currentLevel(page);
  await solveZone(page, key);
  await page.waitForTimeout(1500); // longer than the save debounce
  const keys = Object.keys(await storage(page));
  expect(keys.filter((k) => k.includes(':infinity:'))).toEqual([]);
  expect((await storage(page))['infinite-shikaku:profile']?.zonesSolved ?? 0).toBe(0);
});
