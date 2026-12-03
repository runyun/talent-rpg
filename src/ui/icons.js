// Icons of the five parts (spec 3.1): Sleep moon, Physical dumbbell, Mental open book,
// Social two people, Spiritual sunrise. Thin line drawings in the text color.
// The ring of a part (spec 3.1, 6.21): 5 segments, the icon in the middle, the next segment lit
// as far as its progress; on the last grace day the middle is filled (inverted).

import { el, svg } from '../dom.js';
import { fill, title } from '../text.js';
import { dimLabel } from '../model/dims.js';

const PATHS = {
  sleep: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  physical: '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
  mental: '<path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5v13"/>',
  social: '<circle cx="8.5" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.5"/><path d="M3 19c0-3.3 2.5-5.5 5.5-5.5S14 15.7 14 19M14.5 14.2c.6-.3 1.3-.4 2-.4 2.6 0 4.5 1.9 4.5 4.7"/>',
  spiritual: '<path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 6.5V9M5.2 9.7l1.6 1.6M18.8 9.7l-1.6 1.6M7 21h10"/>',
};

/** The icon of a part as an inline SVG (aria-hidden; pass label to name it for VoiceOver). */
export function dimIcon(dim, { label = false } = {}) {
  const node = svg(PATHS[dim] || '', '0 0 24 24');
  node.classList.add('dim-icon');
  if (label) {
    return el('span', { class: 'dim-icon-wrap', role: 'img', 'aria-label': dimLabel(dim) }, node);
  }
  return node;
}

const RING_R = 22;
const RING_C = 2 * Math.PI * RING_R;
const SEGMENTS = 5;
const SEG_GAP = 4;
const SEG_LEN = RING_C / SEGMENTS - SEG_GAP;

function arc(index, share, cls) {
  const len = SEG_LEN * share;
  const offset = -(index * (RING_C / SEGMENTS));
  return `<circle class="${cls}" cx="26" cy="26" r="${RING_R}" fill="none" stroke-width="4" `
    + `stroke-dasharray="${len.toFixed(1)} ${(RING_C - len).toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" `
    + 'transform="rotate(-88 26 26)"/>';
}

/** VoiceOver name of a ring: "Mental · Lv 4 of 5" (the TI21 progress words). */
export function ringLabel(dim, lv) {
  return fill(title('TI21').progress, { dimension: dimLabel(dim), x: lv, y: SEGMENTS });
}

/**
 * A ring: ring = { lv, progress, last }. size in px (default 30). Returns a span with role img.
 */
export function dimRing(dim, ring, { size = 30 } = {}) {
  const lv = Math.max(0, Math.min(SEGMENTS, ring.lv || 0));
  let marks = '';
  for (let i = 0; i < SEGMENTS; i += 1) marks += arc(i, 1, i < lv ? 'ring-on' : 'ring-off');
  if (lv < SEGMENTS && ring.progress > 0) marks += arc(lv, ring.progress, 'ring-on');
  const drawing = svg(marks, '0 0 52 52');
  drawing.classList.add('ring-art');
  drawing.setAttribute('aria-hidden', 'true');
  const middle = el('span', { class: `ring-mid${ring.last ? ' ring-last' : ''}` }, dimIcon(dim));
  return el('span', {
    class: `ring dim-ring${ring.last ? ' is-last' : ''}`,
    role: 'img',
    'aria-label': ringLabel(dim, lv),
    style: `width:${size}px;height:${size}px`,
  }, drawing, middle);
}
