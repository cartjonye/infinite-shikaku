import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadSoundSettings, saveSoundSettings } from '../src/audio/settings';
import { DEFAULT_TUNE, EFFECTS, THEME_TUNES, TUNES, placeSemitones, tuneFor, type Tune } from '../src/audio/sounds';
import { deleteStatistics, resetProgress } from '../src/profile';
import { allThemes } from '../src/theme';
import { mem } from './helpers';

const KEY = 'infinite-shikaku:sound';

describe('sound settings', () => {
  it('start on, and remember each choice', () => {
    expect(loadSoundSettings()).toEqual({ music: true, effects: true });
    saveSoundSettings({ music: false, effects: true });
    expect(loadSoundSettings()).toEqual({ music: false, effects: true });
  });
  it('fall back to on when the saved value is damaged', () => {
    for (const bad of ['{', 'null', '7', '{"music":"x"}']) {
      mem.set(KEY, bad);
      expect(loadSoundSettings()).toEqual({ music: true, effects: true });
    }
  });
  it('survive Reset progress and Delete statistics', () => {
    saveSoundSettings({ music: false, effects: false });
    resetProgress();
    deleteStatistics();
    expect(loadSoundSettings()).toEqual({ music: false, effects: false });
  });
});

describe('sound list', () => {
  it('every sound has its own file and a sensible volume', () => {
    const all: Tune[] = [...Object.values(EFFECTS), ...Object.values(TUNES)];
    expect(new Set(all.map((s) => s.url)).size).toBe(all.length);
    for (const s of all) {
      expect(existsSync(`.${s.url.split('?')[0]}`), s.url).toBe(true);
      expect(s.volume).toBeGreaterThan(0);
      expect(s.volume).toBeLessThanOrEqual(1);
      if (s.loop) expect(s.loop[1]).toBeGreaterThan(s.loop[0]);
    }
  });
  it('every theme has its music, and an unknown theme gets the default', () => {
    expect(Object.keys(THEME_TUNES).sort()).toEqual(allThemes().map((t) => t.id).sort());
    expect(tuneFor('toybox')).toBe('toybox');
    expect(tuneFor('no-such-theme')).toBe(DEFAULT_TUNE);
  });
  it('the note of a correct rectangle only climbs as the zone fills', () => {
    const notes = Array.from({ length: 21 }, (_, i) => placeSemitones(i / 20));
    expect(notes[0]).toBe(0);
    expect(notes[20]).toBe(16);
    expect(notes).toEqual([...notes].sort((a, b) => a - b));
    expect(placeSemitones(-1)).toBe(0);
    expect(placeSemitones(2)).toBe(16);
  });
});
