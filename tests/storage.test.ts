import { describe, expect, it } from 'vitest';
import { createClassicLayout, createJourneyLayout } from '../src/layouts';
import { loadProfile } from '../src/profile';
import { World } from '../src/world';
import {
  SCHEMA,
  emptyStats,
  freshSave,
  loadSave,
  modeVariant,
  placedArea,
  sanitize,
  saveOptions,
  summarize,
  writeSave,
} from '../src/storage';
import { mem } from './helpers';

const KEY = 'infinite-shikaku:infinity:journey';

describe('sanitize: corrupt or foreign data in a save', () => {
  const L = createJourneyLayout();
  const a = L.origin.key;
  const b = L.zoneAtCell(7, 0).key;
  const c = L.zoneAtCell(0, 7).key;
  const rect = { r: 0, c: 0, w: 1, h: 1 };

  it('drops keys that are not zones of this layout', () => {
    const d = freshSave('journey');
    d.solved = [a, 'nonsense', '6@1,1', 'L3'];
    d.rects = { [b]: [rect], 'bogus': [rect], '6@1,1': [rect] };
    d.timers = { [b]: 100, 'bogus': 5 };
    d.opened = [c, 'bogus'];
    d.active = 'bogus';
    sanitize(d, L);
    expect(d.solved).toEqual([a]);
    expect(Object.keys(d.rects)).toEqual([b]);
    expect(Object.keys(d.timers)).toEqual([b]);
    expect(d.opened).toEqual([c]);
    expect(d.active).toBeNull();
  });

  it('clears drawings, timers, opened marks and the active zone of solved zones', () => {
    const d = freshSave('journey');
    d.solved = [a, b];
    d.rects = { [a]: [rect], [c]: [rect] };
    d.timers = { [b]: 100, [c]: 50 };
    d.opened = [b, c];
    d.active = b;
    d.custom = { [a]: [rect], [c]: [rect] };
    sanitize(d, L);
    expect(d.rects).toEqual({ [c]: [rect] });
    expect(d.timers).toEqual({ [c]: 50 });
    expect(d.opened).toEqual([c]);
    expect(d.active).toBeNull();
    // a custom tiling only means something for a solved zone
    expect(d.custom).toEqual({ [a]: [rect] });
  });

  it('keeps a valid active zone', () => {
    const d = freshSave('journey');
    d.active = c;
    expect(sanitize(d, L).active).toBe(c);
  });

  it('understands Singles level keys', () => {
    const S = createClassicLayout('easy');
    const d = freshSave('classic', { difficulty: 'easy' });
    d.solved = ['L1', 'L2', a];
    expect(sanitize(d, S).solved).toEqual(['L1', 'L2']);
  });
});

describe('loading saves', () => {
  it('round-trips a save', () => {
    const d = freshSave('journey');
    d.solved = ['6@0,0'];
    d.stats.zonesSolved = 1;
    expect(writeSave(d)).toBe(true);
    const back = loadSave('journey')!;
    expect(back.solved).toEqual(['6@0,0']);
    expect(back.seed).toBe(d.seed);
    expect(back.v).toBe(SCHEMA);
  });

  it('returns null for missing, unreadable or invalid data', () => {
    expect(loadSave('journey')).toBeNull();
    for (const raw of [
      '{not json',
      'null',
      '42',
      '"a string"',
      JSON.stringify({ ...freshSave('journey'), v: 6 }),
      JSON.stringify({ ...freshSave('journey'), v: 'a0' }),
      JSON.stringify({ ...freshSave('journey'), seed: 'x' }),
      JSON.stringify({ ...freshSave('journey'), solved: {} }),
      JSON.stringify({ ...freshSave('journey'), rects: undefined }),
      JSON.stringify({ ...freshSave('journey'), stats: undefined }),
      JSON.stringify(freshSave('mosaic')), // another mode under this key
    ]) {
      mem.set(KEY, raw);
      expect(loadSave('journey'), raw).toBeNull();
    }
  });

  it('only loads a save under the key of its own option', () => {
    // a Classic Hard save copied under the Easy key must not load as Easy
    mem.set('infinite-shikaku:infinity:classic-easy', JSON.stringify(freshSave('classic', { difficulty: 'hard' })));
    expect(loadSave('classic', { difficulty: 'easy' })).toBeNull();
    mem.set('infinite-shikaku:infinity:focused-8', JSON.stringify({ ...freshSave('focused', { size: 8 }), size: undefined }));
    expect(loadSave('focused', { size: 8 })).toBeNull();
  });

  it('fills fields that a save is missing', () => {
    const d: any = freshSave('journey');
    delete d.opened;
    delete d.custom;
    delete d.seenSizes;
    d.stats = { zonesSolved: 4 };
    mem.set(KEY, JSON.stringify(d));
    const back = loadSave('journey')!;
    expect(back.opened).toEqual([]);
    expect(back.custom).toEqual({});
    expect(back.seenSizes).toEqual([6]);
    expect(back.stats).toEqual({ ...emptyStats(), zonesSolved: 4 });
    expect(summarize('journey')!.zonesSolved).toBe(4);
  });

  it('never crashes on damaged fields: rejects the save or repairs it', () => {
    const L = createJourneyLayout();
    const base = freshSave('journey');
    const damaged: [string, unknown][] = [
      ['rects', null],
      ['rects', []],
      ['timers', null],
      ['stats', null],
      ['stats', { bySize: null }],
      ['custom', null],
      ['custom', 'x'],
      ['opened', null],
      ['opened', 'x'],
      ['opened', [1, null, '6@0,0']],
      ['solved', ['6@0,0', 7, null]],
      ['active', 12],
      ['cam', 'x'],
      ['seenSizes', null],
      ['rects', { '6@0,0': null, '6@6,0': 'x', '6@0,6': [{ r: 0, c: 0, w: 2, h: 1 }] }],
      ['timers', { '6@0,0': 'soon', '6@6,0': null }],
    ];
    for (const [field, value] of damaged) {
      mem.set(KEY, JSON.stringify({ ...base, [field]: value }));
      const what = `${field} = ${JSON.stringify(value)}`;
      expect(() => {
        const d = loadSave('journey');
        if (!d) return;
        const w = new World(L, sanitize(d, L));
        w.openZones();
        w.rects(L.origin.key).forEach((q) => q.w);
        placedArea(d);
        writeSave(d);
        summarize('journey');
        loadProfile();
      }, what).not.toThrow();
    }
  });

  it('refuses to write a save that cannot be serialised', () => {
    const d: any = freshSave('journey');
    d.loop = d;
    expect(writeSave(d)).toBe(false);
    expect(mem.has(KEY)).toBe(false);
  });
});

describe('mode options', () => {
  it('names each save after its mode and option, with defaults', () => {
    expect(modeVariant('classic')).toBe('classic-easy');
    expect(modeVariant('classic', { difficulty: 'expert' })).toBe('classic-expert');
    expect(modeVariant('focused')).toBe('focused-8');
    expect(modeVariant('focused', { size: 24 })).toBe('focused-24');
    expect(modeVariant('mosaic', { size: 12, difficulty: 'hard' })).toBe('mosaic');
    expect(saveOptions({ mode: 'journey', size: 10 })).toEqual({});
    expect(saveOptions({ mode: 'focused' })).toEqual({ size: 8 });
  });

  it('gives each fresh save a 32-bit seed and only its own option', () => {
    for (let i = 0; i < 50; i++) {
      const d = freshSave('focused', { size: 12 });
      expect(Number.isInteger(d.seed) && d.seed >= 0 && d.seed <= 0xffffffff).toBe(true);
    }
    expect(freshSave('classic', { size: 12 }).size).toBeUndefined();
    expect(freshSave('journey', { difficulty: 'hard' }).difficulty).toBeUndefined();
  });
});
