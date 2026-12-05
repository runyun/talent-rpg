// Icons of the five parts (spec 3.1): Sleep moon, Physical dumbbell, Mental open book,
// Social two people, Spiritual sunrise. Thin line drawings in the text color.
// The ring of a part (spec 3.1, 6.21): 5 segments, the icon in the middle, the next segment lit
// as far as its progress; on the last grace day the middle is filled (inverted).

import { el, svg } from '../dom.js';
import { text } from '../text.js';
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

function arc(index, share, cls, from = 0, width = 4) {
  const len = SEG_LEN * (share - from);
  const offset = -(index * (RING_C / SEGMENTS) + SEG_LEN * from);
  return `<circle class="${cls}" cx="26" cy="26" r="${RING_R}" fill="none" stroke-width="${width}" `
    + `stroke-dasharray="${len.toFixed(1)} ${(RING_C - len).toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" `
    + 'transform="rotate(-88 26 26)"/>';
}

/** Arcs from one ring position to another (positions 0-5: Lv plus the share of the next segment). */
function arcs(from, to, cls, width) {
  let out = '';
  for (let i = Math.floor(from); i < Math.min(SEGMENTS, Math.ceil(to)); i += 1) {
    const a = Math.max(0, from - i);
    const b = Math.min(1, to - i);
    if (b > a + 1e-6) out += arc(i, b, cls, a, width);
  }
  return out;
}

/** VoiceOver name of a ring (S491): "Mental, Lv 4 of 5". */
export function ringLabel(dim, lv) {
  return text('S491', { dimension: dimLabel(dim), lv });
}

/** S491, then S505 when today can still take it higher, S506 on the last grace day (spec 6.21), S549 on a break. */
export function ringFullLabel(dim, ring) {
  const parts = [ringLabel(dim, ring.lv || 0)];
  if (ring.maxPos !== null && ring.maxPos !== undefined && (ring.maxLv || 0) > (ring.lv || 0)) parts.push(text('S505', { lv: ring.maxLv }));
  if (ring.last) parts.push(text('S506'));
  if (ring.held) parts.push(text('S549')); // Take a break (5.1.12)
  return parts.join(' ');
}

/**
 * A ring: ring = { lv, progress, last, pos?, maxPos?, dropPos? }. size in px (default 30).
 * Today's preview (spec 6.21): the part today can still add is gray (#8a8a8a); on the last grace
 * day the part that drops tomorrow is a thin line (about 1.4 pt). Returns a span with role img.
 */
export function dimRing(dim, ring, { size = 30 } = {}) {
  const lv = Math.max(0, Math.min(SEGMENTS, ring.lv || 0));
  const pos = ring.pos !== undefined ? ring.pos : lv + (lv < SEGMENTS ? (ring.progress || 0) : 0);
  const drop = ring.dropPos !== null && ring.dropPos !== undefined && ring.dropPos < pos ? ring.dropPos : pos;
  const thin = Math.max(1, (1.4 * 52) / size);
  let marks = '';
  for (let i = 0; i < SEGMENTS; i += 1) marks += arc(i, 1, 'ring-off');
  marks += arcs(0, drop, 'ring-on');
  if (drop < pos) marks += arcs(drop, pos, 'ring-on ring-thin', thin);
  if (ring.maxPos !== null && ring.maxPos !== undefined && ring.maxPos > pos) marks += arcs(pos, ring.maxPos, 'ring-max');
  const drawing = svg(marks, '0 0 52 52');
  drawing.classList.add('ring-art');
  drawing.setAttribute('aria-hidden', 'true');
  const middle = el('span', { class: `ring-mid${ring.last ? ' ring-last' : ''}` }, dimIcon(dim));
  return el('span', {
    class: `ring dim-ring${ring.last ? ' is-last' : ''}`,
    role: 'img',
    'aria-label': ringFullLabel(dim, { ...ring, lv }),
    style: `width:${size}px;height:${size}px`,
  }, drawing, middle);
}

/**
 * The big ring of a part page (about 120pt). Number themes with no room for "→{lv}" in the Today
 * header (Stamp, Emblem, Outline) show it here instead (spec 6.21); other themes hide it.
 */
export function bigRing(dim, ring) {
  const more = (ring.maxLv || 0) > (ring.lv || 0);
  return el('div', { class: 'big-ring' },
    dimRing(dim, ring, { size: 120 }),
    more ? el('span', { class: 'big-ring-next muted num', 'aria-hidden': 'true' }, `→${ring.maxLv}`) : null);
}

/** The Mana diamond (Me header, finish screen tile). */
export const MANA_ICON = '<path d="M12 3l7 9-7 9-7-9z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>';
