// Sleep on screen (spec 5.1 item 2.1, 5.1.8, 5.18, 6.20): answering the morning question, the
// time wheel (Other time, a night in History, the target on the sleep page) and the sleep page.

import { el, mount, svg } from '../dom.js';
import { text, raw, dimension } from '../text.js';
import { CONFIG } from '../config.js';
import { hhmmFromMinutes } from '../time.js';
import { state, saveNight, savePlayer } from '../store.js';
import { dimLabel, lastNights, ringOf } from '../model/dims.js';
import {
  applyNight, fmtOff, nightRecord, normBedtime, targetOf, weeklyOff, lastNightKey,
} from '../model/sleep.js';
import { bigRing } from './icons.js';
import { backButton, group, navRow, openSheet, closeSheet, showNote, cancelButton } from './widgets.js';
import { app } from './app.js';
import { seenOf, markSeen, playLater } from './anim.js';
import { arriveAtToday } from './today.js';
import { companionById, companionsOn } from './companions.js';

/** "{t−30} · {t} · {t+30}" with the middle one large (5.1 item 2.1, 5.18). */
export function bedtimeSpan(target, { cls = '' } = {}) {
  const w = CONFIG.sleep.onTimeWithin;
  return el('p', { class: `bed-span num ${cls}` },
    el('span', { class: 'muted' }, hhmmFromMinutes(target - w)),
    el('span', { class: 'muted' }, ' · '),
    el('span', { class: 'bed-big' }, hhmmFromMinutes(target)),
    el('span', { class: 'muted' }, ' · '),
    el('span', { class: 'muted' }, hhmmFromMinutes(target + w)));
}

// ---- The time wheel (5.1.8): hours and minutes, 15-minute steps ----

/**
 * A bottom sheet with an hour wheel and a minute wheel. diffFrom: show S409 (minutes off this
 * target) under the wheels. onSave(minutes) gets the time as stored (after midnight 24:00+).
 */
export function openTimeWheel({
  title, value, diffFrom = null, onSave,
}) {
  let cur = normBedtime(value);
  const hourOf = (m) => Math.floor(m / 60) % 24;
  // Hours run from noon to the next noon, so an evening and the small hours sit together.
  const hours = [];
  for (let h = 12; h < 36; h += 1) hours.push(h % 24);
  const minutes = [];
  for (let m = 0; m < 60; m += CONFIG.sleep.wheelStep) minutes.push(m);
  const hourWheel = el('select', { class: 'time-wheel num', 'aria-label': title },
    hours.map((h) => el('option', { value: String(h), selected: h === hourOf(cur) || undefined }, String(h).padStart(2, '0'))));
  const minWheel = el('select', { class: 'time-wheel num', 'aria-label': title },
    minutes.map((m) => el('option', { value: String(m), selected: m === cur % 60 || undefined }, String(m).padStart(2, '0'))));
  const diff = diffFrom !== null ? el('p', { class: 'muted small wheel-diff num' }) : null;
  const paint = () => {
    cur = normBedtime(Number(hourWheel.value) * 60 + Number(minWheel.value));
    if (diff) diff.textContent = text('S409', { x: fmtOff(cur - diffFrom) });
  };
  hourWheel.addEventListener('change', paint);
  minWheel.addEventListener('change', paint);
  paint();
  openSheet([
    el('h2', { class: 'sheet-title' }, title),
    el('div', { class: 'wheel-pair' }, hourWheel, el('span', { class: 'wheel-colon', 'aria-hidden': 'true' }, ':'), minWheel),
    diff,
    el('button', {
      type: 'button',
      class: 'btn btn-primary btn-main',
      onclick: async (e) => {
        e.currentTarget.disabled = true;
        await onSave(cur);
        closeSheet({ instant: true });
      },
    }, raw('L21')),
    cancelButton(),
  ]);
}

// ---- Saving a night ----

/**
 * Save the bedtime of a night (the morning question, or History), with the target of that night
 * (its own when it already has a record). A first Lv of the sleep ring shows S364.
 */
export async function saveBedtime(nightKey, bedtime) {
  const now = new Date();
  const old = state.nights.get(nightKey);
  const target = old ? old.target : targetOf(state.player);
  const night = nightRecord(nightKey, bedtime, target, old ? new Date(old.answeredAt) : now);
  if (old) night.changedAt = now.getTime();
  const out = applyNight(state, night, now, { morning: !old && nightKey === lastNightKey(now) });
  await saveNight({
    night, player: out.player, companions: out.companions, feedItems: out.feedItems,
  });
  for (const lv of out.reached) showNote(text('S364', { dimension: dimLabel('sleep'), lv }), CONFIG.sleep.firstLvNoteMs);
  // A sleep companion kept their bedtime too (S543, 7.10.2): about 3 s.
  if (out.sleptToo && companionsOn()) {
    const c = companionById(out.sleptToo);
    setTimeout(() => showNote(text('S543', { name: c.title }), CONFIG.sleep.firstLvNoteMs), out.reached.length ? CONFIG.sleep.firstLvNoteMs : 0);
  }
}

/** ✓ On time: bedtime = the target (spec 6.20). */
export async function answerOnTime(nightKey) {
  await saveBedtime(nightKey, targetOf(state.player));
  // The moon sinks and the sleep card folds; the next item opens into the big card (3.3, 300 ms).
  const moon = document.querySelector('.today .card-sleep .dim-icon-wrap');
  if (moon) {
    moon.classList.add('moon-sink');
    await new Promise((ok) => { setTimeout(ok, 300); });
  }
  arriveAtToday('pick');
  app.refresh({ force: true });
}

/** Other time: the wheel, then the chosen time (spec 5.1.8). */
export function answerOtherTime(nightKey) {
  const target = targetOf(state.player);
  openTimeWheel({
    title: text('S408'),
    value: target,
    diffFrom: target,
    onSave: async (m) => {
      await saveBedtime(nightKey, m);
      app.refresh({ force: true });
    },
  });
}

/** Change or add a night from History: the wheel starts at its bedtime (or its target). */
export function editNight(nightKey) {
  const old = state.nights.get(nightKey);
  const target = old ? old.target : targetOf(state.player);
  openTimeWheel({
    title: text('S408'),
    value: old ? old.bedtime : target,
    diffFrom: target,
    onSave: async (m) => {
      await saveBedtime(nightKey, m);
      app.refresh();
    },
  });
}

// ---- The sleep page (5.18) ----

/** 30 dots, oldest first, 6 rows of 5: on time filled, late hollow, no record fainter. */
function nightDots(now) {
  const keys = lastNights(now, 30).reverse();
  return el('div', { class: 'night-dots', role: 'img', 'aria-label': text('S468') },
    keys.map((k) => {
      const n = state.nights.get(k);
      let cls = 'none';
      if (n) cls = n.onTime ? 'on' : 'off';
      return el('span', { class: `night-dot night-${cls}`, 'data-night': n ? k : undefined });
    }));
}

/**
 * Nights saved since the sleep page was last seen fill one after another (3.3, 80 ms each).
 * The nights seen are kept as their latest saved time (animSeen.sleepNightsSeen).
 */
function fillNewNights(root) {
  const last = seenOf('sleepNightsSeen');
  let newest = last || 0;
  let i = 0;
  for (const dot of root.querySelectorAll('.night-dot[data-night]')) {
    const n = state.nights.get(dot.dataset.night);
    const at = (n && n.answeredAt) || 0;
    if (last !== undefined && at > last) {
      playLater(dot, 'dot-fill', CONFIG.animDelayMs + i * 80);
      i += 1;
    }
    newest = Math.max(newest, at);
  }
  if (newest !== last) markSeen({ sleepNightsSeen: newest });
}

/** One point per week (minutes off the target on average), the number on the point. */
function weekChart(now) {
  const weeks = weeklyOff(state, now);
  const pts = weeks.map((w, i) => ({ ...w, i })).filter((w) => w.off !== null);
  if (!pts.length) return el('p', { class: 'muted small' }, '—');
  const W = 300;
  const H = 120;
  const pad = 22;
  const max = Math.max(CONFIG.sleep.onTimeWithin, ...pts.map((p) => Math.abs(p.off)));
  const x = (i) => pad + (i * (W - pad * 2)) / Math.max(1, weeks.length - 1);
  const y = (off) => H / 2 - (off / max) * (H / 2 - pad);
  let marks = `<line class="chart-zero" x1="${pad}" x2="${W - pad}" y1="${H / 2}" y2="${H / 2}"/>`;
  if (pts.length > 1) {
    marks += `<polyline class="chart-line" fill="none" points="${pts.map((p) => `${x(p.i).toFixed(1)},${y(p.off).toFixed(1)}`).join(' ')}"/>`;
  }
  for (const p of pts) {
    const px = x(p.i).toFixed(1);
    const py = y(p.off);
    marks += `<circle class="chart-dot" cx="${px}" cy="${py.toFixed(1)}" r="3.5"/>`;
    const ty = p.off > 0 ? py - 8 : py + 16;
    marks += `<text class="chart-num" x="${px}" y="${ty.toFixed(1)}" text-anchor="middle">${fmtOff(p.off)}</text>`;
  }
  const node = svg(marks, `0 0 ${W} ${H}`);
  node.classList.add('week-chart');
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', `${text('S469')}: ${pts.map((p) => fmtOff(p.off)).join(', ')}`);
  return node;
}

export function renderSleepPage(root) {
  const now = new Date();
  const target = targetOf(state.player) ?? CONFIG.sleep.defaultTarget;
  const changeTarget = () => openTimeWheel({
    title: text('S470'),
    value: target,
    onSave: async (m) => {
      await savePlayer({ ...state.player, sleepTarget: m });
      app.refresh();
    },
  });
  mount(root, el('section', { class: 'page fade-in sleep-page' },
    el('div', { class: 'page-top' }, backButton(() => app.back())),
    bigRing('sleep', ringOf(state, 'sleep', now)),
    el('h1', { class: 'page-title' }, dimLabel('sleep')),
    el('p', { class: 'muted' }, dimension('D01').meaning),
    bedtimeSpan(target),
    group(text('S468'), [el('div', { class: 'row row-chart' }, nightDots(now))]),
    group(text('S469'), [el('div', { class: 'row row-chart' }, weekChart(now))]),
    group(text('S470'), [navRow(text('S470'), hhmmFromMinutes(target), changeTarget)], { note: text('S471') })));
  fillNewNights(root);
}
