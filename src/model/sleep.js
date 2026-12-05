// Sleep, the fifth part of you (spec 4.6, 6.20, 6.21): the bedtime target, the morning question
// about last night, the Sunday adjustment of the target, and what a saved night gives (the
// first time the sleep ring reaches a Lv: Mana, companions, feed items).
// Times are minutes from 00:00; times after midnight are 24:00 and later (00:30 = 1470).

import { CONFIG } from '../config.js';
import {
  addDays, dateKey, hm, startOfDay,
} from '../time.js';
import { dimLabel, lastNights, sleepLv } from './dims.js';
import {
  joinLv, allJoined, together, sleptTogether,
} from './companionSim.js';

const DAY_MIN = 24 * 60;
const NOON = 12 * 60; // the wheel runs from noon to the next noon

/** A bedtime as stored: noon .. next noon, after midnight as 24:00 and later. */
export function normBedtime(m) {
  if (m === null || m === undefined || Number.isNaN(Number(m))) return null;
  const t = ((Number(m) % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return t < NOON ? t + DAY_MIN : t;
}

/** The player's bedtime target, or null before it is set. */
export function targetOf(player) {
  return normBedtime(player && player.sleepTarget);
}

/** All times of the wheel (15-minute steps, noon to the next noon). */
export function wheelTimes() {
  const out = [];
  for (let m = NOON; m < NOON + DAY_MIN; m += CONFIG.sleep.wheelStep) out.push(m);
  return out;
}

/** |bedtime - target| <= 30 (spec 4.6). */
export function isOnTime(bedtime, target) {
  return Math.abs(bedtime - target) <= CONFIG.sleep.onTimeWithin;
}

/** "+45" / "−15" / "0": minutes off the target, with a sign (S409). */
export function fmtOff(x) {
  if (!x) return '0';
  return x > 0 ? `+${x}` : `−${Math.abs(x)}`;
}

/** The night the morning question asks about: yesterday's date. */
export function lastNightKey(now) {
  return dateKey(addDays(startOfDay(now), -1));
}

/**
 * Is the morning question shown? (spec 6.20) After 04:00, while last night has no record.
 * Not before a target is set, and not about a night before the app was first opened.
 */
export function needsSleepQuestion(state, now) {
  if (targetOf(state.player) === null) return false;
  if (now.getHours() < CONFIG.sleep.askFromHour) return false;
  const night = lastNightKey(now);
  if (state.player.firstOpenedAt && night < dateKey(new Date(state.player.firstOpenedAt))) return false;
  return !(state.nights && state.nights.has(night));
}

/** A sleep record (spec 4.6). */
export function nightRecord(night, bedtime, target, now) {
  const b = normBedtime(bedtime);
  return {
    night, bedtime: b, target, onTime: isOnTime(b, target), answeredAt: now.getTime(),
  };
}

/**
 * Minutes until tonight's bedtime (Tonight, S406). Before 04:00 the clock still counts as the
 * night before (01:00 = 25:00), so a passed bedtime is negative.
 */
export function minutesUntil(target, now) {
  let m = now.getHours() * 60 + now.getMinutes();
  if (m < CONFIG.sleep.askFromHour * 60) m += DAY_MIN;
  return target - m;
}

/**
 * The Sunday adjustment (spec 6.20), once on the first open of each Sunday: the median of the
 * last 7 nights' bedtimes (at least 4 recorded); 30 minutes or more off the target moves the
 * target 15 minutes toward it. Returns the new player, or null when nothing is to be saved.
 */
export function weeklyAdjust(state, now) {
  const p = state.player;
  const target = targetOf(p);
  const today = dateKey(now);
  if (now.getDay() !== 0 || target === null || p.sleepAdjustChecked === today) return null;
  const next = { ...p, sleepAdjustChecked: today };
  const nights = state.nights || new Map();
  const beds = lastNights(now, 7).map((k) => nights.get(k)).filter(Boolean).map((n) => n.bedtime)
    .sort((a, b) => a - b);
  if (beds.length < CONFIG.sleep.adjustMinNights) return next;
  const mid = Math.floor(beds.length / 2);
  const median = beds.length % 2 ? beds[mid] : (beds[mid - 1] + beds[mid]) / 2;
  const off = median - target;
  if (Math.abs(off) < CONFIG.sleep.adjustWhenOff) return next;
  const moved = target + Math.sign(off) * CONFIG.sleep.adjustStep;
  next.sleepTarget = moved;
  next.sleepTargetChanges = [...(p.sleepTargetChanges || []), { date: today, old: target, new: moved }];
  return next;
}

/**
 * What saving a night does (spec 6.21): when the sleep ring first reaches a Lv, Mana +10 each,
 * S365 in the feed, a batch of companions joins (S526, spec 7.9.1). Nothing is taken back when
 * the Lv drops; on-time nights count with the sleep companions (7.10.2, 7.10.3).
 * Returns { player, companions, feedItems, reached, allDone, sleptToo }.
 */
export function applyNight(state, night, now, { morning = false } = {}) {
  const nights = new Map(state.nights || []);
  nights.set(night.night, night);
  const lv = sleepLv({ ...state, nights }, now);
  const p = state.player;
  const today = dateKey(now);
  const first = { ...((p.dimFirstLv || {}).sleep || {}) };
  const reached = [];
  for (let l = 1; l <= lv; l += 1) {
    if (!first[l]) {
      first[l] = today;
      reached.push(l);
    }
  }
  const player = { ...p };
  const feedItems = [];
  const world = state.world ? structuredClone(state.world) : null;
  const touched = [];
  let allDone = false;
  let sleptToo = null;
  if (reached.length) {
    player.dimFirstLv = { ...(p.dimFirstLv || {}), sleep: first };
    player.dimBestLv = { ...(p.dimBestLv || {}), sleep: Math.max(((p.dimBestLv || {}).sleep) || 0, lv) };
    player.mana = (p.mana || 0) + CONFIG.mana.firstLv * reached.length;
    const item = (key, vars) => ({
      date: today, time: hm(now), type: 'you', companionId: null, key, vars,
    });
    for (const l of reached) feedItems.push(item('S365', { dimension: dimLabel('sleep'), lv: l }));
    if (world) {
      const joined = joinLv(world, player, 'sleep', reached, today, hm(now));
      player.joinEvents = joined.joinEvents;
      if (joined.ids.length) {
        touched.push(...joined.ids);
        feedItems.push(...joined.feedItems);
        allDone = allJoined(world);
        if (allDone) player.allJoinedAt = today;
      }
    }
  }
  if (world && night.onTime) {
    // An on-time night counts with the sleep companions who kept their bedtime that night (7.10.3).
    const tg = together(world, 'sleep', night.night, state.feed || [], hm(now));
    touched.push(...tg.ids);
    feedItems.push(...tg.feedItems);
    // The sleep companion line (7.10.2), at most once a week, from the morning question.
    if (morning) {
      const line = sleptTogether(world, player, night.night, state.feed || [], now);
      if (line) {
        sleptToo = line.companionId;
        player.sleepTogetherWeek = { week: line.week, companionId: line.companionId };
      }
    }
  }
  const companions = world ? world.companions.filter((c) => touched.includes(c.id)) : [];
  return {
    player, companions, feedItems, reached, allDone, sleptToo,
  };
}

/** Each week (Sunday start) of the last weeks: the mean minutes off the target, or null. */
export function weeklyOff(state, now, weeks = CONFIG.sleep.chartWeeks) {
  const nights = state.nights || new Map();
  const sunday = addDays(startOfDay(now), -now.getDay());
  const out = [];
  for (let w = weeks - 1; w >= 0; w -= 1) {
    const start = addDays(sunday, -7 * w);
    const offs = [];
    for (let d = 0; d < 7; d += 1) {
      const n = nights.get(dateKey(addDays(start, d)));
      if (n) offs.push(n.bedtime - n.target);
    }
    out.push({
      week: dateKey(start),
      off: offs.length ? Math.round(offs.reduce((a, b) => a + b, 0) / offs.length) : null,
    });
  }
  return out;
}
