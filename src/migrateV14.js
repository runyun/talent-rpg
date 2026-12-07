// Data v13 -> v14 (spec 4.10, 4.19): each companion gets talentIndex 0 and no past talents; one who
// is already at his highest rank (7.9 item 5) gets capSince = the date of the rank-up to it, or his
// joinedAt without one; the others none. Rank-up records get talentIndex 0. Any error aborts the
// upgrade transaction so the old data stays as it was (S483 shows, the next open tries again).

import { COMPANIONS } from './data/companions.js';
import { atCap } from './model/companionSim.js';

/** A companion state in v14. */
export function companionToV14(s) {
  if (!s || s.id === 'global') return s;
  const c = COMPANIONS[s.id - 1];
  const rankLog = (s.rankLog || []).map((r) => ({ ...r, talentIndex: r.talentIndex || 0 }));
  let capSince = null;
  if (s.joinedAt && c && atCap(c, s.rank)) {
    const hits = rankLog.filter((r) => r.rank === s.rank);
    capSince = hits.length ? hits[hits.length - 1].date : s.joinedAt;
  }
  return {
    ...s, rankLog, talentIndex: 0, pastTalents: [], capSince, nextFrom: null,
  };
}

/** The upgrade step. */
export function migrateV13toV14(db, tx) {
  const store = tx.objectStore('companionState');
  const req = store.getAll();
  req.onsuccess = () => {
    try {
      for (const s of req.result) store.put(companionToV14(s));
    } catch (err) {
      console.error('Migration to v14 failed', err);
      tx.abort();
    }
  };
}
