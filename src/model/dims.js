// The five parts of you (spec 6.1, 6.13, 6.21): Sleep and the four practice parts.
// Stage 12: ring Lv from the last 14 days, slots per part, the 2-day grace date for Quick, and
// what happens when the parts are picked after the update to data v8 (spec 4.13 items 2-3).
// Grace that keeps a ring from dropping, its progress and the last grace day come in stage 13.

import { CONFIG } from '../config.js';
import { raw } from '../text.js';
import {
  addDays, dateKey, dayType, fromDateKey, startOfDay,
} from '../time.js';
import { DAY_KINDS, recordDate } from './records.js';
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

/** The last 14 counted days up to today (rest days do not count and are skipped, spec 6.23). */
export function windowDays(state, now) {
  const out = [];
  for (let d = startOfDay(now), guard = 0; out.length < CONFIG.dimLv.days && guard < 400; d = addDays(d, -1), guard += 1) {
    const key = dateKey(d);
    if (!isRestDay(state, key)) out.push(key);
  }
  return out;
}

/** Talent-days of a practice part in some days (spec 6.1; Dormant and Mastered talents do not count). */
export function talentDays(state, dim, days) {
  const set = new Set(days);
  const talents = new Set(state.talents.filter((t) => t.dimension === dim && t.role === 'active').map((t) => t.id));
  const seen = new Set();
  for (const r of state.sessions) {
    if (!talents.has(r.talentId) || !DAY_KINDS.includes(r.kind)) continue;
    const day = recordDate(r);
    if (set.has(day)) seen.add(`${r.talentId}|${day}`);
  }
  return seen.size;
}

/** A practice part's Lv from the last 14 days (spec 6.21, without the grace of stage 13). */
export function practiceLv(state, dim, now) {
  return lvFromCount(talentDays(state, dim, windowDays(state, now)), CONFIG.dimLv.practiceFrom);
}

/** Does a part have anything to do on a day? (a counted day of the grace, spec 6.21) */
function partHasDay(state, dim, d) {
  const type = dayType(d);
  return state.talents.some((t) => t.dimension === dim && doesOn(t, type));
}

/**
 * The last day a part is safe after its last practice (practice, challenge, Find your start or
 * Quick): the 2nd counted day after it (no rest days, no days without anything of that part).
 * extraDay: a practice about to be saved on that day. Returns a Date or null.
 */
export function safeUntil(state, dim, now, extraDay = null) {
  const talents = new Set(state.talents.filter((t) => t.dimension === dim).map((t) => t.id));
  let last = extraDay;
  for (const r of state.sessions) {
    if (!talents.has(r.talentId) || ![...DAY_KINDS, 'quick'].includes(r.kind)) continue;
    const day = recordDate(r);
    if (!last || day > last) last = day;
  }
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
