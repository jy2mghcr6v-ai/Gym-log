// Two tiny SVG charts: bars for totals, a line for progress.
import { esc, fmt } from './ui.js';

const W = 340, H = 150, TOP = 18, BOTTOM = 22;
const short = (v) => (v >= 10000 ? `${fmt(Math.round(v / 100) / 10)}k` : fmt(Math.round(v * 10) / 10));

export function barChart(data, label) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const step = W / data.length;
  const bars = data.map((d, i) => {
    const h = (d.value / max) * (H - TOP - BOTTOM);
    const x = i * step + step * 0.18, y = H - BOTTOM - h, cx = i * step + step / 2;
    return `<rect x="${x}" y="${y}" width="${step * 0.64}" height="${h}" rx="3"/>
      ${d.value ? `<text class="val" x="${cx}" y="${y - 4}">${short(d.value)}</text>` : ''}
      <text x="${cx}" y="${H - 6}">${esc(d.label)}</text>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${bars}
    <line x1="0" x2="${W}" y1="${H - BOTTOM}" y2="${H - BOTTOM}"/></svg>`;
}

export function lineChart(data, label) {
  if (!data.length) return '<p class="muted">No data yet.</p>';
  const values = data.map((d) => d.value);
  const lo = Math.min(...values), hi = Math.max(...values);
  const x = (i) => (data.length === 1 ? W / 2 : 24 + (i * (W - 48)) / (data.length - 1));
  const y = (v) => (hi === lo ? (H - BOTTOM + TOP) / 2 : H - BOTTOM - 8 - ((v - lo) / (hi - lo)) * (H - TOP - BOTTOM - 16));
  const points = data.map((d, i) => `${x(i)},${y(d.value)}`).join(' ');
  const last = data.length - 1;
  const marked = new Set([0, last, values.indexOf(hi)]);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
    <polyline points="${points}"/>
    ${data.map((d, i) => `<circle cx="${x(i)}" cy="${y(d.value)}" r="3.5"/>${marked.has(i) ? `<text class="val" x="${x(i)}" y="${y(d.value) - 8}">${short(d.value)}</text>` : ''}`).join('')}
    <text x="${x(0)}" y="${H - 6}">${esc(data[0].label)}</text>
    ${last ? `<text x="${x(last)}" y="${H - 6}">${esc(data[last].label)}</text>` : ''}</svg>`;
}
