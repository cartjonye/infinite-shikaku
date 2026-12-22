import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  SURVIVAL_BONUS_S,
  clearSurvival,
  creditSolve,
  getRecord,
  isBetter,
  loadPrefs,
  loadRecords,
  loadSurvival,
  newRun,
  recordKey,
  submitRecord,
  SURVIVAL_START_S,
  survivalBonusMs,
  survivalStep,
  writeSurvival,
} from '../src/runs';
import { CHALLENGE_RANGE } from '../src/rating';
import { freshSave } from '../src/storage';
import { mem } from './helpers';


describe('runs', () => {
  it('survival bonus matrix: 9 sizes x 25 steps, agreed endpoints, monotonic', () => {
    const sizes = [6, 8, 10, 12, 15, 16, 18, 20, 24];
    expect(Object.keys(SURVIVAL_BONUS_S).map(Number)).toEqual(sizes);
    for (const n of sizes) expect(SURVIVAL_BONUS_S[n].length).toBe(25);
    expect(SURVIVAL_BONUS_S[6][0]).toBe(30);
    expect(SURVIVAL_BONUS_S[6][24]).toBe(6);
    expect(SURVIVAL_BONUS_S[24][0]).toBe(240);
    expect(SURVIVAL_BONUS_S[24][24]).toBe(120);
    for (const n of sizes)
      for (let k = 1; k < 25; k++) expect(SURVIVAL_BONUS_S[n][k]).toBeLessThanOrEqual(SURVIVAL_BONUS_S[n][k - 1]);
    for (let k = 0; k < 25; k++)
      for (let i = 1; i < sizes.length; i++)
        expect(SURVIVAL_BONUS_S[sizes[i]][k]).toBeGreaterThan(SURVIVAL_BONUS_S[sizes[i - 1]][k]);
  });

  it('looks bonuses up by step: 3 zones per step, last column from zone 73', () => {
    expect([1, 2, 3, 4, 6, 7, 72, 73, 500].map(survivalStep)).toEqual([0, 0, 0, 1, 1, 2, 23, 24, 24]);
    expect(survivalBonusMs(6, 1)).toBe(30_000);
    expect(survivalBonusMs(6, 4)).toBe(29_000);
    expect(survivalBonusMs(24, 1)).toBe(240_000);
    expect(survivalBonusMs(24, 500)).toBe(120_000);
    expect(survivalBonusMs(12, 7)).toBe(79_000);
  });

  it('pays harder puzzles more, within 0.75x to 1.5x, in whole seconds', () => {
    const { usual } = CHALLENGE_RANGE[10];
    expect(survivalBonusMs(10, 1, usual)).toBe(66_000);
    expect(survivalBonusMs(10, 1, usual * 1.25)).toBe(83_000);
    expect(survivalBonusMs(10, 1, 1)).toBe(50_000);
    expect(survivalBonusMs(10, 1, 100)).toBe(99_000);
    const r = newRun('survival', 'focused', { size: 10 });
    expect(creditSolve(r, 10, undefined, 100)).toBe(99_000);
  });

  it('starts Survival at 3x the first grid\'s first bonus', () => {
    for (const [n, s] of Object.entries(SURVIVAL_START_S)) expect(s).toBe(3 * SURVIVAL_BONUS_S[Number(n)][0]);
    expect(newRun('survival', 'journey').clockMs).toBe(90_000);
    expect(newRun('survival', 'mosaic').clockMs).toBe(90_000);
    expect(newRun('survival', 'classic', { difficulty: 'easy' }).clockMs).toBe(90_000);
    expect(newRun('survival', 'focused', { size: 24 }).clockMs).toBe(720_000);
    expect(newRun('survival', 'focused', { size: 12 }).clockMs).toBe(252_000);
    expect(newRun('survival', 'classic', { difficulty: 'medium' }).clockMs).toBe(135_000);
    expect(newRun('survival', 'classic', { difficulty: 'expert' }).clockMs).toBe(252_000);
    expect(recordKey('survival', 'classic', { difficulty: 'hard' })).toBe('sv:classic-hard');
  });

  it('starts runs with the right clocks and credits solves', () => {
    const ta = newRun('timeattack', 'mosaic', {}, 2);
    expect(ta.clockMs).toBe(120_000);
    expect(creditSolve(ta, 8)).toBe(0);
    expect(ta.area).toBe(64);
    const sv = newRun('survival', 'focused', { size: 10 });
    expect(sv.clockMs).toBe(198_000);
    expect(creditSolve(sv, 10)).toBe(66_000);
    expect(sv.clockMs).toBe(264_000);
    expect(sv.bySize).toEqual({ 10: 1 });
  });

  it('keeps solve times per grid size for the run', () => {
    const r = newRun('survival', 'focused', { size: 8 });
    creditSolve(r, 8, 12_000);
    creditSolve(r, 8, 9_000);
    creditSolve(r, 8); // no time known: counted, not timed
    expect(r.bySize).toEqual({ 8: 3 });
    expect(r.times).toEqual({ 8: { solved: 2, totalMs: 21_000, bestMs: 9_000 } });
    // a Survival run saved before times existed
    const old = newRun('survival', 'classic', { difficulty: 'easy' });
    delete old.times;
    creditSolve(old, 6, 5_000);
    expect(old.times).toEqual({ 6: { solved: 1, totalMs: 5_000, bestMs: 5_000 } });
  });

  it('builds stable record keys', () => {
    expect(recordKey('timeattack', 'mosaic', {}, 5)).toBe('ta:mosaic:5');
    expect(recordKey('timeattack', 'focused', { size: 12 }, 2)).toBe('ta:focused-12:2');
    expect(recordKey('survival', 'journey')).toBe('sv:journey');
    expect(recordKey('survival', 'classic', { difficulty: 'expert' })).toBe('sv:classic-expert');
  });

  it('ranks Time Attack by area then zones, Survival by time then area', () => {
    const r = (area: number, zones: number, survivedMs?: number) => ({ area, zones, survivedMs, date: 0 });
    expect(isBetter('timeattack', r(100, 2), r(90, 5))).toBe(true);
    expect(isBetter('timeattack', r(100, 2), r(100, 3))).toBe(false);
    expect(isBetter('survival', r(10, 1, 60_000), r(999, 9, 59_000))).toBe(true);
    expect(isBetter('survival', r(10, 1, 60_000), r(11, 1, 60_000))).toBe(false);
  });

  it('keeps only better runs as personal bests', () => {
    const a = newRun('timeattack', 'mosaic', {}, 5);
    creditSolve(a, 12);
    expect(submitRecord(a)).toBe(true);
    const worse = newRun('timeattack', 'mosaic', {}, 5);
    creditSolve(worse, 6);
    expect(submitRecord(worse)).toBe(false);
    expect(getRecord('ta:mosaic:5')!.area).toBe(144);
    // other lengths are separate
    expect(submitRecord(worse)).toBe(false);
    const other = newRun('timeattack', 'mosaic', {}, 2);
    creditSolve(other, 6);
    expect(submitRecord(other)).toBe(true);
  });

  it('ignores a Survival slot that is over, from another mode, or damaged', () => {
    const key = 'infinite-shikaku:survival:focused-8';
    const run = newRun('survival', 'focused', { size: 8 });
    const save = freshSave('focused', { size: 8 });
    const put = (v: unknown) => mem.set(key, typeof v === 'string' ? v : JSON.stringify(v));
    const cases: unknown[] = [
      '{broken',
      null,
      { save },
      { run },
      { run: { ...run, clockMs: 0 }, save },
      { run: { ...run, clockMs: 'lots' }, save },
      { run: { ...run, area: null }, save },
      { run: { ...run, style: 'timeattack' }, save },
      { run: { ...run, mode: 'mosaic' }, save },
      { run, save: { ...save, v: 6 } },
      { run, save: { ...save, rects: null } },
      { run, save: freshSave('focused', { size: 10 }) },
    ];
    for (const c of cases) {
      put(c);
      expect(loadSurvival('focused', { size: 8 }), JSON.stringify(c)).toBeNull();
    }
    put({ run: { ...run, bySize: null }, save: { ...save, opened: null } });
    const ok = loadSurvival('focused', { size: 8 })!;
    expect(ok.run.bySize).toEqual({});
    expect(ok.save.opened).toEqual([]);
  });

  it('merges partial or unreadable prefs with the defaults', () => {
    const base = { mode: 'classic', difficulty: 'easy', size: 8, minutes: 5 };
    expect(loadPrefs()).toEqual({ timeattack: base, survival: base });
    mem.set('infinite-shikaku:prefs', '{nope');
    expect(loadPrefs()).toEqual({ timeattack: base, survival: base });
    mem.set('infinite-shikaku:prefs', JSON.stringify({ survival: { mode: 'journey' } }));
    expect(loadPrefs()).toEqual({ timeattack: base, survival: { ...base, mode: 'journey' } });
  });

  it('treats unreadable records as no records, and a first run with nothing done as no best', () => {
    mem.set('infinite-shikaku:records', '{nope');
    expect(loadRecords()).toEqual({});
    expect(getRecord('ta:mosaic:5')).toBeNull();
    expect(submitRecord(newRun('timeattack', 'mosaic', {}, 5))).toBe(false);
    const r = newRun('timeattack', 'mosaic', {}, 5);
    creditSolve(r, 6);
    expect(submitRecord(r)).toBe(true);
    expect(isBetter('survival', { area: 0, zones: 0, survivedMs: 1, date: 0 }, null)).toBe(true);
  });

  it('saves and clears a Survival run per world', () => {
    const run = newRun('survival', 'focused', { size: 8 });
    const save = freshSave('focused', { size: 8 });
    writeSurvival(save, run);
    expect(loadSurvival('focused', { size: 8 })!.run.clockMs).toBe(135_000);
    expect(loadSurvival('focused', { size: 10 })).toBeNull();
    expect(loadSurvival('mosaic')).toBeNull();
    clearSurvival('focused', { size: 8 });
    expect(loadSurvival('focused', { size: 8 })).toBeNull();
  });
});

describe('storage schema and versions', () => {
  it('wipes every key from an older schema exactly once and records the app version', async () => {
    mem.set('infinite-shikaku:schema', '6');
    mem.set('infinite-shikaku:infinity:classic-easy', '{"v":6}');
    mem.set('infinite-shikaku:records', '{}');
    mem.set('infinite-shikaku:profile', '{"v":1}');
    mem.set('someone-else', 'keep');
    const { ensureSchema, storedVersions, SCHEMA, APP_VERSION } = await import('../src/storage');
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    expect(SCHEMA).toBe('a2');
    expect(APP_VERSION).toBe(pkg.version);
    expect(APP_VERSION).toBe('0.1.0');
    expect(ensureSchema()).toBe(true);
    expect([...mem.keys()].sort()).toEqual(['infinite-shikaku:schema', 'infinite-shikaku:version', 'someone-else']);
    expect(storedVersions()).toEqual({ schema: 'a2', app: '0.1.0' });
    mem.set('infinite-shikaku:infinity:mosaic', '{}');
    expect(ensureSchema()).toBe(false);
    expect(mem.has('infinite-shikaku:infinity:mosaic')).toBe(true);
    // a newer app on the same schema keeps the data and updates the version
    mem.set('infinite-shikaku:version', '0.0.9');
    expect(ensureSchema()).toBe(false);
    expect(mem.get('infinite-shikaku:version')).toBe('0.1.0');
    expect(mem.has('infinite-shikaku:infinity:mosaic')).toBe(true);
  });

  it('stamps saves with the schema and the app version that wrote them', async () => {
    const { freshSave, writeSave, loadSave } = await import('../src/storage');
    const d = freshSave('journey');
    expect(d.v).toBe('a2');
    d.appVersion = '0.0.1';
    writeSave(d);
    expect(JSON.parse(mem.get('infinite-shikaku:infinity:journey')!)).toMatchObject({ v: 'a2', appVersion: '0.1.0' });
    // a save from the numeric schema era is not loaded
    mem.set('infinite-shikaku:infinity:journey', JSON.stringify({ ...d, v: 6 }));
    expect(loadSave('journey')).toBeNull();
  });
});
