// Sheets opened from Today: report after practice (5.3.1), Challenge first? (5.3.3), first practice
// (5.3.4), Quick (6.5), More with Rest today and Other talent (5.1.4, 6.23).

import { el } from '../dom.js';
import { text, raw } from '../text.js';
import { fmtNumber, fmtValue, parseNumber } from '../format.js';
import { dayLabel } from '../time.js';
import {
  state, talentById, savePlayer, saveTalent, newId,
} from '../store.js';
import {
  dirOf, roundValue, shownTarget, tooCloseToGoal,
} from '../model/practice.js';
import { STAR, anyTimeChallenge, challengeEntry } from '../model/challenge.js';
import { dimLabel, safeUntil } from '../model/dims.js';
import { talentsOfDay } from '../model/anchors.js';
import { dateKey } from '../time.js';
import { restState, withRest } from '../model/today.js';
import {
  openSheet, closeSheet, textInput, toggle,
} from './widgets.js';
import { dimIcon } from './icons.js';
import { completePractice } from './finish.js';
import { focusTalent } from './today.js';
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

  const checkRows = checks.map((c) => {
    const sw = toggle(true, (on) => {
      if (on) missed.delete(c);
      else missed.add(c);
    }, c);
    return el('label', { class: 'row' }, el('span', { class: 'row-label' }, c), sw);
  });

  // What clicked (optional) and how a pass felt (optional; tap again to clear).
  const clicked = textInput('', { maxlength: 140, 'aria-label': text('S347') });
  let feel = null;
  const FEELS = ['easy', 'right', 'hard'];
  const L173 = raw('L173');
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

  const report = (result) => async (e) => {
    e.currentTarget.disabled = true;
    closeSheet({ instant: true });
    await completePractice({
      kind: 'practice',
      talentId: talent.id,
      result,
      checksMissed: checks.filter((c) => missed.has(c)),
      feel: result === 'passed' ? feel : null, // Not yet: the feel is not kept (5.3.1)
      note: clicked.value,
    });
  };

  const extra = el('div', { class: 'stack' });
  const addNw = el('button', {
    type: 'button',
    class: 'btn-text',
    onclick: () => {
      const input = textInput('', { maxlength: 120 });
      const save = el('button', {
        type: 'button',
        class: 'btn',
        onclick: async () => {
          const v = input.value.trim();
          if (!v) {
            input.focus();
            return;
          }
          await addNeedsWork(talent.id, v);
          extra.replaceChildren(); // back to the same sheet, no result chosen yet
        },
      }, raw('L21'));
      extra.replaceChildren(input, el('p', { class: 'muted small' }, text('S327')), save);
      input.focus();
    },
  }, raw('L113'));

  openSheet([
    sheetHead(`${talent.name} · ${fmtValue(talent, talent.target)}`, talent),
    once,
    checks.length ? el('p', { class: 'small muted' }, text('S169')) : null,
    checks.length ? el('div', { class: 'group-card' }, checkRows) : null,
    el('p', { class: 'small muted' }, text('S347')),
    clicked,
    el('p', { class: 'small muted' }, text('S348')),
    el('div', { class: 'pill-row' }, pills),
    el('p', { class: 'small muted' }, text('S349')),
    el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: report('passed') }, raw('L111')),
    el('button', { type: 'button', class: 'btn btn-outline', onclick: report('notYet') }, raw('L112')),
    addNw,
    extra,
  ].filter(Boolean));
}

// ---- Check-in of a Mastered talent (6.24): Passed or Not yet at the goal ----

export function openCheckIn(card, now) {
  const talent = talentById(card.talent.id);
  const report = (result) => async (e) => {
    e.currentTarget.disabled = true;
    closeSheet({ instant: true });
    await completePractice({ kind: 'checkIn', talentId: talent.id, result });
  };
  openSheet([
    sheetHead(`${talent.name} · ${fmtValue(talent, talent.goal)}`, talent),
    el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: report('passed') }, raw('L111')),
    el('button', { type: 'button', class: 'btn btn-outline', onclick: report('notYet') }, raw('L112')),
  ]);
}

// ---- First practice (5.3.4, 6.17) ----

export function openFindStart(card, now) {
  const t = talentById(card.talent.id);
  const awaken = t.findStart === 'awaken';
  let value = roundValue(t.wholeNumbers, shownTarget(t));
  const step = t.step || (t.wholeNumbers ? 1 : 0.1);
  const input = el('input', {
    type: 'text', inputmode: 'decimal', class: 'num stepper-input', value: fmtNumber(value, t.wholeNumbers) || '', autocomplete: 'off', 'aria-label': raw('L104'),
  });
  const hint = el('p', { class: 'muted small' });
  const go = el('button', { type: 'button', class: 'btn btn-primary btn-main' }, raw('L104'));
  const paint = () => {
    const close = tooCloseToGoal(t, value);
    hint.textContent = close ? text('S297') : text(awaken ? 'S344' : 'S343');
    go.disabled = value === null || close;
  };
  const set = (v) => {
    value = v === null ? null : roundValue(t.wholeNumbers, v);
    input.value = value === null ? '' : fmtNumber(value, t.wholeNumbers);
    paint();
  };
  input.addEventListener('input', () => {
    const v = parseNumber(input.value);
    value = v === null ? null : roundValue(t.wholeNumbers, v);
    paint();
  });
  const dir = dirOf(t);
  const minus = el('button', { type: 'button', class: 'btn stepper-btn', 'aria-label': '−', onclick: () => set((value || 0) - step) }, '−');
  const plus = el('button', { type: 'button', class: 'btn stepper-btn', 'aria-label': '+', onclick: () => set((value || 0) + step) }, '+');
  void dir;
  go.addEventListener('click', async () => {
    if (go.disabled || value === null) return;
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
    el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => closeSheet() }, raw('L03')),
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
    el('span', { class: 'row-value muted num' }, fmtValue(t, shownTarget(t)) || ''),
    el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›')))),
  ]);
}

// ---- More (5.1.4) ----

const navButton = (label, value, onClick) => el('button', { type: 'button', class: 'row row-tap', onclick: onClick },
  el('span', { class: 'row-label' }, label),
  value ? el('span', { class: 'row-value muted clip' }, value) : null,
  el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›'));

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
        app.refresh({ force: true });
      },
    }, raw('L191')[0]),
    el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => closeSheet() }, raw('L03')),
  ]);
}

export function openMore(card, now) {
  const rows = [];
  const exceptId = card ? card.talent.id : null;
  const planned = new Set(talentsOfDay(state, now).map((t) => t.id));
  const others = state.talents.filter((t) => t.role === 'active' && t.id !== exceptId);
  if (others.length) {
    const notToday = others.filter((t) => !planned.has(t.id)).map((t) => t.name);
    rows.push(navButton(raw('L77'), notToday.join(' · '), () => otherTalentSheet(exceptId, now)));
  }
  if (card) {
    rows.push(navButton(raw('L120'), null, () => {
      closeSheet({ instant: true });
      app.needsWork(card.talent.id);
    }));
    rows.push(navButton(raw('L121'), null, () => {
      closeSheet({ instant: true });
      app.talent(card.talent.id);
    }));
  }
  // Rest today (6.23): once a week, not after a practice today; used up: gray, 0 left.
  const rest = restState(state, now);
  const restRow = el('button', {
    type: 'button',
    class: 'row row-tap row-two',
    disabled: !rest.can,
    onclick: () => {
      if (!restState(state, new Date()).can) return;
      closeSheet({ instant: true });
      openRestConfirm();
    },
  },
  el('span', { class: 'row-main' },
    el('span', { class: 'row-label' }, raw('L191')[0]),
    el('span', { class: 'muted small' }, text('S416'))),
  el('span', { class: 'row-value muted' }, text('S415', { n: rest.left })));
  openSheet([
    card ? el('p', { class: 'muted small' }, card.talent.name) : null,
    rows.length ? el('div', { class: 'group-card' }, rows) : null,
    el('div', { class: 'group-card' }, restRow),
    el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => closeSheet() }, raw('L03')),
  ].filter(Boolean));
}
