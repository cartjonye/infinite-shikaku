/** Shared steps for the browser tests. The game exposes window.__shikaku (src/main.ts). */
import { expect, test, type Page } from '@playwright/test';

type Rect = { r: number; c: number; w: number; h: number };
type Clue = { r: number; c: number; v: number };

/** Fail the test on any uncaught page error or console error. */
export function failOnPageErrors() {
  const errors: string[] = [];
  test.beforeEach(({ page }) => {
    errors.length = 0;
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
    });
  });
  test.afterEach(() => expect(errors, 'errors in the page').toEqual([]));
}

/** Run fn(window.__shikaku) in the page. fn must not use variables from the test (it is sent as source). */
export const game = <T>(page: Page, fn: (g: any) => T) =>
  page.evaluate(`(${fn.toString()})(window.__shikaku)`) as Promise<Awaited<T>>;
export const hook = <T>(page: Page, fn: string) => page.evaluate(`window.__shikaku.${fn}`) as Promise<T>;

/** localStorage as an object, values parsed where they are JSON. */
export async function storage(page: Page): Promise<Record<string, any>> {
  return page.evaluate(() => {
    const out: Record<string, unknown> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      const v = localStorage.getItem(k)!;
      try {
        out[k] = JSON.parse(v);
      } catch {
        out[k] = v;
      }
    }
    return out;
  });
}

/** Open the game fresh and wait for the menu, skipping the welcome screen a new player gets. */
export async function boot(page: Page, { skipSetup = true } = {}) {
  await page.goto('./');
  await expect(page.locator('#menu')).toBeVisible();
  await expect(page.locator('#boot')).toHaveCount(0);
  if (skipSetup && (await page.locator('#menu-setup').isVisible())) await page.locator('#btn-setup-skip').click();
  await expect.poll(() => hook(page, 'inGame')).toBe(false);
}

/** How to play, then Controls: what a first-time player sees before playing. */
export async function passFirstTimeGuides(page: Page) {
  await expect(page.locator('#help-modal')).toBeVisible();
  await page.locator('#help-modal [data-close]').click();
  await expect(page.locator('#coach-modal')).toBeVisible();
  await page.locator('#btn-coach-ok').click();
  await expect(page.locator('#coach-modal')).toBeHidden();
}

/** Infinity → Classic → a difficulty → New (or Start). */
export async function newClassic(page: Page, difficulty = 'easy') {
  await page.locator('.style-btn[data-style="infinity"]').click();
  await page.locator('#infinity-panel .mode-tile[data-mode="classic"]').click();
  await expect(page.locator('#mode-sheet')).toBeVisible();
  await page.locator(`#mode-sheet-option-seg .seg-btn[data-diff="${difficulty}"]`).click();
  await page.locator('#btn-mode-new').click();
  await expect.poll(() => hook(page, 'inGame')).toBe(true);
}

/** The Singles level on screen, once its puzzle is ready and the camera has settled. */
export async function currentLevel(page: Page): Promise<string> {
  await expect.poll(() => game(page, (g) => g.current && g.ready(g.current) && g.idle())).toBe(true);
  return (await hook<string>(page, 'current'))!;
}

export async function puzzle(page: Page, key: string) {
  return page.evaluate((k) => {
    const g = (window as any).__shikaku;
    return { info: g.zoneInfo(k), clues: g.clues(k) as Clue[], solution: g.solution(k) as Rect[] };
  }, key);
}

/** Screen position of the centre of a zone cell. */
async function cellPoint(page: Page, key: string, r: number, c: number) {
  return page.evaluate(
    ([k, r, c]) => {
      const g = (window as any).__shikaku;
      const z = g.zoneInfo(k);
      return g.toScreen(z.x0 + c + 0.5, z.y0 + r + 0.5) as [number, number];
    },
    [key, r, c] as const,
  );
}

/** Drag from one corner cell of the rectangle to the other, like a player would. */
export async function drawRect(page: Page, key: string, q: Rect) {
  const [x0, y0] = await cellPoint(page, key, q.r, q.c);
  const [x1, y1] = await cellPoint(page, key, q.r + q.h - 1, q.c + q.w - 1);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move(x1, y1, { steps: 6 });
  await page.mouse.up();
}

/** A quick click on a cell (a tap: removes a rectangle on a number, or fills a 1). */
export async function tapCell(page: Page, key: string, r: number, c: number) {
  const [x, y] = await cellPoint(page, key, r, c);
  await page.mouse.click(x, y);
}

/** Draw every rectangle of the zone's solution. */
export async function solveZone(page: Page, key: string) {
  const { solution } = await puzzle(page, key);
  for (const q of solution) {
    if (q.w * q.h === 1) await tapCell(page, key, q.r, q.c);
    else await drawRect(page, key, q);
  }
  await expect.poll(() => game(page, (g) => g.save.solved as string[])).toContain(key);
}
