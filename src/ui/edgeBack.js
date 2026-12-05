// Swipe right from the left edge = back (spec 3.1, 3.3, 5.12), only on a page pushed from the right.
// Home-screen apps get no system back gesture, so the app does it. Page changes have no animation:
// the page does not follow the finger; let go past about a third of the screen width and it goes
// back at once, otherwise nothing happens.
// Row swipes start at least 24 pt from the edge, so the two never meet.

import { app } from './app.js';

const EDGE = 24;

export function startEdgeBack() {
  let drag = null;
  document.addEventListener('touchstart', (e) => {
    drag = null;
    if (e.touches.length !== 1 || !app.canGoBack || !app.canGoBack()) return;
    if (document.querySelector('.sheet-backdrop')) return;
    const t = e.touches[0];
    if (t.clientX > EDGE) return;
    drag = { x0: t.clientX, y0: t.clientY, dx: 0, on: false };
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!drag) return;
    const t = e.touches[0];
    const dx = t.clientX - drag.x0;
    const dy = t.clientY - drag.y0;
    if (!drag.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        drag = null;
        return;
      }
      if (dx < 10) return;
      drag.on = true;
    }
    drag.dx = Math.max(0, dx);
  }, { passive: true });
  document.addEventListener('touchend', () => {
    const go = drag && drag.on && drag.dx > window.innerWidth / 3;
    drag = null;
    if (go) app.back();
  });
  document.addEventListener('touchcancel', () => {
    drag = null;
  });
}
