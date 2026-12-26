// Theme, rest timer, custom exercises, backup, restore and CSV export.
import { state, save, replace, makeBackup, readBackup } from './store.js';
import { toCSV, num, dayKey } from './calc.js';
import { $, esc, actions, inputs, confirmSheet, toast } from './ui.js';
import { stopEditing } from './workout.js';
import { render, applyTheme } from './app.js';

export function renderSettings() {
  const s = state.settings;
  return `<h1>Settings</h1>
    <section class="card"><h3>Appearance</h3><div class="seg">
      ${[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']].map(([v, t]) => `<button class="${s.theme === v ? 'on' : ''}" data-act="theme" data-v="${v}">${t}</button>`).join('')}</div></section>
    <section class="card"><h3>Rest timer</h3>
      <label class="switch"><input type="checkbox" data-input="autoRest" ${s.autoRest ? 'checked' : ''}> Start automatically after a set</label>
      <div class="seg">${[60, 90, 120].map((v) => `<button class="${s.rest === v ? 'on' : ''}" data-act="default-rest" data-v="${v}">${v}s</button>`).join('')}</div>
      <label>Custom duration (seconds)<input data-input="rest" inputmode="numeric" value="${s.rest}"></label></section>
    ${state.customExercises.length ? `<section class="card"><h3>Custom exercises</h3>${state.customExercises.map((x) => `<div class="row"><span>${esc(x.name)}<small>${x.group}</small></span><button class="ghost danger" data-act="delete-exercise" data-id="${x.id}">Delete</button></div>`).join('')}</section>` : ''}
    <section class="card"><h3>Your data</h3>
      <p class="muted">Saved only on this device. Back it up regularly.</p>
      <button class="big" data-act="backup">Back up (JSON)</button>
      <label class="button big">Restore from backup<input type="file" id="restore" accept=".json,application/json" data-input="restore" hidden></label>
      <button class="big" data-act="csv">Export history (CSV)</button></section>`;
}

/** iPhone: the share sheet ("Save to Files"). Elsewhere: a normal download. */
async function deliver(name, text, type) {
  const file = new File([text], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (err) { if (err.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

actions.backup = () => deliver(`gymlog-backup-${dayKey(new Date())}.json`, makeBackup(state), 'application/json');
actions.csv = () => {
  if (!state.workouts.length) return toast('No workouts to export yet');
  deliver(`gymlog-history-${dayKey(new Date())}.csv`, `\ufeff${toCSV(state.workouts)}`, 'text/csv');
};
inputs.restore = async (el) => {
  const file = el.files[0];
  el.value = '';
  if (!file) return;
  try {
    const next = readBackup(await file.text());
    confirmSheet('Restore backup', `Replace everything on this device with ${next.workouts.length} workout(s) from this file?`, 'Replace my data', () => {
      try {
        replace(next);
        stopEditing();
        applyTheme();
        render();
        toast('Backup restored');
      } catch (err) { toast(err.message); }
    });
  } catch (err) { toast(err.message); }
};

actions.theme = (el) => { state.settings.theme = el.dataset.v; save(); applyTheme(); render(); };
actions['default-rest'] = (el) => { state.settings.rest = Number(el.dataset.v); save(); render(); };
inputs.autoRest = (el) => { state.settings.autoRest = el.checked; save(); };
inputs.rest = (el) => {
  const v = Math.round(num(el.value));
  if (v >= 1 && v <= 3600) { state.settings.rest = v; save(); }
};
actions['delete-exercise'] = (el) => confirmSheet('Delete exercise', 'It will leave the exercise list. Past workouts keep it.', 'Delete', () => {
  state.customExercises = state.customExercises.filter((x) => x.id !== el.dataset.id);
  save();
  render();
});
