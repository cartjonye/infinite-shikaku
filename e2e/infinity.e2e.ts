import { expect, test } from '@playwright/test';
import { boot, currentLevel, failOnPageErrors, game, hook, newClassic, passFirstTimeGuides, solveZone, storage } from './game';

failOnPageErrors();

test('first launch: menu, guides, solve level 1, and Continue after a reload', async ({ page }) => {
  await boot(page);
  // storage is stamped with the schema and the app version
  const fresh = await storage(page);
  expect(fresh['infinite-shikaku:schema']).toBe('a1');
  expect(fresh['infinite-shikaku:version']).toBe('0.1.0');

  await newClassic(page, 'easy');
  await passFirstTimeGuides(page);
  expect(await currentLevel(page)).toBe('L1');
  expect((await game(page, (g) => g.zoneInfo('L1'))).size).toBe(6);

  await solveZone(page, 'L1');
  // the next level slides in
  await expect.poll(() => hook(page, 'current')).toBe('L2');
  await expect(page.locator('#solved-count')).toHaveText('1');

  // the save reaches storage with the schema and app version
  await expect
    .poll(async () => (await storage(page))['infinite-shikaku:infinity:classic-easy']?.solved)
    .toEqual(['L1']);
  const saved = (await storage(page))['infinite-shikaku:infinity:classic-easy'];
  expect(saved).toMatchObject({ v: 'a1', appVersion: '0.1.0', mode: 'classic', difficulty: 'easy', seenHelp: true });
  expect((await storage(page))['infinite-shikaku:profile']).toMatchObject({ v: 'a1', zonesSolved: 1 });

  await page.reload();
  await boot(page);
  await page.locator('.style-btn[data-style="infinity"]').click();
  await expect(page.locator('#infinity-panel .mode-tile[data-mode="classic"] .saved-dot')).toBeVisible();
  await page.locator('#infinity-panel .mode-tile[data-mode="classic"]').click();
  await expect(page.locator('#mode-sheet-save')).toContainText('Level 2');
  await page.locator('#btn-mode-continue').click();
  await expect.poll(() => hook(page, 'inGame')).toBe(true);
  // guides were seen: straight back to the board, on level 2
  await expect(page.locator('#help-modal')).toBeHidden();
  await expect(page.locator('#coach-modal')).toBeHidden();
  expect(await currentLevel(page)).toBe('L2');
  expect(await game(page, (g) => g.save.solved)).toEqual(['L1']);
});
