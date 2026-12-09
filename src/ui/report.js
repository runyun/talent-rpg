// Sheets opened from Today: report after practice (5.3.1), Challenge first? (5.3.3), first practice
// (5.3.4), Quick (6.5), More with Rest today and Other talent (5.1.4, 6.23).

import { isCount, countsNow } from '../model/count.js';
import { runningFor } from '../model/experiments.js';
import { confirmEnd } from './coach.js';
import { el } from '../dom.js';
import { text, raw } from '../text.js';
import { fmtNumber, fmtValue, parseNumber } from '../format.js';
import {
  dayLabel, addDays, startOfDay, fromDateKey, weekdayDate, weekdayLetter, isoWeekday, monthName, monthDay,
} from '../time.js';
import {
  state, talentById, savePlayer, saveTalent, newId,
} from '../store.js';
import {
  dirOf, roundValue, shownTarget, tooCloseToGoal, valueUnit,
} from '../model/practice.js';
import { STAR, anyTimeChallenge, challengeEntry } from '../model/challenge.js';
import { dimLabel, safeUntil } from '../model/dims.js';
import { talentsOfDay } from '../model/anchors.js';
import { dateKey } from '../time.js';
import {
  restState, withRest, practicedToday, isRestToday,
} from '../model/today.js';
import { daresGroup, undoNote } from './dares.js';
import {
  canStartBreak, nextBreakFrom, newBreak, nextAfter,
} from '../model/breaks.js';
import {
  openSheet, closeSheet, textInput, toggle, cancelButton, group, explain, showNote,
} from './widgets.js';
import { dimIcon } from './icons.js';
import { completePractice } from './finish.js';
import { CONFIG } from '../config.js';
import { focusTalent, arriveAtToday } from './today.js';
import { app } from './app.js';

/** A one-time line (S186, S187); marks it seen. */
function firstTime(key) {
  const seen = state.player.seenExplanations || [];
  if (seen.includes(key)) return null;
  savePlayer({ ...state.player, seenExplanations: [...seen, key] });
  return el('p', { class: 'muted small' }, text(key));
}

/** Sheet title "{talent} · {value}" with the part icon on the right. */
function sheetHead(label, t) {
  return el('div', { class: 'sheet-head' },
    el('h2', { class: 'sheet-title' }, label),
    t.dimension ? dimIcon(t.dimension, { label: true }) : null);
}

/** Add one Needs work line to a talent (spec 6.6). */
export async function addNeedsWork(talentId, value) {
  const t = talentById(talentId);
  await saveTalent({ ...t, needsWork: [...(t.needsWork || []), { id: newId(), text: value, createdAt: Date.now() }] });
}

// ---- Challenge first? (5.3.3) ----

/** Before practice or Quick: offer an open challenge once per rank. Returns true when shown. */
function challengeFirst(card, now, then) {
  const t = talentById(card.talent.id);
  const entry = challengeEntry(state, t, now);
  const asked = (t.challenge && t.challenge.askedFirst) || [];
  // Physical talents can practice first (spec 7.3): no Challenge first?.
  if (!entry || !entry.ready || asked.includes(entry.rank) || anyTimeChallenge(t)) return false;
  openSheet([
    el('h2', { class: 'sheet-title' }, text('S191')),
    el('p', { class: 'muted' }, text('S192', { rank: entry.rank === STAR ? 'S' : entry.rank })),
    el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: () => { closeSheet({ instant: true }); app.challenge(t.id); } }, raw('L119')),
    el('button', {
      type: 'button',
      class: 'btn btn-outline',
      onclick: async () => {
        const cur = talentById(t.id);
        await saveTalent({ ...cur, challenge: { ...cur.challenge, askedFirst: [...asked, entry.rank] } });
        closeSheet({ instant: true });
        then();
      },
    }, raw('L108')),
    cancelButton(),
  ]);
  return true;
}

// ---- Report (5.3.1): tap Passed or Not yet and it is saved ----

export function openReport(card, now, opts = {}) {
  if (!opts.skipFirst && challengeFirst(card, now, () => openReport(card, now, { skipFirst: true }))) return;
  const talent = talentById(card.talent.id);
  const checks = (talent.checks || []).filter(Boolean);
  const missed = new Set();
  const once = firstTime('S186');
  // Count (5.3.1, 6.26): "{talent} · time {n}", one Done, and the feel is how hard it was to start.
  const count = isCount(talent);

  // Two pages in one sheet (5.3.1); the page changes in place, without sliding.
  const holder = el('div', { class: 'report-pages' });

  // ---- Page 2 (Details, all optional): feel, What clicked, Needs work ----
  let feel = null;
  let added = 0;
  const FEELS = ['easy', 'right', 'hard'];
  const L173 = raw('L173');
  const L286 = raw('L286');
  const clicked = textInput('', { maxlength: 140, 'aria-label': text('S347') });
  const pills = FEELS.map((f, i) => {
    const b = el('button', { type: 'button', class: 'pill', 'aria-pressed': 'false' }, L173[i]);
    b.addEventListener('click', () => {
      feel = feel === f ? null : f;
      pills.forEach((x, j) => {
        const on = FEELS[j] === feel;
        x.classList.toggle('on', on);
        x.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });
    return b;
  });
  const nwInput = textInput('', { maxlength: 120, placeholder: text('S327'), 'aria-label': raw('L113').replace(/^\+\s*/, '') });
  const nwNote = el('p', { class: 'muted small' });
  // A Needs work line is saved on Add (as on 5.8.1); the field clears and S640 says how many.
  const addBtn = el('button', {
    type: 'button',
    class: 'btn btn-outline nw-add',
    onclick: async () => {
      const v = nwInput.value.trim();
      if (!v) {
        nwInput.focus();
        return;
      }
      await addNeedsWork(talent.id, v);
      added += 1;
      nwInput.value = '';
      const open = (talentById(talent.id).needsWork || []).filter((x) => !x.fixedAt).length;
      nwNote.textContent = text('S640', { n: open });
    },
  }, L286[1]);
  const page2 = el('div', { class: 'report-page' },
    el('div', { class: 'report-top' },
      el('button', { type: 'button', class: 'back-btn report-back', onclick: () => show(page1()) }, '‹ ', talent.name),
      el('b', { class: 'report-top-title' }, L286[0]),
      el('span')),
    el('p', { class: 'small muted' }, text(count ? 'S654' : 'S348')),
    el('div', { class: 'pill-row' }, pills),
    el('p', { class: 'small muted' }, text(count ? 'S655' : 'S349')),
    el('p', { class: 'small muted' }, text('S347')),
    clicked,
    el('p', { class: 'small muted' }, raw('L113').replace(/^\+\s*/, '')),
    el('div', { class: 'nw-line' }, nwInput, addBtn),
    nwNote,
    el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: () => show(page1()) }, L286[2]));

  // ---- Page 1 (main): checks, the Details row, Passed / Not yet ----
  // Saved only on Passed or Not yet (with what page 2 holds); Not yet does not keep the feel.
  const report = (result) => async (e) => {
    e.currentTarget.disabled = true;
    closeSheet({ instant: true });
    await completePractice({
      kind: 'practice',
      talentId: talent.id,
      result,
      checksMissed: checks.filter((c) => missed.has(c)),
      feel: result === 'passed' ? feel : null,
      note: clicked.value,
    });
  };
  const checkRows = checks.map((c) => {
    const sw = toggle(!missed.has(c), (on) => {
      if (on) missed.delete(c);
      else missed.add(c);
    }, c);
    return el('label', { class: 'row report-check' }, el('span', { class: 'row-label' }, c), sw);
  });
  function page1() {
    const summary = [
      feel ? L173[FEELS.indexOf(feel)] : null,
      clicked.value.trim() ? raw('L287') : null,
      added ? `+${added}` : null,
    ].filter(Boolean).join(' · ');
    const time = (talent.count || 0) + (countsNow(state, talent, Date.now()) ? 1 : 0);
    return el('div', { class: 'report-page' },
      sheetHead(count ? text('S653', { talent: talent.name, n: time }) : `${talent.name} · ${fmtValue(talent, talent.target)}`, talent),
      once,
      checks.length ? el('p', { class: 'small muted' }, text('S169')) : null,
      checks.length ? el('div', { class: 'group-card' }, checkRows) : null,
      el('button', { type: 'button', class: 'row row-tap report-details', onclick: () => show(page2) },
        el('span', { class: 'row-label' }, raw('L285')),
        summary ? el('span', { class: 'row-value muted' }, summary) : null,
        el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›')),
      count ? el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: report('passed') }, raw('L02'))
        : el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: report('passed') }, raw('L111')),
      count ? null : el('button', { type: 'button', class: 'btn btn-outline btn-main', onclick: report('notYet') }, raw('L112')));
  }
  function show(page) {
    holder.replaceChildren(page);
    const body = holder.closest('.sheet-body');
    if (body) body.scrollTop = 0;
  }
  holder.append(page1());
  openSheet([holder]);
}

// ---- Check-in of a Mastered talent (6.24): Passed or Not yet at the goal ----

export function openCheckIn(card, now) {
  const talent = talentById(card.talent.id);
  const report = (result) => async (e) => {
    e.currentTarget.disabled = true;
    closeSheet({ instant: true });
    await completePractice({ kind: 'checkIn', talentId: talent.id, result });
  };
  // A Count talent's Check-in is one Done (6.26).
  const count = isCount(talent);
  openSheet([
    sheetHead(`${talent.name} · ${count ? text('S651', { goal: fmtNumber(talent.goal, true) }).replace(/^\/\s*/, '') : fmtValue(talent, talent.goal)}`, talent),
    el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: report('passed') }, raw(count ? 'L02' : 'L111')),
    count ? null : el('button', { type: 'button', class: 'btn btn-outline', onclick: report('notYet') }, raw('L112')),
    cancelButton(),
  ].filter(Boolean));
}

// ---- First practice (5.3.4, 6.17) ----

export function openFindStart(card, now) {
  const t = talentById(card.talent.id);
  const awaken = t.findStart === 'awaken';
  let value = roundValue(t.wholeNumbers, shownTarget(t));
  const step = t.step || valueUnit(t.wholeNumbers);
  const input = el('input', {
    type: 'text', inputmode: t.wholeNumbers ? 'numeric' : 'decimal', class: 'num stepper-input', value: fmtNumber(value, t.wholeNumbers) || '', autocomplete: 'off', 'aria-label': raw('L104'),
  });
  const hint = el('p', { class: 'muted small' });
  const go = el('button', { type: 'button', class: 'btn btn-primary btn-main' }, raw('L104'));
  const paint = () => {
    const close = tooCloseToGoal(t, value);
    hint.textContent = close ? text('S297') : text(awaken ? 'S344' : 'S343');
    // Too close to the goal: gray, and a tap says why (3.1).
    go.disabled = value === null;
    go.classList.toggle('btn-off', close);
    if (close) go.setAttribute('aria-disabled', 'true');
    else go.removeAttribute('aria-disabled');
  };
  const set = (v, roll = null) => {
    value = v === null ? null : roundValue(t.wholeNumbers, v);
    input.value = value === null ? '' : fmtNumber(value, t.wholeNumbers);
    // − / +: the number rolls one place like an odometer (3.3, 150 ms).
    if (roll) {
      input.classList.remove('roll-up', 'roll-down');
      void input.offsetWidth;
      input.classList.add(roll === 'down' ? 'roll-down' : 'roll-up');
    }
    paint();
  };
  input.addEventListener('input', () => {
    const v = parseNumber(input.value);
    value = v === null ? null : roundValue(t.wholeNumbers, v);
    paint();
  });
  const dir = dirOf(t);
  const minus = el('button', { type: 'button', class: 'btn stepper-btn', 'aria-label': '−', onclick: () => set((value || 0) - step, 'down') }, '−');
  const plus = el('button', { type: 'button', class: 'btn stepper-btn', 'aria-label': '+', onclick: () => set((value || 0) + step, 'up') }, '+');
  void dir;
  go.addEventListener('click', async () => {
    if (go.disabled || value === null) return;
    if (tooCloseToGoal(t, value)) {
      explain(text('S297'));
      return;
    }
    go.disabled = true;
    closeSheet({ instant: true });
    const ok = await completePractice({ kind: 'findStart', talentId: t.id, value });
    if (!ok) {
      // Start equal to or past the goal (S243): back to the sheet with the reason.
      openFindStart(card, now);
    }
  });
  paint();
  openSheet([
    el('h2', { class: 'sheet-title' }, text('S342')),
    t.focus ? el('p', { class: 'muted' }, t.focus) : null,
    el('div', { class: 'stepper' }, minus, el('span', { class: 'stepper-value' }, input, t.unit ? el('span', { class: 'muted' }, t.unit) : null), plus),
    hint,
    go,
    cancelButton(),
  ].filter(Boolean));
}

// ---- Quick (6.5) ----

export function openQuick(card, now, opts = {}) {
  if (!card) return;
  if (!opts.skipFirst && challengeFirst(card, now, () => openQuick(card, now, { skipFirst: true }))) return;
  const talent = talentById(card.talent.id);
  const oldest = (talent.needsWork || []).slice().sort((a, b) => a.createdAt - b.createdAt)[0];
  const once = firstTime('S187');
  let body;
  if (talent.quickPlan) {
    body = el('div', { class: 'quick-plan' },
      el('p', { class: 'muted small' }, text('S350')),
      el('p', { class: 'quick-plan-text' }, talent.quickPlan));
  } else {
    const options = [
      talent.focus ? text('S326', { focus: talent.focus }) : null,
      oldest ? oldest.text : null,
    ].filter(Boolean).map((label) => {
      // A choice is only a hint; nothing is recorded about it.
      const b = el('button', { type: 'button', class: 'btn btn-row' }, label);
      b.addEventListener('click', () => {
        b.parentNode.querySelectorAll('.btn-row').forEach((x) => x.classList.toggle('on', x === b));
      });
      return b;
    });
    body = options.length ? el('div', { class: 'stack' }, options) : null;
  }
  // The day this part stays safe until after this Quick (spec 6.21).
  let safe = null;
  if (talent.dimension) {
    // A Quick covers only its own day; after the grace has ended it keeps nothing safe.
    const day = safeUntil(state, talent.dimension, now, { quickToday: true });
    if (day && dateKey(day) >= dateKey(now)) safe = el('p', { class: 'muted small' }, text('S351', { dimension: dimLabel(talent.dimension), day: dayLabel(day, now) }));
  }
  openSheet([
    sheetHead(`${raw('L101')} · ${talent.name}`, talent),
    once,
    body,
    safe,
    el('button', {
      type: 'button',
      class: 'btn btn-primary btn-main',
      onclick: async (e) => {
        e.currentTarget.disabled = true;
        closeSheet({ instant: true });
        await completePractice({ kind: 'quick', talentId: talent.id });
      },
    }, raw('L02')),
    cancelButton(),
  ].filter(Boolean));
}

// ---- Other talent (5.1.4) ----

/** The list sheet: each non-dormant talent with its part and today's target. exceptId: the big card. */
export function otherTalentSheet(exceptId, now) {
  const list = state.talents.filter((t) => t.role === 'active' && t.id !== exceptId);
  void now;
  openSheet([
    el('h2', { class: 'sheet-title' }, raw('L77')),
    el('div', { class: 'group-card' }, list.map((t) => el('button', {
      type: 'button',
      class: 'row row-tap',
      onclick: () => {
        closeSheet({ instant: true });
        focusTalent(t.id);
      },
    },
    el('span', { class: 'row-label' }, t.name),
    t.dimension ? el('span', { class: 'muted' }, dimIcon(t.dimension, { label: true })) : null,
    el('span', { class: 'row-value muted num' }, (isCount(t) ? fmtNumber(t.count || 0, true) : fmtValue(t, shownTarget(t))) || ''),
    el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›')))),
    cancelButton(),
  ]);
}

// ---- More (5.1.4) ----

const navButton = (label, value, onClick) => el('button', { type: 'button', class: 'row row-tap', onclick: onClick },
  el('span', { class: 'row-label' }, label),
  value ? el('span', { class: 'row-value muted clip' }, value) : null,
  el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›'));

/**
 * Take a break? (6.25): S553; S554 (S566 when there was a practice today: it starts tomorrow); 7
 * circles with the weekday letters from the first day; bold S555; ✓ S556-S558, gray S559; S560;
 * Start break; Cancel.
 */
export function openBreakConfirm() {
  const now = new Date();
  if (!canStartBreak(state.player, now)) return;
  const tomorrow = practicedToday(state, now);
  const start = dateKey(addDays(startOfDay(now), tomorrow ? 1 : 0));
  const b = newBreak(start);
  const days = Array.from({ length: CONFIG.breaks.days }, (_, i) => addDays(fromDateKey(start), i));
  const check = (key, muted = false) => el('div', { class: `row${muted ? ' muted' : ''}` },
    el('span', { class: 'row-label' }, muted ? text(key) : `✓ ${text(key)}`));
  openSheet([
    el('h2', { class: 'sheet-title' }, text('S553')),
    el('p', { class: 'muted' }, text('S554')),
    tomorrow ? el('p', { class: 'muted small' }, text('S566')) : null,
    el('div', { class: 'break-week', 'aria-hidden': 'true' }, days.map((d) => el('span', { class: 'break-day' },
      el('span', { class: 'break-circle' }), el('span', { class: 'muted small' }, weekdayLetter(isoWeekday(d)))))),
    el('p', { class: 'strong' }, text('S555', { date: weekdayDate(fromDateKey(b.plannedEnd)) })),
    el('div', { class: 'group-card' }, check('S556'), check('S557'), check('S558'), check('S559', true)),
    el('p', { class: 'muted small' }, text('S560', { month: monthName(fromDateKey(nextAfter(b.start, b.plannedEnd))) })),
    el('button', {
      type: 'button',
      class: 'btn btn-primary btn-main',
      onclick: async (e) => {
        if (!canStartBreak(state.player, new Date())) return;
        e.currentTarget.disabled = true;
        closeSheet({ instant: true });
        await savePlayer({ ...state.player, breaks: [...(state.player.breaks || []), b] });
        // A break that starts today: the timeline fades out row by row, then the rings get a thin line (3.3).
        if (b.start === dateKey(new Date())) {
          const rows = [...document.querySelectorAll('.today .timeline > .tl-group:not(.tl-past)')];
          rows.forEach((r, i) => setTimeout(() => r.classList.add('fade-gray'), i * 80));
          if (rows.length) await new Promise((ok) => { setTimeout(ok, rows.length * 80 + 120); });
          arriveAtToday('break');
        }
        app.refresh({ force: true });
      },
    }, raw('L237')),
    cancelButton(),
  ].filter(Boolean));
}

/**
 * Rest today? (spec 6.23): S503, S504 with the rest days left this week after this one, Rest today
 * and Cancel. Only Rest today makes today a rest day. Also opened from The Ascendant (N40-N42).
 */
export function openRestConfirm() {
  const rest = restState(state, new Date());
  if (!rest.can) return;
  openSheet([
    el('h2', { class: 'sheet-title' }, text('S503')),
    el('p', { class: 'muted' }, text('S504', { n: Math.max(0, rest.left - 1) })),
    el('button', {
      type: 'button',
      class: 'btn btn-primary btn-main',
      onclick: async (e) => {
        if (!restState(state, new Date()).can) return;
        e.currentTarget.disabled = true;
        closeSheet({ instant: true });
        await savePlayer(withRest(state.player, new Date(), true));
        // The rest of today fades to gray one row after another, then folds into the rest card (3.3).
        const rows = [...document.querySelectorAll('.today .timeline > .tl-group:not(.tl-past)')];
        rows.forEach((r, i) => setTimeout(() => r.classList.add('fade-gray'), i * 80));
        if (rows.length) await new Promise((ok) => { setTimeout(ok, rows.length * 80 + 120); });
        arriveAtToday('pick');
        app.refresh({ force: true });
        // Changed your mind (6.23 way 1): Saved · Undo for 3 s.
        setTimeout(() => undoNote(raw('L115'), async () => {
          await savePlayer(withRest(state.player, new Date(), false));
          app.refresh({ force: true });
        }), 50);
      },
    }, raw('L191')[0]),
    cancelButton(),
  ]);
}

export function openMore(card, now) {
  const L228 = raw('L228');
  const exceptId = card ? card.talent.id : null;
  const planned = new Set(talentsOfDay(state, now).map((t) => t.id));
  const others = state.talents.filter((t) => t.role === 'active' && t.id !== exceptId);
  const go = (fn) => () => {
    closeSheet({ instant: true });
    fn();
  };
  // This talent: its page and its Needs work (5.1.4).
  const mine = card ? group(`${L228[0]} · ${card.talent.name}`, [
    navButton(raw('L121'), null, go(() => app.talent(card.talent.id))),
    navButton(raw('L120'), null, go(() => app.needsWork(card.talent.id))),
    // A running experiment: End experiment (5.1.4, 7.15), confirmed with S582.
    card && runningFor(state.player, card.talent.id)
      ? navButton(raw('L251'), null, go(() => confirmEnd(runningFor(state.player, card.talent.id)))) : null,
  ]) : null;
  // Something else: Other talent, Rest today (once a week, not after a practice today; when it
  // cannot be used it is gray and a tap says why, 3.1).
  const rest = restState(state, now);
  const why = rest.left <= 0 ? text('S415', { n: 0 }) : text('S518');
  const restRow = el('button', {
    type: 'button',
    class: `row row-tap row-two${rest.can ? '' : ' row-off'}`,
    'aria-disabled': rest.can ? undefined : 'true',
    onclick: () => {
      if (!restState(state, new Date()).can) {
        explain(why);
        return;
      }
      closeSheet({ instant: true });
      openRestConfirm();
    },
  },
  el('span', { class: 'row-main' },
    el('span', { class: 'row-label' }, raw('L191')[0]),
    el('span', { class: 'muted small' }, text('S416'))),
  el('span', { class: 'row-value muted' }, text('S415', { n: rest.left })));
  // A rest day (6.23 way 2): Cancel rest day instead, no confirm; S627 after it.
  const cancelRestRow = isRestToday(state, now) ? el('button', {
    type: 'button',
    class: 'row row-tap',
    onclick: async () => {
      closeSheet({ instant: true });
      await savePlayer(withRest(state.player, new Date(), false));
      app.refresh({ force: true });
      setTimeout(() => showNote(text('S627', { n: restState(state, new Date()).left })), 50);
    },
  }, el('span', { class: 'row-label' }, raw('L278'))) : null;
  const notToday = others.filter((t) => !planned.has(t.id)).map((t) => t.name);
  // Take a break (6.25): once a month and 7 days after the last; gray with S552 when it cannot start.
  const canBreak = canStartBreak(state.player, now);
  const breakRow = el('button', {
    type: 'button',
    class: `row row-tap row-two${canBreak ? '' : ' row-off'}`,
    'aria-disabled': canBreak ? undefined : 'true',
    onclick: () => {
      if (!canStartBreak(state.player, new Date())) {
        explain(text('S552', { date: weekdayDate(fromDateKey(nextBreakFrom(state.player, new Date()))) }));
        return;
      }
      closeSheet({ instant: true });
      openBreakConfirm();
    },
  },
  el('span', { class: 'row-main' },
    el('span', { class: 'row-label' }, raw('L236')),
    el('span', { class: 'muted small' }, text('S551'))),
  // Cannot start: the first day it can (S639, the date of S552) on the right.
  canBreak ? null : el('span', { class: 'row-value muted' }, text('S639', { date: monthDay(fromDateKey(nextBreakFrom(state.player, now))) })));
  const elseGroup = group(L228[1], [
    others.length ? navButton(raw('L77'), notToday.join(' · '), () => otherTalentSheet(exceptId, now)) : null,
    cancelRestRow || restRow,
    breakRow,
  ]);
  // Dares first (5.1.4): the fastest to reach when something comes up.
  openSheet([daresGroup(now, go), mine, elseGroup, cancelButton()].filter(Boolean));
}
