// Small animation helpers (spec 3.3): numbers that count up, and the record of animations that
// play only once ("first time", "the first time that day", "since last time": player.animSeen).

import { state, savePlayer } from '../store.js';
import { fmtNumber } from '../format.js';
import { reduceMotion } from '../motion.js';
import { CONFIG } from '../config.js';

/** What was seen of a once-only animation (player.animSeen[key]), or undefined. */
export function seenOf(key) {
  return state.player && state.player.animSeen ? state.player.animSeen[key] : undefined;
}

/** Remember once-only animations: merge patch into player.animSeen and save. */
export function markSeen(patch) {
  if (!state.player) return Promise.resolve();
  const animSeen = { ...(state.player.animSeen || {}), ...patch };
  return savePlayer({ ...state.player, animSeen });
}

/**
 * Count a number from `from` to `to` in ms after the screen's 0.4 s wait (straight to the new value
 * with Reduced). fmt turns a number into its text.
 */
export function countUp(node, from, to, ms = 300, { fmt = (n) => fmtNumber(n, true), delay = CONFIG.animDelayMs } = {}) {
  node.textContent = fmt(from);
  if (reduceMotion() || from === to) {
    setTimeout(() => { node.textContent = fmt(to); }, reduceMotion() ? delay : 0);
    return;
  }
  setTimeout(() => {
    const start = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - start) / ms);
      node.textContent = fmt(Math.round(from + (to - from) * k));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, delay);
}

/** Add a class that plays a CSS animation after the screen's wait; it is removed when it ends. */
export function playLater(node, cls, delay = CONFIG.animDelayMs) {
  if (!node) return;
  setTimeout(() => {
    node.classList.add(cls);
    node.addEventListener('animationend', () => node.classList.remove(cls), { once: true });
  }, delay);
}

/**
 * A thin line drawn once around a ring, clockwise, then fading (Quick; a ring kept by a rest day
 * or a break: spec 3.3). With Reduced it only fades in and out.
 */
export function traceRing(ringNode, delay = CONFIG.animDelayMs) {
  if (!ringNode) return;
  const ns = 'http://www.w3.org/2000/svg';
  const art = document.createElementNS(ns, 'svg');
  art.setAttribute('viewBox', '0 0 52 52');
  art.setAttribute('class', 'ring-trace');
  art.setAttribute('aria-hidden', 'true');
  const c = document.createElementNS(ns, 'circle');
  c.setAttribute('cx', '26');
  c.setAttribute('cy', '26');
  c.setAttribute('r', '25');
  c.setAttribute('pathLength', '1');
  art.append(c);
  setTimeout(() => {
    if (!ringNode.isConnected) return;
    ringNode.append(art);
    art.addEventListener('animationend', (e) => { if (e.target === art) art.remove(); });
  }, delay);
}

/** A number box rolls one place like an odometer (up or down) after the wait. */
export function rollNumber(node, dir = 'up', delay = CONFIG.animDelayMs) {
  playLater(node, dir === 'down' ? 'roll-down' : 'roll-up', delay);
}
