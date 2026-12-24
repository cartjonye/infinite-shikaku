/**
 * ============================================================================
 *  Classic: the plain dark theme, and the reference for making your own.
 * ============================================================================
 *
 * A theme is one plain object. It decides the fonts, the colours of the menus
 * and dialogs, the board (zones, cells, numbers, pieces) and the small animated
 * art on the mode cards. Nothing else in the code holds a colour or a font name,
 * so a theme can change the whole look without touching any other file.
 *
 * Every token below says where it shows up and any rule it must follow.
 *
 * ----------------------------------------------------------------------------
 *  How to register a new theme
 * ----------------------------------------------------------------------------
 *
 *  1. Copy this file to `src/theme/themes/<your-id>.ts` and rename the export,
 *     e.g. `export const sunset: Theme = { ... }`.
 *
 *  2. Pick an `id` and a `name`. The id is saved on the player's device, so
 *     never change it once the theme has shipped. Use lowercase letters,
 *     digits and dashes: "sunset", "high-contrast".
 *
 *  3. Choose fonts (see `fonts` below). Fonts already bundled are listed in
 *     `src/theme/fonts.ts`. To use a new one, `npm install` its @fontsource
 *     package and add it there first; that file explains how.
 *
 *  4. Fill in every colour. Colours are CSS colours: `#rgb`, `#rrggbb`,
 *     `rgb(r, g, b)` or `rgba(r, g, b, a)`. Some must be opaque; the rules
 *     are in the comments. A missing or malformed token is rejected.
 *
 *  5. Register it in `src/theme/themes/index.ts`:
 *
 *       import { sunset } from './sunset';
 *       registerTheme(sunset);
 *
 *     The order of the registerTheme() calls is the order of the picker on
 *     the Profile screen. registerTheme() throws with a list of every problem
 *     (missing token, bad colour, duplicate id, wrong number of pieces, ...).
 *
 *  6. Run `npm test`. tests/themes.test.ts checks every registered theme:
 *     that it is complete, and that its text is readable (WCAG contrast:
 *     4.5:1 for text, 3:1 for large text and marks). Fix colours until it passes.
 *
 *  7. Look at it: `npm run dev`, open Profile, tap your theme. Check the
 *     main menu, a mode sheet, a board with a few pieces placed, a board
 *     zoomed far out, the pause sheet and a Time Attack result. Check
 *     both a phone and a desktop window.
 *
 *  That's all: the picker, saving the choice, CSS variables, the board and the
 *  fonts all follow automatically.
 *
 * ----------------------------------------------------------------------------
 *  How a theme reaches the screen (for the curious)
 * ----------------------------------------------------------------------------
 *
 *  applyTheme() in src/theme/index.ts:
 *   - writes every `ui` colour as a CSS custom property on <html>, named in
 *     kebab-case (`textSoft` → `--text-soft`), plus an `-rgb` channel version
 *     of each opaque colour (`--accent-rgb: 255 207 110`) so stylesheets can
 *     use any opacity: `rgb(var(--accent-rgb) / 0.14)`;
 *   - writes the art colours as `--art-1` … `--art-5` and the font stacks as
 *     `--font-ui` and `--font-display`;
 *   - sets <html data-theme="<id>"> and the page's color-scheme;
 *   - loads the theme's font files;
 *   - tells the board renderer (src/render.ts), which reads `board` directly.
 *
 *  The choice is saved per device under the storage key `infinite-shikaku:theme`.
 *  Deleting statistics or resetting progress keeps it.
 */
import { FREDOKA, NUNITO, SYSTEM_STACK } from '../fonts';
import type { Theme } from '../types';

export const classic: Theme = {
  /** Saved on the device. Never change it once shipped. */
  id: 'classic',
  /** Shown in the theme picker. Keep it short: one or two words. */
  name: 'Classic',
  /**
   * What one cell is called wherever a size is shown ("36 tiles cleared", "+64 tiles"):
   * an id from src/theme/units.ts, whose words are in src/i18n/languages. Pick
   * something the theme's look is made of, or add a unit there.
   */
  unit: 'tiles',
  /**
   * True for dark themes. Sets the page's CSS `color-scheme`, so native form
   * controls, scrollbars and the text cursor match the theme.
   */
  dark: true,

  // ---------------------------------------------------------------------------
  //  Fonts
  // ---------------------------------------------------------------------------
  fonts: {
    /**
     * Everything that reads as interface: menus, dialog text, buttons, pills,
     * stats tables, the timer. A full CSS font-family stack. End it with
     * SYSTEM_STACK so text shows at once while the font loads.
     *
     * The timer and stats need digits of equal width (tabular figures), or
     * they jiggle as they change. Check with a font's specimen before choosing.
     */
    ui: `"Nunito Variable", ${SYSTEM_STACK}`,
    /**
     * Big, short text: the title on the main menu, screen titles, dialog
     * headings, mode names, the "3, 2, 1" countdown, banners and the big score
     * on the results sheet. This is where a theme's personality shows; a
     * decorative font is fine here.
     *
     * The stylesheet asks for weights 600 and 700. A font with a single weight
     * is fine too: the browser uses that weight and never fakes bold
     * (font-synthesis is off).
     */
    display: `"Fredoka Variable", "Nunito Variable", ${SYSTEM_STACK}`,
    /**
     * The clue numbers drawn on the board, and the size label while dragging.
     * Legibility matters more than style here: the numbers must read at about
     * 9 px (the smallest playable zoom), and 1, 7, 6, 8 and 9 must be easy to
     * tell apart. Avoid decorative fonts.
     */
    numbers: `"Nunito Variable", ${SYSTEM_STACK}`,
    /** Weight of the clue numbers on the board. 700 to 800 reads best. */
    numbersWeight: 800,
    /**
     * The font files behind the families named above. Each entry comes from
     * src/theme/fonts.ts (an array per family, which you can spread).
     * They are loaded when the theme is applied, and the game waits up to
     * 1.5 s for them before its first draw. A family listed in a stack but not
     * here is simply taken from the system, if installed.
     */
    files: [...NUNITO, ...FREDOKA],
  },

  // ---------------------------------------------------------------------------
  //  Menus and dialogs
  // ---------------------------------------------------------------------------
  //  Each key becomes a CSS custom property in kebab-case: `textSoft` is
  //  `var(--text-soft)` in src/style.css. Opaque colours also get an `-rgb`
  //  channel version, used for translucent tints: `rgb(var(--accent-rgb) / 0.14)`.
  ui: {
    /**
     * The page background: behind the board, the menu and every screen. Also
     * the phone's status bar / browser toolbar colour (<meta theme-color>) and
     * the colour of the loading screen on the next launch. Must be opaque.
     */
    bg: '#12141c',
    /**
     * Floating controls over the board: the HUD buttons (help, pause), the zoom
     * buttons, the toast at the bottom. Usually translucent, so the board shows
     * through a little (they also blur what is behind them).
     */
    panel: 'rgba(24, 27, 38, 0.86)',
    /**
     * Dialog sheets (pause, How to play, mode sheet, results, confirmations) and
     * the cards on the menu (style buttons, mode tiles, run setup). Must be
     * opaque: the menu cards use it at 92 % and 60 % opacity, and the scroll
     * shadows inside sheets fade into it.
     */
    panelSolid: '#1a1d29',
    /** Hairlines: card and button borders, table rules, dividers. Usually translucent. */
    line: 'rgba(255, 255, 255, 0.08)',
    /**
     * Main text: headings, button labels, values in stats tables, the timer.
     * Needs at least 4.5:1 contrast on `bg` and on `panelSolid` (checked by the tests).
     */
    text: '#eef0f7',
    /** Body copy in dialogs and descriptions under titles: a step softer than `text`. 4.5:1 on `panelSolid`. */
    textSoft: '#d4d7e3',
    /** Small captions: under mode tiles, under controls in the Controls card, field help. 4.5:1 on `panelSolid`. */
    textMute: '#c4c8d6',
    /**
     * Labels and hints: field labels ("Grid", "Challenge"), stat names, inactive
     * options, the "Back" button, the subtitle of the main title. Needs 4.5:1 on
     * `panelSolid` (it is often small).
     */
    dim: '#9aa0b4',
    /**
     * The theme's highlight: primary buttons (Start, Resume, Got it), the
     * selected option in segmented controls, gold pills, the second word of the
     * title, the solved counter, focus borders. Must be opaque. Its tints
     * (`--accent-rgb` at 12-50 %) are used for badges and glows.
     */
    accent: '#ffcf6e',
    /** Text and icons on an `accent` background (primary buttons, selected options). Needs 4.5:1 on `accent`. */
    onAccent: '#1b1d26',
    /** Warnings: the Surrender and delete buttons, a timer about to run out. Must be opaque. 4.5:1 on `panelSolid`. */
    danger: '#ff8a7a',
    /** Fill of the confirm button in a destructive dialog ("Delete", "Reset"). `onAccent` is drawn on it. */
    bad: '#ff6b6b',
    /** Success: the green rectangle in the How to play and Controls animations. Must be opaque. */
    ok: '#8ee0a8',
    /**
     * Overlay base for subtle surfaces: secondary buttons, segmented controls,
     * pills, art backgrounds are this colour at 3-18 % opacity. White on dark
     * themes, black (or a dark ink) on light themes. Must be opaque.
     */
    fg: '#ffffff',
    /** Dims the screen behind dialogs (at 60 %, and 86 % in Time Attack / Survival so the board can't be studied while paused). Must be opaque. */
    scrim: '#06070b',
    /** Darkening behind the main menu, the countdown and the loading mark (at 35-82 %). Must be opaque. */
    shade: '#0a0b10',
    /** Drop shadows under buttons and text on the board. Usually black, even on light themes. Must be opaque. */
    shadow: '#000000',
    /** Empty cells in the illustrations: How to play, Controls and the mode cards. */
    tile: '#2a3042',
    /**
     * CSS `filter` for the live board shown behind the main menu. It should push
     * the board back so the menu reads clearly: dark themes darken it, light
     * themes lighten and fade it. Use "none" to show it as is.
     */
    menuBackdrop: 'blur(12px) brightness(0.38) saturate(0.8)',
  },

  /**
   * Five art colours for the animated mode cards, the logo, the colour chips in
   * How to play, and the letters of the Mosaic wordmark (in this order:
   * 1, 2, 3, then `accent`, then 4). They need not match the board's pieces,
   * but sharing the palette makes the theme feel whole. All opaque.
   */
  art: [
    '#9fc7f0', // 1 sky: Classic / Focused card pieces, Journey middle ring, How to play chip
    '#f4b6a6', // 2 coral: card pieces, How to play chip
    '#a8dcc0', // 3 mint: card pieces
    '#c9b3ef', // 4 lilac: Journey outer ring, Mosaic letter
    '#f7d58b', // 5 butter: Journey centre
  ],

  // ---------------------------------------------------------------------------
  //  The board (drawn on a canvas by src/render.ts)
  // ---------------------------------------------------------------------------
  board: {
    /** Behind every zone: the "ground" of the world. Must be opaque. */
    bg: '#12141c',
    /** An empty cell of an open (playable) zone. */
    cell: '#232837',
    /**
     * An empty cell that holds a number, before a piece covers it. Slightly
     * lighter than `cell` so numbers stand out. `text` is drawn on it: needs 4.5:1.
     */
    cellClue: '#2b3144',
    /** A locked zone far from anything playable: quiet, close to `bg`. */
    fog: '#191c27',
    /** A locked zone next to an open one (it shows unlock progress and a lock), and any zone still being generated. */
    fogNear: '#1e2230',
    /**
     * Overlay base for subtle marks on the board, always used translucent: the
     * dots on locked zones (3.5 %), the outline around open zones (8 %), the lock
     * icon (12-18 %), the dashed edge of an invalid piece (45 %), the white flash
     * when a zone is solved (55 % fading out) and the grey drag preview. White on
     * dark boards, black or a dark ink on light ones. Must be opaque.
     */
    fg: '#ffffff',
    /** Numbers on empty cells, and the size label ("3×2 = 6") while dragging. 4.5:1 on `cellClue` and on `label`. */
    text: '#eef0f7',
    /** The "No number" drag label (a drag that covers no number). */
    textDim: 'rgba(238, 240, 247, 0.35)',
    /**
     * Numbers drawn on top of a piece, and the house glyph on the home badge
     * (on `accent`). Needs 4.5:1 on every colour in `pieces` (checked by the tests).
     */
    ink: '#1b1d26',
    /** Numbers on a solved zone: quieter than `ink`, so finished zones recede. Usually `ink` at about 55 %. */
    solvedInk: 'rgba(27, 29, 38, 0.55)',
    /**
     * Highlights on the board: the outline of the zone you are working in (55 %),
     * the home zone's outline and badge, and unlock progress along the edges of a
     * locked zone. Must be opaque.
     */
    accent: '#ffcf6e',
    /** A piece that matches no number. Only very old saves can show one; it gets a dashed edge. */
    invalid: '#5b6175',
    /** A drag that would place a piece: filled at 45 % with a solid outline, and its label. Must be opaque. */
    ok: '#8ee0a8',
    /** A wrong drag (wrong area, or several numbers), and the red flash after a wrong attempt (fill at 28 %). Must be opaque. */
    bad: '#ff6b6b',
    /** Background of the size label shown above a drag. */
    label: 'rgba(10, 12, 18, 0.85)',
    /**
     * Exactly 9 piece colours, all opaque and all different. Each placed
     * rectangle gets one, picked from the zone's position and the number's index,
     * so a piece keeps its colour across sessions and when the theme changes
     * (only the palette changes, never which slot a piece uses).
     *
     * Make neighbouring slots clearly different: two touching pieces can share a
     * colour only by chance, and it should still be rare that they look alike.
     * `ink` is drawn on every one of them, so each needs 4.5:1 against `ink`.
     */
    pieces: [
      '#f4b6a6', // coral
      '#f7d58b', // butter
      '#a8dcc0', // mint
      '#9fc7f0', // sky
      '#c9b3ef', // lilac
      '#f2a9c9', // rose
      '#b9e08f', // lime
      '#8fd8dc', // teal
      '#f0c29a', // apricot
    ],
    /**
     * How pieces are painted:
     *  - 'flat':    a plain rounded rectangle. Cheapest.
     *  - 'bevel':   flat plus a light top-left edge and a dark bottom-right edge,
     *               like a raised block. Pairs well with `radius: 0`.
     *  - 'glow':    flat plus a soft glow in the piece's own colour. Drawn only at
     *               playable zoom (zoomed far out it is skipped to keep 60 fps on
     *               phones). Best on very dark boards.
     *  - 'field', 'block', 'window': raised pieces for the illustrated themes. They
     *               go with a `scene` (src/scenes), which adds textures and pictures.
     *  - 'outline': flat plus a crisp border in `ink`, so pieces separate by edge
     *               as well as colour. Good for accessibility themes.
     */
    pieceStyle: 'flat',
    /**
     * Corner roundness of cells and pieces, as a fraction of a cell side
     * (0 = square, 0.16 = gently rounded, 0.5 = fully round ends). Zones use
     * a little more, and the far zoom drops it to keep drawing fast.
     */
    radius: 0.16,
  },
};
