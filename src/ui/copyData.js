// Settings -> Copy data for review (spec 10): plain text to the clipboard. No network.
// Each section starts with its L70 name; then one line per week, named by the week's Sunday
// ("Nov 29: 3/4"); "—" when there is nothing; percentages rounded to whole numbers.

import { raw } from '../text.js';
import {
  addDays, dateKey, fromDateKey, hhmmFromMinutes, monthDay, sundayKey,
} from '../time.js';
import { fmtValue } from '../format.js';
import { getAll } from '../db.js';
import { state, talentById } from '../store.js';
import { recordAt, recordDate, DAY_KINDS } from '../model/records.js';
import { PRACTICE_DIMENSIONS, dimLabel } from '../model/dims.js';
import { copyText } from './widgets.js';
import { coachData } from './coach.js';

const NONE = '—';
const BR = String.fromCharCode(10);

const pct = (n, d) => (d ? `${Math.round((n / d) * 100)}%` : NONE);

async function loadMetrics() {
  try {
    return await getAll(state.db, 'metrics');
  } catch {
    return [];
  }
}

/** Sundays from the first open to now, newest first. */
function weeks(now) {
  const out = [];
  const first = sundayKey(new Date(state.player.firstOpenedAt || now.getTime()));
  for (let wk = sundayKey(now); wk >= first; wk = sundayKey(addDays(fromDateKey(wk), -7))) out.push(wk);
  return out;
}

const weekOfMs = (ms) => sundayKey(new Date(ms));
const weekOfRecord = (r) => sundayKey(fromDateKey(recordDate(r)));

function sections(metrics, now) {
  const L70 = raw('L70');
  const L69 = raw('L69');
  const wks = weeks(now);
  const per = (fn) => wks.map((wk) => [monthDay(fromDateKey(wk)), fn(wk)]);
  const recs = (wk) => state.sessions.filter((r) => weekOfRecord(r) === wk);
  const nameOf = (id) => (talentById(id) || {}).name || NONE;

  // Sleep nights (spec 10): on-time nights / recorded nights of the week; the Sunday change of the target.
  const sleepWeek = (wk) => {
    const nights = [...state.nights.values()].filter((n) => sundayKey(fromDateKey(n.night)) === wk);
    if (!nights.length) return NONE;
    const line = `${nights.filter((n) => n.onTime).length}/${nights.length}`;
    const change = (state.player.sleepTargetChanges || []).find((c) => c.date && sundayKey(fromDateKey(c.date)) === wk);
    return change ? `${line} · ${hhmmFromMinutes(change.old)} → ${hhmmFromMinutes(change.new)}` : line;
  };

  const talentDays = (wk) => {
    const seen = new Set();
    const n = {};
    for (const r of recs(wk)) {
      const t = talentById(r.talentId);
      if (!t || !t.dimension || !DAY_KINDS.includes(r.kind)) continue;
      const k = `${r.talentId}|${recordDate(r)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      n[t.dimension] = (n[t.dimension] || 0) + 1;
    }
    return PRACTICE_DIMENSIONS.map((d) => `${dimLabel(d)} ${n[d] || 0}`).join(' · ');
  };

  const challengeGroups = state.talents.map((t) => ({
    name: t.name,
    rows: [
      ...state.trials.filter((r) => r.talentId === t.id && r.value !== null && r.value !== undefined && r.value !== '')
        .map((r) => ({ at: r.at || 0, line: fmtValue(t, Number(r.value)) })),
      ...state.sessions.filter((r) => r.talentId === t.id && (r.kind === 'challenge' || r.kind === 'checkpoint'))
        .map((r) => ({
          at: recordAt(r),
          line: [r.kind === 'checkpoint' ? raw('L131') : (r.star ? 'S' : r.challengeRank), fmtValue(t, r.value), r.result ? raw(r.result === 'passed' ? 'L111' : 'L112') : null].filter(Boolean).join(' · '),
        })),
    ].sort((a, b) => a.at - b.at).map((x) => [monthDay(new Date(x.at)), x.line]),
  })).filter((g) => g.rows.length);

  return [
    { title: L70[0], rows: per(talentDays) },
    { title: L70[1], rows: per(sleepWeek) },
    {
      title: L70[2],
      rows: per((wk) => {
        // A Count talent's Done is not a pass (6.26): left out of the pass rate.
        const counts = new Set(state.talents.filter((t) => t.kind === 'count').map((t) => t.id));
        const p = recs(wk).filter((r) => r.kind === 'practice' && r.result && !counts.has(r.talentId));
        return pct(p.filter((r) => r.result === 'passed').length, p.length);
      }),
    },
    { title: L70[3], rows: per((wk) => pct(recs(wk).filter((r) => r.kind === 'quick').length, recs(wk).length)) },
    {
      title: L70[4],
      rows: per((wk) => {
        const r = recs(wk);
        return ['easy', 'right', 'hard'].map((f) => r.filter((x) => x.feel === f).length).join('/');
      }),
    },
    { title: L70[5], rows: metrics.filter((m) => m.type === 'addTalent').sort((a, b) => a.at - b.at).map((m) => [monthDay(new Date(m.at)), String(m.seconds)]) },
    { title: L70[6], rows: per((wk) => String(metrics.filter((m) => (m.type === 'focusEdit' || m.type === 'stepEdit') && weekOfMs(m.at) === wk).length)) },
    { title: L70[7], rows: per((wk) => String(metrics.filter((m) => m.type === 'open' && weekOfMs(m.openedAt) === wk && !m.practiced).length)) },
    {
      title: L70[8],
      rows: per((wk) => {
        const w = state.weeks.get(wk);
        return w && typeof w.wantedTo === 'number' ? String(w.wantedTo) : NONE;
      }),
    },
    {
      title: L70[9],
      rows: metrics.filter((m) => m.type === 'toggle').sort((a, b) => a.at - b.at)
        .map((m) => [monthDay(new Date(m.at)), `${L69[m.what === 'vault' ? 1 : 0]} ${m.on ? raw('L216') : raw('L83')[1]}`]),
    },
    { title: L70[10], groups: challengeGroups },
    {
      title: L70[11],
      rows: per((wk) => {
        const n = {};
        for (const r of recs(wk)) n[r.talentId] = (n[r.talentId] || 0) + 1;
        return Object.entries(n).map(([id, c]) => `${nameOf(id)} ${c}`).join(' · ') || NONE;
      }),
    },
    ...coachSections(now),
    {
      title: L70[15],
      groups: [
        {
          name: null, // stress scores of the weeks before data v8
          rows: ((state.legacy && state.legacy.anxiety) || []).map((a) => [monthDay(fromDateKey(a.weekStart)), String(a.score)]),
        },
        ...state.logbooks.map((b) => ({
          name: b.name,
          rows: (b.entries || []).slice().sort((x, y) => x.date.localeCompare(y.date))
            .map((e) => [monthDay(fromDateKey(e.date)), (e.values || []).filter(Boolean).join(' · ') || NONE]),
        })),
      ].filter((g) => g.rows.length),
    },
  ];
}

/**
 * Experiments and Findings (10): each experiment (talent, what changed, dates, measure before ->
 * after, result, Keep / Go back); the findings of now (code, talent, strength, both sides, count).
 */
function coachSections(now) {
  const nameOf = (id) => (talentById(id) || {}).name || NONE;
  const L249 = raw('L249');
  const L252 = raw('L252');
  const L253 = raw('L253');
  const L70 = raw('L70');
  const [expTitle, findTitle] = [L70[12], L70[13]];
  const pctOrNum = (key, v) => (v === null || v === undefined ? NONE : (key === 'K08' || key === 'K11' ? String(Math.round(v * 10) / 10) : `${Math.round(v * 100)}%`));
  const exps = ((state.player && state.player.experiments) || []).slice().sort((a, b) => (a.start < b.start ? -1 : 1)).map((e) => {
    const changes = (e.changes || []).map((c) => `${L249[c.label] || ''}: ${c.old} → ${c.new}`).join('; ') || e.short || NONE;
    const result = e.status === 'running' ? NONE : (e.endedEarly ? L252[2] : L252[e.verdict === 'helped' ? 0 : 1]);
    let choice = NONE;
    if (e.status === 'kept') choice = L253[0];
    if (e.status === 'reverted') choice = L253[1].replace('{old}', e.goBack || '');
    const dates = `${monthDay(fromDateKey(e.start))}–${monthDay(fromDateKey(e.end || e.plannedEnd))}`;
    return [dates, [nameOf(e.talentId), changes, `${e.measure} ${pctOrNum(e.measure, e.beforeValue)} → ${pctOrNum(e.measure, e.afterValue)}`, result, choice].join(' · ')];
  });
  const findings = coachData(now).findings.map((f) => [f.key, [
    f.talentId ? nameOf(f.talentId) : NONE,
    raw('L245')[f.strength === 'hint' ? 1 : 0],
    `${f.main ?? NONE} / ${f.compare ?? NONE}`,
    `${f.n} ${raw('L271')[0]}`,
  ].join(' · ')]);
  // Dares (10): When / I will / has a why, then each week's faced and not this time (deleted ones too).
  const log = (state.player && state.player.dareLog) || [];
  const dares = ((state.player && state.player.dares) || []).map((d) => {
    const weeks = new Map();
    for (const e of log.filter((x) => x.dareId === d.id)) {
      const wk = sundayKey(fromDateKey(e.date));
      const w = weeks.get(wk) || { faced: 0, not: 0 };
      if (e.result === 'faced') w.faced += 1;
      else w.not += 1;
      weeks.set(wk, w);
    }
    return {
      // "Why" (L279) at the end when the dare has one.
      name: [d.when, d.will, d.why ? raw('L279')[2] : null].filter(Boolean).join(' · '),
      rows: [...weeks.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))
        .map(([wk, w]) => [monthDay(fromDateKey(wk)), `${w.faced} / ${w.not}`]),
    };
  });
  return [{ title: expTitle, rows: exps }, { title: findTitle, rows: findings }, { title: L70[14], groups: dares }];
}

/** The whole review text (10.2). */
export async function reviewText() {
  const metrics = await loadMetrics();
  const lines = (rows) => (rows.length ? rows.map(([a, b]) => `${a}: ${b}`) : [NONE]);
  return sections(metrics, new Date()).map((b) => {
    if (!b.groups) return [b.title, ...lines(b.rows)].join(BR);
    return [b.title, ...(b.groups.length ? b.groups.flatMap((g) => [g.name, ...lines(g.rows)].filter((x) => x !== null)) : [NONE])].join(BR);
  }).join(BR + BR);
}

/** Copy everything (10.2). Returns true when it reached the clipboard. */
export async function copyData() {
  return copyText(await reviewText());
}

/**
 * Share data for review (10, L232): the same text as a .txt file through the iPhone's share sheet
 * (talent-rpg-review-{YYYY-MM-DD}.txt). Without file sharing: share the text; without any sharing:
 * copy it. Returns 'shared' | 'copied' | 'cancelled' | 'failed'.
 */
export async function shareData() {
  const body = await reviewText();
  const name = `talent-rpg-review-${dateKey(new Date())}.txt`;
  const share = navigator.share ? navigator.share.bind(navigator) : null;
  try {
    if (share && typeof File === 'function') {
      const file = new File([body], name, { type: 'text/plain' });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await share({ files: [file], title: name });
        return 'shared';
      }
    }
    if (share) {
      await share({ text: body, title: name });
      return 'shared';
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return 'cancelled';
  }
  return (await copyText(body)) ? 'copied' : 'failed';
}
