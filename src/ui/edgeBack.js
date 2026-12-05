// Swipe right from the left edge = back (spec 3.1, 5.12), only on a page pushed from the right.
// Home-screen apps get no system back gesture, so the app does it: the page follows the finger
// and, let go past a third of the screen (or with a quick flick), goes back; otherwise it springs
// back. With Reduced the page does not follow the finger; letting go past the line goes back.
// Row swipes start at least 24 pt from the edge, so the two never meet.

import { reduceMotion } from '../motion.js';
import { app } from './app.js';

const EDGE = 24;

export function startEdgeBack(root) {
  let drag = null;
  const page = () => root.firstElementChild;
  const reset = (node) => {
    if (!node) return;
    node.style.transition = '';
    node.style.transform = '';
  };
  document.addEventListener('touchstart', (e) => {
    drag = null;
    if (e.touches.length !== 1 || !app.canGoBack || !app.canGoBack()) return;
    if (document.querySelector('.sheet-backdrop')) return;
    const t = e.touches[0];
    if (t.clientX > EDGE) return;
    drag = { x0: t.clientX, y0: t.clientY, dx: 0, t0: performance.now(), on: false };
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
    const node = page();
    if (node && !reduceMotion()) {
      node.style.transition = 'none';
      node.style.transform = `translateX(${drag.dx}px)`;
    }
  }, { passive: true });
  const end = () => {
    if (!drag || !drag.on) {
      drag = null;
      return;
    }
    const node = page();
    const fast = drag.dx > 40 && drag.dx / Math.max(1, performance.now() - drag.t0) > 0.5;
    const go = drag.dx > window.innerWidth / 3 || fast;
    drag = null;
    if (!go) {
      if (node && !reduceMotion()) {
        node.style.transition = 'transform 200ms ease-out';
        node.style.transform = 'translateX(0)';
        setTimeout(() => reset(node), 210);
      } else reset(node);
      return;
    }
    if (node && !reduceMotion()) {
      node.style.transition = 'transform 150ms ease-out';
      node.style.transform = `translateX(${window.innerWidth}px)`;
      setTimeout(() => app.back(), 150);
    } else app.back();
  };
  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', () => {
    reset(page());
    drag = null;
  });
}
