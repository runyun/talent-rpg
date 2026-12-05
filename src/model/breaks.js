// Take a break (spec 6.25): rest up to 7 days in a row, once a month, at least 7 days after the
// last one ended. player.breaks: [{ start, plannedEnd, end }] (date keys; end = the last day of the
// break, blank while it runs). Break days are like days that do not exist for the rings (the 14
// days, the 14 nights, the 2-day grace), the steps back and the dormant days.

import { CONFIG } from '../config.js';
import { addDays, dateKey, fromDateKey, startOfDay } from '../time.js';

const plus = (key, n) => dateKey(addDays(fromDateKey(key), n));
const breaksOf = (player) => (player && player.breaks) || [];

/** The last day of a break as it stands today: its end, else its planned end. */
const lastDay = (b) => b.end || b.plannedEnd;

/** The break that runs today (start <= today <= its last day), or null. */
export function breakToday(player, now) {
  const today = dateKey(now);
  return breaksOf(player).find((b) => b.start <= today && today <= lastDay(b)) || null;
}

/** A break that starts later (started after a practice today: it begins tomorrow), or null. */
export function breakAhead(player, now) {
  const today = dateKey(now);
  return breaksOf(player).find((b) => b.start > today && !b.end) || null;
}

/** Is this day (date key) a break day, up to today? */
export function onBreakDay(player, key, now = new Date()) {
  if (key > dateKey(now)) return false;
  return breaksOf(player).some((b) => b.start <= key && key <= lastDay(b));
}

/** Break days between two date keys (both included). */
export function breakDaysBetween(player, from, to) {
  let n = 0;
  for (const b of breaksOf(player)) {
    const a = b.start > from ? b.start : from;
    const z = lastDay(b) < to ? lastDay(b) : to;
    for (let d = a; d <= z; d = plus(d, 1)) n += 1;
  }
  return n;
}

/** Breaks whose planned end has passed get their end (spec 6.25 "ends by itself"). */
export function closeEndedBreaks(player, now) {
  const today = dateKey(now);
  const list = breaksOf(player);
  if (!list.some((b) => !b.end && b.plannedEnd < today)) return null;
  return { ...player, breaks: list.map((b) => (!b.end && b.plannedEnd < today ? { ...b, end: b.plannedEnd } : b)) };
}

/** The last ended break's end (the latest), or null. */
function lastEnd(player) {
  const ends = breaksOf(player).map((b) => b.end).filter(Boolean).sort();
  return ends.length ? ends[ends.length - 1] : null;
}

const firstOfNextMonth = (d) => dateKey(new Date(d.getFullYear(), d.getMonth() + 1, 1));
const monthOf = (key) => key.slice(0, 7);

/**
 * The first day a new break can start (spec 6.25): the 1st of next month when one started this
 * month; and 7 days after the last one ended. Today when nothing stands in the way.
 */
export function nextBreakFrom(player, now) {
  const today = dateKey(now);
  let from = today;
  if (breaksOf(player).some((b) => monthOf(b.start) === monthOf(today))) from = firstOfNextMonth(now);
  const end = lastEnd(player);
  if (end) {
    const gap = plus(end, CONFIG.breaks.gapDays);
    if (gap > from) from = gap;
  }
  return from;
}

/** Can a break start now? Not during or before one, and only once a month, 7 days after the last. */
export function canStartBreak(player, now) {
  if (breakToday(player, now) || breakAhead(player, now)) return false;
  return nextBreakFrom(player, now) <= dateKey(now);
}

/** A new break from `start` (today, or tomorrow after a practice today): 7 calendar days. */
export function newBreak(start) {
  return { start, plannedEnd: plus(start, CONFIG.breaks.days - 1), end: null };
}

/**
 * When the next break can start after one that ends on `end` (S560, S564): the later of the 1st
 * of the month after its start and 7 days after its end. Returns a date key.
 */
export function nextAfter(start, end) {
  const month = firstOfNextMonth(fromDateKey(start));
  const gap = plus(end, CONFIG.breaks.gapDays);
  return gap > month ? gap : month;
}

/** End the break now (End break): its last day is yesterday (or it never began). */
export function endBreak(player, now) {
  const today = dateKey(now);
  const yesterday = dateKey(addDays(startOfDay(now), -1));
  return {
    ...player,
    breaks: breaksOf(player).map((b) => {
      if (b.end) return b;
      return { ...b, end: b.start > yesterday ? plus(b.start, -1) : yesterday };
    }),
    breakEndedAt: today,
  };
}

/** Day n of the break (1-7) today. */
export function breakDayNumber(b, now) {
  return Math.round((startOfDay(now) - fromDateKey(b.start)) / 86400000) + 1;
}
