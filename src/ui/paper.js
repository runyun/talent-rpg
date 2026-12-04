// The Ascendant (spec 5.22): the daily paper, full screen, once a day after the morning question
// and the jackpot screen, before Today. Light gray paper (#efefef) and black type in every theme.
// Closes only with Start today (paperShown, paperLog); it is not saved anywhere else.

import { el, mount } from '../dom.js';
import { text, raw, fill, story } from '../text.js';
import { N14_PERIODS } from '../strings.js';
import { CONFIG } from '../config.js';
import { state, savePlayer, talentById } from '../store.js';
import { fmtValue, fmtNumber } from '../format.js';
import {
  weekdayDate, monthDay, dayLabel, dateKey,
} from '../time.js';
import { DIMENSIONS, dimLabel, ringOf } from '../model/dims.js';
import {
  buildPaper, paperLogEntries, paperNumber, trimLog,
} from '../model/paper.js';
import { dimIcon } from './icons.js';
import { feedLine, companionsOn } from './companions.js';
import { vaultVisible } from './vault.js';
import { openRestConfirm } from './report.js';
import { app } from './app.js';

const weekdayFmt = new Intl.DateTimeFormat('en-US', { weekday: 'long' });
const WEEKDAY_SUNDAY = new Date(2024, 0, 7); // a Sunday

/** Today's paper, or null when no story can lead (then the paper does not come out). */
export function todaysPaper(now = new Date()) {
  return buildPaper(state, now, { companions: companionsOn(), vault: vaultVisible() });
}

/** The variables of a story, ready for the copy (numbers with units, part names, dates). */
function varsOf(s, now) {
  const v = { ...s.vars };
  const t = s.talent || (s.talentId ? talentById(s.talentId) : null);
  for (const k of ['value', 'old', 'new', 'start']) if (k in v && t) v[k] = fmtValue(t, v[k]);
  for (const k of ['dimension', 'high', 'low']) if (k in v) v[k] = dimLabel(v[k]);
  if (v.date instanceof Date) v.date = monthDay(v.date);
  if (v.day instanceof Date) v.day = dayLabel(v.day, now);
  if ('weekday' in v) {
    const d = new Date(WEEKDAY_SUNDAY);
    d.setDate(d.getDate() + (v.weekday % 7));
    v.weekday = weekdayFmt.format(d);
  }
  if ('period' in v) v.period = N14_PERIODS[v.period];
  for (const k of ['m', 'n', 'x', 'y', 'z', 'k', 'a', 'b', 'p', 'd']) if (typeof v[k] === 'number') v[k] = fmtNumber(v[k], true);
  if (s.feedItem) v.feed = feedLine(s.feedItem);
  return v;
}

const titleOf = (s, now) => fill(story(s.id).title, varsOf(s, now));
const leadOf = (s, now) => (story(s.id).lead ? fill(story(s.id).lead, varsOf(s, now)) : null);
const kicker = (s) => raw('L224')[['quest', 'growth', 'world', 'rest'].indexOf(s.cat)];

/** Read ›: where a story goes. The paper stays open behind it (back comes to it again). */
function openStory(s, close) {
  const o = s.open || {};
  switch (o.page) {
    case 'dimension': app.dimension(o.arg); break;
    case 'challenge': app.challenge(o.arg); break;
    case 'talent': app.talent(o.arg); break;
    case 'titles': app.titles(); break;
    case 'appearance': app.appearance(); break;
    case 'room': app.room(); break;
    case 'checkup': app.checkup(); break;
    case 'history': app.history(); break;
    case 'companion': app.companion(o.arg); break;
    case 'world': app.tab('world'); break;
    case 'vault': app.vaultRules(); break;
    case 'rest': openRestConfirm(); break;
    default: close();
  }
}

/** The ring forecast (every day): five cells, each with its part, "lv → today's most" and a small line. */
function forecast(now) {
  const from = CONFIG.dimLv.practiceFrom;
  const firsts = (state.player && state.player.dimFirstLv) || {};
  return el('div', { class: 'paper-forecast' }, DIMENSIONS.map((dim) => {
    const r = ringOf(state, dim, now);
    const up = r.maxLv > r.lv;
    let note = null;
    if (dim === 'sleep') {
      if (up) note = text('S509');
    } else if (up && [...Array(r.maxLv - r.lv)].some((_, i) => !(firsts[dim] || {})[r.lv + 1 + i])) {
      note = text('S510');
    } else if (r.last) {
      note = text('S511');
    } else if (up) {
      note = text('S512', { n: Math.max(1, from[r.lv] - r.count) });
    }
    const value = up ? `${r.lv} → ${r.maxLv}` : String(r.lv);
    return el('div', { class: 'paper-cell', role: 'img', 'aria-label': [dimLabel(dim), value, note].filter(Boolean).join(', ') },
      el('span', { class: 'paper-cell-icon', 'aria-hidden': 'true' }, dimIcon(dim)),
      el('b', { class: 'num', 'aria-hidden': 'true' }, value),
      el('span', { class: 'paper-cell-note', 'aria-hidden': 'true' }, note || ' '));
  }));
}

function readLink(s, close) {
  return el('button', { type: 'button', class: 'paper-read', onclick: () => openStory(s, close) }, `${raw('L226')} ›`);
}

/** The headline's reward row (QUEST with a reward): +10 Mana, +3 companions, Lv {lv} part. */
function rewardRow(s) {
  const r = s.reward;
  if (!r) return null;
  const L224 = raw('L224');
  return el('div', { class: 'paper-reward' },
    el('span', {}, el('b', { class: 'num' }, `+${r.mana}`), ` ${raw('L174')[1]}`),
    r.companions ? el('span', {}, el('b', { class: 'num' }, `+${r.companions}`), ` ${L224[6]}`) : null,
    el('span', {}, el('b', { class: 'num' }, text('S497', { lv: r.lv })), ` ${dimLabel(r.dim)}`));
}

export function renderPaper(root, paper, onDone) {
  const now = new Date();
  const L223 = raw('L223');
  const L224 = raw('L224');
  const close = async () => {
    const p = state.player;
    const today = dateKey(now);
    await savePlayer({
      ...p,
      paperShown: today,
      paperLog: [...trimLog(p.paperLog, now).filter((e) => e.date !== today), ...paperLogEntries(paper, now)],
    });
    onDone();
  };
  const h = paper.headline;
  const lead = leadOf(h, now);
  const columns = paper.columns.length ? el('div', { class: `paper-columns${paper.columns.length === 1 ? ' one' : ''}` },
    paper.columns.map((s) => el('article', { class: 'paper-col' },
      el('p', { class: 'paper-kicker' }, kicker(s)),
      el('h3', { class: 'paper-col-title serif' }, titleOf(s, now)),
      leadOf(s, now) ? el('p', { class: 'paper-col-body' }, leadOf(s, now)) : null,
      readLink(s, close)))) : null;
  mount(root, el('section', { class: 'paper fade-in' },
    el('header', { class: 'paper-mast' },
      el('h1', { class: 'paper-name serif' }, L223[0]),
      el('p', { class: 'paper-dateline' },
        el('span', {}, weekdayDate(now).toUpperCase()),
        el('span', { class: 'num' }, `NO. ${fmtNumber(paperNumber(state.player, now), true)}`),
        el('span', {}, L223[1].toUpperCase()))),
    el('article', { class: 'paper-head' },
      el('p', { class: 'paper-kicker' }, kicker(h)),
      el('h2', { class: 'paper-headline serif' }, titleOf(h, now)),
      lead ? el('p', { class: 'paper-lead serif' }, lead) : null,
      h.cat === 'quest' ? rewardRow(h) : null,
      readLink(h, close)),
    columns,
    el('section', { class: 'paper-block' },
      el('p', { class: 'paper-kicker' }, L224[4]),
      forecast(now)),
    paper.briefs.length ? el('section', { class: 'paper-block' },
      el('p', { class: 'paper-kicker' }, L224[5]),
      paper.briefs.map((s) => el('p', { class: 'paper-brief' }, `◆ ${titleOf(s, now)}`))) : null,
    el('div', { class: 'paper-space' }),
    el('button', { type: 'button', class: 'paper-start', onclick: (e) => { e.currentTarget.disabled = true; close(); } }, raw('L225'))));
}
