// Practice days, weekly goal and moving a day (spec 4.4, 6.7-6.10, 6.12).
//
// A slot is a weekday of a talent with an optional anchor ("after dinner"); it has no time.
// A slot instance is computed, not stored: key = '<weekKey>|<slotId>'. Its day is the slot's
// weekday in that week, or the day it was moved to (slot.overrides: { originalDay: newDay }).
// A practice record stores the key in slotInstance; that marks the instance as done.

import {
  addDays, dateKey, fromDateKey, weekKey,
} from '../time.js';

export function instanceKey(wk, slotId) {
  return `${wk}|${slotId}`;
}

export function parseInstanceKey(key) {
  const [wk, slotId] = key.split('|');
  return { wk, slotId };
}

/** Time of a practice record (v5 records have `at`; older ones started and ended). */
export function recordAt(r) {
  return r.at || r.endedAt || r.startedAt || 0;
}

export function doneInstanceKeys(records) {
  const set = new Set();
  for (const r of records) if (r.slotInstance) set.add(r.slotInstance);
  return set;
}

/** The weekday of a slot in week wk ('YYYY-MM-DD'). */
export function originalDay(wk, slot) {
  return dateKey(addDays(fromDateKey(wk), slot.weekday - 1));
}

/**
 * Every instance of one week for non-dormant talents:
 * { key, wk, slot, talent, original, day, date, done, nextWeekOnly }.
 * nextWeekOnly: the slot was added this week after its day had passed (shown, not counted; 6.8).
 * Order: by day, then the order the talents were added.
 */
export function allInstancesForWeek(wk, state) {
  const talentsById = new Map(state.talents.map((t) => [t.id, t]));
  const done = doneInstanceKeys(state.sessions);
  const out = [];
  for (const slot of state.slots) {
    const talent = talentsById.get(slot.talentId);
    if (!talent || talent.role === 'dormant') continue;
    const original = originalDay(wk, slot);
    const moved = slot.overrides && slot.overrides[original];
    const day = moved && weekKey(fromDateKey(moved)) === wk ? moved : original;
    const key = instanceKey(wk, slot.id);
    const nextWeekOnly = Boolean(slot.createdAt && dateKey(new Date(slot.createdAt)) > original);
    out.push({
      key, wk, slot, talent, original, day, date: fromDateKey(day), done: done.has(key), nextWeekOnly,
    });
  }
  out.sort((a, b) => a.day.localeCompare(b.day) || a.talent.createdAt - b.talent.createdAt);
  return out;
}

/** Instances that count this week (spec 6.8, 6.12). */
export function instancesForWeek(wk, state) {
  return allInstancesForWeek(wk, state).filter((i) => !i.nextWeekOnly);
}

/** 'done', 'today' (its day is today), 'past' (its day has passed) or 'upcoming'. */
export function instanceStatus(inst, now) {
  if (inst.done) return 'done';
  const today = dateKey(now);
  if (inst.day === today) return 'today';
  return inst.day < today ? 'past' : 'upcoming';
}

/** Sessions needed for a weekly win; null when the week does not count (spec 6.12). */
export function requiredForWin(planned) {
  if (planned <= 0) return null;
  return planned >= 3 ? planned - 1 : planned;
}

/** Every practice record of a week (practice, Quick, challenge, Checkpoint, Find your start). */
export function recordsInWeek(wk, records) {
  return records.filter((r) => weekKey(new Date(recordAt(r))) === wk);
}

/** { planned, done, passes, required, won, remaining, atRisk, instances } for a week at time now. */
export function weekStats(wk, state, now) {
  const instances = instancesForWeek(wk, state);
  const planned = instances.length;
  const records = recordsInWeek(wk, state.sessions);
  const done = records.length;
  const passes = records.filter((r) => r.result === 'passed').length;
  const required = requiredForWin(planned);
  const won = required !== null && done >= required;
  // Instances still to do: today and later days, not done (spec 6.12 "at risk").
  const today = dateKey(now);
  const remaining = instances.filter((i) => !i.done && i.day >= today).length;
  const atRisk = required !== null && !won && remaining < required - done;
  return {
    planned, done, passes, required, won, remaining, atRisk, instances,
  };
}

/** Undone instances on a day after today (this week and the next two weeks), earliest first. */
export function upcomingInstances(state, now) {
  const wk = weekKey(now);
  const today = dateKey(now);
  const all = [0, 1, 2].flatMap((n) => instancesForWeek(dateKey(addDays(fromDateKey(wk), 7 * n)), state));
  return all.filter((i) => !i.done && i.day > today)
    .sort((a, b) => a.day.localeCompare(b.day) || a.talent.createdAt - b.talent.createdAt);
}

/**
 * The instance a practice of this talent counts for (spec 6.7): this week's earliest undone
 * instance, today's first, then past days, then later days. Null = extra practice.
 */
export function instanceForTalent(state, talentId, now) {
  const mine = instancesForWeek(weekKey(now), state).filter((i) => i.talent.id === talentId && !i.done);
  for (const mode of ['today', 'past', 'upcoming']) {
    const found = mine.filter((i) => instanceStatus(i, now) === mode).sort((a, b) => a.day.localeCompare(b.day))[0];
    if (found) return found;
  }
  return null;
}

// ---- Moving one day (spec 6.10) ----

/** The days an instance can move to: tomorrow through Sunday of this week ('YYYY-MM-DD'). */
export function rescheduleDays(now) {
  const wk = weekKey(now);
  const out = [];
  for (let d = addDays(fromDateKey(dateKey(now)), 1); weekKey(d) === wk; d = addDays(d, 1)) out.push(dateKey(d));
  return out;
}

/** The slot with this week's instance moved to `day` (this time only). */
export function movedSlot(inst, day) {
  const overrides = { ...(inst.slot.overrides || {}) };
  if (day === inst.original) delete overrides[inst.original];
  else overrides[inst.original] = day;
  return { ...inst.slot, overrides };
}
