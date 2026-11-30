import { expect, test } from '@playwright/test';
import { boot, currentLevel, drawRect, failOnPageErrors, game, newClassic, passFirstTimeGuides, puzzle, tapCell } from './game';

failOnPageErrors();

test.beforeEach(async ({ page }) => {
  await boot(page);
  await newClassic(page, 'medium');
  await passFirstTimeGuides(page);
});

test('wrong drags flash and place nothing; taps remove with Undo', async ({ page }) => {
  const key = await currentLevel(page);
  const { info, solution } = await puzzle(page, key);
  const q = solution.find((s) => s.w * s.h >= 2)!;
  const rects = () => game(page, (g) => g.rects(g.current) as number);

  // one cell bigger than the right answer: wrong area
  const wrong = q.c + q.w < info.size ? { ...q, w: q.w + 1 } : q.r + q.h < info.size ? { ...q, h: q.h + 1 } : { ...q, c: q.c - 1, w: q.w + 1 };
  await drawRect(page, key, wrong);
  await expect.poll(() => game(page, (g) => g.failed)).toMatchObject({ zone: key, ...wrong });
  expect(await rects()).toBe(0);
  // even a wrong attempt starts the zone's clock
  expect(await game(page, (g) => g.save.timers)).toHaveProperty(key);

  // the right drag places it and clears the flash
  await drawRect(page, key, q);
  await expect.poll(rects).toBe(1);
  expect(await game(page, (g) => g.failed)).toBeNull();

  // tapping its number removes it, Undo brings it back
  const { clues } = await puzzle(page, key);
  const clue = clues.find((k) => k.r >= q.r && k.r < q.r + q.h && k.c >= q.c && k.c < q.c + q.w)!;
  await page.waitForTimeout(350); // past the tap guard after a gesture
  await tapCell(page, key, clue.r, clue.c);
  await expect.poll(rects).toBe(0);
  await expect(page.locator('#toast')).toContainText('Rectangle removed');
  await page.locator('#toast').getByText('Undo').click();
  await expect.poll(rects).toBe(1);
});

test('Esc pauses the zone clock; Back to menu leaves the game', async ({ page }) => {
  const key = await currentLevel(page);
  const { solution } = await puzzle(page, key);
  await drawRect(page, key, solution.find((s) => s.w * s.h >= 2)!);
  await expect.poll(() => game(page, (g) => g.timerRunning())).toBe(key);

  await page.keyboard.press('Escape');
  await expect(page.locator('#pause-modal')).toBeVisible();
  await expect(page.locator('#stats-grid')).not.toBeEmpty();
  expect(await game(page, (g) => g.timerRunning())).toBeNull();
  const t0 = await game(page, (g) => g.save.timers[g.current]);
  await page.waitForTimeout(700);
  expect(await game(page, (g) => g.save.timers[g.current])).toBe(t0);

  await page.locator('#btn-menu').click();
  await expect(page.locator('#menu')).toBeVisible();
  await expect.poll(() => game(page, (g) => g.inGame)).toBe(false);
});
