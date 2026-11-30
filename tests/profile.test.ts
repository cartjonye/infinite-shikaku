import { describe, expect, it } from 'vitest';
import { freshSave, loadSave, writeSave } from '../src/storage';
import { getRecord, loadPrefs, loadSurvival, newRun, savePrefs, submitRecord, writeSurvival, clearRecords, recordKey } from '../src/runs';
import {
  _resetProfileCache,
  addPlayTime,
  deleteStatistics,
  emptyProfile,
  flushProfile,
  loadProfile,
  recordRunEnd,
  recordSolve,
  resetProgress,
} from '../src/profile';
import { mem } from './helpers';

const PROFILE_KEY = 'infinite-shikaku:profile';
const reload = () => {
  _resetProfileCache();
  return loadProfile();
};

describe('profile: all-time statistics', () => {
  it('starts from the stats already in every save', () => {
    const a = freshSave('classic', { difficulty: 'easy' });
    a.stats = { ...a.stats, zonesSolved: 3, totalSolveMs: 9000, totalPlayMs: 20000, bySize: { 6: { solved: 3, totalMs: 9000, bestMs: 2000 } } };
    const b = freshSave('journey');
    b.stats = {
      ...b.stats,
      zonesSolved: 2,
      totalSolveMs: 50000,
      totalPlayMs: 60000,
      bySize: { 6: { solved: 1, totalMs: 1500, bestMs: 1500 }, 8: { solved: 1, totalMs: 48500, bestMs: 48500 } },
    };
    writeSave(a);
    writeSave(b);
    const p = loadProfile();
    expect(p.zonesSolved).toBe(5);
    expect(p.byStyle.infinity).toBe(5);
    expect(p.area).toBe(4 * 36 + 64);
    expect(p.totalSolveMs).toBe(59000);
    expect(p.totalPlayMs).toBe(80000);
    expect(p.bySize[6]).toEqual({ solved: 4, totalMs: 10500, bestMs: 1500 });
    expect(p.bySize[8]).toEqual({ solved: 1, totalMs: 48500, bestMs: 48500 });
    expect(mem.has(PROFILE_KEY)).toBe(true);
  });

  it('counts solves from every play style, per size, and spots all-time bests', () => {
    expect(recordSolve('infinity', 6, 5000)).toBe(false); // the first one is not a "best yet"
    expect(recordSolve('timeattack', 6, 7000)).toBe(false);
    expect(recordSolve('survival', 6, 3000)).toBe(true);
    recordSolve('survival', 10, 40000);
    recordRunEnd('survival');
    const p = reload();
    expect(p.zonesSolved).toBe(4);
    expect(p.byStyle).toEqual({ infinity: 1, timeattack: 1, survival: 2 });
    expect(p.bySize[6]).toEqual({ solved: 3, totalMs: 15000, bestMs: 3000 });
    expect(p.bySize[10].solved).toBe(1);
    expect(p.area).toBe(3 * 36 + 100);
    expect(p.runs).toEqual({ timeattack: 0, survival: 1 });
  });

  it('rebuilds a profile from another schema', () => {
    const d = freshSave('focused', { size: 10 });
    d.stats.zonesSolved = 2;
    writeSave(d);
    mem.set(PROFILE_KEY, JSON.stringify({ ...emptyProfile(), v: 1, zonesSolved: 99 }));
    const p = loadProfile();
    expect(p.v).toBe('a1');
    expect(p.zonesSolved).toBe(2);
  });

  it('rebuilds an unreadable profile, and fills fields an older one lacks', () => {
    mem.set(PROFILE_KEY, '{nope');
    expect(loadProfile().zonesSolved).toBe(0);
    const { byStyle: _b, runs: _r, bySize: _s, ...partial } = { ...emptyProfile(), zonesSolved: 5 };
    mem.set(PROFILE_KEY, JSON.stringify({ ...partial, byStyle: { survival: 2 } }));
    const p = reload();
    expect(p.zonesSolved).toBe(5);
    expect(p.byStyle).toEqual({ infinity: 0, timeattack: 0, survival: 2 });
    expect(p.runs).toEqual({ timeattack: 0, survival: 0 });
    expect(p.bySize).toEqual({});
    expect(recordSolve('timeattack', 6, 1000)).toBe(false);
  });

  it('counts play time added before a solve with that solve', () => {
    loadProfile();
    addPlayTime(500);
    addPlayTime(-20); // ignored
    recordSolve('infinity', 8, 4000);
    expect(reload().totalPlayMs).toBe(500);
    flushProfile(); // nothing left to write
    expect(reload().totalPlayMs).toBe(500);
  });

  it('writes play time on flush', () => {
    loadProfile();
    addPlayTime(1200);
    addPlayTime(800);
    expect(reload().totalPlayMs).toBe(0);
    addPlayTime(2000);
    flushProfile();
    expect(reload().totalPlayMs).toBe(2000);
  });

  it('survives deleting the save it came from', () => {
    const d = freshSave('mosaic');
    writeSave(d);
    loadProfile();
    recordSolve('infinity', 6, 4000);
    resetProgress();
    expect(loadSave('mosaic')).toBeNull();
    expect(reload().zonesSolved).toBe(1);
  });

  it('delete statistics empties the profile and personal bests, and keeps saves', () => {
    writeSave(freshSave('focused', { size: 12 }));
    const r = newRun('timeattack', 'classic', { difficulty: 'easy' }, 5);
    r.area = 100;
    submitRecord(r);
    recordSolve('infinity', 12, 9000);
    deleteStatistics();
    clearRecords();
    const p = reload();
    expect(p.zonesSolved).toBe(0);
    expect(p.bySize).toEqual({});
    expect(getRecord(recordKey('timeattack', 'classic', { difficulty: 'easy' }, 5))).toBeNull();
    expect(loadSave('focused', { size: 12 })).not.toBeNull();
  });

  it('reset progress deletes every save and Survival run, and keeps statistics, bests and prefs', () => {
    writeSave(freshSave('classic', { difficulty: 'hard' }));
    writeSave(freshSave('focused', { size: 24 }));
    writeSave(freshSave('journey'));
    const run = newRun('survival', 'focused', { size: 8 });
    writeSurvival(freshSave('focused', { size: 8 }), run);
    const ta = newRun('timeattack', 'journey', {}, 2);
    ta.area = 50;
    submitRecord(ta);
    const prefs = loadPrefs();
    prefs.survival.size = 16;
    savePrefs(prefs);
    recordSolve('survival', 8, 6000);

    resetProgress();

    expect(loadSave('classic', { difficulty: 'hard' })).toBeNull();
    expect(loadSave('focused', { size: 24 })).toBeNull();
    expect(loadSave('journey')).toBeNull();
    expect(loadSurvival('focused', { size: 8 })).toBeNull();
    expect(reload().zonesSolved).toBe(1);
    expect(getRecord(recordKey('timeattack', 'journey', {}, 2))).not.toBeNull();
    expect(loadPrefs().survival.size).toBe(16);
  });
});
