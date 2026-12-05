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
import { minutesUntil, targetOf } from './sleep.js';
import { onBreakDay } from './breaks.js';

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

// Rest days and break days do not exist for the rings (spec 6.23, 6.25).
const isRestDay = (state, key) => ((state.player && state.player.restDays) || []).includes(key)
  || onBreakDay(state.player, key);

/** Is this day (date key) a rest day or a break day? (spec 6.23, 6.25) */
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
  const out = new Map(days.map((d) => [d, 0]));
  for (const [k, n] of talentDayCounts(state, dim, days)) {
    const day = k.slice(k.indexOf('|') + 1);
    out.set(day, out.get(day) + n);
  }
  return out;
}

/** Ring counts per talent and day: Map "talentId|day" -> n (spec 6.1). */
export function talentDayCounts(state, dim, days) {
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
  const out = new Map();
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
    out.set(k, n);
  }
  return out;
}

/**
 * How many more practices of a part can still count today (spec 6.21 "today's preview"): each
 * Active talent of the part up to 2 a day, less what already counted today. 0 on a rest day.
 */
export function countableToday(state, dim, now) {
  const today = dateKey(now);
  if (isRestDay(state, today)) return 0;
  const counted = talentDayCounts(state, dim, [today]);
  let n = 0;
  for (const t of state.talents) {
    if (t.dimension !== dim || t.role !== 'active') continue;
    n += Math.max(0, CONFIG.ringCount.perTalentDay - (counted.get(`${t.id}|${today}`) || 0));
  }
  return n;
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

/** The last day (date key) a part had a counted practice: practice, challenge or Find your start. */
export function lastPracticeDay(state, dim) {
  const talents = new Set(state.talents.filter((t) => t.dimension === dim).map((t) => t.id));
  let last = null;
  for (const r of state.sessions) {
    if (!talents.has(r.talentId) || !DAY_KINDS.includes(r.kind)) continue;
    const day = recordDate(r);
    if (!last || day > last) last = day;
  }
  return last;
}

/** Days (date keys) a part had a Quick. */
function quickDays(state, dim) {
  const talents = new Set(state.talents.filter((t) => t.dimension === dim).map((t) => t.id));
  const out = new Set();
  for (const r of state.sessions) if (r.kind === 'quick' && talents.has(r.talentId)) out.add(recordDate(r));
  return out;
}

/**
 * The last day a part is safe after its last counted practice (practice, challenge or Find your
 * start; spec 6.21): the 2nd counted day after it. A day does not count when it is a rest day,
 * when the part has nothing to do that day, or when the part had a Quick that day, so a Quick
 * covers only its own day and never starts the grace again. quickToday: a Quick about to be saved
 * today. Returns a Date or null (the part was never practiced).
 */
export function safeUntil(state, dim, now, { quickToday = false } = {}) {
  const last = lastPracticeDay(state, dim);
  if (!last) return null;
  const quick = quickDays(state, dim);
  if (quickToday) quick.add(dateKey(now));
  let d = fromDateKey(last);
  let counted = 0;
  for (let guard = 0; counted < CONFIG.dimLv.graceDays && guard < 60; guard += 1) {
    d = addDays(d, 1);
    const key = dateKey(d);
    if (!isRestDay(state, key) && partHasDay(state, dim, d) && !quick.has(key)) counted += 1;
  }
  return d;
}

// ---- Sleep (spec 6.20, 6.21): on-time nights of the last 14, no grace ----

/** The last n nights (date keys), newest first: last night is the night of yesterday. */
export function lastNights(now, n = CONFIG.dimLv.days) {
  const out = [];
  for (let i = 1; i <= n; i += 1) out.push(dateKey(addDays(startOfDay(now), -i)));
  return out;
}

/** The last 14 nights that count: nights of a break are skipped and older ones fill in (6.25). */
export function countedNights(state, now) {
  const out = [];
  for (let i = 1; out.length < CONFIG.dimLv.days && i < 400; i += 1) {
    const key = dateKey(addDays(startOfDay(now), -i));
    if (!onBreakDay(state.player, key, now)) out.push(key);
  }
  return out;
}

/** On-time nights among the last 14 counted (a night without a record is not on time). */
export function onTimeNights(state, now) {
  const nights = state.nights || new Map();
  return countedNights(state, now).filter((k) => nights.get(k) && nights.get(k).onTime).length;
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

/** Where a count puts a ring: its Lv plus the lit share of the next segment (0-5). */
function posOf(count, from) {
  const lv = lvFromCount(count, from);
  return lv + (lv >= from.length ? 0 : ringProgress(count, lv, from));
}

/**
 * The ring of a part today (spec 6.21): { lv, progress, last, safeUntil, count, pos, maxPos, maxLv,
 * dropPos }. pos: lv + progress. maxPos / maxLv: as far as today can still take it (gray; null when
 * nothing more can count today). dropPos: where it falls tomorrow on the last grace day (the part
 * from dropPos to pos is drawn thin; null otherwise).
 * lv: the Lv shown. Until safeUntil it is not lower than the Lv on the day of the last practice
 * (it can go up); after that day it is the Lv of the table (it may drop several Lv at once).
 * last: today is the last grace day and tomorrow the ring would show a lower Lv (never at Lv 0).
 * Sleep has no grace: its Lv is that of its on-time nights.
 */
export function ringOf(state, dim, now) {
  if (dim === 'sleep') {
    const from = CONFIG.dimLv.sleepFrom;
    const count = onTimeNights(state, now);
    const lv = lvFromCount(count, from);
    const pos = posOf(count, from);
    // Tonight can still be on time until 30 minutes past the target: one more on-time night.
    const target = targetOf(state.player);
    const open = target !== null && minutesUntil(target, now) > -CONFIG.sleep.onTimeWithin
      && !onBreakDay(state.player, dateKey(now), now); // tonight of a break does not count (6.25)
    const maxPos = open && count < CONFIG.dimLv.days ? posOf(count + 1, from) : null;
    return {
      lv,
      progress: ringProgress(count, lv, from),
      last: false,
      safeUntil: null,
      count,
      pos,
      maxPos: maxPos !== null && maxPos > pos ? maxPos : null,
      maxLv: maxPos !== null && maxPos > pos ? lvFromCount(count + 1, from) : lv,
      dropPos: null,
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
  let dropPos = null;
  if (lv > 0 && until && dateKey(until) === dateKey(today)) {
    const tomorrow = rawLv(state, dim, addDays(today, 1));
    last = tomorrow.lv < lv;
    if (last) dropPos = posOf(tomorrow.count, from);
  }
  const pos = lv + (lv >= from.length ? 0 : progress);
  const extra = countableToday(state, dim, now);
  const maxCount = raw.count + extra;
  const maxPos = extra ? posOf(maxCount, from) : null;
  const more = maxPos !== null && maxPos > pos;
  return {
    lv,
    progress,
    last,
    safeUntil: until,
    count: raw.count,
    pos,
    maxPos: more ? maxPos : null,
    maxLv: more ? Math.max(lv, lvFromCount(maxCount, from)) : lv,
    dropPos,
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
