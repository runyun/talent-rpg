// Mastered talents and their Check-in (spec 5.8.3, 5.8.4, 6.13, 6.24).
// A Mastered talent leaves Today, uses no slot and does not count for its part's Lv. Every 28 days
// it comes back to Today once as a Check-in, until it is brought back.

import { CONFIG } from '../config.js';
import { dateKey, daysBetween, fromDateKey } from '../time.js';
import { slotUse } from './dims.js';
import { recordDate } from './records.js';

/** Master it (5.8.3): role = mastered, masteredAt = today. */
export function masterTalent(t, now) {
  const today = dateKey(now);
  return {
    ...t, role: 'mastered', masteredAt: today, roleSince: today, lastCheckIn: null,
  };
}

/**
 * Bring back (5.8.4, 6.24): Active when its part has a free slot, else Dormant; today's target is
 * the goal. Returns { talent, full }.
 */
export function bringBack(state, t, now) {
  const today = dateKey(now);
  const { used, slots } = slotUse(state, t.dimension, t.id);
  const full = used >= slots;
  return {
    talent: {
      ...t,
      role: full ? 'dormant' : 'active',
      roleSince: today,
      target: t.goal,
      passStreak: 0,
      missStreak: 0,
      findStart: null,
      broughtBackAt: now.getTime(), // the days as Mastered are not a time away (6.16)
    },
    full,
  };
}

/** Is a Mastered talent's Check-in due today? 28 days after masteredAt or the last Check-in. */
export function checkInDue(t, now) {
  if (t.role !== 'mastered' || !t.masteredAt) return false;
  const from = t.lastCheckIn && t.lastCheckIn > t.masteredAt ? t.lastCheckIn : t.masteredAt;
  return daysBetween(fromDateKey(from), now) >= CONFIG.checkInDays;
}

/** Mastered talents with a Check-in today (none after one was recorded or skipped today). */
export function checkInsDue(state, now) {
  const today = dateKey(now);
  return state.talents.filter((t) => checkInDue(t, now)
    && !state.sessions.some((r) => r.talentId === t.id && r.kind === 'checkIn' && recordDate(r) === today))
    .sort((a, b) => a.createdAt - b.createdAt);
}

/** Skip this time (6.24): lastCheckIn = today, no record. */
export function skipCheckIn(t, now) {
  return { ...t, lastCheckIn: dateKey(now) };
}
