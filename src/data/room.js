// Room data (copy sheet part 9: "Room", "Room layouts", "Things that grow", "Seasons", "Holidays",
// "Things left behind"; spec 5.14, 7.20). Names are in strings.js (ITEMS); codes are made from them.
// The first item of each position is free and the default.

import { ITEMS } from '../strings.js';

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Furniture positions in L159 order. Bed shows only with the layout Bed by the window. */
export const POSITIONS = ['layout', 'window', 'wall', 'desk', 'lamp', 'chair', 'rug', 'seat', 'bed'];

const PRICES = {
  layout: [0, 40, 40],
  window: [0, 25, 25],
  wall: [0, 15, 15],
  desk: [0, 25, 25, 25],
  lamp: [0, 15, 15, 15],
  chair: [0, 20, 20, 20],
  rug: [0, 15, 15, 15],
  seat: [0, 20, 20, 20],
  bed: [0, 25, 25, 25],
};

/** ROOM_ITEMS[position] = [{ code, name, price, position }] */
export const ROOM_ITEMS = Object.freeze(Object.fromEntries(POSITIONS.map((pos) => [pos, ITEMS.room[pos].map((name, i) => ({
  code: slug(name), name, price: PRICES[pos][i], position: pos,
}))])));

/** The free first item of each position (also the room of a new player). */
export const ROOM_DEFAULTS = Object.freeze(Object.fromEntries(POSITIONS.map((pos) => [pos, ROOM_ITEMS[pos][0].code])));

export function roomItem(code, position = null) {
  for (const pos of position ? [position] : POSITIONS) {
    const found = ROOM_ITEMS[pos].find((x) => x.code === code);
    if (found) return found;
  }
  return null;
}

/** Items that can be bought (S306 {total}: 24). */
export const BUYABLE_ROOM_ITEMS = POSITIONS.flatMap((pos) => ROOM_ITEMS[pos].filter((x) => x.price > 0));

/** The positions shown in Furniture for a layout (5.14: Bed only with Bed by the window). */
export const positionsFor = (layout) => POSITIONS.filter((pos) => pos !== 'bed' || layout === 'bed-by-the-window');

// ---- Things that grow (5.14): 4 for each part, the first free, the others 30 Mana ----

export const GROW_DIMS = ['sleep', 'physical', 'mental', 'social', 'spiritual'];
/** Days (nights for Sleep) for stages 1-8 (section 9). */
export const GROW_STAGES = [1, 7, 21, 40, 66, 100, 150, 220];
export const GROW_PRICE = 30;
export const PLANT_AT = 5; // the one in the room reaches stage 5: a new one can be planted
export const SWITCH_AT = 8; // fully grown: another one can be put in the room

/** GROWABLE_KINDS[dim] = [{ kind, name, price, dimension }] */
export const GROWABLE_KINDS = Object.freeze(Object.fromEntries(GROW_DIMS.map((dim) => [dim, ITEMS.growables[dim].map((name, i) => ({
  kind: slug(name), name, price: i === 0 ? 0 : GROW_PRICE, dimension: dim,
}))])));

export function growableKind(kind) {
  for (const dim of GROW_DIMS) {
    const found = GROWABLE_KINDS[dim].find((x) => x.kind === kind);
    if (found) return found;
  }
  return null;
}

/** The stage (0-8) for a number of days. */
export const stageFor = (days) => GROW_STAGES.filter((n) => days >= n).length;

// ---- Seasons and holidays (5.14) ----

/** winter (Dec-Feb), spring (Mar-May), summer (Jun-Aug), autumn (Sep-Nov). month: 1-12. */
export function seasonOf(month) {
  if (month === 12 || month <= 2) return 'winter';
  if (month <= 5) return 'spring';
  if (month <= 8) return 'summer';
  return 'autumn';
}

export const SUMMER_RAIN = 0.3; // a summer day has rain instead of the big sun

// The first day of each 3-day holiday by year (the copy sheet's table; years without data: none).
const LUNAR_NEW_YEAR = ['2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03'];
const MID_AUTUMN = ['2027-09-15', '2028-10-03', '2029-09-22', '2030-09-12'];

const inDays = (dayKey, startKey, n) => {
  const d = new Date(`${dayKey}T12:00:00`);
  const s = new Date(`${startKey}T12:00:00`);
  const diff = Math.round((d - s) / 86400000);
  return diff >= 0 && diff < n;
};

/**
 * The holiday decoration of a day (5.14), or null. firstOpenedDay: 'YYYY-MM-DD' of the first open
 * (Your anniversary: from that date each year for 3 days, not in the first year; n = the year).
 * Two at once: the one with the earlier date. Returns { key, start, years? }.
 */
export function holidayOn(dayKey, firstOpenedDay = null) {
  const y = Number(dayKey.slice(0, 4));
  const found = [];
  const add = (key, start, n, extra = {}) => { if (inDays(dayKey, start, n)) found.push({ key, start, ...extra }); };
  for (const yy of [y - 1, y]) {
    add('newYear', `${yy}-01-01`, 3);
    add('christmas', `${yy}-12-20`, 7);
  }
  for (const d of LUNAR_NEW_YEAR) add('lunarNewYear', d, 3);
  for (const d of MID_AUTUMN) add('midAutumn', d, 3);
  if (firstOpenedDay) {
    const fy = Number(firstOpenedDay.slice(0, 4));
    for (const yy of [y - 1, y]) {
      if (yy <= fy) continue;
      add('anniversary', `${yy}${firstOpenedDay.slice(4)}`, 3, { years: yy - fy });
    }
  }
  if (!found.length) return null;
  return found.sort((a, b) => (a.start < b.start ? -1 : 1))[0];
}

// ---- Things left behind (7.20) ----

/** GIFTS = [{ code, gift, places, line }]; the place word is the copy's {place}. */
export const GIFTS = Object.freeze(ITEMS.gifts.map((g) => ({
  code: slug(g.gift), gift: g.gift, places: g.place, line: g.line,
})));
export const giftOf = (code) => GIFTS.find((g) => g.code === code) || null;

// Finish effects (spec 3.3, copy sheet part 9): Check is free; the others cost 20 Mana.
export const FINISH_EFFECTS = Object.freeze(ITEMS.finishEffects.map((name, i) => ({ code: slug(name), name, price: i === 0 ? 0 : 20 })));
