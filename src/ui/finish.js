// Saving a practice and the finish screen (spec 5.3.2, 6.5, 6.17).
// The practice is saved first; the finish screen only shows what happened.
// It stays until Done (or, with Auto-close on, about 2 s after its animation); then Today comes
// back with "Saved · Undo" for 3 s.

import { el, mount, svg } from '../dom.js';
import { text, raw } from '../text.js';
import { CONFIG } from '../config.js';
import { fmtNumber, fmtValue } from '../format.js';
import {
  DAY, dayLabel, dateKey, hm,
} from '../time.js';
import {
  state, talentById, newId, commitRecord, undoRecord, updateOpenMetric,
} from '../store.js';
import { finishRecord } from '../model/record.js';
import { dimLabel, ringOf } from '../model/dims.js';
import { stepToward } from '../model/practice.js';
import { practicedTogether } from '../model/companionSim.js';
import {
  congratsBlock, companionsOn, newCompanionLines, talentNow,
} from './companions.js';
import { finishCoachCard } from './coach.js';
import { effectSvg, effectFor } from './effects.js';
import { dimIcon, dimRing, MANA_ICON } from './icons.js';
import { showNote, hideNote } from './widgets.js';
import { clearExtra, arriveAtToday } from './today.js';
import { showVault } from './tabs.js';
import { app } from './app.js';
import { nextLineParts } from './countParts.js';
import { nextMark } from '../model/count.js';

const CHECK_ICON = '<path class="check-path" d="M5 12.5l4.5 4.5L19 7.5"/>';

/**
 * Save one practice and show the finish screen.
 * Returns false when it cannot be saved (Find your start: S243, S297).
 */
export async function completePractice({
  kind, talentId, result = null, value = null, checksMissed = [], feel = null, note = '',
}) {
  const now = new Date();
  const talent = talentById(talentId);
  if (!talent) return false;
  const out = finishRecord({
    state, id: newId(), kind, talent, result, value, checksMissed, feel, note, now,
  });
  if (out.error) return false;
  const snapshot = await commitRecord(out);
  updateOpenMetric({ practiced: true });
  clearExtra(talentId);
  app.finish({ view: out.view, snapshot, talent: out.talent });
  return true;
}

/** The part whose ring may have grown (its ring lights on Today, 3.3). */
const partOf = (t) => (t && t.dimension) || null;

let leaveTimer = null;
let goTimer = null;

/**
 * Back to Today; "Saved · Undo" rises 1 s later (spec 3.3) and stays 3 s. Undo is possible only
 * while the note is shown.
 */
export function leave(snapshot, dim = null, how = 'done', talentId = null) {
  clearTimeout(leaveTimer);
  clearTimeout(goTimer);
  leaveTimer = null;
  arriveAtToday(how, dim, talentId);
  app.home();
  const undo = el('button', {
    type: 'button',
    class: 'note-btn',
    onclick: async () => {
      hideNote();
      await undoRecord(snapshot);
      arriveAtToday('undo');
      app.refresh({ force: true });
    },
  }, raw('L116'));
  setTimeout(() => {
    showNote(el('span', { class: 'note-row' }, el('span', {}, raw('L115')), el('span', { class: 'muted' }, ' · '), undo), CONFIG.undoMs);
  }, CONFIG.animDelayMs);
}

/** The part icon and the talent name (5.3.2; no anchor). */
function whoLine(t) {
  return el('p', { class: 'muted small finish-who' },
    t.dimension ? dimIcon(t.dimension, { label: true }) : null, ' ', t.name);
}

/** S355 with the user's own numbers (5.3.2): Not yets of the last 5 that became a pass within a week. */
function notYetBecamePass(talentId, recordId) {
  const recs = state.sessions.filter((r) => r.talentId === talentId && r.kind === 'practice' && r.id !== recordId);
  const misses = recs.filter((r) => r.result === 'notYet').slice(-5);
  let x = 0;
  for (const m of misses) {
    if (recs.some((r) => r.result === 'passed' && r.at > m.at && r.at - m.at <= 7 * DAY)) x += 1;
  }
  return x;
}

/**
 * Then·Now (5.3.2): today's target of each practice from the start to now, an open dot with the
 * start number on the left and a filled dot on the right (its number is the hero above).
 */
function thenNow(t) {
  if (t.start === null || t.start === undefined) return null;
  const values = [t.start];
  for (const r of state.sessions) {
    if (r.talentId === t.id && r.kind === 'practice' && typeof r.value === 'number') values.push(r.value);
  }
  values.push(t.target);
  const w = 300;
  const h = 56;
  const pad = 6;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const dir = t.goal >= t.start ? 1 : -1;
  const y = (v) => {
    const share = (v - lo) / span;
    return pad + (h - 2 * pad) * (dir > 0 ? 1 - share : share);
  };
  const x = (i) => pad + ((w - 2 * pad) * i) / Math.max(1, values.length - 1);
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const lastI = values.length - 1;
  const art = svg(`<polyline class="then-now-path" pathLength="1" points="${pts}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`
    + `<circle cx="${x(0).toFixed(1)}" cy="${y(values[0]).toFixed(1)}" r="4" class="dot-open" stroke="currentColor" stroke-width="1.5"/>`
    + `<circle class="then-now-end" cx="${x(lastI).toFixed(1)}" cy="${y(values[lastI]).toFixed(1)}" r="4" fill="currentColor"/>`, `0 0 ${w} ${h}`);
  art.classList.add('then-now-art');
  art.setAttribute('aria-hidden', 'true');
  art.setAttribute('preserveAspectRatio', 'none');
  return el('div', { class: 'then-now', role: 'img', 'aria-label': `${fmtValue(t, t.start)} → ${fmtValue(t, t.target)}` },
    el('span', { class: 'muted small num' }, fmtNumber(t.start, t.wholeNumbers)),
    art);
}


/** A small tile: a picture, a bold value and a muted label (5.3.2). */
function tile(pic, value, label, { cls = '' } = {}) {
  return el('div', { class: `finish-tile seq ${cls}` },
    el('span', { class: 'tile-pic' }, pic),
    el('span', { class: 'tile-value num' }, value),
    el('span', { class: 'tile-label muted small' }, label));
}

/**
 * At most 3 tiles, in a fixed order (5.3.2): the part (its ring count grew), New best, Mana.
 * The part tile first shows the ring as it was; the new segment lights when the animation starts.
 */
function tiles(view, t, { part = true, best = true, mana = true } = {}) {
  const out = [];
  const d = view.dimension;
  if (part && d && d.grew) {
    const up = d.new > d.old;
    const ringBox = el('span', { class: 'tile-ring' }, dimRing(d.dim, d.ringBefore || d.ring, { size: 28 }));
    const node = tile(ringBox, text(up ? 'S498' : 'S497', { lv: d.new }), dimLabel(d.dim));
    node.go = () => ringBox.replaceChildren(dimRing(d.dim, d.ring, { size: 28 }));
    out.push(node);
  }
  if (best && view.newBest !== undefined) {
    out.push(tile('↑', fmtNumber(view.newBest, t.wholeNumbers), raw('L174')[0]));
  }
  if (mana && view.manaGained > 0) {
    const pic = svg(MANA_ICON, '0 0 24 24');
    pic.classList.add('mana-icon');
    // S499 "+10 · 235": the total after it in secondary gray.
    const [gain, ...rest] = text('S499', { m: view.manaGained, total: fmtNumber(state.player.mana || 0, true) }).split(' · ');
    out.push(tile(pic, el('span', {}, gain, rest.length ? el('span', { class: 'muted' }, ` · ${rest.join(' · ')}`) : null), raw('L174')[1]));
  }
  return out.length ? el('div', { class: 'finish-tiles' }, out) : null;
}

/** Your ticket of a draw with the most matches, and how many matched. */
function bestTicket(draw, numbers) {
  let best = null;
  let x = -1;
  for (const tk of state.tickets) {
    if (tk.draw !== draw || tk.owner !== 0) continue;
    const m = tk.numbers.filter((n) => numbers.includes(n)).length;
    if (m > x) {
      x = m;
      best = tk;
    }
  }
  return best ? { ticket: best, x } : null;
}

/** The vault result lines of this practice (5.3.2 card 2): S481 · S42 and the balls, S41, S44; S45. */
function vaultLines(view) {
  const out = [];
  for (const line of view.vaultLines || []) {
    if (line.label) {
      out.push(el('div', { class: 'card-line card-split' },
        el('span', { class: 'muted' }, text(line.label.key, line.label.vars)),
        el('strong', { class: 'num' }, text(line.key, line.vars))));
      const best = line.numbers ? bestTicket(line.label.vars.draw, line.numbers) : null;
      if (line.numbers) {
        const mine = best ? best.ticket.numbers : [];
        const [a, b, c] = mine;
        out.push(el('div', { class: 'card-line ball-line' },
          el('span', { class: 'balls num', 'aria-hidden': 'true' }, line.numbers.map((n) => el('span', { class: `ball${mine.includes(n) ? ' on' : ''}` }, String(n)))),
          best ? el('span', { class: 'muted small num' }, text('S359', {
            x: best.x, a, b, c,
          })) : null));
      }
    } else {
      out.push(el('p', { class: 'card-line' }, text(line.key, line.vars)));
    }
  }
  if (view.jackpotLine) out.push(el('p', { class: 'card-line muted small' }, text(view.jackpotLine.key, view.jackpotLine.vars)));
  return out;
}

/** S204 (slots), S135 (new companions), S183 (vault unlocked, tappable): one line each. */
function eventLines(view) {
  const out = [];
  if (view.slots) {
    out.push(el('p', { class: 'card-line' }, text('S204', { ...view.slots, dimension: dimLabel(view.slots.dimension) })));
  }
  if (view.joined && companionsOn()) out.push(...newCompanionLines(view));
  if (view.vaultUnlocked) {
    out.push(el('button', {
      type: 'button',
      class: 'card-line line-tap',
      onclick: (e) => {
        e.stopPropagation();
        stopFinish();
        showVault();
        app.tab('world');
      },
    }, text('S183')));
  }
  return out;
}

/** Companion congratulations (C1-C4) of this record, each "title / sentence". */
function congratsNodes(view, recordId) {
  return (view.congrats || []).map((c) => congratsBlock(c.kind, recordId, c.vars)).filter(Boolean);
}

/**
 * The one card (5.3.2): the milestone card (a first Lv) with its congratulations and the other
 * things of this time; else the vault result card; else S204 / S135 / S183 alone.
 */
export function finishCard(view, recordId, { withVault = true } = {}) {
  const firsts = view.firstLv || [];
  const events = eventLines(view);
  const vault = withVault ? vaultLines(view) : [];
  if (firsts.length && view.dimension) {
    const dim = view.dimension.dim;
    return el('div', { class: 'finish-card seq' },
      ...firsts.map((lv) => el('p', { class: 'card-line' }, el('strong', {}, text('S364', { dimension: dimLabel(dim), lv })))),
      ...congratsNodes(view, recordId),
      ...events,
      ...vault);
  }
  if (vault.length) return el('div', { class: 'finish-card seq' }, ...vault, ...events);
  if (events.length) return el('div', { class: 'finish-card seq' }, ...events);
  // Back to the target it had before it eased (6.16): one bold line, S508.
  if (view.backTo !== null && view.backTo !== undefined && view.talentAfter) {
    return el('div', { class: 'finish-card seq' },
      el('p', { class: 'card-line' }, el('strong', {}, text('S508', { value: fmtValue(view.talentAfter, view.backTo) }))));
  }
  // The coach card (item 5, 7.13 "just practiced"): only when none of the above.
  return view.kind === 'practice' ? finishCoachCard(recordId) : null;
}

/**
 * The bottom line (5.3.2), one at most: S358 when a joined companion of the same part practiced
 * today before now (7.10.1), else S357 with an identity.
 */
function bottomLine(view, t, recordId) {
  if (view.kind !== 'practice' && view.kind !== 'checkIn') return null;
  if (companionsOn() && state.world) {
    const now = new Date();
    const today = dateKey(now);
    const c = practicedTogether(`${recordId}|together`, t.dimension, state.feed.filter((x) => x.date === today), state.world, hm(now));
    if (c) return el('p', { class: 'muted small finish-foot seq' }, text('S358', { name: c.title, companionTalent: talentNow(c.id) }));
  }
  if (view.kind !== 'practice' || !t.identity) return null;
  const n = state.sessions.filter((r) => r.talentId === t.id && r.kind !== 'quick' && r.kind !== 'checkIn').length;
  return el('p', { class: 'muted small finish-foot seq' }, text('S357', { n, identity: t.identity }));
}

/** The preview (5.3.2): S178 on the left, ● ○ and S421 on the right; then S179 / S180 / S182. */
function previewBlock(view, t) {
  if (view.next === null || view.next === undefined) return null;
  const after = view.talentAfter || t;
  const atGoal = after.target === after.goal || !after.step;
  const one = (after.passStreak || 0) >= 1;
  return el('div', { class: 'finish-next seq' },
    el('div', { class: 'next-row' },
      el('span', { class: 'num' }, text('S178', { value: fmtValue(t, view.next) })),
      atGoal ? null : el('span', { class: 'muted small num' },
        el('span', { class: 'next-dots', 'aria-hidden': 'true' }, one ? '●' : '○', ' ○'),
        ' ', text('S421', { value: fmtValue(t, stepToward(after, after.target)) }))),
    view.preview ? el('p', { class: 'muted small' }, text(view.preview.key, view.preview.vars)) : null);
}

/** The hero number with its unit; `from` (muted "old →") when it changed. */
function heroValue(t, value, { from = null } = {}) {
  const num = el('span', { class: 'hero-num num' }, fmtNumber(value, t.wholeNumbers));
  const node = el('div', { class: 'finish-hero' },
    from !== null ? el('span', { class: 'hero-from muted num' }, `${fmtNumber(from, t.wholeNumbers)} →`) : null,
    num,
    t.unit ? el('span', { class: 'hero-unit muted' }, t.unit) : null);
  node.num = num;
  return node;
}

/**
 * Then·Now of a Count talent (5.3.2 Count): the count after each Done from 0, a dotted line at each
 * rank with its letter on the right.
 */
function countThenNow(t) {
  const values = [0];
  for (const r of state.sessions) {
    if (r.talentId === t.id && r.kind === 'practice' && r.counted !== false && typeof r.value === 'number') values.push(r.value);
  }
  if (values[values.length - 1] !== (t.count || 0)) values.push(t.count || 0);
  const w = 300;
  const h = 56;
  const pad = 6;
  const hi = Math.max(nextMark(t).value, ...values, 1);
  const y = (v) => pad + (h - 2 * pad) * (1 - v / hi);
  const x = (i) => pad + ((w - 2 * pad - 14) * i) / Math.max(1, values.length - 1);
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  let lines = '';
  for (const r of CONFIG.ranks.slice(1)) {
    const v = t.rankValues[r];
    if (v > hi) continue;
    lines += `<line x1="${pad}" x2="${w - 14}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="currentColor" stroke-width="1" stroke-dasharray="1 3" opacity="0.6"/>`
      + `<text x="${w - 2}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="currentColor" opacity="0.7">${r}</text>`;
  }
  const lastI = values.length - 1;
  const art = svg(`${lines}<polyline class="then-now-path" pathLength="1" points="${pts}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`
    + `<circle cx="${x(0).toFixed(1)}" cy="${y(0).toFixed(1)}" r="4" class="dot-open" stroke="currentColor" stroke-width="1.5"/>`
    + `<circle class="then-now-end" cx="${x(lastI).toFixed(1)}" cy="${y(values[lastI]).toFixed(1)}" r="4" fill="currentColor"/>`, `0 0 ${w} ${h}`);
  art.classList.add('then-now-art');
  art.setAttribute('aria-hidden', 'true');
  art.setAttribute('preserveAspectRatio', 'none');
  return el('div', { class: 'then-now', role: 'img', 'aria-label': `0 → ${t.count || 0}` },
    el('span', { class: 'muted small num' }, '0'),
    art);
}

/** The feel tile of a Count talent (5.3.2): Easy on 3 or more of the last 5 starts (S656). */
function easyTile(t) {
  const last = state.sessions.filter((r) => r.talentId === t.id && r.kind === 'practice')
    .sort((a, b) => (a.at || 0) - (b.at || 0)).slice(-CONFIG.count.easyTile.last);
  const a = last.filter((r) => r.feel === 'easy').length;
  if (last.length < CONFIG.count.easyTile.last || a < CONFIG.count.easyTile.min) return null;
  return tile('✓', raw('L173')[0], text('S656', { a }));
}

/**
 * The finish screen of a Count talent (5.3.2 Count): inverted; the effect and Counted (L295);
 * "part · name"; the times big with "/ {goal} times"; S658 when it did not count; Then·Now; tiles
 * (part, feel, Mana); one card; S652 as the preview. A new rank: Done opens the rank-up screen.
 */
function countFinish(view, snapshot, t) {
  const parts = [];
  const go = [];
  const after = view.talentAfter || t;
  const effect = effectSvg(effectFor(state.player, snapshot ? snapshot.recordId : Date.now()));
  parts.push(el('div', { class: 'finish-title' }, el('span', { class: 'check-icon' }, effect), el('p', { class: 'finish-big' }, raw('L295'))));
  parts.push(el('p', { class: 'muted small finish-who' }, [t.dimension ? dimLabel(t.dimension) : null, t.name].filter(Boolean).join(' · ')));
  const changed = view.count.new !== view.count.old;
  const num = el('span', { class: 'hero-num num' }, fmtNumber(changed ? view.count.old : view.count.new, true));
  parts.push(el('div', { class: 'finish-hero' }, num, el('span', { class: 'hero-unit muted' }, text('S651', { goal: fmtNumber(after.goal, true) }))));
  if (changed) {
    go.push(() => {
      num.textContent = fmtNumber(view.count.new, true);
      num.classList.add('bump');
    });
  }
  if (!view.count.counted) parts.push(el('p', { class: 'muted small hero-label' }, text('S658')));
  parts.push(countThenNow(after));
  const row = [];
  const base = tiles(view, t, { best: false, mana: false });
  if (base) row.push(...base.children);
  const feel = easyTile(t);
  if (feel) row.push(feel);
  const mana = tiles(view, t, { part: false, best: false });
  if (mana) row.push(...mana.children);
  const tileRow = row.length ? el('div', { class: 'finish-tiles' }, row) : null;
  // A new rank is told on the rank-up screen after Done: the card keeps the rest.
  const cardView = view.countRank ? {
    ...view, slots: null, vaultUnlocked: false, congrats: (view.congrats || []).filter((c) => c.kind !== 'C2'),
  } : view;
  const card = finishCard(cardView, snapshot.recordId);
  return {
    parts, go, tileRow, card, inverse: true,
    preview: (() => {
      const [left, right] = nextLineParts(after);
      return el('div', { class: 'finish-next seq' }, el('div', { class: 'next-row' },
        el('span', { class: 'num' }, left), right ? el('span', { class: 'muted small num' }, right) : null));
    })(),
    onDone: view.countRank ? () => app.challengeResult({
      view, talent: after, recordId: snapshot.recordId, snapshot,
    }) : null,
  };
}

export function renderFinish(root, { view, snapshot, talent }) {
  clearTimeout(leaveTimer);
  clearTimeout(goTimer);
  const t = talent || talentById(view.talentId);
  const now = new Date();
  const passedLook = (view.kind === 'practice' && view.passed) || (view.kind === 'findStart' && view.awakened);
  const parts = [];
  const go = []; // what changes when the animation starts (1 s after the screen opens)
  let tileRow = null;
  let card = null;
  let extraCard = null;
  let countView = null;

  if (view.kind === 'practice' && view.count) {
    countView = countFinish(view, snapshot, t);
    parts.push(...countView.parts);
    go.push(...countView.go);
    tileRow = countView.tileRow;
    card = countView.card;
  } else if (passedLook) {
    // The finish effect in use (spec 3.3; default Check) on the Passed screen only.
    const effect = view.kind === 'practice'
      ? effectSvg(effectFor(state.player, snapshot ? snapshot.recordId : Date.now()))
      : svg(CHECK_ICON);
    parts.push(el('div', { class: 'finish-title' }, el('span', { class: 'check-icon' }, effect), el('p', { class: 'finish-big' }, raw('L111'))));
    parts.push(whoLine(t));
    // Before the animation the old target shows; then it jumps to the new one (3.3).
    const hero = heroValue(t, view.changed ? view.old : view.new, { from: view.changed ? view.old : null });
    if (view.changed) {
      go.push(() => {
        hero.num.textContent = fmtNumber(view.new, t.wholeNumbers);
        hero.num.classList.add('bump');
      });
    }
    parts.push(hero, el('p', { class: 'muted small hero-label' }, raw('L97')));
    const line = thenNow(view.talentAfter || t);
    if (line) parts.push(line);
    tileRow = tiles(view, t);
    card = finishCard(view, snapshot.recordId);
  } else if (view.kind === 'practice') {
    parts.push(el('div', { class: 'finish-title' }, el('p', { class: 'finish-big' }, raw('L118'))));
    parts.push(whoLine(t));
    parts.push(heroValue(t, view.new));
    parts.push(el('p', { class: 'muted small hero-label' }, view.changed
      ? text('S170', { old: fmtValue(t, view.old), new: fmtValue(t, view.new) })
      : text('S177')));
    tileRow = tiles(view, t, { best: false });
    const x = notYetBecamePass(t.id, snapshot.recordId);
    card = el('div', { class: 'finish-card seq' },
      x >= 1 ? el('p', { class: 'card-line' }, text('S355', { x })) : null,
      el('p', { class: `card-line${x >= 1 ? ' muted small' : ''}` }, text('S356')));
    // A vault result of this time comes as a second card (Not yet: at most two).
    extraCard = finishCard(view, snapshot.recordId);
  } else if (view.kind === 'quick') {
    parts.push(el('div', { class: 'finish-title' }, el('p', { class: 'finish-big' }, raw('L176'))));
    parts.push(whoLine(t));
    if (t.dimension) parts.push(el('div', { class: 'finish-ring' }, dimRing(t.dimension, ringOf(state, t.dimension, now), { size: 96 })));
    if (view.safeUntil) parts.push(el('p', { class: 'finish-safe' }, text('S353', { day: dayLabel(view.safeUntil, now) })));
    parts.push(el('p', { class: 'muted small' }, text('S354')));
    card = finishCard(view, snapshot.recordId);
  } else if (view.kind === 'findStart') {
    parts.push(el('div', { class: 'finish-title' }, el('p', { class: 'finish-big' }, raw('L172'))));
    parts.push(whoLine(t));
    parts.push(heroValue(t, view.startSet.value));
    parts.push(el('p', { class: 'muted small hero-label' }, text('S156', { n: view.startSet.n })));
    tileRow = tiles(view, t, { best: false, mana: false });
    const after = view.talentAfter || t;
    if (after.rankValues) {
      card = el('div', { class: 'finish-card seq' }, el('div', { class: 'rank-values num' }, CONFIG.ranks.map((r) => el('span', { class: 'rank-value' },
        el('span', { class: 'rank-letter' }, r), el('span', { class: 'small muted' }, fmtNumber(after.rankValues[r], t.wholeNumbers))))));
    }
    extraCard = finishCard(view, snapshot.recordId);
  }

  if (tileRow) {
    parts.push(tileRow);
    for (const node of tileRow.children) if (node.go) go.push(node.go);
  }
  if (card) parts.push(card);
  if (extraCard && view.kind !== 'quick') parts.push(extraCard);
  parts.push(el('div', { class: 'finish-space' }));
  const foot = view.kind === 'quick' ? null : bottomLine(view, t, snapshot.recordId);
  if (foot) parts.push(foot);
  if (countView) parts.push(countView.preview);
  else if (view.kind !== 'quick') {
    const preview = previewBlock(view, t);
    if (preview) parts.push(preview);
  }

  // Done by default; with Auto-close on there is no button and it closes by itself (3.3, 5.10).
  // A Count talent's new rank: Done (or the auto-close) opens the rank-up screen (5.3.2, 6.26).
  const finishDone = () => {
    if (countView && countView.onDone) {
      stopFinish();
      countView.onDone();
    } else leave(snapshot, partOf(t));
  };
  const autoClose = Boolean(state.settings && state.settings.finishAutoClose === true);
  const done = autoClose ? null : el('div', { class: 'full-bottom' },
    el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: finishDone }, raw('L02')));
  const screen = el('section', { class: `finish anim-wait fade-in${passedLook || countView ? ' inverse' : ''}` }, el('div', { class: 'finish-body' }, parts), done);
  if (autoClose) screen.addEventListener('click', finishDone);
  mount(root, screen);
  // Tiles fade in one after another once the animation starts.
  screen.querySelectorAll('.seq').forEach((node, i) => { node.style.animationDelay = `${300 + i * 120}ms`; });
  goTimer = setTimeout(() => {
    screen.classList.remove('anim-wait');
    for (const f of go) f();
    if (!autoClose) return;
    leaveTimer = setTimeout(function tick() {
      // Not while a text field is in use (spec 3.3).
      const a = document.activeElement;
      if (a && ['INPUT', 'TEXTAREA'].includes(a.tagName)) {
        leaveTimer = setTimeout(tick, 500);
        return;
      }
      finishDone();
    }, CONFIG.finishStayMs + CONFIG.finishAnimMs);
  }, CONFIG.animDelayMs);
}

export function stopFinish() {
  clearTimeout(leaveTimer);
  clearTimeout(goTimer);
  leaveTimer = null;
  goTimer = null;
}
