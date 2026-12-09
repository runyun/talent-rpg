// Add talent: 6 pages, one question each (spec 5.6), the optional Ask AI page (5.6.1),
// and Set up for talents from before data v5 (6.19: pages 3-5, prefilled, Save on page 5).

import { countFields } from '../model/count.js';
import { goalPicker, kindCards } from './countParts.js';
import { el, mount, svg } from '../dom.js';
import { text, raw, fill } from '../text.js';
import { CONFIG } from '../config.js';
import { dateKey } from '../time.js';
import {
  fmtNumber, fmtStep, fmtValue, parseNumber,
} from '../format.js';
import {
  state, newId, addTalent, saveTalent, addMetric, talentById, saveAnchors,
} from '../store.js';
import {
  applySetup, normalizeStep, roundValue, totalSteps, valueUnit,
} from '../model/practice.js';
import { newTalentRole } from '../model/roles.js';
import {
  PRACTICE_DIMENSIONS, dimKey, dimLabel, slotUse,
} from '../model/dims.js';
import { dimension as dimensionText } from '../text.js';
import {
  backButton, exampleBox, field, textInput, numberInput, setWhole, toggle, copyText,
} from './widgets.js';
import { dimIcon } from './icons.js';
import { anchorChooser, newDraft } from './anchors.js';
import { bigCardPreview } from './today.js';

const EPS = 1e-9;
const CHECK_ICON = '<path d="M5 12.5l4.5 4.5L19 7.5"/>';

// ---- Step size (5.6.2) ----

/**
 * The step range for a gap, in units of 1 (whole numbers) or 0.01:
 * min = max(1 unit, ceil(gap / 50)), max = floor(gap / 5), default gap / 12 kept in [min, max].
 * Returns null when Now or Goal is missing, { equal: true } when they match. kind:
 * 'slider' (max > min), 'single' (max = min), 'tooSmall' (max < min: no 5 steps possible).
 */
export function stepRange(now, goal, wholeNumbers) {
  if (now === null || now === undefined || goal === null || goal === undefined) return null;
  const gap = Math.abs(goal - now);
  if (gap < EPS) return { equal: true };
  const unit = valueUnit(wholeNumbers);
  const cfg = CONFIG.stepSlider;
  const min = Math.max(1, Math.ceil(gap / cfg.maxSteps / unit - EPS));
  const max = Math.floor(gap / cfg.minSteps / unit + EPS);
  const def = Math.min(Math.max(Math.round(gap / cfg.defaultSteps / unit), min), Math.max(min, max));
  let kind = 'slider';
  if (max === min) kind = 'single';
  if (max < min) kind = 'tooSmall';
  return {
    gap, unit, min, max, def, kind, possible: max >= min,
  };
}

/** The step (a number) for a range and chosen units; units outside the range are clamped. */
export function stepFor(r, units) {
  if (!r || r.equal || !r.possible) return null;
  const u = units === null || units === undefined ? r.def : Math.min(Math.max(units, r.min), r.max);
  return normalizeStep(u * r.unit, r.unit === 1);
}

/**
 * The step block of Add talent page 3 and Target & step (5.8.1): slider (or S296), S239, S311,
 * and the result card filled by `result(step, r)`. get(): { now, goal, wholeNumbers, unit, units }.
 * onUnits(units) stores a slider move. Returns { node, paint, ok() }.
 * limit(range) (Target & step, 5.8.2): { ok, maxUnits } - a smaller top for the slider so the
 * ranks still to go stay 2 steps apart; S383 shows at that top, and when ok is false.
 */
export function stepBlock({
  get, onUnits, result, limit = null,
}) {
  const label = el('p', { class: 'small num' });
  const capNote = el('p', { class: 'muted small', hidden: true }, text('S383'));
  const single = el('p', { class: 'muted small' }, text('S296'));
  const slider = el('input', { type: 'range', class: 'slider', step: '1' });
  const explain = el('p', { class: 'muted small' }, text('S311'));
  const card = el('div', { class: 'result-card' });
  const box = el('div', { class: 'stack' }, label, slider, capNote, single, explain);
  let ok = false;
  let shownStep = null; // the step on screen (after the Target & step cap)
  slider.addEventListener('input', () => {
    onUnits(Number(slider.value));
    paint();
  });
  function paint() {
    const v = get();
    const t = { unit: v.unit, wholeNumbers: v.wholeNumbers };
    let r = stepRange(v.now, v.goal, v.wholeNumbers);
    ok = false;
    capNote.hidden = true;
    let capped = false;
    if (r && !r.equal && r.possible && limit) {
      const lim = limit(r);
      if (!lim.ok) {
        box.hidden = true;
        card.hidden = false;
        card.replaceChildren(el('p', {}, text('S383')));
        return;
      }
      if (lim.maxUnits !== null && lim.maxUnits < r.max) {
        capped = true;
        const max = Math.max(1, lim.maxUnits);
        const min = Math.min(r.min, max);
        r = {
          ...r, max, min, def: Math.min(r.def, max), kind: max === min ? 'single' : 'slider',
        };
      }
    }
    if (!r) {
      box.hidden = true;
      card.hidden = true;
      return;
    }
    card.hidden = false;
    if (r.equal) {
      box.hidden = true;
      card.replaceChildren(el('p', {}, text('S243')));
      return;
    }
    if (r.kind === 'tooSmall') {
      box.hidden = true;
      card.replaceChildren(
        el('p', {}, text('S294', { gap: fmtValue(t, valueUnit(v.wholeNumbers) * CONFIG.stepSlider.minSteps) })),
        el('p', { class: 'muted small' }, text('S295')),
      );
      return;
    }
    box.hidden = false;
    const step = stepFor(r, v.units);
    shownStep = step;
    const dir = v.goal >= v.now ? 1 : -1;
    label.textContent = text('S239', { step: fmtStep(t, step, dir) });
    slider.hidden = r.kind !== 'slider';
    single.hidden = r.kind !== 'single';
    slider.min = String(r.min);
    slider.max = String(r.max);
    slider.value = String(Math.round(step / r.unit));
    const n = totalSteps(v.now, v.goal, step);
    capNote.hidden = !(capped && Math.round(step / r.unit) >= r.max);
    card.replaceChildren(...result(step, n, t));
    ok = n >= CONFIG.stepSlider.minSteps || (capped && Boolean(step));
  }
  return {
    node: el('div', { class: 'stack' }, box, card), paint, ok: () => ok, step: () => shownStep,
  };
}

// ---- Ask AI answer (5.6.1) ----

const LABELS = [
  ['part', 'part|dimension'],
  ['kind', 'grows by|grows|kind'],
  ['wholeNumbers', 'whole numbers?'],
  ['focus', 'focus'],
  ['unit', 'units?'],
  ['now', 'now|current|start'],
  ['goal', 'goal|target'],
  ['step', 'step'],
  ['checks', 'checks?'],
  ['becoming', "i[’']m becoming|i am becoming|becoming"],
];
const LABEL_RE = new RegExp(`(?:^|[^a-z’'])(${LABELS.map(([, p]) => p).join('|')})\\s*:`, 'gi');

function keyOfLabel(word) {
  const w = word.toLowerCase();
  for (const [key, p] of LABELS) if (new RegExp(`^(?:${p})$`).test(w)) return key;
  return null;
}

const firstNumber = (s) => {
  const m = String(s).match(/-?\d[\d,]*(\.\d+)?|-?\.\d+/);
  return m ? { n: parseNumber(m[0]), after: s.slice(m.index + m[0].length) } : null;
};

/** Clean a value: trim, drop trailing ·,. and brackets or quotes around the whole value. */
function cleanValue(v) {
  let s = v.trim().replace(/[\s·,.]+$/, '').trim();
  const pairs = [['(', ')'], ['[', ']'], ['"', '"'], ["'", "'"], ['“', '”']];
  for (const [a, b] of pairs) if (s.startsWith(a) && s.endsWith(b) && s.length >= 2) s = s.slice(1, -1).trim();
  return s;
}

/**
 * Read an AI answer: labels anywhere in the text (several on one line, markdown, list marks,
 * numbering and full-width colons are fine). Returns {} fields found (possibly empty).
 */
export function parseAiAnswer(answer) {
  const lines = String(answer || '').replace(/\uFF1A/g, ':').split(/\r?\n/).map((line) => line
    .replace(/\*\*|__|`/g, '')
    .replace(/^\s*(?:[#\-*•·]+|\d+[.)])\s*/, ''));
  const found = {};
  for (const line of lines) {
    const hits = [];
    LABEL_RE.lastIndex = 0;
    let m;
    while ((m = LABEL_RE.exec(line)) !== null) {
      hits.push({ key: keyOfLabel(m[1]), labelAt: m.index + m[0].search(/[a-z]/i), valueAt: m.index + m[0].length });
    }
    hits.forEach((h, i) => {
      if (!h.key || found[h.key] !== undefined) return;
      const end = i + 1 < hits.length ? hits[i + 1].labelAt : line.length;
      found[h.key] = cleanValue(line.slice(h.valueAt, end));
    });
  }
  const out = {};
  if (found.part) {
    const dim = PRACTICE_DIMENSIONS.find((d) => new RegExp(`^${d}\\b`, 'i').test(found.part));
    if (dim) out.part = dim;
  }
  // Grows by (5.6.1): Measured or Count.
  if (found.kind) {
    if (/count/i.test(found.kind)) out.kind = 'count';
    else if (/measured/i.test(found.kind)) out.kind = 'measured';
  }
  if (found.focus) out.focus = found.focus;
  // Unit: the first word only ("BPM (beats per minute)" -> "BPM"; spec 5.6.1 item 3).
  if (found.unit) out.unit = found.unit.split(/[\s(),;]+/).filter(Boolean)[0] || found.unit;
  if (found.becoming) out.becoming = found.becoming;
  for (const k of ['now', 'goal', 'step']) {
    if (found[k] === undefined) continue;
    const num = firstNumber(found[k]);
    if (num && num.n !== null) {
      out[k] = num.n;
      if (!out.unit && (k === 'goal' || k === 'now') && !found.unit) {
        const word = num.after.trim().replace(/^[(\s]+/, '').split(/[\s(),.;]+/)[0];
        if (word) out.unit = word;
      }
    }
  }
  if (!found.unit && out.unit === undefined) delete out.unit;
  if (found.wholeNumbers !== undefined) {
    if (/^(yes|y|true)\b/i.test(found.wholeNumbers)) out.wholeNumbers = true;
    else if (/^(no|n|false)\b/i.test(found.wholeNumbers)) out.wholeNumbers = false;
  }
  if (out.wholeNumbers !== undefined) out.wholeNumbersGiven = true;
  else if (out.now !== undefined || out.goal !== undefined) {
    out.wholeNumbers = ['now', 'goal', 'step'].every((k) => out[k] === undefined || Number.isInteger(out[k]));
  }
  if (found.checks) {
    const sep = found.checks.includes(';') ? ';' : ',';
    // The first letter of each check in capitals, the rest as written (spec 5.6.1 item 5).
    const checks = found.checks.split(sep).map((x) => cleanValue(x)).filter(Boolean).slice(0, 3)
      .map((x) => x.charAt(0).toUpperCase() + x.slice(1));
    if (checks.length) out.checks = checks;
  }
  return out;
}

/**
 * The prompt to copy (S230; " · " becomes a new line). goal, unit, identity: page 1; now: the Ask AI
 * page (the number of {now} uses the unit too). A unit or I'm becoming typed on page 1 is written
 * out and not asked for; a blank one is asked for, and {lines} counts the lines asked for.
 */
export function aiPrompt(name, goal, unit, now = null, identity = '') {
  const withUnit = (v) => (unit ? `${fmtNumber(v)} ${unit}` : fmtNumber(v));
  const who = (identity || '').trim();
  const goalLine = goal === null || goal === undefined ? text('S230_GOAL_LINE', {}, 1) : text('S230_GOAL_LINE', { goal: withUnit(goal) }, 0);
  const nowLine = now === null || now === undefined ? text('S230_NOW_LINE', {}, 1) : text('S230_NOW_LINE', { now: withUnit(now) }, 0);
  const unitLine = unit ? text('S230_UNIT_LINE', { unit }, 0) : text('S230_UNIT_LINE', {}, 1);
  const extra = (unit ? 0 : 1) + (who ? 0 : 1);
  // The optional parts go in first, so a blank one does not take a " · " line with it.
  const template = raw('S230')
    .replace('{becomingLine}', who ? text('S230_BECOMING_LINE', { identity: who }) : '')
    .replace('{unitAsk}', unit ? '' : raw('S230_UNIT_ASK'))
    .replace('{becomingAsk}', who ? '' : raw('S230_BECOMING_ASK'))
    .replace(/ {2,}/g, ' ');
  return fill(template, {
    talent: name, goalLine, nowLine, unitLine, lines: raw('S230_LINES')[extra],
  }).split(' · ').join('\n');
}

/**
 * Merge an Ask AI answer with what the user typed (spec 5.6.1 item 6): a goal from page 1 keeps
 * its goal and unit; a Now typed on the Ask AI page keeps that Now. A Step counted in another
 * unit than the user's is not used. Returns the fields and which of Focus, Now and Goal are known.
 */
export function mergeAiAnswer(f, got, userNow) {
  const out = { ...f };
  if (got.part && !f.dimension) out.dimension = got.part;
  const userGoal = f.goal !== null && f.goal !== undefined;
  const userUnit = (f.unit || '').trim();
  if (got.focus) out.focus = got.focus;
  if (!userGoal && got.goal !== undefined) out.goal = got.goal;
  if (!userUnit && got.unit !== undefined) out.unit = got.unit;
  if (userNow !== null && userNow !== undefined) out.now = userNow;
  else if (got.now !== undefined) out.now = got.now;
  const sameUnit = !userUnit || got.unit === undefined || got.unit.trim().toLowerCase() === userUnit.toLowerCase();
  const step = got.step !== undefined && got.step > 0 && sameUnit ? got.step : null;
  if (got.wholeNumbersGiven) out.wholeNumbers = got.wholeNumbers;
  else if (out.now !== null || out.goal !== null) {
    out.wholeNumbers = [out.now, out.goal, step].every((v) => v === null || v === undefined || Number.isInteger(v));
  }
  if (got.checks) out.checks = got.checks;
  // I'm becoming typed on page 1 wins; a blank one takes the AI's Becoming (spec 5.6.1 item 6).
  if (got.becoming && !(f.identity || '').trim()) out.identity = got.becoming;
  const read = Object.keys(got).filter((k) => k !== 'wholeNumbersGiven' && k !== 'kind').length
    + (userGoal ? 1 : 0) + (userNow !== null && userNow !== undefined ? 1 : 0);
  return { f: out, step, read };
}

/** A Count goal from a number (page 1, Ask AI): whole, 12 at least; none: 60 (5.6.3). */
export function firstCountGoal(goal) {
  return goal !== null && goal !== undefined && goal > 0
    ? Math.max(CONFIG.count.minGoal, Math.round(goal)) : CONFIG.count.defaultGoal;
}

function newTalentRecord(f, step, now) {
  const whole = f.wholeNumbers;
  return {
    id: newId(),
    schema: 8,
    name: f.name.trim(),
    dimension: f.dimension || null,
    role: f.role || 'active',
    roleSince: dateKey(new Date(now)),
    createdAt: now,
    rank: 'E',
    stars: 0,
    reachedCAt: null,
    identity: (f.identity || '').trim(),
    focus: (f.focus || '').trim(),
    quickPlan: (f.quickPlan || '').trim(),
    anchors: f.anchors || { weekday: null, weekend: 'same' },
    unit: (f.unit || '').trim(),
    wholeNumbers: whole,
    estimate: roundValue(whole, f.now),
    start: null,
    goal: roundValue(whole, f.goal),
    step,
    target: null,
    bestValue: null,
    rankValues: null,
    passStreak: 0,
    missStreak: 0,
    lastPass: null,
    bounces: {},
    plateau: { active: false, since: null },
    challenge: {
      openRank: null, lastAttemptDate: null, failedAt: null, practicedSinceFail: false, askedFirst: [],
    },
    starPassesAtGoal: 0,
    checks: f.checks.map((c) => (c || '').trim()).filter(Boolean).slice(0, 3),
    needsWork: [],
    fixed: [],
    needsSetup: false,
    findStart: null,
    masterAsked: false,
    masteredAt: null,
    lastCheckIn: null,
    awayEasedAt: null,
    kind: 'measured', // data v13 (4.3)
    count: null,
    // A Count talent (6.26): start 0, no step, today's target 1, the goal in times.
    ...(f.kind === 'count' ? countFields(f.countGoal) : {}),
  };
}

/**
 * The 4 parts as 2x2 tiles (Add talent page 2 and the page after Ask AI): icon, name, examples
 * (D02-D05) and S378 "{n} open" or S390 "Full · starts dormant". exceptId: a talent already saved.
 */
export function dimensionTiles(value, onPick, { exceptId = null, compact = false } = {}) {
  const node = el('div', { class: `dim-tiles${compact ? ' compact' : ''}` });
  const note = el('p', { class: 'muted small', hidden: true });
  function paint(cur) {
    node.replaceChildren(...PRACTICE_DIMENSIONS.map((dim) => {
      const use = slotUse(state, dim, exceptId);
      const d = dimensionText(dimKey(dim));
      return el('button', {
        type: 'button',
        class: `dim-tile${cur === dim ? ' on' : ''}`,
        'aria-pressed': cur === dim ? 'true' : 'false',
        onclick: () => { onPick(dim); paint(dim); },
      },
      dimIcon(dim),
      el('span', { class: 'dim-tile-name' }, dimLabel(dim)),
      compact ? null : el('span', { class: 'muted small' }, d ? d.examples : ''),
      el('span', { class: 'muted small' }, use.open > 0 ? text('S378', { n: use.open }) : text('S390')));
    }));
    const full = cur && slotUse(state, cur, exceptId).open === 0;
    note.hidden = !full;
    if (full) note.textContent = text('S389', { dimension: dimLabel(cur) });
  }
  paint(value);
  return { node: el('div', { class: 'stack' }, node, note), paint };
}

// ---- The flow ----

/**
 * renderAddTalent(root, { onboarding, setupId, onDone(talent), onCancel })
 * setupId: Set up an existing talent (pages 3-5 only).
 */
export function renderAddTalent(root, {
  onboarding = false, setupId = null, dimension = null, onDone, onCancel, toMeasuredId = null, onBack = null,
}) {
  const setupTalent = setupId ? talentById(setupId) : null;
  // Grows by, Count -> Measured (5.8.6): only page 5, full screen; Save switches the kind.
  const switchTalent = toMeasuredId ? talentById(toMeasuredId) : null;
  const openedAt = Date.now();
  const f = {
    name: setupTalent ? setupTalent.name : (switchTalent ? switchTalent.name : ''),
    identity: '',
    dimension: setupTalent ? setupTalent.dimension : dimension, // a part page preselects its part (5.18)
    goal: setupTalent ? setupTalent.goal : null,
    unit: setupTalent ? setupTalent.unit || '' : '',
    focus: setupTalent ? setupTalent.focus || '' : '',
    quickPlan: setupTalent ? setupTalent.quickPlan || '' : '',
    now: setupTalent ? (setupTalent.start !== null && setupTalent.start !== undefined ? setupTalent.start : setupTalent.estimate) : null,
    wholeNumbers: setupTalent ? setupTalent.wholeNumbers !== false : true,
    stepUnits: null, // chosen step in slider units; null = default
    checks: setupTalent ? (setupTalent.checks || []).slice() : [],
    kind: null, // 'measured' | 'count' (page 3); null = the default of the part
    countGoal: null, // the Count goal (5.6.3); null = page 1's goal, or 60
    kindPicked: false, // page 3 was answered (Ask AI then keeps the user's kind, 5.6.1)
  };
  const anchors = anchorChooser(newDraft(null)); // page 6 keeps its choices when going back
  let aiNow = null; // Now typed on the Ask AI page
  // Pages 1-7 of 5.6: name, part, how it grows ('kind'), focus, numbers (or the Count goal),
  // checks, anchors. Set up (6.19) is Measured only.
  const pages = setupTalent ? [3, 4, 5] : (switchTalent ? [4] : [1, 2, 'kind', 3, 4, 5, 6]);
  // Social and Spiritual start on Count, the others on Measured (5.6 page 3).
  const kindOf = () => f.kind || (['social', 'spiritual'].includes(f.dimension) ? 'count' : 'measured');
  let at = 0;
  let saving = false;
  let added = null; // the talent saved straight from Ask AI (the last page only)

  // Keep the bottom button right above the keyboard (spec 5.6).
  const vv = window.visualViewport;
  const onViewport = () => {
    const bar = root.querySelector('.flow-bottom');
    if (!bar || !vv) return;
    const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    bar.style.bottom = `${covered}px`;
  };
  if (vv) {
    vv.addEventListener('resize', onViewport);
    vv.addEventListener('scroll', onViewport);
  }
  const cleanup = () => {
    if (vv) {
      vv.removeEventListener('resize', onViewport);
      vv.removeEventListener('scroll', onViewport);
    }
  };

  const range = () => stepRange(f.now, f.goal, f.wholeNumbers);
  const currentStep = () => stepFor(range(), f.stepUnits);

  function show() {
    const page = added ? 'added' : pages[at];
    const built = PAGE[page]();
    const top = el('div', { class: 'flow-top' },
      at > 0 && !added ? backButton(() => { at -= 1; show(); })
        : (switchTalent ? backButton(() => { cleanup(); onBack(); }) : el('span')),
      !onboarding && !added ? el('button', {
        type: 'button', class: 'btn-text', onclick: () => { cleanup(); onCancel(); },
      }, raw('L03')) : el('span'));
    const share = added ? 1 : (at + 1) / pages.length;
    const progress = el('div', { class: 'flow-progress' }, el('span', { style: `width:${Math.round(share * 100)}%` }));
    // From page 2 on: S484 under the progress bar, the talent's name in bold.
    const who = page !== 1 && f.name.trim()
      ? el('p', { class: 'muted small flow-who' }, raw('S484').split('{talent}').flatMap((part, i) => (i ? [el('b', {}, f.name.trim()), part] : [part])).filter(Boolean))
      : null;
    mount(root, el('section', { class: 'flow fade-in' }, top, progress, who,
      el('div', { class: 'flow-body' }, built.body),
      built.bottom ? el('div', { class: 'flow-bottom' }, built.bottom) : null));
    onViewport();
    if (built.focus) setTimeout(() => built.focus.focus(), 50);
  }

  const next = () => {
    at += 1;
    show();
  };

  const nextButton = (enabled, onClick = next, label = raw('L87')) => {
    const b = el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: () => { if (!b.disabled) onClick(); } }, label);
    b.disabled = !enabled;
    return b;
  };

  const question = (key) => el('h1', { class: 'flow-q' }, text(key));
  const help = (key) => el('p', { class: 'muted' }, text(key));

  // Page 1: name, goal and I'm becoming.
  function page1() {
    const name = textInput(f.name, { maxlength: 60 });
    const goal = numberInput(f.goal === null ? '' : f.goal, { whole: f.wholeNumbers });
    const unit = textInput(f.unit, { maxlength: 20, autocapitalize: 'none' });
    const identity = textInput(f.identity, { maxlength: 60, placeholder: text('S386') });
    const L137 = raw('L137');
    const go = nextButton(Boolean(f.name.trim()));
    const ai = el('button', { type: 'button', class: 'btn btn-outline', disabled: !f.name.trim() || undefined, onclick: () => askAi() }, raw('L133'));
    name.addEventListener('input', () => {
      f.name = name.value;
      go.disabled = !f.name.trim();
      ai.disabled = !f.name.trim();
    });
    goal.addEventListener('input', () => { f.goal = parseNumber(goal.value); f.stepUnits = null; });
    unit.addEventListener('input', () => { f.unit = unit.value.trim(); });
    identity.addEventListener('input', () => { f.identity = identity.value; });
    return {
      body: [question('S106'), name, question('S227'),
        el('div', { class: 'pair' }, field(L137[1], goal), field(L137[2], unit)),
        field(text('S385'), identity),
        exampleBox('S126', text), ai],
      bottom: go,
      focus: name,
    };
  }

  // Page 2: the part of you it grows (full part: it starts dormant, S389).
  function page2() {
    const go = nextButton(Boolean(f.dimension));
    const tiles = dimensionTiles(f.dimension, (dim) => {
      f.dimension = dim;
      go.disabled = false;
    });
    return { body: [question('S387'), help('S388'), tiles.node], bottom: go };
  }

  // Page 3 of 5.6: how it grows, Measured or Count (two cards, one picked: thick frame and ✓).
  function pageKind() {
    const cards = kindCards(kindOf(), (k) => {
      f.kind = k;
      f.kindPicked = true;
    });
    const box = cards.node;
    return {
      body: [question('S642'), box, el('p', { class: 'muted small' }, text('S647'))],
      bottom: nextButton(true, () => {
        f.kind = kindOf();
        f.kindPicked = true;
        next();
      }),
    };
  }

  // Page 5 of 5.6 for a Count talent (5.6.3): the goal in times, the six ranks, S650.
  function pageCountGoal() {
    const picker = goalPicker({
      goal: f.countGoal ?? firstCountGoal(f.goal),
      onChange: (v) => { f.countGoal = v; },
    });
    f.countGoal = picker.value();
    return {
      body: [question('S648'), el('p', { class: 'muted' }, text('S649', { talent: f.name.trim() })), picker.node],
      bottom: nextButton(true, () => {
        f.countGoal = picker.value();
        next();
      }),
    };
  }

  // Page 3: focus and the 2-minute version (both optional).
  function page3() {
    const input = textInput(f.focus, { maxlength: 80 });
    const quick = textInput(f.quickPlan, { maxlength: 80 });
    input.addEventListener('input', () => { f.focus = input.value; });
    quick.addEventListener('input', () => { f.quickPlan = quick.value; });
    return {
      body: [question('S234'), help('S235'), input, exampleBox('S236', text),
        field(text('S396'), quick), el('p', { class: 'muted small' }, text('S397'))],
      bottom: nextButton(true),
      focus: input,
    };
  }

  // Page 4: now, goal, unit, whole numbers, step (5.6.2); a Count talent's goal instead (5.6.3).
  function page4() {
    if (!setupTalent && !switchTalent && kindOf() === 'count') return pageCountGoal();
    const L137 = raw('L137');
    const now = numberInput(f.now === null ? '' : f.now, { whole: f.wholeNumbers });
    const goal = numberInput(f.goal === null ? '' : f.goal, { whole: f.wholeNumbers });
    const unit = textInput(f.unit, { maxlength: 20, autocapitalize: 'none' });
    const go = switchTalent ? nextButton(false, saveMeasured, raw('L21')) : nextButton(false, next);
    const block = stepBlock({
      get: () => ({
        now: f.now, goal: f.goal, wholeNumbers: f.wholeNumbers, unit: f.unit, units: f.stepUnits,
      }),
      onUnits: (u) => { f.stepUnits = u; },
      result: (step, n, t) => [
        el('p', { class: 'num' }, text('S240', { value: fmtValue(t, roundValue(f.wholeNumbers, f.now)) })),
        el('p', { class: 'muted small num' }, text('S241', { n, k: 2 * n })),
      ],
    });
    const paint = () => {
      block.paint();
      go.disabled = !block.ok();
    };
    now.addEventListener('input', () => { f.now = parseNumber(now.value); f.stepUnits = null; paint(); });
    goal.addEventListener('input', () => { f.goal = parseNumber(goal.value); f.stepUnits = null; paint(); });
    unit.addEventListener('input', () => { f.unit = unit.value.trim(); paint(); });
    block.node.addEventListener('input', () => { go.disabled = !block.ok(); });
    const whole = toggle(f.wholeNumbers, (on) => {
      f.wholeNumbers = on;
      f.stepUnits = null;
      setWhole(now, on);
      setWhole(goal, on);
      paint();
    }, raw('L138'));
    paint();
    return {
      body: [question('S238'),
        el('div', { class: 'triple' }, field(L137[0], now), field(L137[1], goal), field(L137[2], unit)),
        el('label', { class: 'row row-plain' }, el('span', { class: 'row-label' }, raw('L138')), whole),
        block.node, el('p', { class: 'muted small' }, text('S242')), exampleBox('S244', text)],
      bottom: go,
      focus: f.now === null ? now : null,
    };
  }

  // Page 5: up to 3 checks (optional).
  function page5() {
    const box = el('div', { class: 'stack' });
    const inputs = [];
    const bottom = el('div');
    const paintBottom = () => {
      const any = f.checks.some((c) => c && c.trim());
      if (setupTalent) bottom.replaceChildren(nextButton(true, saveSetup, raw('L21')));
      else bottom.replaceChildren(nextButton(true, next, any ? raw('L87') : raw('L15')));
    };
    const addInput = (value) => {
      const i = inputs.length;
      const input = textInput(value, { maxlength: 80 });
      input.addEventListener('input', () => {
        f.checks[i] = input.value;
        if (input.value.trim() && i === inputs.length - 1 && inputs.length < 3) addInput('');
        paintBottom();
      });
      inputs.push(input);
      box.append(input);
    };
    const start = f.checks.filter((c) => c && c.trim());
    f.checks = start.slice();
    start.forEach((c) => addInput(c));
    if (inputs.length < 3) addInput('');
    paintBottom();
    return {
      body: [question('S245'), help('S246'), box, exampleBox('S247', text)],
      bottom,
      focus: inputs[0],
    };
  }

  // Page 6: anchors (optional). The role comes by itself (spec 6.13).
  function page6() {
    const saveBtn = nextButton(true, () => save(true), raw('L21'));
    const skip = el('button', { type: 'button', class: 'btn-text', onclick: () => save(false) }, raw('L15'));
    // Under the anchors: the big card as it will look on Today (L242), not tappable.
    let preview = null;
    try {
      const t = newTalentRecord({
        ...f, kind: kindOf(), role: 'active', anchors: { weekday: null, weekend: 'same' },
      }, kindOf() === 'count' ? null : currentStep(), Date.now());
      preview = el('section', { class: 'group' }, el('h2', { class: 'group-title' }, raw('L242')), bigCardPreview(t));
    } catch (err) {
      console.error(err);
    }
    return {
      body: [question('S251'), help('S398'), anchors.node, preview],
      bottom: el('div', { class: 'stack' }, saveBtn, skip),
    };
  }

  /** After Ask AI saved the talent: S289 card, S399, the part (S400) and the anchors. */
  function pageAdded() {
    const t = added;
    const dir = t.goal >= t.estimate ? 1 : -1;
    const checks = (t.checks || []).length;
    const card = el('div', { class: 'result-card added-card' },
      el('div', { class: 'added-head' }, el('span', { class: 'check-icon small-check' }, svg(CHECK_ICON)),
        el('p', { class: 'talent-name' }, text('S289', { talent: t.name }))),
      t.focus ? el('p', {}, t.focus) : null,
      t.kind === 'count'
        ? el('p', { class: 'muted small num' }, text(checks === 1 ? 'S661_ONE' : 'S661', { goal: fmtNumber(t.goal, true), n: checks || null }))
        : el('p', { class: 'muted small num' }, text('S290', {
          value: fmtValue(t, t.estimate), goal: fmtValue(t, t.goal), step: fmtStep(t, t.step, dir), n: checks || null,
        })));
    const saveBtn = nextButton(Boolean(f.dimension), saveAdded, raw('L21'));
    const tiles = dimensionTiles(f.dimension, (dim) => {
      f.dimension = dim;
      saveBtn.disabled = false;
    }, { exceptId: t.id, compact: true });
    return {
      body: [card, el('h1', { class: 'flow-q' }, text('S399')),
        el('p', { class: 'small' }, text('S400', { dimension: f.aiPart ? dimLabel(f.aiPart) : null })),
        tiles.node,
        el('p', { class: 'small muted' }, text('S251')),
        anchors.node],
      bottom: saveBtn,
    };
  }

  const PAGE = {
    1: page1, 2: page2, kind: pageKind, 3: page3, 4: page4, 5: page5, 6: page6, added: pageAdded,
  };

  async function save(withAnchors) {
    if (saving) return;
    saving = true;
    const now = Date.now();
    const draft = anchors.draft;
    const talent = newTalentRecord({
      ...f,
      kind: kindOf(),
      role: newTalentRole(state, f.dimension),
      anchors: withAnchors ? draft.result() : { weekday: null, weekend: 'same' },
    }, currentStep(), now);
    await addTalent(talent, withAnchors ? draft.changedAnchors() : []);
    addMetric({ type: 'addTalent', at: now, seconds: Math.round((now - openedAt) / 1000) });
    cleanup();
    onDone(talent);
  }

  async function saveAdded() {
    if (saving || !f.dimension) return;
    saving = true;
    const now = Date.now();
    const draft = anchors.draft;
    const t = {
      ...talentById(added.id),
      dimension: f.dimension,
      role: newTalentRole(state, f.dimension, added.id),
      roleSince: dateKey(new Date(now)),
      anchors: draft.result(),
    };
    await saveAnchors(draft.changedAnchors(), [t]);
    addMetric({ type: 'addTalent', at: now, seconds: Math.round((now - openedAt) / 1000) });
    cleanup();
    onDone(t);
  }

  /** Grows by, Count -> Measured (5.8.6): the numbers of page 5; the first practice finds the start. */
  async function saveMeasured() {
    if (saving) return;
    saving = true;
    const t = talentById(switchTalent.id);
    const whole = f.wholeNumbers;
    await saveTalent({
      ...t,
      kind: 'measured',
      count: null,
      unit: f.unit.trim(),
      wholeNumbers: whole,
      estimate: roundValue(whole, f.now),
      goal: roundValue(whole, f.goal),
      step: currentStep(),
      start: null,
      target: null,
      rankValues: null,
      bestValue: null,
      findStart: null,
      passStreak: 0,
      missStreak: 0,
    });
    addMetric({ type: 'stepEdit', at: Date.now(), talentId: t.id });
    cleanup();
    onDone();
  }

  async function saveSetup() {
    if (saving) return;
    saving = true;
    const t = talentById(setupTalent.id);
    const next5 = applySetup(t, {
      focus: f.focus.trim(),
      unit: f.unit.trim(),
      now: f.now,
      goal: f.goal,
      step: currentStep(),
      wholeNumbers: f.wholeNumbers,
      checks: f.checks.map((c) => (c || '').trim()).filter(Boolean).slice(0, 3),
    });
    next5.quickPlan = f.quickPlan.trim();
    await saveTalent(next5);
    cleanup();
    onDone(next5);
  }

  // ---- Ask AI (5.6.1) ----
  function askAi() {
    const L137 = raw('L137');
    const unit = f.unit.trim();
    const promptBox = el('pre', { class: 'prompt-box' });
    let prompt = '';
    const paintPrompt = () => {
      prompt = aiPrompt(f.name.trim(), f.goal, unit, aiNow, f.identity);
      promptBox.textContent = prompt;
    };
    paintPrompt();
    const nowInput = numberInput(aiNow === null ? '' : aiNow);
    nowInput.addEventListener('input', () => {
      aiNow = parseNumber(nowInput.value);
      paintPrompt();
    });
    const copyBtn = el('button', { type: 'button', class: 'btn btn-outline' }, raw('L135'));
    copyBtn.addEventListener('click', async () => {
      if (await copyText(prompt)) {
        copyBtn.textContent = text('S90');
        setTimeout(() => { copyBtn.textContent = raw('L135'); }, 2000);
      }
    });
    const answer = el('textarea', { rows: '7', class: 'answer' });
    const message = el('p', { class: 'muted small', hidden: true });
    const fill = el('button', {
      type: 'button',
      class: 'btn btn-primary btn-main',
      onclick: async () => {
        const got = parseAiAnswer(answer.value);
        const merged = mergeAiAnswer(f, got, aiNow);
        if (!merged.read && !got.kind) {
          message.textContent = text('S232');
          message.hidden = false;
          return;
        }
        // The kind (5.6.1): the user's page 3, else Grows by, else the part.
        const part = f.dimension || merged.f.dimension || null;
        const kind = f.kindPicked ? kindOf() : (got.kind || (['social', 'spiritual'].includes(part) ? 'count' : 'measured'));
        if (kind === 'count') {
          // Count: Now, Unit, Step and Whole numbers are not used; the goal is whole, 12 at least.
          const userGoal = f.goal !== null && f.goal !== undefined;
          const goal = userGoal ? f.goal : (got.goal !== undefined ? got.goal : null);
          if (got.part && !f.dimension) f.dimension = got.part;
          if (got.part) f.aiPart = got.part;
          if (got.focus) f.focus = got.focus;
          if (got.checks) f.checks = got.checks;
          if (got.becoming && !(f.identity || '').trim()) f.identity = got.becoming;
          f.kind = 'count';
          if (goal !== null) {
            f.countGoal = firstCountGoal(goal);
            if (saving) return;
            saving = true;
            const now = Date.now();
            const talent = newTalentRecord({ ...f, dimension: null, role: 'dormant' }, null, now);
            await addTalent(talent, []);
            saving = false;
            added = talent;
            show();
            return;
          }
          const L162 = raw('L162');
          const missing = [];
          if (!f.dimension) missing.push(L162[0]);
          missing.push(L162[3]);
          message.textContent = text('S293', { fields: missing.join(', ') });
          message.hidden = false;
          setTimeout(() => {
            at = pages.indexOf(f.dimension ? 4 : 2);
            show();
          }, 1500);
          return;
        }
        Object.assign(f, merged.f);
        f.kind = 'measured';
        if (got.part) f.aiPart = got.part;
        f.stepUnits = null;
        const r = range();
        if (merged.step !== null && r && !r.equal && r.possible) f.stepUnits = Math.round(merged.step / r.unit);
        const cuts = r && !r.equal && r.possible;
        if (f.now !== null && f.goal !== null && cuts) {
          // Now and Goal read and 5 ranks fit: save the talent right away (dormant until the
          // part is picked on the next page, so a closed app never goes over a part's slots).
          if (saving) return;
          saving = true;
          const now = Date.now();
          const talent = newTalentRecord({ ...f, dimension: null, role: 'dormant' }, currentStep(), now);
          await addTalent(talent, []);
          saving = false;
          added = talent;
          show();
          return;
        }
        const L162 = raw('L162');
        const missing = [];
        if (!f.dimension) missing.push(L162[0]);
        if (f.now === null) missing.push(L162[2]);
        if (f.goal === null || !cuts) missing.push(L162[3]);
        message.textContent = text('S293', { fields: missing.join(', ') });
        message.hidden = false;
        setTimeout(() => {
          at = pages.indexOf(f.dimension ? 4 : 2);
          show();
        }, 1500);
      },
    }, raw('L136'));
    mount(root, el('section', { class: 'flow fade-in' },
      el('div', { class: 'flow-top' }, backButton(() => show()),
        !onboarding ? el('button', { type: 'button', class: 'btn-text', onclick: () => { cleanup(); onCancel(); } }, raw('L03')) : el('span')),
      el('div', { class: 'flow-body' },
        el('h1', { class: 'flow-q' }, raw('L134')),
        field(L137[0], el('div', { class: 'start-row' }, nowInput, unit ? el('span', { class: 'muted' }, unit) : null)),
        el('p', { class: 'muted small' }, text('S333')),
        el('p', { class: 'small' }, text('S229')),
        promptBox,
        copyBtn,
        el('p', { class: 'small' }, text('S231')),
        answer,
        message),
      el('div', { class: 'flow-bottom' }, fill)));
    onViewport();
  }

  show();
  return cleanup;
}
