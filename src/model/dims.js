// The five parts of you (spec 6.1, 6.13, 6.21): Sleep and the four practice parts.
// Ring Lv from the last 14 counted days, its progress, the 2-day grace that keeps a ring from
// dropping and the last grace day; slots per part; and what happens when the parts are picked
// after the update to data v8 (spec 4.13 items 2-3). Sleep counts on-time nights (spec 6.20).

import { CONFIG } from '../config.js';
import { raw } from '../text.js';
import {
  HOUR, addDays, dateKey, dayType, fromDateKey, startOfDay,
} from '../time.js';
import { DAY_KINDS, recordAt, recordDate } from './records.js';
import { doesOn } from './anchors.js';

export const DIMENSIONS = CONFIG.dimensions;
export const PRACTICE_DIMENSIONS = CONFIG.practiceDimensions;

/** The name of a part (L179). */
export function dimLabel(dim) {
  return raw('L179')[DIMENSIONS.indexOf(dim)] || '';
}

/** The copy code of a part's meaning and examples (D01-D05). */
export function dimKey(dim) {
  return `D0${DIMENSIONS.indexOf(dim) + 1}`;
}

/** Lv from a count and the "from" table (spec 6.21). */
export function lvFromCount(count, from) {
  let lv = 0;
  from.forEach((min, i) => { if (count >= min) lv = i + 1; });
  return lv;
}

const isRestDay = (state, key) => ((state.player && state.player.restDays) || []).includes(key);

/** Is this day (date key) a rest day? (spec 6.23) */
export function restOn(state, key) {
  return isRestDay(state, key);
}

/** The last 14 counted days up to today (rest days do not count and are skipped, spec 6.23). */
export function windowDays(state, now) {
  const out = [];
  for (let d = startOfDay(now), guard = 0; out.length < CONFIG.dimLv.days && guard < 400; d = addDays(d, -1), guard += 1) {
    const key = dateKey(d);
    if (!isRestDay(state, key)) out.push(key);
  }
  return out;
}

/**
 * Ring counts of a practice part per day (spec 6.1): each practice, challenge or Find your start
 * of an Active talent counts once, at most 2 a day for each talent, and a second one only 3 hours
 * or more after the one counted before it. Quick and Check-in do not count. Returns Map day -> n.
 */
export function ringCountsByDay(state, dim, days) {
  const set = new Set(days);
  const talents = new Set(state.talents.filter((t) => t.dimension === dim && t.role === 'active').map((t) => t.id));
  const byKey = new Map(); // talent|day -> times
  for (const r of state.sessions) {
    if (!talents.has(r.talentId) || !DAY_KINDS.includes(r.kind)) continue;
    const day = recordDate(r);
    if (!set.has(day)) continue;
    const k = `${r.talentId}|${day}`;
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(recordAt(r));
  }
  const out = new Map(days.map((d) => [d, 0]));
  const gap = CONFIG.ringCount.gapHours * HOUR;
  for (const [k, times] of byKey) {
    times.sort((a, b) => a - b);
    let n = 0;
    let last = -Infinity;
    for (const at of times) {
      if (n >= CONFIG.ringCount.perTalentDay) break;
      if (n === 0 || at - last >= gap) {
        n += 1;
        last = at;
      }
    }
    const day = k.slice(k.indexOf('|') + 1);
    out.set(day, out.get(day) + n);
  }
  return out;
}

/** Ring counts of a practice part in some days (spec 6.1, 6.21). */
export function ringCount(state, dim, days) {
  let n = 0;
  for (const v of ringCountsByDay(state, dim, days).values()) n += v;
  return n;
}

/** A practice part's Lv from the last 14 days (spec 6.21, without the grace). */
export function practiceLv(state, dim, now) {
  return lvFromCount(ringCount(state, dim, windowDays(state, now)), CONFIG.dimLv.practiceFrom);
}

/** Does a part have anything to do on a day? (a counted day of the grace, spec 6.21) */
function partHasDay(state, dim, d) {
  const type = dayType(d);
  return state.talents.some((t) => t.dimension === dim && doesOn(t, type));
}

/** The last day (date key) a part had a practice, challenge, Find your start or Quick. */
export function lastPracticeDay(state, dim, extraDay = null) {
  const talents = new Set(state.talents.filter((t) => t.dimension === dim).map((t) => t.id));
  let last = extraDay;
  for (const r of state.sessions) {
    if (!talents.has(r.talentId) || ![...DAY_KINDS, 'quick'].includes(r.kind)) continue;
    const day = recordDate(r);
    if (!last || day > last) last = day;
  }
  return last;
}

/**
 * The last day a part is safe after its last practice (practice, challenge, Find your start or
 * Quick): the 2nd counted day after it (no rest days, no days without anything of that part).
 * extraDay: a practice about to be saved on that day. Returns a Date or null.
 */
export function safeUntil(state, dim, now, extraDay = null) {
  const last = lastPracticeDay(state, dim, extraDay);
  if (!last) return null;
  let d = fromDateKey(last);
  let counted = 0;
  for (let guard = 0; counted < CONFIG.dimLv.graceDays && guard < 60; guard += 1) {
    d = addDays(d, 1);
    if (!isRestDay(state, dateKey(d)) && partHasDay(state, dim, d)) counted += 1;
  }
  void now;
  return d;
}

// ---- Sleep (spec 6.20, 6.21): on-time nights of the last 14, no grace ----

/** The last n nights (date keys), newest first: last night is the night of yesterday. */
export function lastNights(now, n = CONFIG.dimLv.days) {
  const out = [];
  for (let i = 1; i <= n; i += 1) out.push(dateKey(addDays(startOfDay(now), -i)));
  return out;
}

/** On-time nights among the last 14 (a night without a record is not on time). */
export function onTimeNights(state, now) {
  const nights = state.nights || new Map();
  return lastNights(now).filter((k) => nights.get(k) && nights.get(k).onTime).length;
}

/** The sleep Lv (spec 6.21): 0, 1-4 = 1, 5-7 = 2, 8-10 = 3, 11-12 = 4, 13-14 = 5. */
export function sleepLv(state, now) {
  return lvFromCount(onTimeNights(state, now), CONFIG.dimLv.sleepFrom);
}

/** Lv of a practice part from its talent-days alone, without the grace (spec 6.21 table). */
function rawLv(state, dim, day) {
  const count = ringCount(state, dim, windowDays(state, day));
  return { count, lv: lvFromCount(count, CONFIG.dimLv.practiceFrom) };
}

/**
 * How much of the next segment is lit (spec 6.21): (count - least count of this Lv) /
 * (least count of the next Lv - least count of this Lv). Nothing at Lv 0; all at Lv 5.
 */
export function ringProgress(count, lv, from) {
  if (lv >= from.length) return 1;
  if (!lv) return 0;
  const low = from[lv - 1];
  const high = from[lv];
  return Math.max(0, Math.min(1, (count - low) / (high - low)));
}

/**
 * The ring of a part today (spec 6.21): { lv, progress, last, safeUntil, count }.
 * lv: the Lv shown. Until safeUntil it is not lower than the Lv on the day of the last practice
 * (it can go up); after that day it is the Lv of the table (it may drop several Lv at once).
 * last: today is the last grace day and tomorrow the ring would show a lower Lv (never at Lv 0).
 * Sleep has no grace: its Lv is that of its on-time nights.
 */
export function ringOf(state, dim, now) {
  if (dim === 'sleep') {
    const count = onTimeNights(state, now);
    const lv = lvFromCount(count, CONFIG.dimLv.sleepFrom);
    return {
      lv, progress: ringProgress(count, lv, CONFIG.dimLv.sleepFrom), last: false, safeUntil: null, count,
    };
  }
  const from = CONFIG.dimLv.practiceFrom;
  const today = startOfDay(now);
  const raw = rawLv(state, dim, today);
  const until = safeUntil(state, dim, now);
  const lastDay = lastPracticeDay(state, dim);
  let lv = raw.lv;
  if (until && today <= until && lastDay) lv = Math.max(lv, rawLv(state, dim, fromDateKey(lastDay)).lv);
  const progress = lv > raw.lv ? 0 : ringProgress(raw.count, lv, from);
  let last = false;
  if (lv > 0 && until && dateKey(until) === dateKey(today)) {
    last = rawLv(state, dim, addDays(today, 1)).lv < lv;
  }
  return {
    lv, progress, last, safeUntil: until, count: raw.count,
  };
}

/** Rings of all five parts. */
export function allRings(state, now) {
  return Object.fromEntries(DIMENSIONS.map((d) => [d, ringOf(state, d, now)]));
}

// ---- Slots per part (spec 6.13) ----

/** The slots of a part. */
export function slotsOf(player, dim) {
  const s = player && player.slots;
  return (s && s[dim]) || CONFIG.talentSlots.start;
}

/** Active talents of a part (leaving out one talent, the one being changed). */
export function activeIn(state, dim, exceptId = null) {
  return state.talents.filter((t) => t.id !== exceptId && t.dimension === dim && t.role === 'active').length;
}

/** { used, slots, open } of a part. */
export function slotUse(state, dim, exceptId = null) {
  const used = activeIn(state, dim, exceptId);
  const slots = slotsOf(state.player, dim);
  return { used, slots, open: Math.max(0, slots - used) };
}

// ---- After the update to data v8: the parts are picked (spec 4.13 items 1-3) ----

const atLeastC = (rank) => CONFIG.ranks.indexOf(rank) >= CONFIG.ranks.indexOf('C');

/**
 * picks: { talentId: dim }. Returns { talents, player }: each talent with its part; slots per part
 * = max(1 + talents there that reached C (max 3), Active talents there), so no talent is made
 * dormant; dimFirstLv 1 .. today's Lv on today (no Mana, no companions, no congratulations).
 */
export function finishDimensions(state, picks, now) {
  const talents = state.talents.map((t) => (picks[t.id] ? { ...t, dimension: picks[t.id] } : t));
  const after = { ...state, talents };
  const today = dateKey(now);
  const slots = {};
  const dimFirstLv = { ...(state.player.dimFirstLv || {}) };
  const dimBestLv = { ...(state.player.dimBestLv || {}) };
  for (const dim of PRACTICE_DIMENSIONS) {
    const inDim = talents.filter((t) => t.dimension === dim);
    const reachedC = inDim.filter((t) => t.reachedCAt || atLeastC(t.rank)).length;
    const active = inDim.filter((t) => t.role === 'active').length;
    slots[dim] = Math.max(Math.min(CONFIG.talentSlots.max, CONFIG.talentSlots.start + reachedC), active);
    const lv = practiceLv(after, dim, now);
    const first = { ...(dimFirstLv[dim] || {}) };
    for (let l = 1; l <= lv; l += 1) if (!first[l]) first[l] = today;
    dimFirstLv[dim] = first;
    dimBestLv[dim] = Math.max(dimBestLv[dim] || 0, lv);
  }
  dimFirstLv.sleep = dimFirstLv.sleep || {};
  dimBestLv.sleep = dimBestLv.sleep || 0;
  const setup = { ...(state.player.v8Setup || {}), dimensions: false };
  return {
    talents: talents.filter((t) => picks[t.id]),
    player: {
      ...state.player, slots, dimFirstLv, dimBestLv, v8Setup: setup,
    },
  };
}
