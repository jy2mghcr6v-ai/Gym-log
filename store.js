// Persistence, validation and backup format. All data stays on this device.
import { BUILT_IN, GROUPS } from './exercises.js';
import { num } from './calc.js';

const KEY = 'gymlog.v1';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const emptyState = () => ({
  version: 1,
  settings: { theme: 'system', rest: 90, autoRest: true },
  customExercises: [],
  workouts: [],
  active: null,
  plans: {},
  timer: null,
});

/* Validation: restored files and stored data are rebuilt field by field. */
const str = (v, max = 80) => String(v ?? '').slice(0, max);
const id = (v) => (/^[\w-]{1,80}$/.test(v) ? v : uid());
const iso = (v) => {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new Error('A workout has an invalid date.');
  return d.toISOString();
};
const list = (v) => {
  if (!Array.isArray(v)) throw new Error('The data is damaged or incomplete.');
  return v;
};
const value = (v) => (v === '' || v == null ? '' : num(v));
const group = (v) => (GROUPS.includes(v) ? v : GROUPS[0]);

const cleanSet = (s) => ({
  type: ['normal', 'warmup', 'drop'].includes(s.type) ? s.type : 'normal',
  weight: value(s.weight), reps: value(s.reps),
  weightR: value(s.weightR), repsR: value(s.repsR),
  done: s.done === true,
});
const cleanEntry = (e) => ({
  exId: id(e.exId), name: str(e.name) || 'Exercise', group: group(e.group),
  timed: e.timed === true, unilateral: e.unilateral === true,
  sets: list(e.sets).map(cleanSet),
});
const cleanWorkout = (w) => ({
  id: id(w.id), name: str(w.name) || 'Workout', start: iso(w.start),
  duration: Math.round(num(w.duration)),
  exercises: list(w.exercises).map(cleanEntry),
});

export function sanitize(data) {
  if (!data || typeof data !== 'object' || data.version !== 1) throw new Error('This is not a Gym Log backup.');
  const base = emptyState();
  const s = data.settings || {};
  const plans = {};
  for (const [k, v] of Object.entries(data.plans || {})) if (/^\d{4}-\d{2}-\d{2}$/.test(k)) plans[k] = str(v);
  return {
    version: 1,
    settings: {
      theme: ['system', 'light', 'dark'].includes(s.theme) ? s.theme : base.settings.theme,
      rest: Math.min(3600, Math.round(num(s.rest))) || base.settings.rest,
      autoRest: s.autoRest !== false,
    },
    customExercises: list(data.customExercises).map((e) => ({
      id: id(e.id), name: str(e.name) || 'Exercise', group: group(e.group),
      timed: e.timed === true, unilateral: e.unilateral === true,
    })),
    workouts: list(data.workouts).map(cleanWorkout),
    active: data.active ? cleanWorkout(data.active) : null,
    plans,
    timer: data.timer && num(data.timer.end) ? { end: Number(data.timer.end), total: num(data.timer.total) } : null,
  };
}

export function makeBackup(state) {
  return JSON.stringify({ app: 'gymlog', exportedAt: new Date().toISOString(), data: { ...state, timer: null } }, null, 2);
}

export function readBackup(text) {
  let json;
  try { json = JSON.parse(text); } catch { throw new Error('This file is not valid JSON.'); }
  if (!json || json.app !== 'gymlog') throw new Error('This is not a Gym Log backup.');
  return sanitize(json.data);
}

export let state = emptyState();
export let loadError = null;

export function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    state = raw ? sanitize(JSON.parse(raw)) : emptyState();
  } catch (err) {
    // Never overwrite data we could not read: keep a copy aside first.
    loadError = err.message;
    state = emptyState();
    try { if (raw) localStorage.setItem(`${KEY}.damaged.${Date.now()}`, raw); } catch { /* storage unavailable */ }
  }
  return state;
}

/** Synchronous, so a change is on disk before the app can be closed. */
export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    dispatchEvent(new CustomEvent('save-failed'));
    return false;
  }
}

export function replace(next) {
  const old = state;
  state = next;
  if (!save()) { state = old; throw new Error('Not enough storage to restore this backup.'); }
}

export const allExercises = () => [...BUILT_IN, ...state.customExercises];
