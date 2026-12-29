/** A box on the screen, in viewport pixels. */
export interface Box { top: number; bottom: number; left: number; right: number }

/**
 * How far from the bottom of the window the saved bar must sit so that it covers none of the buttons at the
 * foot of a screen. `own` is where the styles put it; it only ever moves up, past each button it would cover.
 */
export function toastBottom(bar: { height: number; left: number; right: number; own: number }, feet: Box[], windowHeight: number, gap = 8): number {
  let bottom = bar.own;
  for (const f of [...feet].sort((a, b) => b.top - a.top)) {
    const low = windowHeight - bottom;
    if (f.right > bar.left && f.left < bar.right && f.top < low && f.bottom > low - bar.height) bottom = windowHeight - f.top + gap;
  }
  // No room above: stay where the styles put it rather than leave the screen.
  return bottom + bar.height > windowHeight ? bar.own : bottom;
}

/** What sits at the foot of a screen and has to stay usable. A new foot button belongs in this list. */
export const FOOT = ".lg-bar, .savebar, .pairbtns.bottom, .addbar, .tripsave, .triplist-foot, .tripfoot, .tripfinish, .setfoot, .addaccounts, .ov-rows";
