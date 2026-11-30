import { describe, expect, it, vi } from 'vitest';
import { DIFFICULTIES, FOCUSED_SIZES, createJourneyLayout, type ModeId } from '../src/layouts';
import { World } from '../src/world';
import {
  SCHEMA,
  clearSave,
  freshSave,
  loadSave,
  parseSeedCode,
  placedArea,
  savedOptions,
  seedCode,
  summarize,
  writeSave,
} from '../src/storage';
import { mem } from './helpers';


describe('one save per difficulty and grid size', () => {
  it('keeps Classic Easy and Classic Hard apart', () => {
    const easy = freshSave('classic', { difficulty: 'easy' });
    const hard = freshSave('classic', { difficulty: 'hard' });
    easy.stats.zonesSolved = 3;
    hard.stats.zonesSolved = 7;
    writeSave(easy);
    writeSave(hard);
    expect(loadSave('classic', { difficulty: 'easy' })!.stats.zonesSolved).toBe(3);
    expect(loadSave('classic', { difficulty: 'hard' })!.stats.zonesSolved).toBe(7);
    expect(loadSave('classic', { difficulty: 'medium' })).toBeNull();
    expect(mem.has('infinite-shikaku:infinity:classic-easy')).toBe(true);
    expect(mem.has('infinite-shikaku:infinity:classic-hard')).toBe(true);
  });

  it('keeps every Focused size apart and lists what is saved, newest first', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    writeSave(freshSave('focused', { size: 6 }));
    vi.setSystemTime(2_000_000);
    writeSave(freshSave('focused', { size: 12 }));
    vi.setSystemTime(1_500_000);
    writeSave(freshSave('focused', { size: 20 }));
    expect(savedOptions('focused').map((x) => x.opts)).toEqual([{ size: 12 }, { size: 20 }, { size: 6 }]);
    expect(summarize('focused', { size: 12 })!.lastPlayed).toBe(2_000_000);
    clearSave('focused', { size: 20 });
    expect(savedOptions('focused').map((x) => x.opts)).toEqual([{ size: 12 }, { size: 6 }]);
    expect(summarize('focused', { size: 12 })!.size).toBe(12);
    expect(savedOptions('classic')).toEqual([]);
  });

  it('deleting one option leaves the others', () => {
    writeSave(freshSave('classic', { difficulty: 'easy' }));
    writeSave(freshSave('classic', { difficulty: 'expert' }));
    clearSave('classic', { difficulty: 'easy' });
    expect(loadSave('classic', { difficulty: 'easy' })).toBeNull();
    expect(loadSave('classic', { difficulty: 'expert' })).not.toBeNull();
  });

  it('World modes still have a single save each', () => {
    writeSave(freshSave('journey'));
    expect(loadSave('journey')).not.toBeNull();
    expect(savedOptions('journey').map((x) => x.opts)).toEqual([{}]);
    expect(mem.has('infinite-shikaku:infinity:journey')).toBe(true);
  });
});

describe('seed codes', () => {
  const save = (mode: ModeId, o: { difficulty?: any; size?: number } = {}, seed = 123456789) => ({ ...freshSave(mode, o), seed });

  it('reads at a glance before the underscore', () => {
    expect(seedCode(save('classic', { difficulty: 'hard' }))).toBe(`${SCHEMA}CLHA_21I3V9`);
    expect(seedCode(save('classic', { difficulty: 'easy' }))).toMatch(new RegExp(`^${SCHEMA}CLEA_`));
    expect(seedCode(save('classic', { difficulty: 'medium' }))).toMatch(/^a1CLME_/);
    expect(seedCode(save('classic', { difficulty: 'expert' }))).toMatch(/^a1CLEX_/);
    expect(seedCode(save('focused', { size: 6 }))).toMatch(/^a1FC06_/);
    expect(seedCode(save('focused', { size: 24 }))).toMatch(/^a1FC24_/);
    expect(seedCode(save('journey'))).toMatch(/^a1JO00_/);
    expect(seedCode(save('mosaic'))).toMatch(/^a1MO00_/);
  });

  it('round-trips every mode and option, including extreme seeds', () => {
    const cases: [ModeId, object][] = [
      ...DIFFICULTIES.map((difficulty) => ['classic', { difficulty }] as [ModeId, object]),
      ...FOCUSED_SIZES.map((size) => ['focused', { size }] as [ModeId, object]),
      ['journey', {}],
      ['mosaic', {}],
    ];
    for (const [mode, opts] of cases)
      for (const seed of [0, 1, 123456789, 0xffffffff]) {
        const code = seedCode(save(mode, opts, seed));
        expect(parseSeedCode(code)).toEqual({ version: SCHEMA, mode, opts, seed });
        expect(parseSeedCode(code.toLowerCase())).toEqual({ version: SCHEMA, mode, opts, seed });
      }
  });

  it('reads codes from other schemas, including the old numeric ones', () => {
    expect(SCHEMA).toBe('a1');
    expect(parseSeedCode('6CLHA_21I3V9')).toEqual({ version: '6', mode: 'classic', opts: { difficulty: 'hard' }, seed: 123456789 });
    expect(parseSeedCode('A2MO00_1')).toEqual({ version: 'a2', mode: 'mosaic', opts: {}, seed: 1 });
    expect(parseSeedCode('  a1fc12_zz  ')).toEqual({ version: 'a1', mode: 'focused', opts: { size: 12 }, seed: 35 * 36 + 35 });
  });

  it('rejects malformed codes', () => {
    for (const bad of [
      '',
      'CLHA_123',
      'a1XXHA_1',
      'a1CLZZ_1',
      'a1FC07_1',
      'a1JO12_1',
      'a1CLHA-1',
      'a1CLHA_',
      '12345CLHA_1',
      'a1234CLHA_1',
      'aaCLHA_1',
      'a1CLHA_ZZZZZZZZ',
      'a1CLHA_1Z141Z4', // 2^32: one past the largest seed
    ])
      expect(parseSeedCode(bad)).toBeNull();
    expect(parseSeedCode('a1CLHA_1Z141Z3')!.seed).toBe(0xffffffff);
  });
});

describe('area credit for placed cells', () => {
  it('is 0 for a fresh save and sums every rectangle on unsolved zones', () => {
    const d = freshSave('journey');
    expect(placedArea(d)).toBe(0);
    d.rects = {
      a: [{ c: 0, r: 0, w: 2, h: 3 }, { c: 2, r: 0, w: 1, h: 1 }],
      b: [{ c: 0, r: 0, w: 4, h: 2 }],
    };
    expect(placedArea(d)).toBe(6 + 1 + 8);
  });

  it('a solved zone hands its area to the solved total, never counted twice', () => {
    const L = createJourneyLayout();
    const d = freshSave('journey');
    const w = new World(L, d);
    const z = L.origin;
    d.rects[z.key] = [{ c: 0, r: 0, w: 3, h: 2 }];
    expect(placedArea(d)).toBe(6);
    w.markSolved(z);
    expect(placedArea(d)).toBe(0);
  });
});
