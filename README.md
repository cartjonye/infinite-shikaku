# Infinite Shikaku

An endless, seamless Shikaku world. You solve a zone by splitting it into rectangles: each rectangle holds exactly one number, and that number is its area. Solving zones unlocks more of the world.

## Modes

Every mode belongs to one of two families:

| Family | Mode | What it is | Layout |
|---|---|---|---|
| **Singles**: one Shikaku at a time | **Classic** | Levels follow a 10-level size pattern per difficulty (Easy, Medium, Hard, Expert), repeating a step harder each time | `src/layouts/singles.ts` |
| | **Focused** | Every level is the grid size you pick (6 to 24), climbing from that size's easiest puzzles to its hardest | `src/layouts/singles.ts` |
| **World**: a map you explore | **Journey** | Zones grow in concentric rings from 6×6 to 24×24 | `src/layouts/journey.ts` |
| | **Mosaic** | Random 66×66 patchworks of every size | `src/layouts/mosaic.ts` |

Classic's level patterns:

| Difficulty | Levels 1 to 10 |
|---|---|
| Easy | 6, 6, 8, 6, 8, 6, 6, 8, 8, 8 |
| Medium | 8, 8, 10, 8, 10, 8, 8, 10, 10, 10 |
| Hard | 10, 10, 12, 10, 12, 10, 10, 12, 12, 12 |
| Expert | 12, 12, 15, 12, 15, 12, 12, 15, 15, 15 |

Singles levels are keyed and seeded by level number, so their position on the board is purely visual. Moving to the next level is a straight slide in which the finished Shikaku fades out and the next fades in.

### Difficulty

Difficulty is how much thinking each number needs, not how big the grid is or how many numbers it has. `rate` in `src/rating.ts` solves a puzzle the way a person would, always taking the easiest step (only one rectangle fits; only this number reaches a cell; comparing numbers; trying one rectangle in the head). It adds a cost for how many rectangles fit each number at the start, and averages everything per number into a **challenge** from about 4 to 22. The costs are estimates checked against a few paired playtests (`PLAYTEST_PAIRS` in `tests/rating.test.ts`).

Singles levels ask the generator for a target challenge (`src/layouts/singles.ts`). It makes a puzzle, then moves numbers inside their rectangles until the rating is within 8% of the target. No puzzle made this way needs a blind guess, and only the hardest for each size may need a rectangle tried in the head (`tierCap`).

- Every 10 levels climb, ease off at level 6 and peak at level 10.
- Classic starts each difficulty at its own challenge (`CLASSIC_CHALLENGE`), and every finished 10 levels add 4%, up to 20%.
- Focused goes from its size's easiest to its hardest over five loops of 10 (`CHALLENGE_RANGE` holds what each size can reach).
- Journey and Mosaic still use distance (`difficultyFor`), because they redraw many solved zones at once.

Mosaic details:
- The tilings come from the bundled square-tiling-66 dataset: `public/tilings_66x66.packed.txt` and `src/vendor/tiling.js`.
- The start is the 6×6 zone nearest the centre of the first supertile; the HUD shows the straight-line distance to it (1 cell = 1 m).
- A zone opens when every zone along any one of its sides is solved. If that ever leaves nothing open, the frontier zone(s) closest to completing a side open, so a game can never get stuck.

## Play styles

Once there is a saved Infinity game, the main menu opens with **Continue**, which goes straight back to the one played last. The menu offers three play styles, each with a one-line summary under its name, and below them two smaller entries, **Profile** and **Seeded**. Each play style shows the four modes as animated cards, Singles on top and World below.

- **Infinity**: tap a card for its sheet with **Continue** or **New** (Classic asks for a difficulty, Focused for a size). One save per mode.
- **Time Attack**: clear as much area as possible in 2, 5 or 10 minutes, in a fresh game of the chosen mode. Not saved; personal bests are kept per mode, option and length.
- **Area** (in cells, shown in the theme's own unit: m², rooms, tiles; see Themes) counts every solved zone plus every cell covered by a rectangle on an unsolved one, right or wrong, so a zone left almost solved when the clock runs out still earns most of its area. Survival time bonuses still need a whole solve.
- **Survival**: every solved zone adds time, read from the fixed matrix `SURVIVAL_BONUS_S` in `src/runs.ts` (grid size × run step; a step is three zones, and the last column applies from zone 73), times 0.75 to 1.5 depending on how challenging the puzzle was for its size (`challengeFactor`). 6×6 goes from 30 s to 6 s, 24×24 from 240 s to 120 s. A run starts with 3× the first grid's first bonus (`SURVIVAL_START_S`): 90 s on a 6×6 start, up to 12:00 on Focused 24×24. A run in progress is saved per mode and option. Surrender ends the run with the time survived counted.

In Time Attack and Survival the game moves on four times faster after a solve than in Infinity: a solved level pauses 150 ms instead of 600 ms (2,200 ms in an illustrated theme), slides to the next in 188 ms instead of 750 ms, and Continue glides to the next zone in 163 ms instead of 650 ms (`src/pacing.ts`).

Run logic lives in `src/runs.ts`.

## Saves

Saves stay on the device (localStorage on the web, native storage in the phone apps; see Platforms). Every key starts with `infinite-shikaku:` (`infinity:<mode-option>`, `survival:<mode-option>`, `records`, `profile`, `prefs`, `controls-seen`, `first-run`, `schema`, `version`, `theme`, `language`, `sound`, plus `boot-theme`, which always lives in localStorage so the loading screen can use the theme's colours). Each Classic difficulty and each Focused grid size has its own save, marked with a gold dot in the mode sheet; the bin button next to Continue deletes a save without starting a new one.

**Seed.** The bottom of the pause sheet shows the world's seed, and tapping it copies it. The format is `(schema)(mode)(option)_(seed)`, e.g. `a2CLHA_1K9ZQ3`: schema, mode `CL`/`FC`/`JO`/`MO`, option `EA`/`ME`/`HA`/`EX` for Classic, the grid size for Focused (`06` to `24`) and `00` for World modes, then the seed in base 36. Codes are read case-insensitively, and older codes with a numeric schema (such as `6CLHA_…`) still parse.

**Versions.** Two versions are stored. The `schema` key holds the storage schema (`SCHEMA` in `src/storage.ts`), named by release stage and number: `a1`, `a2`, … during alpha, then `b1`, …. Every save and the profile carry it as `v`. When the stored schema differs from the game's, every `infinite-shikaku:` key is wiped once, so bump it whenever stored data changes shape or old worlds would generate differently. The `version` key holds the app version that last ran (from `package.json`, currently 0.1.0), and each save records the version that last wrote it as `appVersion`, for future migrations. The app version is injected at build time as `__APP_VERSION__` (`vite.config.ts`); the Android `versionName` matches it.

**Profile** (main menu) shows all-time statistics across every mode and play style: zones solved, area cleared, time solving, average solve, runs finished, total play time, zones per play style (Infinity, Time Attack, Survival) and a per-grid-size table of solved count, best and average time. They live in the `profile` key, apart from the saves, so deleting or restarting a save keeps them; the first time the game starts with this key missing it is built from the stats in the existing saves. In runs, each zone's own solve time is timed alongside the run clock for this table. Below them, **Theme** picks the look of the whole game (see Themes); the choice is saved per device and applies at once. At the bottom, **Delete statistics** clears the profile and personal bests (saves stay) and **Reset progress** deletes every Infinity save and Survival run in progress (statistics, bests and settings stay); both ask first in the in-game dialog. Logic lives in `src/profile.ts`.

**Seeded** (main menu) plays any world from a seed code, such as one copied from the pause sheet. Type or paste the code; the mode and option it encodes show as you type, and Play stays off until the code is valid. A code from another schema version still plays, with a note that the world may differ. Seeded games play like Infinity but are never saved (the player's own save for that mode is not touched) and never count toward the Profile statistics. Leaving a seeded world with solved zones asks first; it returns to the Seeded screen.

**Pause** (the ⏸ button or Esc) stops the timer and shows that mode's stats, including a per-grid-size table of solved count, best and average time, plus How to play and Back to menu. The Time Attack and Survival pause sheet shows the same per-size table for the current run (each zone is timed from its first rectangle, alongside the run clock). Metrics on the pause sheets and the Profile are a compact label/value list. No metric repeats another one on screen: the size table appears only once two or more grid sizes are solved (with one size, as always in Focused, it is replaced by "Best solve" and "Average solve", or by nothing after a single solve, whose time is "Time solving"); Singles show no "level reached" (it is zones solved + 1, and the top bar shows the level); Time Attack shows "Time left" but not the time played; the top bar in runs shows the area, with the zone count on the gold counter; the Focused top bar doesn't repeat the grid size of its wordmark; the mode sheet doesn't repeat the option highlighted below it; and the results sheet has no "biggest grid" (its size table, shown for two or more sizes, lists them all).

## Timer and input rules

- A zone's clock starts with the first rectangle the player drags in it. Looking at a zone or tapping never starts it.
- The clock runs only for the zone the player last acted in, while that zone is on screen, the zoom is playable, the tab is visible and nothing is paused.
- Below 9 px per cell (where clue numbers are hidden) the board is not playable: the clock pauses and every drag pans.
- Input that doesn't touch a number does nothing. A drag over exactly one number with the right area places a rectangle; a drag over a number with the wrong area (or over several numbers) shows as a short red flash that fades in a second and replaces nothing. Tapping a number removes its rectangle (with Undo) or fills a 1; taps elsewhere do nothing. Taps right after a pan, pinch or glide, and long presses, are ignored.
- Resuming plays a 3, 2, 1, Go countdown with the board locked, but only when a clock is actually running: always in Time Attack and Survival, and in Infinity only once the player has started the current zone.
- **First run.** A player with nothing played on the device gets a welcome screen (language, with the device's as the default, and one of the illustrated themes) and then a guided 5×5 puzzle on the real board. A line of help follows what they do, a finger shows the next rectangle, and each kind of mistake says what was wrong. It ends with Start playing, which opens Classic Easy level 1 straight away. The lesson is never saved or counted, can be skipped, and can be replayed from Profile. The puzzle and its logic are in `src/lesson.ts`, its texts in the language files (`setup.*`, `lesson.*`); the `first-run` key stores `learned` or `skipped`.
- Players who finished the lesson go straight into Singles. Otherwise (after skipping it, and in the World modes, which add moving around and unlocking) the first game opens with a short How to play (animated) and then the Controls dialog (draw, undo by tapping a number, move, zoom). Each links to the other and both are replayable. Confirmations use an in-game dialog, never the browser's.
- In World modes the start zone has a gold outline and house badge; the Home button (H) glides back to it and points towards it while it is off screen.

## Puzzle guarantees

- Every puzzle has exactly one solution. The generator checks this with the solver, and the tests re-check it with an independent brute-force tiler. Solved zones are therefore not stored; they are redrawn from the seed.
- Single-cell pieces are almost eliminated: they are a last resort in the partition, merged into neighbours where possible, and capped at `floor(size² / 150)` per zone.

## Scale

`tests/scale.test.ts` plays 5,000 zones in each mode: solve bookkeeping averages well under 0.1 ms, the save stays near 65 KB, and reloading takes about 40 ms (the test prints these numbers on every run). Solved zones are generated in a Web Worker and the puzzle cache is bounded, so large worlds reload without freezing.

## Themes

Nine themes ship, picked under **Theme** on the Profile screen:

| Theme | Look | Fonts (interface / titles / board numbers) | Pieces | Size unit |
|---|---|---|---|---|
| **Countryside** (default) | Illustrated: farm fields, a train, animals on solved boards | Nunito / Bricolage Grotesque / Nunito | fields | m² |
| **Toybox** | Illustrated: glossy toy blocks with faces | Rubik / Lilita One / Rubik | blocks | cubes |
| **Night windows** | Illustrated: a city at night, windows lighting up | Outfit / Unbounded / Outfit | windows | rooms |
| **Classic** | Dark slate, gold accent, pastel pieces | Nunito / Fredoka / Nunito | flat, rounded | tiles |
| **Paper** | Light, warm off-white, burnt-orange accent | Nunito / Fredoka / Nunito | flat, rounded | squares |
| **Neon** | Near-black, cyan accent, saturated pieces | Lexend / Orbitron / Lexend | glowing | pixels |
| **Washi** | Indigo and cream, traditional Japanese colours | M PLUS Rounded 1c / Dela Gothic One / M PLUS Rounded 1c | flat, softer corners | mats (tatami) |
| **Tetromino** | Retro block arcade, bright primaries | Lexend / Silkscreen / Silkscreen | bevelled, square | blocks |
| **High contrast** | Black and white, yellow accent, colour-blind-safe pieces, 7:1 text | Atkinson Hyperlegible | outlined | squares |

One `Theme` object drives everything: the size unit, the fonts, the menus and dialogs (CSS custom properties written by `applyTheme`), the board (read by `src/render.ts`) and the mode-card art. No other file holds a colour or a font name. The brand follows too: the logo and the loading mark take the theme's art colours, corner radius and piece style (square blocks in Tetromino, a glow in Neon), the browser-tab icon is redrawn in the theme, and the next launch's loading screen already shows it. The installed Android app icon is a fixed image.

**Scenes.** The three illustrated themes set `scene`, which names a module in `src/scenes/`. A scene is original SVG written in code: the picture behind the menu and the Singles board, the banner on the pause sheets, the results picture (the zones the run solved), a texture for each piece colour and the small figures that appear when a board is solved. The board turns these into bitmaps once per size (`src/scenes/raster.ts`). In Infinity a solved Singles level celebrates for 2.2 seconds before the next one slides in, and a tap moves on at once; runs keep their quick pace. Animations stop when the device asks for reduced motion. Plain themes have no `scene` and draw none of this.

Theme fonts differ a lot in width, so text never relies on a font's size to fit: single-line titles, mode names and the HUD wordmark shrink to fit their space (`src/fit.ts`; the wordmark may take two lines), clue numbers on the board are sized to stay within their cell, and below 340 px wide the HUD moves the timer to a second row.

**Size units.** Each theme names what one cell is called (`unit`), and `areaText` writes every size with it. The unit ids are listed in `src/theme/units.ts`; their words, singular and plural, are in the language files.

To add a theme, follow the guide at the top of [`src/theme/themes/classic.ts`](src/theme/themes/classic.ts), the reference theme in which every token is documented. In short: copy that file, fill in every token, add the fonts in `src/theme/fonts.ts`, call `registerTheme` in `src/theme/themes/index.ts`, and run `npm test`. `registerTheme` rejects a theme with a missing or malformed token and names each problem, and `tests/themes.test.ts` checks every registered theme for readable contrast (4.5:1 for text, including the numbers on every piece colour; 3:1 for marks).

## Sound

Music and effects can be switched on and off separately under Profile and on every pause sheet; both start on. The choice is saved in the `sound` key and kept by Reset progress and Delete statistics. Browsers allow sound only after the first tap or key, so nothing plays or downloads before that. All sound stops while the game is out of sight.

- `src/audio/sounds.ts` lists every effect and tune, its volume and which theme plays which music. **To swap a sound, replace its file in `src/audio/files/`.** For a music file that already loops cleanly, also remove its `loop` entry.
- `src/audio/index.ts` is the player (Web Audio). Only the current theme's music is loaded, about 650 KB.
- `scripts/make-sounds.py` synthesises all the current files, so they carry no third-party licence. Everything is in G major or E minor, so the effects fit the music. The note of a correct rectangle climbs as the zone fills up.

## Languages

The game ships in English and Indonesian. It starts in the first of the device's languages that it has, or English; **Language** on the Profile screen overrides that, and its first option follows the device again. Numbers and dates are written the language's way.

Each language is one text file in `src/i18n/languages/`, named by its language code: `en.json`, `id.json`. Editing a file changes the words in the game's next build.

To add a language, copy `en.json` to a new file such as `ms.json` (or `pt-br.json` for one region) and translate it. It appears in the picker by itself; no code changes. In the file:

- `name` is the language's own name for itself, and `locale` (such as `ms-MY`) sets how numbers, dates and plurals work.
- Under `texts`, translate only the right-hand side. Keep words in braces, such as `{n}` or `{size}`, exactly as they are: the game fills them in.
- A text that depends on a count may be one text, or one per plural form of the language: `{ "one": "{n} zone", "other": "{n} zones" }`. `other` is always needed.
- Run `npm test`: it names every text that is missing, unknown or lacks a `{value}`. A missing text shows in English in the game.
- The bundled theme fonts hold Western European letters only (`src/theme/fonts.ts`). Other letters fall back to the device's own font, so add font files for a language that needs them. Right-to-left layouts are not supported yet.

In code, `t('key', { n: 3 })` from `src/i18n` looks up a text. Fixed texts in `index.html` name theirs with `data-i18n`, `data-i18n-label` or `data-i18n-title`. A new text goes into every language file.

## Testing

| Command | What it runs |
|---|---|
| `npm test` | Unit tests (Vitest, `tests/`), about 4 s |
| `npm run test:coverage` | The same, with a coverage gate on the game logic (DOM and platform files excluded) |
| `npm run test:e2e` | Browser smoke tests (Playwright, `e2e/`) against the production build |

- `tests/setup.ts` gives every test file an in-memory localStorage and resets storage, kv and the profile before each test. Shared fakes and the brute-force tiler live in `tests/helpers.ts`.
- `tests/golden.test.ts` pins the random number generator, the layouts and generated puzzles. Solved zones are regenerated from the seed, so if one of these fails, the change rewrites existing worlds. Undo it, or make it on purpose: bump `SCHEMA` in `src/storage.ts` and refresh the values with `GOLDEN_PRINT=1 npx vitest run tests/golden.test.ts`.
- The solver is cross-checked against an independent brute-force tiler, both on generated puzzles and on random small grids with zero, one or several solutions.
- Timing checks in `tests/scale.test.ts` are ceilings about 10x the measured values, so a slow CI runner does not fail them.
- The browser tests drive the game through the `window.__shikaku` hook at the end of `src/main.ts`, and fail on any page error or `console.error`. They cover the first run (welcome screen, lesson, skipping, returning players), the guides, solving a level by dragging, Continue after a reload, wrong drags, Undo, pause, a Time Attack run, Survival (time bonuses, resuming a run after a reload, Surrender), Journey and Mosaic (unlocking zones, Continue, progress after a reload) Seeded play, and the languages (device default, the picker, and Indonesian fitting a 320 px screen). Locally they use the installed Chromium; the workflows install it first.
- Every pull request runs the coverage gate, the build and the browser tests (`checks.yml`), without deploying.
- The deploy workflow (`pages.yml`) runs the coverage gate and the browser tests before publishing; the Android workflow runs the unit tests.

## Platforms

One codebase in `src/` runs as the website, the Android app, and the iOS app later. The apps use [Capacitor](https://capacitorjs.com): the same Vite build runs inside the phone's system WebView, so the renderer, input and puzzle generator are shared line for line.

Fonts are bundled with the app (Latin subset, from `@fontsource`; see `src/theme/fonts.ts`), so every platform looks the same and no font server is contacted. Each file is downloaded only when a theme uses it. The game waits up to 1.5 s for the current theme's fonts before drawing, so clue numbers never appear in a fallback font first.

The few phone-only pieces sit behind a platform check and do nothing on the web:

- `src/kv.ts`: storage. The web uses localStorage. The apps use native storage (Capacitor Preferences), because iOS may clear a WebView's localStorage. Native keys are loaded into memory once at startup (`src/boot.ts`), so the game still reads synchronously.
- `src/native.ts`: the Android back button (close a dialog, otherwise pause, otherwise step back in the menu, otherwise leave the app) and a save when the app goes to the background.
- `capacitor.config.ts`: app id `com.infiniteshikaku.app` (permanent once published), edge-to-edge layout. The status-bar icons turn light or dark with the theme (`src/native.ts`). The CSS already pads with `env(safe-area-inset-*)`.

### Android

- **Download a test build:** every push runs the `Android app` workflow. Open it in the repository's Actions tab, download the `infinite-shikaku-debug-apk` artifact, unzip it and install `app-debug.apk` on the phone (allow installs from that source when asked).
- **Build locally:** install Android Studio (with JDK 21), then `npm ci`, `npm run cap:sync` and `npm run android:open`, and press Run. Or in `android/`, run `./gradlew assembleDebug`.
- **After changing the game:** run `npm run cap:sync` to copy the new web build into the Android project.
- **Play Store (later):** a signed release bundle (`./gradlew bundleRelease`) needs an upload keystore kept as a repository secret.

### iOS (later)

`npx cap add ios` creates the Xcode project next to `android/`; no game code changes. Building and signing need a Mac with Xcode (or a macOS CI runner) and an Apple Developer account.
