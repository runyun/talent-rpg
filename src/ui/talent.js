// Talent page and its pages (spec 5.8; part of the Talents tab). Stage 12: target, challenge
// entry, focus, records, checks, Settings (Target & step, Mon–Fri and Sat–Sun anchors, part,
// role) and Talent (rename, I'm becoming, 2-minute version, awaken, delete). The journey chart,
// the Records page and Master it come in stage 15. Target & step (5.8.2).

import { el, mount } from '../dom.js';
import { text, raw } from '../text.js';
import { CONFIG } from '../config.js';
import { dateKey, fmtDateKey, monthDay } from '../time.js';
import {
  fmtNumber, fmtStep, fmtValue, parseNumber,
} from '../format.js';
import {
  state, talentById, saveTalent, deleteTalent, applyUpdates, deleteMedia, addMetric, newId,
} from '../store.js';
import {
  computeRankValues, dirOf, roundValue, shownTarget,
} from '../model/practice.js';
import {
  roleAllowed, roleChange, changeDimension,
} from '../model/roles.js';
import { dimLabel } from '../model/dims.js';
import { relinkAfter, settingFor, settingName } from '../model/anchors.js';
import { STAR, challengeEntry } from '../model/challenge.js';
import {
  backButton, group, navRow, rankLadder, confirmDeleteButton, swipeRow,
  onLongPress, openSheet, closeSheet, textInput, numberInput, field, toggle, showNote,
} from './widgets.js';
import { textSheet } from './sheets.js';
import { anchorSheet } from './anchors.js';
import {
  stepBlock, stepRange, stepFor, dimensionTiles,
} from './addTalent.js';
import { app } from './app.js';

const isNum = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));

function pageTop() {
  return el('div', { class: 'page-top' }, backButton(() => app.back()));
}

/** Old trial records with a value (shown in Challenges, spec 4.6). */
function oldTrials(talentId) {
  return state.trials.filter((r) => r.talentId === talentId && isNum(r.value));
}

function challengeRecords(talentId) {
  return state.sessions.filter((r) => r.talentId === talentId && (r.kind === 'challenge' || r.kind === 'checkpoint'));
}

function oldRecordings(talentId) {
  return state.media.filter((m) => m.talentId === talentId);
}

/** Delete a talent; talents set to come right after it take its place (spec 6.8). */
export async function removeTalent(talentId) {
  await deleteTalent(talentId, relinkAfter(state, talentId));
}

// ---- Role changes (6.13, 6.18) ----

/**
 * Change a role. Dormant asks first (S322, S323, L168). Leaving Dormant is an awakening: after
 * fewer than 7 days the talent is back as it was (S325); after 7 days or more its next practice
 * is Find your start (S275). onDone({ soft: true }) when nothing changed (the sheet was closed).
 */
export async function changeRole(t, role, onDone) {
  if (role === t.role || (role !== 'dormant' && t.role !== 'dormant')) return;
  if (role === 'dormant') {
    dormantSheet(t, onDone);
    return;
  }
  if (!roleAllowed(state, t.id, 'active')) return;
  const out = roleChange(talentById(t.id), 'active');
  await applyUpdates({ talents: [out.talent] });
  onDone({}); // redraw first: a new page clears notes
  if (out.awaken === 'findStart') showNote(text('S275', { talent: t.name, n: out.days, rank: t.rank }));
  else showNote(text('S325', { talent: t.name, value: fmtValue(t, shownTarget(t)) }));
}

/** Make dormant? (spec 6.18): S322, S323, L168 Make dormant, L03 Cancel. Tap outside = cancel. */
function dormantSheet(t, onDone) {
  let changed = false;
  openSheet([
    el('h2', { class: 'sheet-title' }, text('S322', { talent: t.name })),
    el('p', {}, text('S323')),
    el('button', {
      type: 'button',
      class: 'btn btn-primary btn-main',
      onclick: async (e) => {
        e.currentTarget.disabled = true;
        changed = true;
        await applyUpdates({ talents: [roleChange(talentById(t.id), 'dormant').talent] });
        closeSheet({ instant: true });
        onDone({});
      },
    }, raw('L168')),
    el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => closeSheet() }, raw('L03')),
  ], { onClose: () => { if (!changed) onDone({ soft: true }); } });
}

/** The role sheet (5.8 item 7): Active (gray when the part's slots are full, S379), Dormant. */
function roleSheet(t, onDone) {
  const canWake = roleAllowed(state, t.id, 'active');
  const note = el('p', { class: 'muted small', hidden: true }, text('S379', { dimension: dimLabel(t.dimension) }));
  const pick = (role) => {
    if (role === 'active' && !canWake) {
      note.hidden = false;
      return;
    }
    closeSheet({ instant: true });
    changeRole(talentById(t.id), role, onDone);
  };
  const row = (role, label) => el('button', {
    type: 'button',
    class: `row row-tap${role === 'active' && !canWake && t.role !== 'active' ? ' off' : ''}`,
    onclick: () => pick(role),
  }, el('span', { class: 'row-label' }, label), el('span', { class: 'row-value' }, t.role === role ? '✓' : ''));
  openSheet([
    el('h2', { class: 'sheet-title' }, raw('L128')[5]),
    el('div', { class: 'group-card' }, row('active', raw('L166')), row('dormant', raw('L47'))),
    note,
    el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => closeSheet() }, raw('L03')),
  ]);
}

/** The part sheet (5.8 item 7): a full part makes the talent dormant (S389 first). */
function dimensionSheet(t, onDone) {
  let dim = t.dimension;
  const save = el('button', {
    type: 'button',
    class: 'btn btn-primary btn-main',
    onclick: async () => {
      if (!dim) return;
      save.disabled = true;
      await saveTalent(changeDimension(state, talentById(t.id), dim));
      closeSheet();
      onDone();
    },
  }, raw('L21'));
  const tiles = dimensionTiles(dim, (d) => { dim = d; }, { exceptId: t.id, compact: true });
  openSheet([
    el('h2', { class: 'sheet-title' }, raw('L128')[4]),
    tiles.node,
    save,
    el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => closeSheet() }, raw('L03')),
  ]);
}

/** Rename (5.8 item 8). */
export function renameSheet(t, onDone) {
  textSheet({
    title: raw('L18'),
    value: t.name,
    maxlength: 60,
    onSave: async (v) => {
      await saveTalent({ ...talentById(t.id), name: v });
      onDone();
    },
  });
}

/** Long-press menu on a Talents row (5.2 item 3): Rename, Dormant (asks first), Delete. */
export function talentMenu(t, onDone) {
  openSheet([
    el('p', { class: 'muted' }, t.name),
    el('button', { type: 'button', class: 'btn', onclick: () => renameSheet(t, onDone) }, raw('L18')),
    t.role === 'dormant' ? null : el('button', {
      type: 'button',
      class: 'btn',
      onclick: () => {
        closeSheet({ instant: true });
        changeRole(talentById(t.id), 'dormant', () => onDone());
      },
    }, raw('L47')),
    confirmDeleteButton(async () => {
      await removeTalent(t.id);
      closeSheet();
      onDone();
    }),
    el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => closeSheet() }, raw('L03')),
  ].filter(Boolean));
}

/** The anchor of a day type for a Settings cell or a Talents row: name, Off (S380 / S381) or null. */
export function anchorText(t, type) {
  const s = settingFor(t, type);
  if (s && s.kind === 'off') return text(type === 'weekend' ? 'S380' : 'S381');
  return settingName(state, s, (name) => text('L188', { talent: name }, 1));
}

// ---- Talent page ----

/**
 * The values under the ladder: the stored rank values after Find your start; before it, cut
 * from the estimate on the spot (not saved) with S337 under the ladder. None for Set up.
 */
function ladderValues(t) {
  if (t.needsSetup) return null;
  const list = (v) => CONFIG.ranks.map((r) => fmtNumber(v[r], t.wholeNumbers));
  if (t.start !== null && t.start !== undefined && t.rankValues) return { list: list(t.rankValues), unit: t.unit || '' };
  const ok = (x) => x !== null && x !== undefined && x !== '';
  if (!ok(t.estimate) || !ok(t.goal) || !t.step || t.estimate === t.goal) return null;
  const v = computeRankValues({
    start: t.estimate, goal: t.goal, step: t.step, wholeNumbers: t.wholeNumbers,
  });
  return { list: list(v), unit: t.unit || '', estimated: true };
}

export function renderTalent(root, talentId, { openChecks = false } = {}) {
  const t = talentById(talentId);
  if (!t) {
    app.back();
    return;
  }
  const L127 = raw('L127');
  const L128 = raw('L128');
  const rerender = () => app.refresh();
  const ladder = ladderValues(t);
  const target = fmtValue(t, shownTarget(t));

  // Challenge entry (same as the Today card), and the plateau note once (5.8 item 3).
  const top = [];
  const entry = challengeEntry(state, t, new Date());
  if (entry) {
    top.push(entry.ready
      ? el('button', { type: 'button', class: 'hint hint-tap', onclick: () => app.challenge(t.id) },
        el('span', { class: 'hint-lines' }, el('span', {}, entry.rank === STAR ? text('S211') : text('S144', { rank: entry.rank })), el('span', { class: 'muted small' }, text('S145'))),
        el('span', { class: 'chev muted' }, '›'))
      : el('div', { class: 'hint' }, el('span', { class: 'hint-lines' }, el('span', {}, text('S146', { rank: entry.rank === STAR ? 'S' : entry.rank })))));
  }
  if (t.plateau && t.plateau.active && !t.plateau.noteShown) {
    top.push(el('p', { class: 'muted small' }, text('S225', { step: fmtStep(t, t.step, dirOf(t)) })));
    saveTalent({ ...t, plateau: { ...t.plateau, noteShown: true } });
  }

  const focus = navRow(L128[0], t.focus || '—', () => textSheet({
    title: L128[0],
    value: t.focus,
    maxlength: 80,
    onSave: async (v) => {
      await saveTalent({ ...talentById(t.id), focus: v });
      addMetric({ type: 'focusEdit', at: Date.now(), talentId: t.id });
      rerender();
    },
  }));

  const records = [
    navRow(L128[8], String((t.needsWork || []).length), () => app.needsWork(t.id)),
    navRow(L128[9], String(oldTrials(t.id).length + challengeRecords(t.id).length), () => app.talentPage(t.id, 'challenges')),
    navRow(L128[10], String((t.fixed || []).length), () => app.talentPage(t.id, 'fixed')),
    oldRecordings(t.id).length ? navRow(L128[12], String(oldRecordings(t.id).length), () => app.talentPage(t.id, 'recordings')) : null,
  ];

  const checks = (t.checks || []).filter(Boolean).map((c) => navRow(c, null, () => checksSheet(t, rerender)));
  if (checks.length < 3) {
    checks.push(el('button', { type: 'button', class: 'row row-tap', onclick: () => checksSheet(t, rerender) },
      el('span', { class: 'row-label' }, raw('L130'))));
  }

  // Settings (5.8 item 7).
  const dir = dirOf(t);
  const start = t.start !== null && t.start !== undefined ? t.start : t.estimate;
  const settings = [
    t.needsSetup ? navRow(raw('L105'), null, () => app.setup(t.id))
      : navRow(L128[1], t.step ? text('S382', {
        start: fmtNumber(start, t.wholeNumbers), goal: fmtValue(t, t.goal), step: fmtStep(t, t.step, dir),
      }) : null, () => app.targetStep(t.id)),
    navRow(L128[2], anchorText(t, 'weekday'), () => anchorSheet(t, rerender, { type: 'weekday' })),
    navRow(L128[3], anchorText(t, 'weekend'), () => anchorSheet(t, rerender, { type: 'weekend' })),
    navRow(L128[4], t.dimension ? dimLabel(t.dimension) : '—', () => dimensionSheet(t, rerender)),
    navRow(L128[5], raw(t.role === 'dormant' ? 'L47' : 'L166'), () => roleSheet(t, (o) => {
      if (o && o.soft) app.refresh();
      else rerender();
    })),
  ];

  // Talent (5.8 item 8).
  const talentRows = [
    navRow(raw('L18'), null, () => renameSheet(t, rerender)),
    navRow(L128[6], t.identity || null, () => textSheet({
      title: L128[6],
      value: t.identity || '',
      maxlength: 60,
      onSave: async (v) => {
        await saveTalent({ ...talentById(t.id), identity: v });
        rerender();
      },
    })),
    navRow(L128[7], t.quickPlan || null, () => textSheet({
      title: L128[7],
      value: t.quickPlan || '',
      maxlength: 80,
      help: text('S397'),
      onSave: async (v) => {
        await saveTalent({ ...talentById(t.id), quickPlan: v });
        rerender();
      },
    })),
    t.role === 'dormant' ? el('button', {
      type: 'button',
      class: 'row row-tap',
      onclick: () => {
        if (!roleAllowed(state, t.id, 'active')) {
          showNote(text('S379', { dimension: dimLabel(t.dimension) }));
          return;
        }
        changeRole(talentById(t.id), 'active', rerender);
      },
    }, el('span', { class: 'row-label' }, raw('L19'))) : null,
    deleteRow(t),
  ];

  const sub = [t.dimension ? dimLabel(t.dimension) : null, rankLabelOf(t)].filter(Boolean).join(' · ');
  mount(root, el('section', { class: 'page fade-in' },
    pageTop(),
    el('div', { class: 'page-head' }, el('h1', { class: 'page-title' }, t.name), el('p', { class: 'muted small' }, sub)),
    rankLadder(t.rank, ladder),
    ladder && ladder.estimated ? el('p', { class: 'muted small' }, text('S337')) : null,
    el('div', { class: 'target-row' },
      el('div', {}, el('span', { class: 'part-label small muted' }, raw('L97')), el('span', { class: 'target-mid num' }, target || ''))),
    ...top,
    el('section', { class: 'group' }, el('div', { class: 'group-card' }, focus)),
    group(L127[1], records),
    group(L127[2], checks),
    group(L127[3], settings),
    group(L127[4], talentRows)));
  if (openChecks) checksSheet(t, rerender);
}

function rankLabelOf(t) {
  return t.rank === 'S' && t.stars ? text('S277', { count: t.stars }) : text('L48', { rank: t.rank });
}

/** "Delete talent ›" that asks once more (L17), then deletes. */
function deleteRow(t) {
  let armed = false;
  const label = el('span', { class: 'row-label' }, raw('L128')[13]);
  return el('button', {
    type: 'button',
    class: 'row row-tap',
    onclick: async (e) => {
      if (!armed) {
        armed = true;
        label.textContent = raw('L17');
        return;
      }
      e.currentTarget.disabled = true;
      await removeTalent(t.id);
      app.tab('talents');
    },
  }, label, el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›'));
}

// ---- Target & step (5.8.1) ----

export function renderTargetStep(root, talentId) {
  const t = talentById(talentId);
  if (!t) {
    app.back();
    return;
  }
  const L132 = raw('L132');
  const f = {
    unit: t.unit || '',
    start: t.start !== null && t.start !== undefined ? t.start : t.estimate,
    goal: t.goal,
    wholeNumbers: t.wholeNumbers !== false,
    units: null,
  };
  // Start with the current step when it fits the range.
  const r0 = stepRange(f.start, f.goal, f.wholeNumbers);
  if (r0 && !r0.equal && r0.possible && t.step) f.units = Math.round(t.step / r0.unit);
  const unit = textInput(f.unit, { maxlength: 20, autocapitalize: 'none' });
  const start = numberInput(f.start === null ? '' : f.start);
  const goal = numberInput(f.goal === null ? '' : f.goal);
  const save = el('button', { type: 'button', class: 'btn-text save-top' }, raw('L21'));
  const values = (step) => computeRankValues({
    start: roundValue(f.wholeNumbers, f.start), goal: roundValue(f.wholeNumbers, f.goal), step, wholeNumbers: f.wholeNumbers,
  });
  const block = stepBlock({
    get: () => ({
      now: f.start, goal: f.goal, wholeNumbers: f.wholeNumbers, unit: f.unit, units: f.units,
    }),
    onUnits: (u) => { f.units = u; },
    result: (step, n, tt) => {
      const v = values(step);
      const fv = (x) => fmtValue(tt, x);
      return [
        el('p', { class: 'num' }, text('S221', { n })),
        el('p', { class: 'muted small' }, text('S222')),
        el('p', { class: 'muted small num' }, text('S223', {
          e: fv(v.E), d: fv(v.D), c: fv(v.C), b: fv(v.B), a: fv(v.A), s: fv(v.S),
        })),
      ];
    },
  });
  const paint = () => {
    block.paint();
    save.disabled = !block.ok();
  };
  unit.addEventListener('input', () => { f.unit = unit.value.trim(); paint(); });
  start.addEventListener('input', () => { f.start = parseNumber(start.value); f.units = null; paint(); });
  goal.addEventListener('input', () => { f.goal = parseNumber(goal.value); f.units = null; paint(); });
  block.node.addEventListener('input', () => { save.disabled = !block.ok(); });
  const whole = toggle(f.wholeNumbers, (on) => { f.wholeNumbers = on; f.units = null; paint(); }, raw('L138'));
  save.addEventListener('click', async () => {
    if (save.disabled) return;
    save.disabled = true;
    const step = stepFor(stepRange(f.start, f.goal, f.wholeNumbers), f.units);
    const cur = talentById(t.id);
    const s = roundValue(f.wholeNumbers, f.start);
    const g = roundValue(f.wholeNumbers, f.goal);
    const dir = g >= s ? 1 : -1;
    let target = cur.target;
    if (target !== null && target !== undefined) {
      // Not worse than the new start, not past the new goal (5.8.1).
      target = roundValue(f.wholeNumbers, target);
      if (dir * (target - s) < 0) target = s;
      if (dir * (target - g) > 0) target = g;
    }
    const measured = cur.start !== null && cur.start !== undefined;
    await saveTalent({
      ...cur,
      unit: f.unit,
      wholeNumbers: f.wholeNumbers,
      start: measured ? s : null,
      estimate: measured ? cur.estimate : s,
      goal: g,
      step,
      target: measured ? target : cur.target,
      rankValues: measured ? values(step) : cur.rankValues,
    });
    addMetric({ type: 'stepEdit', at: Date.now(), talentId: t.id });
    app.back();
  });
  paint();
  mount(root, el('section', { class: 'page fade-in' },
    el('div', { class: 'page-top page-top-split' }, backButton(() => app.back()), save),
    el('h1', { class: 'page-title' }, raw('L128')[1]),
    el('div', { class: 'triple' }, field(L132[0], unit), field(L132[1], start), field(L132[2], goal)),
    el('label', { class: 'row row-plain' }, el('span', { class: 'row-label' }, raw('L138')), whole),
    block.node));
}

/** Checks: 3 text boxes and Save (spec 5.8 item 4). */
function checksSheet(t, onSaved) {
  const current = (t.checks || []).slice();
  const inputs = [0, 1, 2].map((i) => textInput(current[i] || '', { maxlength: 80 }));
  openSheet([
    el('h2', { class: 'sheet-title' }, raw('L127')[2]),
    ...inputs,
    el('button', {
      type: 'button',
      class: 'btn btn-primary',
      onclick: async () => {
        const checks = inputs.map((i) => i.value.trim()).filter(Boolean);
        await saveTalent({ ...talentById(t.id), checks });
        closeSheet();
        onSaved();
      },
    }, raw('L21')),
    el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => closeSheet() }, raw('L03')),
  ]);
}

// ---- Needs work (5.8.2) ----

export function renderNeedsWork(root, talentId) {
  const t = talentById(talentId);
  if (!t) {
    app.back();
    return;
  }
  const rerender = () => app.refresh();
  const save = (patch) => saveTalent({ ...talentById(t.id), ...patch });
  const list = (t.needsWork || []).slice().sort((a, b) => a.createdAt - b.createdAt);

  const rename = (item) => textSheet({
    title: raw('L18'),
    value: item.text,
    onSave: async (v) => {
      await save({ needsWork: talentById(t.id).needsWork.map((x) => (x.id === item.id ? { ...x, text: v } : x)) });
      rerender();
    },
  });
  const remove = async (item) => {
    await save({ needsWork: talentById(t.id).needsWork.filter((x) => x.id !== item.id) });
    rerender();
  };
  const options = (item) => openSheet([
    el('p', { class: 'muted' }, item.text),
    el('button', { type: 'button', class: 'btn', onclick: () => rename(item) }, raw('L18')),
    el('button', { type: 'button', class: 'btn', onclick: () => { closeSheet(); remove(item); } }, raw('L16')),
    el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => closeSheet() }, raw('L03')),
  ]);

  const rows = list.map((item) => {
    const fixedBtn = el('button', { type: 'button', class: 'btn-small' }, raw('L129'));
    const content = el('div', { class: 'row' }, el('span', { class: 'row-label' }, item.text), fixedBtn);
    const sw = swipeRow(content, [
      { label: raw('L18'), onClick: () => { sw.close(); rename(item); } },
      { label: raw('L16'), onClick: () => remove(item) },
    ]);
    fixedBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      // Slides out to the right; the rows below move up (spec 3.3).
      sw.node.classList.add('slide-out');
      const cur = talentById(t.id);
      await save({
        needsWork: cur.needsWork.filter((x) => x.id !== item.id),
        fixed: [...(cur.fixed || []), { text: item.text, createdAt: item.createdAt, fixedAt: dateKey(new Date()), recheck: 'pending' }],
      });
      setTimeout(rerender, 200);
    });
    onLongPress(content, () => options(item));
    return sw.node;
  });
  rows.push(el('button', {
    type: 'button',
    class: 'row row-tap',
    onclick: () => textSheet({
      title: raw('L99'),
      help: text('S327'),
      onSave: async (v) => {
        const cur = talentById(t.id);
        await save({ needsWork: [...(cur.needsWork || []), { id: newId(), text: v, createdAt: Date.now() }] });
        rerender();
      },
    }),
  }, el('span', { class: 'row-label' }, raw('L130'))));

  mount(root, el('section', { class: 'page fade-in' },
    pageTop(),
    el('h1', { class: 'page-title' }, raw('L99')),
    el('p', { class: 'muted small' }, text('S218')),
    el('section', { class: 'group' }, el('div', { class: 'group-card' }, rows)),
    el('p', { class: 'muted small' }, text('S219'))));
}

// ---- Challenges, Fixed, Old recordings (5.8.3, 4.8) ----

export function renderTalentPage(root, talentId, which) {
  const t = talentById(talentId);
  if (!t) {
    app.back();
    return;
  }
  const L128 = raw('L128');
  const rerender = () => app.refresh();
  let title;
  let body;
  if (which === 'challenges') {
    title = L128[9];
    const resultWord = (r) => raw(r.result === 'passed' ? 'L111' : 'L112');
    const items = [
      ...oldTrials(t.id).map((r) => ({ at: r.at || 0, line: text('S283', { date: fmtDateKey(r.date), value: fmtValue(t, r.value) }) })),
      ...challengeRecords(t.id).map((r) => ({
        at: r.at,
        line: r.kind === 'checkpoint'
          ? text('S220', { date: monthDay(new Date(r.at)), rank: null, value: fmtValue(t, r.value), result: resultWord(r) }).replace(/^([^·]*· )/, `$1${raw('L131')} · `)
          : text('S220', {
            date: monthDay(new Date(r.at)), rank: r.star ? 'S ★' : r.challengeRank, value: fmtValue(t, r.value), result: resultWord(r),
          }),
      })),
    ];
    const rows = items.sort((a, b) => b.at - a.at).map((x) => el('div', { class: 'row' }, el('span', { class: 'row-label num' }, x.line)));
    body = [el('section', { class: 'group' }, rows.length ? el('div', { class: 'group-card' }, rows) : null)];
  } else if (which === 'fixed') {
    title = L128[10];
    const rows = (t.fixed || []).map((f, i) => {
      const row = el('div', { class: 'row' }, el('span', { class: 'row-label' }, f.text), el('span', { class: 'row-value muted small num' }, fmtDateKey(f.fixedAt)));
      onLongPress(row, () => openSheet([
        el('p', { class: 'muted' }, f.text),
        confirmDeleteButton(async () => {
          const cur = talentById(t.id);
          await saveTalent({ ...cur, fixed: (cur.fixed || []).filter((x, j) => j !== i) });
          closeSheet();
          rerender();
        }),
        el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => closeSheet() }, raw('L03')),
      ]));
      return row;
    }).reverse();
    body = [el('section', { class: 'group' }, rows.length ? el('div', { class: 'group-card' }, rows) : null)];
  } else {
    title = L128[12];
    const rows = oldRecordings(t.id).slice().reverse().map((m) => el('div', { class: 'row row-media' },
      el('span', { class: 'row-label small muted num' }, monthDay(new Date(m.createdAt))),
      mediaNode(m),
      confirmDeleteButton(async () => {
        await deleteMedia(m.id);
        rerender();
      }, 'btn-small')));
    body = [el('p', { class: 'muted small' }, text('S224')), el('section', { class: 'group' }, rows.length ? el('div', { class: 'group-card' }, rows) : null)];
  }
  mount(root, el('section', { class: 'page fade-in' }, pageTop(), el('h1', { class: 'page-title' }, title), ...body));
}

/** An old recording: audio with the system player, a photo, or text. */
function mediaNode(m) {
  if (m.media === 'text') return el('p', { class: 'media-text' }, m.text || '');
  if (!m.blob) return null;
  const url = URL.createObjectURL(m.blob);
  if (m.media === 'photo') return el('img', { class: 'media-photo', alt: '', src: url });
  return el('audio', { controls: true, preload: 'none', src: url });
}
