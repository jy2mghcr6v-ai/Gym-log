// Home dashboard.
import { state } from './store.js';
import { weekStart, addDays, inRange, totalVolume, workoutVolume, musclesOf, dayKey } from './calc.js';
import { esc, fmt, fmtDate, fmtTime, actions } from './ui.js';
import { startWorkout } from './workout.js';
import { showWorkout } from './calendar.js';

export function renderHome() {
  const from = weekStart(new Date());
  const week = inRange(state.workouts, from, addDays(from, 7));
  const last = [...state.workouts].sort((a, b) => b.start.localeCompare(a.start))[0];
  const plan = state.plans[dayKey(new Date())];
  const a = state.active;
  return `<h1>Gym Log</h1>
  <p class="muted">${fmtDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
  <div class="stats">
    <div><strong id="home-count">${week.length}</strong><span>workouts this week</span></div>
    <div><strong id="home-volume">${fmt(totalVolume(week))}</strong><span>kg this week</span></div>
  </div>
  <section class="card">
    <h3>Current workout</h3>
    <p id="home-status">${a ? `<b>${esc(a.name)}</b> in progress since ${fmtTime(a.start)}` : 'No workout in progress'}</p>
    ${!a && plan ? `<p>Planned today: <b>${esc(plan)}</b></p>` : ''}
  </section>
  <button class="primary huge" data-act="start">${a ? 'Resume Workout' : 'Start Workout'}</button>
  <section class="card">
    <h3>Last workout</h3>
    ${last ? `<button class="row" data-act="show-workout" data-id="${last.id}">
      <span><b>${esc(last.name)}</b><small>${fmtDate(last.start)} · ${last.duration} min · ${esc(musclesOf(last).join(', '))}</small></span>
      <span class="num">${fmt(workoutVolume(last))} kg</span></button>` : '<p class="muted">Your first workout will appear here.</p>'}
  </section>`;
}
actions.start = () => startWorkout();
actions['show-workout'] = (el) => showWorkout(el.dataset.id);
