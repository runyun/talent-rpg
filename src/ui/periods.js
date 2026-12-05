// Week start, new month / quarter / year (spec 5.19) and Me -> Monthly reviews.
// Full screen, once; no back. The week start has two pages (Last week, This week); on a Sunday
// the month / quarter / year screen is followed by the week's second page. A new month, quarter
// or year is saved as a monthly review when it is shown, and opened later from that copy.

import { el, mount, svg } from '../dom.js';
import {
  text, raw, coach, coachLines,
} from '../text.js';
import {
  addDays, dateKey, fromDateKey, hhmmFromMinutes, monthDay, startOfDay, weekdayDate,
} from '../time.js';
import {
  state, savePlayer, saveWeek, weekRecord, loadReviews, saveReview, getReview, talentById,
} from '../store.js';
import {
  dueScreen, markShown, lastWeek, buildReview,
} from '../model/periods.js';
import { DIMENSIONS, dimLabel, allRings } from '../model/dims.js';
import { dimIcon, dimRing, ringLabel } from './icons.js';
import { backButton } from './widgets.js';
import { app } from './app.js';
import { coachData, startExperiment, momentList } from './coach.js';
import { pick, logMoments } from '../model/moments.js';
import { canStart, newExperiment, runningOf, dayOf } from '../model/experiments.js';

/**
 * This week's experiment (5.19 page 2, 6.22): the change with the biggest effect is picked (a bold
 * card, ✓); the 2nd and 3rd and No change this week below. Talents with a running experiment are
 * not listed (S588). Without any suggestion: S572 only. Returns { node, start() -> id | null }.
 */
function weekExperiments(now) {
  // The moment engine's Sunday (7.13): suggestions of talents without a running experiment, by effect.
  const free = runningOf(state.player).length < 3;
  const chosen = free ? pick(state, now, 'sunday', momentList(now), {
    count: 3,
    only: (c) => c.finding && c.finding.suggestion && !c.finding.suggestion.dismissed && c.talentId && canStart(state.player, c.talentId).ok,
    relevant: (c) => Math.round((c.finding.gap || 0) * 10),
  }) : [];
  const list = chosen.map((c) => c.finding);
  if (chosen.length) savePlayer(logMoments(state.player, chosen, 'sunday', now));
  const data = coachData(now);
  const running = runningOf(state.player)[0];
  const runLine = running ? el('p', { class: 'muted small' }, text('S588', { talent: (talentById(running.talentId) || {}).name, n: dayOf(state.player, running, now) })) : null;
  const head = [el('p', { class: 'period-q-head' }, el('b', {}, text('S586'))), el('p', { class: 'muted small' }, text('S587'))];
  if (!list.length) {
    const near = data.learning[0];
    return {
      node: el('div', { class: 'period-q' }, el('p', { class: 'period-q-head' }, el('b', {}, text('S586'))),
        el('p', { class: 'muted small' }, text('S572', { n: near ? Math.max(1, near.need - near.have) : 4 })), runLine),
      start: async () => null,
    };
  }
  let picked = 0;
  const vars = (f) => ({ talent: (talentById(f.talentId) || {}).name, ...f.vars, ...f.suggestion.vars });
  const words = (f) => coachLines(f.key, 'try', vars(f)).join(' · ');
  const nodes = [];
  const mark = () => nodes.forEach((n, i) => {
    n.classList.toggle('on', i === picked);
    n.setAttribute('aria-pressed', i === picked ? 'true' : 'false');
  });
  const choose = (i) => () => {
    picked = i;
    mark();
  };
  const f0 = list[0];
  const result = monthDay(addDays(startOfDay(now), 14));
  nodes.push(el('button', { type: 'button', class: 'card exp-pick on', onclick: choose(0) },
    el('span', { class: 'muted small' }, `◆ ${vars(f0).talent}`), el('span', { class: 'exp-pick-check', 'aria-hidden': 'true' }, '✓'),
    el('b', { class: 'exp-pick-words' }, words(f0)),
    el('span', { class: 'muted small' }, `${text('S614', { talent: vars(f0).talent, n: f0.n })} · ${result}`)));
  const rows = list.slice(1).map((f, k) => {
    const n = el('button', { type: 'button', class: 'row row-tap exp-pick-row', onclick: choose(k + 1) },
      el('span', { class: 'circle', 'aria-hidden': 'true' }), el('span', { class: 'row-main row-label' }, words(f)),
      el('span', { class: 'muted small num' }, f.main));
    nodes.push(n);
    return n;
  });
  const none = el('button', { type: 'button', class: 'row row-tap exp-pick-row', onclick: choose(list.length) },
    el('span', { class: 'circle', 'aria-hidden': 'true' }), el('span', { class: 'row-main row-label' }, raw('L254')));
  nodes.push(none);
  mark();
  return {
    node: el('div', { class: 'period-q' }, ...head, nodes[0], el('div', { class: 'group-card' }, rows, none), runLine),
    start: async () => {
      const f = list[picked];
      if (!f) return null;
      const exp = newExperiment(state, f, new Date(), coach(f.key, 'short', vars(f)));
      await startExperiment(exp);
      return exp.id;
    },
  };
}

const GRID_ICON = '<rect x="4" y="4" width="7" height="7" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="13" y="4" width="7" height="7" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="4" y="13" width="7" height="7" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="13" y="13" width="7" height="7" fill="none" stroke="currentColor" stroke-width="1.6"/>';

/** The screen due on this open (after the morning question), or null. */
export function periodDue(now = new Date()) {
  return dueScreen(state, now);
}

// ---- Parts shared by the screens ----

/** Five big rings in a row with the numbers under them; a 0 is gray (spec 5.19). */
function ringRow(lvs, numbers) {
  return el('div', { class: 'period-rings' }, DIMENSIONS.map((dim) => {
    const n = numbers[dim] || { n: 0, text: '–' };
    const ring = dimRing(dim, { lv: lvs[dim] || 0, progress: 0, last: false }, { size: 60 });
    ring.setAttribute('aria-label', `${ringLabel(dim, lvs[dim] || 0)}, ${n.text}`);
    return el('div', { class: `period-ring${n.n ? '' : ' is-zero'}` }, ring,
      el('b', { class: 'num', 'aria-hidden': 'true' }, n.text));
  }));
}

/** A line with an icon on the left and a value on the right. */
function factRow(icon, words, value) {
  return el('div', { class: 'period-line' },
    el('span', { class: 'period-icon', 'aria-hidden': 'true' }, icon),
    el('span', { class: 'period-words clip' }, words),
    value ? el('span', { class: 'period-value num' }, value) : null);
}

/** The companion's line in New York, with their name under it. */
function quote(line) {
  if (!line) return null;
  return el('figure', { class: 'period-quote' },
    el('blockquote', { class: 'serif' }, `“${line.text}”`),
    el('figcaption', { class: 'muted small' }, line.name));
}

const dots = (n, on) => el('div', { class: 'dots page-dots', 'aria-hidden': 'true' },
  Array.from({ length: n }, (_, i) => el('span', { class: `dot${i === on ? ' on' : ''}` })));

const mainButton = (label, onClick) => el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: onClick }, label);

// ---- Week start, page 1: Last week ----

function weekPage1(w, onNext) {
  const lines = w.lines.map((x) => {
    if (x.kind === 'lv') return factRow(dimRing(x.dim, { lv: x.lv, progress: 0, last: false }, { size: 22 }), text('S364', { dimension: dimLabel(x.dim), lv: x.lv }));
    if (x.kind === 'exp') return factRow('◆', text('S589', { talent: x.talent }), raw('L252')[x.result]);
    if (x.kind === 'best') return factRow(x.dim ? dimIcon(x.dim) : '↑', text('S433', { talent: x.talent }), x.value);
    if (x.kind === 'met') return factRow('', text('S541', { n: x.n }), el('span', { class: 'period-dims' }, x.dims.map((d) => dimIcon(d))));
    return factRow(dimIcon('sleep'), text('S435'), `${hhmmFromMinutes(x.old)} → ${hhmmFromMinutes(x.new)}`);
  }).slice(0, 3);
  const L197 = raw('L197');
  return el('section', { class: 'full period fade-in' },
    el('p', { class: 'muted small' }, text('S429', { date: weekdayDate(fromDateKey(w.date)), n: w.week })),
    el('h1', { class: 'big-title' }, w.fresh ? L197[1] : L197[0]),
    el('p', { class: 'muted' }, w.fresh
      ? text('S431', { n: w.talentDays })
      : text('S430', { start: monthDay(fromDateKey(w.from)), end: monthDay(fromDateKey(w.to)), n: w.talentDays })),
    ringRow(w.lvs, w.numbers),
    lines.length ? el('div', { class: 'period-lines' }, lines) : null,
    el('div', { class: 'period-space' }),
    quote(w.line),
    el('div', { class: 'full-bottom' }, mainButton(raw('L87'), onNext), dots(2, 0)));
}

// ---- Week start, page 2: This week ----

function weekPage2(w, now, { pageCount, onBack, onStart }) {
  const thisWeek = dateKey(startOfDay(now));
  const lastKey = w.from;
  const lastRec = weekRecord(lastKey);
  let wanted = typeof lastRec.wantedTo === 'number' ? lastRec.wantedTo : null;
  const L198 = raw('L198');

  const circles = [1, 2, 3, 4, 5].map((v) => el('button', {
    type: 'button',
    class: `score${wanted === v ? ' on' : ''}`,
    'aria-pressed': wanted === v ? 'true' : 'false',
    onclick: async () => {
      wanted = v;
      circles.forEach((c, i) => {
        c.classList.toggle('on', i + 1 === v);
        c.setAttribute('aria-pressed', i + 1 === v ? 'true' : 'false');
      });
      // Practice last week felt like... is a score of last week (spec 4.7).
      await saveWeek({ ...weekRecord(lastKey), wantedTo: v });
    },
  }, String(v)));

  const pick = weekExperiments(now);
  const page = el('section', { class: 'full period fade-in' },
    el('p', { class: 'muted small' }, text('S429', { date: weekdayDate(now), n: w.week })),
    el('h1', { class: 'big-title' }, raw('L218')),
    el('div', { class: 'period-q' },
      el('p', { class: 'period-q-head' }, el('b', {}, text('S436')), el('span', { class: 'muted small' }, L198[0])),
      el('div', { class: 'score-row' }, circles),
      el('div', { class: 'score-ends muted small' }, el('span', {}, L198[1]), el('span', {}, L198[2]))),
    pick.node,
    el('div', { class: 'full-bottom' },
      mainButton(raw('L199')[0], async () => {
        // The picked change starts as an experiment (6.22, 7.15); No change starts nothing.
        const id = await pick.start();
        await saveWeek({ ...weekRecord(thisWeek), experimentId: id });
        onStart();
      }),
      dots(pageCount, pageCount - 1)));

  // Swipe right to go back to the page before (spec 5.19).
  let x0 = null;
  let y0 = null;
  page.addEventListener('touchstart', (e) => {
    x0 = e.touches[0].clientX;
    y0 = e.touches[0].clientY;
  }, { passive: true });
  page.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    const dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (dx > 60 && Math.abs(dy) < 40) onBack();
  }, { passive: true });
  return page;
}

// ---- New month / quarter / year ----

/** One review page (also opened from Monthly reviews, then with back and no button). */
function reviewPage(review, { button = null, back = null, pageCount = 1 } = {}) {
  const d = review.data;
  const L197 = raw('L197');
  const date = weekdayDate(fromDateKey(d.date));
  const year = review.kind === 'year';
  const head = year
    ? [
      el('p', { class: 'muted small' }, `${date} · ${L197[4]}`),
      el('h1', { class: 'period-year num' }, d.newName),
    ]
    : [
      el('p', { class: 'muted small' }, date),
      el('h1', { class: 'big-title' }, review.kind === 'quarter' ? L197[3] : L197[2]),
      el('p', { class: 'muted' }, text('S439', { month: d.month, n: d.talentDays })),
    ];
  const L219 = raw('L219');
  const tiles = year ? el('div', { class: 'finish-tiles period-tiles' },
    tileNode(svg(GRID_ICON, '0 0 24 24'), String(d.talentDays), L219[0]),
    tileNode('★', String(d.ranks), L219[1]),
    tileNode('Aa', String(d.titles || 0), L219[2])) : null;
  const rows = d.rows.map((r) => factRow(r.dim ? dimIcon(r.dim) : '↑', r.name, el('span', {}, `${r.start} → `, el('b', {}, r.now))));
  if (!year && d.ranks > 0) rows.push(factRow('★', text('S441'), String(d.ranks)));
  const clicked = !year && d.clicked ? el('div', { class: 'card card-frame period-clicked' },
    el('p', { class: 'muted small' }, text('S443', { date: monthDay(fromDateKey(d.clicked.date)) })),
    el('p', {}, d.clicked.text)) : null;
  return el('section', { class: `${back ? 'page' : 'full'} period fade-in` },
    back ? el('div', { class: 'page-top' }, back) : null,
    ...head,
    tiles,
    ringRow(d.lvs, d.numbers),
    rows.length ? el('div', { class: 'period-lines' }, rows.slice(0, 3)) : null,
    clicked,
    el('div', { class: 'period-space' }),
    quote(d.line),
    button ? el('p', { class: 'muted small' }, text('S440')) : null,
    button ? el('div', { class: 'full-bottom' }, button, pageCount > 1 ? dots(pageCount, 0) : null) : null);
}

function tileNode(pic, value, label) {
  return el('div', { class: 'finish-tile' },
    el('span', { class: 'tile-pic' }, pic),
    el('span', { class: 'tile-value num' }, value),
    el('span', { class: 'tile-label muted small' }, label));
}

// ---- Showing the due screen ----

/**
 * Show the screen that is due; onDone after the last button. The review is saved when it is
 * shown (spec 4.8); the screen counts as shown only after its button.
 */
export async function renderPeriod(root, due, onDone) {
  const now = new Date();
  const finish = async () => {
    const player = markShown(state.player, due, now);
    // Check-up appears after the first week start screen (spec 5.5).
    if ((due.kind === 'week' || due.withWeek) && !(player.disclosure && player.disclosure.checkup)) {
      player.disclosure = { ...(player.disclosure || {}), checkup: dateKey(now) };
    }
    await savePlayer(player);
    onDone();
  };

  let week = null;
  const weekData = () => {
    if (!week) {
      week = { ...lastWeek(state, now), lvs: lvsNow(now) };
    }
    return week;
  };
  const showWeek2 = (pageCount, back) => mount(root, weekPage2(weekData(), now, { pageCount, onBack: back, onStart: finish }));

  if (due.kind === 'week') {
    const page1 = () => mount(root, weekPage1(weekData(), () => showWeek2(2, page1)));
    page1();
    return;
  }
  const key = buildReview(state, due.kind, now).key;
  let review = await getReview(key);
  if (!review) {
    review = buildReview(state, due.kind, now);
    await saveReview(review);
    if (!(state.player.disclosure && state.player.disclosure.monthly)) {
      await savePlayer({ ...state.player, disclosure: { ...(state.player.disclosure || {}), monthly: dateKey(now) } });
    }
  }
  const pages = due.withWeek ? 2 : 1;
  const label = text('L199', { month: review.data.newName, year: review.data.newName }, due.kind === 'year' ? 2 : 1);
  const first = () => mount(root, reviewPage(review, {
    pageCount: pages,
    button: mainButton(label, due.withWeek ? () => showWeek2(2, first) : finish),
  }));
  first();
}

function lvsNow(now) {
  const rings = allRings(state, now);
  return Object.fromEntries(DIMENSIONS.map((d) => [d, rings[d].lv]));
}

// ---- Me -> Monthly reviews ----

export async function reviewCount() {
  return (await loadReviews()).length;
}

export async function renderReviews(root) {
  const list = (await loadReviews()).reverse();
  mount(root, el('section', { class: 'page fade-in' },
    el('div', { class: 'page-top' }, backButton(() => app.back(), raw('L243')[0])),
    el('h1', { class: 'page-title' }, raw('L243')[6]),
    el('p', { class: 'muted small' }, text('S496')),
    el('div', { class: 'group' }, el('div', { class: 'group-card' }, list.map((r) => el('button', {
      type: 'button', class: 'row row-tap', onclick: () => app.review(r.key),
    },
    el('span', { class: 'row-label' }, r.data.label),
    el('span', { class: 'review-rings' }, DIMENSIONS.map((dim) => dimRing(dim, { lv: r.data.lvs[dim] || 0, progress: 0, last: false }, { size: 22 }))),
    el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›')))))));
}

export async function renderReview(root, key) {
  const review = await getReview(key);
  if (!review) {
    app.back();
    return;
  }
  mount(root, reviewPage(review, { back: backButton(() => app.back(), raw('L243')[6]) }));
}
