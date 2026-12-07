// Companion world simulation (spec 7.9), feed selection (7.11) and congratulations (7.10).
//
// Each day is computed from the state at the end of the previous day plus random numbers seeded by
// the date (and companion id). Catching up 30 days at once therefore gives exactly the same result
// as opening the app every day (acceptance 7). Companions never react to what you do.

import { CONFIG } from '../config.js';
import { COMPANIONS, EVENTS } from '../data/companions.js';
import { makeRng, pick, randInt, sample } from '../rng.js';
import { addDays, dateKey, fromDateKey } from '../time.js';

const RANKS = CONFIG.ranks;
const RANDOM_EVENTS = ['E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'E07', 'E08', 'E09', 'E10'];
// Sleep companions never have E07-E09 (spec 7.9).
const SLEEP_EVENTS = RANDOM_EVENTS.filter((k) => !['E07', 'E08', 'E09'].includes(k));
const GROW_RANKS = ['B', 'A', 'S']; // watching him grow (spec 7.10.3)
const PRACTICE_MINUTES = [15, 15, 30, 45];

const nextDay = (key) => dateKey(addDays(fromDateKey(key), 1));
const plusDays = (key, n) => dateKey(addDays(fromDateKey(key), n));
const isDown = (key) => EVENTS[key] && EVENTS[key].kind === 'down';
const daysFrom = (a, b) => Math.round((fromDateKey(b) - fromDateKey(a)) / 86400000);

/** The highest rank a companion can reach: S for fast growers, B for the others (spec 7.9 item 5). */
export const capOf = (c) => (c.growth === 'fast' ? 'S' : CONFIG.companions.maxRank);
export const atCap = (c, rank) => RANKS.indexOf(rank) >= RANKS.indexOf(capOf(c));

/** The talent a companion state is on now (spec 4.10 talentIndex). */
export const talentIndexOf = (s) => (s && s.talentIndex) || 0;

// ---- Joining in batches (spec 7.9.1) ----

const ALL_IDS = COMPANIONS.map((c) => c.id);
const TONES = ['gentle', 'brief', 'firedUp'];

/** The old order (before data v10): the first 3, then the rest shuffled by the first-open day. */
export function legacyJoinOrder(startDay) {
  const rest = ALL_IDS.filter((id) => id > 3);
  return [1, 2, 3, ...sample(makeRng(`join|${startDay}`), rest, rest.length)];
}

/** The 30 shuffled by the full first-open time in ms (spec 7.9.1). */
export function shuffledOrder(firstOpenedAt) {
  return sample(makeRng(`order|${firstOpenedAt}`), ALL_IDS, ALL_IDS.length);
}

/**
 * The first meeting (spec 7.9.1): going through the order from the front, the first 3 that
 * together have one of each tone, at least one with attendance <= 70 %, at least one fast grower
 * or starting at E, and at least one of the part of your first talent (skipped without one).
 * Returns the order with those 3 moved to the front.
 */
export function withFirstThree(order, dim = null) {
  const c = (id) => COMPANIONS[id - 1];
  const fits = (ids) => {
    const list = ids.map(c);
    return TONES.every((t) => list.some((x) => x.tone === t))
      && list.some((x) => x.attendance <= 0.7)
      && list.some((x) => x.growth === 'fast' || x.startRank === 'E')
      && (!dim || list.some((x) => x.dimension === dim));
  };
  for (let k = 2; k < order.length; k += 1) {
    for (let j = 1; j < k; j += 1) {
      for (let i = 0; i < j; i += 1) {
        const three = [order[i], order[j], order[k]];
        if (fits(three)) return [...three, ...order.filter((id) => !three.includes(id))];
      }
    }
  }
  return order.slice();
}

/** A fresh companion state: not joined yet (4.10). */
export function freshCompanion(c, startDay) {
  return {
    id: c.id,
    rank: c.startRank,
    rankSince: startDay,
    rankDays: 0,
    event: null,
    joinedAt: null,
    metAt: null,
    rankAtJoin: null,
    rankLog: [],
    talentIndex: 0,
    capSince: null,
    pastTalents: [],
    nextFrom: null,
    togetherCount: 0,
    togetherShown: 0,
    grewShown: [],
    firstPracticeAt: null,
  };
}

/** Fresh world state, starting the day the app was first opened. Nobody has joined yet. */
export function initialWorld(startDay) {
  return {
    global: {
      id: 'global', simulatedThrough: plusDays(startDay, -1), longWeekendEnd: null, startDay, togetherThrough: null,
    },
    companions: COMPANIONS.map((c) => freshCompanion(c, startDay)),
  };
}

/** Someone joins: from today they are simulated, starting at their start rank (spec 7.9). */
function join(world, id, day, metAt) {
  const c = COMPANIONS[id - 1];
  const s = world.companions[id - 1];
  Object.assign(s, {
    joinedAt: day,
    metAt,
    rank: c.startRank,
    rankAtJoin: c.startRank,
    rankSince: day,
    rankDays: 0,
    event: null,
    rankLog: [],
    talentIndex: 0,
    pastTalents: [],
    nextFrom: null,
    // Someone who starts at his highest rank is at it from the day he joins (7.9 item 5).
    capSince: atCap(c, c.startRank) ? day : null,
  });
}

/**
 * The first meeting at first use (spec 5.17 step 5, 7.9.1): the order is set and the first 3 join
 * today. Changes the world in place; returns the new order.
 */
export function joinFirst(world, firstOpenedAt, firstDim, day) {
  const order = withFirstThree(shuffledOrder(firstOpenedAt), firstDim);
  for (const id of order.slice(0, CONFIG.companions.joinFirst)) join(world, id, day, 'first');
  return order;
}

/**
 * How many join this time (spec 7.9.1 item 2): rolled 1 / 2 / 3 (55 / 35 / 10 %), kept between the
 * least that still lets everyone join by event 18 and min(3, left); all who are left from event 18.
 */
export function batchSize(rng, left, events) {
  const cfg = CONFIG.companions;
  if (!left) return 0;
  if (events >= cfg.joinDeadline) return left;
  const least = Math.max(1, left - cfg.joinPerLv * (cfg.joinDeadline - events));
  if (least > cfg.joinPerLv) return least;
  const roll = rng();
  let n = 1;
  let acc = 0;
  for (let i = 0; i < cfg.batchOdds.length; i += 1) {
    acc += cfg.batchOdds[i];
    if (roll < acc) { n = i + 1; break; }
    n = i + 1;
  }
  return Math.max(least, Math.min(n, Math.min(cfg.joinPerLv, left)));
}

/**
 * A ring first reached a new Lv (spec 7.9.1): joinEvents + 1 and a batch joins today, one of that
 * part first, the others by companionOrder. Changes the world in place. Returns
 * { ids, joinEvents }.
 */
export function joinBatch(world, player, dim, lv, day) {
  const order = player.companionOrder || ALL_IDS;
  const events = (player.joinEvents || 0) + 1;
  const waiting = order.filter((id) => !world.companions[id - 1].joinedAt);
  const n = batchSize(makeRng(`batch|${player.firstOpenedAt}|${events}`), waiting.length, events);
  const ids = [];
  const same = waiting.find((id) => COMPANIONS[id - 1].dimension === dim);
  if (n && same) ids.push(same);
  for (const id of waiting) if (ids.length < n && !ids.includes(id)) ids.push(id);
  for (const id of ids) join(world, id, day, { dimension: dim, lv });
  return { ids, joinEvents: events };
}

/**
 * A ring first reached one or more new Lv: one batch for each (spec 7.9.1). player supplies
 * companionOrder, joinEvents and firstOpenedAt. Returns { ids, joinEvents, feedItems } with one
 * S526 for each new companion.
 */
export function joinLv(world, player, dim, lvs, day, time) {
  let ids = [];
  let events = player.joinEvents || 0;
  for (const lv of lvs) {
    const out = joinBatch(world, { ...player, joinEvents: events }, dim, lv, day);
    events = out.joinEvents;
    ids = ids.concat(out.ids);
  }
  const feedItems = ids.map((id) => ({
    date: day, time, type: 'you', companionId: null, key: 'S526', vars: { companion: id },
  }));
  return { ids, joinEvents: events, feedItems };
}

/**
 * You and the joined companions of a part both practiced on a day (spec 7.10.3): togetherCount + 1
 * (once a day each). At 30 / 100 / 300 a milestone S544 goes into the feed. Changes the world in
 * place; items: feed items of that day. Returns { ids, feedItems }.
 */
export function together(world, dim, day, items, time) {
  const did = new Set(items.filter((x) => x.date === day && x.type === 'practice').map((x) => x.companionId));
  const ids = [];
  const feedItems = [];
  for (const s of world.companions) {
    if (!isJoined(s, day) || COMPANIONS[s.id - 1].dimension !== dim || !did.has(s.id) || s.togetherLast === day) continue;
    s.togetherCount = (s.togetherCount || 0) + 1;
    s.togetherLast = day;
    ids.push(s.id);
    if (CONFIG.companions.togetherMilestones.includes(s.togetherCount) && (s.togetherShown || 0) < s.togetherCount) {
      s.togetherShown = s.togetherCount;
      feedItems.push({
        date: dateKey(new Date()), time, type: 'you', companionId: null, key: 'S544', vars: { companion: s.id, n: s.togetherCount },
      });
    }
  }
  return { ids, feedItems };
}

/**
 * The sleep companion line (spec 7.10.2): last night was on time and a joined sleep companion kept
 * their bedtime that night too. Once a week (Sunday to Saturday): each qualifying night shows it
 * by seed (40 %), Saturday always; a different companion from last time.
 * Returns { companionId, week } or null.
 */
export function sleptTogether(world, player, night, items, now) {
  const week = sundayOf(now);
  const last = player.sleepTogetherWeek || null;
  if (last && last.week === week) return null;
  const did = new Set(items.filter((x) => x.date === night && x.type === 'practice').map((x) => x.companionId));
  let list = world.companions.filter((s) => isJoined(s, night) && COMPANIONS[s.id - 1].dimension === 'sleep' && did.has(s.id));
  if (last && list.length > 1) list = list.filter((s) => s.id !== last.companionId);
  if (!list.length) return null;
  const r = makeRng(`sleepline|${dateKey(now)}`);
  if (now.getDay() !== 6 && r() >= CONFIG.companions.sleepTogetherChance) return null;
  return { companionId: pick(r, list).id, week };
}

const sundayOf = (now) => dateKey(addDays(fromDateKey(dateKey(now)), -now.getDay()));

export const isJoined = (s, day) => Boolean(s && s.joinedAt && s.joinedAt <= day);
export const allJoined = (world) => Boolean(world) && world.companions.every((s) => s.joinedAt);

/** Joined companion states in the order they joined (earliest first; same day: companionOrder). */
export function joinedInOrder(world, order = null) {
  const ord = order || ALL_IDS;
  return world.companions
    .filter((s) => s.joinedAt)
    .sort((a, b) => (a.joinedAt === b.joinedAt ? ord.indexOf(a.id) - ord.indexOf(b.id) : (a.joinedAt < b.joinedAt ? -1 : 1)));
}

/** Simulate one day in place. Returns the feed items of that day. */
export function simulateDay(day, world) {
  const items = [];
  const cfg = CONFIG.companions;
  const g = world.global;

  // Whole-world events: long weekend (3 days) and typhoon day (July-September).
  const gr = makeRng(`${day}|global`);
  let globalMult = 1;
  const longWeekendActive = g.longWeekendEnd && day < g.longWeekendEnd;
  if (!longWeekendActive && gr() < cfg.longWeekendChancePerDay) {
    g.longWeekendEnd = plusDays(day, EVENTS.E14.days[0]);
    items.push({ date: day, time: '00:00', type: 'event', companionId: null, key: 'E14', variant: gr() < 0.5 ? 0 : 1 });
  }
  if (g.longWeekendEnd && day < g.longWeekendEnd) globalMult *= EVENTS.E14.multiplier;
  const month = fromDateKey(day).getMonth() + 1;
  if (cfg.typhoonMonths.includes(month) && gr() < cfg.typhoonChancePerDay) {
    globalMult *= EVENTS.E15.multiplier;
    items.push({ date: day, time: '00:00', type: 'event', companionId: null, key: 'E15', variant: gr() < 0.5 ? 0 : 1 });
  }

  // End events whose time is over (return / breakthrough on that day).
  for (const s of world.companions) {
    if (s.event && day >= s.event.end) {
      if (isDown(s.event.key)) items.push({ date: day, time: '00:00', type: 'return', companionId: s.id, key: 'E13', variant: makeRng(`${day}|${s.id}|back`)() < 0.5 ? 0 : 1, vars: { ti: talentIndexOf(s) } });
      if (s.event.key === 'E10') items.push({ date: day, time: '00:00', type: 'breakthrough', companionId: s.id, key: 'E11', variant: makeRng(`${day}|${s.id}|back`)() < 0.5 ? 0 : 1, vars: { ti: talentIndexOf(s) } });
      s.event = null;
    }
  }
  let downCount = world.companions.filter((s) => s.event && isDown(s.event.key)).length;

  // The day after someone joined, an old companion says hi (S540; chosen by seed, spec 7.9.1).
  const yesterday = plusDays(day, -1);
  for (const s of world.companions) {
    if (s.joinedAt !== yesterday) continue;
    const old = world.companions.filter((o) => o.joinedAt && o.joinedAt < yesterday);
    if (!old.length) continue;
    const r = makeRng(`${day}|${s.id}|hi`);
    const who = pick(r, old);
    items.push({
      date: day, time: COMPANIONS[who.id - 1].preferredTime, type: 'welcome', companionId: who.id, key: 'S540', vars: { newId: s.id },
    });
  }

  for (const c of COMPANIONS) {
    const s = world.companions[c.id - 1];
    if (!isJoined(s, day)) continue; // not joined yet: not simulated
    const sleeper = c.dimension === 'sleep';
    const r = makeRng(`${day}|${c.id}`);
    // The day after mastering: the next talent from Rank E (spec 7.9 item 6).
    if (s.nextFrom && day >= s.nextFrom) startNext(s, s.nextFrom);
    const ti = talentIndexOf(s);

    // New event?
    if (!s.event && r() < cfg.eventChancePerDay) {
      const key = pick(r, sleeper ? SLEEP_EVENTS : RANDOM_EVENTS);
      const def = EVENTS[key];
      const days = randInt(r, def.days[0], def.days[1]);
      const variant = r() < 0.5 ? 0 : 1;
      if (!(isDown(key) && downCount >= cfg.maxDownEventsAtOnce)) {
        s.event = { key, start: day, end: plusDays(day, days) };
        if (isDown(key)) downCount += 1;
        items.push({ date: day, time: '00:00', type: 'event', companionId: c.id, key, variant, vars: { ti } });
      }
    }

    // Practiced today?
    const ev = s.event ? EVENTS[s.event.key] : null;
    const chance = Math.min(cfg.attendanceCap, c.attendance * (ev ? ev.multiplier : 1) * globalMult);
    const practiced = r() < chance;
    const minutes = pick(r, PRACTICE_MINUTES);
    const variant = r() < 0.5 ? 0 : 1;
    if (!practiced) continue;
    // The first practice after joining is marked (S527, spec 7.11).
    const first = !s.firstPracticeAt;
    if (first) s.firstPracticeAt = day;
    items.push({
      date: day, time: c.preferredTime, type: 'practice', companionId: c.id, key: sleeper ? 'E17' : 'E16', variant, vars: first ? { min: minutes, first: true, ti } : { min: minutes, ti },
    });

    // Growth (paused during a plateau; faster with a new teacher; capped at Rank B).
    if (ev && ev.growthPaused) continue;
    // Fast growers can reach S, each rank from B on taking twice as long; others stop at B.
    if (atCap(c, s.rank)) continue;
    s.rankDays += ev && ev.growthBoost ? cfg.newTeacherGrowthBoost : 1;
    const slow = RANKS.indexOf(s.rank) >= RANKS.indexOf('B') ? cfg.highRankWeeksFactor : 1;
    const need = cfg.growthWeeks[c.growth] * 7 * c.attendance * slow;
    if (s.rankDays >= need) {
      s.rank = RANKS[RANKS.indexOf(s.rank) + 1];
      s.rankDays = 0;
      s.rankSince = day;
      s.rankLog = [...(s.rankLog || []), { date: day, rank: s.rank, talentIndex: ti }].slice(-CONFIG.companions.rankLogMax);
      if (atCap(c, s.rank)) s.capSince = day;
      items.push({ date: day, time: c.preferredTime, type: 'rankUp', companionId: c.id, key: 'E12', variant, vars: { rank: s.rank, ti } });
      // Watching him grow (spec 7.10.3): B, A, S above his rank when you met, once each.
      const grew = s.grewShown || [];
      if (GROW_RANKS.includes(s.rank) && s.rankAtJoin && RANKS.indexOf(s.rank) > RANKS.indexOf(s.rankAtJoin) && !grew.includes(s.rank)) {
        s.grewShown = [...grew, s.rank];
        items.push({
          date: day, time: c.preferredTime, type: 'you', companionId: null, key: 'S545', vars: { companion: c.id, old: s.rankAtJoin, rank: s.rank },
        });
      }
    }
  }
  // Mastered (spec 7.9 item 6): 56 days at the highest rank, no event going on, and not on the
  // 3rd talent yet. E18 today; the next talent starts tomorrow (startNext).
  for (const c of COMPANIONS) {
    const s = world.companions[c.id - 1];
    if (!isJoined(s, day) || s.nextFrom || s.event || !s.capSince) continue;
    const ti = talentIndexOf(s);
    if (ti >= c.next.length || daysFrom(s.capSince, day) < cfg.masterDays) continue;
    const prev = (s.pastTalents || [])[ti - 1];
    const from = prev ? nextDay(prev.to) : s.joinedAt;
    s.pastTalents = [...(s.pastTalents || []), { index: ti, rank: s.rank, from, to: day }];
    s.nextFrom = nextDay(day);
    items.push({
      date: day, time: c.preferredTime, type: 'mastered', companionId: c.id, key: 'E18', variant: makeRng(`${day}|${c.id}|next`)() < 0.5 ? 0 : 1, vars: { ti, next: ti + 1 },
    });
  }
  g.simulatedThrough = day;
  return items;
}

/**
 * The next talent (spec 7.9 item 6): talentIndex + 1 at Rank E, this rank counted from day, no cap
 * yet, and rankAtJoin E (you watch him start over, 7.10.3: B / A / S can be announced again).
 */
function startNext(s, day) {
  Object.assign(s, {
    talentIndex: talentIndexOf(s) + 1,
    rank: RANKS[0],
    rankSince: day,
    rankDays: 0,
    capSince: null,
    rankAtJoin: RANKS[0],
    grewShown: [],
    nextFrom: null,
  });
}

/** Simulate from the day after simulatedThrough up to and including today. Returns new feed items. */
export function catchUp(world, today) {
  const items = [];
  for (let day = nextDay(world.global.simulatedThrough); day <= today; day = nextDay(day)) {
    items.push(...simulateDay(day, world));
  }
  return items;
}

// ---- Feed (spec 7.11) ----

// Companion items picked first when a day has more than 5: events, mastered (E18) and companion jackpots,
// then rank-ups, then returns (breakthroughs count as returns), welcomes, then practices drawn by seed.
const ORDER = [['event', 'mastered', 'jackpot'], ['rankUp'], ['return', 'breakthrough'], ['welcome']];

/** One day of the feed: all your milestones plus up to 5 companion items, newest first. */
export function selectFeed(items, day) {
  const limit = CONFIG.feed.perDay;
  const out = [];
  for (const types of ORDER) {
    for (const it of items.filter((x) => types.includes(x.type))) if (out.length < limit) out.push(it);
  }
  // Practices drawn by seed; first practices of new companions first (spec 7.11).
  const practices = items.filter((x) => x.type === 'practice');
  const firsts = practices.filter((x) => x.vars && x.vars.first);
  for (const it of firsts) if (out.length < limit) out.push(it);
  const others = practices.filter((x) => !(x.vars && x.vars.first));
  out.push(...sample(makeRng(`${day}|feed`), others, Math.max(0, limit - out.length)));
  out.push(...items.filter((x) => x.type === 'you'));
  return out.sort((a, b) => b.time.localeCompare(a.time) || (a.companionId || 0) - (b.companionId || 0));
}

// ---- Congratulations (spec 7.10) ----

/**
 * 1-3 companions (C6: exactly 2), chosen by seed from the joined ones who practiced today and are
 * not in a down event; when there are none, from all joined companions (spec 7.10).
 * todayItems: feed items of today; world: current state; count: a fixed number, or null.
 */
export function congratulators(seedText, todayItems, world, count = null) {
  const practiced = new Set(todayItems.filter((x) => x.type === 'practice').map((x) => x.companionId));
  const joined = COMPANIONS.filter((c) => world.companions[c.id - 1] && world.companions[c.id - 1].joinedAt);
  let eligible = joined.filter((c) => {
    const s = world.companions[c.id - 1];
    return practiced.has(c.id) && !(s.event && isDown(s.event.key));
  });
  if (!eligible.length) eligible = joined;
  if (!eligible.length) return [];
  const r = makeRng(seedText);
  const n = count || randInt(r, CONFIG.companions.congratsMin, CONFIG.companions.congratsMax);
  return sample(r, eligible, n);
}

/**
 * The together line (spec 7.10.1): a joined companion of the same part who practiced today at a
 * preferred time before now, chosen by seed. Returns the companion or null.
 */
export function practicedTogether(seedText, dim, todayItems, world, nowHm) {
  if (!dim || !world) return null;
  const ids = new Set(todayItems.filter((x) => x.type === 'practice' && x.time <= nowHm).map((x) => x.companionId));
  const list = COMPANIONS.filter((c) => c.dimension === dim && ids.has(c.id)
    && world.companions[c.id - 1] && world.companions[c.id - 1].joinedAt);
  if (!list.length) return null;
  return sample(makeRng(seedText), list, 1)[0];
}

/** Days practiced in the last 7 days (oldest first), from practice items. */
export function lastSevenDays(companionId, items, today) {
  const days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const day = plusDays(today, -i);
    days.push({ day, practiced: items.some((x) => x.date === day && x.companionId === companionId && x.type === 'practice') });
  }
  return days;
}
