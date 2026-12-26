import { expect, test, type Page } from '@playwright/test';
import { boot, currentLevel, drawRect, failOnPageErrors, game, hook, puzzle, solveZone, storage } from './game';

failOnPageErrors();

const SLOT = 'infinite-shikaku:survival:classic-easy';
const RECORD = 'sv:classic-easy';
/** Classic Easy starts on a 6×6: 90 s on the clock. */
const START_MS = 90_000;
/** The first three 6×6 solves pay 30 s, times 0.75 to 1.5 depending on how hard the puzzle is. */
const expectBonuses = (ms: number, solves: number) => {
  expect(ms).toBeGreaterThanOrEqual(solves * 22_000);
  expect(ms).toBeLessThanOrEqual(solves * 45_000);
  // whole seconds
  expect(Math.abs(ms / 1000 - Math.round(ms / 1000))).toBeLessThan(0.001);
};

/** Time left plus time survived: only a bonus may change it, however long the test takes. */
const totalMs = (page: Page) => game(page, (g) => g.run.clockMs + g.run.elapsedMs);
/** m:ss as the game prints a time survived. */
const mmss = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

async function openSurvival(page: Page) {
  await page.locator('.style-btn[data-style="survival"]').click();
  await page.locator('#run-cards .mode-tile[data-mode="classic"]').click();
  await page.locator('#run-diffs .seg-btn[data-diff="easy"]').click();
}

test.beforeEach(async ({ page }) => {
  await boot(page);
  await game(page, (g) => g.dismissCoach());
  await openSurvival(page);
  await expect(page.locator('#sv-saved')).toBeHidden();
  await expect(page.locator('#run-start-time')).toHaveText('01:30');
  await page.locator('#btn-run-start').click();
  await expect.poll(() => hook(page, 'countdown')).toBe(true);
  expect(await game(page, (g) => g.run.clockMs)).toBe(START_MS);
  await game(page, (g) => g.skipCountdown());
});

test('Survival: every solve adds its time bonus to the clock', async ({ page }) => {
  // the pause sheet promises exactly what the solve then pays
  await page.locator('#btn-pause').click();
  const promised = Number(/bonus\s*\+(\d+)s/.exec(await page.locator('#run-pause-stats').innerText())![1]) * 1000;
  await page.locator('#btn-run-resume').click();
  await game(page, (g) => g.skipCountdown());
  await solveZone(page, await currentLevel(page));
  expect(await game(page, (g) => g.run.zones)).toBe(1);
  expect(await totalMs(page)).toBeCloseTo(START_MS + promised, 3);
  expectBonuses(promised, 1);

  await expect.poll(() => hook(page, 'current')).toBe('L2');
  await solveZone(page, await currentLevel(page));
  expect(await game(page, (g) => ({ zones: g.run.zones, area: g.run.area }))).toEqual({ zones: 2, area: 72 });
  expectBonuses((await totalMs(page)) - START_MS, 2);
});

test('Survival: a run in progress resumes after a reload', async ({ page }) => {
  await solveZone(page, 'L1');
  await expect.poll(() => hook(page, 'current')).toBe('L2');
  const { solution } = await puzzle(page, await currentLevel(page));
  await drawRect(page, 'L2', solution.find((q) => q.w * q.h >= 2)!);
  await expect.poll(() => game(page, (g) => g.rects('L2'))).toBe(1);
  const before = await game(page, (g) => ({ seed: g.save.seed, clockMs: g.run.clockMs }));

  await page.reload();
  await boot(page);
  const slot = (await storage(page))[SLOT];
  // saved as the page closed, give or take the moment that took
  expect(slot.run.clockMs).toBeLessThanOrEqual(before.clockMs);
  expect(slot.run.clockMs).toBeGreaterThan(before.clockMs - 2_000);

  await page.locator('.style-btn[data-style="survival"]').click();
  await expect(page.locator('#sv-saved-pills')).toContainText('1 zone');
  await expect(page.locator('#btn-run-start')).toBeHidden();
  await page.locator('#btn-sv-continue').click();

  // the countdown holds the clock exactly where it was saved
  await expect.poll(() => hook(page, 'countdown')).toBe(true);
  expect(await game(page, (g) => g.run)).toEqual(slot.run);
  expect(await game(page, (g) => ({ seed: g.save.seed, solved: g.save.solved, rects: g.rects('L2') }))).toEqual({
    seed: before.seed,
    solved: ['L1'],
    rects: 1,
  });

  // and the run plays on
  await game(page, (g) => g.skipCountdown());
  expect(await currentLevel(page)).toBe('L2');
  await solveZone(page, 'L2');
  expect(await game(page, (g) => g.run.zones)).toBe(2);
  expectBonuses((await totalMs(page)) - START_MS, 2);
});

test('Survival: Surrender ends the run and counts the time survived', async ({ page }) => {
  await solveZone(page, 'L1');
  await expect.poll(() => game(page, (g) => g.run.elapsedMs)).toBeGreaterThan(1_500);
  await expect.poll(async () => (await storage(page))[SLOT]?.run.zones).toBe(1);

  await page.locator('#btn-pause').click();
  await expect(page.locator('#run-pause-modal')).toBeVisible();
  const survivedMs = await game(page, (g) => g.run.elapsedMs); // the pause stops the clock

  // Cancel keeps the run going
  await page.locator('#btn-run-surrender').click();
  await expect(page.locator('#confirm-title')).toHaveText('Surrender?');
  await page.locator('#confirm-cancel').click();
  expect(await hook(page, 'runPhase')).toBe('live');

  await page.locator('#btn-run-surrender').click();
  await page.locator('#confirm-ok').click();
  await expect(page.locator('#results-modal')).toBeVisible();
  expect(await hook(page, 'runPhase')).toBe('over');
  await expect(page.locator('#results-kicker')).toContainText('Surrendered');
  await expect(page.locator('#results-score')).toHaveText(mmss(survivedMs));
  await expect(page.locator('#results-badge')).toBeVisible();

  const stored = await storage(page);
  expect(stored['infinite-shikaku:records'][RECORD]).toMatchObject({ survivedMs: Math.round(survivedMs), zones: 1, area: 36 });
  expect(stored[SLOT]).toBeUndefined();

  // nothing is left to resume, and the best is shown
  await page.reload();
  await boot(page);
  await page.locator('.style-btn[data-style="survival"]').click();
  await expect(page.locator('#sv-saved')).toBeHidden();
  await expect(page.locator('#btn-run-start')).toBeVisible();
  // the record is stored in whole ms, so 1999.6 ms reads 00:02 here
  await expect(page.locator('#run-best')).toContainText(mmss(Math.round(survivedMs)));
});
