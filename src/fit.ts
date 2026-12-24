/**
 * Display text that must fit its box. Every theme has its own fonts, and some are
 * much wider than others (Silkscreen's "CLASSIC MEDIUM" is about 20 % wider than
 * Nunito's), so single-line titles, names and big numbers shrink to fit instead of
 * running into their neighbours.
 *
 * Fitting is explicit, not observed: main.ts calls scheduleFit() after it renders
 * one of these elements, and on resize, theme change and font loading. (Watching DOM
 * changes would fire for the timer every frame and force a layout each time.)
 */

/** Text that is fitted. Each is a single line (see the matching rules in style.css). */
export const FIT_SELECTOR = [
  '.hm-word', // the mode wordmark in the HUD
  '.hm-style', // the play style above it ("TIME ATTACK")
  '.menu-title',
  '.style-title',
  '.style-name',
  '.mode-tile-name',
  '.banner-title',
  '.countdown-num',
  '.results-score',
  '.tc-name',
].join(', ');

/** Elements that may wrap onto a second line when shrinking alone is not enough. */
const MAY_WRAP = '.hm-word';

/**
 * Shrink an element's text until it fits its width, never below `minScale` of its
 * stylesheet size. If it still does not fit and the element may wrap, it wraps (and
 * shrinks again only if its longest word is too wide). Otherwise CSS ends it with "…".
 */
export function fitText(el: HTMLElement, minScale = 0.6): void {
  el.style.fontSize = '';
  el.classList.remove('fit-wrap');
  if (el.clientWidth === 0) return; // not on screen: fitted when it is shown
  if (!overflows(el)) return;
  if (!shrink(el, minScale) && el.matches(MAY_WRAP)) {
    el.style.fontSize = '';
    el.classList.add('fit-wrap');
    if (overflows(el)) shrink(el, minScale);
  }
}

const overflows = (el: HTMLElement) => el.scrollWidth - el.clientWidth > 0.5;

/** Shrink towards a fit; returns true if the text fits. */
function shrink(el: HTMLElement, minScale: number): boolean {
  const base = parseFloat(getComputedStyle(el).fontSize);
  const min = base * minScale;
  let size = base;
  // the width is not quite proportional to the size (padding, letter-spacing, hinting),
  // so take a few steps
  for (let i = 0; i < 5 && overflows(el) && size > min; i++) {
    size = Math.max(min, size * (el.clientWidth / el.scrollWidth) * 0.98);
    el.style.fontSize = `${size.toFixed(2)}px`;
  }
  return !overflows(el);
}

/** Fit every visible element that needs it. */
export function fitAll(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>(FIT_SELECTOR).forEach((el) =>
    // the big score starts very large, and a long unit in a wide font needs more room
    fitText(el, el.matches('.results-score') ? 0.5 : undefined),
  );
}

let pending = 0;
/** Fit everything on the next frame (calls in the same frame are merged). */
export function scheduleFit(): void {
  if (pending) return;
  pending = requestAnimationFrame(() => {
    pending = 0;
    fitAll();
  });
}
