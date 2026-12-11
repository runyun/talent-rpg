// App entry: register the offline worker, open storage, route between screens.

import { openDare, renderDareEdit, renderDareDone } from './ui/dares.js';
import { renderGrowth, resetGrowth } from './ui/growth.js';
import { renderAsk, renderAnswer } from './ui/ask.js';
import {
  openDb, requestPersistence, touchOpen, put, readBackup,
} from './db.js';
import { mount } from './dom.js';
import { raw } from './text.js';
import {
  state, loadState, savePlayer, saveSettings, saveWorld, practicesSince, saveVaultCatchUp, saveRevealedDraws, loadMetrics,
} from './store.js';
import {
  renderCompanion, renderGreeting, needsGreeting, companionsOn, needsAllHere, renderAllHere,
} from './ui/companions.js';
import { initialWorld, catchUp, joinFirst } from './model/companionSim.js';
import { roomDaily, roomPatch1, roomWallOut } from './model/room.js';
import { closeEndedBreaks } from './model/breaks.js';
import { vaultCatchUp, revealJackpots } from './model/vault.js';
import { jackpotDue, renderJackpot } from './ui/jackpot.js';
import { renderVaultRules, vaultVisible } from './ui/vault.js';
import { applyTheme, renderAppearance } from './ui/appearance.js';
import { dateKey } from './time.js';
import { el } from './dom.js';
import { app } from './ui/app.js';
import { isStandalone, renderInstall } from './ui/install.js';
import { renderWelcome } from './ui/welcome.js';
import { renderToday } from './ui/today.js';
import { renderTalentsTab } from './ui/talents.js';
import {
  renderTalent, renderRecords, renderTalentPage, renderTargetStep, openGrowsBy,
} from './ui/talent.js';
import { renderMastered } from './ui/mastery.js';
import { renderDimension } from './ui/dimension.js';
import { renderChallengeIntro, renderChallengeRun, renderChallengeResult } from './ui/challenge.js';
import {
  renderWorld, renderMe, renderSettings, renderAboutData, disclosureUpdate,
} from './ui/tabs.js';
import { renderTitles, awardTitles } from './ui/titles.js';
import {
  renderCoach, renderFinding, renderExperiment, renderResult, resultsDue,
} from './ui/coach.js';
import { closeOrphans } from './model/experiments.js';
import { updateStages } from './model/stages.js';
import {
  periodDue, renderPeriod, renderReviews, renderReview,
} from './ui/periods.js';
import { needsSleepQuestion } from './model/sleep.js';
import { paperDay } from './model/paper.js';
import { periodDay } from './model/periods.js';
import { todaysPaper, renderPaper, savedPaper } from './ui/paper.js';
import { renderGuide, renderHowItWorks } from './ui/guide.js';
import { renderHistory, showHistoryDay, resetHistory } from './ui/records.js';
import { startEdgeBack } from './ui/edgeBack.js';
import { newVisit } from './ui/hints.js';
import { renderSleepPage } from './ui/sleep.js';
import { weeklyAdjust } from './model/sleep.js';
import {
  needsDimensions, needsBedtime, renderDimensionPick, renderBedtime,
} from './ui/setupV8.js';
import { renderRoom, renderKeepsakes, renderGrowing } from './ui/room.js';
import { renderAddTalent } from './ui/addTalent.js';
import { renderFinish, stopFinish } from './ui/finish.js';
import {
  closeSheet, sheetIsOpen, hideNote, startReturnKey,
} from './ui/widgets.js';
import { applyMotion, firstMotion } from './motion.js';

const root = document.getElementById('app');
let screen = null;

function registerWorker() {
  if (!('serviceWorker' in navigator)) return;
  // updateViaCache: 'none' makes the browser always fetch the latest sw.js to check for a new version.
  // The new version downloads in the background and waits for the next open (see sw.js).
  navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' }).catch((err) => {
    console.warn('Service worker registration failed', err);
  });
}

// Note kept on the phone: "a new version finished downloading during an earlier open".
const UPDATE_READY_KEY = 'talent-rpg-update-ready';

function readUpdateNote() {
  try {
    return localStorage.getItem(UPDATE_READY_KEY) === '1';
  } catch {
    return false;
  }
}

function writeUpdateNote(on) {
  try {
    if (on) localStorage.setItem(UPDATE_READY_KEY, '1');
    else localStorage.removeItem(UPDATE_READY_KEY);
  } catch {
    // storage unavailable: the update then waits until the app is fully closed
  }
}

/** Leave the note as soon as a new version is downloaded and waiting (during this open). */
async function watchForUpdate() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return;
    const note = () => { if (reg.waiting) writeUpdateNote(true); };
    note();
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') note(); });
    });
  } catch {
    // ignore
  }
}

/**
 * Called once at startup, before anything is shown. If a new version finished downloading
 * during an EARLIER open (the note), switch to it now and reload once. A version that finished
 * downloading while this open was starting waits for the next open (spec section 2).
 * Returns true when reloading. Never called later, so the app is not reloaded while in use.
 */
async function applyWaitingUpdate() {
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg || !reg.waiting) {
      writeUpdateNote(false); // nothing waiting (or it already took over): forget old notes
      return false;
    }
    if (!readUpdateNote()) {
      writeUpdateNote(true); // downloaded just now: use it on the next open
      return false;
    }
    writeUpdateNote(false);
    const switched = new Promise((resolve) => {
      navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
      setTimeout(resolve, 3000);
    });
    reg.waiting.postMessage('skipWaiting');
    await switched;
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

// ---- Screens and tabs (spec 5.0) ----
// Tab roots: today, talents, world, me. Pages keep the tab bar and go back to where they were
// opened from. Finish, Add talent, Set up, Ask AI and first use are full screen without it.

const TABS = ['today', 'talents', 'world', 'me'];
let currentTab = 'today';
let route = null; // { name, arg, arg2 } of the screen on show
let history = []; // pages opened on top of the current tab root
const tabScroll = new Map(); // where each tab was scrolled when a page was opened from it
let cleanupFlow = null;
let bumpTab = null; // the tab just tapped: its label grows once (3.3)

const tabBar = el('nav', { class: 'tabbar', hidden: true });
document.body.append(tabBar);

function worldVisible() {
  return companionsOn() || vaultVisible();
}

function paintTabBar(active) {
  const labels = raw('L81');
  tabBar.replaceChildren(...TABS.map((name, i) => {
    if (name === 'world' && !worldVisible()) return null;
    const bump = name === bumpTab && name === active;
    return el('button', {
      type: 'button',
      class: `tab${name === active ? ' on' : ''}${bump ? ' tab-bump' : ''}`,
      'aria-current': name === active ? 'page' : undefined,
      onclick: () => {
        bumpTab = name;
        app.tab(name);
        bumpTab = null;
      },
    }, labels[i]);
  }).filter(Boolean));
}

/** Leave the current screen. withTabs: the tab whose bar is shown, or null for full screen. */
function show(next, withTabs = null) {
  if (cleanupFlow) {
    cleanupFlow();
    cleanupFlow = null;
  }
  if (screen === 'finish' && next.name !== 'finish') stopFinish();
  closeSheet({ instant: true });
  if (next.name !== 'tab:today') hideNote();
  const same = route && route.name === next.name && route.arg === next.arg && route.arg2 === next.arg2;
  const y = window.scrollY;
  // A screen opened anew may show its next first-time hint (3.1); a redraw keeps the same one.
  if (!same) newVisit(next.name);
  screen = next.name;
  route = next;
  tabBar.hidden = !withTabs;
  document.body.classList.toggle('with-tabs', Boolean(withTabs));
  document.body.classList.toggle('on-today', next.name === 'tab:today');
  if (withTabs) paintTabBar(withTabs);
  // Same screen again (a refresh): keep the scroll position.
  return () => window.scrollTo(0, same ? y : 0);
}

/** Daily catch-up at every open: companion days, vault draws, the Sunday bedtime (spec 6.20, 7.8, 7.9). */
async function dailyChecks() {
  const now = new Date();
  await companionCatchUp(now);
  await vaultCatchUpNow(now);
  const adjusted = weeklyAdjust(state, now);
  if (adjusted) await savePlayer(adjusted);
  // A break whose planned end has passed ends by itself (6.25).
  const closed = closeEndedBreaks(state.player, now);
  if (closed) await savePlayer(closed);
  // Experiments of talents that are no longer Active end without a result (6.22).
  const orphans = closeOrphans(state.player, state.talents);
  if (orphans) await savePlayer(orphans);
  // Learning stages (7.16): a change goes into the stage log.
  const stages = updateStages(state, now, await loadMetrics());
  if (stages) await savePlayer({ ...state.player, stageLog: stages.stageLog });
  // Once, for players who were on 1.10.0: Calendar and Desk lamp refunds (4.20).
  if (state.player && !state.player.roomPatch1) {
    const old = await readBackup('player', 14);
    const patched = roomPatch1(state.player, (old && old[0] && old[0].owned && old[0].owned.room) || []);
    if (patched) await savePlayer(patched);
  }
  // Wall items leave the room: Clock and Poster frame are refunded (4.1, 4.20; together with the above in S700).
  const wallOut = roomWallOut(state.player);
  if (wallOut) await savePlayer(wallOut);
  // The room: things grow from the records (only up), an old visit or thing left behind clears (5.14, 7.20).
  const room = roomDaily(state, state.player, now);
  if (room) await savePlayer(room);
  await progressChecks(now);
}

/**
 * Titles earned outside a practice (a night, Master it, a story) and the features of Me that
 * appear with progress (spec 7.12, 5.5). Returns true when something changed.
 */
async function progressChecks(now = new Date()) {
  if (!state.player || !state.player.onboardingDone) return false;
  const earned = await awardTitles(now);
  const upd = disclosureUpdate(state.player, now);
  if (upd) await savePlayer(upd);
  return earned > 0 || Boolean(upd);
}

async function vaultCatchUpNow(now) {
  const since = state.vault
    ? state.vault.ticketedThrough
    : dateKey(new Date(state.player.firstOpenedAt - 86400000));
  const practices = await practicesSince(since);
  const out = await vaultCatchUp({
    vault: state.vault,
    world: state.world,
    practices,
    tickets: state.tickets,
    firstOpenedAt: state.player.firstOpenedAt,
    now,
  });
  const changed = !state.vault || out.newTickets.length || out.draws.length
    || JSON.stringify(out.vault) !== JSON.stringify(state.vault);
  if (changed) await saveVaultCatchUp(out);
  // Your jackpot is revealed now; its screen shows before Today (spec 7.8).
  const jp = revealJackpots(state.player, state.draws);
  if (jp) await saveRevealedDraws(jp.player, jp.revealed);
}

async function companionCatchUp(now) {
  const today = dateKey(now);
  const startDay = dateKey(new Date(state.player.firstOpenedAt));
  const fresh = !state.world;
  const world = fresh ? initialWorld(startDay) : structuredClone(state.world);
  if (!fresh && world.global.simulatedThrough >= today) {
    await meetFirst();
    return;
  }
  const items = catchUp(world, today);
  await saveWorld(world, items);
  await meetFirst();
}

/**
 * The first meeting (spec 7.9.1): after first use (the first talent was added), the 3 are chosen
 * with the part of the first talent and join today. Also when companions are off.
 */
async function meetFirst() {
  const p = state.player;
  if (!p || !p.onboardingDone || !state.world || state.world.companions.some((s) => s.joinedAt)) return false;
  const world = structuredClone(state.world);
  const first = state.talents[0];
  const order = joinFirst(world, p.firstOpenedAt, first ? first.dimension : null, dateKey(new Date()));
  await saveWorld(world, []);
  await savePlayer({ ...p, companionOrder: order, joinEvents: p.joinEvents || 0 });
  return true;
}

/** A tab root. Today is where the app always opens (spec 5.0). */
app.tab = (name, { refresh = false } = {}) => {
  if (name === 'world' && !worldVisible()) name = 'today';
  if (name === 'today' && state.player && state.player.onboardingDone && state.world
    && !state.world.companions.some((s) => s.joinedAt)) {
    // First use just ended: the first three join, then Today (or their greeting) opens.
    meetFirst().then(() => app.tab(name, { refresh }));
    return;
  }
  if (name === 'today' && needsAllHere()) {
    // Everyone's here (spec 5.23), once, after the finish screen or the sleep note.
    show({ name: 'allHere' })();
    renderAllHere(root);
    return;
  }
  if (name === 'today' && needsGreeting()) {
    // First meeting with 3 companions (spec 5.17 step 4), once.
    show({ name: 'greeting' })();
    renderGreeting(root);
    return;
  }
  if (name === 'today') {
    const now = new Date();
    const asked = state.player && !needsSleepQuestion(state, now);
    // Your jackpot, once: after the morning question, before Today (spec 7.8).
    if (asked && jackpotDue()) {
      show({ name: 'jackpot' })();
      renderJackpot(root, () => app.home());
      return;
    }
    // Week start, new month / quarter / year: full screen, after the morning question (spec 5.19).
    const due = asked ? periodDue(now) : null;
    if (due) {
      show({ name: 'period' })();
      renderPeriod(root, due, () => app.home());
      return;
    }
    // The Ascendant, once a day: after the morning question and the jackpot, before Today (5.22).
    if (asked && paperDay(state, now, periodDay(state, now))) {
      const paper = todaysPaper(now);
      if (paper) {
        show({ name: 'paper' })();
        renderPaper(root, paper, () => app.home());
        return;
      }
    }
    // An experiment whose 14 days are over: its result, once, before Today (5.20.4).
    const ended = asked ? resultsDue(now) : [];
    if (ended.length) {
      app.experimentResult(ended[0].id);
      return;
    }
  }
  currentTab = name;
  history = [];
  const scroll = show({ name: `tab:${name}` }, name);
  progressChecks().then((changed) => {
    if (changed && route && route.name === `tab:${name}`) app.refresh({ force: true });
  });
  if (name === 'today') renderToday(root, { refresh });
  else if (name === 'talents') renderTalentsTab(root);
  else if (name === 'world') renderWorld(root);
  else renderMe(root);
  if (!refresh) scroll();
};

app.home = () => app.tab('today');

/** Draw the current screen again with fresh data. force: Today redraws even when nothing changed. */
app.refresh = ({ force = false } = {}) => {
  if (!route) return;
  const { name } = route;
  if (name.startsWith('tab:')) app.tab(name.slice(4), { refresh: !force });
  else if (PAGES[name]) openPage(route, { push: false });
  else app.home();
};

// Pages with the tab bar.
const PAGES = {
  talent: (r) => {
    renderTalent(root, r.arg, r.opts || {});
    r.opts = null; // open the checks sheet only once
  },
  targetStep: (r) => renderTargetStep(root, r.arg),
  records: (r) => renderRecords(root, r.arg),
  mastered: (r) => renderMastered(root, r.arg),
  dimension: (r) => renderDimension(root, r.arg),
  talentPage: (r) => renderTalentPage(root, r.arg, r.arg2),
  companion: (r) => renderCompanion(root, r.arg),
  vaultRules: () => renderVaultRules(root),
  appearance: () => renderAppearance(root),
  guide: () => renderGuide(root),
  howItWorks: () => renderHowItWorks(root),
  settings: () => renderSettings(root),
  aboutData: () => renderAboutData(root),
  history: () => renderHistory(root),
  sleep: () => renderSleepPage(root),
  room: () => renderRoom(root),
  titles: () => renderTitles(root),
  coach: () => renderCoach(root),
  finding: (r) => renderFinding(root, r.arg),
  growth: () => renderGrowth(root),
  dareEdit: (r) => renderDareEdit(root, r.arg),
  ask: () => renderAsk(root),
  answer: (r) => renderAnswer(root, r.arg),
  experiment: (r) => renderExperiment(root, r.arg),
  reviews: () => renderReviews(root),
  review: (r) => renderReview(root, r.arg),
  keepsakes: () => renderKeepsakes(root),
  growing: (r) => {
    renderGrowing(root, r.arg, r.opts || {});
    r.opts = null; // the planting animation plays once
  },
};

function openPage(r, { push = true } = {}) {
  if (push && route && route.name !== r.name && (PAGES[route.name] || route.name.startsWith('tab:'))) {
    // Remember where the page was scrolled: back returns to the same place (spec 3.1).
    if (PAGES[route.name]) history.push({ ...route, scrollY: window.scrollY });
    else tabScroll.set(route.name, window.scrollY);
  }
  const scroll = show(r, currentTab);
  PAGES[r.name](r);
  // Page changes have no animation (spec 3.3): the new page is simply there.
  if (!push && r.scrollY !== undefined) window.scrollTo(0, r.scrollY);
  else scroll();
}

/** Back arrow of a page: the page or tab it was opened from, at the same scroll position. */
app.back = () => {
  const prev = history.pop();
  if (prev) {
    openPage(prev, { push: false });
    return;
  }
  const y = tabScroll.get(`tab:${currentTab}`);
  app.tab(currentTab);
  if (y !== undefined) window.scrollTo(0, y);
};

/** Is a page pushed from the right on screen (left-edge swipe goes back)? */
app.canGoBack = () => Boolean(route && PAGES[route.name]);

app.talent = (id, opts) => openPage({ name: 'talent', arg: id, opts });
app.targetStep = (id) => openPage({ name: 'targetStep', arg: id });
app.records = (id) => openPage({ name: 'records', arg: id });
app.needsWork = app.records;
app.mastered = (id) => openPage({ name: 'mastered', arg: id });
app.dimension = (dim) => openPage({ name: 'dimension', arg: dim });
app.talentPage = (id, which) => openPage({ name: 'talentPage', arg: id, arg2: which });
app.companion = (id) => openPage({ name: 'companion', arg: id });
app.vaultRules = () => openPage({ name: 'vaultRules' });
app.appearance = () => openPage({ name: 'appearance' });
app.guide = () => openPage({ name: 'guide' });
app.howItWorks = () => openPage({ name: 'howItWorks' });
app.settings = () => openPage({ name: 'settings' });
app.aboutData = () => openPage({ name: 'aboutData' });
app.history = () => {
  resetHistory();
  openPage({ name: 'history' });
};
/** History opened on one day (This week panel, 5.1.10). */
app.historyDay = (key) => {
  showHistoryDay(key);
  openPage({ name: 'history' });
};
/** Today's paper again, as it was printed (This week panel, 5.1.10). */
app.paperAgain = () => {
  const paper = savedPaper();
  if (!paper) return;
  show({ name: 'paper' })();
  renderPaper(root, paper, () => app.home());
};
app.sleep = () => openPage({ name: 'sleep' });
app.room = () => openPage({ name: 'room' });
app.keepsakes = () => openPage({ name: 'keepsakes' });
app.growing = (dim, opts) => openPage({ name: 'growing', arg: dim, opts });
app.titles = () => openPage({ name: 'titles' });
app.coach = () => openPage({ name: 'coach' });
app.finding = (id) => openPage({ name: 'finding', arg: id });
app.growth = () => {
  resetGrowth();
  openPage({ name: 'growth' });
};
app.ask = () => openPage({ name: 'ask' });
// Dares (5.26): new / edit is a page; the go sheet is a bottom sheet; the faced screen is full screen.
app.dareEdit = (id) => openPage({ name: 'dareEdit', arg: id });
// The go sheet opens over Today (5.26.2).
app.dare = (id) => {
  if (route && route.name !== 'tab:today') app.home();
  openDare(id);
};
app.dareDone = (id, entry) => {
  show({ name: 'dareDone', arg: id })();
  renderDareDone(root, id, entry);
};
app.answer = (q) => openPage({ name: 'answer', arg: q });
app.experiment = (id) => openPage({ name: 'experiment', arg: id });
/** An experiment's result, full screen (5.20.4): when its time is up, or End experiment (early). */
app.experimentResult = (id, { early = false } = {}) => {
  show({ name: 'experimentResult' })();
  renderResult(root, id, { early, onDone: () => app.home() });
};
app.reviews = () => openPage({ name: 'reviews' });
app.review = (key) => openPage({ name: 'review', arg: key });

// ---- Full-screen screens ----

app.welcome = () => {
  show({ name: 'welcome' })();
  mount(root, renderWelcome({
    onContinue: () => {
      // Bedtime (5.17 step 3), then the first talent.
      show({ name: 'bedtime' })();
      renderBedtime(root, () => app.addTalent({ onboarding: true }), { firstUse: true });
    },
  }));
};

app.addTalent = ({ onboarding = false, dimension = null } = {}) => {
  const from = currentTab;
  show({ name: 'addTalent' })();
  cleanupFlow = renderAddTalent(root, {
    onboarding,
    dimension,
    onCancel: () => app.tab(from),
    onDone: async () => {
      if (onboarding) {
        await savePlayer({ ...state.player, onboardingDone: true });
        app.home();
        return;
      }
      app.tab(from === 'today' ? 'today' : 'talents');
    },
  });
};

app.setup = (talentId) => {
  const from = currentTab;
  show({ name: 'setup', arg: talentId })();
  cleanupFlow = renderAddTalent(root, {
    setupId: talentId,
    onCancel: () => app.tab(from),
    onDone: () => app.home(),
  });
};

// Grows by, Count -> Measured (5.8.6): page 5 of Add talent, full screen. Back reopens the panel.
app.growsBy = (talentId) => openGrowsBy(talentId);
app.toMeasured = (talentId) => {
  const back = () => {
    app.talent(talentId);
    setTimeout(() => openGrowsBy(talentId), 0);
  };
  show({ name: 'toMeasured', arg: talentId })();
  cleanupFlow = renderAddTalent(root, {
    toMeasuredId: talentId,
    onBack: back,
    onCancel: () => app.talent(talentId),
    onDone: () => app.talent(talentId),
  });
};

// Challenge (spec 5.7): full screen.
let challengeFrom = null;
/** Back from a challenge intro: the page or tab it was opened from. */
app.challengeBack = () => {
  if (challengeFrom && PAGES[challengeFrom.name]) openPage(challengeFrom, { push: false });
  else app.tab(currentTab);
};
app.challenge = (talentId) => {
  if (route && route.name !== 'challengeRun') challengeFrom = route;
  show({ name: 'challenge', arg: talentId })();
  renderChallengeIntro(root, talentId);
};
app.challengeRun = (talentId) => {
  show({ name: 'challengeRun', arg: talentId })();
  renderChallengeRun(root, talentId);
};
app.challengeResult = (data) => {
  show({ name: 'challengeResult' })();
  renderChallengeResult(root, data);
};

app.finish = (data) => {
  hideNote();
  show({ name: 'finish' })();
  renderFinish(root, data);
};

// Keep Today current (a new day starts at midnight). Only what changed is redrawn
// (renderToday compares). Not while a sheet is open or a text field is in use.
const canRefresh = () => screen === 'tab:today'
  && !sheetIsOpen()
  && !(document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName));
setInterval(() => {
  if (canRefresh()) app.refresh();
}, 30 * 1000);
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !screen || !screen.startsWith('tab:') || !state.player) return;
  await dailyChecks();
  if (canRefresh()) app.refresh();
});

/**
 * The launch screen (spec 2, 3.3): the theme's background and the app icon (it fades in and grows
 * from 0.96 to 1). It stays at least 0.9 s however fast the data is read, then fades out (300 ms)
 * over the first screen; at most 2 s.
 */
const launch = document.getElementById('launch');
const LAUNCH_MIN = 900;
const LAUNCH_MAX = 2000;
const launchStart = performance.now();
function endLaunch() {
  if (!launch || launch.dataset.done) return;
  const wait = LAUNCH_MIN - (performance.now() - launchStart);
  if (wait > 0) {
    if (!launch.dataset.waiting) {
      launch.dataset.waiting = '1';
      setTimeout(endLaunch, wait);
    }
    return;
  }
  launch.dataset.done = '1';
  launch.classList.add('launch-out');
  setTimeout(() => launch.remove(), 320);
}
setTimeout(endLaunch, LAUNCH_MAX);

async function boot() {
  if (await applyWaitingUpdate()) return;
  registerWorker();
  watchForUpdate();

  let db;
  try {
    db = await openDb();
  } catch (err) {
    // The update of the data failed: IndexedDB rolled it back, the old data and its backup copy
    // stay as they were, and the next open tries again (spec 2, 4.13). S483 in the middle; nothing else runs.
    console.error(err);
    screen = 'dataError';
    mount(root, el('section', { class: 'full full-center' }, el('p', { class: 'center-note' }, raw('S483'))));
    endLaunch();
    return;
  }
  requestPersistence();
  await touchOpen(db);
  await loadState(db);
  // Auto-close became off by default in 0.13.0 (spec 3.3, 5.10). It was on for everyone before,
  // set by the update and not chosen, so it is turned off once.
  if (state.settings && !state.settings.autoCloseOffDefault) {
    await saveSettings({ ...state.settings, finishAutoClose: false, autoCloseOffDefault: true });
  }
  // Animations (spec 3.3): the first open follows the iPhone's Reduce Motion, then only the setting.
  if (state.settings && !state.settings.animations) {
    await saveSettings({ ...state.settings, animations: firstMotion() });
  }
  applyMotion(state.settings && state.settings.animations);
  applyTheme(state.player.equipped && state.player.equipped.theme);

  // Validation metric (spec 4.12): one record per open.
  state.openedAt = Date.now();
  state.openMetricId = await put(db, 'metrics', { type: 'open', openedAt: state.openedAt, practiced: false }).catch(() => null);

  await dailyChecks();
  startEdgeBack();
  startReturnKey();

  if (!state.player.onboardingDone) {
    if (!isStandalone()) {
      screen = 'install';
      mount(root, renderInstall({ onContinue: () => app.welcome() }));
    } else {
      app.welcome();
    }
    endLaunch();
    return;
  }
  startApp();
  endLaunch();
}

/** After the update to data v8: the parts of the talents, then the bedtime (spec 4.13). */
function startApp() {
  if (needsDimensions()) {
    show({ name: 'dimensionPick' })();
    renderDimensionPick(root, startApp);
    return;
  }
  if (needsBedtime()) {
    show({ name: 'bedtime' })();
    renderBedtime(root, startApp);
    return;
  }
  app.home();
}

boot().catch((err) => {
  endLaunch();
  console.error(err);
});
