// The Ascendant (spec 5.22): the daily paper, full screen, once a day after the morning question
// and the jackpot screen, before Today. Light gray paper (#efefef) and black type in every theme.
// Closes only with Start today (paperShown, paperLog). Today's edition is kept as player.paperToday
// so This week can open it again (5.1.10); it is cleared by the next day's paper.

import { paperAnalysis, logPaperMoments } from './coach.js';
import { el, mount, svg } from '../dom.js';
import { text, raw, fill, story } from '../text.js';
import { CONFIG } from '../config.js';
import { state, savePlayer, talentById } from '../store.js';
import { fmtValue, fmtNumber } from '../format.js';
import {
  weekdayDate, monthDay, dayLabel, dateKey, fromDateKey,
} from '../time.js';
import { DIMENSIONS, dimLabel, ringOf } from '../model/dims.js';
import {
  buildPaper, paperLogEntries, paperNumber, trimLog,
} from '../model/paper.js';
import { dimIcon } from './icons.js';
import { feedLine, companionsOn } from './companions.js';
import { vaultVisible } from './vault.js';
import { showCompanions } from './tabs.js';
import { openRestConfirm } from './report.js';
import { app } from './app.js';
import { countUp } from './anim.js';
import { drawFor, drawDate } from '../model/vault.js';

const weekdayFmt = new Intl.DateTimeFormat('en-US', { weekday: 'long' });
const WEEKDAY_SUNDAY = new Date(2024, 0, 7); // a Sunday

/** Today's paper, or null when no story can lead (then the paper does not come out). */
export function todaysPaper(now = new Date()) {
  return buildPaper(state, now, { companions: companionsOn(), vault: vaultVisible(), analysis: paperAnalysis(now) });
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
  if ('period' in v) v.period = raw('L234')[v.period];
  for (const k of ['m', 'n', 'x', 'y', 'z', 'k', 'a', 'b', 'p', 'd']) if (typeof v[k] === 'number') v[k] = fmtNumber(v[k], true);
  if (s.feedItem) v.feed = feedLine(s.feedItem);
  return v;
}

/** A story's title; N46 has one for 1, 2 or 3 new faces, and S536 on the day all 30 are here. */
function titleOf(s, now) {
  // ANALYSIS / HEADS-UP stories whose title is a K line come with it filled in.
  if (s.title) return s.title;
  const t = story(s.id).title;
  if (s.id === 'N46') return s.vars.all ? text('S536') : t[Math.min(t.length, s.vars.count) - 1];
  return fill(t, varsOf(s, now));
}
const leadOf = (s, now) => (s.lead || (story(s.id).lead ? fill(story(s.id).lead, varsOf(s, now)) : null));
const CATS = ['quest', 'growth', 'world', 'rest', 'analysis', 'headsup'];
const kicker = (cat) => raw('L224')[Math.max(0, CATS.indexOf(cat))];

/** Read ›: where a story goes. The paper stays open behind it (back comes to it again). */
function openStory(o, close) {
  switch (o && o.page) {
    case 'dimension': app.dimension(o.arg); break;
    case 'challenge': app.challenge(o.arg); break;
    case 'talent': app.talent(o.arg); break;
    case 'titles': app.titles(); break;
    case 'appearance': app.appearance(); break;
    case 'room': app.room(); break;
    case 'checkup': app.coach(); break;
    case 'finding': app.finding(o.arg); break;
    case 'experiment': app.experiment(o.arg); break;
    case 'history': app.history(); break;
    case 'companion': app.companion(o.arg); break;
    case 'world': app.tab('world'); break;
    case 'companions': showCompanions(); app.tab('world'); break;
    case 'vault': app.vaultRules(); break;
    case 'rest': openRestConfirm(); break;
    default: close();
  }
}

/** The ring forecast (every day): for each part its "lv → today's most" and a small line. */
function forecastCells(now) {
  const from = CONFIG.dimLv.practiceFrom;
  const firsts = (state.player && state.player.dimFirstLv) || {};
  return DIMENSIONS.map((dim) => {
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
    return {
      dim, lv: r.lv, max: up ? r.maxLv : null, note,
    };
  });
}

/**
 * Today's paper as it is printed (spec 5.22 "keep and reopen"): the masthead number, the stories
 * with their words already filled in, and the forecast's numbers. Saved as player.paperToday, so
 * the This week panel opens the same paper again without picking or counting anything.
 */
export function printEdition(paper, now = new Date()) {
  const item = (s, slot) => ({
    slot,
    cat: s.cat,
    title: titleOf(s, now),
    lead: slot === 'brief' ? null : leadOf(s, now),
    open: s.open || null,
    reward: slot === 'headline' && s.cat === 'quest' && s.reward ? { ...s.reward } : null,
    icons: s.icons || null,
  });
  return {
    date: dateKey(now),
    issue: paperNumber(state.player, now),
    items: [
      item(paper.headline, 'headline'),
      ...paper.columns.map((s) => item(s, 'column')),
      ...paper.briefs.map((s) => item(s, 'brief')),
    ],
    forecast: forecastCells(now),
  };
}

function forecast(cells) {
  return el('div', { class: 'paper-forecast' }, cells.map((c) => {
    const value = c.max !== null && c.max !== undefined ? `${c.lv} → ${c.max}` : String(c.lv);
    return el('div', { class: 'paper-cell', role: 'img', 'aria-label': [dimLabel(c.dim), value, c.note].filter(Boolean).join(', ') },
      el('span', { class: 'paper-cell-icon', 'aria-hidden': 'true' }, dimIcon(c.dim)),
      c.max !== null && c.max !== undefined
        ? el('b', { class: 'num', 'aria-hidden': 'true' }, `${c.lv} → `, el('span', { class: 'paper-max', 'data-lv': String(c.lv), 'data-max': String(c.max) }, String(c.max)))
        : el('b', { class: 'num', 'aria-hidden': 'true' }, value),
      el('span', { class: 'paper-cell-note', 'aria-hidden': 'true' }, c.note || ' '));
  }));
}

const SPECIAL_ISSUES = [100, 365, 1000];

/** The draw held at 00:00 on this day (a date key), or null when the day has no draw. */
function drawOn(day) {
  const k = drawFor(fromDateKey(day).getTime() - 1);
  return drawDate(k) === day ? k : null;
}

/** The parts of the new companions under N46's title. */
function iconRow(dims) {
  return el('div', { class: 'paper-icons', 'aria-hidden': 'true' }, dims.map((d) => dimIcon(d)));
}

// The season's small black line drawing left of the name (5.22; decoration, VoiceOver skips it).
const SEASON_ART = {
  sprout: '<path d="M12 21v-9"/><path d="M12 12c0-4 3-6 7-6 0 4-3 6-7 6z"/><path d="M12 14c0-3-2-5-6-5 0 3 2 5 6 5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
  leaf: '<path d="M5 19c0-9 5-14 14-14 0 9-5 14-14 14z"/><path d="M5 19l9-9"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M10 4.5l2 1.5 2-1.5M10 19.5l2-1.5 2 1.5"/>',
  star: '<path d="M12 2l2 8 8 2-8 2-2 8-2-8-8-2 8-2z"/>',
};

function seasonArt(d) {
  const m = d.getMonth() + 1;
  let key = 'snow';
  if (m === 1 && d.getDate() === 1) key = 'star';
  else if (m >= 3 && m <= 5) key = 'sprout';
  else if (m >= 6 && m <= 8) key = 'sun';
  else if (m >= 9 && m <= 11) key = 'leaf';
  const art = svg(SEASON_ART[key], '0 0 24 24');
  art.setAttribute('class', `paper-season season-${key}`);
  art.setAttribute('aria-hidden', 'true');
  return art;
}

function readLink(item, close) {
  return el('button', { type: 'button', class: 'paper-read', onclick: () => openStory(item.open, close) }, `${raw('L226')} ›`);
}

/** The headline's reward row (QUEST with a reward): +10 Mana, +1–3 companions, Lv {lv} part. */
function rewardRow(r) {
  if (!r) return null;
  const L224 = raw('L224');
  return el('div', { class: 'paper-reward' },
    el('span', {}, el('b', { class: 'num' }, `+${r.mana}`), ` ${raw('L174')[1]}`),
    r.companions ? el('span', {}, el('b', { class: 'num' }, r.companions > 1 ? `+1–${r.companions}` : `+${r.companions}`), ` ${L224[8]}`) : null,
    el('span', {}, el('b', { class: 'num' }, text('S497', { lv: r.lv })), ` ${dimLabel(r.dim)}`));
}

/**
 * Show a paper. A fresh paper (from buildPaper) is printed, saved as today's paper and logged when
 * Start today closes it; a saved edition (reopened from This week) is shown as it was, and closing
 * it records nothing.
 */
export function renderPaper(root, paper, onDone) {
  const now = new Date();
  const fresh = !paper.items;
  const edition = fresh ? printEdition(paper, now) : paper;
  if (fresh) savePlayer({ ...state.player, paperToday: edition });
  const L223 = raw('L223');
  const L224 = raw('L224');
  const close = async () => {
    if (fresh) {
      // The coach's stories that made the paper are logged (7.13).
      const p = logPaperMoments([paper.headline, ...paper.columns, ...paper.briefs], now) || state.player;
      const today = dateKey(now);
      await savePlayer({
        ...p,
        paperShown: today,
        paperToday: edition,
        paperLog: [...trimLog(p.paperLog, now).filter((e) => e.date !== today), ...paperLogEntries(paper, now)],
      });
    }
    onDone();
  };
  const h = edition.items.find((i) => i.slot === 'headline');
  const cols = edition.items.filter((i) => i.slot === 'column');
  const briefs = edition.items.filter((i) => i.slot === 'brief');
  const columns = cols.length ? el('div', { class: `paper-columns${cols.length === 1 ? ' one' : ''}` },
    cols.map((s) => el('article', { class: 'paper-col' },
      el('p', { class: 'paper-kicker' }, kicker(s.cat)),
      el('h3', { class: 'paper-col-title serif' }, s.title),
      s.icons ? iconRow(s.icons) : null,
      s.lead ? el('p', { class: 'paper-col-body' }, s.lead) : null,
      readLink(s, close)))) : null;
  mount(root, el('section', { class: 'paper slide-up' },
    el('header', { class: 'paper-mast' },
      el('h1', { class: 'paper-name serif' }, seasonArt(fromDateKey(edition.date)), L223[0]),
      el('p', { class: 'paper-dateline' },
        el('span', {}, weekdayDate(fromDateKey(edition.date)).toUpperCase()),
        el('span', { class: 'num' }, `NO. ${fmtNumber(edition.issue, true)}`),
        el('span', {}, L223[1].toUpperCase())),
      // Special editions: NO. 100, 365 and 1000 (5.22).
      SPECIAL_ISSUES.includes(edition.issue) ? el('p', { class: 'paper-special num' }, text('L235', { n: edition.issue })) : null,
      // Draw day: a ★ line under the dateline once the Vault is open (5.22).
      drawLine(edition.date)),
    el('article', { class: 'paper-head' },
      el('p', { class: 'paper-kicker' }, kicker(h.cat)),
      el('h2', { class: 'paper-headline serif' }, h.title),
      h.icons ? iconRow(h.icons) : null,
      h.lead ? el('p', { class: 'paper-lead serif' }, h.lead) : null,
      rewardRow(h.reward),
      readLink(h, close)),
    columns,
    el('section', { class: 'paper-block' },
      el('p', { class: 'paper-kicker' }, L224[6]),
      forecast(edition.forecast)),
    briefs.length ? el('section', { class: 'paper-block' },
      el('p', { class: 'paper-kicker' }, L224[7]),
      briefs.map((s) => el('p', { class: 'paper-brief' }, `◆ ${s.title}`))) : null,
    el('div', { class: 'paper-space' }),
    el('button', { type: 'button', class: 'paper-start', onclick: (e) => { e.currentTarget.disabled = true; close(); } }, raw('L225'))));
  // The forecast's numbers count up from the Lv now to today's most (3.3, 300 ms).
  for (const n of root.querySelectorAll('.paper-max')) countUp(n, Number(n.dataset.lv), Number(n.dataset.max), 300, { fmt: String });
}

function drawLine(day) {
  if (!vaultVisible()) return null;
  const k = drawOn(day);
  return k === null ? null : el('p', { class: 'paper-special paper-draw num' }, text('S703', { draw: k }));
}

/** Today's saved paper (null after midnight or when none came out today). */
export function savedPaper(now = new Date()) {
  const p = state.player && state.player.paperToday;
  return p && p.date === dateKey(now) ? p : null;
}
