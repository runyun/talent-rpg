// Active / Dormant and talent slots (spec 6.13, 6.18).
// Active talents may not exceed player.talentSlots; dormant ones do not count.

import { CONFIG } from '../config.js';
import { dateKey, daysBetween, fromDateKey } from '../time.js';

export const isRunning = (t) => t.role !== 'dormant';

export function talentSlots(player) {
  return player.talentSlots || CONFIG.talentSlotsStart;
}

/** { used, slots } of active talents, leaving out one talent (the one being changed). */
export function slotUse(state, exceptId = null) {
  return {
    used: state.talents.filter((t) => t.id !== exceptId && isRunning(t)).length,
    slots: talentSlots(state.player),
  };
}

/** Can this talent become (or stay) Active? Dormant is always allowed. */
export function roleAllowed(state, talentId, role) {
  if (role === 'dormant') return true;
  const talent = state.talents.find((t) => t.id === talentId);
  if (talent && isRunning(talent)) return true;
  const { used, slots } = slotUse(state, talentId);
  return used < slots;
}

/** The role of a new talent (spec 5.6 page 5, 6.13): Active with a free slot, else Dormant. */
export function newTalentRole(state) {
  const { used, slots } = slotUse(state);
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
  if (role === 'dormant') return { talent: { ...t, role: 'dormant', roleSince: today }, awaken: null, days: 0 };
  const days = dormantDays(t, now);
  const out = { ...t, role: 'active', roleSince: today };
  const measured = t.start !== null && t.start !== undefined && !t.needsSetup;
  if (t.role === 'dormant' && measured && days >= CONFIG.awakenFindStartDays) {
    out.findStart = 'awaken';
    return { talent: out, awaken: 'findStart', days };
  }
  return { talent: out, awaken: t.role === 'dormant' ? 'back' : null, days };
}
