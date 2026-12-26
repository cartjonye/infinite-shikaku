/**
 * Plays the music and the effects (Web Audio). Which file is which: ./sounds.ts.
 *
 * Browsers only allow sound after the player has touched the page, so nothing is
 * created or downloaded before the first tap or key. A sound that cannot load or play
 * is skipped silently: the game never waits for audio.
 */
import { EFFECTS, TUNES, tuneFor, type EffectId, type Tune, type TuneId } from './sounds';
import { loadSoundSettings, saveSoundSettings, type SoundSettings } from './settings';

export { placeSemitones, type EffectId } from './sounds';

let ctx: AudioContext | null = null;
let settings: SoundSettings | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
const effects = new Map<EffectId, AudioBuffer>();
/** the tune the current theme asks for */
let wanted: TuneId = tuneFor('');
/** the tune being played or loaded */
let current: { id: TuneId; gain?: GainNode; source?: AudioBufferSourceNode } | null = null;

/** the effect started last, for the browser tests */
let lastEffect: EffectId | null = null;

const MUSIC_FADE_S = 1.2;

/** Read on first use: on native, saves are only available once kv has loaded. */
export const soundSettings = (): Readonly<SoundSettings> => (settings ??= loadSoundSettings());

function load(url: string): Promise<AudioBuffer | null> {
  let p = buffers.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.arrayBuffer();
      })
      .then((data) => ctx!.decodeAudioData(data))
      .catch(() => {
        buffers.delete(url); // offline just now: try again the next time it is needed
        return null;
      });
    buffers.set(url, p);
  }
  return p;
}

function loadEffects() {
  if (!ctx || !soundSettings().effects) return;
  for (const id of Object.keys(EFFECTS) as EffectId[]) {
    if (!effects.has(id)) void load(EFFECTS[id].url).then((b) => b && effects.set(id, b));
  }
}

/** Play an effect. `semitones` raises its pitch. */
export function playEffect(id: EffectId, o: { semitones?: number; delay?: number } = {}) {
  const buffer = effects.get(id);
  // while the context is stopped, sounds would pile up and all play at once later
  if (!ctx || ctx.state !== 'running' || !buffer || !soundSettings().effects) return;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = 2 ** ((o.semitones ?? 0) / 12);
  const gain = ctx.createGain();
  gain.gain.value = EFFECTS[id].volume;
  source.connect(gain).connect(ctx.destination);
  source.start(ctx.currentTime + (o.delay ?? 0));
  lastEffect = id;
}

function stopMusic() {
  const old = current;
  current = null;
  if (!ctx || !old?.gain || !old.source) return;
  const t = ctx.currentTime;
  old.gain.gain.cancelScheduledValues(t);
  old.gain.gain.setValueAtTime(old.gain.gain.value, t);
  old.gain.gain.linearRampToValueAtTime(0, t + MUSIC_FADE_S);
  old.source.stop(t + MUSIC_FADE_S);
}

/** Make the music match the settings and the theme: start, change or stop it. */
function syncMusic() {
  if (!ctx) return;
  if (!soundSettings().music) return stopMusic();
  if (current?.id === wanted) return;
  stopMusic();
  const mine: NonNullable<typeof current> = (current = { id: wanted });
  const tune: Tune = TUNES[mine.id];
  void load(tune.url).then((buffer) => {
    // decoded music is large (over 20 MB), so it is not kept once it stops
    buffers.delete(tune.url);
    if (current !== mine) return; // the theme or the setting changed meanwhile
    if (!buffer) {
      current = null; // the next tap tries again
      return;
    }
    const source = ctx!.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    if (tune.loop) [source.loopStart, source.loopEnd] = tune.loop;
    const gain = ctx!.createGain();
    const t = ctx!.currentTime;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(tune.volume, t + MUSIC_FADE_S);
    source.connect(gain).connect(ctx!.destination);
    source.start(t, tune.loop?.[0] ?? 0);
    mine.source = source;
    mine.gain = gain;
  });
}

export function setSound(change: Partial<SoundSettings>) {
  settings = { ...soundSettings(), ...change };
  saveSoundSettings(settings);
  loadEffects();
  syncMusic();
}

/** Switch to the music of a theme. */
export function setMusicTheme(themeId: string) {
  wanted = tuneFor(themeId);
  syncMusic();
}

/** Create the audio on the first touch, and wake it again after the phone has paused it. */
function wake() {
  if (document.hidden) return;
  if (!ctx) {
    if (typeof AudioContext === 'undefined' || (!soundSettings().music && !soundSettings().effects)) return;
    try {
      ctx = new AudioContext();
    } catch {
      return;
    }
  }
  if (ctx.state !== 'running') void ctx.resume().catch(() => {});
  loadEffects();
  syncMusic();
}

/** Silence everything while the game is out of sight. */
function onVisibility() {
  if (!ctx) return;
  if (document.hidden) void ctx.suspend().catch(() => {});
  else void ctx.resume().catch(() => {});
}

export function setupAudio() {
  // a touch only counts as the player's permission once the finger lifts, hence both
  for (const type of ['pointerdown', 'pointerup', 'keydown', 'click']) window.addEventListener(type, wake, true);
  document.addEventListener('visibilitychange', onVisibility);
}

/** For the browser tests. */
export const audioState = () => ({
  context: ctx?.state ?? null,
  effects: effects.size,
  last: lastEffect,
  tune: current?.source ? current.id : null,
});
