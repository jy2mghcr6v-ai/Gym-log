// Rest timer. Stores the end time, so it stays accurate after a reload or screen lock.
import { state, save } from './store.js';
import { $, actions, openSheet, closeSheet, toast } from './ui.js';
import { num } from './calc.js';

let audio;
/** iOS only allows sound after the context was started by a tap. */
export function unlockSound() {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch { /* no sound available */ }
}
function beep() {
  navigator.vibrate?.([200, 100, 200]);
  if (!audio) return;
  [0, 0.25, 0.5].forEach((t) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = 880;
    g.gain.value = 0.25;
    o.connect(g).connect(audio.destination);
    o.start(audio.currentTime + t);
    o.stop(audio.currentTime + t + 0.15);
  });
}

export function startRest(seconds) {
  unlockSound();
  state.timer = { end: Date.now() + seconds * 1000, total: seconds };
  save();
  tick();
}
export function stopRest() {
  state.timer = null;
  save();
  tick();
}

export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function tick() {
  const bar = $('#timer');
  if (!state.timer) { bar.hidden = true; return; }
  const left = Math.ceil((state.timer.end - Date.now()) / 1000);
  if (left <= 0) {
    state.timer = null;
    save();
    bar.hidden = true;
    if (left > -5) { beep(); toast('Rest is over'); }
    return;
  }
  bar.hidden = false;
  $('#timer-left').textContent = clock(left);
  $('#timer-fill').style.width = `${Math.min(100, (left / state.timer.total) * 100)}%`;
}

export function timerSheet() {
  openSheet('Rest timer', `<div class="grid3">
    ${[60, 90, 120].map((s) => `<button class="big" data-act="rest" data-s="${s}">${s}s</button>`).join('')}</div>
    <label>Custom (seconds)<input id="custom-rest" inputmode="numeric" placeholder="150"></label>
    <button class="primary" data-act="rest-custom">Start custom timer</button>`);
}
actions.rest = (el) => { startRest(Number(el.dataset.s)); closeSheet(); };
actions['rest-custom'] = () => {
  const s = Math.round(num($('#custom-rest').value));
  if (!s || s > 3600) return toast('Enter 1 to 3600 seconds');
  startRest(s);
  closeSheet();
};
actions['timer-sheet'] = timerSheet;
actions['timer-stop'] = stopRest;
actions['timer-add'] = () => {
  if (!state.timer) return;
  state.timer.end += 30000;
  state.timer.total += 30;
  save();
  tick();
};
