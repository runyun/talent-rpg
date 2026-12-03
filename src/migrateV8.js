// Data v7 -> v8 (spec 4.13, the five parts of you). Same rules as before: nothing is lost, and
// any error aborts the upgrade transaction so the old data stays as it was. db.js runs this step
// on its own (after any older steps were committed), so it always reads v7 records.
//
// 1. Talents: dimension is blank until the user picks one after the update (S479); roles stay;
//    practice days become anchors (the most common anchor of the weekday days and of the weekend
//    days; Off when a talent had no day of that kind; no anchor without any day); rank values
//    stay; shortName and checkpointOffered go.
// 2-3. Slots per part and ring Lv need the dimensions, so they are set when the parts are picked
//    (see finishDimensions in model/dims.js): no Mana, no companions, no congratulations.
// 4. Bedtime: asked right after the parts are picked.
// 5. Removed: EXP, weekly wins, practice days, the single slot count, Gate, the free logbook,
//    week planning and stress scores (the scores are kept in meta 'legacy' for Copy data),
//    slots and their instances, and the record fields of slots, Gate, EXP and critical hits.
// 6. Legendary titles become titles with the date of their jackpot; the one in use stays in use.
// 7. Retired themes (Message, Folder, Dial, Stack) return 30 Mana each; in use -> Mono.
// 8. The jackpot still to pay moves to jackpotPayout.remaining.
// 9. Logbooks stay as data without screens.
// 10. Companions stay.
// 11. No week start screen on the first open after the update (weekStartShown = this Sunday).

import { raw } from './text.js';
import { addDays, dateKey, fromDateKey, sundayKey } from './time.js';

export const RETIRED_THEMES = ['message', 'folder', 'dial', 'stack'];
export const RETIRED_THEME_REFUND = 30;

/** Legendary title names (before v8) -> title ids (spec 4.13 item 6). */
export const LEGENDARY_TITLE_IDS = Object.freeze({
  'Before Dawn': 'TI32',
  'The Lamp That Stays Lit': 'TI27',
  'The Thousandth Time': 'TI19',
  'Quiet Strength': 'TI01',
  'The One Who Finished': 'TI17',
});

// Default anchors (L187) with a rough time of day, so anchors from old practice days with a
// time can be put in between them.
const DEFAULT_ANCHOR_TIMES = ['07:00', '13:00', '18:00', '19:30', '22:30'];

/** The five default anchors (spec 4.4) as records; ids anchor-1 ... anchor-5. */
export function defaultAnchors() {
  return raw('L187').map((name, i) => ({
    id: `anchor-${i + 1}`, name, weekdayOrder: i, weekendOrder: i, inWeekday: true, inWeekend: true,
  }));
}

const norm = (s) => String(s || '').trim().toLowerCase();

/**
 * Anchors from the old practice days (item 1): the defaults plus one per different anchor text
 * (blank ones are not made; a text equal to a default name uses that default). Texts with an old
 * time sit between the defaults by time; the rest go last, by name.
 * Returns { anchors, idOf(text) }.
 */
export function anchorsFromSlots(slots) {
  const anchors = defaultAnchors().map((a, i) => ({ ...a, time: DEFAULT_ANCHOR_TIMES[i] }));
  const byName = new Map(anchors.map((a) => [norm(a.name), a]));
  const extra = new Map();
  for (const s of slots) {
    const name = String(s.anchor || '').trim();
    if (!name || byName.has(norm(name))) continue;
    const time = s.legacy && typeof s.legacy.time === 'string' ? s.legacy.time : null;
    const cur = extra.get(norm(name));
    if (!cur) extra.set(norm(name), { name, time });
    else if (time && (!cur.time || time < cur.time)) cur.time = time;
  }
  let n = anchors.length;
  for (const x of [...extra.values()].sort((a, b) => a.name.localeCompare(b.name))) {
    n += 1;
    const a = {
      id: `anchor-${n}`, name: x.name, inWeekday: true, inWeekend: true, time: x.time,
    };
    anchors.push(a);
    byName.set(norm(x.name), a);
  }
  const timed = anchors.filter((a) => a.time).sort((a, b) => a.time.localeCompare(b.time));
  const rest = anchors.filter((a) => !a.time);
  const ordered = [...timed, ...rest].map((a, i) => {
    const { time, ...out } = a;
    return { ...out, weekdayOrder: i, weekendOrder: i };
  });
  return { anchors: ordered, idOf: (text) => (byName.get(norm(text)) || {}).id || null };
}

/** The most common anchor text of some slots ('' when all are blank). Ties: the earlier weekday. */
function commonAnchor(slots) {
  const count = new Map();
  for (const s of slots.slice().sort((a, b) => a.weekday - b.weekday)) {
    const name = String(s.anchor || '').trim();
    count.set(norm(name), { name, n: ((count.get(norm(name)) || {}).n || 0) + 1 });
  }
  let best = null;
  for (const v of count.values()) if (!best || v.n > best.n) best = v;
  return best ? best.name : '';
}

/** A talent's anchors from its slots (item 1). */
export function anchorsOfTalent(slots, idOf) {
  if (!slots.length) return { weekday: null, weekend: 'same' };
  const pick = (list) => {
    if (!list.length) return { kind: 'off' };
    const name = commonAnchor(list);
    const id = name ? idOf(name) : null;
    return id ? { kind: 'anchor', anchorId: id } : null;
  };
  const weekday = pick(slots.filter((s) => s.weekday >= 1 && s.weekday <= 5));
  const weekend = pick(slots.filter((s) => s.weekday >= 6));
  return { weekday, weekend: JSON.stringify(weekend) === JSON.stringify(weekday) ? 'same' : weekend };
}

const isNum = (v) => v !== null && v !== undefined && Number.isFinite(Number(v));

/** Best passed value of a talent (spec 4.3 bestValue) from its practice records. */
export function bestValueOf(t, records) {
  const dir = isNum(t.goal) && isNum(t.start) && t.goal < t.start ? -1 : 1;
  let best = null;
  for (const r of records) {
    if (r.talentId !== t.id || r.result !== 'passed' || !['practice', 'checkIn'].includes(r.kind) || !isNum(r.value)) continue;
    if (best === null || dir * (r.value - best) > 0) best = r.value;
  }
  if (best === null && t.lastPass && isNum(t.lastPass.value)) best = t.lastPass.value;
  return best;
}

/** One talent (item 1). */
export function talentToV8(t, slots, idOf, records) {
  if (t.schema === 8) return t;
  const { shortName, legacyRole, ...rest } = t;
  const plateau = { ...(t.plateau || { active: false, since: null }) };
  delete plateau.checkpointOffered;
  return {
    ...rest,
    schema: 8,
    dimension: null,
    role: t.role === 'dormant' ? 'dormant' : 'active',
    quickPlan: t.quickPlan || '',
    identity: t.identity || '',
    bestValue: bestValueOf(t, records),
    anchors: anchorsOfTalent(slots.filter((s) => s.talentId === t.id), idOf),
    plateau,
    fixed: (t.fixed || []).map((f) => ({ ...f, recheck: f.recheck || 'pending' })),
    masterAsked: Boolean(t.masterAsked),
    masteredAt: t.masteredAt || null,
    lastCheckIn: t.lastCheckIn || null,
    awayEasedAt: t.awayEasedAt || null,
    legacy: { ...(t.legacy || {}), shortName: shortName || null, role: legacyRole || null },
  };
}

/** Dates of your jackpots, in the order they were revealed (one per jackpot ticket). */
function jackpotDates(draws) {
  const out = [];
  for (const d of draws.slice().sort((a, b) => a.draw - b.draw)) {
    const n = (d.you && d.you.jackpots) || 0;
    for (let i = 0; i < n; i += 1) out.push(d.at || (d.date ? fromDateKey(d.date).getTime() : null));
  }
  return out;
}

/** The player (items 5-8, 11). */
export function playerToV8(p, draws, now) {
  if (p.schema === 8) return p;
  const owned = { ...(p.owned || {}) };
  const equipped = { ...(p.equipped || {}) };
  const legacy = { ...(p.legacy || {}) };

  // 6. Legendary titles -> titles.
  const dates = jackpotDates(draws);
  const titles = [];
  (owned.legendaryTitles || []).forEach((name, i) => {
    const id = LEGENDARY_TITLE_IDS[name];
    if (!id || titles.some((x) => x.id === id)) return;
    titles.push({ id, earnedAt: dates[i] || now });
  });
  const inUse = equipped.title && LEGENDARY_TITLE_IDS[equipped.title];
  legacy.legendaryTitles = owned.legendaryTitles || [];
  legacy.titleInUse = equipped.title || null;
  delete owned.legendaryTitles;
  delete equipped.title;

  // 7. Retired themes.
  const themes = owned.themes || ['mono'];
  const retired = themes.filter((x) => RETIRED_THEMES.includes(x));
  owned.themes = themes.filter((x) => !RETIRED_THEMES.includes(x));
  if (!owned.themes.includes('mono')) owned.themes.unshift('mono');
  if (RETIRED_THEMES.includes(equipped.theme)) equipped.theme = 'mono';
  legacy.retiredThemes = retired;

  // 5. Removed fields (kept under legacy where they were numbers worth keeping).
  const {
    totalExp, weeklyWins, practiceDays, talentSlots, gate, freeLogbookUsed, pendingPrize,
    returnActive, returnHandledFor, plateauCheckedWeek, ...rest
  } = p;
  Object.assign(legacy, {
    totalExp: totalExp || 0, weeklyWins: weeklyWins || 0, practiceDays: practiceDays || 0, talentSlots: talentSlots || null,
  });

  const today = new Date(now);
  return {
    ...rest,
    schema: 8,
    mana: (p.mana || 0) + retired.length * RETIRED_THEME_REFUND,
    owned,
    equipped,
    legacy,
    // 8. Jackpot still to pay.
    jackpotPayout: { remaining: (pendingPrize && pendingPrize.remaining) || 0, lastPaidDate: null },
    pendingJackpotScreen: [],
    // 2-3. Filled in when the parts are picked (finishDimensions).
    slots: null,
    dimFirstLv: {},
    dimBestLv: {},
    titles,
    titleInUse: inUse || null,
    sleepTarget: null,
    sleepTargetChanges: [],
    restDays: [],
    // 11. This week has no week start screen.
    weekStartShown: sundayKey(today),
    periodShown: { month: dateKey(today).slice(0, 7), quarter: null, year: null },
    disclosure: {},
    // What is still to do after the update: pick the parts (S479), then the bedtime.
    v8Setup: { dimensions: true, bedtime: true, at: now },
  };
}

/** A practice record (item 5): the fields of slots, Gate, EXP and critical hits go. */
export function recordToV8(r) {
  if (r.schema === 8) return r;
  const {
    slotInstance, afterSlotEnd, gate, expGained, crit, ...rest
  } = r;
  const at = r.at || r.endedAt || r.startedAt || 0;
  return {
    ...rest, schema: 8, date: r.date || dateKey(new Date(at)),
  };
}

/** A week record (item 5): only weekStart stays, moved to the Sunday that starts that week. */
export function weekToV8(w) {
  const monday = fromDateKey(w.weekStart);
  const sunday = monday.getDay() === 0 ? monday : addDays(monday, -monday.getDay());
  return {
    weekStart: dateKey(sunday), oneThing: null, wantedTo: null, restUsed: [], schema: 8,
  };
}

/** The upgrade step. Only uses the given db / tx (no other async work). */
export function migrateV7toV8(db, tx, now = Date.now()) {
  const fail = (err) => {
    console.error('Migration to v8 failed', err);
    tx.abort();
  };
  const step = (fn) => (event) => {
    try {
      fn(event.target.result);
    } catch (err) {
      fail(err);
    }
  };
  db.createObjectStore('anchors', { keyPath: 'id' });

  tx.objectStore('slots').getAll().onsuccess = step((slots) => {
    tx.objectStore('sessions').getAll().onsuccess = step((sessions) => {
      tx.objectStore('draws').getAll().onsuccess = step((draws) => {
        tx.objectStore('weeks').getAll().onsuccess = step((weeks) => {
          tx.objectStore('talents').getAll().onsuccess = step((talents) => {
            tx.objectStore('player').getAll().onsuccess = step((players) => {
              const { anchors, idOf } = anchorsFromSlots(slots);
              const anchorStore = tx.objectStore('anchors');
              for (const a of anchors) anchorStore.put(a);
              const talentStore = tx.objectStore('talents');
              for (const t of talents) talentStore.put(talentToV8(t, slots, idOf, sessions));
              const sessionStore = tx.objectStore('sessions');
              for (const r of sessions) sessionStore.put(recordToV8(r));
              const playerStore = tx.objectStore('player');
              for (const p of players) playerStore.put(playerToV8(p, draws, now));
              // Weeks: new keys (Sundays); stress scores kept for Copy data (spec 10).
              const weekStore = tx.objectStore('weeks');
              const anxiety = weeks.filter((w) => w.anxiety !== null && w.anxiety !== undefined)
                .map((w) => ({ weekStart: w.weekStart, score: w.anxiety }));
              const seen = new Set();
              for (const w of weeks) weekStore.delete(w.weekStart);
              for (const w of weeks) {
                const next = weekToV8(w);
                if (seen.has(next.weekStart)) continue;
                seen.add(next.weekStart);
                weekStore.put(next);
              }
              tx.objectStore('meta').put({ key: 'legacy', anxiety, slots });
              tx.objectStore('slots').clear();
            });
          });
        });
      });
    });
  });
  tx.objectStore('settings').getAll().onsuccess = step((list) => {
    for (const s of list) tx.objectStore('settings').put({ ...s, finishAutoClose: s.finishAutoClose !== false });
  });
}
