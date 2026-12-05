// Data v10 -> v11 (spec 4.14, 4.15): coach data. Nothing is lost; any error aborts the upgrade
// transaction so the old data stays as it was (S483 shows, the next open tries again).
//
// - Player: experiments, insightLog, dismissed (empty lists), stageLog (empty), coachDayCard
//   (blank); paperToday is kept when there is one (stage 18 already wrote it).
// - Settings: dayEndCard on.
// - Each practice record gets anchorId and dayType: dayType from its date, anchorId from the
//   talent's setting now (older anchor changes were never kept).
// - Week records lose oneThing (not turned into an experiment); wantedTo stays.

import { baseAnchor } from './model/anchors.js';
import { dayType, fromDateKey } from './time.js';

/** The v11 player (extra fields only; the rest is kept as it is). */
export function playerToV11(p) {
  if (!p) return p;
  return {
    ...p,
    experiments: p.experiments || [],
    insightLog: p.insightLog || [],
    dismissed: p.dismissed || [],
    stageLog: p.stageLog || {},
    paperToday: p.paperToday || null,
    coachDayCard: p.coachDayCard || null,
  };
}

/** A record with anchorId and dayType (spec 4.15), using the talents and anchors of now. */
export function recordToV11(r, talents, anchors) {
  if (!r || !r.date || (r.dayType && r.anchorId !== undefined)) return r;
  const type = dayType(fromDateKey(r.date));
  const t = talents.find((x) => x.id === r.talentId);
  const anchorId = t ? baseAnchor({ talents, anchors }, t, type) : null;
  return { ...r, dayType: type, anchorId };
}

/** A week record without oneThing. */
export function weekToV11(w) {
  if (!w || !Object.prototype.hasOwnProperty.call(w, 'oneThing')) return w;
  const out = { ...w };
  delete out.oneThing;
  return out;
}

/** The upgrade step: reads everything it needs inside the upgrade transaction. */
export function migrateV10toV11(db, tx) {
  const fail = (err) => {
    console.error('Migration to v11 failed', err);
    tx.abort();
  };
  const store = (name) => tx.objectStore(name);
  const all = (name, done) => {
    const req = store(name).getAll();
    req.onsuccess = () => {
      try {
        done(req.result || []);
      } catch (err) {
        fail(err);
      }
    };
  };
  const preq = store('player').get('me');
  preq.onsuccess = () => {
    try {
      if (preq.result) store('player').put(playerToV11(preq.result));
    } catch (err) {
      fail(err);
    }
  };
  const sreq = store('settings').get('main');
  sreq.onsuccess = () => {
    try {
      const s = sreq.result;
      if (s && s.dayEndCard === undefined) store('settings').put({ ...s, dayEndCard: true });
    } catch (err) {
      fail(err);
    }
  };
  all('talents', (talents) => all('anchors', (anchors) => all('sessions', (sessions) => {
    for (const r of sessions) {
      const next = recordToV11(r, talents, anchors);
      if (next !== r) store('sessions').put(next);
    }
  })));
  all('weeks', (weeks) => {
    for (const w of weeks) {
      const next = weekToV11(w);
      if (next !== w) store('weeks').put(next);
    }
  });
}
