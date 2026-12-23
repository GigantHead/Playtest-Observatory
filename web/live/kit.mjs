import { $, $$, icon, esc, num, saveBlob } from '../ui.mjs';
export { $, $$, icon, esc, num, saveBlob };
export const heading = (s) => (s ? String(s).slice(0, 1).toUpperCase() + String(s).slice(1) : '');
export const sign = (n) => (n > 0 ? '+' : '') + num(n);
export const seconds = (ms) => {
  const s = Math.floor(ms / 1000);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};
export const unit = (x, n = 0) => num(x, n);
export const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
export const pc = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '—');
export const act = (action, text, ico = '', cls = '', extra = '') =>
  `<button type="button" data-cmd="${esc(action)}" class="${cls}" ${extra}>${ico ? icon(ico, 16) : ''}<span>${esc(text)}</span></button>`;
export const tiny = (action, text, ico, extra = '') =>
  `<button type="button" class="tiny" data-cmd="${esc(action)}" title="${esc(text)}" aria-label="${esc(text)}" ${extra}>${icon(ico, 16)}</button>`;
export const picture = (c, size = 44) =>
  `<img src="${esc(c.art)}" alt="" decoding="async" class="portrait" height="${size}" width="${size}">`;
export const manage = (k, v, extra = '') => `<option value="${esc(k)}" ${extra}>${esc(v)}</option>`;
export const options = (pairs, current) =>
  pairs.map(([k, v]) => manage(k, v, k === current ? 'selected' : '')).join('');
export const tag = (v, tone = '') => `<span class="pill ${tone}">${esc(v)}</span>`;
export const tick = (n, m = 100) =>
  `<span class="meter"><b style="width:${Math.max(0, Math.min(100, (n / m) * 100))}%"></b></span>`;
export const text = (selector, value) => {
  const el = typeof selector === 'string' ? $(selector) : selector;
  if (el && el.textContent !== String(value)) el.textContent = value;
};
export const write = (selector, value) => {
  const el = $(selector);
  if (el && el._html !== value) {
    el.innerHTML = value;
    el._html = value;
  }
};
let timer;
export function notify(s, error = false) {
  const box = $('#toast');
  box.className = error ? 'visible warn' : 'visible';
  box.textContent = s;
  clearTimeout(timer);
  timer = setTimeout(() => (box.className = ''), error ? 7800 : 3200);
}
export function modal(name, body, cls = '') {
  const box = $('#modal');
  box.className = cls;
  box.innerHTML = `<div class="row modalhead"><h2 id="dialogname">${esc(name)}</h2>${tiny('close', 'Close', 'close')}</div><div class="modalbody">${body}</div>`;
  if (!box.open) box.showModal();
}
export function close() {
  if ($('#modal').open) $('#modal').close();
}
export const openFile = async (file, limit = 6 * 1024 * 1024) => {
  if (!file || file.size > limit) throw Error('Choose a smaller JSON file.');
  try {
    return JSON.parse(await file.text());
  } catch {
    throw Error('Choose a readable JSON file.');
  }
};
export const note = (s, cls = '') =>
  `<div class="notice ${cls}">${icon('info', 16)}<span>${esc(s)}</span></div>`;
export function csv(rows) {
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const q = (v) => {
    let s = String(v ?? '');
    if (typeof v === 'string' && /^[\s]*[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return (
    [keys.map(q).join(','), ...rows.map((row) => keys.map((k) => q(row[k])).join(','))].join('\r\n') +
    '\r\n'
  );
}
export const fmtDate = (iso) =>
  new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const optionsFor = (id, entries, chosen, title) =>
  `<select aria-label="${esc(title)}" id="${id}">${options(entries, chosen)}</select>`;
export const busy = (phase) => ['loading', 'running', 'paused', 'closing'].includes(phase);
