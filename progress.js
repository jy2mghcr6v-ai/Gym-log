// Statistics and per-exercise progress.
import { state, allExercises } from './store.js';
import { GROUPS } from './exercises.js';
import { history, records, compare, weekStart, addDays, inRange, totalVolume, setsPerGroup, sides, dayKey } from './calc.js';
import { $, esc, fmt, fmtDate, actions } from './ui.js';
import { barChart, lineChart } from './charts.js';
import { go } from './app.js';

let selected = null;
let metric = 'e1rm';
let range = 'week';

export const resetProgress = () => { selected = null; };

/** Exercises with history, including ones only present in restored workouts. */
function trained() {
  const names = new Map(allExercises().map((x) => [x.id, x]));
  const seen = new Map();
  for (const w of state.workouts) for (const e of w.exercises) if (!seen.has(e.exId)) seen.set(e.exId, names.get(e.exId) || { id: e.exId, name: e.name, group: e.group, timed: e.timed });
  return [...seen.values()].map((x) => ({ ...x, sessions: history(state.workouts, x.id) }))
    .filter((x) => x.sessions.length).sort((a, b) => a.name.localeCompare(b.name));
}

const recordText = (ex, r) => (ex.timed ? `${r.maxReps} s`
  : r.maxWeight ? `${fmt(r.maxWeight)} kg · 1RM ${r.e1rm ? fmt(r.e1rm) : '–'}` : `${r.maxReps} reps`);

function seg(act, current, options) {
  return `<div class="seg">${options.map(([v, t]) => `<button class="${v === current ? 'on' : ''}" data-act="${act}" data-v="${v}">${t}</button>`).join('')}</div>`;
}

function detail(ex) {
  const s = history(state.workouts, ex.id);
  if (!s.length) return '';
  const r = records(s);
  const last = s.at(-1);
  const change = s.length > 1 ? compare(last.stats, s.at(-2).stats) : null;
  const options = ex.timed ? [['maxReps', 'Seconds']]
    : r.maxWeight ? [['e1rm', 'Est. 1RM'], ['maxWeight', 'Weight'], ['volume', 'Volume'], ['maxReps', 'Reps']] : [['maxReps', 'Reps']];
  const m = options.some(([v]) => v === metric) ? metric : options[0][0];
  const setText = (e) => e.sets.filter((x) => x.done).map((x) => {
    const tag = x.type === 'warmup' ? 'W ' : x.type === 'drop' ? 'D ' : '';
    return tag + sides(x, e.unilateral).map((p, i) => `${e.unilateral ? (i ? 'R ' : 'L ') : ''}${e.timed ? `${p.reps}s` : `${fmt(p.weight)}×${p.reps}`}`).join(' / ');
  }).join(', ');
  return `<button class="ghost" data-act="back">‹ All statistics</button>
    <h1>${esc(ex.name)}</h1>
    <section class="card"><h3>Previous workout</h3><p class="muted">${fmtDate(last.workout.start)}</p><p>${esc(setText(last.entry))}</p>
      ${change ? `<span class="tag ${change.status}">${{ improved: '▲ Improved', same: '= Same', decreased: '▼ Decreased' }[change.status]} vs session before</span>` : ''}</section>
    <div class="stats">
      <div><strong>${ex.timed ? '–' : fmt(r.maxWeight)}</strong><span>highest weight (kg)</span></div>
      <div><strong>${ex.timed ? `${r.maxReps}s` : r.maxReps}</strong><span>${ex.timed ? 'longest set' : `best reps${r.maxRepsWeight ? ` at ${fmt(r.maxRepsWeight)} kg` : ''}`}</span></div>
      <div><strong>${r.e1rm ? fmt(r.e1rm) : '–'}</strong><span>estimated 1RM (kg)</span></div>
      <div><strong>${fmt(r.volume)}</strong><span>best session volume (kg)</span></div>
    </div>
    <section class="card"><h3>Progress over time</h3>${seg('metric', m, options)}
      ${lineChart(s.map((x) => ({ label: fmtDate(x.workout.start, { day: 'numeric', month: 'short' }), value: x.stats[m] })), `${ex.name} progress`)}</section>
    <section class="card"><h3>Volume per session</h3>
      ${[...s].reverse().map((x) => `<div class="row"><span>${fmtDate(x.workout.start, { day: 'numeric', month: 'short', year: 'numeric' })}<small>${esc(setText(x.entry))}</small></span><span class="num">${fmt(x.stats.volume)} kg</span></div>`).join('')}</section>`;
}

export function renderProgress() {
  const list = trained();
  const chosen = list.find((x) => x.id === selected);
  if (chosen) return detail(chosen);
  selected = null;

  const thisWeek = weekStart(new Date());
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const from = addDays(thisWeek, (i - 7) * 7);
    return { label: fmtDate(from, { day: 'numeric', month: 'numeric' }), items: inRange(state.workouts, from, addDays(from, 7)) };
  });
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => {
    const from = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    return { label: fmtDate(from, { month: 'short' }), items: inRange(state.workouts, from, new Date(from.getFullYear(), from.getMonth() + 1, 1)) };
  });
  const scope = range === 'week' ? weeks.at(-1).items : range === 'month' ? months.at(-1).items : state.workouts;
  const groups = setsPerGroup(scope, GROUPS);
  const most = Math.max(1, ...Object.values(groups));

  return `<h1>Progress</h1>
    <section class="card"><h3>Weekly volume (kg)</h3>${barChart(weeks.map((w) => ({ label: w.label, value: totalVolume(w.items) })), 'Weekly volume in kg')}</section>
    <section class="card"><h3>Monthly volume (kg)</h3>${barChart(months.map((m) => ({ label: m.label, value: totalVolume(m.items) })), 'Monthly volume in kg')}</section>
    <section class="card"><h3>Workouts per week</h3>${barChart(weeks.map((w) => ({ label: w.label, value: w.items.length })), 'Workouts per week')}</section>
    <section class="card"><h3>Sets per muscle group</h3>${seg('range', range, [['week', 'This week'], ['month', 'This month'], ['all', 'All time']])}
      ${GROUPS.map((g) => `<div class="meter"><span>${g}</span><i><i style="width:${(groups[g] / most) * 100}%"></i></i><b>${groups[g]}</b></div>`).join('')}</section>
    <section class="card"><h3>Exercises and personal records</h3>
      ${list.length ? list.map((x) => `<button class="row" data-act="exercise" data-id="${x.id}"><span>${esc(x.name)}<small>${x.sessions.length} session${x.sessions.length > 1 ? 's' : ''} · last ${fmtDate(x.sessions.at(-1).workout.start)}</small></span><span class="num">${recordText(x, records(x.sessions))} ›</span></button>`).join('')
        : '<p class="muted">Finish a workout to see your records.</p>'}</section>`;
}

const redraw = () => go('progress', { keepScroll: true });
actions.exercise = (el) => { selected = el.dataset.id; go('progress'); };
actions.back = () => { selected = null; go('progress'); };
actions.metric = (el) => { metric = el.dataset.v; redraw(); };
actions.range = (el) => { range = el.dataset.v; redraw(); };
