import { kv } from './kv';
import { setupNative } from './native';
import { brandArt, controlArt, guideArt, modeArt, type ControlKind } from './art';
import {
  DIFFICULTIES,
  FOCUSED_SIZES,
  MODE_FAMILY,
  MODE_IDS,
  createClassicLayout,
  createFocusedLayout,
  createJourneyLayout,
  createMosaicLayout,
  edgeNeighbours,
  formatMetres,
  loadTiler,
  zoneByKey,
  zoneCenter,
  type Difficulty,
  type ModeId,
  type SinglesLayout,
  type WorldLayout,
  type Zone,
} from './layouts';
import { MIN_PLAY_ZOOM, Renderer, type Camera, type Preview } from './render';
import {
  PREFIX,
  SCHEMA,
  clearSave,
  freshSave,
  loadSave,
  sanitize,
  modeVariant,
  parseSeedCode,
  placedArea,
  saveOptions,
  savedOptions,
  seedCode,
  summarize,
  writeSave,
  type ModeOptions,
  type SaveData,
  type SizeStats,
} from './storage';
import { rate } from './rating';
import { rectsOverlap, type Rect } from './types';
import {
  TA_MINUTES,
  clearSurvival,
  creditSolve,
  clearRecords,
  getRecord,
  loadPrefs,
  loadSurvival,
  newRun,
  recordKey,
  runOptions,
  savePrefs,
  submitRecord,
  survivalBonusMs,
  survivalStartMs,
  writeSurvival,
  type RunChoice,
  type RunState,
  type RunStyle,
} from './runs';
import {
  addPlayTime,
  deleteStatistics,
  flushProfile,
  loadProfile,
  recordRunEnd,
  recordSolve,
  resetProgress,
  type PlayStyle,
} from './profile';
import { World } from './world';
import { allThemes, applyTheme, areaText, currentTheme, loadThemeFonts, onThemeChange, saveThemeId, type Theme } from './theme';
import { ZoneCache } from './zones';
import { pacing } from './pacing';
import { SCENES } from './scenes';
import { scheduleFit } from './fit';
import { audioState, placeSemitones, playEffect, setMusicTheme, setSound, setupAudio, soundSettings } from './audio';
import { LANGUAGES, applyLanguage, deviceLanguage, longDate, num, onLanguageChange, pickLanguage, pickedLanguage, t, themeName } from './i18n';
import { LESSON_PUZZLE, lessonProblem, lessonStep, say, type LessonLine } from './lesson';

/** Mode cards are laid out by family: Singles on top, World below. */
const MODE_ROWS: { family: 'singles' | 'world'; modes: ModeId[] }[] = [
  { family: 'singles', modes: ['classic', 'focused'] },
  { family: 'world', modes: ['journey', 'mosaic'] },
];
const isSingles = (L: WorldLayout): L is SinglesLayout => MODE_FAMILY[L.mode] === 'singles';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

const canvas = $<HTMLCanvasElement>('#board');
const renderer = new Renderer(canvas);

// The menu shows over an idle Journey backdrop that is never saved.
let inGame = false;
/** the Time Attack or Survival run in progress (null in Infinity) */
let run: RunState | null = null;
let runPhase: 'live' | 'over' | null = null;
/** true while "3, 2, 1, Go" plays: the board is locked and every clock is frozen */
let countdownActive = false;
let layout: WorldLayout = createJourneyLayout();
let save: SaveData = { ...freshSave('journey'), seed: 20261116 };
let world = new World(layout, save);
let dirty = true;
let zones = new ZoneCache(save.seed, layout, () => (dirty = true));
// a new theme repaints the board and redraws the art (corner radius comes from the theme)
onThemeChange((t) => {
  setMusicTheme(t.id);
  dirty = true;
  refreshArt();
  scheduleFit();
});

const MIN_ZOOM = 3;
const MAX_ZOOM = 140;
let cam: Camera = { x: 4, y: 4, zoom: 40 };
interface CamStep {
  to: Camera;
  dur: number;
  hold?: number;
}
let camAnim: { from: Camera; to: Camera; t0: number; dur: number; hold: number } | null = null;
let camQueue: CamStep[] = [];
let preview: Preview | null = null;
let lastInteracted: Zone | null = null;

// ---------- persistence ----------
/** True while playing a world from a typed seed code: never saved, never counted. */
let seeded = false;
/** True during the guided first puzzle: also never saved or counted (see "first run"). */
let lesson = false;
let saveTimer: number | undefined;
function saveNow() {
  window.clearTimeout(saveTimer);
  flushProfile();
  if (!inGame || seeded || lesson) return; // a seeded game or the lesson is never saved
  save.cam = { ...cam };
  if (run) {
    // Time Attack is never saved; a Survival run keeps one slot per world until it ends
    if (run.style === 'survival' && runPhase !== 'over') writeSurvival(save, run);
    return;
  }
  writeSave(save);
}
function scheduleSave() {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(saveNow, 300);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveNow();
  lastTick = performance.now();
  // coming back to a live run: give the player a moment before the clock moves again
  if (!document.hidden && inGame && !lesson && runPhase !== 'over' && !anyModalOpen() && clockRunning()) startCountdown(t('welcomeBack'));
});
window.addEventListener('pagehide', saveNow);

// ---------- camera helpers ----------
/** Zoom that fits a span of `cells` on screen, leaving room for the HUD. */
function fitZoom(cells = 8) {
  const usableH = renderer.h - 150;
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.min(renderer.w - 24, usableH) / (cells + 0.6)));
}
function camFor(z: Zone): Camera {
  const [x, y] = zoneCenter(z);
  const zoom = fitZoom(z.size);
  return { x, y: y + 18 / zoom, zoom };
}
function playCam(steps: CamStep[]) {
  camQueue = steps.slice();
  nextCamStep();
}
function nextCamStep() {
  const st = camQueue.shift();
  camAnim = st ? { from: { ...cam }, to: st.to, t0: performance.now(), dur: st.dur, hold: st.hold ?? 0 } : null;
}
/** Pan to a zone, keeping the player's zoom. */
function flyTo(z: Zone, dur = 650) {
  const [x, y] = zoneCenter(z);
  playCam([{ to: { x, y: y + 18 / cam.zoom, zoom: cam.zoom }, dur }]);
}
/** Zoom by a factor around the screen centre. */
function zoomBy(f: number) {
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, (camAnim?.to.zoom ?? cam.zoom) * f));
  playCam([{ to: { x: cam.x, y: cam.y, zoom }, dur: 220 }]);
}
function fitFocus() {
  const z = focusZone() ?? lastInteracted ?? centerZone();
  playCam([{ to: camFor(z), dur: 450 }]);
}
function stopCam() {
  camAnim = null;
  camQueue = [];
}
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function centerZone(): Zone {
  return layout.zoneAtCell(Math.floor(cam.x), Math.floor(cam.y));
}

/** The zone the player is working on: the open zone under the screen centre, else the last touched one if visible. */
function focusZone(): Zone | null {
  const cz = centerZone();
  if (world.status(cz) === 'open') return cz;
  if (lastInteracted && world.status(lastInteracted) === 'open') {
    const [x, y] = zoneCenter(lastInteracted);
    const [sx, sy] = renderer.toScreen(cam, x, y);
    if (sx > 0 && sx < renderer.w && sy > 0 && sy < renderer.h) return lastInteracted;
  }
  return null;
}

/** The zone whose timer runs: the last zone the player acted in, once they have drawn in it. */
function activeZone(): Zone | null {
  if (!save.active) return null;
  const z = zoneByKey(layout, save.active);
  return z && world.status(z) === 'open' ? z : null;
}
function onScreen(z: Zone) {
  const [x0, y0] = renderer.toScreen(cam, z.x0, z.y0);
  const w = z.size * cam.zoom;
  return x0 + w > 0 && y0 + w > 0 && x0 < renderer.w && y0 < renderer.h;
}
const playableZoom = () => cam.zoom >= MIN_PLAY_ZOOM;
/** True while the active zone's clock is counting. */
function timerRunning(): Zone | null {
  if (run) return null; // runs show one shared clock
  return zoneClock();
}
/** The zone whose own solve clock counts now (in runs too, for the all-time stats). */
function zoneClock(): Zone | null {
  if (countdownActive) return null; // nothing runs during the countdown
  if (!inGame || document.hidden || anyModalOpen() || !playableZoom()) return null;
  const z = activeZone();
  return z && z.key in save.timers && onScreen(z) ? z : null;
}

// ---------- input ----------
interface Ptr {
  x: number;
  y: number;
}
const ptrs = new Map<number, Ptr>();
type Mode =
  | { kind: 'none' }
  | { kind: 'pan'; moved: number }
  | { kind: 'draw'; zone: Zone; r0: number; c0: number; sx: number; sy: number; moved: boolean; t0: number }
  | { kind: 'pinch'; d0: number; z0: number; wx: number; wy: number };
let mode: Mode = { kind: 'none' };
/** when the last pan, pinch, wheel or camera glide ended: taps right after it are ignored */
let lastGestureAt = -1e9;
const TAP_GUARD_MS = 300;
const LONG_PRESS_MS = 500;

function cellAt(sx: number, sy: number) {
  const [wx, wy] = renderer.toWorld(cam, sx, sy);
  const gx = Math.floor(wx);
  const gy = Math.floor(wy);
  const zone = layout.zoneAtCell(gx, gy);
  return { zone, r: gy - zone.y0, c: gx - zone.x0 };
}

function localPos(e: PointerEvent): Ptr {
  const b = canvas.getBoundingClientRect();
  return { x: e.clientX - b.left, y: e.clientY - b.top };
}

function startPinch() {
  const [a, b] = [...ptrs.values()];
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const [wx, wy] = renderer.toWorld(cam, mx, my);
  mode = { kind: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: cam.zoom, wx, wy };
  preview = null;
  dirty = true;
}

canvas.addEventListener('pointerdown', (e) => {
  if (!inGame || countdownActive || runPhase === 'over') return;
  if (moveOn) return moveOn(); // a tap while a solved board celebrates goes to the next one
  canvas.setPointerCapture(e.pointerId);
  const p = localPos(e);
  if (lesson && ptrs.size) return; // the lesson's board stays put: one finger, no pinch
  ptrs.set(e.pointerId, p);
  stopCam();
  if (ptrs.size === 2) return startPinch();
  if (ptrs.size > 2) return;
  if (e.pointerType === 'mouse' && e.button !== 0) {
    if (!lesson) mode = { kind: 'pan', moved: 0 };
    return;
  }
  const h = cellAt(p.x, p.y);
  // too far out to read the numbers: every drag pans
  if (playableZoom() && world.status(h.zone) === 'open' && zones.get(h.zone)) {
    mode = { kind: 'draw', zone: h.zone, r0: h.r, c0: h.c, sx: p.x, sy: p.y, moved: false, t0: performance.now() };
    lastInteracted = h.zone;
    preview = { zone: h.zone, rect: { r: h.r, c: h.c, w: 1, h: 1 } };
  } else if (!lesson) {
    mode = { kind: 'pan', moved: 0 };
  }
  dirty = true;
});

canvas.addEventListener('pointermove', (e) => {
  const prev = ptrs.get(e.pointerId);
  if (!prev) return;
  const p = localPos(e);
  ptrs.set(e.pointerId, p);
  if (mode.kind === 'pan') {
    cam.x -= (p.x - prev.x) / cam.zoom;
    cam.y -= (p.y - prev.y) / cam.zoom;
    mode.moved += Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y);
    dirty = true;
  } else if (mode.kind === 'pinch' && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()];
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    cam.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, (mode.z0 * d) / mode.d0));
    // keep the pinched world point under the fingers' midpoint
    cam.x = mode.wx - (mx - renderer.w / 2) / cam.zoom;
    cam.y = mode.wy - (my - renderer.h / 2) / cam.zoom;
    dirty = true;
  } else if (mode.kind === 'draw') {
    const [wx, wy] = renderer.toWorld(cam, p.x, p.y);
    const z = mode.zone;
    const c = Math.max(0, Math.min(z.size - 1, Math.floor(wx) - z.x0));
    const r = Math.max(0, Math.min(z.size - 1, Math.floor(wy) - z.y0));
    if (Math.hypot(p.x - mode.sx, p.y - mode.sy) > 6 || r !== mode.r0 || c !== mode.c0) mode.moved = true;
    const rect: Rect = {
      r: Math.min(r, mode.r0),
      c: Math.min(c, mode.c0),
      h: Math.abs(r - mode.r0) + 1,
      w: Math.abs(c - mode.c0) + 1,
    };
    const was = preview?.rect;
    if (was && (was.w !== rect.w || was.h !== rect.h)) playEffect('drag');
    preview = { zone: z, rect };
    dirty = true;
  }
});

function endPointer(e: PointerEvent, cancelled: boolean) {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  const now = performance.now();
  if (mode.kind === 'pinch') {
    if (ptrs.size === 1) mode = { kind: 'pan', moved: 99 };
    else if (ptrs.size === 0) mode = { kind: 'none' };
    lastGestureAt = now;
    scheduleSave();
    return;
  }
  if (mode.kind === 'draw' && !cancelled && preview) {
    const z = mode.zone;
    const k = z.key;
    const p = zones.get(z)!;
    const rect = preview.rect;
    let acted = false;
    // any real action replaces the Undo offer for the previous removal
    const clearUndo = () => {
      if (toastAction) hideToast();
    };
    if (!mode.moved || rect.w * rect.h === 1) {
      // A tap (or a drag inside one cell) only does something on a number:
      // remove the rectangle covering it, or fill a 1.
      const deliberate = mode.moved || (now - lastGestureAt > TAP_GUARD_MS && now - mode.t0 < LONG_PRESS_MS);
      const clue = p.clues.find((q) => q.r === rect.r && q.c === rect.c);
      if (deliberate && clue) {
        {
          const gone = world.removeAt(k, clue.r, clue.c);
          if (gone) {
            clearUndo();
            acted = true;
            playEffect('remove');
            // the lesson's own card says what to do next
            if (!lesson) toast(t('removed'), {
              action: {
                label: t('undo'),
                run: () => {
                  if (world.status(z) !== 'open') return;
                  world.place(k, gone);
                  placeSound(z);
                  afterMove(z);
                },
              },
            });
          } else if (clue.v === 1) {
            clearUndo();
            world.place(k, { r: clue.r, c: clue.c, w: 1, h: 1 });
            placeSound(z);
            acted = true;
          }
        }
      }
    } else {
      const kind = World.classify(p, rect);
      if (lesson) lessonNote = lessonProblem(rect);
      if (kind === 'ok') {
        clearUndo();
        world.place(k, rect);
        placeSound(z);
        const f = world.failed;
        if (f && f.zone === z && rectsOverlap(f.rect, rect)) world.failed = null;
        acted = true;
      } else if (kind === 'fail') {
        clearUndo();
        // flash the wrong attempt red for a moment, without touching any placed rectangle
        world.failed = { zone: z, rect: { ...rect }, at: performance.now() };
        playEffect('wrong');
        acted = true;
      }
      // a drag that touches no number does nothing at all
      if (acted && !(k in save.timers)) save.timers[k] = 0; // the clock starts with the first real attempt
    }
    // a tap that did nothing: the player may not know to drag
    if (lesson && rect.w * rect.h === 1) lessonNote = acted ? null : lessonProblem(rect);
    if (acted) afterMove(z);
    if (lesson) renderLesson();
  }
  if (mode.kind === 'pan') {
    if (mode.moved > 8) lastGestureAt = now;
    scheduleSave();
  }
  preview = null;
  mode = { kind: 'none' };
  dirty = true;
}

/** A correct rectangle: the note climbs as the zone fills up. */
function placeSound(z: Zone) {
  const covered = world.rects(z.key).reduce((n, q) => n + q.w * q.h, 0);
  playEffect('place', { semitones: placeSemitones(covered / (z.size * z.size)) });
}

/** Bookkeeping after any change to a zone's rectangles. */
function afterMove(z: Zone) {
  save.active = z.key;
  lastInteracted = z;
  const p = zones.get(z);
  if (p && world.isComplete(z, p)) onSolved(z);
  dirty = true;
  scheduleSave();
}
canvas.addEventListener('pointerup', (e) => endPointer(e, false));
canvas.addEventListener('pointercancel', (e) => endPointer(e, true));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    if (!inGame || lesson) return;
    stopCam();
    const b = canvas.getBoundingClientRect();
    const sx = e.clientX - b.left;
    const sy = e.clientY - b.top;
    // mouse wheels and trackpad pinches zoom; plain trackpad scrolling pans
    const isWheel = e.deltaMode !== 0 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 40);
    if (e.ctrlKey || isWheel) {
      const [wx, wy] = renderer.toWorld(cam, sx, sy);
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      cam.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cam.zoom * f));
      cam.x = wx - (sx - renderer.w / 2) / cam.zoom;
      cam.y = wy - (sy - renderer.h / 2) / cam.zoom;
    } else {
      // trackpad two-finger scroll pans
      cam.x += e.deltaX / cam.zoom;
      cam.y += e.deltaY / cam.zoom;
    }
    dirty = true;
    lastGestureAt = performance.now();
    scheduleSave();
  },
  { passive: false },
);

window.addEventListener('keydown', (e) => {
  if (!inGame || runPhase === 'over' || countdownActive) return;
  if (lesson) {
    if (e.key === 'Escape') leaveLesson();
    return;
  }
  if (e.key === 'Escape' || e.key === 'p') {
    if (anyModalOpen()) closeModals();
    else openPause();
    return;
  }
  if (anyModalOpen()) return;
  if ((e.key === 'Enter' || e.key === 'c') && !continueBtn.hidden) doContinue();
  if (e.key === '+' || e.key === '=') zoomBy(1.35);
  if (e.key === '-') zoomBy(1 / 1.35);
  if (e.key === 'f') fitFocus();
  if (e.key === 'e' && !easierBtn.hidden) doEasier();
  if (e.key === 'h') goHome();
});

// ---------- solving ----------
/** Just after the note of the last rectangle, so both are heard. */
const solveSound = (bigger: boolean) => playEffect(bigger ? 'expand' : 'solve', { delay: 0.12 });
function onSolved(z: Zone) {
  const k = z.key;
  const p = zones.get(z)!;
  const ms = save.timers[k] ?? 0;
  const newlyOpen = world.markSolved(z, p);
  if (lesson) {
    solveSound(false);
    return finishLesson();
  }
  if (run) return onRunSolved(z, newlyOpen, ms);
  const st = save.stats;
  st.zonesSolved++;
  st.totalSolveMs += ms;
  const bs = (st.bySize[z.size] ??= { solved: 0, totalMs: 0, bestMs: null });
  const isBest = bs.solved > 0 && (bs.bestMs === null || ms < bs.bestMs);
  const allTimeBest = !seeded && recordSolve('infinity', z.size, ms);
  bs.solved++;
  bs.totalMs += ms;
  bs.bestMs = bs.bestMs === null ? ms : Math.min(bs.bestMs, ms);
  for (const o of newlyOpen) zones.request(o, true);
  nextSingle(newlyOpen);
  const bigger = layout.expansionBanner ? newlyOpen.find((o) => !save.seenSizes.includes(o.size)) : undefined;
  solveSound(!!bigger);
  if (bigger) {
    save.seenSizes.push(bigger.size);
    revealExpansion(bigger);
  } else {
    const size = `${z.size}×${z.size}`;
    const best = allTimeBest ? t('bestAllTime', { size }) : isBest ? t('bestYet', { size }) : undefined;
    if (scene()) showSolveCard(ms, z, best);
    else toast(t('solvedIn', { time: fmt(ms) }), best ? { pill: best } : undefined);
  }
  saveNow();
  if (navigator.vibrate) {
    try {
      navigator.vibrate(bigger ? [30, 60, 30] : 30);
    } catch {
      /* ignore */
    }
  }
}

/** The illustrated theme's scene, or null in a plain theme. */
const scene = () => {
  const id = currentTheme().scene;
  return id ? SCENES[id] : null;
};
const solveCard = $('#solve-card');
let solveCardTimer: number | undefined;
/** Illustrated themes: the solve card under the board, in place of the plain toast. */
function showSolveCard(ms: number, z: Zone, best?: string) {
  solveCard.querySelector('.solve-title')!.textContent = t(`done.${scene()!.id}`);
  solveCard.querySelector('.solve-sub')!.innerHTML = `${t('solvedArea', { time: fmt(ms), area: areaText(z.size * z.size) })}${best ? `<div class="pill-row">${pills([[best, 'gold']])}</div>` : ''}`;
  solveCard.classList.add('show');
  window.clearTimeout(solveCardTimer);
  solveCardTimer = window.setTimeout(hideSolveCard, 2600);
}
function hideSolveCard() {
  solveCard.classList.remove('show');
}

/** First time a bigger zone size unlocks: banner, then pan (never zoom) to it. */
function revealExpansion(target: Zone) {
  lastInteracted = target;
  zones.request(target, true);
  const [x, y] = zoneCenter(target);
  playCam([{ to: { x, y: y + 18 / cam.zoom, zoom: cam.zoom }, dur: 1100, hold: 0 }]);
  showBanner(t('expands'), t('expandsSub', { size: `${target.size}×${target.size}` }));
}

const bannerEl = $('#banner');
let bannerTimer: number | undefined;
function showBanner(title: string, sub: string) {
  bannerEl.querySelector('.banner-title')!.textContent = title;
  bannerEl.querySelector('.banner-sub')!.textContent = sub;
  bannerEl.classList.remove('show');
  void bannerEl.offsetWidth; // restart the animation
  bannerEl.classList.add('show');
  scheduleFit();
  window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => bannerEl.classList.remove('show'), 3200);
}

/** Jump to the nearest open zone with a smaller grid than the one you're on. */
function smallerTarget(): Zone | null {
  const from = focusZone() ?? lastInteracted ?? centerZone();
  const [cx, cy] = zoneCenter(from);
  const smaller = world.nearestOpen(cx, cy, (o) => o.size < from.size);
  if (smaller) return smaller;
  const min = world.minOpenSize();
  return world.nearestOpen(cx, cy, (o) => o.size === min && o !== from);
}
function doEasier() {
  const z = smallerTarget();
  if (!z) return toast(t('noEasier'));
  lastInteracted = z;
  zones.request(z, true);
  flyTo(z);
  toast(t('scaleBack', { size: `${z.size}×${z.size}` }));
}

function doContinue() {
  const from = focusZone() ?? lastInteracted ?? centerZone();
  const [cx, cy] = zoneCenter(from);
  const target = world.nearestOpen(cx, cy);
  if (!target) return;
  zones.request(target, true);
  lastInteracted = target;
  // quicker in Time Attack and Survival (see pacing.ts)
  flyTo(target, pacing(!!run).glide);
}

function goHome() {
  flyTo(layout.origin);
}

// ---------- HUD ----------
const zoneLabel = $('#zone-label');
const timerEl = $('#timer');
const solvedCount = $('#solved-count');
const continueBtn = $<HTMLButtonElement>('#continue');
const easierBtn = $<HTMLButtonElement>('#btn-easier');
const toastEl = $('#toast');

function fmt(ms: number) {
  const t = Math.floor(ms / 1000);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

let toastTimer: number | undefined;
let toastAction: (() => void) | null = null;
function toast(msg: string, extra?: { action?: { label: string; run: () => void }; pill?: string }) {
  toastEl.textContent = msg;
  toastAction = null;
  if (extra?.pill) toastEl.insertAdjacentHTML('beforeend', pills([[extra.pill, 'gold']]));
  const action = extra?.action;
  if (action) {
    const btn = document.createElement('button');
    btn.className = 'toast-action';
    btn.textContent = action.label;
    toastEl.append(btn);
    toastAction = action.run;
  }
  toastEl.classList.toggle('has-action', !!action);
  toastEl.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(hideToast, action ? 4000 : 2600);
}
function hideToast() {
  toastEl.classList.remove('show', 'has-action');
  toastAction = null;
}
toastEl.addEventListener('click', (e) => {
  if (!(e.target as HTMLElement).closest('.toast-action') || !toastAction) return;
  const run = toastAction;
  hideToast();
  run();
});

/** Rounded labels used instead of dot separators. Items are text or [text, variant]. */
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
function pills(items: (string | [string, string])[]) {
  return items
    .map((i) => (typeof i === 'string' ? `<span class="pill">${esc(i)}</span>` : `<span class="pill ${i[1]}">${esc(i[0])}</span>`))
    .join('');
}
function setHtml(el: HTMLElement, html: string) {
  if (el.dataset.html !== html) {
    el.innerHTML = html;
    el.dataset.html = html;
  }
}
/** A run's area so far: solved zones plus every cell covered on unsolved ones. */
const runArea = (r: RunState) => (runPhase === 'over' ? r.area : r.area + placedArea(save));
const zonesText = (n: number) => t('zones', { n });
/** Countdown clocks round up, so 0:00 only shows when time is truly out. */
const clock = (ms: number) => fmt(Math.ceil(Math.max(0, ms) / 1000) * 1000);

const homeBtn = $<HTMLButtonElement>('#btn-home');
const runPillsEl = $('#run-pills');
function updateHud() {
  if (!inGame) return;
  const f = focusZone();
  const running = timerRunning();
  if (isSingles(layout)) {
    // the camera crosses the gap between levels while sliding: always describe the level itself
    const z = layout.levelZone(layout.current());
    if (world.status(z) === 'solved') {
      setHtml(zoneLabel, pills([layout.label(z), [t('solved'), 'gold']]));
      timerEl.classList.add('idle');
    } else {
      // Focused: the wordmark already names the one grid size
      setHtml(zoneLabel, pills([layout.label(z), ...(layout.mode === 'focused' ? [] : [`${z.size}×${z.size}`])]));
      timerEl.textContent = fmt(save.timers[z.key] ?? 0);
      timerEl.classList.toggle('idle', running !== z);
    }
  } else if (f) {
    setHtml(
      zoneLabel,
      playableZoom() ? pills([layout.label(f), `${f.size}×${f.size}`]) : pills([[t('zoomToPlay'), 'gold']]),
    );
    timerEl.textContent = fmt(save.timers[f.key] ?? 0);
    timerEl.classList.toggle('idle', running !== f);
  } else {
    const cz = centerZone();
    const st = world.status(cz);
    const best = st === 'locked' ? world.bestSide(cz) : null;
    if (st === 'solved') setHtml(zoneLabel, pills([layout.label(cz), [t('solved'), 'gold']]));
    else if (best)
      setHtml(
        zoneLabel,
        pills([
          [t('toUnlock'), 'gold'],
          t('side', { done: best.solved, total: best.total }),
          ...(best.needsDiag ? [t('corner', { done: best.diagSolved ? 1 : 0 })] : []),
        ]),
      );
    else setHtml(zoneLabel, pills([layout.label(cz), [t('unexplored'), 'dim']]));
    timerEl.textContent = '--:--';
    timerEl.classList.add('idle');
  }
  solvedCount.textContent = String(save.stats.zonesSolved);
  if (run) {
    // one shared countdown for the whole run
    timerEl.textContent = clock(run.clockMs);
    timerEl.classList.remove('idle');
    timerEl.classList.toggle('low', runPhase === 'live' && !countdownActive && run.clockMs < 10_000);
    // the zone count is the gold counter by the buttons
    setHtml(runPillsEl, pills([[areaText(runArea(run)), 'gold']]));
    solvedCount.textContent = String(run.zones);
  } else timerEl.classList.remove('low');
  runPillsEl.hidden = !run;
  const single = isSingles(layout);
  continueBtn.hidden = single || !!f || mode.kind !== 'none' || world.openCount === 0 || runPhase === 'over';
  const cur = f ?? centerZone();
  easierBtn.hidden = single || !(cur.size > world.minOpenSize()) || runPhase === 'over';
  homeBtn.hidden = single;
  // the Home button points towards the start while it is off screen
  const home = layout.origin;
  const away = !onScreen(home);
  homeBtn.classList.toggle('away', away);
  if (away) {
    const [hx, hy] = zoneCenter(home);
    const deg = (Math.atan2(hy - cam.y, hx - cam.x) * 180) / Math.PI;
    homeBtn.style.setProperty('--dir', `${deg}deg`);
  }
}

// ---------- modals: help, pause ----------
const pauseModal = $('#pause-modal');
const helpModal = $('#help-modal');
const modeSheet = $('#mode-sheet');
const runPauseModal = $('#run-pause-modal');
const resultsModal = $('#results-modal');
const coachModal = $('#coach-modal');

// ---------- confirm dialog (replaces the browser's confirm box) ----------
const confirmModal = $('#confirm-modal');
let confirmResolve: ((ok: boolean) => void) | null = null;
function askConfirm(o: { title: string; body: string; ok: string; cancel?: string; danger?: boolean }): Promise<boolean> {
  confirmResolve?.(false);
  $('#confirm-title').textContent = o.title;
  $('#confirm-body').textContent = o.body;
  const ok = $<HTMLButtonElement>('#confirm-ok');
  const cancel = $<HTMLButtonElement>('#confirm-cancel');
  ok.textContent = o.ok;
  ok.classList.toggle('danger-btn', !!o.danger);
  cancel.textContent = o.cancel ?? t('cancel');
  confirmModal.hidden = false;
  cancel.focus(); // a stray Enter should never destroy anything
  return new Promise((resolve) => (confirmResolve = resolve));
}
function settleConfirm(ok: boolean) {
  if (confirmModal.hidden) return;
  confirmModal.hidden = true;
  const r = confirmResolve;
  confirmResolve = null;
  r?.(ok);
}
$('#confirm-ok').addEventListener('click', () => settleConfirm(true));
$('#confirm-cancel').addEventListener('click', () => settleConfirm(false));
confirmModal.addEventListener('click', (e) => {
  if (e.target === confirmModal) settleConfirm(false);
});
// handled before the game's own keys, so Esc closes only this dialog
window.addEventListener(
  'keydown',
  (e) => {
    if (confirmModal.hidden) return;
    if (e.key === 'Escape') settleConfirm(false);
    else if (e.key === 'Enter' && document.activeElement !== $('#confirm-cancel')) settleConfirm(true);
    else if (e.key === 'Enter') settleConfirm(false);
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  },
  true,
);

// ---------- How to play & controls (shown once, replayable) ----------
const COACH_KEY = `${PREFIX}controls-seen`;
function coachSeen() {
  return kv.get(COACH_KEY) === '1';
}
const touchFirst = () => window.matchMedia?.('(pointer: coarse)').matches ?? false;
function openGuide() {
  $('#guide-art').innerHTML = guideArt(touchFirst());
  coachModal.hidden = true;
  helpModal.hidden = false;
}
function openCoach() {
  const touch = touchFirst();
  const items: [string, ControlKind, string][] = [
    [t('coach.draw'), 'draw', t('coach.drawHow')],
    [t('coach.undo'), 'tap', t(touch ? 'coach.undoTouch' : 'coach.undoMouse')],
    [t('coach.move'), 'pan', t(touch ? 'coach.moveTouch' : 'coach.moveMouse')],
    [t('coach.zoom'), 'zoom', t(touch ? 'coach.zoomTouch' : 'coach.zoomMouse')],
  ];
  $('#coach-items').innerHTML = items
    .map(([title, kind, caption]) => `<div class="coach-item">${controlArt(kind, touch)}<div class="coach-title">${title}</div><div class="coach-cap">${caption}</div></div>`)
    .join('');
  helpModal.hidden = true;
  coachModal.hidden = false;
}
$('#btn-coach-ok').addEventListener('click', () => {
  kv.set(COACH_KEY, '1');
  closeModals();
});
$('#btn-coach-guide').addEventListener('click', openGuide);
$('#btn-show-controls').addEventListener('click', openCoach);
function anyModalOpen() {
  return (
    !pauseModal.hidden ||
    !helpModal.hidden ||
    !modeSheet.hidden ||
    !runPauseModal.hidden ||
    !resultsModal.hidden ||
    !coachModal.hidden ||
    !confirmModal.hidden
  );
}
function closeModals() {
  const wasOpen = !pauseModal.hidden || !helpModal.hidden || !runPauseModal.hidden || !coachModal.hidden;
  pauseModal.hidden = true;
  helpModal.hidden = true;
  modeSheet.hidden = true;
  runPauseModal.hidden = true;
  coachModal.hidden = true;
  if (inGame && !save.seenHelp) {
    save.seenHelp = true;
    scheduleSave();
  }
  // back to the board: first-timers see the controls, then everyone is counted in
  if (wasOpen && inGame && runPhase !== 'over') readyUp();
}

/**
 * Is a clock actually running that a pause has stopped? Runs always have one. In
 * Infinity only once the player has started the active zone (drawn in it, not finished).
 */
function clockRunning(): boolean {
  if (run) return runPhase === 'live';
  const z = activeZone();
  return !!z && z.key in save.timers;
}

/** Before play (re)starts: show the controls once, then "3, 2, 1, Go" if a clock is running. */
/** What the next countdown says; empty for the usual "Get ready". */
let nextCountdownSub = '';
function readyUp(sub?: string) {
  if (sub) nextCountdownSub = sub;
  if (!coachSeen() && !knowsSingles()) return openCoach();
  const msg = nextCountdownSub || t('getReady');
  nextCountdownSub = '';
  if (clockRunning()) startCountdown(msg);
  else lastTick = performance.now();
}
/** "Classic Hard", "Focused 12×12", "Journey". */
function modeName(mode: ModeId, opts: ModeOptions = {}): string {
  if (mode === 'classic') return `${t('mode.classic')} ${t(`difficulty.${opts.difficulty ?? 'easy'}`)}`;
  if (mode === 'focused') return `${t('mode.focused')} ${opts.size ?? 8}×${opts.size ?? 8}`;
  return t(`mode.${mode}`);
}
/** Top-left of the HUD: the mode as a two-tone wordmark (Mosaic is a patchwork of colours). */
function renderHudMode(mode: ModeId, opts: ModeOptions, style?: PlayStyle | 'seeded') {
  let word: string;
  if (mode === 'mosaic') word = [...t('mode.mosaic')].map((ch, i) => `<span class="mz${i % 5}">${ch}</span>`).join('');
  else if (mode === 'journey') word = `<span class="hm-gold">${t('mode.journey')}</span>`;
  else
    word = `${t(`mode.${mode}`)} <span class="hm-gold">${
      mode === 'classic' ? t(`difficulty.${opts.difficulty ?? 'easy'}`) : `${opts.size ?? 8}×${opts.size ?? 8}`
    }</span>`;
  const label = style && style !== 'infinity' ? t(`style.${style}`) : '';
  $('#hud-mode').innerHTML = `${label ? `<div class="hm-style">${label}</div>` : ''}<div class="hm-word">${word}</div>`;
  scheduleFit();
}

/** The wordmark of the game in progress. */
function renderSessionMode() {
  if (run) renderHudMode(run.mode, runOptions(run), run.style);
  else renderHudMode(save.mode, saveOptions(save), seeded ? 'seeded' : undefined);
}
/** How to play, last paragraph: the rules of the game in progress. */
function renderHelpMode() {
  $('#help-mode').textContent = [...(run ? [t(`help.${run.style}`)] : []), t(`help.${save.mode}`)].join(' ');
}

function modePills(mode: ModeId, opts: ModeOptions = {}): (string | [string, string])[] {
  if (mode === 'classic') return [[t('mode.classic'), 'gold'], t(`difficulty.${opts.difficulty ?? 'easy'}`)];
  if (mode === 'focused') return [[t('mode.focused'), 'gold'], `${opts.size ?? 8}×${opts.size ?? 8}`];
  return [[t(`mode.${mode}`), 'gold']];
}
function renderStats() {
  const st = save.stats;
  // total area of every solved zone, in cells
  let total = 0;
  for (const [n, b] of Object.entries(st.bySize)) total += Number(n) * Number(n) * b.solved;
  total += placedArea(save); // plus every cell already covered on unsolved zones
  // Singles show no "level reached": it is always zones solved + 1, and the top bar shows the level
  const oneSize = solvedSizes(st.bySize) === 1;
  const rows: [string, string][] = [
    [t('stat.zones'), num(st.zonesSolved)],
    [t('stat.area'), areaText(total)],
    [t('stat.solving'), fmt(st.totalSolveMs)],
    ...(save.mode === 'mosaic'
      ? [[t('stat.farthest'), formatMetres(st.farthestM)] as [string, string]]
      : save.mode === 'journey'
        ? [[t('stat.deepest'), st.deepest ? t('depth', { n: st.deepest }) : '–'] as [string, string]]
        : []),
    [t('stat.played'), fmt(st.totalPlayMs)],
    // one grid size solved: a table row would only repeat "Zones solved" (and in Focused the title)
    // (with a single solve, "Time solving" already is its time)
    ...(oneSize && st.zonesSolved > 1 ? bestAndAverage(st.bySize) : []),
  ];
  $('#stats-grid').innerHTML = statGrid(rows);
  $('#stats-sizes').innerHTML = oneSize ? '' : sizeTable(st.bySize);
  $('#pause-mode').innerHTML = pills([...(seeded ? [[t('style.seeded'), 'gold'] as [string, string]] : []), ...modePills(save.mode, saveOptions(save))]);
}
/** Solved count, best and average time per grid size, smallest first. */
function sizeTable(bySize: Record<string, SizeStats>): string {
  const sizes = Object.keys(bySize)
    .map(Number)
    .filter((n) => bySize[n].solved > 0)
    .sort((a, b) => a - b);
  if (!sizes.length) return `<p class="muted">${t('noTimes')}</p>`;
  return `<table><thead><tr><th>${t('grid')}</th><th>${t('solved')}</th><th>${t('best')}</th><th>${t('average')}</th></tr></thead><tbody>${sizes
    .map((n) => {
      const b = bySize[n];
      return `<tr><td>${n}×${n}</td><td>${b.solved}</td><td>${b.bestMs === null ? '–' : fmt(b.bestMs)}</td><td>${fmt(b.totalMs / b.solved)}</td></tr>`;
    })
    .join('')}</tbody></table>`;
}
/** How many grid sizes have at least one solve. */
const solvedSizes = (bySize: Record<string, SizeStats>) => Object.values(bySize).filter((b) => b.solved > 0).length;
/**
 * Best and average solve time when only one grid size has been solved (always so in
 * Focused): the only information a one-row size table would add.
 */
function bestAndAverage(bySize: Record<string, SizeStats>): [string, string][] {
  const b = Object.values(bySize).find((x) => x.solved > 0);
  if (!b) return [];
  const best: [string, string] = [t('stat.best'), b.bestMs === null ? '–' : fmt(b.bestMs)];
  // one solve: its time is both the best and the average
  return b.solved === 1 ? [best] : [best, [t('stat.average'), fmt(b.totalMs / b.solved)]];
}
/** A compact list of metrics: label on the left, value on the right. */
const statGrid = (rows: [string, string][]) =>
  rows.map(([k, v]) => `<div class="stat"><span class="stat-k">${esc(k)}</span><span class="stat-v">${esc(v)}</span></div>`).join('');

// ---------- seed (bottom of the pause sheets): tap to copy ----------
let seedResetTimer: number | undefined;
function showSeed() {
  window.clearTimeout(seedResetTimer);
  const code = seedCode(save);
  document.querySelectorAll<HTMLElement>('[data-seed]').forEach((b) => {
    b.dataset.code = code;
    b.classList.remove('copied');
    b.querySelector('.seed-label')!.textContent = t('seed', { code });
  });
}
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // older WebViews: copy through a hidden text field
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.appendChild(field);
    field.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    field.remove();
    return ok;
  }
}
document.querySelectorAll<HTMLElement>('[data-seed]').forEach((b) =>
  b.addEventListener('click', async () => {
    const code = b.dataset.code;
    if (!code) return;
    const ok = await copyText(code);
    b.querySelector('.seed-label')!.textContent = ok ? t('copied') : code;
    b.classList.toggle('copied', ok);
    window.clearTimeout(seedResetTimer);
    seedResetTimer = window.setTimeout(showSeed, 1500);
  }),
);

function openPause() {
  if (!inGame || runPhase === 'over' || countdownActive) return;
  if (run) return openRunPause();
  renderStats();
  showSeed();
  pauseModal.hidden = false;
  saveNow();
}
$('#btn-pause').addEventListener('click', openPause);
$('#btn-help').addEventListener('click', openGuide);
$('#btn-pause-help').addEventListener('click', () => {
  pauseModal.hidden = true;
  openGuide();
});
$('#btn-menu').addEventListener('click', async () => {
  if (
    seeded &&
    save.solved.length > 0 &&
    !(await askConfirm({ title: t('ask.leaveWorld'), body: t('ask.leaveWorldBody'), ok: t('leave'), danger: true }))
  )
    return;
  endSession();
});
document.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', closeModals));
document.querySelectorAll('.modal').forEach((m) =>
  m.addEventListener('click', (e) => {
    if (e.target !== m || m === resultsModal || m === confirmModal) return;
    if (m === modeSheet) modeSheet.hidden = true;
    else closeModals();
  }),
);
continueBtn.addEventListener('click', doContinue);
easierBtn.addEventListener('click', doEasier);
$('#btn-zoom-in').addEventListener('click', () => zoomBy(1.35));
$('#btn-zoom-out').addEventListener('click', () => zoomBy(1 / 1.35));
$('#btn-fit').addEventListener('click', fitFocus);
homeBtn.addEventListener('click', goHome);

// ---------- sessions & menu ----------
async function makeLayout(d: SaveData): Promise<WorldLayout> {
  switch (d.mode) {
    case 'classic':
      return createClassicLayout(d.difficulty ?? 'easy');
    case 'focused':
      return createFocusedLayout(d.size ?? 8);
    case 'mosaic': {
      const tiler = await loadTiler(`${import.meta.env.BASE_URL}tilings_66x66.packed.txt`);
      return createMosaicLayout(d.seed, tiler);
    }
    default:
      return createJourneyLayout();
  }
}

function setSession(L: WorldLayout, d: SaveData, persisted: boolean) {
  zones.dispose();
  moveOn = null;
  hideSolveCard();
  stopCam();
  ptrs.clear();
  mode = { kind: 'none' };
  preview = null;
  layout = L;
  save = persisted ? sanitize(d, L) : d;
  world = new World(L, save);
  zones = new ZoneCache(save.seed, L, () => (dirty = true));
  lastInteracted = null;
  if (save.cam && isFinite(save.cam.x) && isFinite(save.cam.zoom)) {
    cam = { ...save.cam, zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, save.cam.zoom)) };
  } else {
    cam = camFor(L.origin);
  }
  for (const z of world.openZones()) zones.request(z, true);
  lastInteracted = activeZone();
  if (isSingles(L)) {
    const cur = world.openZones()[0] ?? L.origin;
    L.setCurrent(L.levelOf(cur));
    cam = camFor(cur);
    lastInteracted = cur;
    prepareAfter(cur);
  }
  document.body.classList.toggle('in-singles', isSingles(L));
  dirty = true;
}


/** Singles: make the following level ahead of time, so a slower phone never waits for it. */
function prepareAfter(z: Zone) {
  const after = layout.next?.(z);
  if (after) zones.request(after);
}

/** Set while a solved Singles level is celebrated: goes to the next level right away. */
let moveOn: (() => void) | null = null;

/** Singles: after a solve, slide the next level in and fit it (each level can be a new size). */
function nextSingle(newlyOpen: Zone[]) {
  const L = layout;
  const next = newlyOpen[0];
  if (!isSingles(L) || !next) return;
  zones.request(next, true);
  prepareAfter(next);
  // Time Attack and Survival move on four times faster than Infinity (see pacing.ts)
  const { pause, slide: SLIDE_MS } = pacing(!!run, !!scene());
  const go = () => {
    window.clearTimeout(timer);
    if (moveOn === go) moveOn = null;
    if (layout !== L || !inGame) return;
    hideSolveCard();
    // a plain slide: the camera glides straight to the next level while the finished one
    // fades out and the next one fades in, so nothing pops on wide screens
    L.slideTo(L.levelOf(next), performance.now(), SLIDE_MS);
    lastInteracted = next;
    playCam([{ to: camFor(next), dur: SLIDE_MS }]);
    dirty = true;
    window.setTimeout(() => {
      if (layout !== L) return;
      L.endSlide();
      dirty = true;
    }, SLIDE_MS + 50);
  };
  const timer = window.setTimeout(go, pause);
  if (!run) moveOn = go;
}

async function startSession(d: SaveData, o: { seeded?: boolean } = {}) {
  menuStatus('');
  showLoading(t('building'));
  let L: WorldLayout;
  try {
    L = await makeLayout(d);
  } catch {
    hideLoading();
    menuStatus(t('buildFailed'));
    return;
  } finally {
    hideLoading();
  }
  seeded = !!o.seeded;
  setSession(L, d, !seeded);
  run = null;
  runPhase = null;
  renderSessionMode();
  inGame = true;
  document.body.classList.add('in-game');
  document.body.classList.remove('in-run');
  menuEl.hidden = true;
  renderHelpMode();
  saveNow();
  updateHud();
  // first visit (unless the lesson already taught it): How to play, then the controls card, then the countdown
  if (!save.seenHelp && !knowsSingles()) {
    nextCountdownSub = t('goExplore');
    openGuide();
  } else readyUp(d.solved.length ? t('welcomeBack') : t('goExplore'));
}

function endSession() {
  saveNow();
  inGame = false; // first, so closing the pause sheet doesn't start a countdown
  closeModals();
  resultsModal.hidden = true;
  stopCountdown();
  const style: PlayStyle = run ? run.style : 'infinity';
  const wasSeeded = seeded;
  seeded = false;
  run = null;
  runPhase = null;
  inGame = false;
  document.body.classList.remove('in-game', 'in-run');
  continueBtn.hidden = true;
  easierBtn.hidden = true;
  hideToast();
  menuEl.hidden = false;
  if (wasSeeded) showSeeded();
  else showStyle(style);
}

async function newGame(m: ModeId, opts: ModeOptions = {}) {
  const world = MODE_FAMILY[m] === 'world';
  const name = modeName(m, opts);
  if (
    summarize(m, opts) &&
    !(await askConfirm({
      title: t(world ? 'ask.freshWorld' : 'ask.startOver'),
      body: t(world ? 'ask.freshWorldBody' : 'ask.startOverBody', { name }),
      ok: t('ask.startFresh'),
      danger: true,
    }))
  )
    return;
  clearSave(m, opts);
  startSession(freshSave(m, opts));
}

// ---------- runs: Time Attack & Survival ----------
const countdownEl = $('#countdown');
let countdownTimer: number | undefined;
function stopCountdown() {
  window.clearTimeout(countdownTimer);
  countdownEl.hidden = true;
  countdownActive = false;
}
/** "3, 2, 1, Go" with the board visible but locked, then the run clock starts. */
function startCountdown(sub: string) {
  if (!inGame) return;
  stopCountdown();
  countdownActive = true;
  preview = null;
  mode = { kind: 'none' };
  ptrs.clear();
  dirty = true;
  countdownEl.hidden = false;
  countdownEl.querySelector('.countdown-sub')!.textContent = sub;
  const num = countdownEl.querySelector<HTMLElement>('.countdown-num')!;
  let n = 3;
  const step = () => {
    if (n < 0) {
      stopCountdown();
      lastTick = performance.now();
      return;
    }
    num.textContent = n > 0 ? String(n) : t('go');
    playEffect(n > 0 ? 'count' : 'go');
    scheduleFit();
    num.classList.remove('tick');
    void num.offsetWidth;
    num.classList.add('tick');
    countdownTimer = window.setTimeout(step, n > 0 ? 700 : 450);
    n--;
  };
  step();
}

async function startRun(r: RunState, resume?: SaveData) {
  seeded = false;
  const d = resume ?? { ...freshSave(r.mode, runOptions(r)), seenHelp: true };
  menuStatus('');
  showLoading(t('building'));
  let L: WorldLayout;
  try {
    L = await makeLayout(d);
  } catch {
    hideLoading();
    menuStatus(t('buildFailed'));
    return;
  } finally {
    hideLoading();
  }
  resultsModal.hidden = true;
  closeModals();
  setSession(L, d, !!resume);
  run = r;
  renderSessionMode();
  inGame = true;
  document.body.classList.add('in-game', 'in-run');
  menuEl.hidden = true;
  renderHelpMode();
  runPhase = 'live';
  saveNow();
  updateHud();
  readyUp(
    resume
      ? t('welcomeBack')
      : r.style === 'timeattack'
        ? t('readyTimeattack', { n: r.minutes ?? 0 })
        : t('readySurvival', { time: clock(r.clockMs) }),
  );
}

function floatText(z: Zone, text: string) {
  const [cx, cy] = zoneCenter(z);
  const b = canvas.getBoundingClientRect();
  let [x, y] = renderer.toScreen(cam, cx, cy);
  x = Math.min(Math.max(x, 60), renderer.w - 60);
  y = Math.min(Math.max(y, 120), renderer.h - 120);
  const el = document.createElement('div');
  el.className = 'float-bonus';
  el.textContent = text;
  el.style.left = `${x + b.left}px`;
  el.style.top = `${y + b.top}px`;
  document.body.append(el);
  window.setTimeout(() => el.remove(), 1400);
}

/** How much thinking a generated zone needs (see rating.ts); undefined until it is generated. */
function challengeOf(z: Zone): number | undefined {
  const p = zones.get(z);
  return p && (p.challenge ??= rate(p.clues, p.size).challenge);
}

function onRunSolved(z: Zone, newlyOpen: Zone[], ms: number) {
  if (!run) return;
  const bonus = creditSolve(run, z.size, ms, run.style === 'survival' ? challengeOf(z) : undefined);
  recordSolve(run.style, z.size, ms);
  for (const o of newlyOpen) zones.request(o, true);
  nextSingle(newlyOpen);
  floatText(z, run.style === 'survival' ? t('seconds', { n: Math.round(bonus / 1000) }) : `+${areaText(z.size * z.size)}`);
  const bigger = layout.expansionBanner ? newlyOpen.find((o) => !save.seenSizes.includes(o.size)) : undefined;
  solveSound(!!bigger);
  if (bigger) {
    save.seenSizes.push(bigger.size);
    showBanner(t('expands'), t('expandsSub', { size: `${bigger.size}×${bigger.size}` }));
  }
  saveNow();
  updateHud();
  if (navigator.vibrate) {
    try {
      navigator.vibrate(30);
    } catch {
      /* ignore */
    }
  }
}

function runPills(r: RunState): (string | [string, string])[] {
  return [
    [t(`style.${r.style}`), 'gold'],
    ...modePills(r.mode, runOptions(r)).map((p) => (typeof p === 'string' ? p : p[0])),
    ...(r.minutes ? [t('minutes', { n: r.minutes })] : []),
  ];
}

/** What the next solve pays: exact for the next level in Singles, typical for the smallest and biggest grids in World modes. */
function nextBonuses(n: number): [string, string][] {
  const row = (size: number, challenge?: number): [string, string] => [
    t('stat.nextBonus', { size: `${size}×${size}` }),
    t('seconds', { n: survivalBonusMs(size, n, challenge) / 1000 }),
  ];
  if (!isSingles(layout)) return [row(6), row(24)];
  const z = world.openZones()[0] ?? layout.levelZone(layout.current());
  return [row(z.size, challengeOf(z))];
}

function openRunPause() {
  if (!run) return;
  saveNow();
  showSeed();
  $('#run-pause-sub').innerHTML = pills(runPills(run));
  const rows: [string, string][] = [
    [t('stat.left'), clock(run.clockMs)],
    [t('stat.area'), areaText(runArea(run))],
    [t('stat.zones'), num(run.zones)],
    // Time Attack has no "time played": it is always the run length minus the time left
    ...(run.style === 'survival' ? [[t('stat.survived'), fmt(run.elapsedMs)] as [string, string]] : []),
    ...(run.style === 'survival'
      ? nextBonuses(run.zones + 1)
      : []),
  ];
  // one grid size solved (always so in Focused): best and average replace a one-row table
  const oneSize = solvedSizes(run.times ?? {}) === 1;
  if (oneSize) rows.push(...bestAndAverage(run.times ?? {}));
  $('#run-pause-stats').innerHTML = statGrid(rows);
  $('#run-pause-sizes').innerHTML = oneSize ? '' : sizeTable(run.times ?? {});
  $('#btn-run-quit').textContent = t(run.style === 'survival' ? 'saveAndQuit' : 'quit');
  $('#btn-run-surrender').hidden = run.style !== 'survival';
  runPauseModal.hidden = false;
}

function endRun(surrendered = false) {
  if (!run || runPhase === 'over') return; // once per run: the placed cells are banked below
  run.clockMs = 0;
  // cells covered on the unsolved zone(s) count too, right or wrong
  run.area += placedArea(save);
  runPhase = 'over';
  stopCountdown();
  preview = null;
  mode = { kind: 'none' };
  const key = recordKey(run.style, run.mode, runOptions(run), run.minutes);
  const previous = getRecord(key);
  const isBest = submitRecord(run);
  recordRunEnd(run.style);
  if (run.style === 'survival') clearSurvival(run.mode, runOptions(run));
  closeModals();
  showResults(run, isBest, previous, surrendered);
  updateHud();
}

function showResults(r: RunState, isBest: boolean, previous: ReturnType<typeof getRecord>, surrendered = false) {
  $('#results-badge').hidden = !isBest;
  $('#results-kicker').innerHTML = pills([...runPills(r), ...(surrendered ? [[t('surrendered'), 'dim'] as [string, string]] : [])]);
  $('#results-kicker').className = 'results-kicker pill-row results-pills';
  const sizes = Object.keys(r.bySize).map(Number).sort((a, b) => a - b);
  const items: (string | [string, string])[] = [];
  if (r.style === 'timeattack') {
    $('#results-score').textContent = areaText(r.area);
    $('#results-caption').textContent = t('ofCleared');
    items.push(zonesText(r.zones));
  } else {
    $('#results-score').textContent = fmt(r.elapsedMs);
    $('#results-caption').textContent = t('ofSurvived');
    items.push(areaText(r.area), zonesText(r.zones));
  }
  if (!isBest && previous)
    items.push([t('bestScore', { score: r.style === 'timeattack' ? areaText(previous.area) : fmt(previous.survivedMs ?? 0) }), 'gold']);
  $('#results-pills').innerHTML = pills(items);
  // a table with one row would only repeat the score, the zone count and the title
  $('#results-sizes').innerHTML = sizes.length >= 2
    ? `<table><thead><tr><th>${t('grid')}</th><th>${t('solved')}</th><th>${t('areaCol')}</th></tr></thead><tbody>${sizes
        .map((n) => `<tr><td>${n}×${n}</td><td>${r.bySize[n]}</td><td>${areaText(n * n * r.bySize[n])}</td></tr>`)
        .join('')}</tbody></table>`
    : sizes.length
      ? ''
      : `<p class="muted">${t('noneCleared')}</p>`;
  // a picture of exactly the zones this run solved, in the illustrated themes
  const cleared = sizes.flatMap((n) => Array<number>(r.bySize[n]).fill(n));
  const s = scene();
  const art = $('#results-art');
  art.hidden = !s || !cleared.length;
  art.innerHTML = s && cleared.length ? s.results(cleared) : '';
  resultsModal.hidden = false;
  playEffect(isBest ? 'best' : 'end');
  scheduleFit();
}

$('#btn-run-resume').addEventListener('click', closeModals);
$('#btn-run-restart').addEventListener('click', async () => {
  if (!run) return;
  if (!(await askConfirm({ title: t('ask.restart'), body: t('ask.restartBody'), ok: t('restart'), danger: true })))
    return;
  if (!run) return;
  const r = run;
  if (r.style === 'survival') clearSurvival(r.mode, runOptions(r));
  runPauseModal.hidden = true;
  startRun(newRun(r.style, r.mode, runOptions(r), r.minutes));
});
$('#btn-run-quit').addEventListener('click', async () => {
  if (!run) return;
  if (
    run.style === 'timeattack' &&
    !(await askConfirm({ title: t('ask.leaveRun'), body: t('ask.leaveRunBody'), ok: t('leave'), danger: true }))
  )
    return;
  endSession();
});
$('#btn-run-surrender').addEventListener('click', async () => {
  if (!run || run.style !== 'survival') return;
  if (
    !(await askConfirm({
      title: t('ask.surrender'),
      body: t('ask.surrenderBody'),
      ok: t('surrender'),
      danger: true,
    }))
  )
    return;
  if (!run) return;
  runPauseModal.hidden = true;
  endRun(true);
});
$('#btn-again').addEventListener('click', () => {
  if (!run) return;
  const r = run;
  startRun(newRun(r.style, r.mode, runOptions(r), r.minutes));
});
$('#btn-results-menu').addEventListener('click', endSession);

// ---------- menu ----------
const menuEl = $('#menu');
let menuStyle: PlayStyle | null = null;
/** The extra home-menu pages (none while home or a play style is shown). */
let menuPage: 'profile' | 'seeded' | null = null;
const MENU_SCREENS = ['#menu-setup', '#menu-home', '#menu-style', '#menu-profile', '#menu-seeded'];
function showScreen(id: string) {
  for (const s of MENU_SCREENS) $(s).hidden = s !== id;
  if (id !== '#menu-setup') $('#setup-themes').innerHTML = ''; // Profile has the only theme cards from here on
  menuEl.dataset.screen = id.slice(6); // '#menu-home' → 'home'
  menuStatus('');
  menuEl.scrollTop = 0;
  scheduleFit();
}
function menuStatus(msg: string) {
  $('#menu-status').textContent = msg;
}
/** The loading mark over everything, for waits such as building a world. Shown only if the wait is noticeable. */
const loadingEl = $('#loading');
let loadingTimer: number | undefined;
function showLoading(text: string) {
  window.clearTimeout(loadingTimer);
  loadingTimer = window.setTimeout(() => {
    $('#loading .loading-art').innerHTML = brandArt();
    $('#loading .loading-text').textContent = text;
    loadingEl.hidden = false;
  }, 150);
}
function hideLoading() {
  window.clearTimeout(loadingTimer);
  loadingEl.hidden = true;
}
function ago(at: number) {
  const m = Math.round((Date.now() - at) / 60000);
  if (m < 1) return t('justNow');
  if (m < 60) return t('minAgo', { n: m });
  const h = Math.round(m / 60);
  if (h < 24) return t('hoursAgo', { n: h });
  return t('daysAgo', { n: Math.round(h / 24) });
}

function showHome() {
  menuStyle = null;
  menuPage = null;
  renderResumeLast();
  showScreen('#menu-home');
}

/** The Infinity save played last, in any mode. */
function lastPlayed(): { mode: ModeId; opts: ModeOptions; text: [string, string] } | null {
  const [last] = MODE_IDS
    .flatMap((mode) => savedOptions(mode).map((x) => ({ mode, ...x })))
    .sort((a, b) => b.summary.lastPlayed - a.summary.lastPlayed);
  if (!last) return null;
  const { mode, opts } = last;
  const solved = last.summary.zonesSolved;
  const text: [string, string] =
    MODE_FAMILY[mode] === 'singles' ? [t('continueLevel', { n: solved + 1 }), modeName(mode, opts)] : [t('continueMode', { mode: t(`mode.${mode}`) }), t('nSolved', { n: solved })];
  return { mode, opts, text };
}
const resumeLast = $('#btn-resume-last');
/** Main menu: one tap back into the last Infinity game. Hidden until there is one. */
function renderResumeLast() {
  const last = lastPlayed();
  resumeLast.hidden = !last;
  if (!last) return;
  resumeLast.querySelector('.resume-name')!.textContent = last.text[0];
  resumeLast.querySelector('.resume-line')!.textContent = last.text[1];
}
resumeLast.addEventListener('click', () => {
  const last = lastPlayed();
  const d = last && loadSave(last.mode, last.opts);
  if (d) startSession(d);
});

function showStyle(style: PlayStyle) {
  menuStyle = style;
  menuPage = null;
  showScreen('#menu-style');
  $('#style-title').textContent = t(`style.${style}`);
  $('#style-pitch').textContent = t(`pitch.${style}`);
  $('#infinity-panel').hidden = style !== 'infinity';
  $('#run-panel').hidden = style === 'infinity';
  if (style === 'infinity') renderInfinity();
  else renderRunPanel();
  menuEl.scrollTop = 0;
}

/** 2×2 animated mode cards: Singles on top, World below. */
function renderModeCards(container: HTMLElement, opts: { selected?: ModeId; saved?: (m: ModeId) => boolean }) {
  container.innerHTML = MODE_ROWS.map(
    (row) => `<div class="family"><div class="family-label">${t(`family.${row.family}`)}</div><div class="family-row">${row.modes
      .map(
        (m) => `<button class="mode-tile" data-mode="${m}" aria-pressed="${opts.selected === m}">
          <span class="saved-dot" ${opts.saved?.(m) ? '' : 'hidden'} title="${t('savedGame')}"></span>
          ${modeArt(m)}
          <div class="mode-tile-name">${t(`mode.${m}`)}</div>
          <div class="mode-tile-hook">${t(`hook.${m}`)}</div>
        </button>`,
      )
      .join('')}</div></div>`,
  ).join('');
  scheduleFit();
}

// ----- Infinity: cards open a mode sheet with Continue / New -----
function renderInfinity() {
  renderModeCards($('#infinity-panel'), { saved: (m) => savedOptions(m).length > 0 });
}
$('#infinity-panel').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('.mode-tile');
  if (b) openModeSheet(b.dataset.mode as ModeId);
});

/** The option of the mode sheet (only the field that matters for the mode). */
let sheetMode: ModeId = 'classic';
let sheetPick: ModeOptions = { difficulty: 'easy', size: 8 };
const sheetOpts = (): ModeOptions => saveOptions({ mode: sheetMode, ...sheetPick });
function openModeSheet(m: ModeId) {
  sheetMode = m;
  // open on the most recently played option of this mode
  const last = savedOptions(m)[0]?.opts;
  if (last) sheetPick = { ...sheetPick, ...last };
  $('#mode-sheet-art').innerHTML = modeArt(m);
  $('#mode-sheet-title').textContent = t(`mode.${m}`);
  $('#mode-sheet-desc').textContent = t(`desc.${m}`);
  renderSheet();
  modeSheet.hidden = false;
  scheduleFit();
}
/** Save pills, Continue / delete / New and the option picker, for the selected option. */
function renderSheet() {
  const m = sheetMode;
  const sum = summarize(m, sheetOpts());
  $('#mode-sheet-save').innerHTML = sum
    ? pills([
        // the option (difficulty or grid size) is the one highlighted in the picker below
        [MODE_FAMILY[m] === 'singles' ? t('level', { n: sum.zonesSolved + 1 }) : t('nSolved', { n: sum.zonesSolved }), 'gold'],
        ...(m === 'mosaic' ? [formatMetres(sum.farthestM)] : m === 'journey' ? [t('depth', { n: sum.deepest || 1 })] : []),
        t('played', { time: fmt(sum.totalPlayMs) }),
        [ago(sum.lastPlayed), 'dim'],
      ])
    : pills([[t('notStarted'), 'dim']]);
  $('#mode-continue-row').hidden = !sum;
  $('#btn-mode-new').textContent = t(sum ? 'new' : 'start');
  $('#btn-mode-new').className = sum ? 'secondary' : 'primary';
  renderSheetOption();
}
/** Classic picks a difficulty, Focused a grid size, each with its own save (gold dot). */
function renderSheetOption() {
  const box = $('#mode-sheet-option');
  box.hidden = MODE_FAMILY[sheetMode] !== 'singles';
  if (box.hidden) return;
  const seg = $('#mode-sheet-option-seg');
  const saved = new Set(savedOptions(sheetMode).map((x) => modeVariant(sheetMode, x.opts)));
  const dot = (o: ModeOptions) => (saved.has(modeVariant(sheetMode, o)) ? `<span class="seg-dot" title="${t('savedGame')}"></span>` : '');
  if (sheetMode === 'classic') {
    $('#mode-sheet-option-label').textContent = t('challenge');
    seg.innerHTML = DIFFICULTIES.map(
      (d) =>
        `<button class="seg-btn" data-diff="${d}" role="radio" aria-checked="${sheetPick.difficulty === d}">${t(`difficulty.${d}`)}${dot({ difficulty: d })}</button>`,
    ).join('');
  } else {
    $('#mode-sheet-option-label').textContent = t('grid');
    seg.innerHTML = FOCUSED_SIZES.map(
      (n) => `<button class="seg-btn" data-size="${n}" role="radio" aria-checked="${sheetPick.size === n}">${n}×${n}${dot({ size: n })}</button>`,
    ).join('');
  }
}
$('#mode-sheet-option-seg').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('.seg-btn');
  if (!b) return;
  if (b.dataset.diff) sheetPick.difficulty = b.dataset.diff as Difficulty;
  if (b.dataset.size) sheetPick.size = Number(b.dataset.size);
  renderSheet();
});
$('#btn-mode-continue').addEventListener('click', () => {
  const d = loadSave(sheetMode, sheetOpts());
  if (!d) return;
  modeSheet.hidden = true;
  startSession(d);
});
$('#btn-mode-new').addEventListener('click', () => {
  modeSheet.hidden = true;
  newGame(sheetMode, sheetOpts());
});
$('#btn-mode-delete').addEventListener('click', async () => {
  const m = sheetMode;
  const opts = sheetOpts();
  const name = modeName(m, opts);
  if (!(await askConfirm({ title: t('ask.deleteSave'), body: t('ask.deleteSaveBody', { name }), ok: t('delete'), danger: true })))
    return;
  clearSave(m, opts);
  renderSheet();
  renderInfinity();
});

// ----- Time Attack & Survival setup: the same cards pick the mode -----
const prefs = loadPrefs();
const choice = (): RunChoice => (menuStyle === 'timeattack' ? prefs.timeattack : prefs.survival);
const choiceOptions = (c: RunChoice): ModeOptions => ({ difficulty: c.difficulty, size: c.size });
function setChecked(container: HTMLElement, attr: string, value: string) {
  container.querySelectorAll<HTMLElement>('.seg-btn').forEach((b) => b.setAttribute('aria-checked', String(b.dataset[attr] === value)));
}
function renderRunPanel() {
  const style = menuStyle as RunStyle;
  const c = choice();
  const opts = choiceOptions(c);
  renderModeCards($('#run-cards'), { selected: c.mode });
  $('#run-size-field').hidden = c.mode !== 'focused';
  setChecked($('#run-sizes'), 'size', String(c.size));
  $('#run-diff-field').hidden = c.mode !== 'classic';
  setChecked($('#run-diffs'), 'diff', c.difficulty);
  $('#run-minutes-field').hidden = style !== 'timeattack';
  setChecked($('#run-minutes'), 'minutes', String(c.minutes));
  $('#run-start-row').hidden = style !== 'survival';
  if (style === 'survival') $('#run-start-time').innerHTML = pills([[clock(survivalStartMs(c.mode, opts)), 'gold']]);
  const rec = getRecord(recordKey(style, c.mode, opts, style === 'timeattack' ? c.minutes : undefined));
  $('#run-best').innerHTML = rec
    ? pills(
        style === 'timeattack'
          ? [[areaText(rec.area), 'gold'], zonesText(rec.zones)]
          : [[fmt(rec.survivedMs ?? 0), 'gold'], areaText(rec.area), zonesText(rec.zones)],
      )
    : pills([[t('noRecord'), 'dim']]);
  const slot = style === 'survival' ? loadSurvival(c.mode, opts) : null;
  $('#sv-saved').hidden = !slot;
  $('#btn-run-start').hidden = !!slot;
  if (slot)
    $('#sv-saved-pills').innerHTML = pills([
      [t('timeLeft', { time: clock(slot.run.clockMs) }), 'gold'],
      areaText(slot.run.area + placedArea(slot.save)),
      zonesText(slot.run.zones),
      t('timeSurvived', { time: fmt(slot.run.elapsedMs) }),
    ]);
}
/** The choices of the run setup; renderRunPanel marks the current ones. */
function renderRunOptions() {
  $('#run-sizes').innerHTML = FOCUSED_SIZES.map((n) => `<button class="seg-btn" data-size="${n}" role="radio">${n}×${n}</button>`).join('');
  $('#run-diffs').innerHTML = DIFFICULTIES.map((d) => `<button class="seg-btn" data-diff="${d}" role="radio">${t(`difficulty.${d}`)}</button>`).join('');
  $('#run-minutes').innerHTML = TA_MINUTES.map((n) => `<button class="seg-btn" data-minutes="${n}" role="radio">${t('minutes', { n })}</button>`).join('');
}
renderRunOptions();
function updateChoice(change: (c: RunChoice) => void) {
  change(choice());
  savePrefs(prefs);
  renderRunPanel();
}
$('#run-cards').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('.mode-tile');
  if (b) updateChoice((c) => (c.mode = b.dataset.mode as ModeId));
});
const segClick = (id: string, apply: (b: HTMLElement) => void) =>
  $(id).addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.seg-btn');
    if (b) apply(b);
  });
segClick('#run-sizes', (b) => updateChoice((c) => (c.size = Number(b.dataset.size))));
segClick('#run-diffs', (b) => updateChoice((c) => (c.difficulty = b.dataset.diff as Difficulty)));
segClick('#run-minutes', (b) => updateChoice((c) => (c.minutes = Number(b.dataset.minutes))));
$('#btn-run-start').addEventListener('click', () => {
  const c = choice();
  startRun(newRun(menuStyle as RunStyle, c.mode, choiceOptions(c), c.minutes));
});
$('#btn-sv-continue').addEventListener('click', () => {
  const c = choice();
  const slot = loadSurvival(c.mode, choiceOptions(c));
  if (slot) startRun(slot.run, slot.save);
});
$('#btn-sv-delete').addEventListener('click', async () => {
  const c = choice();
  const name = modeName(c.mode, choiceOptions(c));
  if (!(await askConfirm({ title: t('ask.deleteRun'), body: t('ask.deleteRunBody', { name }), ok: t('delete'), danger: true })))
    return;
  clearSurvival(c.mode, choiceOptions(c));
  renderRunPanel();
});
$('#btn-sv-new').addEventListener('click', async () => {
  const c = choice();
  if (!(await askConfirm({ title: t('ask.newRun'), body: t('ask.newRunBody'), ok: t('ask.newRunOk'), danger: true })))
    return;
  clearSurvival(c.mode, choiceOptions(c));
  startRun(newRun('survival', c.mode, choiceOptions(c)));
});

document.querySelectorAll<HTMLButtonElement>('.style-btn[data-style]').forEach((b) =>
  b.addEventListener('click', () => showStyle(b.dataset.style as PlayStyle)),
);
$('#btn-back').addEventListener('click', showHome);

// ---------- seeded: play any world from its code, never saved or counted ----------
const seedInput = $<HTMLInputElement>('#seed-input');
const seedPlay = $<HTMLButtonElement>('#btn-seed-play');
function showSeeded() {
  menuStyle = null;
  menuPage = 'seeded';
  showScreen('#menu-seeded');
  renderSeedPreview();
}
function renderSeedPreview() {
  const code = seedInput.value.trim();
  const p = code ? parseSeedCode(code) : null;
  seedPlay.disabled = !p;
  if (!code) return setHtml($('#seed-preview'), '');
  if (!p) return setHtml($('#seed-preview'), pills([[t('badSeed'), 'dim']]));
  setHtml(
    $('#seed-preview'),
    pills([
      ...modePills(p.mode, p.opts),
      ...(p.version !== SCHEMA ? [[t('oldSeed'), 'dim'] as [string, string]] : []),
    ]),
  );
}
function playSeed() {
  const p = parseSeedCode(seedInput.value);
  if (!p) return;
  seedInput.blur();
  startSession({ ...freshSave(p.mode, p.opts), seed: p.seed, seenHelp: true }, { seeded: true });
}
seedInput.addEventListener('input', renderSeedPreview);
seedInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') playSeed();
});
seedPlay.addEventListener('click', playSeed);
$('#btn-seeded').addEventListener('click', showSeeded);
$('#btn-seeded-back').addEventListener('click', showHome);

// ---------- profile: all-time statistics ----------
function showProfile() {
  menuStyle = null;
  menuPage = 'profile';
  showScreen('#menu-profile');
  renderProfile();
}
function renderProfile() {
  const p = loadProfile();
  const runs = p.runs.timeattack + p.runs.survival;
  $('#profile-since').textContent = p.zonesSolved
    ? t('since', { date: longDate(p.since) })
    : t('noStats');
  $('#profile-grid').innerHTML = statGrid([
    [t('stat.zones'), num(p.zonesSolved)],
    [t('stat.area'), areaText(p.area)],
    [t('stat.solving'), fmt(p.totalSolveMs)],
    [t('stat.average'), p.zonesSolved ? fmt(p.totalSolveMs / p.zonesSolved) : '–'],
    [t('stat.runs'), num(runs)],
    [t('stat.played'), fmt(p.totalPlayMs)],
  ]);
  $('#profile-styles').innerHTML = pills(
    (['infinity', 'timeattack', 'survival'] as PlayStyle[]).map((s) => [`${t(`style.${s}`)} ${num(p.byStyle[s])}`, p.byStyle[s] ? 'gold' : 'dim']),
  );
  $('#profile-sizes').innerHTML = sizeTable(p.bySize);
  renderLanguagePickers();
  renderThemePicker();
}

/** The illustrated theme's pictures behind the menu and on the pause sheets; empty in a plain theme. */
function renderScene() {
  const s = scene();
  $('#menu-scene').innerHTML = s ? s.menu() : '';
  document.querySelectorAll('.scene-banner').forEach((el) => (el.innerHTML = s ? s.pause() : ''));
}
/** Redraw the art on screen in the current theme: the logo, the open mode sheet, the mode cards. */
function refreshArt() {
  $('#menu-logo').innerHTML = brandArt();
  renderScene();
  if (!modeSheet.hidden) $('#mode-sheet-art').innerHTML = modeArt(sheetMode);
  if (menuStyle === 'infinity') renderInfinity();
  else if (menuStyle) renderRunPanel();
}

// ----- Language pickers (Profile and the welcome screen) -----
const languagePickers = document.querySelectorAll<HTMLSelectElement>('.language-picker');
function renderLanguagePickers() {
  const picked = pickedLanguage();
  const options =
    `<option value="">${esc(t('deviceLanguage', { name: LANGUAGES[deviceLanguage()].name }))}</option>` +
    Object.entries(LANGUAGES)
      .map(([code, l]) => `<option value="${esc(code)}" lang="${esc(code)}">${esc(l.name)}</option>`)
      .join('');
  for (const el of languagePickers) {
    el.innerHTML = options;
    el.value = picked ?? '';
  }
}
for (const el of languagePickers) el.addEventListener('change', () => pickLanguage(el.value || null));
// the device's language changed while the game is open
window.addEventListener('languagechange', applyLanguage);
/** Write everything on screen again in the new language (index.html's own texts already are). */
onLanguageChange(() => {
  dirty = true;
  renderSoundSwitches();
  renderRunOptions();
  if (lesson) {
    if (world.status(layout.origin) === 'solved') finishLesson();
    else renderLesson();
  } else if (inGame) {
    renderSessionMode();
    renderHelpMode();
    updateHud();
    if (!pauseModal.hidden || !runPauseModal.hidden) openPause();
    if (!coachModal.hidden) openCoach();
  } else if (menuPage === 'profile') renderProfile();
  else if (menuPage === 'seeded') renderSeedPreview();
  else if (menuStyle) showStyle(menuStyle);
  else if (menuEl.dataset.screen === 'setup') showSetup();
  else renderResumeLast();
  if (!modeSheet.hidden) openModeSheet(sheetMode);
  scheduleFit();
});

// ----- Theme picker (Profile): each card is a small preview drawn in its own theme -----
/** The CSS variables a picker card needs to show a theme, independent of the theme in use. */
function themeCardVars(t: Theme): string {
  const b = t.board;
  const v: Record<string, string> = {
    '--tc-bg': t.ui.bg,
    '--tc-text': t.ui.text,
    '--tc-line': t.ui.line,
    '--tc-cell': b.cell,
    '--tc-clue': b.cellClue,
    '--tc-board-text': b.text,
    '--tc-ink': b.ink,
    '--tc-radius': String(b.radius),
    '--tc-weight': String(t.fonts.numbersWeight),
    '--tc-display': t.fonts.display,
    '--tc-numbers': t.fonts.numbers,
  };
  return Object.entries(v)
    .map(([k, x]) => `${k}:${x}`)
    .join(';');
}
/** Fill a radio group with theme cards; the previews need each theme's own fonts. */
function renderThemeCards(box: HTMLElement, themes: Theme[]) {
  const active = currentTheme().id;
  const piece = (cls: string, colour: string, n: number) => `<span class="tc-piece ${cls}" style="--c:${colour}">${n}</span>`;
  box.innerHTML = themes
    .map((theme) => {
      const p = theme.board.pieces;
      const board =
        piece('tc-a', p[0], 2) +
        piece('tc-b', p[3], 2) +
        '<span class="tc-cell"></span><span class="tc-cell"></span>' +
        piece('tc-c', p[2], 3) +
        '<span class="tc-cell tc-clue">3</span><span class="tc-cell"></span><span class="tc-cell"></span>';
      const on = theme.id === active;
      return `<button class="theme-card" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" data-theme-id="${esc(theme.id)}" data-style="${esc(theme.board.pieceStyle)}" style="${esc(themeCardVars(theme))}">
        <span class="tc-board" aria-hidden="true">${board}</span>
        <span class="tc-name">${esc(themeName(theme))}</span>
        <span class="tc-check" aria-hidden="true">✓</span>
      </button>`;
    })
    .join('');
  // the previews are only true to life in their own fonts (each is a small file)
  for (const theme of themes) void loadThemeFonts(theme);
  scheduleFit();
}
const renderThemePicker = () => renderThemeCards($('#theme-picker'), allThemes());
/** Make a group of theme cards work: click, or move the choice with the arrow keys. */
function wireThemeCards(box: HTMLElement, themes: () => Theme[]) {
  const choose = (id: string) => {
    chooseTheme(id);
    if (menuPage === 'profile') renderProfile(); // the cards, and the area in the new theme's unit
    else renderThemeCards(box, themes());
    box.querySelector<HTMLElement>(`[data-theme-id="${CSS.escape(id)}"]`)?.focus();
  };
  box.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.theme-card');
    if (b?.dataset.themeId) choose(b.dataset.themeId);
  });
  box.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const ids = themes().map((x) => x.id);
    choose(ids[(ids.indexOf(currentTheme().id) + step + ids.length) % ids.length]);
  });
}
function chooseTheme(id: string) {
  if (id === currentTheme().id) return;
  applyTheme(id);
  saveThemeId(id);
}
wireThemeCards($('#theme-picker'), allThemes);
$('#btn-profile').addEventListener('click', showProfile);
$('#btn-profile-back').addEventListener('click', showHome);
$('#btn-delete-stats').addEventListener('click', async () => {
  const ok = await askConfirm({
    title: t('ask.deleteStats'),
    body: t('ask.deleteStatsBody'),
    ok: t('delete'),
    danger: true,
  });
  if (!ok) return;
  deleteStatistics();
  clearRecords();
  renderProfile();
  menuStatus(t('statsDeleted'));
});
$('#btn-reset-progress').addEventListener('click', async () => {
  const ok = await askConfirm({
    title: t('ask.reset'),
    body: t('ask.resetBody'),
    ok: t('ask.resetOk'),
    danger: true,
  });
  if (!ok) return;
  resetProgress();
  renderProfile();
  menuStatus(t('progressReset'));
});

// ---------- first run: a welcome screen, then the guided puzzle ----------
/** 'skipped' or 'learned' once the player has been through the first run. */
const FIRST_RUN_KEY = `${PREFIX}first-run`;
const learned = () => kv.get(FIRST_RUN_KEY) === 'learned';
/** The lesson covers all of Singles. The World modes still explain moving around and unlocking. */
const knowsSingles = () => learned() && isSingles(layout);
/** Nothing was ever played on this device, and the first run was not finished or skipped. */
function isNewPlayer(): boolean {
  const p = loadProfile();
  return kv.get(FIRST_RUN_KEY) === null && !lastPlayed() && !p.zonesSolved && !p.totalPlayMs;
}
/** The welcome screen offers the illustrated themes; Profile has them all. */
const setupThemes = () => allThemes().filter((x) => x.scene);
function showSetup() {
  menuStyle = null;
  menuPage = null;
  renderLanguagePickers();
  renderThemeCards($('#setup-themes'), setupThemes());
  showScreen('#menu-setup');
}
wireThemeCards($('#setup-themes'), setupThemes);

const lessonEl = $('#lesson');
const lessonCard = $('#lesson-card');
const lessonHint = $('#lesson-hint');
/** why the last try was not placed; shown until the next try */
let lessonNote: LessonLine | null = null;
/** when the player last did something: the pointer waits a while before helping again */
let lessonActedAt = 0;
const LESSON_IDLE_MS = 7000;

function startLesson() {
  const d = freshSave('focused', { size: LESSON_PUZZLE.size });
  setSession(createFocusedLayout(LESSON_PUZZLE.size), d, false);
  zones.put(layout.origin, LESSON_PUZZLE);
  seeded = false;
  run = null;
  runPhase = null;
  lesson = true;
  lessonNote = null;
  inGame = true;
  document.body.classList.add('in-game', 'in-lesson');
  document.body.classList.remove('in-run');
  menuEl.hidden = true;
  lessonEl.hidden = false;
  renderLesson();
  cam = lessonCam();
}
/** Fit the board into the space the lesson card leaves: above it, or beside it on a phone held sideways. */
function lessonCam(): Camera {
  const z = layout.origin;
  const card = lessonCard.getBoundingClientRect();
  const beside = card.left > renderer.w / 2;
  const x1 = beside ? card.left : renderer.w;
  const y0 = beside ? 0 : $('#btn-lesson-skip').getBoundingClientRect().bottom;
  const y1 = beside ? renderer.h : card.top;
  const zoom = Math.max(MIN_PLAY_ZOOM, Math.min(MAX_ZOOM, Math.min(x1 - 24, y1 - y0 - 24) / (z.size + 0.6)));
  const [cx, cy] = zoneCenter(z);
  return { x: cx - (x1 / 2 - renderer.w / 2) / zoom, y: cy - ((y0 + y1) / 2 - renderer.h / 2) / zoom, zoom };
}
function renderLesson() {
  if (world.status(layout.origin) === 'solved') return;
  lessonActedAt = performance.now();
  const step = lessonStep(world.rects(layout.origin.key));
  lessonCard.classList.toggle('oops', !!lessonNote || step.id === 'misfit');
  $('#lesson-text').textContent = say(lessonNote ?? step);
  $('#lesson-done').hidden = true;
  $('#btn-lesson-skip').hidden = false;
}
/** Keep the moving finger over the next rectangle (or the number to tap). */
function placeLessonHint(now: number) {
  const step = lessonStep(world.rects(layout.origin.key));
  const q = step.target;
  const waiting = step.id === 'fill' && now - lessonActedAt < LESSON_IDLE_MS;
  lessonHint.hidden = !q || waiting || mode.kind === 'draw' || world.status(layout.origin) === 'solved';
  if (lessonHint.hidden || !q) return;
  const [x, y] = renderer.toScreen(cam, layout.origin.x0 + q.c, layout.origin.y0 + q.r);
  const st = lessonHint.style;
  st.left = `${x}px`;
  st.top = `${y}px`;
  st.width = `${q.w * cam.zoom}px`;
  st.height = `${q.h * cam.zoom}px`;
  st.setProperty('--cell', `${cam.zoom}px`);
  lessonHint.classList.toggle('tap', step.id === 'misfit');
}
function finishLesson() {
  kv.set(FIRST_RUN_KEY, 'learned');
  lessonNote = null;
  lessonCard.classList.remove('oops');
  $('#lesson-text').textContent = say({ id: 'done' });
  $('#lesson-done').hidden = false;
  $('#btn-lesson-skip').hidden = true;
  // someone replaying it already has games: only the menu makes sense then
  $('#btn-lesson-play').hidden = !!lastPlayed();
  $('#btn-lesson-menu').textContent = lastPlayed() ? t('backToMenu') : t('lesson.allModes');
}
function closeLesson() {
  lesson = false;
  inGame = false;
  lessonEl.hidden = true;
  document.body.classList.remove('in-game', 'in-lesson');
}
function leaveLesson() {
  closeLesson();
  if (kv.get(FIRST_RUN_KEY) === null) kv.set(FIRST_RUN_KEY, 'skipped');
  menuEl.hidden = false;
  showHome();
}
$('#btn-setup-learn').addEventListener('click', startLesson);
$('#btn-setup-skip').addEventListener('click', () => {
  kv.set(FIRST_RUN_KEY, 'skipped');
  showHome();
});
$('#btn-replay-lesson').addEventListener('click', startLesson);
$('#btn-lesson-skip').addEventListener('click', leaveLesson);
$('#btn-lesson-menu').addEventListener('click', leaveLesson);
$('#btn-lesson-play').addEventListener('click', () => {
  closeLesson();
  void startSession(freshSave('classic', { difficulty: 'easy' }));
});

// ---------- sound: the switches on the Profile screen and both pause sheets, and button clicks ----------
function renderSoundSwitches() {
  const on = soundSettings();
  const note = '<path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" />';
  const speaker = '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" /><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />';
  const items = [
    ['music', t('music'), note],
    ['effects', t('effects'), speaker],
  ] as const;
  const html = items
    .map(
      ([id, label, icon]) =>
        `<button class="sound-btn" role="switch" aria-checked="${on[id]}" data-sound="${id}"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">${icon}${on[id] ? '' : '<path d="M4 4l16 16" />'}</svg><span>${label}</span></button>`,
    )
    .join('');
  document.querySelectorAll<HTMLElement>('.sound-switches').forEach((el) => {
    el.setAttribute('aria-label', t('sound'));
    el.innerHTML = html;
  });
}
document.querySelectorAll<HTMLElement>('.sound-switches').forEach((el) =>
  el.addEventListener('click', (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('.sound-btn')?.dataset.sound as 'music' | 'effects' | undefined;
    if (!id) return;
    setSound({ [id]: !soundSettings()[id] });
    renderSoundSwitches();
    el.querySelector<HTMLElement>(`[data-sound="${id}"]`)?.focus();
  }),
);
// Undo has its own sound
document.addEventListener(
  'click',
  (e) => {
    const b = (e.target as Element).closest?.('button');
    if (b && !b.classList.contains('toast-action')) playEffect('click');
  },
  true,
);
renderSoundSwitches();
setMusicTheme(currentTheme().id);
setupAudio();

// ---------- phone apps: back button and backgrounding ----------
/** Android back: close what is on top, pause a game, step back in the menu; false = leave the app. */
function handleBack(): boolean {
  if (!confirmModal.hidden) {
    settleConfirm(false);
    return true;
  }
  if (lesson) {
    leaveLesson();
    return true;
  }
  if (inGame) {
    if (!resultsModal.hidden) endSession();
    else if (anyModalOpen()) closeModals();
    else openPause(); // ignored during the 3, 2, 1 countdown
    return true;
  }
  if (!modeSheet.hidden) {
    modeSheet.hidden = true;
    return true;
  }
  if (anyModalOpen()) {
    closeModals();
    return true;
  }
  if (menuStyle || menuPage) {
    showHome();
    return true;
  }
  return false;
}
void setupNative({ back: handleBack, save: saveNow });

// ---------- main loop ----------
let lastTick = performance.now();
let hudAcc = 0;
let saveAcc = 0;
const AUTOSAVE_MS = 5000;
function frame(now: number) {
  const dt = Math.min(1000, now - lastTick);
  lastTick = now;
  if (inGame && run) {
    if (runPhase === 'live' && !countdownActive && !document.hidden && !anyModalOpen()) {
      const secondsLeft = Math.ceil(run.clockMs / 1000);
      run.clockMs -= dt;
      // a tick for each of the last ten seconds
      const left = Math.ceil(run.clockMs / 1000);
      if (left !== secondsLeft && left > 0 && left <= 10) playEffect('low');
      run.elapsedMs += dt;
      addPlayTime(dt);
      const z = zoneClock();
      if (z) save.timers[z.key] += dt;
      if (run.style === 'survival') {
        saveAcc += dt;
        if (saveAcc > 2000) {
          saveAcc = 0;
          saveNow();
        }
      }
      if (run.clockMs <= 0) endRun();
    }
  } else if (inGame && !countdownActive && !document.hidden && !anyModalOpen()) {
    save.stats.totalPlayMs += dt;
    if (!seeded && !lesson) addPlayTime(dt);
    const z = timerRunning();
    if (z) save.timers[z.key] += dt;
    // autosave so a reload never loses more than a few seconds of clock
    saveAcc += dt;
    if (saveAcc > AUTOSAVE_MS) {
      saveAcc = 0;
      saveNow();
    }
  }
  if (camAnim) {
    const t = Math.min(1, (now - camAnim.t0) / camAnim.dur);
    const e = ease(t);
    const { from, to } = camAnim;
    cam.x = from.x + (to.x - from.x) * e;
    cam.y = from.y + (to.y - from.y) * e;
    // scale changes feel even when blended proportionally, not linearly
    cam.zoom = from.zoom * Math.pow(to.zoom / from.zoom, e);
    if (now - camAnim.t0 >= camAnim.dur + camAnim.hold) {
      nextCamStep();
      if (!camAnim) {
        lastGestureAt = now;
        scheduleSave();
      }
    }
    dirty = true;
  }
  if (dirty) {
    dirty = renderer.draw(cam, world, zones, preview, inGame ? focusZone() : null);
  }
  if (lesson) placeLessonHint(now);
  hudAcc += dt;
  if (hudAcc > 200) {
    hudAcc = 0;
    updateHud();
  }
  requestAnimationFrame(frame);
}

function onResize() {
  renderer.resize();
  if (lesson) cam = lessonCam();
  dirty = true;
  scheduleFit();
}
// a font arriving changes text widths: fit again
document.fonts?.addEventListener?.('loadingdone', scheduleFit);
window.addEventListener('resize', onResize);
onResize();

// the first time: build the profile from the existing saves, before any can be deleted
loadProfile();
// start on the menu over an idle backdrop
renderer.onArt = () => (dirty = true);
setSession(layout, save, false);
$('#menu-logo').innerHTML = brandArt();
renderScene();
if (isNewPlayer()) showSetup();
else showHome();
menuEl.hidden = false;
requestAnimationFrame(frame);
// everything is in place: reveal the page and fade the loading mark out
document.body.classList.add('ready');
const bootEl = document.getElementById('boot');
if (bootEl) {
  bootEl.classList.add('gone');
  window.setTimeout(() => bootEl.remove(), 400);
}

// debug / test hook
const zoneOf = (key: string) => zoneByKey(layout, key) ?? layout.origin;
(window as any).__shikaku = {
  get save() {
    return save;
  },
  get cam() {
    return { ...cam };
  },
  get inGame() {
    return inGame;
  },
  get origin() {
    return layout.origin.key;
  },
  /** Singles: the level on screen */
  get current() {
    return isSingles(layout) ? layout.levelZone(layout.current()).key : null;
  },
  zoneAt: (x: number, y: number) => layout.zoneAtCell(x, y),
  zoneInfo: (key: string) => {
    const z = zoneOf(key);
    return { x0: z.x0, y0: z.y0, size: z.size };
  },
  solution: (key: string) => zones.getNow(zoneOf(key)).solution,
  clues: (key: string) => zones.getNow(zoneOf(key)).clues,
  toScreen: (wx: number, wy: number) => {
    const b = canvas.getBoundingClientRect();
    const [x, y] = renderer.toScreen(cam, wx, wy);
    return [x + b.left, y + b.top];
  },
  ready: (key: string) => !!zones.get(zoneOf(key)),
  status: (key: string) => world.status(zoneOf(key)),
  openZones: () => world.openZones().map((z) => z.key),
  neighbours: (key: string) => edgeNeighbours(layout, zoneOf(key)),
  flyTo: (key: string) => flyTo(zoneOf(key)),
  idle: () => !camAnim,
  get audio() {
    return audioState();
  },
  get run() {
    return run;
  },
  get runPhase() {
    return runPhase;
  },
  get countdown() {
    return countdownActive;
  },
  skipCountdown: () => stopCountdown(),
  get failed() {
    return world.failed ? { zone: world.failed.zone.key, ...world.failed.rect } : null;
  },
  /** the lesson's next rectangle or number to tap, or null outside the lesson */
  get lesson() {
    return lesson ? lessonStep(world.rects(layout.origin.key)) : null;
  },
  dismissCoach: () => kv.set(COACH_KEY, '1'),
  /** test helper: take time off the run clock */
  fastForward: (ms: number) => {
    if (run) run.clockMs = Math.max(1, run.clockMs - ms);
  },
  timerRunning: () => timerRunning()?.key ?? null,
  rects: (key: string) => world.rects(key).length,
  /** test helper: mark the n open zones nearest the centre solved, without playing them */
  simulate: (n: number) => {
    const t0 = performance.now();
    let worst = 0;
    for (let i = 0; i < n; i++) {
      const z = world.nearestOpen(layout.centre[0], layout.centre[1]);
      if (!z) break;
      const t = performance.now();
      world.markSolved(z);
      save.stats.zonesSolved++;
      worst = Math.max(worst, performance.now() - t);
    }
    world.solvedAt.clear();
    for (const z of world.openZones()) zones.request(z, true);
    dirty = true;
    saveNow();
    return { ms: performance.now() - t0, worst, solved: save.solved.length, open: world.openCount };
  },
  /** test helper: time the next n drawn frames */
  frameTimes: (n: number) =>
    new Promise<number[]>((resolve) => {
      const out: number[] = [];
      const step = () => {
        const t = performance.now();
        dirty = renderer.draw(cam, world, zones, preview, focusZone());
        out.push(performance.now() - t);
        if (out.length >= n) resolve(out);
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }),
  setCam: (x: number, y: number, zoom: number) => {
    stopCam();
    cam = { x, y, zoom };
    dirty = true;
  },
};
