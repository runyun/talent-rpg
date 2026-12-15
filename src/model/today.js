// What Today shows and in what order (spec 5.1, 6.6, 6.8, 6.9, 6.16, 6.23): the day's plan by
// anchors, the next talent, done talents, rest days, easing after missed days and Still fixed?.

import { CONFIG } from '../config.js';
import {
  DAY, addDays, dateKey, dayType, fromDateKey, startOfDay, sundayKey,
} from '../time.js';
import { DAY_KINDS, recordAt, recordDate } from './records.js';
import { checkInsDue } from './mastery.js';
import { dayPlan, isOff, settingFor } from './anchors.js';
import {
  dirOf, needsFindStart, needsSetup, stepBack,
} from './practice.js';
import { restOn, ringOf } from './dims.js';
import { breakToday } from './breaks.js';

/** 'setup' | 'findStart' | 'task' */
export function cardKind(talent) {
  if (needsSetup(talent)) return 'setup';
  if (needsFindStart(talent)) return 'findStart';
  return 'task';
}

/** Has this talent a talent-day today? (Quick alone does not count, spec 6.9) */
export function doneToday(state, talentId, now) {
  const today = dateKey(now);
  return state.sessions.some((r) => r.talentId === talentId && DAY_KINDS.includes(r.kind) && recordDate(r) === today);
}

/**
 * Done on Today (spec 5.1, 6.9): a talent-day today, or a Quick today. Quick counts only for what
 * Today shows; talent-days, rings, grace, missed days and tickets still use doneToday.
 */
export function shownDoneToday(state, talentId, now) {
  const today = dateKey(now);
  return state.sessions.some((r) => r.talentId === talentId && (DAY_KINDS.includes(r.kind) || r.kind === 'quick') && recordDate(r) === today);
}

/** Any record today (Rest today and the challenge rule use this). */
export function practicedToday(state, now, talentId = null) {
  const today = dateKey(now);
  return state.sessions.some((r) => (!talentId || r.talentId === talentId) && recordDate(r) === today);
}

/**
 * Today's plan (spec 5.1): { groups, next, done, mode }.
 * groups: [{ anchorId, anchor, items: [{ talent, done }] }] in anchor order (Anytime today last).
 * next: the talent of the big card: the picked one (pickedId, still to do), else the first one
 * still to do. done: talents done today (a talent-day or a Quick, spec 6.9), in the order they
 * were done. quickOnly: ids of done talents whose only record today is a Quick (" · Quick").
 * mode: 'plan' | 'allDone' | 'nothingToday' (all Off today) | 'allResting' | 'empty' | 'rest' | 'break'.
 */
export function todayPlan(state, now, pickedId = null) {
  // Inside an anchor: the part whose grace ends first, then the lower Lv (spec 6.9).
  const rings = {};
  const ring = (dim) => {
    if (!rings[dim]) rings[dim] = ringOf(state, dim, now);
    return rings[dim];
  };
  const rank = (t) => {
    if (!t.dimension) return 0;
    const r = ring(t.dimension);
    const days = r.safeUntil ? Math.round((startOfDay(r.safeUntil) - startOfDay(now)) / DAY) : -1;
    return days * 10 + r.lv;
  };
  const groups = dayPlan(state, now, { rank }).map((g) => ({
    ...g, items: g.talents.map((talent) => ({ talent, done: shownDoneToday(state, talent.id, now) })),
  }));
  // Mastered talents with a Check-in today go in Anytime today (spec 5.1 item 2, 6.24).
  const checkIns = isRestToday(state, now) ? [] : checkInsDue(state, now);
  if (checkIns.length) {
    let anytime = groups.find((g) => g.anchorId === null);
    if (!anytime) {
      anytime = {
        anchorId: null, anchor: null, talents: [], items: [],
      };
      groups.push(anytime);
    }
    for (const talent of checkIns) {
      anytime.talents.push(talent);
      anytime.items.push({ talent, done: false, checkIn: true });
    }
  }
  const todo = groups.flatMap((g) => g.items.filter((i) => !i.done).map((i) => i.talent));
  const today = dateKey(now);
  const doneIds = [];
  const dayIds = new Set();
  for (const r of state.sessions) {
    if (recordDate(r) !== today || !(DAY_KINDS.includes(r.kind) || r.kind === 'quick')) continue;
    if (DAY_KINDS.includes(r.kind)) dayIds.add(r.talentId);
    if (!doneIds.includes(r.talentId)) doneIds.push(r.talentId);
  }
  const done = doneIds.map((id) => state.talents.find((t) => t.id === id)).filter(Boolean);
  const quickOnly = new Set(doneIds.filter((id) => !dayIds.has(id)));
  const picked = pickedId && (state.talents.find((t) => t.id === pickedId && t.role === 'active')
    || checkIns.find((t) => t.id === pickedId));
  const next = picked || todo[0] || null;
  let mode = 'plan';
  if (breakToday(state.player, now)) mode = 'break';
  else if (isRestToday(state, now)) mode = 'rest';
  else if (!state.talents.length) mode = 'empty';
  else if (!state.talents.some((t) => t.role === 'active') && !checkIns.length) mode = 'allResting';
  else if (!groups.length) mode = 'nothingToday';
  else if (!todo.length) mode = 'allDone';
  return {
    groups, next, done, quickOnly, mode,
  };
}

// ---- Rest today (spec 6.23) ----

const restDaysOf = (state) => (state.player && state.player.restDays) || [];

export function isRestToday(state, now) {
  return restDaysOf(state).includes(dateKey(now));
}

/** Rest days used this week (Sunday to Saturday): a cancelled one is given back (spec 6.23). */
export function restUsedThisWeek(state, now) {
  const wk = sundayKey(now);
  return new Set(restDaysOf(state).filter((k) => sundayKey(fromDateKey(k)) === wk)).size;
}

/** { left, can }: Rest today is once a week and not after a practice today. */
export function restState(state, now) {
  const left = Math.max(0, CONFIG.restPerWeek - restUsedThisWeek(state, now));
  const onBreak = Boolean(breakToday(state.player, now));
  return { left, can: left > 0 && !practicedToday(state, now) && !isRestToday(state, now) && !onBreak, onBreak };
}

/** The player after Rest today / Practice anyway. */
export function withRest(player, now, on) {
  const key = dateKey(now);
  const days = (player.restDays || []).filter((k) => k !== key);
  if (on) return { ...player, restDays: [...days, key] };
  return { ...player, restDays: days, restCancelled: [...(player.restCancelled || []), key] };
}

// ---- Easing after missed days, and coming back (spec 6.16) ----

/** The time of a talent's last record of any kind (0 when it has none). */
export function lastRecordAt(state, talentId) {
  let last = 0;
  for (const r of state.sessions) if (r.talentId === talentId) last = Math.max(last, recordAt(r));
  return last;
}

/** The last day (date key) of a talent's counted practice: practice, challenge or Find your start. */
function lastCountedDay(state, talentId) {
  let last = null;
  for (const r of state.sessions) {
    if (r.talentId !== talentId || !DAY_KINDS.includes(r.kind)) continue;
    const day = recordDate(r);
    if (!last || day > last) last = day;
  }
  return last;
}

/** A scheduled day of a talent: its anchor that day is not Off and it is not a rest day. */
function scheduledOn(state, t, d) {
  return !isOff(settingFor(t, dayType(d))) && !restOn(state, dateKey(d));
}

/**
 * Where a talent stands in its run of missed scheduled days (spec 6.16), or null when the rule does
 * not apply (not Active, not set up, no counted practice yet, or still to find its start).
 * Counting starts the day after its last counted practice, and never before the day it last
 * became Active (awakened, brought back). Returns { since, missed, todayScheduled, due, doneToday }:
 * missed: scheduled days before today without a counted practice; due: how many steps back are due
 * by now (one at the start of each scheduled day that follows 2, 4, 6 ... missed ones).
 */
export function missedRun(state, t, now, { count = false } = {}) {
  // Count talents never step back (spec 6.26); only countReminder asks for their run.
  if (t.role !== 'active' || needsSetup(t) || needsFindStart(t) || (t.kind === 'count' && !count)) return null;
  const last = lastCountedDay(state, t.id);
  if (!last) return null;
  const today = startOfDay(now);
  const todayKey = dateKey(today);
  if (last >= todayKey) {
    return {
      since: last, missed: 0, todayScheduled: scheduledOn(state, t, today), due: 0, doneToday: true,
    };
  }
  let d = addDays(fromDateKey(last), 1);
  if (t.roleSince && t.roleSince > dateKey(d)) d = fromDateKey(t.roleSince);
  let missed = 0;
  for (let guard = 0; d < today && guard < 800; guard += 1, d = addDays(d, 1)) {
    if (scheduledOn(state, t, d)) missed += 1;
  }
  const todayScheduled = scheduledOn(state, t, today);
  const top = todayScheduled ? missed : missed - 1; // index of the last scheduled day up to today
  return {
    since: last, missed, todayScheduled, due: Math.max(0, Math.floor(top / CONFIG.easeAfterMissed)), doneToday: false,
  };
}

/**
 * The talent after the steps back due by now (spec 6.16), or null when none is due. Each step:
 * one step back (not past the start), both streaks to 0. The first one keeps awayFrom (today's
 * target before it) and starts S340 (awayEasedAt).
 */
export function easeMissed(state, t, now) {
  const run = missedRun(state, t, now);
  if (!run || !run.due) return null;
  const applied = t.awayEases && t.awayEases.since === run.since ? t.awayEases.n || 0 : 0;
  if (run.due <= applied) return null;
  let out = { ...t };
  for (let i = applied; i < run.due; i += 1) {
    const next = stepBack(out, out.target);
    if (out.awayFrom === null || out.awayFrom === undefined) {
      if (next !== out.target) out.awayFrom = out.target;
    }
    out = {
      ...out, target: next, passStreak: 0, missStreak: 0,
    };
  }
  if (out.target !== t.target) out.awayEasedAt = dateKey(now);
  out.awayEases = { since: run.since, n: run.due };
  out.missedScheduled = run.missed;
  return out;
}

/**
 * S486 (spec 6.16): today is scheduled, there is no counted practice yet today, and missing today
 * would take it one step back (one scheduled day missed already, or one more after a step back).
 */
export function easesTomorrow(state, t, now) {
  const run = missedRun(state, t, now);
  if (!run || run.doneToday || !run.todayScheduled || (run.missed + 1) % CONFIG.easeAfterMissed !== 0) return false;
  return stepBack(t, t.target) !== t.target;
}

/**
 * S702: the Count side of S486, a reminder only (Count never steps back). Every scheduled day
 * after a missed one, until it is practiced: today is scheduled, not practiced yet, and at least
 * one scheduled day since the last practice was missed. Returns { n, since } (n: the number today's
 * practice makes; since: the day of the last practice), or null.
 */
export function countReminder(state, t, now) {
  if (t.kind !== 'count') return null;
  const run = missedRun(state, t, now, { count: true });
  if (!run || run.doneToday || !run.todayScheduled || run.missed < 1) return null;
  return { n: (t.count || 0) + 1, since: run.since };
}

/** S340 shows only on the day of a step back; S507 takes over from the next day (spec 6.16). */
export function showsWelcomeBack(state, t, now = new Date()) {
  return !!t.awayEasedAt && t.awayEasedAt === dateKey(now);
}

/** S507 (spec 6.16): coming back to awayFrom; { value, n } with n = passes still needed, or null. */
export function comingBack(t) {
  if (t.awayFrom === null || t.awayFrom === undefined || !t.step || t.target === null || t.target === undefined) return null;
  const left = dirOf(t) * (t.awayFrom - t.target);
  if (left <= 1e-9) return null;
  return { value: t.awayFrom, n: Math.ceil(left / t.step - 1e-9) };
}

// ---- Still fixed? (spec 6.6) ----

const fixedDay = (f) => f.fixedAt || (f.at ? dateKey(new Date(f.at)) : null);

/**
 * The one Fixed item to ask about (the oldest, at most one at a time): fixed 14 days ago or more
 * and not confirmed yet. Returns { talentId, index, item } or null.
 */
export function stillFixedItem(state, now) {
  const limit = dateKey(addDays(startOfDay(now), -CONFIG.stillFixedDays));
  let best = null;
  for (const t of state.talents) {
    (t.fixed || []).forEach((f, index) => {
      const day = fixedDay(f);
      if (!day || day > limit || (f.recheck && f.recheck !== 'pending')) return;
      if (!best || day < fixedDay(best.item)) best = { talentId: t.id, index, item: f };
    });
  }
  return best;
}

/** Yes: recheck = yes. Not quite: back to Needs work (createdAt kept). Returns the talent. */
export function answerStillFixed(t, index, yes, newId) {
  const fixed = (t.fixed || []).slice();
  const f = fixed[index];
  if (!f) return t;
  if (yes) {
    fixed[index] = { ...f, recheck: 'yes' };
    return { ...t, fixed };
  }
  fixed.splice(index, 1);
  return {
    ...t,
    fixed,
    needsWork: [...(t.needsWork || []), { id: newId, text: f.text, createdAt: f.createdAt || Date.now() }],
  };
}
