// Data v6 -> v7 (spec 4.15). Same rules as before: nothing is lost, and any error aborts the
// upgrade transaction so the old data stays as it was.
// 1. Slots: the time moves to slot.legacy.time; the anchor stays; overrides keep only the day
//    an instance was moved to ({ originalDay: newDay }); moves to the same day are dropped.
// 2. Roles: main and maintain become active; roleSince and talentSlots stay.
// 3. Gate: picked Gates stay; weeks without one use the new default (computed, nothing stored).
// 4. Title frames: each bought frame (not the free None) returns 15 Mana (frameRefund); the
//    frames leave owned and equipped and are kept under player.legacy. Legendary titles stay.
// 5. Vault: computed draws stay and get their original time; the next draw opens on the first
//    Monday or Thursday 00:00 after the migration (same number), then every Monday and Thursday.
//    Its tickets stay valid.
// 6. Settings: finishAutoClose = on.

import { dateKey, addDays, fromDateKey, at } from './time.js';
import { nextDrawDay, oldDrawDate } from './model/vault.js';

export const FRAME_REFUND = 15;

const isoDay = (d) => (d.getDay() === 0 ? 7 : d.getDay());
const weekStartOf = (key) => {
  const d = fromDateKey(key);
  return dateKey(addDays(d, 1 - isoDay(d)));
};

/** One slot (item 1). Old override keys are instance keys 'week|slotId' with 'YYYY-MM-DDTHH:MM' values. */
export function slotToV7(s) {
  if (s.schema === 7) return s;
  const { time, ...rest } = s;
  const overrides = {};
  for (const [key, value] of Object.entries(s.overrides || {})) {
    if (typeof value !== 'string') continue;
    const day = value.slice(0, 10);
    let original = key;
    if (key.includes('|')) {
      const wk = key.split('|')[0];
      original = dateKey(addDays(fromDateKey(wk), (s.weekday || 1) - 1));
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(original) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    // Only moves inside the same week are kept (spec 6.10); moves to the same day are dropped.
    if (day === original || weekStartOf(day) !== weekStartOf(original)) continue;
    overrides[original] = day;
  }
  return {
    ...rest,
    schema: 7,
    overrides,
    legacy: { ...(s.legacy || {}), time: time === undefined ? null : time, overrides: s.overrides || {} },
  };
}

/** One talent (item 2). */
export function talentToV7(t) {
  if (t.role === 'main' || t.role === 'maintain') return { ...t, role: 'active', legacyRole: t.role };
  return t;
}

/** The player (item 4). */
export function playerToV7(p) {
  if (p.schema === 7) return p;
  const owned = { ...(p.owned || {}) };
  const equipped = { ...(p.equipped || {}) };
  const frames = (owned.titleFrames || []).filter((f) => f !== 'none');
  const refund = frames.length * FRAME_REFUND;
  const legacy = { ...(p.legacy || {}), titleFrames: owned.titleFrames || [], titleFrame: equipped.titleFrame || null };
  delete owned.titleFrames;
  delete equipped.titleFrame;
  return {
    ...p,
    schema: 7,
    mana: (p.mana || 0) + refund,
    frameRefund: refund,
    legacy,
    owned,
    equipped,
  };
}

/** The vault state (item 5): the next draw opens on the first Monday or Thursday after `now`. */
export function vaultToV7(v, now) {
  if (v.schedule) return v;
  return { ...v, schedule: { draw: (v.lastDraw || 0) + 1, date: nextDrawDay(now) } };
}

/** A computed draw (item 5): its original date and time. */
export function drawToV7(d) {
  if (d.at) return d;
  const date = d.date || oldDrawDate(d.draw);
  return { ...d, date, at: at(date, '00:00').getTime() };
}

export function settingsToV7(s) {
  if (s.finishAutoClose !== undefined) return s;
  return { ...s, finishAutoClose: true };
}

/**
 * The upgrade step. Only uses the given tx. updateAll(tx, store, fn) rewrites every record.
 * Older steps of the same upgrade finish their records as v7 themselves (see db.js), so this
 * step only changes records that are already v6 when it reads them.
 */
export function migrateV6toV7(db, tx, updateAll, now = Date.now(), from = 6) {
  const fail = (err) => {
    console.error('Migration to v7 failed', err);
    tx.abort();
  };
  tx.objectStore('player').getAll().onsuccess = (event) => {
    try {
      for (const p of event.target.result) if (p.schema === 6) tx.objectStore('player').put(playerToV7(p));
    } catch (err) {
      fail(err);
    }
  };
  // Talents and slots from data v4 or older are finished by the v5 step (it writes them later).
  if (from >= 5) {
    updateAll(tx, 'talents', talentToV7);
    updateAll(tx, 'slots', (s) => (s.schema === 5 ? slotToV7(s) : s));
  }
  updateAll(tx, 'vault', (v) => (v.id === 'state' ? vaultToV7(v, now) : v));
  updateAll(tx, 'draws', drawToV7);
  updateAll(tx, 'settings', settingsToV7);
}
