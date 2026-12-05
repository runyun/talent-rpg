// Animations (spec 3.3, 5.10): Full or Reduced, chosen in Settings. The first open follows the
// iPhone's Reduce Motion; after that only the app's own setting counts. The setting is written on
// <html data-motion="...">, so the CSS for Reduced (quick fades, nothing moves) applies everywhere.

/** Does the iPhone ask for less motion right now? Only read on the first open. */
export function systemReduced() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/** The setting for a first open: 'reduced' when the iPhone has Reduce Motion on, else 'full'. */
export function firstMotion() {
  return systemReduced() ? 'reduced' : 'full';
}

/** Apply a setting ('full' | 'reduced') to the page. */
export function applyMotion(setting) {
  document.documentElement.dataset.motion = setting === 'reduced' ? 'reduced' : 'full';
}

/** Is the app set to Reduced? (Before the setting is read: the iPhone's own choice.) */
export function reduceMotion() {
  const m = document.documentElement.dataset.motion;
  return m ? m === 'reduced' : systemReduced();
}

/** Run fn after an animation of ms, or right away with Reduced (stay times do not change). */
export function afterMotion(ms, fn) {
  return setTimeout(fn, reduceMotion() ? Math.min(ms, 150) : ms);
}
