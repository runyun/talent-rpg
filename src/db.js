// IndexedDB storage with versioned schema and step-by-step migrations.
//
// Conventions:
// - Times are stored as epoch milliseconds (numbers). Calendar dates are local 'YYYY-MM-DD' strings.
// - Stored values use codes (e.g. role: 'active', dimension: 'mental'); labels come from strings.js.
//
// Migrations:
// - MIGRATIONS[i] upgrades schema version i to i + 1. They run in order inside the single
//   IndexedDB upgrade transaction, so v1 -> v2 -> ... -> v7 can chain. v7 -> v8 runs as its own
//   upgrade after the older steps were committed (openDb), so it always reads v7 records;
//   v9 -> v10 likewise runs on its own after v9 was committed.
// - If any step throws or a request fails, the whole upgrade transaction aborts and IndexedDB
//   rolls back to the old version with the old data untouched. Never "drop and rebuild".
// - Before an upgrade, every store is copied to a backup database (talent-rpg-backup-v{old}).
// - A migration may only use the given `db` / `tx` (no other async work, or the transaction closes).

import { migrateV4toV5 } from './migrateV5.js';
import { migrateV5toV6, playerToV6 } from './migrateV6.js';
import { ROOM_DEFAULTS } from './data/room.js';
import { firstThings } from './model/room.js';
import {
  migrateV6toV7, playerToV7, talentToV7, slotToV7,
} from './migrateV7.js';
import { migrateV7toV8, defaultAnchors } from './migrateV8.js';
import { migrateV10toV11 } from './migrateV11.js';
import { migrateV11toV12 } from './migrateV12.js';
import { migrateV12toV13 } from './migrateV13.js';
import { migrateV13toV14 } from './migrateV14.js';
import { migrateV14toV15 } from './migrateV15.js';
import { migrateV9toV10 } from './migrateV10.js';
import { CONFIG } from './config.js';
import { dateKey } from './time.js';

export const DB_NAME = 'talent-rpg';

function createStores_v1(db) {
  db.createObjectStore('meta', { keyPath: 'key' });
  db.createObjectStore('player', { keyPath: 'id' });
  db.createObjectStore('settings', { keyPath: 'id' });

  const talents = db.createObjectStore('talents', { keyPath: 'id' });
  talents.createIndex('role', 'role');

  const attributes = db.createObjectStore('attributes', { keyPath: ['talentId', 'index'] });
  attributes.createIndex('talentId', 'talentId');

  const slots = db.createObjectStore('slots', { keyPath: 'id' });
  slots.createIndex('talentId', 'talentId');

  const sessions = db.createObjectStore('sessions', { keyPath: 'id' });
  sessions.createIndex('talentId', 'talentId');
  sessions.createIndex('startedAt', 'startedAt');

  const trials = db.createObjectStore('trials', { keyPath: 'id' });
  trials.createIndex('talentId', 'talentId');

  const media = db.createObjectStore('media', { keyPath: 'id' });
  media.createIndex('talentId', 'talentId');

  db.createObjectStore('weeks', { keyPath: 'weekStart' });

  db.createObjectStore('companionState', { keyPath: 'id' });
  const feed = db.createObjectStore('feed', { keyPath: 'id', autoIncrement: true });
  feed.createIndex('date', 'date');

  const tickets = db.createObjectStore('tickets', { keyPath: 'id', autoIncrement: true });
  tickets.createIndex('draw', 'draw');
  db.createObjectStore('draws', { keyPath: 'draw' });
  db.createObjectStore('vault', { keyPath: 'id' });

  const metrics = db.createObjectStore('metrics', { keyPath: 'id', autoIncrement: true });
  metrics.createIndex('type', 'type');
}

/**
 * Update every record of a store inside the upgrade transaction.
 * fn(record) returns the new record. Any error aborts the whole upgrade (full rollback).
 */
function updateAll(tx, storeName, fn) {
  const store = tx.objectStore(storeName);
  store.openCursor().onsuccess = (event) => {
    const cursor = event.target.result;
    if (!cursor) return;
    try {
      const next = fn(cursor.value);
      if (next !== cursor.value) cursor.update(next); // unchanged records are not written
      cursor.continue();
    } catch (err) {
      console.error('Migration failed', err);
      tx.abort();
    }
  };
}

// 1 -> 2 (stage 3): fields for trial cycles, plateau and the return card.
function migrate_v1_v2(db, tx) {
  updateAll(tx, 'talents', (t) => ({
    ...t,
    cycleStart: t.cycleStart || t.roleSince, // trial cycle counts from here (spec 7.1)
    retryPending: t.retryPending || false, // one retry allowed after a failed trial
    failStreak: t.failStreak || 0, // failed trials in a row (plateau trigger)
    baselineNeeded: t.baselineNeeded || false, // new trial piece needs a new baseline
  }));
  updateAll(tx, 'attributes', (a) => ({
    ...a,
    plateau: a.plateau || null, // { method: 5|6|7, start, end } while in the Plateau Dungeon
    plateauCount: a.plateauCount || 0, // rotates the method 5 -> 6 -> 7
    plateauEndedAt: a.plateauEndedAt || null,
    plateauEndShown: a.plateauEndShown || false,
  }));
  updateAll(tx, 'player', (p) => ({
    ...p,
    returnHandledFor: p.returnHandledFor || null, // lastPracticedAt the return card was handled for
    returnActive: p.returnActive || false,
    plateauCheckedWeek: p.plateauCheckedWeek || null,
  }));
}

// 2 -> 3 (stage 4): companions.
function migrate_v2_v3(db, tx) {
  updateAll(tx, 'attributes', (a) => ({
    ...a,
    breakthroughShown: a.breakthroughShown || false, // C4 congratulation given for the last plateau
  }));
  updateAll(tx, 'player', (p) => ({
    ...p,
    companionsGreeted: p.companionsGreeted || false, // C5 first meeting shown
  }));
  updateAll(tx, 'settings', (s) => ({
    ...s,
    companionsOn: s.companionsOn !== false,
  }));
}

/** MIGRATIONS[i]: (db, tx) => void, upgrades version i to i + 1. */
export const MIGRATIONS = [
  // 0 -> 1: first schema
  (db) => createStores_v1(db),
  // 1 -> 2: trial / plateau / return fields
  migrate_v1_v2,
  // 2 -> 3: companion fields
  migrate_v2_v3,
  // 3 -> 4: spec version 17 (data v4) was never shipped; nothing changes.
  () => {},
  // 4 -> 5: version 19 practice model (migrateV5.js)
  // When the same upgrade goes on, the v5 records are finished as v6 / v7 right away
  // (these writes run after the later steps' own reads; see migrateV6.js, migrateV7.js).
  (db, tx, ctx) => {
    const to = ctx ? ctx.to : 5;
    const finishPlayer = to >= 7 ? (p) => playerToV7(playerToV6(p)) : (to >= 6 ? playerToV6 : null);
    migrateV4toV5(db, tx, updateAll, Date.now(), finishPlayer, to >= 7 ? { talent: talentToV7, slot: slotToV7 } : {});
  },
  // 5 -> 6: version 20, badges retired, finish effects, room, stories (migrateV6.js)
  (db, tx, ctx) => migrateV5toV6(db, tx, ctx && ctx.to >= 7 ? playerToV7 : undefined),
  // 6 -> 7: version 21, practice days without times, Active / Dormant, Mon / Thu draws (migrateV7.js)
  (db, tx, ctx) => migrateV6toV7(db, tx, updateAll, Date.now(), ctx ? ctx.from : 6),
  // 7 -> 8: five parts of you, anchors, slots per part (migrateV8.js). Runs as its own upgrade.
  (db, tx) => migrateV7toV8(db, tx, Date.now()),
  // 8 -> 9: a store for the sleep records (spec 4.6), one per night. No data changes.
  (db) => db.createObjectStore('nights', { keyPath: 'night' }),
  // 9 -> 10: companions in five parts, batches, Take a break (migrateV10.js). Runs on its own.
  (db, tx) => migrateV9toV10(db, tx),
  // 10 -> 11: coach data, anchorId / dayType on records, no more one thing (migrateV11.js). On its own.
  (db, tx) => migrateV10toV11(db, tx),
  // 11 -> 12: Dares (migrateV12.js). On its own.
  (db, tx) => migrateV11toV12(db, tx),
  // 12 -> 13: Count talents: kind and count on each talent (migrateV13.js). On its own.
  (db, tx) => migrateV12toV13(db, tx),
  // 13 -> 14: companions take up a next talent: talentIndex, capSince, pastTalents (migrateV14.js). On its own.
  (db, tx) => migrateV13toV14(db, tx),
  // 14 -> 15: the new room: things that grow, layouts, shelf, visits (migrateV15.js). On its own.
  (db, tx) => migrateV14toV15(db, tx),
];

export const SCHEMA_VERSION = MIGRATIONS.length;
const V7 = 7; // upgrades from older data stop here first, then v7 -> v8 runs on its own
const V9 = 9; // and here, so v9 -> v10 always reads committed v9 records
const V10 = 10; // and here, so v10 -> v11 reads committed v10 records
const V11 = 11; // and here, so v11 -> v12 reads committed v11 records
const V12 = 12; // and here, so v12 -> v13 reads committed v12 records
const V13 = 13; // and here, so v13 -> v14 reads committed v13 records
const V14 = 14; // and here, so v14 -> v15 reads committed v14 records

/** The version of an existing database, or 0 when there is none (nothing is created). */
export function existingVersion(name) {
  return new Promise((resolve) => {
    let created = false;
    const req = indexedDB.open(name);
    req.onupgradeneeded = () => {
      // No database yet: cancel, so opening to look does not create one.
      created = true;
      req.transaction.abort();
    };
    req.onsuccess = () => {
      const db = req.result;
      const v = db.version;
      db.close();
      resolve(created ? 0 : v);
    };
    req.onerror = (e) => {
      if (e && e.preventDefault) e.preventDefault();
      resolve(0);
    };
    req.onblocked = () => resolve(0);
  });
}

export const backupName = (name, version) => `${name}-backup-v${version}`;

/**
 * Copy every store of the database (at its current version) into a backup database before an
 * upgrade (spec 4.13). The backup database has one store 'dump': { store, records, at }.
 * A later backup of the same version replaces the earlier one.
 */
export function backupDb(name, version) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, version);
    req.onerror = () => reject(req.error);
    req.onupgradeneeded = () => {
      req.transaction.abort();
    };
    req.onsuccess = () => {
      const src = req.result;
      const stores = [...src.objectStoreNames];
      const dump = [];
      const tx = src.transaction(stores, 'readonly');
      for (const store of stores) {
        tx.objectStore(store).getAll().onsuccess = (e) => dump.push({ store, records: e.target.result, at: Date.now() });
      }
      tx.onerror = () => { src.close(); reject(tx.error); };
      tx.oncomplete = () => {
        src.close();
        const out = indexedDB.open(backupName(name, version), 1);
        out.onupgradeneeded = () => out.result.createObjectStore('dump', { keyPath: 'store' });
        out.onerror = () => reject(out.error);
        out.onsuccess = () => {
          const bdb = out.result;
          const wtx = bdb.transaction('dump', 'readwrite');
          wtx.objectStore('dump').clear();
          for (const d of dump) wtx.objectStore('dump').put(d);
          wtx.oncomplete = () => { bdb.close(); resolve(dump.length); };
          wtx.onerror = () => { bdb.close(); reject(wtx.error); };
          wtx.onabort = () => { bdb.close(); reject(wtx.error || new Error('Backup aborted')); };
        };
      };
    };
  });
}

/**
 * The records of one store in the backup taken before upgrading from `version`, or null when
 * there is no such backup. Never creates a backup database.
 */
export function readBackup(store, version, name = DB_NAME) {
  return new Promise((resolve) => {
    let req;
    try {
      req = indexedDB.open(backupName(name, version));
    } catch (err) {
      resolve(null);
      return;
    }
    let created = false;
    req.onupgradeneeded = () => { created = true; req.transaction.abort(); };
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
    req.onsuccess = () => {
      const bdb = req.result;
      if (created || !bdb.objectStoreNames.contains('dump')) { bdb.close(); resolve(null); return; }
      const get = bdb.transaction('dump', 'readonly').objectStore('dump').get(store);
      get.onsuccess = () => { bdb.close(); resolve(get.result ? get.result.records : null); };
      get.onerror = () => { bdb.close(); resolve(null); };
    };
  });
}

/** Delete the backup databases (Reset all data). */
export async function deleteBackups(name = DB_NAME) {
  for (let v = 1; v < SCHEMA_VERSION; v += 1) {
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => {
      const req = indexedDB.deleteDatabase(backupName(name, v));
      req.onsuccess = resolve;
      req.onerror = resolve;
      req.onblocked = resolve;
    });
  }
}

/**
 * Open the database and run any pending migrations: back up first, then upgrade older data to
 * v7 (one transaction) and then to v8 (another). A failed step rolls back by itself and the error
 * is thrown; the data stays at the last version that finished, and the backup stays.
 * name / migrations / backup are parameters so tests can use a separate database.
 */
export async function openDb({ name = DB_NAME, migrations = MIGRATIONS, backup = true } = {}) {
  const target = migrations.length;
  const current = await existingVersion(name);
  if (backup && current > 0 && current < target) await backupDb(name, current);
  for (const stop of [V7, V9, V10, V11, V12, V13, V14]) {
    if (current > 0 && current < stop && target > stop) {
      const step = await openAt(name, migrations.slice(0, stop));
      step.close();
    }
  }
  return openAt(name, migrations);
}

function openAt(name, migrations) {
  const version = migrations.length;
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, version);
    let migrationError = null;
    let upgradingDb = null;

    req.onupgradeneeded = (event) => {
      const db = req.result;
      upgradingDb = db;
      const tx = req.transaction;
      const from = event.oldVersion;
      try {
        for (let v = from; v < version; v += 1) {
          migrations[v](db, tx, { from, to: version });
        }
        if (db.objectStoreNames.contains('meta')) {
          tx.objectStore('meta').put({ key: 'schemaVersion', value: version, migratedAt: Date.now() });
        }
      } catch (err) {
        // Abort the upgrade transaction: everything rolls back to the old version and data.
        migrationError = err;
        tx.abort();
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      // Another copy of the app wants a newer schema: let it upgrade.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = (event) => {
      if (event && event.preventDefault) event.preventDefault();
      // Close the connection from the failed upgrade so a later open is not blocked by it.
      try {
        if (upgradingDb) upgradingDb.close();
      } catch {
        // already closed
      }
      reject(migrationError || req.error || new Error('IndexedDB open failed'));
    };
    req.onblocked = () => reject(new Error('IndexedDB upgrade blocked'));
  });
}

// ---- Small promise helpers ----

function promisify(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function get(db, store, key) {
  return promisify(db.transaction(store).objectStore(store).get(key));
}

export function getAll(db, store, indexName, query) {
  const os = db.transaction(store).objectStore(store);
  const src = indexName ? os.index(indexName) : os;
  return promisify(src.getAll(query));
}

export function put(db, store, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const req = tx.objectStore(store).put(value);
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
  });
}

/** Run fn(tx) in one readwrite transaction over several stores; resolves when committed. */
export function transact(db, stores, fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite');
    let result;
    try {
      result = fn(tx);
    } catch (err) {
      tx.abort();
      reject(err);
      return;
    }
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
  });
}

/** Ask the browser to keep our data (spec section 2). Ignored where unsupported. */
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch {
    // ignore
  }
  return false;
}

// ---- Startup records ----

export const PLAYER_ID = 'me';
export const SETTINGS_ID = 'main';

function newRoom(today) {
  const growables = firstThings(Object.fromEntries(['sleep', 'physical', 'mental', 'social', 'spiritual'].map((d) => [d, today])));
  return {
    growables,
    roomShown: Object.fromEntries(growables.map((g) => [g.dimension, g.id])),
    shelf: [],
    roomVisit: null,
    roomGift: null,
    roomPatch1: true,
  };
}

export function defaultPlayer(now) {
  const slots = {};
  for (const d of CONFIG.practiceDimensions) slots[d] = CONFIG.talentSlots.start;
  return {
    id: PLAYER_ID,
    schema: 8,
    firstOpenedAt: now,
    lastOpenedAt: now,
    lastPracticedAt: null,
    mana: 0,
    vaultUnlocked: false,
    jackpotPayout: { remaining: 0, lastPaidDate: null },
    pendingJackpotScreen: [],
    owned: {
      themes: ['mono'], keepsakes: [], finishEffects: ['check'],
      room: Object.values(ROOM_DEFAULTS), stories: [],
    },
    equipped: {
      theme: 'mono', finishEffect: 'check', room: { ...ROOM_DEFAULTS },
    },
    // The room (spec 5.14, 4.1): the free first thing of each part, planted on the first day.
    ...newRoom(dateKey(new Date(now))),
    slots,
    dimFirstLv: {},
    dimBestLv: {},
    titles: [],
    titleInUse: null,
    sleepTarget: null,
    sleepTargetChanges: [],
    restDays: [],
    weekStartShown: null,
    periodShown: {},
    keepsakes: [],
    onboardingDone: false,
    seenExplanations: [],
    disclosure: {},
    companionsGreeted: false,
    breaks: [], // Take a break (spec 6.25)
    companionOrder: null, // set at the first meeting (spec 7.9.1)
    joinEvents: 0,
    allJoinedAt: null,
    sleepTogetherWeek: null,
    experiments: [], // coach data (spec 4.14)
    insightLog: [],
    dismissed: [],
    stageLog: {},
    paperToday: null,
    coachDayCard: null,
    dares: [], // Dares (spec 4.16)
    dareLog: [],
  };
}

export function defaultSettings() {
  return {
    id: SETTINGS_ID, companionsOn: true, vaultOn: true, luckyNumbers: null, finishAutoClose: false, autoCloseOffDefault: true, dayEndCard: true,
  };
}

/** Create player/settings on first open, update lastOpenedAt otherwise. Returns { player, settings }. */
export async function touchOpen(db, now = Date.now()) {
  let player = await get(db, 'player', PLAYER_ID);
  let settings = await get(db, 'settings', SETTINGS_ID);
  const fresh = !player;
  await transact(db, ['player', 'settings', 'anchors'], (tx) => {
    player = player ? { ...player, lastOpenedAt: now } : defaultPlayer(now);
    tx.objectStore('player').put(player);
    // A first open (also after Reset all data): the five default anchors (spec 4.4).
    if (fresh) for (const a of defaultAnchors()) tx.objectStore('anchors').put(a);
    if (!settings) {
      settings = defaultSettings();
      tx.objectStore('settings').put(settings);
    }
  });
  return { player, settings };
}
