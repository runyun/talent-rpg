// Companions: feed (spec 5.4 item 2, 7.11), the Companions list (5.4 item 3), profile page (5.9),
// first meeting (5.17 step 5) and congratulations (7.10). Nothing here appears in the focus area of Home.

import { el, mount, svg } from '../dom.js';
import { text, raw, congrats } from '../text.js';
import {
  dateKey, fromDateKey, hm, addDays, dayLabel, fmtDateKey, weekdayLabel, isoWeekday, weekdayDate, monthDay,
} from '../time.js';
import { COMPANIONS, talentName } from '../data/companions.js';
import { state, savePlayer } from '../store.js';
import { CONFIG } from '../config.js';
import { STORIES } from '../data/stories.js';
import {
  selectFeed, congratulators, joinedInOrder, talentIndexOf,
} from '../model/companionSim.js';
import {
  backButton, openSheet, closeSheet, pageDots,
} from './widgets.js';
import { dimIcon } from './icons.js';
import { seenOf, markSeen, countUp } from './anim.js';
import { dimLabel } from '../model/dims.js';
import { makeRng, sample } from '../rng.js';
import { app } from './app.js';

export function companionById(id) {
  return COMPANIONS[id - 1];
}

/** A joined companion's talent now (spec 7.9 item 6: after mastering one, the next). */
export function talentNow(id) {
  const s = state.world && state.world.companions[id - 1];
  return talentName(companionById(id), talentIndexOf(s));
}

export function companionsOn() {
  return !state.settings || state.settings.companionsOn !== false;
}

// The companion's name inside a sentence is marked so it can be underlined (5.4: names are tappable).
const NAME_OPEN = '\uE002';
const NAME_CLOSE = '\uE003';

/** The sentence of a feed item (plain text). */
export function feedLine(item) {
  return feedText(item).replace(/[\uE002\uE003]/g, '');
}

function feedText(item, mark = false) {
  const v = item.vars || {};
  const named = (c) => c && (mark ? `${NAME_OPEN}${c.title}${NAME_CLOSE}` : c.title);
  // Your milestones about a companion (S526, S544, S545) carry his id.
  if (item.type === 'you') return text(item.key, v.companion ? { ...v, name: named(companionById(v.companion)) } : v);
  const c = item.companionId ? companionById(item.companionId) : null;
  // Items carry the talent they were about (vars.ti); older items are all about the first one.
  const vars = { ...v, name: named(c), talent: talentName(c, v.ti || 0) };
  if (v.next !== undefined) vars.next = talentName(c, v.next);
  if (v.newId) vars.newName = companionById(v.newId).title;
  return text(item.key, vars, item.variant || 0);
}

/** A feed sentence as nodes, with the companion's name underlined. */
function feedNodes(item) {
  const s = feedText(item, true);
  const m = s.match(/\uE002([^\uE003]*)\uE003/);
  if (!m) return [s];
  return [s.slice(0, m.index), el('span', { class: 'name-link' }, m[1]), s.slice(m.index + m[0].length)];
}

// ---- Feed (5.4 item 2, 7.11) ----

/** One feed row: a small icon (the companion's part, or a white dot for yours), the sentence and its time. */
function feedRow(it) {
  const mine = it.type === 'you';
  const cid = it.companionId || (mine && it.vars && it.vars.companion) || null;
  const c = cid ? companionById(cid) : null;
  const icon = el('span', { class: 'feed-icon', 'aria-hidden': 'true' },
    mine ? el('span', { class: 'you-dot' }) : (c ? dimIcon(c.dimension) : el('span', { class: 'world-dot' })));
  // A new companion's first practice: S527 before the time (7.11).
  const first = it.type === 'practice' && it.vars && it.vars.first;
  const main = el('span', { class: 'row-main' },
    el('span', { class: `row-label${mine ? ' strong' : ''}` }, feedNodes(it)),
    el('span', { class: 'row-sub num muted small' }, first ? `${text('S527')} · ${it.time}` : it.time));
  const at = `${it.date} ${it.time}`;
  if (c) return el('button', { type: 'button', class: 'row row-tap feed-item', 'data-at': at, onclick: () => app.companion(cid) }, icon, main);
  return el('div', { class: 'row feed-item', 'data-at': at }, icon, main);
}

/** onCompanions: switch World to Companions (the empty state's button, 3.1). */
export function renderFeedSection(onCompanions = null) {
  if (!companionsOn() || !state.world) return null;
  const now = new Date();
  const labels = raw('L66');
  const days = [];
  for (let i = 0; i <= 1; i += 1) {
    const day = dateKey(addDays(now, -i));
    let items = state.feed.filter((x) => x.date === day);
    if (i === 0) items = items.filter((x) => x.time <= hm(now)); // nothing from later today
    const picked = selectFeed(items, day);
    // Nothing yet today (3.1 empty state): S522 and See companions.
    if (!picked.length && i === 0) {
      days.push(el('div', { class: 'empty-state' },
        el('p', { class: 'muted' }, text('S522')),
        onCompanions ? el('button', { type: 'button', class: 'btn btn-outline', onclick: onCompanions }, raw('L233')[1]) : null));
    }
    if (!picked.length) continue;
    days.push(el('section', { class: 'group' },
      el('h2', { class: 'group-title' }, labels[i]),
      el('div', { class: 'group-card' }, picked.map(feedRow))));
  }
  return el('div', { class: 'feed' }, ...days);
}

// ---- Companions list (5.4 item 3): joined only, grouped by part, in join order; no ranking ----

export function renderCompanionsSection() {
  if (!companionsOn() || !state.world) return null;
  const today = dateKey(new Date());
  const list = joinedInOrder(state.world, state.player.companionOrder);
  // Those who joined since the list was last seen slide in from the right, once (3.3).
  const seen = seenOf('companionsSeen');
  const fresh = new Set(seen ? list.map((s) => s.id).filter((id) => !seen.includes(id)) : []);
  if (!seen || fresh.size) markSeen({ companionsSeen: list.map((s) => s.id) });
  const top = state.player.allJoinedAt && list.length === COMPANIONS.length
    ? text('S539', { date: fmtDateKey(state.player.allJoinedAt) })
    : text('S338', { n: list.length });
  let k = 0;
  const groups = CONFIG.dimensions.map((dim) => {
    const rows = list.filter((s) => companionById(s.id).dimension === dim);
    if (!rows.length) return null;
    return el('section', { class: 'group' },
      el('h2', { class: 'group-title icon-line' }, dimIcon(dim), dimLabel(dim)),
      el('div', { class: 'group-card' }, rows.map((s) => {
        const c = companionById(s.id);
        const sub = text('S339', { companionTalent: talentNow(s.id), rank: s.rank });
        const slide = fresh.has(s.id);
        return el('button', {
          type: 'button', class: `row row-tap${slide ? ' slide-in' : ''}`, style: slide ? `--i:${k++}` : null, onclick: () => app.companion(s.id),
        },
        el('span', { class: 'row-main' },
          el('span', { class: 'row-label' }, c.title),
          el('span', { class: 'row-sub muted small' }, s.joinedAt === today ? `${sub} · ${raw('L241')}` : sub)),
        el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›'));
      })));
  });
  const topNode = el('p', { class: 'muted small num' }, top);
  // The count above counts up from the number seen last time (3.3, 250 ms).
  if (seen && seen.length < list.length && !(state.player.allJoinedAt && list.length === COMPANIONS.length)) {
    countUp(topNode, seen.length, list.length, 250, { fmt: (n) => text('S338', { n }) });
  }
  return el('div', { class: 'companions-list' }, topNode, ...groups.filter(Boolean));
}

// ---- Profile ----

/**
 * The rank on the day a companion joined (4.10 rankAtJoin). Before data v10 it is not stored: the
 * rank before the first rank-up logged after joining, or the rank now when none was logged.
 */
function rankAtJoin(s) {
  if (s.rankAtJoin) return s.rankAtJoin;
  const ranks = CONFIG.ranks;
  const after = (s.rankLog || []).filter((r) => s.joinedAt && r.date > s.joinedAt);
  if (!after.length) return s.rank;
  return ranks[Math.max(0, ranks.indexOf(after[0].rank) - 1)];
}

/**
 * Rank timeline (5.9): E D C B A S on a thin line; reached letters in the main color with a filled
 * dot, the rest gray and hollow. The line is drawn from the left to his rank now (3.3, 300 ms): 1 pt
 * before you met, 2 pt from rankAtJoin to now, a gray thin line ahead.
 */
function rankTimeline(c, s) {
  const ranks = CONFIG.ranks;
  const now = ranks.indexOf(s.rank);
  const join = Math.min(now, ranks.indexOf(rankAtJoin(s)));
  const w = 300;
  const pad = 12;
  const x = (i) => pad + ((w - 2 * pad) * i) / (ranks.length - 1);
  const y = 30;
  const seg = (a, b, cls, width) => (b > a
    ? `<line class="${cls}" x1="${x(a)}" y1="${y}" x2="${x(b)}" y2="${y}" stroke-width="${width}" pathLength="1"/>` : '');
  let marks = seg(0, ranks.length - 1, 'rt-ahead', 1);
  marks += seg(0, join, 'rt-line rt-before', 1);
  marks += seg(join, now, 'rt-line rt-met', 2);
  ranks.forEach((r, i) => {
    const on = i <= now;
    marks += `<text x="${x(i)}" y="14" text-anchor="middle" class="${on ? 'rt-on' : 'rt-off'}">${r}</text>`;
    marks += `<circle cx="${x(i)}" cy="${y}" r="3.5" class="${on ? 'rt-dot-on' : 'rt-dot-off'}"/>`;
  });
  const art = svg(marks, `0 0 ${w} 40`);
  art.setAttribute('aria-hidden', 'true');
  const label = [text('S459', { companionTalent: talentNow(c.id), rank: s.rank, n: null })];
  if (now > join) label.push(text('S545', { name: c.title, old: ranks[join], rank: s.rank }));
  return el('div', { class: 'rank-timeline', role: 'img', 'aria-label': label.join(' ') }, art);
}

export function renderCompanion(root, id) {
  const c = companionById(id);
  const s = state.world && state.world.companions[id - 1];
  if (!c || !s || s.joinedAt === null) {
    app.back();
    return;
  }
  const L65 = raw('L65');
  const L161 = raw('L161');
  const now = new Date();
  const today = dateKey(now);
  const owned = (state.player.owned && state.player.owned.stories) || [];
  const mana = state.player.mana || 0;
  const price = CONFIG.companions.storyPrice;
  const joined = s.joinedAt ? fromDateKey(s.joinedAt) : fromDateKey(today);
  const weeksTogether = Math.floor((fromDateKey(today) - joined) / (7 * 86400000));

  // Story (5.9): 3 chapters, open after 0 / 4 / 10 weeks together; 10 Mana each, read again for free.
  const chapters = STORIES[id - 1].map((ch, i) => {
    const key = `${id}-${i + 1}`;
    const head = el('span', { class: 'row-label' }, text('L161', { n: i + 1 }, 1));
    if (owned.includes(key)) {
      return el('button', { type: 'button', class: 'row row-tap', onclick: () => readSheet(c, i, ch) },
        el('span', { class: 'row-main' }, head, el('span', { class: 'row-sub muted small' }, ch.title)),
        el('span', { class: 'chev muted' }, '›'));
    }
    const need = CONFIG.companions.storyWeeks[i];
    if (weeksTogether < need) {
      return el('div', { class: 'row row-off' },
        el('span', { class: 'row-main' }, el('span', { class: 'row-label muted' }, text('L161', { n: i + 1 }, 1)), el('span', { class: 'row-sub muted small' }, text('S307', { date: monthDay(addDays(joined, 7 * need)) }))));
    }
    const enough = mana >= price;
    return el('div', { class: 'row' },
      el('span', { class: 'row-main' }, head,
        el('span', { class: 'row-sub muted small' }, enough ? text('S309') : text('S285', { n: price - mana }))),
      el('button', {
        type: 'button',
        class: 'btn-small',
        disabled: !enough || undefined,
        onclick: async () => {
          const p = state.player;
          if ((p.mana || 0) < price) return;
          await savePlayer({ ...p, mana: p.mana - price, owned: { ...p.owned, stories: [...((p.owned && p.owned.stories) || []), key] } });
          app.refresh(); // redraws the page (closing sheets), then the chapter opens
          readSheet(c, i, ch);
        },
      }, L161[2]));
  });

  // Recent: the last 14 days (one line a day) and rank-ups (4.10, 5.9).
  const recent = [];
  for (let i = 0; i < CONFIG.companions.recentDays; i += 1) {
    const day = dateKey(addDays(now, -i));
    if (s.joinedAt && day < s.joinedAt) break;
    let items = state.feed.filter((x) => x.date === day && x.companionId === id);
    if (i === 0) items = items.filter((x) => x.time <= hm(now));
    const pickOrder = ['mastered', 'rankUp', 'event', 'jackpot', 'breakthrough', 'return', 'welcome', 'practice'];
    const item = pickOrder.map((type) => items.find((x) => x.type === type)).find(Boolean);
    if (!item) continue;
    recent.push(el('div', { class: 'row' },
      el('span', { class: 'row-main' }, el('span', { class: 'row-label' }, feedLine(item)), el('span', { class: 'row-sub muted small num' }, dayLabel(fromDateKey(day), now)))));
  }
  // The last row is always when he met you (S533).
  if (s.joinedAt) {
    recent.push(el('div', { class: 'row' }, el('span', { class: 'row-label' }, text('S533', { date: fmtDateKey(s.joinedAt) }))));
  }
  const ranks = (s.rankLog || []).slice().reverse().map((r) => el('div', { class: 'row' },
    el('span', { class: 'row-label' }, text('L48', { rank: r.rank })), el('span', { class: 'row-value muted small num' }, fmtDateKey(r.date))));

  mount(root, el('section', { class: 'page fade-in' },
    el('div', { class: 'page-top' }, backButton(() => app.back())),
    el('h1', { class: 'page-title' }, c.title),
    el('p', { class: 'muted icon-line' }, dimIcon(c.dimension, { label: true }), profileLine(c, s, now)),
    metLine(s),
    rankTimeline(c, s),
    masteredBefore(c, s),
    el('div', { class: 'card' }, el('span', { class: 'part-label small muted' }, L65[0]), el('p', {}, c.personality)),
    el('section', { class: 'group' },
      el('div', { class: 'page-head-split group-title-row' }, el('h2', { class: 'group-title' }, L161[0]), el('span', { class: 'muted small' }, text('S335'))),
      el('div', { class: 'group-card' }, chapters),
      el('p', { class: 'muted small' }, text('S267', { n: mana }))),
    el('section', { class: 'group' },
      el('h2', { class: 'group-title' }, L65[1]),
      recent.length || ranks.length ? el('div', { class: 'group-card' }, [...ranks, ...recent]) : null),
    el('p', { class: 'muted small page-end' }, text('S53'))));
}

/** S459, or S529 on the day he joined, or S530 within 7 days (5.9). */
function profileLine(c, s, now) {
  const vars = { companionTalent: talentNow(c.id), rank: s.rank };
  const joined = fromDateKey(s.joinedAt);
  const days = Math.round((fromDateKey(dateKey(now)) - joined) / 86400000);
  if (days === 0) return text('S529', vars);
  if (days < CONFIG.companions.newDays) return text('S530', { ...vars, day: weekdayLabel(isoWeekday(joined)) });
  return text('S459', { ...vars, n: Math.floor(days / 7) });
}

/**
 * Mastered before (5.9): one row for each talent he mastered, newest first; the rank he reached
 * and the weeks from its start to mastering it (S667). Not tappable. Nothing before the first.
 */
function masteredBefore(c, s) {
  const past = (s.pastTalents || []).slice().reverse();
  if (!past.length) return null;
  return el('section', { class: 'group' },
    el('h2', { class: 'group-title' }, raw('L298')),
    el('div', { class: 'group-card' }, past.map((p) => el('div', { class: 'row' },
      el('span', { class: 'row-label' }, talentName(c, p.index)),
      el('span', { class: 'row-value muted small num' }, text('S667', {
        rank: p.rank, n: Math.floor(Math.round((fromDateKey(p.to) - fromDateKey(p.from)) / 86400000) / 7),
      }))))));
}

/** How you met (5.9): S531 with the part's icon, or S532 for the first three. */
function metLine(s) {
  const m = s.metAt;
  if (!m) return null;
  if (m === 'first') return el('p', { class: 'muted small' }, text('S532'));
  return el('p', { class: 'muted small icon-line' }, dimIcon(m.dimension), text('S531', { dimension: dimLabel(m.dimension), lv: m.lv }));
}

/** Reading sheet (5.9). */
function readSheet(c, i, ch) {
  openSheet([
    el('p', { class: 'muted small' }, text('S308', { name: c.title, n: i + 1 })),
    el('h2', { class: 'sheet-title' }, ch.title),
    el('p', { class: 'story-text' }, ch.text),
    el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: () => closeSheet() }, raw('L02')),
  ]);
}

// ---- First meeting (C5) ----

export function needsGreeting() {
  return companionsOn() && state.player.onboardingDone && !state.player.companionsGreeted
    && Boolean(state.world) && state.world.companions.some((s) => s.joinedAt);
}

/** The three you met first (metAt 'first'), in companionOrder. */
function firstThree() {
  const order = state.player.companionOrder || COMPANIONS.map((c) => c.id);
  return order.filter((id) => state.world.companions[id - 1].metAt === 'first'
    || (!state.world.companions[id - 1].metAt && state.world.companions[id - 1].joinedAt)).slice(0, CONFIG.companions.joinFirst);
}

/**
 * Companions say hello (5.17 step 5): S466; 3 cards, face down with only the part's icon, turning
 * over one after another (3.3); bold S534; S467; dots; Go to Today.
 */
export function renderGreeting(root) {
  const cards = firstThree().map((id, i) => {
    const c = companionById(id);
    const s = state.world.companions[id - 1];
    return el('div', { class: 'greet-flip', style: `--i:${i}` },
      el('div', { class: 'card greet-back', 'aria-hidden': 'true' }, dimIcon(c.dimension)),
      el('div', { class: 'card greet-card' },
        el('div', { class: 'greet-head' },
          el('span', { class: 'muted small' }, c.title),
          el('span', { class: 'muted' }, dimIcon(c.dimension, { label: true }))),
        el('p', { class: 'greet-line' }, congrats('C5', c.tone, { companionTalent: c.talent })),
        el('span', { class: 'muted small' }, text('S339', { companionTalent: c.talent, rank: s.rank }))));
  });
  mount(root, el('section', { class: 'full fade-in' },
    el('h1', { class: 'page-title' }, text('S466')),
    el('div', { class: 'stack' }, cards),
    el('p', { class: 'strong' }, text('S534')),
    el('p', { class: 'muted small' }, text('S467')),
    el('div', { class: 'full-bottom' },
      pageDots(3, 2),
      el('button', {
        type: 'button',
        class: 'btn btn-primary btn-main',
        onclick: async () => {
          await savePlayer({ ...state.player, companionsGreeted: true });
          app.home();
        },
      }, raw('L205')))));
}

// ---- Everyone's here (5.23): once in a lifetime ----

export function needsAllHere() {
  return companionsOn() && Boolean(state.player.allJoinedAt) && !state.player.allHereShown
    && Boolean(state.world) && state.world.companions.every((s) => s.joinedAt);
}

/** Date; S536; S537; five rows of six circles with the part icon, growing in (3.3); S538; Done. */
export function renderAllHere(root) {
  const rows = CONFIG.dimensions.map((dim, r) => el('div', { class: 'all-row' },
    el('span', { class: 'muted small all-dim' }, dimLabel(dim)),
    el('span', { class: 'all-dots', 'aria-hidden': 'true' },
      Array.from({ length: 6 }, (_, i) => el('span', { class: 'all-dot', style: `--i:${r * 6 + i}` }, dimIcon(dim))))));
  mount(root, el('section', { class: 'full fade-in all-here' },
    el('p', { class: 'muted small' }, weekdayDate(new Date())),
    el('h1', { class: 'page-title' }, text('S536')),
    el('p', { class: 'muted' }, text('S537')),
    el('div', { class: 'all-grid', role: 'img', 'aria-label': text('S537') }, rows),
    el('div', { class: 'full-bottom' },
      el('p', { class: 'muted small center' }, text('S538')),
      el('button', {
        type: 'button',
        class: 'btn btn-primary btn-main',
        onclick: async () => {
          await savePlayer({ ...state.player, allHereShown: true });
          app.home();
        },
      }, raw('L02')))));
}

// ---- New companions on the finish screen (5.3.2) ----

/**
 * S135 with the parts of the new companions on the right (sliding in one after another, 3.3;
 * VoiceOver S528 each), then S535 and the C5 hello of one new companion chosen by seed.
 */
export function newCompanionLines(view) {
  const ids = view.newCompanions || [];
  const icons = ids.map((id, i) => {
    const c = companionById(id);
    return el('span', {
      class: 'new-comp', style: `--i:${i}`, role: 'img', 'aria-label': text('S528', { name: c.title, dimension: dimLabel(c.dimension) }),
    }, dimIcon(c.dimension));
  });
  const out = [el('p', { class: 'card-line split-line' },
    el('span', {}, text('S135', { count: view.joined })),
    ids.length ? el('span', { class: 'new-comps' }, icons) : null)];
  if (ids.length) {
    const c = companionById(sample(makeRng(`hello|${ids.join(',')}`), ids, 1)[0]);
    out.push(el('div', { class: 'card-line congrats-item' },
      el('span', { class: 'muted small' }, text('S535', { name: c.title })),
      el('span', {}, congrats('C5', c.tone, { companionTalent: c.talent }))));
  }
  return out;
}

// ---- Congratulations block ----

/** 1-3 companions congratulate (C6: 2). kind: C1-C4, C6. Returns a node or null. */
export function congratsBlock(kind, seedText, vars, { count = null } = {}) {
  if (!companionsOn() || !state.world) return null;
  const today = dateKey(new Date());
  const who = congratulators(`${seedText}|${kind}`, state.feed.filter((x) => x.date === today), state.world, count);
  if (!who.length) return null;
  return el('div', { class: 'stack congrats' }, who.map((c) => el('div', { class: 'congrats-item' },
    el('span', { class: 'muted small' }, c.title),
    el('span', {}, congrats(kind, c.tone, vars)))));
}
