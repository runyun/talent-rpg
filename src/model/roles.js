// Active / Dormant and the talent slots of each part (spec 6.13, 6.18).
// Active talents of a part may not exceed that part's slots; dormant ones do not count.

import { CONFIG } from '../config.js';
import { dateKey, daysBetween, fromDateKey } from '../time.js';
import { slotUse } from './dims.js';

export const isRunning = (t) => t.role === 'active';

/** Can this talent become (or stay) Active in its part (or in `dim`)? Dormant is always allowed. */
export function roleAllowed(state, talentId, role, dim = null) {
  if (role !== 'active') return true;
  const talent = state.talents.find((t) => t.id === talentId);
  const part = dim || (talent && talent.dimension);
  if (talent && isRunning(talent) && part === talent.dimension) return true;
  const { used, slots } = slotUse(state, part, talentId);
  return used < slots;
}

/** The role of a new talent in a part (spec 5.6 page 6, 6.13): Active with a free slot, else Dormant. */
export function newTalentRole(state, dim, exceptId = null) {
  const { used, slots } = slotUse(state, dim, exceptId);
  return used < slots ? 'active' : 'dormant';
}

/** Days a dormant talent has slept (today - roleSince). */
export function dormantDays(t, now = new Date()) {
  if (!t.roleSince) return 0;
  return daysBetween(fromDateKey(t.roleSince), now);
}

/**
 * Make a talent dormant, or awaken it (spec 6.18). Returns { talent, awaken: null | 'back' | 'findStart', days }.
 * Awakened after fewer than 7 days: back as it was. After 7 days or more: Find your start again.
 */
export function roleChange(t, role, now = new Date()) {
  const today = dateKey(now);
  // The target it slept at (TI22 Welcome Home: awakened and back to it).
  if (role === 'dormant') {
    return {
      talent: {
        ...t, role: 'dormant', roleSince: today, dormantTarget: t.target ?? null,
      },
      awaken: null,
      days: 0,
    };
  }
  const days = dormantDays(t, now);
  const out = { ...t, role: 'active', roleSince: today };
  const measured = t.start !== null && t.start !== undefined && !t.needsSetup;
  if (t.role === 'dormant' && measured && days >= CONFIG.awakenFindStartDays) {
    out.findStart = 'awaken';
    return { talent: out, awaken: 'findStart', days };
  }
  return { talent: out, awaken: t.role === 'dormant' ? 'back' : null, days };
}

/**
 * Move a talent to another part (spec 5.8 item 7, 6.13): with no free slot there it becomes Dormant.
 */
export function changeDimension(state, t, dim, now = new Date()) {
  if (t.dimension === dim) return t;
  const moved = { ...t, dimension: dim };
  if (t.role !== 'active') return moved;
  const { used, slots } = slotUse(state, dim, t.id);
  return used < slots ? moved : { ...moved, role: 'dormant', roleSince: dateKey(now) };
}
