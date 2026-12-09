// Finishing a practice (spec 5.3, 5.7, 6.4-6.21, 7.2-7.10).
// finishRecord() computes everything a finished practice changes. Nothing is saved here.

import { CONFIG } from '../config.js';
import {
  DAY, dateKey, hm, dayType,
} from '../time.js';
import { baseAnchor } from './anchors.js';
import { holdsTarget } from './experiments.js';
import { fmtValue } from '../format.js';
import { joinLv, allJoined, together } from './companionSim.js';
import {
  applyFindStart, applyPractice, atLeast, rankIndex, rankPreview,
} from './practice.js';
import {
  STAR, challengeValue, emptyChallenge, maybeEndPlateau, maybeStartPlateau,
  openAfterPass, ranksGained,
} from './challenge.js';
import {
  autoNumbers, drawFor, releasePending, revealDraws,
} from './vault.js';
import { DAY_KINDS, recordAt, recordDate } from './records.js';
import {
  dimLabel, practiceLv, ringOf, safeUntil, slotsOf,
} from './dims.js';
import { bumpStats, checkTitles, titleFeedItems } from './titles.js';
import { isCount, applyDone } from './count.js';

export function vaultActive(state) {
  return Boolean(state.player.vaultUnlocked) && !(state.settings && state.settings.vaultOn === false);
}

/** The rank text of a challenge result: "C", or "S ★2" for a star (C2, S25). */
export function rankLabel(talent) {
  return talent.rank === 'S' && talent.stars ? `S ★${talent.stars}` : talent.rank;
}

// Kinds that give the day's vault ticket and the jackpot share (not Quick, spec 7.7, 7.8).
const TICKET_KINDS = ['practice', 'challenge', 'findStart', 'checkIn'];

/**
 * kind: 'practice' | 'quick' | 'findStart' | 'challenge' | 'checkIn'
 * result: 'passed' | 'notYet' (practice, challenge, checkIn). value: the measured start (findStart).
 * feel: 'easy' | 'right' | 'hard' | null (kept only on a passed practice). note: What clicked.
 * Returns { error } or { record, talent, player, tickets, revealed, feedItems, companions, view }.
 */
export function finishRecord({
  state, id, kind, talent, result = null, value = null, checksMissed = [], feel = null, note = '', now,
}) {
  const at = now.getTime();
  const today = dateKey(now);
  const p = state.player;
  const player = { ...p };
  const view = {
    kind, talentId: talent.id, passed: result === 'passed', congrats: [],
  };
  const feedItems = [];
  let companions = [];
  let t = { ...talent, challenge: { ...emptyChallenge(), ...(talent.challenge || {}) } };
  let recordValue = talent.target;
  let challengeRank = null;
  let gained = null;
  let plateauEnded = false;
  let plateauWithCheck = false;
  // What a new rank or star gives (spec 7.3; Count talents too, 6.26): Mana, a keepsake each, a
  // slot the first time at C, the vault the first time at D, Keep going / Master it at S, C2.
  const rankRewards = (ranks, reachedS) => {
    view.gained = ranks.filter((x) => x !== STAR);
    player.mana = (player.mana || 0) + CONFIG.mana.perRank * ranks.length;
    view.rankMana = CONFIG.mana.perRank * ranks.length;
    // A keepsake for each rank or star (spec 7.3, 5.14): onto the shelf while it has room (free),
    // otherwise it waits in Showcase.
    const shelf = [...(p.shelf || [])];
    const fresh = ranks.map((rk) => {
      const kid = `${id}-${rk}`;
      const fits = shelf.length < CONFIG.room.shelfMax;
      if (fits) shelf.push(kid);
      return {
        id: kid, talentId: t.id, rank: rk === STAR ? 'S' : rk, stars: rk === STAR ? t.stars : 0, date: today, waiting: !fits,
      };
    });
    player.keepsakes = [...(p.keepsakes || []), ...fresh];
    player.shelf = shelf;
    view.keepsakesShelved = fresh.filter((k) => !k.waiting).length;
    // The first time a talent reaches C: one more slot in its part, up to 3 (spec 6.13).
    if (rankIndex(t.rank) >= rankIndex('C') && !t.reachedCAt) {
      t.reachedCAt = today;
      const dim = t.dimension;
      const old = slotsOf(p, dim);
      if (dim && old < CONFIG.talentSlots.max) {
        player.slots = { ...(p.slots || {}), [dim]: old + 1 };
        view.slots = { dimension: dim, old, new: old + 1 };
      }
    }
    if (!p.vaultUnlocked && rankIndex(t.rank) >= rankIndex('D')) {
      player.vaultUnlocked = true;
      view.vaultUnlocked = true;
    }
    view.rankNew = rankLabel(t);
    // Reaching S asks Keep going or Master it, once for each talent (spec 5.7, 6.26).
    if (reachedS && !t.masterAsked) {
      t.masterAsked = true;
      view.askMaster = true;
    }
    view.congrats.push({ kind: 'C2', vars: { talent: t.name, rank: rankLabel(t) } });
  };

  if (kind === 'practice' && isCount(talent)) {
    // Count (spec 6.26): Done adds one time (at most 2 a day); the rank goes up when the count
    // reaches it. No target, Easy, challenge, plateau or New best.
    const r = applyDone(state, t, at);
    t = r.talent;
    recordValue = t.count || 0;
    view.count = {
      old: talent.count || 0, new: t.count || 0, counted: r.counted,
    };
    if (r.gained.length || r.star) {
      gained = r.star ? [STAR] : r.gained;
      if (r.star) view.star = t.stars;
      view.rankOld = rankLabel(talent);
      view.passed = true;
      view.countRank = true;
      rankRewards(gained, r.gained.includes('S'));
    }
  } else if (kind === 'practice') {
    const passed = result === 'passed';
    const r = applyPractice(t, passed, at, { easy: passed && feel === 'easy', hold: holdsTarget(state.player, t.id) });
    t = r.talent;
    Object.assign(view, {
      old: r.old, new: r.new, changed: r.changed, eased: r.eased,
    });
    if (r.backTo !== null && r.backTo !== undefined) view.backTo = r.backTo; // S508 (spec 6.16)
    if (passed) {
      if (t.bestValue === null || t.bestValue === undefined || (atLeast(t, talent.target, t.bestValue) && talent.target !== t.bestValue)) {
        if (t.bestValue !== null && t.bestValue !== undefined) view.newBest = talent.target;
        t.bestValue = talent.target;
      }
      const atGoal = talent.target === talent.goal;
      t.starPassesAtGoal = atGoal ? (talent.starPassesAtGoal || 0) + 1 : 0;
      const before = t.challenge.openRank;
      t.challenge = openAfterPass(t, talent.target, t.starPassesAtGoal);
      if (t.challenge.openRank === STAR && before !== STAR) t.starPassesAtGoal = 0;
      if (r.changed) {
        const withCheck = Boolean(t.plateau && t.plateau.checkChanged);
        const e = maybeEndPlateau(t);
        t = e.talent;
        if (e.ended) {
          view.congrats.push({ kind: 'C4', vars: { talent: t.name } });
          plateauEnded = true;
          plateauWithCheck = withCheck;
        }
      }
    } else {
      t.starPassesAtGoal = 0;
      if (r.eased) {
        const started = maybeStartPlateau(t, r.old, today);
        if (started !== t) view.plateauStarted = true;
        t = started;
      }
    }
    if (t.challenge.failedAt) t.challenge.practicedSinceFail = true;
  } else if (kind === 'checkIn') {
    // A Mastered talent every 28 days (spec 6.24): at the goal; the target, streaks and rings
    // stay as they are. lastCheckIn starts the next 28 days.
    recordValue = t.goal;
    t.lastCheckIn = today;
  } else if (kind === 'quick') {
    // Count (6.26): a Quick adds nothing; it keeps the count as the record's value.
    recordValue = isCount(t) ? (t.count || 0) : (t.target !== null && t.target !== undefined ? t.target : t.estimate);
    if (t.challenge.failedAt) t.challenge = { ...t.challenge, practicedSinceFail: true };
  } else if (kind === 'findStart') {
    const r = applyFindStart(t, value);
    if (r.error) return { error: r.error };
    t = r.talent;
    recordValue = r.talent.target;
    view.startSet = { value: r.talent.target, n: r.n };
    if (r.awakened) {
      // After awakening: Target {old} -> {new} (S170), or S171 when it is the same (spec 6.17).
      Object.assign(view, {
        awakened: true, old: r.old, new: r.talent.target, changed: r.old !== r.talent.target,
      });
    }
  } else if (kind === 'challenge') {
    challengeRank = t.challenge.openRank;
    recordValue = challengeValue(t, challengeRank);
    view.rankOld = rankLabel(talent);
    view.challengeValue = recordValue;
    if (result === 'passed') {
      gained = ranksGained(t, challengeRank);
      if (challengeRank === STAR) {
        t.stars = (t.stars || 0) + 1;
        view.star = t.stars;
      } else {
        t.rank = challengeRank;
      }
      t.challenge = emptyChallenge();
      t.starPassesAtGoal = 0;
      rankRewards(gained, challengeRank === 'S');
    } else {
      t.challenge = {
        ...t.challenge, failedAt: today, practicedSinceFail: false, lastAttemptDate: today,
      };
    }
    if (result === 'passed') t.challenge.lastAttemptDate = today;
  }
  // A counted practice ends a run of missed scheduled days (spec 6.16).
  if (['practice', 'challenge', 'findStart'].includes(kind)) t.missedScheduled = 0;
  view.talentAfter = t;
  view.next = kind === 'checkIn' || isCount(t) ? null : t.target;
  view.preview = kind === 'quick' || kind === 'checkIn' || isCount(t) ? null : rankPreview(t);
  if (t.challenge && t.challenge.openRank && kind !== 'challenge') {
    view.preview = { key: t.challenge.openRank === STAR ? 'S211' : 'S180', vars: { rank: t.challenge.openRank } };
  }

  const record = {
    id,
    schema: 8,
    talentId: talent.id,
    kind,
    at,
    date: today,
    value: recordValue,
    result: ['practice', 'challenge', 'checkIn'].includes(kind) ? result : null,
    feel: kind === 'practice' && result === 'passed' && ['easy', 'right', 'hard'].includes(feel) ? feel : null,
    note: String(note || '').trim(),
    checksMissed,
    checks: (talent.checks || []).length, // checks the talent had (TI04 Clean Form)
    // For the analyses (spec 4.5, 7.14): the talent's anchor and the type of day.
    anchorId: baseAnchor(state, talent, dayType(now)),
    dayType: dayType(now),
    // The first counted record after this talent was eased one step (spec 4.5, 6.16).
    eased: Boolean(talent.awayEasedAt) && !state.sessions.some((r) => r.talentId === talent.id
      && DAY_KINDS.includes(r.kind) && recordAt(r) >= new Date(`${talent.awayEasedAt}T00:00`).getTime()),
  };
  // Count (6.26): whether this Done added to the count (the third of a day does not).
  if (isCount(talent) && kind === 'practice') {
    record.counted = view.count.counted;
    if (gained && gained.length) record.ranksGained = gained.map((rk) => (rk === STAR ? 'S' : rk));
  }
  if (kind === 'challenge') {
    record.challengeRank = challengeRank === STAR ? 'S' : challengeRank;
    record.star = challengeRank === STAR;
    record.ranksGained = gained ? gained.map((rk) => (rk === STAR ? 'S' : rk)) : [];
  }

  // Back after 7 days or more without any practice: C3 (spec 6.16).
  if (p.lastPracticedAt && at - p.lastPracticedAt >= CONFIG.returnAfterDays * DAY) {
    view.congrats.push({ kind: 'C3', vars: { talent: talent.name } });
  }
  player.lastPracticedAt = at;

  // The talent's part: Quick keeps it safe (S353); a new Lv for the first time (spec 6.21).
  const dim = t.dimension;
  const world = state.world ? structuredClone(state.world) : null;
  const touched = []; // ids of companion states changed by this practice
  const after = { ...state, talents: state.talents.map((x) => (x.id === t.id ? t : x)), sessions: [...state.sessions, record] };
  if (dim) {
    if (kind === 'quick') {
      // A Quick covers only its own day: no "Safe until" once the grace has ended (spec 6.5).
      const until = safeUntil(after, dim, now);
      view.safeUntil = until && dateKey(until) >= today ? until : null;
    }
    // A Quick on a part's last grace day kept its ring (TI23 Small Is Enough).
    if (kind === 'quick' && ringOf(state, dim, now).last) Object.assign(player, bumpStats(player, { quickSave: true }));
    const lvAfter = practiceLv(after, dim, now);
    // The part tile of the finish screen: only when the ring count grew this time (spec 5.3.2).
    const ringBefore = ringOf(state, dim, now);
    const ringAfter = ringOf(after, dim, now);
    view.dimension = {
      dim, old: ringBefore.lv, new: ringAfter.lv, ring: ringAfter, ringBefore,
      grew: ringAfter.count > ringBefore.count,
    };
    const first = { ...((p.dimFirstLv || {})[dim] || {}) };
    const reached = [];
    for (let lv = 1; lv <= lvAfter; lv += 1) {
      if (!first[lv]) {
        first[lv] = today;
        reached.push(lv);
      }
    }
    if (reached.length) {
      player.dimFirstLv = { ...(p.dimFirstLv || {}), [dim]: first };
      player.dimBestLv = { ...(p.dimBestLv || {}), [dim]: Math.max(((p.dimBestLv || {})[dim]) || 0, lvAfter) };
      player.mana = (player.mana || 0) + CONFIG.mana.firstLv * reached.length;
      view.firstLv = reached;
      for (const lv of reached) {
        view.congrats.push({ kind: 'C1', vars: { dimension: dimLabel(dim), lv } });
        feedItems.push({
          date: today, time: hm(now), type: 'you', companionId: null, key: 'S365', vars: { dimension: dimLabel(dim), lv },
        });
      }
      // More companions join each time a ring first reaches a new Lv (spec 7.9.1).
      if (world) {
        const joined = joinLv(world, player, dim, reached, today, hm(now));
        player.joinEvents = joined.joinEvents;
        if (joined.ids.length) {
          view.joined = joined.ids.length;
          view.newCompanions = joined.ids;
          view.allJoined = allJoined(world);
          if (view.allJoined) player.allJoinedAt = today;
          touched.push(...joined.ids);
          feedItems.push(...joined.feedItems);
        }
      }
    }
  }
  // Practiced together (spec 7.10.3): a formal practice and a companion of the part practiced today.
  if (world && dim && TICKET_KINDS.includes(kind)) {
    const tg = together(world, dim, today, state.feed || [], hm(now));
    touched.push(...tg.ids);
    feedItems.push(...tg.feedItems);
  }
  if (world) companions = world.companions.filter((c) => touched.includes(c.id));

  // Your vault ticket (spec 7.7): one on each practice day (not Quick); an undone one gives it back.
  const vault = vaultActive({ ...state, player });
  const counted = TICKET_KINDS.includes(kind);
  const tickets = [];
  const firstToday = !state.sessions.some((r) => TICKET_KINDS.includes(r.kind) && recordDate(r) === today);
  if (vault && counted) {
    const lucky = state.settings && state.settings.luckyNumbers;
    const numbers = lucky && lucky.length === 3 ? lucky.slice().sort((a, b) => a - b) : autoNumbers(`ticket|${id}|0`);
    const dayTicket = (state.tickets || []).some((x) => x.owner === 0 && (x.seq || 0) === 0 && dateKey(new Date(x.createdAt)) === today);
    if (!dayTicket) {
      tickets.push({
        draw: drawFor(at), owner: 0, numbers, createdAt: at, seq: 0,
      });
    }
  }

  // Draws revealed now (spec 7.8), then the jackpot share of the day.
  view.vaultLines = [];
  let revealed = [];
  if (counted) {
    const unrevealed = (state.draws || []).filter((d) => !d.revealed).sort((a, b) => a.draw - b.draw);
    if (unrevealed.length) {
      const rv = revealDraws(player, unrevealed);
      Object.assign(player, rv.player);
      view.vaultLines.push(...rv.lines);
      revealed = unrevealed.map((d) => ({ ...d, revealed: true }));
    }
    if (firstToday) {
      const rel = releasePending(player, today);
      if (rel) {
        Object.assign(player, rel.player);
        view.jackpotLine = rel.line;
      }
    }
  }

  if (gained && gained.length) {
    // A Count talent has no challenge value: S659 tells the times (6.26).
    feedItems.push(isCount(t) ? {
      date: today, time: hm(now), type: 'you', companionId: null, key: 'S659', vars: { talent: t.name, rank: rankLabel(t), n: t.count },
    } : {
      date: today, time: hm(now), type: 'you', companionId: null, key: 'S25', vars: { talent: t.name, rank: rankLabel(t), value: fmtValue(t, recordValue) },
    });
  }
  // Titles earned by this practice (spec 7.12): saved with it, so Undo takes them back.
  Object.assign(player, bumpStats(player, { plateauEnded, withCheck: plateauWithCheck }));
  const tc = checkTitles({ ...after, player }, now);
  if (tc.earned.length) {
    Object.assign(player, tc.player);
    feedItems.push(...titleFeedItems(tc.earned, now, hm(now)));
    view.titles = tc.earned;
  } else if (tc.changed) Object.assign(player, tc.player);
  view.manaGained = (player.mana || 0) - (p.mana || 0);
  view.manaTotal = player.mana || 0;

  return {
    record, talent: t, player, tickets, revealed, feedItems, companions, view,
  };
}
