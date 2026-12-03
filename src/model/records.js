// Practice records (spec 4.5): small helpers shared by the models and screens.

import { dateKey } from '../time.js';

/** Time of a practice record (v5 records have `at`; older ones started and ended). */
export function recordAt(r) {
  return r.at || r.endedAt || r.startedAt || 0;
}

/** The day a record counts for (spec 6.7). */
export function recordDate(r) {
  return r.date || dateKey(new Date(recordAt(r)));
}

/** Kinds that make a talent-day (spec 6.1): practice, challenge, Find your start. */
export const DAY_KINDS = ['practice', 'challenge', 'findStart'];

/** Records of a talent on a day. */
export function recordsOn(state, talentId, day) {
  return state.sessions.filter((r) => r.talentId === talentId && recordDate(r) === day);
}
