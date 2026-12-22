import { expect, test, type Page } from '@playwright/test';
import { boot, drawRect, failOnPageErrors, game, hook, passFirstTimeGuides, puzzle, solveZone, storage } from './game';

failOnPageErrors();

/** The zone under the centre of the screen, once the camera has settled and its puzzle is ready. */
async function centredZone(page: Page): Promise<string> {
  await expect.poll(() => game(page, (g) => g.idle() && g.ready(g.zoneAt(Math.floor(g.cam.x), Math.floor(g.cam.y)).key))).toBe(true);
  return game(page, (g) => g.zoneAt(Math.floor(g.cam.x), Math.floor(g.cam.y)).key as string);
}

const openZones = (page: Page) => game(page, (g) => g.openZones() as string[]);

/** Press the in-game Continue button: it glides to the nearest open zone. Fit it, as zones can be bigger than the view. */
async function continueToNext(page: Page): Promise<string> {
  await expect(page.locator('#continue')).toBeVisible();
  await page.locator('#continue').click();
  await expect(page.locator('#continue')).toBeHidden();
  await centredZone(page);
  await page.locator('#btn-fit').click();
  return centredZone(page);
}

for (const mode of ['journey', 'mosaic'] as const) {
  test(`${mode}: solving unlocks zones, Continue moves on, and progress survives a reload`, async ({ page }) => {
    const tile = page.locator(`#infinity-panel .mode-tile[data-mode="${mode}"]`);
    await boot(page);
    await page.locator('.style-btn[data-style="infinity"]').click();
    await tile.click();
    await expect(page.locator('#mode-continue-row')).toBeHidden();
    await page.locator('#btn-mode-new').click();
    await expect.poll(() => hook(page, 'inGame')).toBe(true);
    await passFirstTimeGuides(page);

    // only the start is open
    const origin = await centredZone(page);
    expect(origin).toBe(await hook(page, 'origin'));
    expect(await openZones(page)).toEqual([origin]);

    await solveZone(page, origin);
    const opened = await openZones(page);
    expect(opened.length).toBeGreaterThan(0);
    expect(opened).not.toContain(origin);
    await expect(page.locator('#solved-count')).toHaveText('1');

    // Continue goes to a zone that was locked until now, and it can be played
    const second = await continueToNext(page);
    expect(opened).toContain(second);
    await solveZone(page, second);
    await expect(page.locator('#solved-count')).toHaveText('2');

    // leave a third zone half done
    const third = await continueToNext(page);
    const { solution } = await puzzle(page, third);
    await drawRect(page, third, solution.find((q) => q.w * q.h >= 2)!);
    await expect.poll(() => game(page, (g) => g.timerRunning())).toBe(third);
    const progress = () =>
      game(page, (g) => ({ seed: g.save.seed, solved: g.save.solved, rects: g.save.rects, open: g.openZones().sort() }));
    const before = await progress();
    expect(before.solved).toEqual([origin, second]);
    expect(before.rects[third]).toHaveLength(1);

    await page.reload();
    await boot(page);
    expect((await storage(page))[`infinite-shikaku:infinity:${mode}`]).toMatchObject({ mode, solved: [origin, second] });
    await page.locator('.style-btn[data-style="infinity"]').click();
    await expect(tile.locator('.saved-dot')).toBeVisible();
    await tile.click();
    await expect(page.locator('#mode-sheet-save')).toContainText('2 solved');
    await page.locator('#btn-mode-continue').click();
    await expect.poll(() => hook(page, 'inGame')).toBe(true);

    // guides were seen; the same world, the same view, counted back in because a zone was started
    await expect(page.locator('#help-modal')).toBeHidden();
    await expect.poll(() => hook(page, 'countdown')).toBe(true);
    await game(page, (g) => g.skipCountdown());
    expect(await progress()).toEqual(before);
    expect(await centredZone(page)).toBe(third);

    // the half-done zone can be finished
    await solveZone(page, third);
    await expect(page.locator('#solved-count')).toHaveText('3');
  });
}
