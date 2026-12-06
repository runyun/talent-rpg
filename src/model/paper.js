// The Ascendant, the daily paper (spec 5.22; copy sheet part 15, N01-N43 and T01-T32).
// Which stories hold today, and which ones make today's paper: one headline, up to two columns and
// up to two briefs, picked with the date as the seed. Every story only states a fact: no draw
// results (7.8), nothing red, no "almost".

import { CONFIG } from '../config.js';
import {
  addDays, dateKey, fromDateKey, startOfDay, sundayKey, daysBetween, isoWeekday,
} from '../time.js';
import { makeRng, pick, sample } from '../rng.js';
import { DAY_KINDS, recordAt, recordDate } from './records.js';
import { dirOf } from './practice.js';
import {
  DIMENSIONS, PRACTICE_DIMENSIONS, ringOf, talentDayCounts, restOn,
} from './dims.js';
import {
  missedRun, easesTomorrow, restState,
} from './today.js';
import { challengeEntry, nextRank, stepsToNextChallenge, STAR } from './challenge.js';
import { talentsOfDay } from './anchors.js';
import { titleList } from './titles.js';
import { sleepAndPractice } from './checkup.js';
import { currentPool, drawDate } from './vault.js';
import { COMPANIONS, EVENTS } from '../data/companions.js';
import { STORIES } from '../data/stories.js';
import { BUYABLE_ROOM_ITEMS } from '../data/room.js';
import { THEME_IDS } from '../themes.js';
import { breakToday } from './breaks.js';
import { dormantInfo } from './roles.js';
import { N, T, ITEMS } from '../strings.js';

const DAY = 86400000;
const KEEP_DAYS = 90; // paperLog keeps 90 days
const NO_REPEAT_DAYS = 3; // the same kind of story not within 3 days (N01-N04 excepted)
const QUEST_HEADLINES = ['N01', 'N03', 'N04']; // in this order
const REST_HEADLINES = ['N40', 'N41', 'N42'];
const ALWAYS_AGAIN = ['N01', 'N02', 'N03', 'N04'];
const MILESTONES = [50, 100, 200, 500, 1000];

const catOf = (id) => N[id].type; // quest | growth | world | rest | analysis | headsup
// Practices with a Passed / Not yet and a value that moves: Count talents (6.26) are left out.
const countIds = (state) => new Set(state.talents.filter((t) => t.kind === 'count').map((t) => t.id));
const practices = (state, talentId = null) => {
  const counts = countIds(state);
  return state.sessions.filter((r) => r.kind === 'practice' && !counts.has(r.talentId) && (!talentId || r.talentId === talentId));
};
const counted = (state, talentId = null) => state.sessions.filter((r) => DAY_KINDS.includes(r.kind) && (!talentId || r.talentId === talentId));
const passRate = (list) => (list.length ? list.filter((r) => r.result === 'passed').length / list.length : null);
const pct = (x) => Math.round(x * 100);
// Count talents (6.26) are in for the stories that do not need a target (N06); the others skip them.
const activeTalents = (state) => state.talents.filter((t) => t.role === 'active' && !t.needsSetup
  && (t.kind === 'count' || (t.step && t.target !== null && t.target !== undefined)));
const stepsBetween = (t, from, to) => (t.step ? (dirOf(t) * (to - from)) / t.step : 0);

/** The value a talent was trying on or before a day (its last practice then), or null. */
function valueOn(state, t, key) {
  let v = null;
  for (const r of practices(state, t.id)) if (recordDate(r) <= key && r.value !== null && r.value !== undefined) v = r.value;
  return v;
}

/**
 * N15: today's target unchanged for 7 days or more, with 3 practices or more in that time.
 * Returns { n } (days) or null.
 */
function heldAt(state, t, now) {
  const list = practices(state, t.id).slice().reverse();
  let since = null;
  let n = 0;
  for (const r of list) {
    if (r.value !== t.target) break;
    since = recordDate(r);
    n += 1;
  }
  if (!since || n < 3) return null;
  const days = daysBetween(fromDateKey(since), now);
  return days >= 7 ? { n: days } : null;
}

/** Days with a counted practice of each part (Map dim -> Set of day keys), between two keys. */
function partDays(state, from, to) {
  const out = new Map(PRACTICE_DIMENSIONS.map((d) => [d, new Set()]));
  const dimOf = new Map(state.talents.map((t) => [t.id, t.dimension]));
  for (const r of counted(state)) {
    const day = recordDate(r);
    const dim = dimOf.get(r.talentId);
    if (day >= from && day <= to && out.has(dim)) out.get(dim).add(day);
  }
  return out;
}

/** Days when one talent counted twice in the ring (6.1). */
function twiceDays(state) {
  const days = [...new Set(counted(state).map(recordDate))];
  const out = new Map(); // day -> talentId
  for (const dim of PRACTICE_DIMENSIONS) {
    for (const [k, n] of talentDayCounts(state, dim, days)) {
      if (n < 2) continue;
      const day = k.slice(k.indexOf('|') + 1);
      if (!out.has(day)) out.set(day, k.slice(0, k.indexOf('|')));
    }
  }
  return out;
}

const joinedCompanions = (state, day) => (state.world ? state.world.companions.filter((s) => s.joinedAt && s.joinedAt <= day) : []);
const companionOf = (id) => COMPANIONS[id - 1];

// ---- The stories that hold today ----

/**
 * Every story that holds today: [{ id, cat, key, vars, talentId?, dim?, open, reward?, feedItem? }].
 * key: the kind, the subject and the number (the same thing is told once). open: where Read ›
 * goes: { page, arg } (page: dimension, challenge, talent, titles, appearance, room, checkup,
 * today, history, companion, world, vault, rest). with: { companions, vault } (what is on).
 */
export function storiesToday(state, now, { companions = true, vault = false, analysis = [] } = {}) {
  const out = [];
  const add = (id, key, vars, open, extra = {}) => out.push({
    id, cat: catOf(id), key: `${id}|${key}`, vars, open, ...extra,
  });
  const today = dateKey(now);
  const yesterday = dateKey(addDays(startOfDay(now), -1));
  const from = CONFIG.dimLv.practiceFrom;
  const p = state.player || {};
  const talents = activeTalents(state);
  const rings = Object.fromEntries(DIMENSIONS.map((d) => [d, ringOf(state, d, now)]));

  // ---- QUEST ----
  const waiting = state.world ? state.world.companions.filter((c) => !c.joinedAt) : [];
  for (const dim of PRACTICE_DIMENSIONS) {
    const ring = rings[dim];
    const firsts = (p.dimFirstLv && p.dimFirstLv[dim]) || {};
    if (ring.maxLv > ring.lv) {
      for (let lv = ring.lv + 1; lv <= ring.maxLv; lv += 1) {
        if (firsts[lv]) continue;
        add('N01', `${dim}|${lv}`, { dimension: dim, lv, n: Math.max(1, from[lv - 1] - ring.count) }, { page: 'dimension', arg: dim }, {
          dim,
          reward: { mana: CONFIG.mana.firstLv, companions: companions && waiting.length ? Math.min(CONFIG.companions.joinPerLv, waiting.length) : 0, lv, dim },
        });
        break;
      }
    }
    if (ring.last) add('N03', `${dim}|${ring.lv}`, { dimension: dim, lv: ring.lv }, { page: 'dimension', arg: dim }, { dim });
  }
  for (const t of talents) {
    const entry = challengeEntry(state, t, now);
    if (entry) {
      const rank = entry.rank === STAR ? 'S' : entry.rank;
      add('N02', `${t.id}|${entry.rank}`, { rank, talent: t.name }, { page: 'challenge', arg: t.id }, { talentId: t.id });
    }
    if (easesTomorrow(state, t, now)) add('N04', `${t.id}|${t.target}`, { talent: t.name, value: t.target }, { page: 'talent', arg: t.id }, { talentId: t.id, talent: t });
    // N06: practice No. n is the one after today's (the next practice tomorrow).
    const done = state.sessions.filter((r) => r.talentId === t.id).length;
    const run = missedRun(state, t, now);
    const todayDone = state.sessions.some((r) => r.talentId === t.id && recordDate(r) === today);
    const next = done + (todayDone ? 1 : 2);
    if (MILESTONES.includes(next) && (todayDone || (run && run.todayScheduled))) {
      add('N06', `${t.id}|${next}`, { n: next, talent: t.name }, { page: 'talent', arg: t.id }, { talentId: t.id });
    }
  }
  for (const e of titleList(state, now)) {
    if (e.earned || !e.y || e.x === undefined) continue;
    if (e.x / e.y >= 0.9 && e.x < e.y) add('N05', `${e.id}|${e.x}`, { x: e.x, y: e.y }, { page: 'titles' });
  }
  // N47: a dormant talent's last day to keep its target (6.18; never the headline).
  for (const t of state.talents) {
    if (t.role === 'dormant' && dormantInfo(t, now, p).lastDay) add('N47', `${t.id}|${t.roleSince}`, { talent: t.name }, { page: 'talent', arg: t.id }, { talentId: t.id });
  }
  const mana = p.mana || 0;
  const owned = p.owned || {};
  const items = [
    ...THEME_IDS.map((code, i) => ({ code, name: ITEMS.themes[i], price: i === 0 ? 0 : CONFIG.prices.theme, kind: 'themes', page: 'appearance' })),
    ...BUYABLE_ROOM_ITEMS.map((x) => ({ code: x.code, name: x.name, price: x.price, kind: 'room', page: 'room' })),
  ].filter((x) => x.price > 0 && !(owned[x.kind] || []).includes(x.code) && mana >= x.price);
  if (items.length) {
    // The dearest one that is now within reach.
    const best = items.sort((a, b) => b.price - a.price)[0];
    add('N07', `${best.kind}|${best.code}`, { m: mana, item: best.name }, { page: best.page });
  }

  // ---- GROWTH ----
  // N44: 3 or more Not yet in the last 7 days (the talent with the most).
  const week7 = dateKey(addDays(startOfDay(now), -6));
  const notYet = practices(state).filter((r) => r.result === 'notYet' && recordDate(r) >= week7);
  if (notYet.length >= 3) {
    const byTalent = new Map();
    for (const r of notYet) byTalent.set(r.talentId, (byTalent.get(r.talentId) || 0) + 1);
    const topId = [...byTalent.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const top = state.talents.find((t) => t.id === topId);
    if (top) add('N44', `${week7}|${notYet.length}`, { n: notYet.length, talent: top.name }, { page: 'history' });
  }
  // N45: a year ago today there was a practice; then and now.
  const yearAgo = dateKey(addDays(startOfDay(now), -365));
  for (const t of talents) {
    if (!counted(state, t.id).some((r) => recordDate(r) === yearAgo)) continue;
    const old = valueOn(state, t, yearAgo);
    if (old !== null) add('N45', `${t.id}|${yearAgo}`, { talent: t.name, old, value: t.target }, { page: 'talent', arg: t.id }, { talentId: t.id, talent: t });
  }
  const ago30 = dateKey(addDays(startOfDay(now), -30));
  const ago28 = dateKey(addDays(startOfDay(now), -28));
  for (const t of talents) {
    const old = valueOn(state, t, ago30);
    if (old !== null && stepsBetween(t, old, t.target) >= 3 - 1e-9) {
      add('N10', `${t.id}|${t.target}`, { old, new: t.target, talent: t.name }, { page: 'talent', arg: t.id }, { talentId: t.id, talent: t });
    }
    // N12: at the pace of the last 4 weeks, the next rank's challenge opens within 60 days.
    const r = nextRank(t);
    const left = stepsToNextChallenge(t);
    const then = valueOn(state, t, ago28);
    if (r && r !== STAR && left !== null && then !== null) {
      const perDay = stepsBetween(t, then, t.target) / 28;
      if (perDay > 0) {
        const days = Math.ceil(left / perDay);
        if (days <= 60) {
          add('N12', `${t.id}|${r}`, { rank: r, date: addDays(startOfDay(now), days), talent: t.name }, { page: 'talent', arg: t.id }, { talentId: t.id });
        }
      }
    }
    const created = t.createdAt ? startOfDay(new Date(t.createdAt)) : null;
    if (created && t.kind !== 'count' && t.start !== null && t.start !== undefined) {
      const month = new Date(created);
      month.setMonth(month.getMonth() + 1);
      const year = new Date(created);
      year.setFullYear(year.getFullYear() + 1);
      const marks = [[addDays(created, 7), 0], [month, 1], [addDays(created, 100), 2], [year, 3]];
      for (const [d, i] of marks) {
        if (dateKey(d) === today) {
          add('N14', `${t.id}|${i}`, { period: i, talent: t.name, start: t.start, value: t.target }, { page: 'talent', arg: t.id }, { talentId: t.id, talent: t });
        }
      }
    }
    const held = heldAt(state, t, now);
    if (held) add('N15', `${t.id}|${t.target}`, { talent: t.name, value: t.target, n: held.n }, { page: 'talent', arg: t.id }, { talentId: t.id, talent: t });
    // N18: this week's steps are its most in a week (2 or more).
    const weeks = new Map();
    for (const rec of practices(state, t.id)) {
      const wk = sundayKey(fromDateKey(recordDate(rec)));
      if (!weeks.has(wk) && rec.value !== null && rec.value !== undefined) weeks.set(wk, rec.value);
    }
    const thisWeek = sundayKey(now);
    if (weeks.has(thisWeek)) {
      const keys = [...weeks.keys()].sort();
      const gained = keys.map((wk, i) => stepsBetween(t, weeks.get(wk), i + 1 < keys.length ? weeks.get(keys[i + 1]) : t.target));
      const mine = gained[keys.indexOf(thisWeek)];
      if (mine >= 2 - 1e-9 && gained.every((g, i) => keys[i] === thisWeek || g < mine)) {
        add('N18', `${t.id}|${thisWeek}|${Math.round(mine)}`, { talent: t.name, n: Math.round(mine) }, { page: 'talent', arg: t.id }, { talentId: t.id });
      }
    }
  }
  for (const t of state.talents) {
    for (const rec of state.sessions) {
      if (rec.talentId !== t.id || !rec.note || recordDate(rec) > ago30) continue;
      add('N13', `${rec.id}`, { date: fromDateKey(recordDate(rec)), text: rec.note }, { page: 'talent', arg: t.id }, { talentId: t.id });
    }
  }
  const sp = sleepAndPractice(state, now);
  if (sp.shown) add('N11', `${sundayKey(now)}`, { a: pct(sp.onTime.rate), b: pct(sp.late.rate) }, { page: 'checkup' });
  // N16: this month, the most and the least practiced parts differ by 10 days or more.
  const monthDays = partDays(state, `${today.slice(0, 8)}01`, today);
  const byDays = PRACTICE_DIMENSIONS.map((d) => [d, monthDays.get(d).size]).sort((a, b) => b[1] - a[1]);
  const [high, low] = [byDays[0], byDays[byDays.length - 1]];
  if (high[1] - low[1] >= 10) {
    add('N16', `${today.slice(0, 7)}|${low[0]}`, {
      high: high[0], a: high[1], low: low[0], b: low[1],
    }, { page: 'dimension', arg: low[0] }, { dim: low[0] });
  }
  // N17: today's weekday has the best pass rate (6 practices or more on it).
  const byWeekday = new Map();
  for (const rec of practices(state)) {
    const wd = isoWeekday(fromDateKey(recordDate(rec)));
    if (!byWeekday.has(wd)) byWeekday.set(wd, []);
    byWeekday.get(wd).push(rec);
  }
  const wdToday = isoWeekday(now);
  const mineWd = byWeekday.get(wdToday) || [];
  if (mineWd.length >= 6) {
    const rate = passRate(mineWd);
    const best = [...byWeekday.entries()].every(([wd, l]) => wd === wdToday || l.length < 6 || passRate(l) < rate);
    if (best) add('N17', `${wdToday}|${pct(rate)}`, { weekday: wdToday, x: mineWd.filter((r) => r.result === 'passed').length, y: mineWd.length }, { page: 'checkup' });
  }
  // N19: yesterday, for the first time, all four parts.
  const allDays = partDays(state, '0000-00-00', yesterday);
  const allFour = (day) => PRACTICE_DIMENSIONS.every((d) => allDays.get(d).has(day));
  if (allFour(yesterday) && ![...allDays.get(PRACTICE_DIMENSIONS[0])].some((day) => day < yesterday && allFour(day))) {
    add('N19', yesterday, {}, { page: 'today' });
  }
  // N20: yesterday, for the first time, one talent counted twice.
  const twice = twiceDays(state);
  if (twice.has(yesterday) && ![...twice.keys()].some((day) => day < yesterday)) {
    const t = state.talents.find((x) => x.id === twice.get(yesterday));
    if (t) add('N20', yesterday, { talent: t.name }, { page: 'talent', arg: t.id }, { talentId: t.id });
  }
  // N21: day 50, 100, 150 ... of the year, not the 1st of a month.
  const dayOfYear = daysBetween(new Date(now.getFullYear(), 0, 1), now) + 1;
  if (dayOfYear % 50 === 0 && now.getDate() !== 1) {
    const yearStart = `${now.getFullYear()}-01-01`;
    const n = new Set(counted(state).map(recordDate).filter((d) => d >= yearStart && d < today)).size;
    add('N21', `${now.getFullYear()}|${dayOfYear}`, { d: dayOfYear, year: now.getFullYear(), n }, { page: 'history' });
  }

  // ---- WORLD ----
  if (companions && state.world) {
    const joined = joinedCompanions(state, today);
    const stories = (p.owned && p.owned.stories) || [];
    for (const s of joined) {
      const weeks = CONFIG.companions.storyWeeks;
      const i = weeks.findIndex((w, k) => !stories.includes(`${s.id}-${k + 1}`) && daysBetween(fromDateKey(s.joinedAt), now) < w * 7);
      if (i < 0) continue;
      const opens = addDays(fromDateKey(s.joinedAt), weeks[i] * 7);
      const d = daysBetween(now, opens);
      if (d >= 1 && d <= 7) {
        const textOf = STORIES[s.id - 1][i].text;
        const quote = (textOf.match(/^.*?[.!?](?=\s|$)/) || [textOf])[0];
        add('N30', `${s.id}|${i + 1}`, {
          quote, name: companionOf(s.id).title, n: i + 1, d,
        }, { page: 'companion', arg: s.id });
      }
    }
    for (const it of state.feed.filter((x) => x.date === yesterday && x.companionId && ['rankUp', 'return', 'breakthrough', 'jackpot'].includes(x.type))) {
      add('N31', `${it.companionId}|${it.type}|${it.date}`, {}, { page: 'world' }, { feedItem: it });
    }
    // N33: the next companion to join, at the part whose next first Lv is nearest.
    if (waiting.length) {
      let best = null;
      for (const dim of DIMENSIONS) {
        const firsts = (p.dimFirstLv && p.dimFirstLv[dim]) || {};
        const lv = [1, 2, 3, 4, 5].find((l) => !firsts[l]);
        if (!lv) continue;
        const table = dim === 'sleep' ? CONFIG.dimLv.sleepFrom : from;
        const need = table[lv - 1] - rings[dim].count;
        if (!best || need < best.need) best = { dim, lv, need };
      }
      if (best) {
        const nextId = (p.companionOrder || []).find((id) => !state.world.companions[id - 1].joinedAt) || waiting[0].id;
        const c = companionOf(nextId);
        add('N33', `${c.id}|${best.dim}|${best.lv}`, { dimension: best.dim, lv: best.lv, companionTalent: c.talent }, { page: 'dimension', arg: best.dim }, { dim: best.dim });
      }
    }
    // N46: new faces yesterday (one batch, reported once). It leads only for a batch of 3, the
    // first batch after the first meeting, or the day all 30 are here (5.22).
    const fresh = state.world.companions.filter((c) => c.joinedAt === yesterday && c.metAt && c.metAt !== 'first');
    if (fresh.length) {
      const met = fresh[0].metAt;
      const before = state.world.companions.filter((c) => c.joinedAt && c.joinedAt < yesterday);
      const firstBatch = before.every((c) => c.metAt === 'first');
      const all = p.allJoinedAt === yesterday;
      add('N46', yesterday, {
        count: fresh.length, dimension: met.dimension, lv: met.lv, all,
      }, { page: 'companions' }, {
        canLead: fresh.length >= 3 || firstBatch || all,
        icons: fresh.map((c) => companionOf(c.id).dimension),
      });
    }
    const rng = makeRng(`${today}|paper|who`);
    const sameDim = (dim) => joined.filter((s) => companionOf(s.id).dimension === dim);
    // N34: a ring of yours has not gone down in 14 days (a companion of that part says so).
    for (const dim of PRACTICE_DIMENSIONS) {
      const who = sameDim(dim);
      if (!who.length) continue;
      let ok = true;
      let prev = null;
      for (let i = 14; i >= 0 && ok; i -= 1) {
        const lv = ringOf(state, dim, addDays(startOfDay(now), -i)).lv;
        if (lv < 1 || (prev !== null && lv < prev)) ok = false;
        prev = lv;
      }
      if (ok) add('N34', `${dim}`, { name: companionOf(pick(rng, who).id).title, dimension: dim }, { page: 'companion', arg: who[0].id }, { dim });
    }
    const feedYesterday = state.feed.filter((x) => x.date === yesterday && x.type === 'practice');
    const practicedYesterday = new Set(feedYesterday.map((x) => x.companionId));
    const joinedYesterday = joinedCompanions(state, yesterday);
    const xs = joinedYesterday.filter((s) => practicedYesterday.has(s.id));
    if (xs.length >= 3) {
      const myDims = PRACTICE_DIMENSIONS.filter((d) => talents.some((t) => t.dimension === d));
      const counts = myDims.map((d) => [d, xs.filter((s) => companionOf(s.id).dimension === d).length]).sort((a, b) => b[1] - a[1]);
      if (counts.length && counts[0][1] > 0) {
        add('N35', yesterday, {
          x: xs.length, y: joinedYesterday.length, z: counts[0][1], dimension: counts[0][0],
        }, { page: 'world' }, { dim: counts[0][0] });
      }
    }
    // N36: this week you and the companions of a part practiced 20 times or more.
    const weekStart = sundayKey(now);
    for (const dim of PRACTICE_DIMENSIONS) {
      const mineN = counted(state).filter((r) => recordDate(r) >= weekStart && state.talents.some((t) => t.id === r.talentId && t.dimension === dim)).length;
      if (!mineN) continue;
      const theirs = state.feed.filter((x) => x.type === 'practice' && x.date >= weekStart && x.date <= today && companionOf(x.companionId).dimension === dim);
      const k = new Set(theirs.map((x) => x.companionId)).size;
      const n = mineN + theirs.length;
      if (k && n >= 20) add('N36', `${weekStart}|${dim}`, { n, k, dimension: dim }, { page: 'world' }, { dim });
    }
    // N37: a tip of a part on today's plan, from a companion of that part.
    const planDims = [...new Set(talentsOfDay(state, now).map((t) => t.dimension).filter((d) => PRACTICE_DIMENSIONS.includes(d)))];
    for (const dim of planDims) {
      const who = sameDim(dim);
      if (!who.length) continue;
      const tips = Object.keys(T).filter((k) => T[k].dim === dim);
      const tip = pick(makeRng(`${today}|tip|${dim}`), tips);
      const c = companionOf(pick(makeRng(`${today}|tipper|${dim}`), who).id);
      add('N37', tip, { name: c.title, tip: T[tip].text }, { page: 'companion', arg: c.id }, { dim });
    }
    // N38: a companion about a week from the next rank (at the expected pace).
    for (const s of joined) {
      const c = companionOf(s.id);
      const ev = s.event ? EVENTS[s.event.key] : null;
      if (ev && (ev.growthPaused || ev.kind === 'down')) continue;
      const ranks = CONFIG.ranks;
      const cap = c.growth === 'fast' ? 'S' : CONFIG.companions.maxRank;
      if (ranks.indexOf(s.rank) >= ranks.indexOf(cap)) continue;
      const slow = ranks.indexOf(s.rank) >= ranks.indexOf('B') ? CONFIG.companions.highRankWeeksFactor : 1;
      const need = CONFIG.companions.growthWeeks[c.growth] * 7 * c.attendance * slow;
      const days = (need - s.rankDays) / Math.min(CONFIG.companions.attendanceCap, c.attendance);
      if (days > 0 && days <= 7) {
        const rank = ranks[ranks.indexOf(s.rank) + 1];
        add('N38', `${s.id}|${rank}`, { name: c.title, rank }, { page: 'companion', arg: s.id });
      }
    }
  }
  if (vault && state.vault) {
    const pool = currentPool(state.vault, state.tickets, now);
    const best = Math.max(0, ...state.draws.map((d) => d.poolBefore || 0));
    if (state.draws.length && pool > best) {
      const next = state.vault.lastDraw + 1;
      add('N32', `${pool}`, { m: pool, day: fromDateKey(drawDate(next)), time: '00:00' }, { page: 'vault' });
    }
  }

  // ---- REST ----
  const rest = restState(state, now);
  if (rest.can) {
    const restDays = (p.restDays || []).filter((d) => d < today).sort();
    const lastRest = restDays.length ? restDays[restDays.length - 1] : (p.firstOpenedAt ? dateKey(new Date(p.firstOpenedAt - DAY)) : null);
    const sinceRest = lastRest ? daysBetween(fromDateKey(lastRest), now) - 1 : 0;
    const weekStart = sundayKey(now);
    const lastWeekStart = dateKey(addDays(fromDateKey(weekStart), -7));
    const thisWeek = passRate(practices(state).filter((r) => recordDate(r) >= weekStart));
    const lastWeek = passRate(practices(state).filter((r) => recordDate(r) >= lastWeekStart && recordDate(r) < weekStart));
    if (sinceRest >= 10 && thisWeek !== null && lastWeek !== null && pct(lastWeek) - pct(thisWeek) >= 10) {
      add('N40', `${weekStart}`, { n: sinceRest, a: pct(lastWeek), b: pct(thisWeek) }, { page: 'rest' });
    }
    for (const t of talents) {
      if (heldAt(state, t, now)) add('N41', `${t.id}|${t.target}`, { value: t.target }, { page: 'rest' }, { talentId: t.id, talent: t });
    }
    const passes = practices(state).filter((r) => r.result === 'passed').slice(-5);
    const hard = passes.filter((r) => r.feel === 'hard').length;
    if (passes.length === 5 && hard >= 3) add('N42', `${passes[4].id}`, { x: hard }, { page: 'rest' });
  }
  const used = (p.restDays || []).filter((d) => d < today).sort();
  if (used.length >= 3) {
    // The first practice after each rest day.
    const all = practices(state).slice().sort((a, b) => recordAt(a) - recordAt(b));
    const firsts = used.map((d) => all.find((r) => recordDate(r) > d && !restOn(state, recordDate(r)))).filter(Boolean);
    const unique = [...new Map(firsts.map((r) => [r.id, r])).values()];
    const after = passRate(unique);
    const usual = passRate(all);
    if (after !== null && usual !== null && unique.length >= 3 && after > usual) add('N43', `${used.length}`, { p: pct(after) }, { page: 'checkup' });
  }
  // ANALYSIS and HEADS-UP (N48-N54): picked by the moment engine (7.13), handed in by the UI.
  for (const a of analysis) {
    out.push({
      id: a.id, cat: catOf(a.id), key: `${a.id}|${a.key}`, vars: a.vars || {}, title: a.title || null, lead: a.lead || null,
      open: a.open, talentId: a.talentId || null, newClear: Boolean(a.newClear), moment: a.moment,
    });
  }
  // On a break the paper has no QUEST stories (6.25).
  return breakToday(p, now) ? out.filter((x) => x.cat !== 'quest') : out;
}

// ---- Today's paper ----

/** The paper log without entries older than 90 days. */
export function trimLog(log, now) {
  const from = dateKey(addDays(startOfDay(now), -KEEP_DAYS));
  return (log || []).filter((e) => e.date >= from);
}

/**
 * Today's paper: { headline, columns: [0-2], briefs: [0-2] } or null when no story can lead.
 * Picks with the date as the seed (spec 5.22 "How it picks").
 */
export function buildPaper(state, now, opts = {}) {
  const today = dateKey(now);
  const log = trimLog(state.player && state.player.paperLog, now).filter((e) => e.date < today);
  const usedKeys = new Set(log.map((e) => e.key));
  const recent = dateKey(addDays(startOfDay(now), -NO_REPEAT_DAYS));
  const recentIds = new Set(log.filter((e) => e.date >= recent).map((e) => e.id));
  const seen = new Set();
  const all = storiesToday(state, now, opts).filter((s) => {
    if (seen.has(s.key)) return false;
    seen.add(s.key);
    if (ALWAYS_AGAIN.includes(s.id)) return true;
    return !usedKeys.has(s.key) && !recentIds.has(s.id);
  });
  const rng = makeRng(`${today}|paper`);
  let headline = null;
  for (const id of QUEST_HEADLINES) {
    const list = all.filter((s) => s.id === id);
    if (list.length) {
      headline = pick(rng, list);
      break;
    }
  }
  // Then HEADS-UP (N54); then an ended experiment (N50) or a finding that just turned CLEAR (N48).
  if (!headline) headline = all.find((s) => s.id === 'N54') || all.find((s) => s.id === 'N50') || all.find((s) => s.id === 'N48' && s.newClear) || null;
  if (!headline) {
    const yesterday = dateKey(addDays(startOfDay(now), -1));
    const lastHead = log.find((e) => e.date === yesterday && e.slot === 'headline');
    const canLead = (s) => (s.cat === 'growth' || s.cat === 'analysis' || (s.cat === 'world' && s.canLead !== false) || (s.cat === 'rest' && REST_HEADLINES.includes(s.id)));
    let cats = ['growth', 'world', 'rest', 'analysis'].filter((c) => all.some((s) => s.cat === c && canLead(s)));
    const others = cats.filter((c) => !lastHead || c !== lastHead.cat);
    if (others.length) cats = others;
    if (cats.length) {
      const cat = pick(rng, cats);
      headline = pick(rng, all.filter((s) => s.cat === cat && canLead(s)));
    }
  }
  if (!headline) return null;
  let rest = all.filter((s) => s !== headline);
  const columns = [];
  const catsLeft = sample(rng, [...new Set(rest.map((s) => s.cat))].filter((c) => c !== headline.cat), 2);
  for (const c of catsLeft) {
    const s = pick(rng, rest.filter((x) => x.cat === c));
    columns.push(s);
    rest = rest.filter((x) => x !== s);
  }
  while (columns.length < 2 && rest.length) {
    const s = pick(rng, rest);
    columns.push(s);
    rest = rest.filter((x) => x !== s);
  }
  const briefs = sample(rng, rest, Math.min(2, rest.length));
  return { headline, columns, briefs };
}

/** The log entries of a paper (written when Start today closes it). */
export function paperLogEntries(paper, now) {
  const date = dateKey(now);
  const entry = (s, slot) => ({
    date, id: s.id, key: s.key, cat: s.cat, slot,
  });
  return [
    entry(paper.headline, 'headline'),
    ...paper.columns.map((s) => entry(s, 'column')),
    ...paper.briefs.map((s) => entry(s, 'brief')),
  ];
}

/** NO. n: the day the app was first opened is No. 1. */
export function paperNumber(player, now) {
  const first = player && player.firstOpenedAt ? new Date(player.firstOpenedAt) : now;
  return daysBetween(first, now) + 1;
}

/**
 * Is today's paper due? Not on the first day, not when it was shown today, not on a day with the
 * week start / new month / quarter / year screen (periodDay), and only when a story can lead.
 */
export function paperDay(state, now, periodDay) {
  const p = state.player;
  if (!p || !p.onboardingDone || !p.firstOpenedAt) return false;
  const today = dateKey(now);
  if (dateKey(new Date(p.firstOpenedAt)) >= today) return false;
  if (p.paperShown === today) return false;
  return !periodDay;
}
