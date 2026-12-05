// First-time hints (spec 3.1: S185, S186, S187, S515, S516, S517): one gray line next to the thing
// it explains, never framed or tappable. Each one shows once in a lifetime and is written into
// player.seenExplanations when it shows. When one opening of a screen qualifies for two, only the
// one with the smaller number shows; the other waits for the next time that screen opens.

import { el } from '../dom.js';
import { text } from '../text.js';
import { state, savePlayer } from '../store.js';

// The hint each screen shows during this visit (kept through redraws of the same visit).
const live = new Map();

const num = (key) => Number(String(key).replace(/\D/g, ''));

/** A screen was opened anew (not a redraw): it may show a new hint this time. */
export function newVisit(screen) {
  live.delete(screen);
}

/**
 * The hint to show on a screen now: candidates are the keys whose condition holds. Returns the
 * key shown during this visit (marking it seen the first time), or null.
 */
export function pickHint(screen, candidates) {
  if (live.has(screen)) return live.get(screen);
  const seen = (state.player && state.player.seenExplanations) || [];
  const key = candidates.filter(Boolean).filter((k) => !seen.includes(k)).sort((a, b) => num(a) - num(b))[0] || null;
  if (!key) return null;
  live.set(screen, key);
  savePlayer({ ...state.player, seenExplanations: [...seen, key] });
  return key;
}

/** The hint line (one gray small line). */
export function hintLine(key, cls = '') {
  return el('p', { class: `muted small first-hint ${cls}`.trim() }, text(key));
}
