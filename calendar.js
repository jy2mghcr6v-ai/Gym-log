// Calendar of real training days, rest days and optional plans.
import { state, save } from './store.js';
import { dayKey, weekStart, addDays, inRange, workoutVolume, musclesOf } from './calc.js';
import { $, esc, fmt, fmtDate, fmtTime, actions, openSheet, closeSheet, confirmSheet, toast } from './ui.js';
import { editWorkout, startWorkout } from './workout.js';
import { render } from './app.js';

let month = new Date();
const onDay = (key) => state.workouts.filter((w) => dayKey(w.start) === key);

export function renderCalendar() {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const today = dayKey(new Date());
  // Days before the first ever workout are not labelled as rest days.
  const firstEver = state.workouts.map((w) => dayKey(w.start)).sort()[0];
  let rows = '', trained = 0, rest = 0;
  for (let week = weekStart(first); week < new Date(first.getFullYear(), first.getMonth() + 1, 1); week = addDays(week, 7)) {
    for (let i = 0; i < 7; i++) {
      const d = addDays(week, i);
      if (d.getMonth() !== first.getMonth()) { rows += '<span></span>'; continue; }
      const key = dayKey(d);
      const count = onDay(key).length;
      const isRest = !count && firstEver && key >= firstEver && key < today;
      const plan = state.plans[key] && key >= today;
      if (count) trained++;
      if (isRest) rest++;
      const what = count ? 'training day' : isRest ? 'rest day' : plan ? 'planned' : '';
      rows += `<button class="day ${count ? 'trained' : ''} ${isRest ? 'rest' : ''} ${plan ? 'planned' : ''} ${key === today ? 'today' : ''}" data-act="day" data-day="${key}" aria-label="${fmtDate(d)} ${what}">${d.getDate()}</button>`;
    }
    rows += `<b class="count" title="Workouts this week">${inRange(state.workouts, week, addDays(week, 7)).length}</b>`;
  }
  const inMonth = inRange(state.workouts, first, new Date(first.getFullYear(), first.getMonth() + 1, 1)).sort((a, b) => b.start.localeCompare(a.start));
  return `<h1>Calendar</h1>
    <div class="titlebar"><button data-act="month" data-v="-1" aria-label="Previous month">‹</button>
      <h2>${fmtDate(first, { month: 'long', year: 'numeric' })}</h2>
      <button data-act="month" data-v="1" aria-label="Next month">›</button></div>
    <div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<span>${d}</span>`).join('')}<span>#</span>${rows}</div>
    <p class="legend"><i class="trained"></i>Trained (${trained}) <i class="rest"></i>Rest (${rest}) <i class="planned"></i>Planned</p>
    <section class="card"><h3>Workouts</h3>
      ${inMonth.length ? inMonth.map((w) => `<button class="row" data-act="show-workout" data-id="${w.id}"><span>${esc(w.name)}<small>${fmtDate(w.start)} · ${fmtTime(w.start)} · ${w.duration} min<br>${esc(musclesOf(w).join(', '))}</small></span><span class="num">${fmt(workoutVolume(w))} kg</span></button>`).join('')
        : '<p class="muted">No workouts this month.</p>'}</section>`;
}

export function showWorkout(id) {
  const w = state.workouts.find((x) => x.id === id);
  if (!w) return;
  openSheet(w.name, `<p class="muted">${fmtDate(w.start)} · ${fmtTime(w.start)} · ${w.duration} min<br>${esc(musclesOf(w).join(', '))} · ${fmt(workoutVolume(w))} kg</p>
    ${w.exercises.map((e) => `<div class="row"><span>${esc(e.name)}</span><span class="num">${e.sets.length} set${e.sets.length > 1 ? 's' : ''}</span></div>`).join('')}
    <button class="big" data-act="edit-workout" data-id="${w.id}">Edit workout</button>
    <button class="big danger" data-act="delete-workout" data-id="${w.id}">Delete workout</button>`);
}

actions.month = (el) => { month = new Date(month.getFullYear(), month.getMonth() + Number(el.dataset.v), 1); render(); };
actions.day = (el) => {
  const key = el.dataset.day;
  const today = dayKey(new Date());
  const done = onDay(key);
  const title = fmtDate(`${key}T12:00`);
  if (key < today || done.length) {
    if (done.length === 1) return showWorkout(done[0].id);
    return openSheet(title, done.length
      ? done.map((w) => `<button class="row" data-act="show-workout" data-id="${w.id}"><span>${esc(w.name)}</span><span>${fmtTime(w.start)}</span></button>`).join('')
      : '<p>No workout recorded.</p>');
  }
  openSheet(title, `<label>Planned workout<input id="plan-name" maxlength="80" placeholder="e.g. Upper body" value="${esc(state.plans[key] || '')}"></label>
    <button class="primary" data-act="save-plan" data-day="${key}">Save plan</button>
    ${state.plans[key] ? `<button class="big danger" data-act="remove-plan" data-day="${key}">Remove plan</button>` : ''}
    ${key === today ? '<button class="big" data-act="start-today">Start workout now</button>' : ''}`);
};
actions['save-plan'] = (el) => {
  const name = $('#plan-name').value.trim();
  if (!name) return toast('Name the workout');
  state.plans[el.dataset.day] = name;
  save();
  closeSheet();
  render();
};
actions['remove-plan'] = (el) => { delete state.plans[el.dataset.day]; save(); closeSheet(); render(); };
actions['start-today'] = () => { closeSheet(); startWorkout(); };
actions['edit-workout'] = (el) => { closeSheet(); editWorkout(el.dataset.id); };
actions['delete-workout'] = (el) => confirmSheet('Delete workout', 'This workout will be permanently removed.', 'Delete', () => {
  state.workouts = state.workouts.filter((w) => w.id !== el.dataset.id);
  save();
  render();
});
