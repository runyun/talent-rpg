// What Today shows and in what order (spec 5.1, 6.6, 6.8, 6.9, 6.16, 6.23): the day's plan by
// anchors, the next talent, done talents, rest days, Welcome back and Still fixed?.

import { CONFIG } from '../config.js';
import {
  DAY, addDays, dateKey, fromDateKey, startOfDay, sundayKey,
} from '../time.js';
import { DAY_KINDS, recordAt, recordDate } from './records.js';
import { checkInsDue } from './mastery.js';
import { dayPlan } from './anchors.js';
import { needsFindStart, needsSetup, stepBack } from './practice.js';
import { ringOf } from './dims.js';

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

/** Any record today (Rest today and the challenge rule use this). */
export function practicedToday(state, now, talentId = null) {
  const today = dateKey(now);
  return state.sessions.some((r) => (!talentId || r.talentId === talentId) && recordDate(r) === today);
}

/**
 * Today's plan (spec 5.1): { groups, next, done, mode }.
 * groups: [{ anchorId, anchor, items: [{ talent, done }] }] in anchor order (Anytime today last).
 * next: the talent of the big card: the picked one (pickedId, still to do), else the first one
 * still to do. done: talents with a talent-day today, in the order they were done.
 * mode: 'plan' | 'allDone' | 'nothingToday' (all Off today) | 'allResting' | 'empty'.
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
    ...g, items: g.talents.map((talent) => ({ talent, done: doneToday(state, talent.id, now) })),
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
  for (const r of state.sessions) {
    if (DAY_KINDS.includes(r.kind) && recordDate(r) === today && !doneIds.includes(r.talentId)) doneIds.push(r.talentId);
  }
  const done = doneIds.map((id) => state.talents.find((t) => t.id === id)).filter(Boolean);
  const picked = pickedId && (state.talents.find((t) => t.id === pickedId && t.role === 'active')
    || checkIns.find((t) => t.id === pickedId));
  const next = picked || todo[0] || null;
  let mode = 'plan';
  if (isRestToday(state, now)) mode = 'rest';
  else if (!state.talents.length) mode = 'empty';
  else if (!state.talents.some((t) => t.role === 'active') && !checkIns.length) mode = 'allResting';
  else if (!groups.length) mode = 'nothingToday';
  else if (!todo.length) mode = 'allDone';
  return {
    groups, next, done, mode,
  };
}

// ---- Rest today (spec 6.23) ----

const restDaysOf = (state) => (state.player && state.player.restDays) || [];

export function isRestToday(state, now) {
  return restDaysOf(state).includes(dateKey(now));
}

/** Rest days used this week (Sunday to Saturday), cancelled ones too (they are not given back). */
export function restUsedThisWeek(state, now) {
  const wk = sundayKey(now);
  const used = [...restDaysOf(state), ...((state.player && state.player.restCancelled) || [])];
  return new Set(used.filter((k) => sundayKey(fromDateKey(k)) === wk)).size;
}

/** { left, can }: Rest today is once a week and not after a practice today. */
export function restState(state, now) {
  const left = Math.max(0, CONFIG.restPerWeek - restUsedThisWeek(state, now));
  return { left, can: left > 0 && !practicedToday(state, now) && !isRestToday(state, now) };
}

/** The player after Rest today / Practice anyway. */
export function withRest(player, now, on) {
  const key = dateKey(now);
  const days = (player.restDays || []).filter((k) => k !== key);
  if (on) return { ...player, restDays: [...days, key] };
  return { ...player, restDays: days, restCancelled: [...(player.restCancelled || []), key] };
}

// ---- Welcome back (spec 6.16) ----

/** The time of a talent's last record of any kind (0 when it has none). */
export function lastRecordAt(state, talentId) {
  let last = 0;
  for (const r of state.sessions) if (r.talentId === talentId) last = Math.max(last, recordAt(r));
  return last;
}

/** The last record, or the day a Mastered talent was brought back when that is later (6.16, 6.24). */
function lastActiveAt(state, t) {
  const last = lastRecordAt(state, t.id);
  return last && t.broughtBackAt ? Math.max(last, t.broughtBackAt) : last;
}

/**
 * Does this talent ease one step now? Active, practiced before, 7 days or more since its last
 * record, and not eased yet for this time away (one step only).
 */
export function needsEasing(state, t, now) {
  if (t.role !== 'active' || needsSetup(t) || needsFindStart(t)) return false;
  const last = lastActiveAt(state, t);
  if (!last) return false;
  if (startOfDay(now) - startOfDay(new Date(last)) < CONFIG.returnAfterDays * DAY) return false;
  return !(t.awayEasedAt && fromDateKey(t.awayEasedAt).getTime() > last);
}

/**
 * The day before it eases (spec 6.16): 6 days since its last record and not eased yet for this
 * time away. The card shows S486 and the target on its rows is inverted; a practice today ends it.
 */
export function easesTomorrow(state, t, now) {
  if (t.role !== 'active' || needsSetup(t) || needsFindStart(t)) return false;
  const last = lastActiveAt(state, t);
  if (!last) return false;
  const days = Math.round((startOfDay(now) - startOfDay(new Date(last))) / DAY);
  if (days !== CONFIG.returnAfterDays - 1) return false;
  return !(t.awayEasedAt && fromDateKey(t.awayEasedAt).getTime() > last);
}

/** One step back (not past the start), both streaks to 0, awayEasedAt = today. */
export function easeAway(t, now) {
  return {
    ...t, target: stepBack(t, t.target), passStreak: 0, missStreak: 0, awayEasedAt: dateKey(now),
  };
}

/** S340 shows until the talent's next record of any kind. */
export function showsWelcomeBack(state, t) {
  if (!t.awayEasedAt) return false;
  const since = fromDateKey(t.awayEasedAt).getTime();
  return !state.sessions.some((r) => r.talentId === t.id && recordAt(r) >= since);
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
