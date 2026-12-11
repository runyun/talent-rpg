// The room's rules (spec 5.14, 7.20, section 9): things that grow, companion visits, things left
// behind, what the walls show and the Me card's line. Pure functions on the state; no drawing.
//
// Growing: a thing's days = days with a formal practice (practice, challenge, Find your start, a
// Count Done; not Quick or Check-in) in its part since it was planted, any role; Sleep counts
// on-time nights. Stages only go up: the stored stage is never lowered (deleted records, deleted
// talents, a lower Lv or a break never shrink anything).

import { CONFIG } from '../config.js';
import {
  GROW_DIMS, GROWABLE_KINDS, GROW_STAGES, PLANT_AT, SWITCH_AT, growableKind, stageFor, GIFTS,
} from '../data/room.js';
import { COMPANIONS } from '../data/companions.js';
import { makeRng, pick } from '../rng.js';
import { addDays, dateKey, fromDateKey } from '../time.js';
import { recordDate, DAY_KINDS } from './records.js';
import { breakToday } from './breaks.js';

const dayAfter = (key, n) => dateKey(addDays(fromDateKey(key), n));

/** Days of formal practice in a part, as a set of 'YYYY-MM-DD' (Sleep: on-time nights). */
export function formalDays(state, dim) {
  const out = new Set();
  if (dim === 'sleep') {
    for (const n of (state.nights ? state.nights.values() : [])) if (n.onTime) out.add(n.night);
    return out;
  }
  const ids = new Set(state.talents.filter((t) => t.dimension === dim).map((t) => t.id));
  for (const r of state.sessions) if (ids.has(r.talentId) && DAY_KINDS.includes(r.kind)) out.add(recordDate(r));
  return out;
}

/** The days a thing has had since it was planted (its part's formal days on or after plantedAt). */
export function daysOf(state, g, cache = null) {
  const days = cache ? cache[g.dimension] : formalDays(state, g.dimension);
  let n = 0;
  for (const d of days) if (d >= g.plantedAt) n += 1;
  return n;
}

/** Days still to go to a stage (0 when reached; stages never go down, so a stage held counts). */
export const daysTo = (days, stage, now = 0) => (now >= stage ? 0 : Math.max(0, GROW_STAGES[stage - 1] - days));

/**
 * The things that grow with their stages brought up to date (only up). A thing whose stage went
 * up gets grewAt = now (for S669: the newest one). Returns null when nothing changed.
 */
export function grownUp(state, player, now = new Date()) {
  const list = player.growables || [];
  if (!list.length) return null;
  const cache = Object.fromEntries(GROW_DIMS.map((dim) => [dim, formalDays(state, dim)]));
  let changed = false;
  const out = list.map((g) => {
    const stage = Math.max(g.stage || 0, stageFor(daysOf(state, g, cache)));
    if (stage === (g.stage || 0)) return g;
    changed = true;
    return { ...g, stage, grewAt: now.getTime() };
  });
  return changed ? out : null;
}

/** The thing of a part that is in the room. */
export function shownOf(player, dim) {
  const id = player.roomShown && player.roomShown[dim];
  return (player.growables || []).find((g) => g.id === id) || null;
}

/** All things of a part: the one in the room first, then by planted date, newest first. */
export function thingsOf(player, dim) {
  const shown = shownOf(player, dim);
  const rest = (player.growables || []).filter((g) => g.dimension === dim && (!shown || g.id !== shown.id))
    .sort((a, b) => (a.plantedAt < b.plantedAt ? 1 : -1));
  return shown ? [shown, ...rest] : rest;
}

/** A new thing can be planted: the one in the room is at stage 5 and the part does not have all 4. */
export function canPlant(player, dim) {
  const shown = shownOf(player, dim);
  return Boolean(shown && shown.stage >= PLANT_AT && thingsOf(player, dim).length < GROWABLE_KINDS[dim].length);
}

/** Another thing can be put in the room: the one there is fully grown. */
export const canSwitch = (player, dim) => {
  const shown = shownOf(player, dim);
  return Boolean(shown && shown.stage >= SWITCH_AT);
};

/** A new thing (5.14): planted today, stage 1 when its part already had a formal practice today. */
export function newThing(state, dim, kind, today) {
  const g = {
    id: kind, dimension: dim, kind, plantedAt: today, stage: 0,
  };
  return { ...g, stage: stageFor(daysOf(state, g)) };
}

/** The first thing of each part (free), planted on the given days (4.20, new players). */
export function firstThings(plantedAt) {
  return GROW_DIMS.map((dim) => ({
    id: GROWABLE_KINDS[dim][0].kind, dimension: dim, kind: GROWABLE_KINDS[dim][0].kind, plantedAt: plantedAt[dim], stage: 0,
  }));
}

export const thingName = (g) => {
  const k = g && growableKind(g.kind);
  return k ? k.name : '';
};

// ---- Companion visits and things left behind (7.20) ----

/** Today's visit, or null (companions off, another day, or nobody came). */
export function visitToday(player, today, companionsOn = true) {
  const v = player.roomVisit;
  if (!companionsOn || !v || v.date !== today || !v.companion) return null;
  return v;
}

/** The thing left behind, while it stays (from until 'until', inclusive), or null. */
export function giftNow(player, today, companionsOn = true) {
  const g = player.roomGift;
  if (!companionsOn || !g || g.until < today || g.from > today) return null;
  return g;
}

/**
 * Decide today's visit (7.20) at the first formal practice of a day. dims: the parts with a formal
 * practice today (this one included); world: the companion states; grewToday: names of things in
 * the room that grew a stage today. Returns { roomVisit, roomGift } (roomGift unchanged when no
 * new one), or null when today was decided already.
 */
export function decideVisit({
  player, world, today, dims, grewToday = [], sleptOnTime = false, companionsOn = true, now = new Date(),
}) {
  if (player.roomVisit && player.roomVisit.date === today) return null;
  const none = { roomVisit: { date: today, companion: null }, roomGift: player.roomGift || null };
  const joined = world ? world.companions.filter((s) => s.joinedAt && s.joinedAt <= today) : [];
  if (!companionsOn || !joined.length || breakToday(player, now)) return none;
  const r = makeRng(`room|${player.firstOpenedAt}|${today}`);
  if (r() >= CONFIG.room.visitChance) return none;
  // Not the same one two days running (unless only one has joined).
  const prev = player.roomVisit && player.roomVisit.date === dayAfter(today, -1) ? player.roomVisit.companion : null;
  let pool = joined.length > 1 ? joined.filter((s) => s.id !== prev) : joined;
  const parts = new Set(dims);
  if (sleptOnTime) parts.add('sleep');
  const same = pool.filter((s) => parts.has(COMPANIONS[s.id - 1].dimension));
  if (same.length) pool = same;
  const s = pick(r, pool);
  const c = COMPANIONS[s.id - 1];
  // The line (R01-R12): something grew today > he ranked up in the last 7 days > same part > any.
  const weekAgo = dayAfter(today, -6);
  const lastUp = (s.rankLog || []).filter((x) => x.date >= weekAgo && x.date <= today).pop();
  let key = 'R10';
  const vars = {};
  if (grewToday.length) {
    key = 'R01';
    vars.object = grewToday[grewToday.length - 1];
  } else if (lastUp) {
    key = 'R07';
    vars.rank = lastUp.rank;
    vars.ti = lastUp.talentIndex || 0;
  } else if (parts.has(c.dimension)) {
    key = 'R04';
    vars.dimension = c.dimension;
  }
  const roomVisit = {
    date: today, companion: s.id, key, vars,
  };
  // Something left behind: 30 %, at most one at a time, not the same as last time (3 days).
  let roomGift = player.roomGift || null;
  const stays = roomGift && roomGift.until >= today;
  if (!stays && r() < CONFIG.room.giftChance) {
    const last = roomGift ? roomGift.gift : (player.lastGift || null);
    const g = pick(r, GIFTS.filter((x) => x.code !== last));
    roomGift = {
      gift: g.code, companion: s.id, place: giftPlace(player, { gift: g.code }), from: today, until: dayAfter(today, CONFIG.room.giftDays - 1),
    };
  }
  return { roomVisit, roomGift };
}

/** Where a thing left behind sits now: the cocoa goes on the Friends' corner table when there is one. */
export function giftPlace(player, gift) {
  const g = GIFTS.find((x) => x.code === gift.gift);
  if (!g) return 'desk';
  if (g.places.includes('table')) {
    const social = shownOf(player, 'social');
    return social && social.kind === 'friends-corner' && social.stage >= 1 ? 'table' : 'desk';
  }
  return g.places[0];
}

// ---- Me: the Room card's line (5.5) ----

/**
 * One line, by priority: S668 visit today > S687 something left, not seen in Room > S669 something
 * grew, not seen in Room (the newest) > S688 a part can plant (first by part order) > S305 keepsakes
 * waiting > S306. Returns { key, vars }.
 */
export function roomCardLine(player, today, { companionsOn = true, owned = 0, total = 0 } = {}) {
  const seen = player.animSeen || {};
  const v = visitToday(player, today, companionsOn);
  if (v) return { key: 'S668', vars: { companion: v.companion } };
  const g = giftNow(player, today, companionsOn);
  if (g && !(seen.roomGiftSeen && seen.roomGiftSeen >= g.from)) return { key: 'S687', vars: { companion: g.companion } };
  const grown = GROW_DIMS.map((dim) => shownOf(player, dim))
    .filter((x) => x && x.stage > 0 && x.stage > ((seen.growStage || {})[x.id] || 0))
    .sort((a, b) => (b.grewAt || 0) - (a.grewAt || 0));
  if (grown.length) return { key: 'S669', vars: { object: thingName(grown[0]) } };
  if (GROW_DIMS.some((dim) => canPlant(player, dim))) return { key: 'S688', vars: {} };
  const waiting = (player.keepsakes || []).filter((k) => k.waiting).length;
  if (waiting) return { key: 'S305', vars: { n: waiting } };
  return { key: 'S306', vars: { owned, total } };
}

/**
 * After a practice is recorded (spec 5.14, 7.20): things grow, and the first formal practice of a
 * day decides today's visit. state: before the record; talent: the talent as saved. Returns the
 * player to save (the same object when nothing changed).
 */
export function roomOnPractice(state, player, record, { companionsOn = true, now = new Date() } = {}) {
  if (!DAY_KINDS.includes(record.kind)) return player;
  const today = recordDate(record);
  const st = { ...state, sessions: [...state.sessions, record] };
  let p = player;
  const grown = grownUp(st, p, now);
  if (grown) p = { ...p, growables: grown };
  const dimOf = new Map(state.talents.map((t) => [t.id, t.dimension]));
  const dims = [...new Set(st.sessions.filter((r) => DAY_KINDS.includes(r.kind) && recordDate(r) === today)
    .map((r) => dimOf.get(r.talentId)).filter(Boolean))];
  const grewToday = GROW_DIMS.map((dim) => shownOf(p, dim))
    .filter((g) => g && g.grewAt && dateKey(new Date(g.grewAt)) === today).map(thingName);
  const night = state.nights && state.nights.get(dayAfter(today, -1));
  const out = decideVisit({
    player: p, world: state.world, today, dims, grewToday, sleptOnTime: Boolean(night && night.onTime), companionsOn, now,
  });
  if (out) p = { ...p, ...out };
  return p;
}

/** The room fields a practice Undo keeps (things only grow; Undo doesn't take a visit back, 7.20). */
export const ROOM_KEPT_ON_UNDO = ['growables', 'roomVisit', 'roomGift'];

/**
 * At each open: things grow from the records (only up); a thing left behind whose days are over
 * is cleared (7.20). Returns the player to save, or null.
 */
export function roomDaily(state, player, now = new Date()) {
  if (!player || !player.growables) return null;
  const today = dateKey(now);
  let p = player;
  const grown = grownUp(state, p, now);
  if (grown) p = { ...p, growables: grown };
  // Yesterday's visit stays stored until today's is decided (it only shows on its own day, and
  // the same companion does not come two days running).
  if (p.roomGift && p.roomGift.until < today) p = { ...p, roomGift: null, lastGift: p.roomGift.gift };
  return p === player ? null : p;
}

/**
 * The make-up for players who were already on 1.10.0 (4.20, once, player.roomPatch1): Calendar
 * and Desk lamp bought before v15 are refunded (15 Mana each; oldOwned = the room items owned in
 * the v14 backup, none when there is no backup) and Calendar leaves the room. S700 shows the next
 * time Room opens when something was refunded. The wall items go in roomWallOut. Returns the new
 * player, or null when the patch was already done.
 */
export const PATCH1_REFUNDS = Object.freeze({ calendar: 15, 'desk-lamp': 15 });

export function roomPatch1(player, oldOwned = []) {
  if (!player || player.roomPatch1) return null;
  const owned = new Set(oldOwned || []);
  const m = Object.entries(PATCH1_REFUNDS).reduce((sum, [code, price]) => sum + (owned.has(code) ? price : 0), 0);
  const room = (player.equipped && player.equipped.room) || {};
  const ownedRoom = ((player.owned && player.owned.room) || []).filter((c) => c !== 'calendar');
  const next = {
    ...player,
    roomPatch1: true,
    owned: { ...(player.owned || {}), room: ownedRoom },
    equipped: { ...(player.equipped || {}), room },
  };
  return withRefund(next, player, m);
}

/** Mana back and S700 (4.20): not opened Room since the last refund, S700 adds them up; none for 0. */
function withRefund(next, player, m) {
  if (m <= 0) return next;
  return {
    ...next,
    mana: (player.mana || 0) + m,
    roomRefund: (player.roomNewLook ? player.roomRefund || 0 : 0) + m,
    roomNewLook: true,
  };
}

/**
 * No wall items since 1.10.1 (4.1, 4.20): Clock and Poster frame (1.10.0 only) are refunded at
 * 15 Mana each, the free None goes too and equipped.wall is deleted. It goes by what the player
 * still has, so it is done once, also for players who got roomPatch1 before the Wall left.
 * Returns the new player, or null when there is nothing to do.
 */
export const WALL_REFUNDS = Object.freeze({ clock: 15, 'poster-frame': 15 });
const WALL_CODES = ['none', 'calendar', ...Object.keys(WALL_REFUNDS)];

export function roomWallOut(player) {
  if (!player) return null;
  const ownedRoom = (player.owned && player.owned.room) || [];
  const room = (player.equipped && player.equipped.room) || {};
  if (!ownedRoom.some((c) => WALL_CODES.includes(c)) && !Object.prototype.hasOwnProperty.call(room, 'wall')) return null;
  const m = Object.entries(WALL_REFUNDS).reduce((sum, [code, price]) => sum + (ownedRoom.includes(code) ? price : 0), 0);
  const nextRoom = { ...room };
  delete nextRoom.wall;
  const next = {
    ...player,
    owned: { ...(player.owned || {}), room: ownedRoom.filter((c) => !WALL_CODES.includes(c)) },
    equipped: { ...(player.equipped || {}), room: nextRoom },
  };
  return withRefund(next, player, m);
}
