import { HZ } from './engine/course.mjs';
import { PROFILES, SKILLS } from './engine/pilots.mjs';
const paths = {
  wall: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  bars: 'M4 19V9 M10 19V4 M16 19v-6 M22 19V7',
  lab: 'M8 3h8 M10 3v7L3.8 19Q3 21 6 21h12q3 0 2.2-2L14 10V3 M7 15h10',
  study:
    'M3 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2 M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M17 5q6 3 0 6 M19 15q4 1 3 6',
  archive: 'M3 4h18v5H3z M5 9v11h14V9 M10 13h4',
  plus: 'M5 12h14 M12 5v14',
  close: 'M5 5l14 14 M5 19L19 5',
  down: 'M6 9l6 6 6-6',
  right: 'M8 5l7 7-7 7',
  pause: 'M8 5v14 M16 5v14',
  play: 'M6 4l14 8-14 8z',
  expand: 'M9 4H4v5 M15 4h5v5 M4 15v5h5 M20 15v5h-5',
  target:
    'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0 M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M12 1v3 M12 20v3 M1 12h3 M20 12h3',
  clock: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0 M12 6v6l4 2',
  flag: 'M5 21V4q4-3 8 0t7 0v10q-3 3-7 0t-8 0',
  crash: 'M12 3 1.8 20h20.4Z M12 10v4 M12 17v.2',
  crystal: 'M3 9l4-5h10l4 5-9 12z M3 9h18 M9 9l3-5 3 5-3 12z',
  gate: 'M4 20V4h16v16 M8 12l3 3 5-6',
  check: 'M4 12l5 5L20 6',
  retry: 'M4 5v6h6 M4 11a8 8 0 1 1 2 7',
  download: 'M12 3v12 M7 10l5 5 5-5 M4 15v5h16v-5',
  book: 'M6 3h12l2 2v16H4V3h2 M8 8h8 M8 12h8 M8 16h5',
  log: 'M8 6h13 M8 12h13 M8 18h13 M3 6h.8 M3 12h.8 M3 18h.8',
  more: 'M5 12h.2 M12 12h.2 M19 12h.2',
  stop: 'M5 5h14v14H5z',
  send: 'M2 3l20 9-20 9 4-9z M6 12h16',
  back: 'M20 12H4 M11 5l-7 7 7 7',
  jump: 'M4 5v14l10-7z M19 5v14',
  tiltUp: 'M12 20V4 M5 11l7-7 7 7',
  tiltDown: 'M12 4v16 M5 13l7 7 7-7',
  coast: 'M4 12h16 M13 5l7 7-7 7',
  review: 'M4 4h16v13H10l-6 4z M8 9h8 M8 13h5',
  sliders:
    'M3 7h9 M16 7h5 M3 17h4 M11 17h10 M16 7a2 2 0 1 0-4 0 2 2 0 1 0 4 0 M11 17a2 2 0 1 0-4 0 2 2 0 1 0 4 0',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
  pulse: 'M2 12h5l3-7 4 14 3-7h5',
  pin: 'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z',
  save: 'M4 3h13l4 4v14H3V3z M8 3v6h8V3 M8 21v-7h8v7',
  trash: 'M3 6h18 M6 6l1 15h10l1-15 M9 6V3h6v3 M10 10v7 M14 10v7',
  image: 'M3 4h18v16H3z M3 17l6-6 4 5 3-3 5 5 M15 9h1',
  eye: 'M2 12q10-16 20 0-10 16-20 0 M9 12a3 3 0 1 1 6 0 3 3 0 1 1-6 0',
  step: 'M6 5v14 M19 5L9 12l10 7z',
  info: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0 M12 11v6 M12 7v.1',
  copy: 'M8 8h13v13H8z M16 8V3H3v13h5',
  bolt: 'M13 2 4 14h7l-1 8 10-13h-8Z',
  keyboard: 'M2 5h20v14H2z M5 10h.1 M9 10h.1 M13 10h.1 M17 10h.1 M8 15h8',
};
export const $ = (s) => document.querySelector(s);
export const $$ = (s) => [...document.querySelectorAll(s)];
export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
export function icon(id, sz = 17) {
  return `<svg class="ico i-${id}" aria-hidden="true" width="${sz}" height="${sz}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="${['pause', 'more'].includes(id) ? 3.6 : 1.85}" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="${paths[id] || paths.pin}"/></svg>`;
}
export function face(a, size = 21) {
  const k = a.id % 6;
  const ant = [
    'M5 4V2H3V0H6V2H8V4Z',
    'M7 4V1H9V4Z',
    'M3 4V1H5V4ZM11 4V1H13V4Z',
    'M4 4V2H12V4Z',
    'M10 4V2H12V0H14V2H13V4Z',
    'M1 4V2H3V4H13V2H15V4Z',
  ][k];
  const eyes = [
    'M4 7h2v3H4zm6 0h2v3h-2z',
    'M3 8h4v2H3zm6 0h4v2H9z',
    'M4 7h2v1H7v2H5V9H4zm7 0h1v2h-1v1H9V8h2z',
    'M4 7h3v2H4zm5 0h3v2H9z',
    'M4 7h2v3H4zm5 1h4v2H9z',
    'M4 8h8v1H4z',
  ][k];
  return `<svg class="face" width="${size}" height="${size}" aria-hidden="true" viewBox="0 0 16 16" shape-rendering="crispEdges" style="color:${PROFILES[a.key].color}"><path fill="currentColor" d="${ant} M3 4H13V5H15V7H16V11H15V13H13V14H3V13H1V11H0V7H1V5H3Z"/><path fill="#111b29" d="M2 6h12v5H2z M6 12h4v1H6z"/><path fill="currentColor" d="${eyes}"/></svg>`;
}
export function badge(a) {
  return `<span class="profile" style="--ink:${PROFILES[a.key].color}">${PROFILES[a.key].short}</span>`;
}
export const actor = (a) =>
  `<span class="agent-name">${face(a)}<b>${a.name}</b><small>${SKILLS[a.skill].title}</small></span>`;
export const stamp = (t) =>
  [Math.floor(t / HZ / 60), Math.floor(t / HZ) % 60].map((n) => String(n).padStart(2, '0')).join(':');
export const when = (iso) =>
  new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
export const pct = (v) => (v == null ? '—' : (v * 100).toFixed(1) + '%');
export const num = (n, d = 1) =>
  n == null ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: d });
export const delta = (v, d = 2) => (v > 0 ? '+' : '') + num(v, d);
export function btn(id, label, ico = '', cls = '', attrs = '') {
  return `<button type="button" class="${cls}" data-do="${esc(id)}" ${attrs}>${ico ? icon(ico) : ''}${esc(label)}</button>`;
}
export function ib(id, label, ico, cls = '') {
  return btn(id, '', ico, 'square ' + cls, `aria-label="${esc(label)}" title="${esc(label)}"`);
}
export function opts(entries, current) {
  return Object.entries(entries)
    .map(
      ([k, v]) =>
        `<option value="${esc(k)}" ${String(current) === k ? 'selected' : ''}>${esc(v.title ?? v)}</option>`
    )
    .join('');
}
export function field(label, id, html, extra = '') {
  return `<div class="field ${extra}"><label for="${id}">${label}</label>${html}</div>`;
}
export const select = (id, entries, current) =>
  `<select id="${id}" name="${id}">${opts(entries, current)}</select>`;
export const mark = (label, cls = '') => `<span class="tag ${cls}">${esc(label)}</span>`;
export const set = (selector, value) => {
  const node = $(selector);
  if (node && node.textContent !== String(value)) node.textContent = value;
};
export const empty = (title, copy, action = '') =>
  `<div class="empty">${icon('pin', 24)}<b>${esc(title)}</b><span>${esc(copy)}</span>${action}</div>`;
export function dialog(title, body, buttons = '', size = '') {
  const el = $('#popup');
  el.className = size;
  el.innerHTML = `<header><h2 id="dialogTitle">${esc(title)}</h2>${ib('cancel', 'Close dialog', 'close', 'ghost')}</header><div class="dialog-body">${body}</div>${buttons ? `<footer>${buttons}</footer>` : ''}`;
  if (!el.open) el.showModal();
  $('.dialog-body').scrollTop = 0;
}
export function close() {
  $('#popup').close();
}
let notice;
export function toast(msg, problem = false) {
  const el = $('#status');
  el.textContent = msg;
  el.className = 'show' + (problem ? ' error' : '');
  clearTimeout(notice);
  notice = setTimeout(() => (el.className = ''), problem ? 6500 : 3500);
}
export const saveBlob = (name, data, type = 'application/json') => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

export let info = {};
export async function api(route, body) {
  const opts =
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Observatory': info.token },
          body: JSON.stringify(body),
        };
  const res = await fetch('/api/' + route, opts);
  const payload = await res.json();
  if (!res.ok) throw Error(payload.error || 'Request failed.');
  if (route === 'info') info = payload;
  return payload;
}
