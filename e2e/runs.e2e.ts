import { expect, test, type Page } from '@playwright/test';
import { boot, currentLevel, drawRect, failOnPageErrors, game, hook, puzzle, solveZone, storage, tapCell } from './game';

failOnPageErrors();

/**
 * Solve a Singles level and measure, inside the page, the time from the solve to the
 * next level becoming current (frame-accurate, unaffected by test polling).
 */
async function msUntilNextLevel(page: Page, key: string): Promise<number> {
  const { solution } = await puzzle(page, key);
  const place = async (q: (typeof solution)[number]) => (q.w * q.h === 1 ? tapCell(page, key, q.r, q.c) : drawRect(page, key, q));
  for (const q of solution.slice(0, -1)) await place(q);
  await page.evaluate((k) => {
    const g = (window as any).__shikaku;
    (window as any).__next = new Promise<number>((resolve) => {
      let solvedAt = 0;
      const tick = () => {
        if (!solvedAt && g.save.solved.includes(k)) solvedAt = performance.now();
        if (solvedAt && g.current !== k) return resolve(performance.now() - solvedAt);
        requestAnimationFrame(tick);
      };
      tick();
    });
  }, key);
  await place(solution[solution.length - 1]);
  return page.evaluate(() => (window as any).__next as Promise<number>);
}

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
  // the next level arrives four times faster than in Infinity (150 ms pause instead of 600 ms)
  expect(await msUntilNextLevel(page, key)).toBeLessThan(450);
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

test('Run bonus: floats above the board, but beneath the pause sheet', async ({ page }) => {
  await boot(page);
  await page.locator('.style-btn[data-style="timeattack"]').click();
  await page.locator('#run-cards .mode-tile[data-mode="classic"]').click();
  await page.locator('#run-diffs .seg-btn[data-diff="easy"]').click();
  await page.locator('#btn-run-start').click();
  await page.locator('#btn-coach-ok').click();
  await expect.poll(() => hook(page, 'countdown')).toBe(true);
  await game(page, (g) => g.skipCountdown());
  const key = await currentLevel(page);

  // The bonus lives for 1.4 s, so pause and measure inside the page as soon as it appears.
  await page.evaluate(() => {
    (window as any).__layers = new Promise((resolve) => {
      new MutationObserver((_, observer) => {
        const bonus = document.querySelector<HTMLElement>('.float-bonus');
        if (!bonus) return;
        observer.disconnect();
        bonus.style.pointerEvents = 'auto'; // it ignores the pointer, which would hide it from hit testing
        const topmost = () => {
          const b = bonus.getBoundingClientRect();
          const el = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
          return el === bonus ? 'bonus' : el?.closest('.modal')?.id;
        };
        requestAnimationFrame(() => {
          const playing = topmost();
          document.querySelector<HTMLElement>('#btn-pause')!.click();
          resolve({ playing, paused: topmost(), bonusStillShown: bonus.isConnected });
        });
      }).observe(document.body, { childList: true });
    });
  });
  await solveZone(page, key);

  expect(await page.evaluate(() => (window as any).__layers)).toEqual({
    playing: 'bonus',
    paused: 'run-pause-modal',
    bonusStillShown: true,
  });
  await expect(page.locator('#run-pause-modal')).toBeVisible();
});
