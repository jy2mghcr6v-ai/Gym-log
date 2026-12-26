// Small DOM helpers shared by every screen.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmt = (n) => (Math.round(n * 100) / 100).toLocaleString('en-US');
export const fmtDate = (d, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(d).toLocaleDateString('en-GB', opts);
export const fmtTime = (d) => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const $ = (sel, root = document) => root.querySelector(sel);

/** Click handlers, keyed by data-act. Screens register their own. */
export const actions = {};
export const inputs = {};

let toastTimer;
export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

export function openSheet(title, body) {
  const el = $('#sheet');
  el.innerHTML = `<div class="sheet-card" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <header><h2>${esc(title)}</h2><button class="ghost" data-act="close">Close</button></header>${body}</div>`;
  el.hidden = false;
}
export function closeSheet() {
  const el = $('#sheet');
  el.hidden = true;
  el.innerHTML = '';
}
actions.close = closeSheet;

let pending;
export function confirmSheet(title, message, label, onYes) {
  pending = onYes;
  openSheet(title, `<p>${esc(message)}</p><button class="primary danger" data-act="confirm">${esc(label)}</button>`);
}
actions.confirm = () => { const fn = pending; pending = null; closeSheet(); fn?.(); };
