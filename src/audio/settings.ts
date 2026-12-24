/** The player's sound choices, saved on the device (kept by Reset progress and Delete statistics). */
import { KEY_PREFIX, kv } from '../kv';

export interface SoundSettings {
  music: boolean;
  effects: boolean;
}
const SOUND_KEY = `${KEY_PREFIX}sound`;

/** Both on unless the player turned one off. */
export function loadSoundSettings(): SoundSettings {
  try {
    const s = JSON.parse(kv.get(SOUND_KEY) ?? 'null');
    return { music: s?.music !== false, effects: s?.effects !== false };
  } catch {
    return { music: true, effects: true };
  }
}
export function saveSoundSettings(s: SoundSettings) {
  kv.set(SOUND_KEY, JSON.stringify({ music: s.music, effects: s.effects }));
}
