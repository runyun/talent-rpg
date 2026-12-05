// Data v9 -> v10 (spec 4.13): companions in five parts, joining in batches, Take a break.
// Same rules as before: nothing is lost, and any error aborts the upgrade transaction so the old
// data stays as it was. db.js runs this step on its own (after older steps were committed).
//
// - Player: breaks (empty), companionOrder, joinEvents, allJoinedAt, sleepTogetherWeek.
// - Each companion: metAt, rankAtJoin, togetherCount (from 0, not counted back), the feed
//   thresholds already shown (togetherShown, grewShown) and firstPracticeAt.
// - Companions who joined stay (joinedAt kept); their part and talent come from the new data.
// - companionOrder: the joined ones by joinedAt first, then the rest in the old seeded order.
// - joinEvents: the number of part + Lv pairs already in dimFirstLv.
// - Fields of stages 18 and 19 are not touched here: they get their defaults when read.

import { CONFIG } from './config.js';
import { COMPANIONS } from './data/companions.js';
import { legacyJoinOrder } from './model/companionSim.js';
import { dateKey } from './time.js';

const GROW_RANKS = ['B', 'A', 'S'];

/**
 * The rank on the day a companion joined, from his rank log: the last rank-up on or before that
 * day; else the rank before the first rank-up after it; else his rank now.
 */
export function rankAtJoinOf(s) {
  const ranks = CONFIG.ranks;
  const log = (s.rankLog || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
  const before = log.filter((r) => r.date <= s.joinedAt);
  const after = log.filter((r) => r.date > s.joinedAt);
  if (after.length) return ranks[Math.max(0, ranks.indexOf(after[0].rank) - 1)];
  if (before.length) return before[before.length - 1].rank;
  return s.rank;
}

/** How you met (4.13): `first` on the first-open day, else the first part + Lv reached that day. */
export function metAtOf(joinedAt, startDay, dimFirstLv) {
  if (joinedAt === startDay) return 'first';
  for (const dim of CONFIG.dimensions) {
    const lvs = (dimFirstLv && dimFirstLv[dim]) || {};
    const hit = Object.keys(lvs).map(Number).sort((a, b) => a - b).find((lv) => lvs[lv] === joinedAt);
    if (hit) return { dimension: dim, lv: hit };
  }
  return null;
}

/** The v10 player and companion records from the v9 ones. */
export function toV10(player, records) {
  const global = records.find((r) => r.id === 'global') || null;
  const states = records.filter((r) => r.id !== 'global').sort((a, b) => a.id - b.id);
  const p = player ? { ...player } : null;
  const startDay = (global && global.startDay) || (p && p.firstOpenedAt ? dateKey(new Date(p.firstOpenedAt)) : null);
  const legacy = startDay ? legacyJoinOrder(startDay) : COMPANIONS.map((c) => c.id);
  // Worlds from before batches (no joinedAt at all): the first 3 joined on the first-open day.
  if (states.length && states.every((s) => s.joinedAt === undefined)) {
    const first = legacy.slice(0, CONFIG.companions.joinFirst);
    for (const s of states) s.joinedAt = first.includes(s.id) ? startDay : null;
  }
  const out = states.map((s0) => {
    const s = { ...s0 };
    if (s.joinedAt === undefined) s.joinedAt = null;
    if (!s.rankLog) s.rankLog = [];
    s.metAt = s.joinedAt ? metAtOf(s.joinedAt, startDay, p && p.dimFirstLv) : null;
    s.rankAtJoin = s.joinedAt ? rankAtJoinOf(s) : null;
    s.togetherCount = 0;
    s.togetherShown = 0;
    const ranks = CONFIG.ranks;
    // Ranks he already has are not announced again (7.10.3 "once each").
    s.grewShown = s.joinedAt ? GROW_RANKS.filter((r) => ranks.indexOf(r) <= ranks.indexOf(s.rank)) : [];
    s.firstPracticeAt = s.joinedAt || null;
    return s;
  });
  if (global) out.push({ ...global, togetherThrough: global.togetherThrough || null });
  if (p) {
    const joined = states.filter((s) => s.joinedAt)
      .sort((a, b) => (a.joinedAt === b.joinedAt ? legacy.indexOf(a.id) - legacy.indexOf(b.id) : (a.joinedAt < b.joinedAt ? -1 : 1)))
      .map((s) => s.id);
    const order = [...joined, ...legacy.filter((id) => !joined.includes(id))];
    let events = 0;
    for (const dim of CONFIG.dimensions) events += Object.keys((p.dimFirstLv && p.dimFirstLv[dim]) || {}).length;
    const all = states.length === COMPANIONS.length && states.every((s) => s.joinedAt);
    Object.assign(p, {
      breaks: p.breaks || [],
      companionOrder: states.length ? order : null,
      joinEvents: events,
      allJoinedAt: all ? states.map((s) => s.joinedAt).sort().pop() : null,
      allHereShown: all ? true : (p.allHereShown || false),
      sleepTogetherWeek: null,
    });
  }
  return { player: p, records: out };
}

/** The upgrade step: reads the player and the companion states inside the upgrade transaction. */
export function migrateV9toV10(db, tx) {
  const ps = tx.objectStore('player');
  const cs = tx.objectStore('companionState');
  const fail = (err) => {
    console.error('Migration to v10 failed', err);
    tx.abort();
  };
  const preq = ps.get('me');
  preq.onsuccess = () => {
    const creq = cs.getAll();
    creq.onsuccess = () => {
      try {
        const out = toV10(preq.result || null, creq.result || []);
        if (out.player) ps.put(out.player);
        for (const r of out.records) cs.put(r);
      } catch (err) {
        fail(err);
      }
    };
  };
}
