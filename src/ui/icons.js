// Icons of the five parts (spec 3.1): Sleep moon, Physical dumbbell, Mental open book,
// Social two people, Spiritual sunrise. Thin line drawings in the text color.

import { el, svg } from '../dom.js';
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
