import { expect, test, type Page } from '@playwright/test';
import { boot, currentLevel, drawRect, failOnPageErrors, hook, newClassic, passFirstTimeGuides, puzzle, solveZone, storage } from './game';

failOnPageErrors();

const audio = (page: Page) => hook<{ context: string | null; effects: number; last: string | null; tune: string | null }>(page, 'audio');
const last = async (page: Page) => (await audio(page)).last;
const requests = (page: Page) => {
  const urls: string[] = [];
  page.on('request', (r) => /\.(wav|mp3)$/.test(r.url()) && urls.push(r.url()));
  return urls;
};

test('silent until the first tap, then music by theme and effects by action', async ({ page }) => {
  await boot(page); // past the welcome screen, which takes a tap
  const files = requests(page);
  await boot(page);
  expect((await audio(page)).context).toBeNull();
  expect(files).toEqual([]);

  await page.locator('#btn-profile').click();
  await expect.poll(() => audio(page)).toMatchObject({ context: 'running', effects: 12, tune: 'meadow' });
  await page.locator('[data-theme-id="toybox"]').click();
  await expect.poll(async () => (await audio(page)).tune).toBe('toybox');
  await page.locator('#btn-profile-back').click();
  await expect.poll(() => last(page)).toBe('click');

  await newClassic(page);
  await passFirstTimeGuides(page);
  const key = await currentLevel(page);
  const { solution, clues } = await puzzle(page, key);
  const q = solution.find((s) => s.w * s.h > 1)!;
  await drawRect(page, key, q);
  await expect.poll(() => last(page)).toBe('place');
  // over two numbers: does not fit
  const [a, b] = clues;
  await drawRect(page, key, { r: Math.min(a.r, b.r), c: Math.min(a.c, b.c), h: Math.abs(a.r - b.r) + 1, w: Math.abs(a.c - b.c) + 1 });
  await expect.poll(() => last(page)).toBe('wrong');
  await solveZone(page, key);
  await expect.poll(() => last(page)).toBe('solve');
});

test('music and effects switch off separately, in a game too, and stay off after a reload', async ({ page }) => {
  await boot(page);
  await newClassic(page);
  await passFirstTimeGuides(page);
  await expect.poll(async () => (await audio(page)).tune).toBe('meadow');

  await page.locator('#btn-pause').click();
  const music = page.locator('#pause-modal [data-sound="music"]');
  const effects = page.locator('#pause-modal [data-sound="effects"]');
  await music.click();
  await expect(music).toHaveAttribute('aria-checked', 'false');
  await expect(effects).toHaveAttribute('aria-checked', 'true');
  expect((await audio(page)).tune).toBeNull();
  await effects.click();
  expect((await storage(page))['infinite-shikaku:sound']).toEqual({ music: false, effects: false });

  const files = requests(page);
  await page.reload();
  await boot(page);
  await page.locator('#btn-profile').click();
  await expect(page.locator('#menu-profile [data-sound="music"]')).toHaveAttribute('aria-checked', 'false');
  expect((await audio(page)).context).toBeNull();
  expect(files).toEqual([]);

  // the switches follow the language
  await page.locator('#language-picker').selectOption('id');
  await expect(page.locator('#menu-profile [data-sound="music"]')).toHaveText('Musik');

  // back on without another reload
  await page.locator('#menu-profile [data-sound="music"]').click();
  await page.locator('#btn-profile-back').click();
  await expect.poll(async () => (await audio(page)).tune).toBe('meadow');
  expect((await audio(page)).effects).toBe(0);
});

test('a run counts down, ticks its last seconds and ends with a sound', async ({ page }) => {
  await boot(page);
  await page.locator('.style-btn[data-style="timeattack"]').click();
  await expect.poll(async () => (await audio(page)).effects).toBe(12);
  await page.locator('#btn-run-start').click();
  await page.locator('#btn-coach-ok').click();
  await expect.poll(() => last(page)).toBe('count');
  await expect.poll(() => last(page)).toBe('go');
  await expect.poll(() => hook(page, 'countdown')).toBe(false);
  const left = await hook<number>(page, 'run.clockMs');
  await hook(page, `fastForward(${left - 3500})`);
  await expect.poll(() => last(page)).toBe('low');
  await expect(page.locator('#results-modal')).toBeVisible();
  await expect.poll(() => last(page)).toMatch(/^(end|best)$/);
});
