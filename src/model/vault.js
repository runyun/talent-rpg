// System Vault (spec 7.7, 7.8): draws, tickets, pool, prizes, reveal.
//
// When draws open (spec 7.7, 4.15 item 5):
// - Before data v7, draw k opened at 00:00 local time on 2026-01-01 + 3k days (draw 1 = 2026-01-04).
// - From the schedule point { draw, date } (set by the v7 migration, or at the first open of a new
//   install), draws open every Monday and Thursday at 00:00: `draw` on `date`, draw + 1 on the next
//   Monday or Thursday, and so on. Earlier draws keep their old dates.
// - Every computed draw stores its date and time, so re-checks use the stored values.
// A ticket belongs to the first draw after the moment it was made.
// Pool of draw k = pool left after draw k-1 + number of tickets of draw k (each ticket adds 1 Mana).
// Everything is reproducible: numbers come from SHA-256 of the draw date and its tickets.

import { CONFIG } from '../config.js';
import { makeRng } from '../rng.js';
import {
  at, dateKey, fromDateKey, addDays, isoWeekday,
} from '../time.js';

const V = CONFIG.vault;
const EPOCH = V.epoch.split('T')[0];

/** Date of draw k in the schedule before data v7 (every 3 days). */
export function oldDrawDate(k) {
  return dateKey(addDays(fromDateKey(EPOCH), V.everyDays * k));
}

/** The first Monday or Thursday strictly after time t (ms), as 'YYYY-MM-DD'. */
export function nextDrawDay(t) {
  let d = addDays(fromDateKey(dateKey(new Date(t))), 1);
  while (!V.drawWeekdays.includes(isoWeekday(d))) d = addDays(d, 1);
  return dateKey(d);
}

/** The draw a ticket made at time t belongs to in the old schedule. */
export function oldDrawFor(t) {
  const time = (k) => at(oldDrawDate(k), '00:00').getTime();
  let k = Math.max(1, Math.floor((t - time(0)) / (V.everyDays * 86400000)));
  while (time(k) <= t) k += 1;
  while (k > 1 && time(k - 1) > t) k -= 1;
  return k;
}

// The schedule point { draw, date }; set from the stored vault state at startup.
let schedule = null;

export function setDrawSchedule(point) {
  schedule = point && point.draw ? { draw: point.draw, date: point.date } : null;
}

/** Schedule point for a new install: the first Monday or Thursday after the first open. */
export function firstSchedule(firstOpenedAt) {
  return { draw: oldDrawFor(firstOpenedAt), date: nextDrawDay(firstOpenedAt) };
}

export function drawDate(k) {
  if (!schedule || k < schedule.draw) return oldDrawDate(k);
  let d = fromDateKey(schedule.date);
  for (let i = schedule.draw; i < k; i += 1) {
    d = addDays(d, 1);
    while (!V.drawWeekdays.includes(isoWeekday(d))) d = addDays(d, 1);
  }
  return dateKey(d);
}

export function drawTime(k) {
  return at(drawDate(k), '00:00').getTime();
}

/** The draw a ticket made at time t (ms) belongs to: the first draw strictly after t. */
export function drawFor(t) {
  if (!schedule || t < at(oldDrawDate(schedule.draw - 1), '00:00').getTime()) {
    const k = oldDrawFor(t);
    if (!schedule || k < schedule.draw) return k;
  }
  let k = schedule.draw;
  while (drawTime(k) <= t) k += 1;
  return k;
}

/** 3 different numbers from 1-14, sorted, picked by a seeded generator. */
export function autoNumbers(seedText) {
  const r = makeRng(seedText);
  const out = [];
  while (out.length < V.numbersPerTicket) {
    const n = 1 + Math.floor(r() * V.numberMax);
    if (!out.includes(n)) out.push(n);
  }
  return out.sort((a, b) => a - b);
}

/** Tickets in the order used for the draw text: owner (you = 0, companions 1-30), then time. */
export function sortTickets(tickets) {
  return tickets.slice().sort((a, b) => a.owner - b.owner || a.createdAt - b.createdAt || (a.seq || 0) - (b.seq || 0));
}

/** The exact text that is hashed for a draw on `date` (shown on the verification page). */
export function drawText(date, tickets) {
  return [date, ...sortTickets(tickets).map((t) => `${t.owner}-${t.createdAt}-${t.seq || 0}-${t.numbers.join('.')}`)].join('|');
}

async function sha256(bytes) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
}

/**
 * Winning numbers (spec 7.8): SHA-256 of the draw text; read bytes in order, skip bytes >= 252,
 * take (byte mod 14) + 1, skip repeats, stop at 3. If the bytes run out, hash the hash again.
 */
export async function drawNumbers(k, tickets, date = drawDate(k)) {
  let bytes = await sha256(new TextEncoder().encode(drawText(date, tickets)));
  const out = [];
  for (;;) {
    for (const b of bytes) {
      if (b >= 252) continue;
      const n = (b % V.numberMax) + 1;
      if (!out.includes(n)) out.push(n);
      if (out.length === V.numbersPerTicket) return out;
    }
    bytes = await sha256(bytes);
  }
}

export function matches(ticket, numbers) {
  return ticket.numbers.filter((n) => numbers.includes(n)).length;
}

/** A prize ticket always gives 10 Mana (spec 7.8). */
function prizeFor() {
  return { type: 'mana', n: V.prizeMana };
}

/**
 * Compute one draw. tickets: all tickets of draw k. carry: pool left after the previous draw.
 * Returns the draw record and the pool left after it.
 */
export async function computeDraw(k, tickets, carry) {
  const date = drawDate(k);
  const numbers = await drawNumbers(k, tickets, date);
  const poolBefore = carry + tickets.length;
  const winners = tickets.filter((t) => matches(t, numbers) === 3);
  const share = winners.length ? Math.floor(poolBefore / winners.length) : 0;
  const poolAfter = winners.length ? poolBefore - share * winners.length : poolBefore;
  const mine = tickets.filter((t) => t.owner === 0);
  const record = {
    draw: k,
    date,
    at: at(date, '00:00').getTime(),
    numbers,
    poolBefore,
    poolAfter,
    ticketCount: tickets.length,
    jackpotOwners: winners.map((t) => t.owner),
    share,
    you: {
      tickets: mine.length,
      jackpots: winners.filter((t) => t.owner === 0).length,
      prizes: mine.filter((t) => matches(t, numbers) === 2).map(() => prizeFor()),
    },
    revealed: mine.length === 0, // nothing to tell when you had no ticket
  };
  return { record, carry: poolAfter };
}

/**
 * Apply unrevealed draws to the player at reveal time (spec 7.8): prizes (Mana x10 for each
 * ticket with 2 numbers) and jackpots (50 now, the rest later; the jackpot screen waits in
 * pendingJackpotScreen). Returns { player, lines: [{ label, key, vars, balls }], jackpotNow }.
 * One draw: its line (S481 with S42, or S41). Two or more: one line S44. Never "almost".
 */
export function revealDraws(player, draws) {
  const p = {
    ...player,
    jackpotPayout: { ...(player.jackpotPayout || { remaining: 0, lastPaidDate: null }) },
    pendingJackpotScreen: [...(player.pendingJackpotScreen || [])],
  };
  let prizeCount = 0;
  let jackpotNow = 0;
  const single = [];
  for (const d of draws) {
    const share = d.you.jackpots * (d.share || 0);
    if (share > 0) {
      const now = Math.min(V.jackpotNow, share);
      p.mana = (p.mana || 0) + now;
      jackpotNow += now;
      p.jackpotPayout.remaining += share - now;
      p.pendingJackpotScreen.push({ draw: d.draw, amount: share });
    }
    const prizes = d.you.prizes.length;
    if (prizes) {
      p.mana = (p.mana || 0) + prizes * V.prizeMana;
      prizeCount += prizes;
    }
    if (draws.length === 1) {
      if (prizes) {
        single.push({
          label: { key: 'S481', vars: { draw: d.draw } },
          key: 'S42',
          vars: { m: prizes * V.prizeMana },
          numbers: d.numbers,
        });
      } else if (!share) {
        single.push({ key: 'S41', vars: { draw: d.draw } });
      }
    }
  }
  const lines = draws.length > 1 ? [{ key: 'S44', vars: { count: draws.length, x: prizeCount } }] : single;
  return { player: p, lines, jackpotNow };
}

/**
 * Catch up the vault (spec 7.8 "every open"): turn companion practices into tickets, then compute
 * every draw that is due. Draw k is computed only after the companions are simulated through the
 * day before it, so no ticket of draw k can arrive later.
 * vault: { id: 'state', startDraw, lastDraw, carry, ticketedThrough } or null.
 * Returns { vault, newTickets, draws, feedItems }.
 */
export async function vaultCatchUp({ vault, world, practices, tickets, firstOpenedAt, now }) {
  let v = vault ? { ...vault } : null;
  if (!v) {
    const point = firstSchedule(firstOpenedAt);
    setDrawSchedule(point);
    v = {
      id: 'state',
      startDraw: point.draw,
      lastDraw: point.draw - 1,
      carry: 0,
      ticketedThrough: dateKey(addDays(new Date(firstOpenedAt), -1)),
      schedule: point,
    };
  }
  const newTickets = [];
  if (world) {
    const through = world.global.simulatedThrough;
    const fresh = practices
      .filter((x) => x.date > v.ticketedThrough && x.date <= through)
      .sort((a, b) => a.date.localeCompare(b.date) || a.companionId - b.companionId);
    for (const x of fresh) {
      const createdAt = at(x.date, x.time).getTime();
      const draw = drawFor(createdAt);
      if (draw < v.startDraw) continue;
      newTickets.push({ draw, owner: x.companionId, numbers: autoNumbers(`ticket|${x.date}|${x.companionId}`), createdAt, seq: 0 });
    }
    v.ticketedThrough = through > v.ticketedThrough ? through : v.ticketedThrough;
  }

  const all = tickets.concat(newTickets);
  const draws = [];
  const feedItems = [];
  for (let k = v.lastDraw + 1; drawTime(k) <= now.getTime(); k += 1) {
    const dayBefore = dateKey(addDays(fromDateKey(drawDate(k)), -1));
    if (!world || world.global.simulatedThrough < dayBefore) break;
    // eslint-disable-next-line no-await-in-loop
    const { record, carry } = await computeDraw(k, all.filter((t) => t.draw === k), v.carry);
    draws.push(record);
    v.carry = carry;
    v.lastDraw = k;
    for (const owner of record.jackpotOwners.filter((o) => o > 0)) {
      feedItems.push({ date: record.date, time: '00:00', type: 'jackpot', companionId: owner, key: 'S46', vars: { draw: k, pool: record.share } });
    }
  }
  return { vault: v, newTickets, draws, feedItems };
}

/** Pool shown now: left after the last draw + tickets of the next draw made so far. */
export function currentPool(vault, tickets, now) {
  if (!vault) return 0;
  const next = vault.lastDraw + 1;
  return vault.carry + tickets.filter((t) => t.draw === next && t.createdAt <= now.getTime()).length;
}

/**
 * The jackpot share still to pay (spec 7.8): 10 on each practice day (the first practice of the
 * day that is not Quick). Returns null, or { player, line: S45 }.
 */
export function releasePending(player, today) {
  const pay = player.jackpotPayout || { remaining: 0, lastPaidDate: null };
  if (!pay.remaining || pay.lastPaidDate === today) return null;
  const m = Math.min(pay.remaining, V.jackpotPerDay);
  const remaining = pay.remaining - m;
  return {
    player: {
      ...player,
      mana: (player.mana || 0) + m,
      jackpotPayout: { remaining, lastPaidDate: today },
    },
    line: { key: 'S45', vars: { m, r: remaining } },
  };
}

/**
 * Draws where one of your tickets won the jackpot are revealed at the next open, not at the next
 * practice (spec 7.8): 50 now, the rest later, the jackpot screen queued. Prize tickets of the
 * same draw are paid with it. Returns null, or { player, revealed }.
 */
export function revealJackpots(player, draws) {
  const won = (draws || []).filter((d) => !d.revealed && d.you && d.you.jackpots > 0).sort((a, b) => a.draw - b.draw);
  if (!won.length) return null;
  const rv = revealDraws(player, won);
  return { player: rv.player, revealed: won.map((d) => ({ ...d, revealed: true })) };
}
