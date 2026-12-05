// Dares (spec 4.16, 7.19): decide now what you'll do if a hard moment comes up this week. At most
// 2 at a time; they stay until changed or deleted. A week is Sunday to Saturday: the first I did it
// of a dare in a week gives 20 Mana, later ones none. Not this time costs nothing. Dares count for
// nothing else (no ring, no practice day, no vault ticket, no talent), and work during a break too.
// player.dares: [{ id, when, will, why, part, createdAt, deletedAt }]
// player.dareLog: [{ dareId, date, at, result: 'faced' | 'notThisTime', mana }]

import { dateKey, sundayKey, fromDateKey } from '../time.js';

export const MAX_DARES = 2;
const MANA = 20;
const RATIO_MIN = 2; // {a} of {b} shows from 2 records on

const daresOf = (player) => (player && player.dares) || [];
const logOf = (player) => (player && player.dareLog) || [];

/** Dares not deleted, oldest first. */
export const activeDares = (player) => daresOf(player).filter((d) => !d.deletedAt)
  .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

export const dareById = (player, id) => daresOf(player).find((d) => d.id === id) || null;

export const canAddDare = (player) => activeDares(player).length < MAX_DARES;

/** The records of a dare, oldest first. */
export const recordsOf = (player, dareId) => logOf(player).filter((e) => e.dareId === dareId)
  .sort((a, b) => a.at - b.at);

/** Was the dare faced in the week (Sunday to Saturday) of now? */
export function facedThisWeek(player, dareId, now) {
  const wk = sundayKey(now);
  return recordsOf(player, dareId).some((e) => e.result === 'faced' && sundayKey(fromDateKey(e.date)) === wk);
}

/** { a, b }: faced of all its records; null under 2 records (7.19). */
export function ratioOf(player, dareId) {
  const list = recordsOf(player, dareId);
  if (list.length < RATIO_MIN) return null;
  return { a: list.filter((e) => e.result === 'faced').length, b: list.length };
}

/** Times faced in all, and the date of the first record. */
export function facedTotal(player, dareId) {
  const list = recordsOf(player, dareId);
  return { n: list.filter((e) => e.result === 'faced').length, since: list.length ? list[0].date : null };
}

/** The player with a new or changed dare. fields: { when, will, why, part }. */
export function saveDare(player, id, fields, now) {
  const list = daresOf(player).slice();
  const clean = {
    when: String(fields.when || '').trim(),
    will: String(fields.will || '').trim(),
    why: String(fields.why || '').trim() || null,
    part: fields.part || null,
  };
  const i = id ? list.findIndex((d) => d.id === id) : -1;
  if (i >= 0) list[i] = { ...list[i], ...clean };
  else {
    list.push({
      id: `d${now.getTime().toString(36)}${Math.floor(Math.random() * 1e4)}`, ...clean, createdAt: now.getTime(), deletedAt: null,
    });
  }
  return { ...player, dares: list };
}

/** The player with a dare deleted (kept for Copy data only, 4.16). */
export function deleteDare(player, id, now) {
  return { ...player, dares: daresOf(player).map((d) => (d.id === id ? { ...d, deletedAt: now.getTime() } : d)) };
}

/**
 * Log I did it ('faced') or Not this time. Returns { player, entry } where entry.mana is the Mana
 * given (20 on the first faced of the dare this week, else 0).
 */
export function logDare(player, dareId, result, now) {
  const mana = result === 'faced' && !facedThisWeek(player, dareId, now) ? MANA : 0;
  const entry = {
    dareId, date: dateKey(now), at: now.getTime(), result, mana,
  };
  return {
    player: { ...player, dareLog: [...logOf(player), entry], mana: (player.mana || 0) + mana },
    entry,
  };
}

/** Undo: the record goes, and its Mana with it. */
export function undoDare(player, entry) {
  return {
    ...player,
    dareLog: logOf(player).filter((e) => !(e.dareId === entry.dareId && e.at === entry.at)),
    mana: Math.max(0, (player.mana || 0) - (entry.mana || 0)),
  };
}

// ---- The coach (7.19): K15 a why helps, K16 the hard one ----

const CLEAR_GAP = 0.25;
const HINT_GAP = 0.15;

/** K15 and K16 findings in the 7.14 shape (no suggestion; K16 opens Edit dare). */
export function dareFindings(player) {
  const out = [];
  const dares = activeDares(player);
  const sides = { why: [], none: [] };
  for (const d of dares) for (const e of recordsOf(player, d.id)) sides[d.why ? 'why' : 'none'].push(e);
  const rate = (l) => l.filter((e) => e.result === 'faced').length / l.length;
  if (sides.why.length >= 4 && sides.none.length >= 4) {
    const p = rate(sides.why);
    const q = rate(sides.none);
    const gap = p - q;
    const strength = gap >= CLEAR_GAP ? 'clear' : (gap >= HINT_GAP ? 'hint' : null);
    if (strength) {
      out.push({
        key: 'K15',
        talentId: null,
        strength,
        gap,
        n: sides.why.length + sides.none.length,
        need: 0,
        vars: {
          a: sides.why.filter((e) => e.result === 'faced').length, b: sides.why.length,
          c: sides.none.filter((e) => e.result === 'faced').length, d: sides.none.length,
        },
        chart: { kind: 'bars', bars: [p, q] },
        main: `${Math.round(p * 100)}%`,
        compare: `${Math.round(q * 100)}%`,
        suggestion: null,
      });
    }
  }
  let hard = null;
  for (const d of dares) {
    const list = recordsOf(player, d.id);
    if (list.length < 5) continue;
    const r = rate(list);
    if (r <= 0.5 && (!hard || r < hard.r)) hard = { d, list, r };
  }
  if (hard) {
    const a = hard.list.filter((e) => e.result === 'faced').length;
    out.push({
      key: 'K16',
      talentId: null,
      dareId: hard.d.id,
      strength: hard.r <= 0.3 ? 'clear' : 'hint',
      gap: 1 - hard.r,
      n: hard.list.length,
      need: 0,
      vars: { when: hard.d.when, a, b: hard.list.length },
      chart: { kind: 'squares', rows: [hard.list.map((e) => e.result === 'faced')] },
      main: `${a}/${hard.list.length}`,
      compare: null,
      suggestion: null,
    });
  }
  return out;
}

export const DARE_MANA = MANA;
