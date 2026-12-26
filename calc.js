// Pure calculations (no DOM, no storage) so they can be tested directly.

/** Accepts "62,5" or "62.5"; anything invalid or negative becomes 0. */
export function num(v) {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 100000) : 0;
}

const round = (n) => Math.round(n * 100) / 100;

/** The performed sides of a set: one normally, two for unilateral work. */
export function sides(set, unilateral) {
  const left = { weight: num(set.weight), reps: num(set.reps) };
  return unilateral ? [left, { weight: num(set.weightR), reps: num(set.repsR) }] : [left];
}

/** Completed, non warm-up sets (drop sets count). */
export const workingSets = (entry) => entry.sets.filter((s) => s.done && s.type !== 'warmup');

export function setVolume(set, entry) {
  if (entry.timed) return 0; // the reps column holds seconds
  return sides(set, entry.unilateral).reduce((t, p) => t + p.weight * p.reps, 0);
}

export const entryVolume = (entry) => round(workingSets(entry).reduce((t, s) => t + setVolume(s, entry), 0));
export const workoutVolume = (w) => round(w.exercises.reduce((t, e) => t + entryVolume(e), 0));

/** Epley estimate. Sets above 15 reps are too unreliable to use. */
export function e1rm(weight, reps) {
  if (!weight || !reps || reps > 15) return 0;
  return round(reps === 1 ? weight : weight * (1 + reps / 30));
}

/** Summary of one exercise in one session. */
export function summarize(entry) {
  const r = { volume: entryVolume(entry), sets: 0, maxWeight: 0, maxReps: 0, maxRepsWeight: 0, e1rm: 0, totalReps: 0 };
  for (const set of workingSets(entry)) {
    r.sets += 1;
    for (const p of sides(set, entry.unilateral)) {
      if (!p.reps) continue;
      r.totalReps += p.reps;
      if (!entry.timed) {
        r.maxWeight = Math.max(r.maxWeight, p.weight);
        r.e1rm = Math.max(r.e1rm, e1rm(p.weight, p.reps));
      }
      if (p.reps > r.maxReps || (p.reps === r.maxReps && p.weight > r.maxRepsWeight)) {
        r.maxReps = p.reps;
        r.maxRepsWeight = p.weight;
      }
    }
  }
  return r;
}

/**
 * Current vs previous session. Volume decides, then estimated 1RM.
 * Timed and pure bodyweight work has no volume, so total seconds/reps decide.
 */
export function compare(current, previous) {
  if (!previous || !previous.sets || !current.sets) return null;
  const metric = current.volume || previous.volume ? 'volume' : 'totalReps';
  let diff = current[metric] - previous[metric];
  if (Math.abs(diff) < 0.01) diff = current.e1rm - previous.e1rm;
  if (Math.abs(diff) < 0.01) return { status: 'same', metric, delta: 0 };
  return { status: diff > 0 ? 'improved' : 'decreased', metric, delta: round(current[metric] - previous[metric]) };
}

/** Every finished session containing the exercise, oldest first. */
export function history(workouts, exId, { before, excludeId } = {}) {
  const out = [];
  for (const w of workouts) {
    if (w.id === excludeId || (before && w.start >= before)) continue;
    const entries = w.exercises.filter((e) => e.exId === exId && workingSets(e).length);
    if (!entries.length) continue;
    // The same exercise added twice in a workout counts as one session.
    const merged = { ...entries[0], sets: entries.flatMap((e) => e.sets) };
    const parts = entries.map(summarize);
    const stats = summarize(merged);
    stats.volume = round(parts.reduce((t, p) => t + p.volume, 0));
    out.push({ workout: w, entry: merged, stats });
  }
  return out.sort((a, b) => a.workout.start.localeCompare(b.workout.start));
}

export function records(sessions) {
  const best = { maxWeight: 0, e1rm: 0, volume: 0, maxReps: 0, maxRepsWeight: 0 };
  for (const { stats } of sessions) {
    for (const k of ['maxWeight', 'e1rm', 'volume']) best[k] = Math.max(best[k], stats[k]);
    if (stats.maxReps > best.maxReps || (stats.maxReps === best.maxReps && stats.maxRepsWeight > best.maxRepsWeight)) {
      best.maxReps = stats.maxReps;
      best.maxRepsWeight = stats.maxRepsWeight;
    }
  }
  return best;
}

/* ---------- dates (always the device's local calendar) ---------- */
export const dayKey = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
/** Monday 00:00 of the week containing d. */
export function weekStart(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const inRange = (workouts, from, to) => workouts.filter((w) => {
  const t = new Date(w.start);
  return t >= from && t < to;
});
export const totalVolume = (workouts) => round(workouts.reduce((t, w) => t + workoutVolume(w), 0));

export function setsPerGroup(workouts, groups) {
  const out = Object.fromEntries(groups.map((g) => [g, 0]));
  for (const w of workouts) for (const e of w.exercises) if (e.group in out) out[e.group] += workingSets(e).length;
  return out;
}
export const musclesOf = (w) => [...new Set(w.exercises.filter((e) => e.sets.some((s) => s.done)).map((e) => e.group))];

/* ---------- CSV ---------- */
function cell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCSV(workouts) {
  const rows = [['date', 'start_time', 'workout', 'duration_min', 'exercise', 'muscle_group', 'set', 'set_type', 'side', 'weight_kg', 'reps', 'seconds', 'completed', 'volume_kg']];
  for (const w of [...workouts].sort((a, b) => a.start.localeCompare(b.start))) {
    const time = new Date(w.start).toTimeString().slice(0, 5);
    for (const e of w.exercises) {
      e.sets.forEach((s, i) => {
        sides(s, e.unilateral).forEach((p, side) => {
          const counts = s.done && s.type !== 'warmup' && !e.timed;
          rows.push([dayKey(w.start), time, w.name, w.duration, e.name, e.group, i + 1,
            s.type === 'normal' ? 'working' : s.type, e.unilateral ? (side ? 'right' : 'left') : '',
            e.timed ? '' : p.weight, e.timed ? '' : p.reps, e.timed ? p.reps : '',
            s.done ? 'yes' : 'no', counts ? round(p.weight * p.reps) : 0]);
        });
      });
    }
  }
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}
