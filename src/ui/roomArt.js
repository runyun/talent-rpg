// The room drawing (spec 5.14): a front view of one room (back wall and floor line), lines in the
// theme's text color, fills in the card color, black, white and gray only, even line widths, no
// textures or gradients. Everything is our own SVG markup.
//
// - A floor-to-ceiling window; the view (Window item) is clipped to the glass, and the frame is
//   drawn last so nothing covers it.
// - The layout decides where the window, desk, chair, lamp, rug, seat, bed, shelf, wall item, the
//   five things that grow and the holiday decoration go (copy sheet "Room layouts").
// - Window: day 06:00-18:00 (sun), night otherwise (moon and stars), with the season on top; at
//   night lamps are lit. All of it is decided when the page is drawn, never on a timer.
// - Each stage of a thing that grows is its own <g class="gs" data-s="n">, so the parts that are
//   new since last seen can grow in (3.3).

import { svg } from '../dom.js';
import { seasonOf } from '../data/room.js';

export const W = 400;
export const H = 250;
const F = 190; // floor line
const TOP = 12; // window top (near the ceiling)

// ---- Layouts (copy sheet "Room layouts") ----

const LAYOUTS = {
  'window-in-the-middle': {
    window: { x: 140, w: 120 },
    desk: { x: 56, w: 76 },
    floorLamp: { x: 380 },
    shelf: { x: 292, y: 60, w: 92 },
    wall: { x: 56, y: 92 },
    rug: { x: 200, y: 222 },
    seat: { x: 306, y: 234 },
    sleep: { x: 222 },
    physical: { x: 126 },
    mental: { x: 338, floor: { x: 338, y: F } },
    social: { x: 92, y: 240, wall: { x: 102, y: 106 } },
    spiritual: { x: 196, chime: { x: 164 } },
    holiday: { x: 108 },
  },
  'desk-by-the-window': {
    window: { x: 14, w: 120 },
    desk: { x: 190, w: 76 },
    floorLamp: { x: 248 },
    shelf: { x: 292, y: 60, w: 92 },
    wall: { x: 190, y: 98 },
    rug: { x: 222, y: 224 },
    seat: { x: 124, y: 234 },
    sleep: { x: 200 },
    physical: { x: 372 },
    mental: { x: 338, floor: { x: 338, y: F } },
    social: { x: 318, y: 242, wall: { x: 290, y: 128 } },
    spiritual: { x: 74, chime: { x: 104 } },
    holiday: { x: 270 },
  },
  'bed-by-the-window': {
    window: { x: 266, w: 120 },
    desk: { x: 206, w: 58 },
    floorLamp: { x: 162 },
    shelf: { x: 12, y: 80, w: 78 },
    bed: { x: 62 },
    wall: { x: 206, y: 96 },
    rug: { x: 214, y: 224 },
    seat: { x: 316, y: 236 },
    sleep: { x: 102 },
    physical: { x: 250 },
    mental: { x: 62, floor: { x: 146, y: 240 } },
    social: { x: 104, y: 242, wall: { x: 150, y: 106 } },
    spiritual: { x: 326, chime: { x: 296 } },
    holiday: { x: 128 },
  },
};

export const layoutOf = (code) => LAYOUTS[code] || LAYOUTS['window-in-the-middle'];

const r1 = (n) => Math.round(n * 10) / 10;

// ---- Furniture ----

/** The height of a desk's top above the floor line. */
const DESK_TOP = {
  'folding-table': 38, 'writing-desk': 40, 'standing-desk': 58, 'round-table': 36,
};
export const deskTopY = (code) => F - (DESK_TOP[code] || 38);

const DESKS = {
  'folding-table': (x, w) => `<path d="M${x - w / 2} ${F - 38}h${w}"/><path d="M${x - w / 2 + 8} ${F - 38}L${x + w / 2 - 10} ${F}M${x + w / 2 - 8} ${F - 38}L${x - w / 2 + 10} ${F}"/>`,
  'writing-desk': (x, w) => `<rect x="${x - w / 2}" y="${F - 40}" width="${w}" height="7" class="fill"/><path d="M${x - w / 2 + 4} ${F - 33}V${F}M${x + w / 2 - 4} ${F - 33}V${F}"/><rect x="${x + w / 2 - 28}" y="${F - 33}" width="24" height="14" class="fill"/><path d="M${x + w / 2 - 20} ${F - 26}h8"/>`,
  'standing-desk': (x, w) => `<rect x="${x - w / 2}" y="${F - 58}" width="${w}" height="6" class="fill"/><path d="M${x - w / 2 + 12} ${F - 52}V${F}M${x + w / 2 - 12} ${F - 52}V${F}M${x - w / 2 + 4} ${F}h16M${x + w / 2 - 20} ${F}h16"/>`,
  'round-table': (x, w) => `<ellipse cx="${x}" cy="${F - 36}" rx="${w / 2}" ry="5" class="fill"/><path d="M${x} ${F - 31}V${F - 2}M${x - 14} ${F}q14-6 28 0"/>`,
};

const CHAIRS = {
  stool: (x) => `<path d="M${x - 12} ${F - 24}h24M${x - 9} ${F - 24}l-3 24M${x + 9} ${F - 24}l3 24M${x - 10} ${F - 10}h20"/>`,
  'office-chair': (x) => `<rect x="${x - 13}" y="${F - 46}" width="26" height="20" rx="4" class="fill"/><path d="M${x - 15} ${F - 24}h30M${x} ${F - 24}v14M${x - 12} ${F - 2}l12-8 12 8"/>`,
  armchair: (x) => `<rect x="${x - 20}" y="${F - 42}" width="40" height="30" rx="6" class="fill"/><path d="M${x - 20} ${F - 28}v28M${x + 20} ${F - 28}v28M${x - 13} ${F - 12}h26"/>`,
  'rocking-chair': (x) => `<path d="M${x - 8} ${F - 50}l-4 32h24M${x - 8} ${F - 50}h4M${x - 12} ${F - 18}l-2 14M${x + 12} ${F - 18}l2 14"/><path d="M${x - 22} ${F - 6}q22 10 44 0"/>`,
};

/** Lamps: on the desk (Desk lamp, Mushroom lamp) or standing (Floor lamp, Arc lamp). Lit at night. */
const LAMPS = {
  'desk-lamp': (x, y, lit) => `<path d="M${x - 7} ${y}h14M${x} ${y}l-5-18 10-8"/><path d="M${x + 3} ${y - 30}l13 4-4 10z" class="fill"/>${lit ? `<path class="lamp-light" d="M${x + 9} ${y - 13}l-1 5M${x + 13} ${y - 13}v5M${x + 17} ${y - 14}l1 5"/>` : ''}`,
  'mushroom-lamp': (x, y, lit) => `<path d="M${x - 5} ${y}h10M${x} ${y}v-10"/><path d="M${x - 10} ${y - 10}a10 9 0 0 1 20 0z" class="fill"/>${lit ? `<path class="lamp-light" d="M${x - 14} ${y - 12}h-4M${x + 14} ${y - 12}h4M${x - 9} ${y - 21}l-3-3M${x + 9} ${y - 21}l3-3"/>` : ''}`,
  'floor-lamp': (x, y, lit) => `<path d="M${x - 8} ${y}h16M${x} ${y}V${y - 96}"/><path d="M${x - 13} ${y - 96}h26l-5-15h-16z" class="fill"/>${lit ? `<path class="lamp-light" d="M${x - 8} ${y - 91}l-2 5M${x} ${y - 91}v5M${x + 8} ${y - 91}l2 5"/>` : ''}`,
  'arc-lamp': (x, y, lit) => `<path d="M${x - 9} ${y}h18M${x} ${y}V${y - 80}q0-30-36-30V${y - 104}"/><path d="M${x - 46} ${y - 92}a10 8 0 0 1 20 0z" class="fill"/>${lit ? `<path class="lamp-light" d="M${x - 42} ${y - 88}l-2 5M${x - 36} ${y - 88}v5M${x - 30} ${y - 88}l2 5"/>` : ''}`,
};
const ON_DESK = ['desk-lamp', 'mushroom-lamp'];

/** Rugs: one outline, told apart by shape. */
const RUGS = {
  oval: (x, y) => `<ellipse cx="${x}" cy="${y}" rx="62" ry="12" class="fill"/>`,
  runner: (x, y) => `<rect x="${x - 70}" y="${y - 7}" width="140" height="14" class="fill"/>`,
  'half-moon': (x, y) => `<path d="M${x - 46} ${y - 8}h92a46 18 0 0 1-92 0z" class="fill"/>`,
  pebble: (x, y) => `<path d="M${x - 52} ${y + 2}c-4-12 22-16 40-14s34-6 50 2 10 16-12 18-30 4-48 2-28-2-30-8z" class="fill"/>`,
};

/** Seats (the guest's seat; Friends' corner uses the same style). Returns markup and the seat height. */
const SEAT_TOP = {
  'floor-cushions': 7, 'small-sofa': 16, bench: 16, 'bean-bag': 14,
};
const SEATS = {
  'floor-cushions': (x, y, s = 1) => `<ellipse cx="${x}" cy="${y - 3 * s}" rx="${16 * s}" ry="${4 * s}" class="fill"/><ellipse cx="${x + 4 * s}" cy="${y - 8 * s}" rx="${12 * s}" ry="${3 * s}" class="fill"/>`,
  'small-sofa': (x, y, s = 1) => `<rect x="${x - 24 * s}" y="${y - 30 * s}" width="${48 * s}" height="${16 * s}" rx="${4 * s}" class="fill"/><rect x="${x - 28 * s}" y="${y - 18 * s}" width="${56 * s}" height="${14 * s}" rx="${4 * s}" class="fill"/><path d="M${x - 24 * s} ${y - 4 * s}v${4 * s}M${x + 24 * s} ${y - 4 * s}v${4 * s}"/>`,
  bench: (x, y, s = 1) => `<rect x="${x - 26 * s}" y="${y - 18 * s}" width="${52 * s}" height="${5 * s}" class="fill"/><path d="M${x - 20 * s} ${y - 13 * s}V${y}M${x + 20 * s} ${y - 13 * s}V${y}"/>`,
  'bean-bag': (x, y, s = 1) => `<path d="M${x - 18 * s} ${y}c-4-${12 * s} 4-${20 * s} ${18 * s}-${20 * s}s${22 * s} ${8 * s} ${18 * s} ${20 * s}z" class="fill"/>`,
};

const BEDS = {
  futon: (x) => `<rect x="${x - 50}" y="${F - 10}" width="100" height="10" rx="3" class="fill"/><rect x="${x - 46}" y="${F - 16}" width="22" height="6" rx="3" class="fill"/>`,
  'low-bed': (x) => `<rect x="${x - 52}" y="${F - 36}" width="6" height="36" class="fill"/><rect x="${x - 52}" y="${F - 18}" width="104" height="12" class="fill"/><rect x="${x - 46}" y="${F - 26}" width="98" height="8" rx="3" class="fill"/><path d="M${x - 48} ${F - 6}v6M${x + 48} ${F - 6}v6"/>`,
  daybed: (x) => `<rect x="${x - 52}" y="${F - 44}" width="104" height="18" class="fill"/><rect x="${x - 52}" y="${F - 26}" width="104" height="14" class="fill"/><path d="M${x - 52} ${F - 44}v44M${x + 52} ${F - 44}v44M${x - 46} ${F - 12}v12M${x + 46} ${F - 12}v12"/>`,
  hammock: (x) => `<path d="M${x - 50} ${F}V${F - 50}M${x + 50} ${F}V${F - 50}M${x - 56} ${F}h12M${x + 44} ${F}h12"/><path d="M${x - 50} ${F - 44}q50 40 100 0" class="fill"/><path d="M${x - 50} ${F - 44}q50 24 100 0"/>`,
};

// ---- The window and the view ----

const VIEWS = {
  mountain: (x, w) => `<path d="M${x} ${F - 50}l${w * 0.22}-34 ${w * 0.14} 16 ${w * 0.22}-30 ${w * 0.42} 46V${F}H${x}z" class="fill"/>`,
  city: (x, w) => {
    const hs = [40, 62, 48, 74, 54, 66, 44];
    const bw = w / hs.length;
    let d = `M${x} ${F}`;
    hs.forEach((h, i) => { d += `V${F - 28 - h}h${r1(bw)}`; });
    return `<path d="${d}V${F}z" class="fill"/><path d="M${x + bw + 4} ${F - 70}h4M${x + 3 * bw + 4} ${F - 82}h4M${x + 5 * bw + 4} ${F - 76}h4"/>`;
  },
  sea: (x, w) => `<path d="M${x} ${F - 64}H${x + w}"/><path d="M${x + 6} ${F - 50}q8-5 16 0t16 0 16 0 16 0 16 0 16 0 16 0"/><path d="M${x + 16} ${F - 34}q8-5 16 0t16 0 16 0 16 0 16 0"/>`,
};
// The top edge of each view (for winter's snow line).
const SNOW_LINE = {
  mountain: (x, w) => `<path class="snow" d="M${x} ${F - 50}l${w * 0.22}-34 ${w * 0.14} 16 ${w * 0.22}-30 ${w * 0.42} 46"/>`,
  city: (x, w) => {
    const hs = [40, 62, 48, 74, 54, 66, 44];
    const bw = w / hs.length;
    return hs.map((h, i) => `<path class="snow" d="M${r1(x + i * bw)} ${F - 28 - h}h${r1(bw)}"/>`).join('');
  },
  sea: () => '',
};

/** Scattered points inside the glass, the same every time for a given seed. */
function scatter(x, w, n, seed) {
  const out = [];
  let s = seed;
  for (let i = 0; i < n; i += 1) {
    s = (s * 9301 + 49297) % 233280;
    const a = s / 233280;
    s = (s * 9301 + 49297) % 233280;
    const b = s / 233280;
    out.push([r1(x + 6 + a * (w - 12)), r1(TOP + 8 + b * 80)]);
  }
  return out;
}

function sky(x, w, { day, month, rain, fullMoon }) {
  const season = seasonOf(month);
  const cx = x + w * 0.72;
  const parts = [];
  if (season === 'summer' && rain) {
    // Rain (day or night): slanted short lines only.
    for (const [px, py] of scatter(x, w, 14, 7)) parts.push(`<path d="M${px} ${py}l-3 7"/>`);
    return parts.join('');
  }
  if (day) {
    if (season === 'summer') {
      const rays = Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4;
        return `M${r1(cx + Math.cos(a) * 13)} ${r1(36 + Math.sin(a) * 13)}L${r1(cx + Math.cos(a) * 18)} ${r1(36 + Math.sin(a) * 18)}`;
      }).join('');
      parts.push(`<circle cx="${cx}" cy="36" r="9"/><path d="${rays}"/>`);
    } else {
      parts.push(`<circle cx="${cx}" cy="34" r="7"/><path d="M${x + 14} 58h22a6 6 0 0 0-6-8 8 8 0 0 0-14 4z"/>`);
    }
  } else {
    parts.push(fullMoon ? `<circle cx="${cx}" cy="34" r="8" class="moon"/>` : `<path d="M${cx - 4} 26a9 9 0 1 0 8 12 7 7 0 1 1-8-12z"/>`);
    parts.push(`<path d="M${x + 20} 30l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM${x + 34} 52l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM${cx - 20} 62l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/>`);
  }
  if (season === 'winter') for (const [px, py] of scatter(x, w, 12, 3)) parts.push(`<circle cx="${px}" cy="${py}" r="1.3" class="dot"/>`);
  if (season === 'spring') for (const [px, py] of scatter(x, w, 8, 5)) parts.push(`<path d="M${px} ${py - 2}l2 2-2 2-2-2z" class="dot"/>`);
  if (season === 'autumn') for (const [px, py] of scatter(x, w, 8, 11)) parts.push(`<path d="M${px - 3} ${py}q3-4 6 0q-3 4-6 0z"/>`);
  return `<g class="season season-${season}">${parts.join('')}</g>`;
}

function windowArt(lay, view, env, id) {
  const { x, w } = lay.window;
  const glass = `<rect x="${x}" y="${TOP}" width="${w}" height="${F - TOP}"/>`;
  const v = VIEWS[view] || VIEWS.mountain;
  const snow = seasonOf(env.month) === 'winter' && env.day ? (SNOW_LINE[view] || SNOW_LINE.mountain)(x, w) : '';
  return {
    glass: `<defs><clipPath id="${id}">${glass}</clipPath></defs><rect x="${x}" y="${TOP}" width="${w}" height="${F - TOP}" class="glass"/><g clip-path="url(#${id})">${sky(x, w, env)}${v(x, w)}${snow}</g>`,
    frame: `<g class="window-frame"><rect x="${x}" y="${TOP}" width="${w}" height="${F - TOP}"/><path d="M${x + w / 2} ${TOP}V${F}M${x} ${TOP + 40}H${x + w}"/></g>`,
  };
}

// ---- The wall: data (5.14) ----

const WALLS = {
  calendar: (x, y, data) => {
    const dots = (data && data.week) || [];
    const cell = (i) => (i < 4 ? [x - 15 + i * 10, y - 4] : [x - 10 + (i - 4) * 10, y + 10]);
    const marks = dots.map((on, i) => (on ? `<circle cx="${cell(i)[0]}" cy="${cell(i)[1]}" r="2.6" class="dot"/>` : '')).join('');
    return `<rect x="${x - 22}" y="${y - 24}" width="44" height="46" class="fill"/><path d="M${x - 22} ${y - 14}h44"/>${marks}`;
  },
  clock: (x, y, data) => {
    const [hh, mm] = ((data && data.time) || '10:10').split(':').map(Number);
    const ha = (((hh % 12) + mm / 60) / 12) * 2 * Math.PI;
    const ma = (mm / 60) * 2 * Math.PI;
    const hand = (a, l) => `M${x} ${y}L${r1(x + Math.sin(a) * l)} ${r1(y - Math.cos(a) * l)}`;
    return `<circle cx="${x}" cy="${y}" r="18" class="fill"/><path d="${hand(ha, 9)}${hand(ma, 14)}"/>`;
  },
  'poster-frame': (x, y, data) => {
    const best = data && data.best;
    const inside = best
      ? `<text x="${x}" y="${y + 2}" text-anchor="middle" class="poster-num">${best.value}</text><text x="${x}" y="${y + 13}" text-anchor="middle" class="poster-unit">${best.unit || ''}</text>`
      : '';
    return `<rect x="${x - 20}" y="${y - 26}" width="40" height="52" class="fill"/><rect x="${x - 15}" y="${y - 21}" width="30" height="42"/>${inside}`;
  },
};

// ---- The shelf ----

function shelfArt(lay, labels) {
  const { x, y, w } = lay.shelf;
  const step = w / 6;
  const plaques = labels.slice(0, 6).map((l, i) => {
    const px = r1(x + 3 + i * step);
    return `<g class="plaque-${i}"><rect x="${px}" y="${y - 17}" width="${r1(step - 4)}" height="16" class="fill"/><text x="${r1(px + (step - 4) / 2)}" y="${y - 5.5}" text-anchor="middle" class="plaque">${l}</text></g>`;
  }).join('');
  return `<path d="M${x} ${y}h${w}M${x + 6} ${y}v6M${x + w - 6} ${y}v6"/>${plaques}`;
}

// ---- Things that grow (copy sheet "Things that grow"): 8 stages each ----

const g = (n, body) => `<g class="gs" data-s="${n}">${body}</g>`;
const upTo = (stage, f) => Array.from({ length: stage }, (_, i) => f(i + 1)).join('');
const pot = (x) => `<path d="M${x - 9} ${F - 16}h18l-2 16h-14z" class="fill"/>`;

const GROW = {
  // Sleep: hangs from the ceiling.
  'moon-mobile': (st, a) => {
    if (!st) return '';
    const L = 10 + st * 3;
    const xs = (k) => r1(a.x - L + (2 * L * k) / Math.max(1, st - 1 || 1));
    return `<path d="M${a.x} 0v22M${a.x - L} 22h${2 * L}"/>${g(1, `<path d="M${a.x - L} 22v6"/><path d="M${a.x - L - 3} 30a6 6 0 1 0 6 7 4.5 4.5 0 1 1-6-7z" class="fill"/>`)}${upTo(st - 1, (k) => g(k + 1, `<path d="M${xs(k)} 22v${8 + (k % 3) * 5}"/><path d="M${xs(k)} ${30 + (k % 3) * 5}l1.5 3 3 .5-2.3 2 .6 3-2.8-1.5-2.8 1.5.6-3-2.3-2 3-.5z" class="fill"/>`))}`;
  },
  'star-lantern': (st, a) => {
    if (!st) return '';
    const cy = 42;
    const star = Array.from({ length: 10 }, (_, i) => {
      const ang = (i * Math.PI) / 5 - Math.PI / 2;
      const rr = i % 2 ? 4.5 : 10;
      return `${i ? 'L' : 'M'}${r1(a.x + Math.cos(ang) * rr)} ${r1(cy + Math.sin(ang) * rr)}`;
    }).join('');
    const rays = upTo(st, (k) => {
      const ang = ((k - 1) * Math.PI) / 4 - Math.PI / 2 + Math.PI / 8;
      return g(k, `<path d="M${r1(a.x + Math.cos(ang) * 14)} ${r1(cy + Math.sin(ang) * 14)}L${r1(a.x + Math.cos(ang) * 19)} ${r1(cy + Math.sin(ang) * 19)}"/>`);
    });
    return `<path d="M${a.x} 0v32"/>${g(1, `<path d="${star}z" class="fill"/>`)}${rays}`;
  },
  'paper-cranes': (st, a) => {
    if (!st) return '';
    const crane = (y) => `<path d="M${a.x - 7} ${y}l7-4 7 4-7 2.5z" class="fill"/><path d="M${a.x} ${y - 4}v-3"/>`;
    return `<path d="M${a.x} 0v${14 + st * 9}"/>${upTo(st, (k) => g(k, crane(18 + k * 9)))}`;
  },
  dreamcatcher: (st, a) => {
    if (!st) return '';
    const cy = 34;
    const web = [[-12, 0, 12, 0], [0, -12, 0, 12], [-8.5, -8.5, 8.5, 8.5], [-8.5, 8.5, 8.5, -8.5]];
    const lines = upTo(Math.min(st, 4), (k) => {
      const [x1, y1, x2, y2] = web[k - 1];
      return g(k, `<path d="M${a.x + x1} ${cy + y1}L${a.x + x2} ${cy + y2}"/>`);
    });
    const fx = [-7, -2.5, 2.5, 7];
    const feathers = st > 4 ? upTo(st - 4, (k) => g(k + 4, `<path d="M${a.x + fx[k - 1]} ${cy + 11}v${8 + (k % 2) * 4}"/><ellipse cx="${a.x + fx[k - 1]}" cy="${cy + 23 + (k % 2) * 4}" rx="2" ry="4.5" class="fill"/>`)) : '';
    return `<path d="M${a.x} 0v22"/><circle cx="${a.x}" cy="${cy}" r="12" class="fill"/>${lines}${feathers}`;
  },
  // Physical: a pot on the floor (stage 0: only the pot).
  seedling: (st, a) => `${upTo(st, (k) => {
    const y = F - 16 - k * 9;
    const side = k % 2 ? -1 : 1;
    const rr = 2.5 + k * 0.7;
    return g(k, `<path d="M${a.x} ${y + 9}V${y}"/><ellipse cx="${r1(a.x + side * (rr + 1))}" cy="${y + 2}" rx="${r1(rr)}" ry="${r1(rr * 0.6)}" class="fill"/>`);
  })}${pot(a.x)}`,
  fern: (st, a) => `${upTo(st, (k) => {
    const side = k % 2 ? -1 : 1;
    const len = 14 + k * 5;
    const ex = a.x + side * (6 + k * 2.4);
    const ey = F - 16 - len;
    return g(k, `<path d="M${a.x} ${F - 16}Q${a.x + side * 2} ${ey + 4} ${r1(ex)} ${ey}"/><path d="M${r1(a.x + side * 2)} ${F - 24 - len * 0.3}l${side * 4} -2M${r1(a.x + side * 3)} ${F - 22 - len * 0.6}l${side * 4} -2"/>`);
  })}${pot(a.x)}`,
  monstera: (st, a) => `${upTo(st, (k) => {
    const side = k % 2 ? -1 : 1;
    const y = F - 22 - k * 9;
    const sz = 4 + k * 0.9;
    const cx = r1(a.x + side * (sz + 2));
    return g(k, `<path d="M${a.x} ${F - 16}Q${a.x} ${y + 6} ${cx} ${y}"/><ellipse cx="${cx}" cy="${y}" rx="${r1(sz)}" ry="${r1(sz * 0.7)}" class="fill"/><path d="M${cx} ${y}l${side * r1(sz * 0.8)} -2"/>`);
  })}${pot(a.x)}`,
  bonsai: (st, a) => {
    const wide = 1.5 + Math.floor(st / 2) * 0.8;
    const spots = [[-10, -30], [8, -34], [-4, -42], [12, -24], [-14, -20], [2, -50], [-10, -46], [10, -44]];
    const trunk = st ? `<path d="M${a.x} ${F - 8}c-2-8 4-14-2-24s4-12 2-20" style="stroke-width:${wide}"/>` : '';
    return `${trunk}${upTo(st, (k) => g(k, `<ellipse cx="${a.x + spots[k - 1][0]}" cy="${F - 8 + spots[k - 1][1]}" rx="8" ry="4" class="fill"/>`))}<rect x="${a.x - 15}" y="${F - 8}" width="30" height="8" class="fill"/>`;
  },
  // Mental: under the shelf.
  books: (st, a, lay) => {
    if (!st) return '';
    const { x, y, w } = lay.shelf;
    const by = y + 40;
    const hs = [14, 18, 12, 16, 20, 15, 13, 19];
    const base = (w - 8) / 16 - 1.1; // 16 books fit the shelf's width
    let px = x + 4;
    const books = [];
    for (let i = 0; i < st * 2; i += 1) {
      const h = hs[i % hs.length];
      const bw = r1(base + (i % 3) * 0.6);
      books.push({ k: Math.floor(i / 2) + 1, svg: `<rect x="${r1(px)}" y="${by - h}" width="${bw}" height="${h}" class="${i % 3 === 2 ? 'gray' : 'fill'}"/>` });
      px += bw + 0.5;
    }
    return `<path d="M${x} ${by}h${w}"/>${upTo(st, (k) => g(k, books.filter((b) => b.k === k).map((b) => b.svg).join('')))}`;
  },
  'wall-puzzle': (st, a, lay) => {
    if (!st) return '';
    const x0 = a.x - 24;
    const y0 = lay.shelf.y + 16;
    const cells = upTo(st, (k) => {
      const i = k - 1;
      const cx = x0 + (i % 4) * 12;
      const cy = y0 + Math.floor(i / 4) * 14;
      return g(k, `<rect x="${cx}" y="${cy}" width="12" height="14" class="fill"/><circle cx="${cx + 12}" cy="${cy + 7}" r="2" class="fill"/>`);
    });
    return `<rect x="${x0 - 3}" y="${y0 - 3}" width="54" height="34"/>${cells}`;
  },
  'chess-set': (st, a) => {
    if (!st) return '';
    const p = a.floor || a;
    const top = p.y - 24;
    const sq = [0, 1, 2, 3].map((i) => `<rect x="${p.x - 14 + i * 7}" y="${top - 4}" width="7" height="4" class="${i % 2 ? 'fill' : 'gray'}"/>`).join('');
    const pieces = upTo(st, (k) => {
      const i = (k - 1) * 2;
      return g(k, [i, i + 1].map((j) => `<path d="M${r1(p.x - 13 + (j % 8) * 3.7)} ${top - 4}v-${j < 8 ? 5 : 7}" class="piece"/>`).join(''));
    });
    return `<path d="M${p.x - 18} ${top}h36M${p.x - 14} ${top}V${p.y}M${p.x + 14} ${top}V${p.y}"/>${sq}${pieces}`;
  },
  globe: (st, a) => {
    if (!st) return '';
    const p = a.floor || a;
    const cy = p.y - 36;
    const pins = upTo(st, (k) => {
      const ang = (k * 2.4) % (2 * Math.PI);
      const sx = p.x + Math.cos(ang) * 12;
      const sy = cy + Math.sin(ang) * 12;
      return g(k, `<path d="M${r1(sx)} ${r1(sy)}L${r1(p.x + Math.cos(ang) * 17)} ${r1(cy + Math.sin(ang) * 17)}"/><circle cx="${r1(p.x + Math.cos(ang) * 18)}" cy="${r1(cy + Math.sin(ang) * 18)}" r="1.4" class="dot"/>`);
    });
    return `<path d="M${p.x - 9} ${p.y}h18M${p.x} ${p.y}v-${36 - 18}"/><circle cx="${p.x}" cy="${cy}" r="13" class="fill"/><path d="M${p.x - 13} ${cy}h26M${p.x} ${cy - 13}q-8 13 0 26"/><path d="M${p.x + 16} ${cy - 10}a17 17 0 0 1-8 28"/>${pins}`;
  },
  // Social: beside the rug (Photo wall on the wall above it).
  'friends-corner': (st, a, lay, seat) => {
    if (!st) return '';
    const s = SEATS[seat] || SEATS['floor-cushions'];
    const tx = a.x;
    const ty = a.y - 12;
    const parts = [
      g(1, `<path d="M${tx - 20} ${ty}h40M${tx - 16} ${ty}v12M${tx + 16} ${ty}v12"/>`),
      g(2, s(tx - 34, a.y, 0.6)),
      g(3, `<path d="M${tx - 12} ${ty}a6 4 0 0 0 12 0z" class="fill"/><circle cx="${tx - 8}" cy="${ty - 2}" r="2"/><circle cx="${tx - 4}" cy="${ty - 2.5}" r="2"/>`),
      g(4, s(tx + 34, a.y, 0.6)),
      g(5, `<rect x="${tx - 58}" y="${a.y - 6}" width="14" height="5" class="fill"/><rect x="${tx - 56}" y="${a.y - 11}" width="11" height="5" class="fill"/>`),
      g(6, `<rect x="${tx + 3}" y="${ty - 6}" width="4" height="6" class="fill"/><rect x="${tx + 9}" y="${ty - 6}" width="4" height="6" class="fill"/>`),
      g(7, s(tx, a.y - 22, 0.5)),
      g(8, `<rect x="${tx + 14}" y="${ty - 9}" width="4" height="9" class="fill"/><path d="M${tx + 16} ${ty - 9}v-6"/><circle cx="${tx + 16}" cy="${ty - 17}" r="2.5" class="fill"/>`),
    ];
    // Seat 7 sits behind the table: draw it first.
    const shown = parts.slice(0, st);
    return st >= 7 ? [parts[6], ...shown.filter((_, i) => i !== 6)].join('') : shown.join('');
  },
  'photo-wall': (st, a) => {
    if (!st) return '';
    const p = a.wall;
    const frames = [[-20, -10, 14, 16], [-2, -14, 12, 12], [12, -8, 14, 18], [-22, 10, 12, 12], [-6, 4, 16, 12], [14, 14, 10, 10], [-18, 26, 14, 10], [2, 22, 12, 14]];
    return upTo(st, (k) => {
      const [dx, dy, w, h] = frames[k - 1];
      const x = p.x + dx;
      const y = p.y + dy;
      return g(k, `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="fill"/><circle cx="${x + w / 2}" cy="${y + h * 0.38}" r="${r1(Math.min(w, h) * 0.13)}"/><path d="M${r1(x + w * 0.3)} ${y + h - 2}q${r1(w * 0.2)}-${r1(h * 0.35)} ${r1(w * 0.4)} 0"/>`);
    });
  },
  guestbook: (st, a) => {
    if (!st) return '';
    const top = a.y - 26;
    const notes = upTo(st, (k) => {
      const nx = a.x - 13 + ((k - 1) % 4) * 7;
      const up = k > 4 ? 9 : 5;
      return g(k, `<rect x="${nx}" y="${top - 6 - up}" width="5" height="${up}" class="fill" transform="rotate(${(k % 3) * 6 - 6} ${nx + 2.5} ${top - 6})"/>`);
    });
    return `<path d="M${a.x - 14} ${top}h28M${a.x} ${top}V${a.y}M${a.x - 8} ${a.y}h16"/>${notes}<path d="M${a.x - 16} ${top - 2}l16-5 16 5-16 2z" class="fill"/><path d="M${a.x} ${top - 7}v7"/>`;
  },
  'board-games': (st, a) => {
    if (!st) return '';
    const ws = [30, 24, 28, 20, 26, 22, 18, 24];
    let y = a.y;
    return upTo(st, (k) => {
      const w = ws[k - 1];
      y -= 5;
      return g(k, `<rect x="${a.x - w / 2 + ((k % 2) * 2 - 1)}" y="${y}" width="${w}" height="5" class="fill"/>`);
    });
  },
  // Spiritual: on the floor in front of the window (Wind chime hangs from the ceiling).
  candles: (st, a) => upTo(st, (k) => {
    const i = k - 1;
    const x = a.x - 21 + (i % 4) * 14 + (i > 3 ? 7 : 0);
    const h = 10 + ((i * 5) % 7);
    const base = F - (i > 3 ? 0 : 2);
    return g(k, `<rect x="${x - 2}" y="${base - h}" width="4" height="${h}" class="fill"/><path d="M${x} ${base - h - 2}q-2-3 0-6q2 3 0 6z" class="flame"/>`);
  }),
  'stone-stack': (st, a) => {
    let y = F;
    return upTo(st, (k) => {
      const rx = 13 - k * 1.2;
      const ry = 4.2 - k * 0.25;
      y -= ry;
      const cy = y;
      y -= ry;
      return g(k, `<ellipse cx="${a.x + ((k % 2) * 2 - 1)}" cy="${r1(cy)}" rx="${r1(rx)}" ry="${r1(ry)}" class="fill"/>`);
    });
  },
  'wind-chime': (st, a) => {
    if (!st) return '';
    const c = a.chime || a;
    const ls = [16, 22, 12, 26, 18, 24, 14, 20];
    return `<path d="M${c.x} 0v16M${c.x - 14} 16h28"/>${upTo(st, (k) => {
      const x = r1(c.x - 12 + ((k - 1) * 24) / 7);
      return g(k, `<path d="M${x} 16v3"/><rect x="${x - 1.3}" y="19" width="2.6" height="${ls[k - 1]}" class="fill"/>`);
    })}`;
  },
  'sand-garden': (st, a) => {
    if (!st) return '';
    const top = F - 10;
    const lines = upTo(Math.min(st, 6), (k) => g(k, `<path d="M${a.x - 22} ${top + 1 + k * 1.3}q11-2 22 0t22 0"/>`));
    const stones = st > 6 ? upTo(st - 6, (k) => g(k + 6, `<ellipse cx="${a.x + (k === 1 ? -8 : 10)}" cy="${top + 4}" rx="4" ry="2.4" class="gray"/>`)) : '';
    return `<rect x="${a.x - 26}" y="${top}" width="52" height="10" class="fill"/>${lines}${stones}`;
  },
};

/** The spot of a thing that grows (for its tap area): { x, y, w, h }. */
function growBox(kind, dim, lay) {
  const a = lay[dim];
  if (dim === 'sleep') return { x: a.x - 38, y: 0, w: 76, h: 92 };
  if (dim === 'physical') return { x: a.x - 30, y: F - 102, w: 60, h: 102 };
  if (dim === 'mental') {
    if (kind === 'chess-set' || kind === 'globe') return { x: a.floor.x - 25, y: a.floor.y - 56, w: 50, h: 56 };
    return { x: lay.shelf.x + lay.shelf.w / 2 - 27, y: lay.shelf.y + 6, w: 54, h: 50 };
  }
  if (dim === 'social') {
    if (kind === 'photo-wall') return { x: a.wall.x - 26, y: a.wall.y - 20, w: 52, h: 56 };
    return { x: a.x - 62, y: a.y - 46, w: 124, h: 50 };
  }
  if (kind === 'wind-chime') return { x: a.chime.x - 25, y: 0, w: 50, h: 56 };
  return { x: a.x - 28, y: F - 50, w: 56, h: 52 };
}

function growArt(t, lay, seat) {
  const draw = GROW[t.kind];
  if (!draw) return '';
  let a = lay[t.dimension];
  if (t.dimension === 'mental' && t.kind === 'books') a = { x: lay.shelf.x + lay.shelf.w / 2 };
  if (t.dimension === 'mental' && t.kind === 'wall-puzzle') a = { x: lay.shelf.x + lay.shelf.w / 2 };
  return `<g class="grow" data-id="${t.id}" data-dim="${t.dimension}">${draw(t.stage, a, lay, seat)}</g>`;
}

/** One thing that grows alone, at a stage (planting previews and the stage panel). */
export function growThingSvg(kind, dim, stage) {
  const lay = LAYOUTS['window-in-the-middle'];
  const body = growArt({
    id: kind, kind, dimension: dim, stage,
  }, lay, 'floor-cushions');
  const b = growBox(kind, dim, lay);
  const pad = 6;
  const node = svg(body, `${b.x - pad} ${b.y - pad} ${b.w + 2 * pad} ${b.h + 2 * pad}`);
  node.classList.add('room-art', 'item-art');
  node.setAttribute('aria-hidden', 'true');
  return node;
}

// ---- Holidays, visitors, things left behind ----

function holidayArt(h, lay, room) {
  if (!h) return '';
  return `<g class="holiday holiday-${h.key}">${holidayBody(h, lay, room)}</g>`;
}

function holidayBody(h, lay, room) {
  const { x, w } = lay.window;
  const hx = lay.holiday.x;
  switch (h.key) {
    case 'newYear': {
      const flags = Array.from({ length: 6 }, (_, i) => `<path d="M${x + 8 + i * ((w - 16) / 6)} 7l5 9 5-9z" class="fill"/>`).join('');
      return `<path d="M${x} 6q${w / 2} 6 ${w} 0"/>${flags}`;
    }
    case 'lunarNewYear':
      return [x - 12, x + w + 12].map((lx) => `<path d="M${lx} 0v24"/><ellipse cx="${lx}" cy="34" rx="8" ry="10" class="fill"/><path d="M${lx - 8} 34h16M${lx} 44v8"/>`).join('');
    case 'midAutumn':
      return `<path d="M${hx} ${F}v-22"/><circle cx="${hx}" cy="${F - 30}" r="9" class="fill"/><path d="M${hx - 9} ${F - 30}h18"/>`;
    case 'christmas':
      return `<path d="M${hx - 13} ${F - 8}h26l-13-14z" class="fill"/><path d="M${hx - 11} ${F - 20}h22l-11-12z" class="fill"/><path d="M${hx - 8} ${F - 30}h16l-8-11z" class="fill"/><path d="M${hx} ${F - 8}v8"/><path d="M${hx} ${F - 47}l1.5 3 3 .5-2.3 2 .6 3-2.8-1.5-2.8 1.5.6-3-2.3-2 3-.5z" class="dot"/>`;
    case 'anniversary': {
      const y = deskTopY(room.desk);
      const dx = lay.desk.x + 10;
      const n = Math.min(h.years || 1, 9);
      const candles = Array.from({ length: n }, (_, i) => `<path d="M${r1(dx - 8 + (16 * (i + 0.5)) / n)} ${y - 12}v-5"/>`).join('');
      return `<rect x="${dx - 10}" y="${y - 12}" width="20" height="12" class="fill"/>${candles}`;
    }
    default: return '';
  }
}

function visitorArt(lay, seat) {
  const s = lay.seat;
  const top = s.y - (SEAT_TOP[seat] || 8);
  return `<g class="visitor"><path d="M${s.x - 8} ${top}q0-20 8-22q8 2 8 22z" class="fill"/><circle cx="${s.x}" cy="${top - 28}" r="7" class="fill"/></g>`;
}

const GIFT_ART = {
  'a-cup-of-hot-cocoa': (x, y) => `<rect x="${x - 4}" y="${y - 8}" width="8" height="8" class="fill"/><path d="M${x + 4} ${y - 6}h2v3h-2M${x - 1} ${y - 11}q-2-2 0-4M${x + 2} ${y - 11}q-2-2 0-4"/>`,
  'a-note': (x, y) => `<rect x="${x - 7}" y="${y - 8}" width="14" height="16" class="fill"/><path d="M${x - 4} ${y - 3}h8M${x - 4} ${y + 1}h8M${x - 4} ${y + 5}h5"/><circle cx="${x}" cy="${y - 8}" r="1.3" class="dot"/>`,
  'a-flower-in-a-jar': (x, y) => `<path d="M${x - 4} ${y}h8v-9h-8z" class="fill"/><path d="M${x} ${y - 9}v-8"/><circle cx="${x}" cy="${y - 19}" r="3" class="fill"/>`,
  'a-book': (x, y) => `<rect x="${x - 10}" y="${y - 5}" width="20" height="5" class="fill"/><path d="M${x - 10} ${y - 2.5}h20"/>`,
};

function giftArt(gift, lay, room, socialShown) {
  if (!gift) return '';
  const draw = GIFT_ART[gift.gift];
  if (!draw) return '';
  let x;
  let y;
  if (gift.place === 'table' && socialShown) {
    x = lay.social.x - 8; y = lay.social.y - 12;
  } else if (gift.place === 'wall') {
    x = lay.wall.x + 34; y = lay.wall.y - 6;
  } else if (gift.place === 'floor') {
    x = lay.rug.x + 82; y = lay.rug.y + 6;
  } else {
    x = lay.desk.x + lay.desk.w / 2 - 12; y = deskTopY(room.desk);
  }
  return `<g class="gift">${draw(x, y)}</g>`;
}

// ---- The whole room ----

let clipSeq = 0;

// Each furniture position in its own group, so a new item can fall into place (3.3).
const pos = (name, body) => (body ? `<g class="pos pos-${name}">${body}</g>` : '');

/**
 * The room as an SVG element.
 * scene: { room: { layout, window, wall, desk, lamp, chair, rug, seat, bed }, things: [{ id, kind,
 * dimension, stage }] (the ones in the room), shelf: labels oldest first, wall: { week, time, best },
 * day, month (1-12), rain, holiday, visitor, gift, label }.
 */
export function roomSvg(scene) {
  const { room } = scene;
  const lay = layoutOf(room.layout);
  const env = {
    day: scene.day, month: scene.month || 1, rain: scene.rain, fullMoon: Boolean(scene.holiday && scene.holiday.key === 'midAutumn'),
  };
  clipSeq += 1;
  const win = windowArt(lay, room.window, env, `glass-${clipSeq}`);
  const lamp = room.lamp || 'desk-lamp';
  const deskY = deskTopY(room.desk);
  const lampSvg = ON_DESK.includes(lamp)
    ? LAMPS[lamp](lay.desk.x - lay.desk.w / 2 + 10, deskY, !scene.day)
    : (LAMPS[lamp] ? LAMPS[lamp](lay.floorLamp.x, F, !scene.day) : '');
  const things = scene.things || [];
  const byDim = Object.fromEntries(things.map((t) => [t.dimension, t]));
  const social = byDim.social;
  const hasTable = Boolean(social && social.kind === 'friends-corner' && social.stage >= 1);
  const wallItem = WALLS[room.wall] ? WALLS[room.wall](lay.wall.x, lay.wall.y, scene.wall) : '';
  const hits = things.map((t) => {
    const b = growBox(t.kind, t.dimension, lay);
    return `<rect class="grow-hit" data-id="${t.id}" data-dim="${t.dimension}" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/>`;
  }).join('');
  // Back to front: wall, window view, things on the wall, furniture, floor, people, the window frame.
  const parts = [
    `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" class="frame"/>`,
    `<path d="M1 ${F}h${W - 2}"/>`,
    pos('window', win.glass),
    holidayArt(scene.holiday && ['newYear', 'lunarNewYear'].includes(scene.holiday.key) ? scene.holiday : null, lay, room),
    pos('wall', wallItem),
    shelfArt(lay, scene.shelf || []),
    ['mental', 'social'].map((d) => (byDim[d] && ['books', 'wall-puzzle', 'photo-wall'].includes(byDim[d].kind) ? growArt(byDim[d], lay, room.seat) : '')).join(''),
    room.layout === 'bed-by-the-window' && BEDS[room.bed] ? pos('bed', BEDS[room.bed](lay.bed.x)) : '',
    DESKS[room.desk] ? pos('desk', DESKS[room.desk](lay.desk.x, lay.desk.w)) : '',
    pos('lamp', lampSvg),
    holidayArt(scene.holiday && scene.holiday.key === 'anniversary' ? scene.holiday : null, lay, room),
    CHAIRS[room.chair] ? pos('chair', CHAIRS[room.chair](lay.desk.x + 4)) : '',
    ['physical', 'spiritual', 'mental'].map((d) => (byDim[d] && !['books', 'wall-puzzle'].includes(byDim[d].kind) ? growArt(byDim[d], lay, room.seat) : '')).join(''),
    holidayArt(scene.holiday && ['midAutumn', 'christmas'].includes(scene.holiday.key) ? scene.holiday : null, lay, room),
    RUGS[room.rug] ? pos('rug', RUGS[room.rug](lay.rug.x, lay.rug.y)) : '',
    social && social.kind !== 'photo-wall' ? growArt(social, lay, room.seat) : '',
    SEATS[room.seat] ? pos('seat', SEATS[room.seat](lay.seat.x, lay.seat.y)) : '',
    scene.visitor ? visitorArt(lay, room.seat) : '',
    giftArt(scene.gift, lay, room, hasTable),
    byDim.sleep ? growArt(byDim.sleep, lay, room.seat) : '',
    win.frame,
    hits,
  ];
  const node = svg(parts.join(''), `0 0 ${W} ${H}`);
  node.classList.add('room-art');
  node.setAttribute('role', 'img');
  if (scene.label) node.setAttribute('aria-label', scene.label);
  return node;
}

// ---- Previews (Furniture sheets) ----

/** One item alone, cropped around it (Furniture previews); Layout: the whole room in small. */
export function itemSvg(position, code, scene) {
  if (position === 'layout') {
    const node = roomSvg({ ...scene, room: { ...scene.room, layout: code }, visitor: false, gift: null });
    node.classList.add('item-art');
    node.querySelectorAll('.grow-hit').forEach((x) => x.remove());
    return node;
  }
  const lay = LAYOUTS[position === 'bed' ? 'bed-by-the-window' : 'window-in-the-middle'];
  let body = '';
  let box = [0, 0, W, H];
  switch (position) {
    case 'window': {
      const win = windowArt(lay, code, { day: true, month: 5 }, `prev-${code}`);
      body = win.glass + win.frame;
      box = [lay.window.x - 6, TOP - 6, lay.window.w + 12, F - TOP + 12];
      break;
    }
    case 'wall':
      body = WALLS[code](lay.wall.x, lay.wall.y, null);
      box = [lay.wall.x - 34, lay.wall.y - 34, 68, 68];
      break;
    case 'desk':
      body = DESKS[code](lay.desk.x, lay.desk.w);
      box = [lay.desk.x - 50, F - 66, 100, 72];
      break;
    case 'lamp':
      body = ON_DESK.includes(code) ? LAMPS[code](200, F, false) : LAMPS[code](220, F, false);
      box = [150, F - 118, 100, 124];
      break;
    case 'chair':
      body = CHAIRS[code](200);
      box = [168, F - 60, 64, 64];
      break;
    case 'rug':
      body = RUGS[code](200, 220);
      box = [124, 196, 152, 46];
      break;
    case 'seat':
      body = SEATS[code](200, 232);
      box = [164, 192, 72, 46];
      break;
    case 'bed':
      body = BEDS[code](lay.bed.x);
      box = [lay.bed.x - 62, F - 62, 124, 68];
      break;
    default:
  }
  const node = svg(body, box.join(' '));
  node.classList.add('room-art', 'item-art');
  node.setAttribute('aria-hidden', 'true');
  return node;
}

export const isDay = (now = new Date()) => now.getHours() >= 6 && now.getHours() < 18;
