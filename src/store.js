// In-memory app state loaded from IndexedDB, plus write-through save helpers.
// The data set is small (a few talents, anchors and records), so everything is kept in memory.

import { roomOnPractice, grownUp, ROOM_KEPT_ON_UNDO } from './model/room.js';
import {
  getAll, get, put, transact, PLAYER_ID, deleteBackups,
} from './db.js';
import { dateKey } from './time.js';
import { recordAt } from './model/records.js';
import { setDrawSchedule } from './model/vault.js';
import { closeOrphans } from './model/experiments.js';

export const state = {
  db: null,
  player: null,
  settings: null,
  talents: [],
  anchors: [], // anchors of the day (spec 4.4)
  sessions: [], // practice records (spec 4.5), oldest first
  nights: new Map(), // sleep records (spec 4.6): night date key -> record
  weeks: new Map(), // weekStart -> week record
  trials: [], // trial records from before data v5 (read only, spec 4.6)
  media: [], // recordings from before data v5 (play or delete only, spec 4.8)
  world: null, // companions: { global, companions: [30 states] }
  feed: [], // feed items of the last days
  vault: null, // { id: 'state', startDraw, lastDraw, carry, ticketedThrough }
  tickets: [],
  draws: [],
  logbooks: [], // read only, for Copy data (spec 4.9)
  legacy: null, // meta 'legacy': stress scores from before v8 (Copy data)
  openMetricId: null,
  openedAt: 0,
};

export async function loadState(db) {
  state.db = db;
  const [player, settings, talents, anchors, sessions, weeks, trials, media] = await Promise.all([
    get(db, 'player', PLAYER_ID),
    get(db, 'settings', 'main'),
    getAll(db, 'talents'),
    getAll(db, 'anchors'),
    getAll(db, 'sessions'),
    getAll(db, 'weeks'),
    getAll(db, 'trials'),
    getAll(db, 'media'),
  ]);
  state.player = player;
  state.settings = settings;
  state.talents = talents.sort((a, b) => a.createdAt - b.createdAt);
  state.anchors = anchors;
  state.sessions = sessions.sort((a, b) => recordAt(a) - recordAt(b));
  state.weeks = new Map(weeks.map((w) => [w.weekStart, w]));
  state.trials = trials.sort((a, b) => (a.at || 0) - (b.at || 0));
  state.media = media.sort((a, b) => a.createdAt - b.createdAt);
  await loadWorld();
  const [vaultRecs, tickets, draws] = await Promise.all([getAll(db, 'vault'), getAll(db, 'tickets'), getAll(db, 'draws')]);
  state.vault = vaultRecs.find((r) => r.id === 'state') || null;
  setDrawSchedule(state.vault && state.vault.schedule);
  state.tickets = tickets;
  state.draws = draws.sort((a, b) => a.draw - b.draw);
  state.logbooks = db.objectStoreNames.contains('logbooks') ? (await getAll(db, 'logbooks')).sort((a, b) => a.createdAt - b.createdAt) : [];
  state.legacy = (await get(db, 'meta', 'legacy')) || null;
  const nights = db.objectStoreNames.contains('nights') ? await getAll(db, 'nights') : [];
  state.nights = new Map(nights.map((n) => [n.night, n]));
}

export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function talentById(id) {
  return state.talents.find((t) => t.id === id);
}

export function recordsOf(talentId) {
  return state.sessions.filter((s) => s.talentId === talentId);
}

// ---- Writes ----

function replaceIn(list, item, key = 'id') {
  const i = list.findIndex((x) => x[key] === item[key]);
  if (i === -1) list.push(item);
  else list[i] = item;
}

export async function savePlayer(player) {
  await put(state.db, 'player', player);
  state.player = player;
}

export async function saveTalent(talent) {
  await put(state.db, 'talents', talent);
  replaceIn(state.talents, talent);
}

export async function saveWeek(week) {
  await put(state.db, 'weeks', week);
  state.weeks.set(week.weekStart, week);
}

/** A week record (spec 4.7): weekStart is the Sunday that starts it. */
export function weekRecord(wk) {
  return state.weeks.get(wk) || {
    weekStart: wk, experimentId: null, wantedTo: null, restUsed: [], schema: 8,
  };
}

/** Add a talent, with a new anchor made on page 6 when there is one, in one transaction. */
export async function addTalent(talent, anchors = []) {
  await transact(state.db, ['talents', 'anchors'], (tx) => {
    tx.objectStore('talents').put(talent);
    for (const a of anchors) tx.objectStore('anchors').put(a);
  });
  state.talents.push(talent);
  for (const a of anchors) replaceIn(state.anchors, a);
}

/** Save anchors (new, renamed or reordered) and talents together. */
export async function saveAnchors(anchors, talents = []) {
  await transact(state.db, ['anchors', 'talents'], (tx) => {
    for (const a of anchors) tx.objectStore('anchors').put(a);
    for (const t of talents) tx.objectStore('talents').put(t);
  });
  for (const a of anchors) replaceIn(state.anchors, a);
  for (const t of talents) replaceIn(state.talents, t);
}

/** Delete an anchor; talents that used it (changed by the caller) are saved with it. */
export async function deleteAnchor(anchorId, talents = []) {
  await transact(state.db, ['anchors', 'talents'], (tx) => {
    tx.objectStore('anchors').delete(anchorId);
    for (const t of talents) tx.objectStore('talents').put(t);
  });
  state.anchors = state.anchors.filter((a) => a.id !== anchorId);
  for (const t of talents) replaceIn(state.talents, t);
}

/**
 * Delete a talent and everything that belongs to it (records, trials, recordings, keepsakes).
 * Logbooks stay as they are (spec 4.9). Talents that came right after it are changed by the
 * caller (relinked) and saved in the same transaction.
 */
export async function deleteTalent(talentId, relinked = []) {
  const byTalent = ['sessions', 'trials', 'media', 'attributes'];
  const keys = {};
  for (const store of byTalent) {
    // eslint-disable-next-line no-await-in-loop
    keys[store] = (await getAll(state.db, store, 'talentId', talentId)).map((r) => (store === 'attributes' ? [r.talentId, r.index] : r.id));
  }
  const p = state.player;
  const gone = new Set((p.keepsakes || []).filter((k) => k.talentId === talentId).map((k) => k.id));
  const p1 = {
    ...p,
    keepsakes: (p.keepsakes || []).filter((k) => !gone.has(k.id)),
    shelf: (p.shelf || []).filter((id) => !gone.has(id)), // its keepsakes leave the shelf (5.14)
    owned: { ...p.owned, keepsakes: ((p.owned && p.owned.keepsakes) || []).filter((id) => !gone.has(id)) },
  };
  // Its running experiment ends without a result (6.22).
  const player = closeOrphans(p1, state.talents.filter((t) => t.id !== talentId)) || p1;
  const stores = ['talents', 'player', ...byTalent];
  await transact(state.db, stores, (tx) => {
    tx.objectStore('talents').delete(talentId);
    for (const store of byTalent) for (const k of keys[store]) tx.objectStore(store).delete(k);
    tx.objectStore('player').put(player);
    for (const t of relinked) tx.objectStore('talents').put(t);
  });
  state.player = player;
  state.talents = state.talents.filter((t) => t.id !== talentId);
  for (const t of relinked) replaceIn(state.talents, t);
  state.sessions = state.sessions.filter((s) => s.talentId !== talentId);
  state.trials = state.trials.filter((t) => t.talentId !== talentId);
  state.media = state.media.filter((m) => m.talentId !== talentId);
}

/** Save changed talents and the player together. */
export async function applyUpdates({ talents = [], player: given = null }) {
  if (!talents.length && !given) return;
  // A talent that became Dormant (not by its experiment) or Mastered ends its experiment (6.22).
  const after = state.talents.map((t) => talents.find((x) => x.id === t.id) || t);
  const player = closeOrphans(given || state.player, after) || given;
  await transact(state.db, ['talents', 'player'], (tx) => {
    for (const t of talents) tx.objectStore('talents').put(t);
    if (player) tx.objectStore('player').put(player);
  });
  for (const t of talents) replaceIn(state.talents, t);
  if (player) state.player = player;
}

// ---- Practice records and Undo (spec 5.3.2) ----

/**
 * Commit a finished practice with all its effects in one transaction.
 * Returns an undo snapshot: everything needed to put the data back as it was.
 */
export async function commitRecord({
  record, talent, player: given, week, tickets = [], revealed = [], feedItems = [], companions = [],
}) {
  // The room grows and today's visit is decided at the first formal practice (5.14, 7.20).
  const player = roomOnPractice({ ...state, talents: talent ? state.talents.map((t) => (t.id === talent.id ? talent : t)) : state.talents },
    given, record, { companionsOn: !state.settings || state.settings.companionsOn !== false });
  const snapshot = {
    recordId: record.id,
    talent: talent ? structuredClone(talentById(talent.id)) : null,
    player: structuredClone(state.player),
    week: week && state.weeks.has(week.weekStart) ? structuredClone(state.weeks.get(week.weekStart)) : null,
    weekStart: week ? week.weekStart : null,
    draws: revealed.map((d) => structuredClone(state.draws.find((x) => x.draw === d.draw))).filter(Boolean),
    ticketIds: [],
    feedIds: [],
    companions: companions.map((c) => structuredClone(state.world.companions[c.id - 1])),
  };
  await transact(state.db, ['sessions', 'talents', 'player', 'weeks', 'tickets', 'draws', 'feed', 'companionState'], (tx) => {
    for (const c of companions) tx.objectStore('companionState').put(c);
    tx.objectStore('sessions').put(record);
    if (talent) tx.objectStore('talents').put(talent);
    tx.objectStore('player').put(player);
    if (week) tx.objectStore('weeks').put(week);
    for (const t of tickets) {
      const req = tx.objectStore('tickets').add(t);
      req.onsuccess = () => snapshot.ticketIds.push(req.result);
    }
    for (const d of revealed) tx.objectStore('draws').put(d);
    for (const f of feedItems) {
      const req = tx.objectStore('feed').add(f);
      req.onsuccess = () => { snapshot.feedIds.push(req.result); };
    }
  });
  tickets.forEach((t, i) => state.tickets.push({ ...t, id: snapshot.ticketIds[i] }));
  for (const d of revealed) replaceIn(state.draws, d, 'draw');
  state.sessions.push(record);
  if (talent) replaceIn(state.talents, talent);
  state.player = player;
  if (week) state.weeks.set(week.weekStart, week);
  feedItems.forEach((f, i) => state.feed.push({ ...f, id: snapshot.feedIds[i] }));
  for (const c of companions) state.world.companions[c.id - 1] = c;
  return snapshot;
}

/** Undo a committed practice: everything goes back; revealed draws become unrevealed again. */
export async function undoRecord(given) {
  // Things that grew stay grown and a visit is not taken back (5.14, 7.20).
  const keep = Object.fromEntries(ROOM_KEPT_ON_UNDO.map((k) => [k, state.player[k]]));
  const snapshot = { ...given, player: { ...given.player, ...keep } };
  await transact(state.db, ['sessions', 'talents', 'player', 'weeks', 'tickets', 'draws', 'feed', 'companionState'], (tx) => {
    for (const c of snapshot.companions) tx.objectStore('companionState').put(c);
    tx.objectStore('sessions').delete(snapshot.recordId);
    if (snapshot.talent) tx.objectStore('talents').put(snapshot.talent);
    tx.objectStore('player').put(snapshot.player);
    if (snapshot.week) tx.objectStore('weeks').put(snapshot.week);
    else if (snapshot.weekStart) tx.objectStore('weeks').delete(snapshot.weekStart);
    for (const id of snapshot.ticketIds) tx.objectStore('tickets').delete(id);
    for (const d of snapshot.draws) tx.objectStore('draws').put(d);
    for (const fid of snapshot.feedIds) tx.objectStore('feed').delete(fid);
  });
  state.sessions = state.sessions.filter((s) => s.id !== snapshot.recordId);
  if (snapshot.talent) replaceIn(state.talents, snapshot.talent);
  state.player = snapshot.player;
  if (snapshot.week) state.weeks.set(snapshot.weekStart, snapshot.week);
  else if (snapshot.weekStart) state.weeks.delete(snapshot.weekStart);
  const dropped = new Set(snapshot.ticketIds);
  state.tickets = state.tickets.filter((t) => !dropped.has(t.id));
  for (const d of snapshot.draws) replaceIn(state.draws, d, 'draw');
  for (const c of snapshot.companions) state.world.companions[c.id - 1] = c;
  const feedGone = new Set(snapshot.feedIds);
  state.feed = state.feed.filter((x) => !feedGone.has(x.id));
}

// ---- Sleep (spec 4.6, 6.20) ----

/**
 * Save a night (new or changed) with the player and, when the sleep ring first reached a Lv,
 * the companions who joined and the feed items, in one transaction.
 */
export async function saveNight({
  night, player: given, companions = [], feedItems = [],
}) {
  // An on-time night grows the Sleep thing (5.14).
  const nights = new Map(state.nights);
  nights.set(night.night, night);
  const grown = grownUp({ ...state, nights }, given);
  const player = grown ? { ...given, growables: grown } : given;
  await transact(state.db, ['nights', 'player', 'feed', 'companionState'], (tx) => {
    tx.objectStore('nights').put(night);
    tx.objectStore('player').put(player);
    for (const c of companions) tx.objectStore('companionState').put(c);
    for (const f of feedItems) tx.objectStore('feed').add(f);
  });
  state.nights.set(night.night, night);
  state.player = player;
  for (const c of companions) state.world.companions[c.id - 1] = c;
  if (feedItems.length) await loadFeed();
}

/** Save the player with draws revealed outside a practice (a jackpot, revealed at the next open, spec 7.8). */
export async function saveRevealedDraws(player, draws) {
  await transact(state.db, ['player', 'draws'], (tx) => {
    tx.objectStore('player').put(player);
    for (const d of draws) tx.objectStore('draws').put(d);
  });
  state.player = player;
  for (const d of draws) replaceIn(state.draws, d, 'draw');
}

/** Save the player with feed items of your own (titles earned outside a practice, spec 7.12). */
export async function savePlayerFeed(player, feedItems = []) {
  await transact(state.db, ['player', 'feed'], (tx) => {
    tx.objectStore('player').put(player);
    for (const f of feedItems) tx.objectStore('feed').add(f);
  });
  state.player = player;
  if (feedItems.length) await loadFeed();
}

// ---- Monthly reviews (spec 4.8): saved in the meta store as review:{kind}:{period} ----

export async function loadReviews() {
  try {
    const all = await getAll(state.db, 'meta');
    return all.filter((m) => String(m.key).startsWith('review:')).sort((a, b) => (a.savedAt || 0) - (b.savedAt || 0));
  } catch {
    return [];
  }
}

export async function saveReview(review) {
  await put(state.db, 'meta', review);
}

export async function getReview(key) {
  try {
    return (await get(state.db, 'meta', key)) || null;
  } catch {
    return null;
  }
}

// ---- Delete one practice from History (spec 5.15) ----

/**
 * Delete a practice record. Mana, tickets, targets, ranks, keepsakes, titles, companions and
 * lastPracticedAt stay (spec 5.15).
 */
export async function deleteRecord(recordId) {
  if (!state.sessions.some((r) => r.id === recordId)) return;
  await transact(state.db, ['sessions'], (tx) => tx.objectStore('sessions').delete(recordId));
  state.sessions = state.sessions.filter((r) => r.id !== recordId);
}

// ---- Old recordings (spec 4.8) ----

export async function deleteMedia(id) {
  await transact(state.db, ['media'], (tx) => tx.objectStore('media').delete(id));
  state.media = state.media.filter((m) => m.id !== id);
}

// ---- Companions ----

const FEED_DAYS = 15; // today + 14 days (profile Recent, spec 5.9)

export async function loadWorld() {
  const records = await getAll(state.db, 'companionState');
  const global = records.find((r) => r.id === 'global');
  state.world = global
    ? { global, companions: records.filter((r) => r.id !== 'global').sort((a, b) => a.id - b.id) }
    : null;
  await loadFeed();
}

export async function loadFeed() {
  const from = new Date();
  from.setDate(from.getDate() - FEED_DAYS);
  state.feed = await getAll(state.db, 'feed', 'date', IDBKeyRange.lowerBound(dateKey(from)));
}

/** Save the simulated world and the new feed items in one transaction. */
export async function saveWorld(world, items) {
  await transact(state.db, ['companionState', 'feed'], (tx) => {
    const cs = tx.objectStore('companionState');
    cs.put(world.global);
    for (const c of world.companions) cs.put(c);
    const feed = tx.objectStore('feed');
    for (const it of items) feed.add(it);
  });
  state.world = world;
  await loadFeed();
}

/** All companion practice items since a date (for vault tickets; the in-memory feed only keeps 8 days). */
export async function practicesSince(dateKeyExclusive) {
  const items = await getAll(state.db, 'feed', 'date', IDBKeyRange.lowerBound(dateKeyExclusive, true));
  return items.filter((x) => x.type === 'practice');
}

/** Save the vault catch-up: new companion tickets, computed draws, vault state, feed items. */
export async function saveVaultCatchUp({
  vault, newTickets, draws, feedItems,
}) {
  const ids = [];
  await transact(state.db, ['vault', 'tickets', 'draws', 'feed'], (tx) => {
    tx.objectStore('vault').put(vault);
    for (const t of newTickets) {
      const req = tx.objectStore('tickets').add(t);
      req.onsuccess = () => ids.push(req.result);
    }
    for (const d of draws) tx.objectStore('draws').put(d);
    for (const f of feedItems) tx.objectStore('feed').add(f);
  });
  newTickets.forEach((t, i) => state.tickets.push({ ...t, id: ids[i] }));
  state.draws.push(...draws);
  state.vault = vault;
  setDrawSchedule(vault.schedule);
  if (feedItems.length) await loadFeed();
}

export async function saveSettings(settings) {
  await put(state.db, 'settings', settings);
  state.settings = settings;
}

// ---- Reset all data (spec 5.10.1) ----

/**
 * Delete every record in one transaction (all or nothing). The schema version stays, so the
 * next start is a first open. Throws when it did not finish; then nothing was deleted.
 */
export async function resetAllData() {
  const db = state.db;
  const stores = [...db.objectStoreNames];
  await transact(db, stores, (tx) => {
    for (const name of stores) tx.objectStore(name).clear();
    if (stores.includes('meta')) tx.objectStore('meta').put({ key: 'schemaVersion', value: db.version, migratedAt: Date.now() });
  });
  await deleteBackups(); // the backups made before updates are app data too
}

// ---- Validation metrics (spec 4.12) ----

/** All validation metrics (Check-up, Copy data). */
export async function loadMetrics() {
  try {
    return await getAll(state.db, 'metrics');
  } catch {
    return [];
  }
}

export async function addMetric(record) {
  try {
    return await put(state.db, 'metrics', record);
  } catch {
    return null;
  }
}

export async function updateOpenMetric(patch) {
  if (!state.openMetricId) return;
  try {
    const rec = await get(state.db, 'metrics', state.openMetricId);
    if (rec) await put(state.db, 'metrics', { ...rec, ...patch });
  } catch {
    // metrics must never break the app
  }
}
