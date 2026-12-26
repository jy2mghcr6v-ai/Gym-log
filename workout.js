// Workout logging: the screen used during a session, and for editing saved ones.
import { state, save, uid, allExercises } from './store.js';
import { GROUPS } from './exercises.js';
import { num, history, summarize, compare, entryVolume, workoutVolume, workingSets, dayKey } from './calc.js';
import { $, esc, fmt, fmtDate, actions, inputs, openSheet, closeSheet, confirmSheet, toast } from './ui.js';
import { startRest, stopRest, unlockSound } from './timer.js';
import { go, render } from './app.js';

let editingId = null; // a saved workout being corrected, otherwise the active one

export const current = () => (editingId ? state.workouts.find((w) => w.id === editingId) : state.active);
export const stopEditing = () => { editingId = null; };
export function editWorkout(id) { editingId = id; go('workout'); }

export function startWorkout() {
  editingId = null;
  if (!state.active) {
    const today = dayKey(new Date());
    state.active = { id: uid(), name: state.plans[today] || 'Workout', start: new Date().toISOString(), duration: 0, exercises: [] };
    save();
  }
  go('workout');
}

const blank = (type = 'normal') => ({ type, weight: '', reps: '', weightR: '', repsR: '', done: false });

/** New exercises start with last session's sets filled in, unticked. */
function newEntry(ex, w) {
  const prev = history(state.workouts, ex.id, { before: w.start, excludeId: w.id }).at(-1);
  const unilateral = prev ? prev.entry.unilateral : ex.unilateral;
  const sets = prev ? prev.entry.sets.map((s) => ({ ...s, done: false })) : [blank(), blank(), blank()];
  return { exId: ex.id, name: ex.name, group: ex.group, timed: ex.timed, unilateral, sets };
}

/** The k-th warm-up/working/drop set is matched with the k-th of the same type last time. */
function previousSet(prev, entry, index) {
  if (!prev) return null;
  const type = entry.sets[index].type;
  const k = entry.sets.slice(0, index).filter((s) => s.type === type).length;
  return prev.entry.sets.filter((s) => s.type === type && s.done)[k] || null;
}

const previousOf = (w, entry) => history(state.workouts, entry.exId, { before: w.start, excludeId: w.id }).at(-1);

export function verdict(w, entry) {
  const prev = previousOf(w, entry);
  if (!prev) return '<span class="tag">First time</span>';
  const now = summarize(entry);
  const unit = entry.timed ? 's' : (now.volume || prev.stats.volume ? 'kg' : 'reps');
  const unfinished = !now.sets || entry.sets.some((s) => !s.done && s.type !== 'warmup');
  const result = compare(now, prev.stats);
  // While sets remain, only announce an improvement; "decreased" would be premature.
  if (unfinished && result?.status !== 'improved') {
    const metric = unit === 'kg' ? 'volume' : 'totalReps';
    return `<span class="tag">Last time ${fmt(prev.stats[metric])} ${unit}</span>`;
  }
  const icon = { improved: '▲ Improved', same: '= Same', decreased: '▼ Decreased' }[result.status];
  const delta = result.delta ? ` ${result.delta > 0 ? '+' : ''}${fmt(result.delta)} ${unit}` : '';
  return `<span class="tag ${result.status}">${icon}${delta}</span>`;
}

function prevText(set, entry) {
  if (!set) return '–';
  const one = (w, r) => (entry.timed ? `${num(w) ? `${fmt(num(w))}kg ` : ''}${num(r)}s` : `${fmt(num(w))}×${num(r)}`);
  return entry.unilateral
    ? `L ${one(set.weight, set.reps)}<br>R ${one(set.weightR, set.repsR)}`
    : one(set.weight, set.reps);
}

function field(e, s, set, key, label) {
  const reps = key.startsWith('reps');
  const v = set[key] === '' ? '' : String(set[key]);
  return `<input inputmode="${reps ? 'numeric' : 'decimal'}" data-input="set" data-e="${e}" data-s="${s}" data-k="${key}"
    value="${esc(v)}" placeholder="0" aria-label="${label}, set ${s + 1}" autocomplete="off">`;
}

function setRow(w, entry, e, s, label, prev) {
  const set = entry.sets[s];
  const repLabel = entry.timed ? 'Seconds' : 'Reps';
  return `<div class="set ${set.type} ${set.done ? 'done' : ''}">
    <button class="set-no" data-act="set-menu" data-e="${e}" data-s="${s}" aria-label="Set ${s + 1} options">${label}</button>
    <span class="prev">${prevText(previousSet(prev, entry, s), entry)}</span>
    <div class="vals">
      <div>${entry.unilateral ? '<em>L</em>' : ''}${field(e, s, set, 'weight', 'Weight in kg')}${field(e, s, set, 'reps', repLabel)}</div>
      ${entry.unilateral ? `<div><em>R</em>${field(e, s, set, 'weightR', 'Right weight in kg')}${field(e, s, set, 'repsR', `Right ${repLabel.toLowerCase()}`)}</div>` : ''}
    </div>
    <button class="check" data-act="toggle" data-e="${e}" data-s="${s}" aria-pressed="${set.done}" aria-label="Complete set ${s + 1}">✓</button>
  </div>`;
}

function exerciseCard(w, entry, e) {
  const prev = previousOf(w, entry);
  let working = 0;
  const rows = entry.sets.map((set, s) => {
    const label = set.type === 'warmup' ? 'W' : set.type === 'drop' ? 'D' : String(++working);
    return setRow(w, entry, e, s, label, prev);
  }).join('');
  return `<section class="card exercise">
    <header><div><h3>${esc(entry.name)}</h3><small>${esc(entry.group)}${prev ? ` · last ${fmtDate(prev.workout.start)}` : ''}</small></div>
      <button class="ghost" data-act="remove-exercise" data-e="${e}" aria-label="Remove ${esc(entry.name)}">Remove</button></header>
    <label class="switch"><input type="checkbox" data-input="unilateral" data-e="${e}" ${entry.unilateral ? 'checked' : ''}> One side at a time (L / R)</label>
    <div class="set head"><span>Set</span><span>Previous</span><div class="vals"><div>${entry.unilateral ? '<em></em>' : ''}<span>kg</span><span>${entry.timed ? 'Sec' : 'Reps'}</span></div></div><span>Done</span></div>
    ${rows}
    <div class="grid3">
      <button data-act="add-set" data-e="${e}" data-type="normal">+ Set</button>
      <button data-act="add-set" data-e="${e}" data-type="warmup">+ Warm-up</button>
      <button data-act="add-set" data-e="${e}" data-type="drop">+ Drop set</button>
    </div>
    <footer><span>Volume <b id="vol-${e}">${fmt(entryVolume(entry))}</b> kg</span><span id="cmp-${e}">${verdict(w, entry)}</span></footer>
  </section>`;
}

export function renderWorkout() {
  const w = current();
  if (!w) {
    editingId = null;
    return `<h1>Workout</h1><p class="muted">No workout in progress.</p><button class="primary huge" data-act="start">Start Workout</button>`;
  }
  const d = new Date(w.start);
  return `<div class="titlebar"><h1>${editingId ? 'Edit workout' : 'Workout'}</h1>
      <button class="ghost" data-act="timer-sheet">Rest timer</button></div>
    <label>Workout name<input data-input="name" value="${esc(w.name)}" maxlength="80"></label>
    <div class="grid2">
      <label>Date<input type="date" data-input="date" value="${dayKey(d)}"></label>
      <label>Start time<input type="time" data-input="time" value="${d.toTimeString().slice(0, 5)}"></label>
    </div>
    ${editingId ? `<label>Duration (minutes)<input data-input="duration" inputmode="numeric" value="${w.duration}"></label>` : ''}
    <p class="total">Total volume <b id="total">${fmt(workoutVolume(w))}</b> kg</p>
    ${w.exercises.map((entry, e) => exerciseCard(w, entry, e)).join('')}
    <button class="big" data-act="picker">+ Add exercise</button>
    ${editingId
      ? '<button class="primary huge" data-act="done-editing">Done</button>'
      : '<button class="primary huge" data-act="finish">Finish Workout</button><button class="ghost danger" data-act="discard">Discard workout</button>'}`;
}

/** Updates totals without re-rendering, so the keyboard stays open. */
function refreshTotals(e) {
  const w = current();
  $(`#vol-${e}`).textContent = fmt(entryVolume(w.exercises[e]));
  $('#total').textContent = fmt(workoutVolume(w));
  $(`#cmp-${e}`).innerHTML = verdict(w, w.exercises[e]);
}

inputs.set = (el) => {
  const { e, s, k } = el.dataset;
  const set = current().exercises[e].sets[s];
  set[k] = el.value.trim() === '' ? '' : num(el.value);
  save();
  refreshTotals(Number(e));
};
inputs.name = (el) => { current().name = el.value || 'Workout'; save(); };
inputs.duration = (el) => { current().duration = Math.round(num(el.value)); save(); };
function setStart(date, time) {
  const d = new Date(`${date}T${time}`);
  if (Number.isNaN(d.getTime())) return;
  current().start = d.toISOString();
  save();
}
inputs.date = (el) => { if (el.value) setStart(el.value, new Date(current().start).toTimeString().slice(0, 5)); };
inputs.time = (el) => { if (el.value) setStart(dayKey(current().start), el.value); };
inputs.unilateral = (el) => {
  const entry = current().exercises[el.dataset.e];
  entry.unilateral = el.checked;
  if (el.checked) {
    for (const s of entry.sets) {
      if (s.weightR === '') s.weightR = s.weight;
      if (s.repsR === '') s.repsR = s.reps;
    }
  }
  save();
  render();
};

actions.toggle = (el) => {
  unlockSound();
  const entry = current().exercises[el.dataset.e];
  const set = entry.sets[el.dataset.s];
  if (!set.done && (!num(set.reps) || (entry.unilateral && !num(set.repsR)))) {
    return toast(`Enter ${entry.timed ? 'seconds' : 'reps'} first`);
  }
  set.done = !set.done;
  save();
  if (set.done && !editingId && state.settings.autoRest) startRest(state.settings.rest);
  render();
};

actions['add-set'] = (el) => {
  const entry = current().exercises[el.dataset.e];
  const type = el.dataset.type;
  if (type === 'warmup') {
    const i = entry.sets.findIndex((s) => s.type !== 'warmup');
    entry.sets.splice(i < 0 ? entry.sets.length : i, 0, blank('warmup'));
  } else {
    const last = entry.sets.filter((s) => s.type !== 'warmup').at(-1);
    // A normal set repeats the last one; a drop set waits for its lower weight.
    entry.sets.push(type === 'normal' && last ? { ...last, type, done: false } : blank(type));
  }
  save();
  render();
};

actions['set-menu'] = (el) => {
  const { e, s } = el.dataset;
  const set = current().exercises[e].sets[s];
  const option = (type, text) => `<button class="big ${set.type === type ? 'on' : ''}" data-act="set-type" data-e="${e}" data-s="${s}" data-type="${type}">${text}</button>`;
  openSheet(`Set ${Number(s) + 1}`, `${option('normal', 'Working set')}${option('warmup', 'Warm-up set')}${option('drop', 'Drop set')}
    <button class="big danger" data-act="remove-set" data-e="${e}" data-s="${s}">Remove set</button>`);
};
actions['set-type'] = (el) => {
  current().exercises[el.dataset.e].sets[el.dataset.s].type = el.dataset.type;
  save();
  closeSheet();
  render();
};
actions['remove-set'] = (el) => {
  current().exercises[el.dataset.e].sets.splice(Number(el.dataset.s), 1);
  save();
  closeSheet();
  render();
};
actions['remove-exercise'] = (el) => {
  const i = Number(el.dataset.e);
  confirmSheet('Remove exercise', `Remove ${current().exercises[i].name} and its sets from this workout?`, 'Remove', () => {
    current().exercises.splice(i, 1);
    save();
    render();
  });
};

/* ---------- exercise picker and custom exercises ---------- */
function pickerList(query) {
  const q = query.trim().toLowerCase();
  const found = allExercises().filter((x) => x.name.toLowerCase().includes(q));
  return GROUPS.map((g) => {
    const items = found.filter((x) => x.group === g);
    return items.length ? `<h3>${g}</h3>${items.map((x) => `<button class="row" data-act="pick" data-id="${x.id}"><span>${esc(x.name)}</span><span>+</span></button>`).join('')}` : '';
  }).join('') || '<p class="muted">No match. Add it as a custom exercise.</p>';
}
actions.picker = () => openSheet('Add exercise', `<input data-input="search" placeholder="Search" aria-label="Search exercises">
  <button class="big" data-act="custom">+ Custom exercise</button><div id="picker">${pickerList('')}</div>`);
inputs.search = (el) => { $('#picker').innerHTML = pickerList(el.value); };

function add(ex) {
  const w = current();
  w.exercises.push(newEntry(ex, w));
  save();
  closeSheet();
  render();
  document.querySelectorAll('.exercise')[w.exercises.length - 1]?.scrollIntoView();
}
actions.pick = (el) => add(allExercises().find((x) => x.id === el.dataset.id));

actions.custom = () => openSheet('Custom exercise', `<label>Name<input id="c-name" maxlength="80"></label>
  <label>Muscle group<select id="c-group">${GROUPS.map((g) => `<option>${g}</option>`).join('')}</select></label>
  <label class="switch"><input type="checkbox" id="c-uni"> One side at a time</label>
  <label class="switch"><input type="checkbox" id="c-timed"> Timed (seconds instead of reps)</label>
  <button class="primary" data-act="save-custom">Save and add</button>`);
actions['save-custom'] = () => {
  const name = $('#c-name').value.trim();
  if (!name) return toast('Enter a name');
  if (allExercises().some((x) => x.name.toLowerCase() === name.toLowerCase())) return toast('That exercise already exists');
  const ex = { id: `c-${uid()}`, name, group: $('#c-group').value, unilateral: $('#c-uni').checked, timed: $('#c-timed').checked };
  state.customExercises.push(ex);
  add(ex);
};

/* ---------- finish / discard ---------- */
actions.finish = () => {
  const w = state.active;
  const done = w.exercises.flatMap((e) => e.sets).filter((s) => s.done).length;
  if (!done) return toast('Tick at least one set, or discard the workout');
  const left = w.exercises.flatMap((e) => e.sets).length - done;
  const complete = () => {
    const saved = {
      ...w,
      duration: Math.max(1, Math.round((Date.now() - new Date(w.start)) / 60000)),
      exercises: w.exercises.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })).filter((e) => e.sets.length),
    };
    // A start time set in the past would otherwise produce an absurd duration.
    if (saved.duration > 360) saved.duration = 60;
    delete state.plans[dayKey(saved.start)];
    state.workouts.push(saved);
    state.active = null;
    stopRest();
    save();
    go('home');
    openSheet('Workout saved', `<p><b>${fmt(workoutVolume(saved))} kg</b> in ${saved.duration} min</p>
      ${saved.exercises.filter((e) => workingSets(e).length).map((e) => `<div class="row"><span>${esc(e.name)}</span>${verdict(saved, e)}</div>`).join('')}`);
  };
  if (left) confirmSheet('Finish workout', `${left} unticked set${left > 1 ? 's' : ''} will not be saved.`, 'Finish', complete);
  else complete();
};
actions.discard = () => confirmSheet('Discard workout', 'Everything logged in this workout will be deleted.', 'Discard', () => {
  state.active = null;
  stopRest();
  save();
  go('home');
});
actions['done-editing'] = () => { editingId = null; go('calendar'); };
