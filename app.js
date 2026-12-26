// Entry point: navigation, events, theme, offline support.
import { state, load, loadError } from './store.js';
import { $, actions, inputs, closeSheet, toast } from './ui.js';
import { tick } from './timer.js';
import { renderHome } from './home.js';
import { renderWorkout, stopEditing } from './workout.js';
import { renderProgress, resetProgress } from './progress.js';
import { renderCalendar } from './calendar.js';
import { renderSettings } from './settings.js';

const screens = { home: renderHome, workout: renderWorkout, progress: renderProgress, calendar: renderCalendar, settings: renderSettings };
let tab = 'home';

export function render() {
  $('#view').innerHTML = screens[tab]();
  for (const b of document.querySelectorAll('nav button')) b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false');
}
export function go(next, { keepScroll = false } = {}) {
  tab = next;
  try { sessionStorage.setItem('tab', tab); } catch { /* optional */ }
  render();
  if (!keepScroll) scrollTo(0, 0);
}

export function applyTheme() {
  const t = state.settings.theme;
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name="theme-color"]').content = dark ? '#101214' : '#f4f5f6';
}

document.addEventListener('click', (ev) => {
  if (ev.target.id === 'sheet') return closeSheet();
  const nav = ev.target.closest('[data-tab]');
  if (nav) {
    closeSheet();
    stopEditing();
    resetProgress();
    return go(nav.dataset.tab);
  }
  const el = ev.target.closest('[data-act]');
  if (el) actions[el.dataset.act]?.(el);
});

const onInput = (ev) => {
  const el = ev.target;
  if (!el.dataset.input) return;
  // Pickers, checkboxes and files report on "change"; text fields on "input".
  const usesChange = ['checkbox', 'file', 'date', 'time'].includes(el.type);
  if ((ev.type === 'change') === usesChange) inputs[el.dataset.input]?.(el);
};
document.addEventListener('input', onInput);
document.addEventListener('change', onInput);
// Tapping a number selects it, so typing replaces it.
document.addEventListener('focusin', (ev) => { if (ev.target.dataset.input === 'set') ev.target.select(); });

addEventListener('save-failed', () => toast('Could not save: storage is full or blocked'));
addEventListener('storage', () => { load(); applyTheme(); render(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

load();
applyTheme();
try { tab = screens[sessionStorage.getItem('tab')] ? sessionStorage.getItem('tab') : 'home'; } catch { /* optional */ }
render();
tick();
setInterval(tick, 500);
if (loadError) toast('Saved data could not be read. A copy was kept.');
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
