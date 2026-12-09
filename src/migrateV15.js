// Data v14 -> v15 (spec 4.1, 4.20): the new room.
// - growables: the free first thing of each part, planted on the part's first formal practice day
//   (Sleep: the first on-time night; none: the upgrade day), its stage worked out from the records;
//   roomShown points at it; animSeen.growStage = the same stage (no grow animation, no S669).
// - equipped room: the new layout and items (old ones mapped as 4.20 lists); owned room items
//   that left or became free are refunded at their old price, once (S700 on the next Room).
// - shelf: the newest 6 placed keepsakes, oldest first; the other placed ones go back to All
//   keepsakes; keepsakes never placed still wait to be placed. Mana spent on placing is kept.
// - roomVisit, roomGift: none.
// Any error aborts the upgrade transaction so the old data stays as it was (S483, try again).

import { ROOM_DEFAULTS, GROW_DIMS, stageFor } from './data/room.js';
import { firstThings } from './model/room.js';
import { DAY_KINDS } from './model/records.js';
import { dateKey } from './time.js';

// Old room items that left or became free, and their old prices (4.20).
export const ROOM_REFUNDS = Object.freeze({
  'mountain-view': 25,
  workbench: 25,
  'floor-cushion': 20,
  'paper-lantern': 15,
  'round-rug': 15,
  'striped-rug': 15,
  'tatami-mat': 15,
  'small-cactus': 15,
  monstera: 15,
  bonsai: 15,
  calendar: 15, // left
  'desk-lamp': 15, // became free
});

// Old codes that stay owned under a new code.
const RENAMED = { 'city-view': 'city', 'sea-view': 'sea' };
const KEPT = ['city', 'sea', 'writing-desk', 'standing-desk', 'office-chair', 'armchair', 'floor-lamp', 'clock', 'poster-frame'];

const recDate = (r) => r.date || dateKey(new Date(r.at || r.endedAt || r.startedAt || 0));

/** The room in use, from the old one (4.20). */
export function equippedToV15(old = {}) {
  const pick = (code, map, fallback) => (Object.prototype.hasOwnProperty.call(map, code) ? map[code] : (code || fallback));
  return {
    ...ROOM_DEFAULTS,
    window: pick(old.window, {
      'small-window': 'mountain', 'mountain-view': 'mountain', 'city-view': 'city', 'sea-view': 'sea',
    }, 'mountain'),
    wall: 'none', // Calendar left; everyone starts with None
    desk: pick(old.desk, { workbench: 'folding-table' }, 'folding-table'),
    chair: pick(old.chair, { 'floor-cushion': 'stool' }, 'stool'),
    lamp: pick(old.lamp, { 'paper-lantern': 'desk-lamp', none: 'desk-lamp' }, 'desk-lamp'),
  };
}

/** The player in v15. records: { sessions, talents, nights }; today: 'YYYY-MM-DD'. */
export function playerToV15(p, { sessions = [], talents = [], nights = [] }, today) {
  // Things that grow: each part's formal days (Sleep: on-time nights).
  const dimOf = new Map(talents.map((t) => [t.id, t.dimension]));
  const days = Object.fromEntries(GROW_DIMS.map((d) => [d, new Set()]));
  for (const r of sessions) {
    const dim = dimOf.get(r.talentId);
    if (dim && days[dim] && DAY_KINDS.includes(r.kind)) days[dim].add(recDate(r));
  }
  for (const n of nights) if (n.onTime) days.sleep.add(n.night);
  const plantedAt = Object.fromEntries(GROW_DIMS.map((d) => [d, [...days[d]].sort()[0] || today]));
  const growables = firstThings(plantedAt).map((g) => ({ ...g, stage: stageFor([...days[g.dimension]].filter((x) => x >= g.plantedAt).length) }));
  const roomShown = Object.fromEntries(growables.map((g) => [g.dimension, g.id]));
  const growStage = Object.fromEntries(growables.map((g) => [g.id, g.stage]));

  // Furniture: owned items kept or refunded.
  const owned = (p.owned && p.owned.room) || [];
  let refund = 0;
  for (const code of new Set(owned)) refund += ROOM_REFUNDS[code] || 0;
  const keptCodes = [...new Set(owned.map((c) => RENAMED[c] || c))].filter((c) => KEPT.includes(c));
  const room = [...new Set([...Object.values(ROOM_DEFAULTS), ...keptCodes])];

  // Keepsakes: the newest 6 placed ones on the shelf, oldest first.
  const ks = p.keepsakes || [];
  const placed = ks.filter((k) => k.placed).sort((a, b) => (a.date === b.date ? (b.placedAt || 0) - (a.placedAt || 0) : (a.date < b.date ? 1 : -1)));
  const shelf = placed.slice(0, 6).reverse().map((k) => k.id);
  const keepsakes = ks.map((k) => {
    const rest = { ...k, waiting: !k.placed };
    delete rest.placed;
    delete rest.placedAt;
    return rest;
  });

  return {
    ...p,
    mana: (p.mana || 0) + refund,
    roomRefund: refund,
    roomNewLook: true, // S700 once, the next time Room opens
    owned: { ...(p.owned || {}), room },
    equipped: { ...(p.equipped || {}), room: equippedToV15((p.equipped && p.equipped.room) || {}) },
    growables,
    roomShown,
    shelf,
    keepsakes,
    roomVisit: null,
    roomGift: null,
    roomPatch1: true, // this upgrade already refunds Calendar and Desk lamp (4.20)
    animSeen: { ...(p.animSeen || {}), growStage },
  };
}

/** The upgrade step. */
export function migrateV14toV15(db, tx) {
  // Requests on the same transaction chain in order; only the transaction's own requests are used.
  const out = {};
  const players = tx.objectStore('player').getAll();
  players.onsuccess = () => {
    out.players = players.result;
    const s = tx.objectStore('sessions').getAll();
    s.onsuccess = () => {
      out.sessions = s.result;
      const t = tx.objectStore('talents').getAll();
      t.onsuccess = () => {
        out.talents = t.result;
        const nightsReq = db.objectStoreNames.contains('nights') ? tx.objectStore('nights').getAll() : null;
        const finish = (nights) => {
          try {
            const today = dateKey(new Date());
            for (const p of out.players) {
              tx.objectStore('player').put(playerToV15(p, { sessions: out.sessions, talents: out.talents, nights }, today));
            }
          } catch (err) {
            console.error('Migration to v15 failed', err);
            tx.abort();
          }
        };
        if (nightsReq) nightsReq.onsuccess = () => finish(nightsReq.result);
        else finish([]);
      };
    };
  };
}
