// Hand-coded low-resolution landscapes. Each plane is cached separately for parallax.
import { WIDTH as W, HEIGHT as H, SHIP_X as X, noise, centerAt, clamp } from '../engine/course.mjs';

const palettes = [
  ['Dusk ridge', '281651', '9e519f', 'f6a485', 'ffdf9a', '784887', '473669', '252447', 'ef9aaa', 'peak'],
  ['Coral sea', '043356', '08789b', '69cece', 'c8ffeb', '2c92a2', '126480', '12324f', '92ffec', 'arch'],
  ['Solar pass', '702a54', 'da6247', 'ffc371', 'ffeb97', 'c55a52', '7e354d', '411e3b', 'fec180', 'desert'],
  ['Orchid city', '180f46', '572687', 'f280b2', 'ffe5ec', '713797', '45206c', '241640', 'ff95cb', 'city'],
  ['Canopy', '093746', '1f7964', 'a6df85', 'fff7a7', '458c6f', '206159', '0a3542', 'c7ed83', 'forest'],
  ['Ice shelf', '1e3673', '5899c8', 'aff6ec', 'fffce0', '6395c5', '355f9f', '223569', 'baf6f9', 'snow'],
  ['Cinder cone', '321531', '932438', 'ff7951', 'ffd468', 'b93b47', '74213a', '32162e', 'ffa547', 'lava'],
  ['Far orbit', '120e38', '273378', '7665b1', '8fe8ff', '514596', '27245f', '141637', '7eddf8', 'rings'],
  [
    'Cloud gardens',
    '313c89',
    'a773c0',
    'ffc4ae',
    'fff5d1',
    'af70ae',
    '775393',
    '362c65',
    'ffddcf',
    'isles',
  ],
].map(([name, ...v]) => ({ name, kind: v.pop(), c: v.map((x) => '#' + x) }));
export const THEMES = palettes.map((p) => p.name);
const cache = new Map();
const rect = (c, color, x, y, w, h) => {
  if (w <= 0 || h <= 0) return;
  c.fillStyle = color;
  c.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
};
function layer(w = W, h = H) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  const c = el.getContext('2d');
  c.imageSmoothingEnabled = false;
  return c;
}
function band(c, colors, y, h, w = W) {
  const g = c.createLinearGradient(0, y, 0, y + h);
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
  rect(c, g, 0, y, w, h);
}
function disc(c, x, y, r, color, cut = false) {
  for (let j = -r; j <= r; j++) {
    const span = Math.round(Math.sqrt(Math.max(0, r * r - j * j)));
    if (cut && j > 2 && (j + 1) % 6 < 2) continue;
    rect(c, color, x - span, y + j, span * 2 + 1, 1);
  }
}
function cloud(c, x, y, scale, col, rnd) {
  for (let n = 0; n < 5; n++) {
    const w = (6 + Math.floor(rnd(n + 10) * 16)) * scale;
    const h = (2 + Math.floor(rnd(n + 60) * 4)) * scale;
    const px = x + Math.floor(n * 9 * scale),
      py = y - h;
    rect(c, col, px, py, w, h);
    rect(c, col, px + 3 * scale, py - 2 * scale, w * 0.58, 2 * scale);
  }
  rect(c, col, x - 5 * scale, y - 2 * scale, 63 * scale, 2 * scale);
}

function landscape(index) {
  if (cache.has(index)) return cache.get(index);
  const { kind, c: p } = palettes[index % palettes.length];
  const rnd = (i, j = 0) => noise(index + 100, i, j);
  const sky = layer();
  band(sky, p.slice(0, 3), 0, 105);
  band(sky, [p[2], p[5], p[6]], 105, H - 105);
  for (let i = 0; i < 110; i++) {
    const x = rnd(i, 6) * W,
      y = rnd(i, 1) * 88;
    rect(sky, i % 5 ? '#fff6' : '#fffd', x, y, 1 + (i % 24 === 0), 1);
    if (i % 36 === 0) {
      rect(sky, '#fffa', x - 2, y, 5, 1);
      rect(sky, '#fffa', x, y - 2, 1, 5);
    }
  }
  const sunX = [257, 292, 223, 113, 275, 153, 267, 248, 130][index % 9],
    sunY = kind === 'lava' ? 42 : 54;
  const radius = kind === 'rings' ? 32 : kind === 'forest' ? 20 : kind === 'desert' ? 30 : 24;
  const glow = sky.createRadialGradient(sunX, sunY, 2, sunX, sunY, 82);
  glow.addColorStop(0, p[3] + '90');
  glow.addColorStop(1, p[3] + '00');
  rect(sky, glow, sunX - 82, sunY - 82, 164, 164);
  disc(sky, sunX, sunY, radius, p[3], ['peak', 'desert', 'city'].includes(kind));
  if (kind === 'rings') {
    for (let j = 0; j < radius * 2; j++) {
      const a = Math.round(Math.sqrt(radius ** 2 - (j - radius) ** 2));
      const w = Math.round(a * (1 + Math.sin(j / 22)));
      rect(sky, p[4], sunX - a, sunY + j - radius, w, 1);
    }
    for (let i = 0; i < 300; i++) {
      const t = (i / 300) * 2 * Math.PI,
        x = Math.cos(t) * 57,
        y = Math.sin(t) * 9;
      if (y < 0 && Math.abs(x) < radius - 1) continue;
      rect(sky, p[3], sunX + x, sunY + y - x * 0.34, 3, 3);
    }
    disc(sky, 112, 32, 7, p[7]);
  }
  if (kind === 'snow' || kind === 'arch') {
    for (let j = 0; j < 6; j++)
      cloud(sky, rnd(j, 14) * W - 50, 42 + rnd(j, 15) * 38, 1.2, p[3] + '32', (n) => rnd(n, j + 8));
  }
  if (kind === 'lava') {
    for (let j = 0; j < 70; j++) {
      const w = 16 + Math.floor(1.3 * j);
      rect(sky, p[5], 199 - w, 45 + j, w * 2, 1);
      rect(sky, p[2], 198 - w, 45 + j, 3, 1);
      rect(sky, p[7], 197 - j * 0.28 + (Math.sin(j / 6) * j) / 6, 45 + j, 3, 1);
    }
    for (let j = 0; j < 8; j++) disc(sky, 189 + j * 3, 38 - 5 * j, 7 + 2 * j, p[0] + '75');
  }
  for (let i = 0; i < 54; i++) {
    rect(sky, p[3] + '32', rnd(i, 21) * W, 36 + rnd(i, 2) * 62, 6 + rnd(i, 4) * 53, 1 + (i % 9 === 0));
  }
  for (let i = 0; i < 97; i++) {
    rect(sky, p[7] + (i % 2 ? '37' : '60'), rnd(i, 23) * W, 106 + rnd(i, 24) * 60, 2 + rnd(i, 25) * 36, 1);
    if (i % 4 === 0) rect(sky, p[3] + 'aa', sunX + 18 * (rnd(i, 20) - 0.5), 106 + i / 2, 4 + i / 7, 1);
  }
  const far = layer(),
    near = layer(),
    front = layer();
  for (const [ix, c] of [far, near, front].entries()) {
    const fill = p[4 + ix],
      base = [112, 143, 179][ix],
      size = [42, 41, 30][ix];
    for (let x = 0; x < W; x++) {
      const t = (x * 2 * Math.PI) / W;
      const h =
        size *
        (0.62 +
          Math.sin(t * 3 + ix * 2 + index) * 0.32 +
          Math.cos(t * 7 + ix) * 0.15 +
          Math.sin(t * 17 + ix) * 0.045 +
          (rnd(x, ix + 40) - 0.5) * 0.065);
      let y = Math.floor(base - h);
      if (kind === 'desert') y = Math.round(y / 7) * 7;
      if (kind === 'city') y += 16;
      if (kind === 'arch' || kind === 'isles') y += 8;
      if (ix === 2) y += 12;
      if (ix === 0) rect(c, fill, x, y, 1, 108 - y);
      else rect(c, fill, x, y, 1, H - y);
      if ((kind === 'snow' || kind === 'peak') && h > size * 0.82 && ix < 2)
        rect(c, ix === 0 ? p[3] + 'a6' : p[7] + '9c', x, y, 1, (h - size * 0.82) * 0.55 + 1);
      if (ix === 2 && x % 9 < 5) rect(c, p[5] + '67', x, y + 4, 2, rnd(x, 54) * 9);
    }
    const count = kind === 'city' ? 42 : kind === 'forest' ? 26 : 12;
    for (let i = 0; i < count; i++) {
      const r = (n) => rnd(i + ix * 71, n + 100);
      const x = Math.floor(r(0) * W),
        h = Math.floor((ix === 2 ? 12 : 32) * r(1) + 9);
      const y = base - h - 13,
        w = Math.floor(r(2) * 11 + 6);
      if (kind === 'city' || (kind === 'rings' && ix === 1)) {
        rect(c, fill, x, y - 8, w, h + 15);
        rect(c, fill, x + 2, y - 13, w - 4, 6);
        if (i % 3) rect(c, fill, x + 4, y - 20, 1, 10);
        if (i % 6 === 0) rect(c, p[7], x + 4, y - 21, 1, 2);
        for (let j = 0; j < 4; j++)
          for (let k = 0; k < w - 2; k += 4)
            if (r(j * 36 + k + 6) > 0.48) rect(c, p[7] + 'b5', x + k + 1, y - 6 + j * 5, 2, 2);
      } else if (kind === 'forest' || kind === 'snow' || (kind === 'peak' && ix > 0)) {
        rect(c, fill, x, y, 3, h + 8);
        if (kind === 'forest') {
          disc(c, x + 1, y, Math.floor(w * 0.64), fill);
          disc(c, x - 6, y + 4, Math.floor(w * 0.45), fill);
          rect(c, p[7] + '51', x - 1, y - w * 0.62, w * 0.42, 1);
        } else {
          for (let j = 0; j < 4; j++)
            for (let q = 0; q < 9; q++)
              rect(c, fill, x - q * (0.33 + j * 0.12), y + q + j * 5, 2 + 2 * q * (0.33 + j * 0.12), 1);
        }
      } else if (kind === 'isles' && ix === 0) {
        const py = y - 18 - Math.round(r(5) * 30);
        for (let j = 0; j < w; j++) rect(c, fill, x + j, py + j, 2 * w - 2 * j, 1);
        rect(c, p[7], x - 2, py - 2, 2 * w + 4, 2);
        rect(c, p[3] + '70', x + 3, py, 2, w + 12);
      } else if (kind === 'arch' || kind === 'desert' || kind === 'lava') {
        rect(c, fill, x, y, w, h + 5);
        rect(c, fill, x - 2, y - 2, w + 4, 4);
        if (kind === 'arch') {
          rect(c, fill, x + w + 11, y + 6, 7, h);
          rect(c, fill, x + w, y + 2, 18, 5);
        }
        if (kind === 'lava') rect(c, p[7], x + 2, y + 2, 1, 7);
      }
    }
  }
  const layers = [sky, far, near, front].map((c) => c.canvas);
  cache.set(index, layers);
  return layers;
}

function tile(c, img, offset) {
  const dx = -(Math.floor(offset) % W);
  c.drawImage(img, dx, 0);
  if (dx) c.drawImage(img, dx + W, 0);
}
function pylon(c, x, y, up, closed) {
  const dark = '#111929',
    mid = '#283554',
    edge = closed ? '#ff6679' : '#72ffef';
  c.save();
  c.translate(Math.floor(x), Math.floor(y));
  c.scale(1, up ? -1 : 1);
  rect(c, dark, -7, 4, 15, H);
  rect(c, mid, -5, 6, 4, H);
  rect(c, '#384f6a', -5, 6, 2, H);
  for (let j = 17; j < H; j += 24) {
    rect(c, '#080e1d', -6, j, 13, 3);
    rect(c, '#526888', -5, j + 3, 10, 2);
    rect(c, edge, -1, j + 8, 2, 3);
  }
  rect(c, dark, -11, 0, 23, 11);
  rect(c, mid, -9, 2, 19, 7);
  rect(c, edge, -9, 0, 19, 3);
  rect(c, '#f1fff6', -6, 0, 13, 1);
  for (let j = 0; j < 3; j++) rect(c, '#ffb558', -8 + j * 7, 5, 4, 3);
  c.restore();
}
function crystal(c, x, y, t) {
  x = Math.round(x);
  y = Math.round(y);
  for (let i = -9; i <= 9; i++) {
    const w = Math.round((9 - Math.abs(i)) * 0.78);
    rect(c, '#7a401a', x - w - 1, y + i, 2 * w + 3, 1);
    if (w) rect(c, i <= 0 ? '#fff5ac' : '#ff9b14', x - w, y + i, 2 * w + 1, 1);
    if (w > 1) rect(c, '#ffcb37', x - w + 1, y + i, w, 1);
  }
  rect(c, '#fffcdc', x - 2, y - 3, 2, 5);
  if (Math.floor(t / 18) % 2) {
    rect(c, '#fffbd8', x - 10, y - 7, 5, 1);
    rect(c, '#fffbd8', x - 8, y - 9, 1, 5);
  }
}
const sprite = [
  '.....AA....................',
  '.....ABAA..................',
  '.....ACBBAA................',
  '......ACCBBAA.....AAA......',
  '..AAA.ACCBBBBAAAADDEEA.....',
  '.ABBBAABBBBBBBFDDEEEEEAA...',
  'ACCBBABBBBBBBBDDDDDDDDBBAA.',
  '.ACCCCBBBBBBBBBBBBBBBBBBBBA',
  'AAFFFFFFFFFBBBBBBBBBBBBBAA.',
  'AFFFCCCCCFFFFFFFFFAAAAAA...',
  '.AAAAAACCBBBAAAAAA.........',
  '.......ACCBA...............',
  '......ACCBA................',
  '.....ACBAA.................',
  '.....AAA...................',
];
const shipColor = { A: '#131b34', B: '#fcf5dd', C: '#ff6747', D: '#15748e', E: '#9bfbff', F: '#de4839' };
function plane(c, x, y, v, t, crashed = false) {
  x = Math.round(x);
  y = Math.round(y);
  c.save();
  c.translate(x, y);
  c.rotate(clamp(v * 0.075, -0.29, 0.29));
  for (let i = 0; i < 7; i++) {
    const px = -16 - ((t * 3 + i * 7) % 44);
    rect(c, i % 2 ? '#f9ecb084' : '#d8fcff91', px, Math.sin(t * 0.14 + i) * 3, 7 - i * 0.6, 1);
  }
  const flame = 8 + Math.floor((t % 5) * 1.3);
  rect(c, '#ff9835', -14 - flame, 0, flame + 3, 4);
  rect(c, '#fff4a1', -10 - flame, 1, flame, 2);
  for (let j = 0; j < sprite.length; j++) {
    const row = sprite[j];
    for (let i = 0; i < row.length; i++)
      if (row[i] !== '.') rect(c, shipColor[row[i]], i - 13, j - 7, 1, 1);
  }
  if (crashed) {
    rect(c, '#ff6836cc', -20, -14, 2, 26);
    rect(c, '#ff6836cc', 16, -14, 2, 26);
  }
  c.restore();
}

export function draw(canvas, s, level, theme = 0, opts = {}) {
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const c = canvas.getContext('2d', { alpha: false });
  c.imageSmoothingEnabled = false;
  const [sky, far, near, front] = landscape(theme);
  c.drawImage(sky, 0, 0);
  const t = s.t,
    scroll = s.x;
  tile(c, far, scroll * 0.08);
  tile(c, near, scroll * 0.17);
  tile(c, front, scroll * 0.32);
  for (let j = 0; j < 14; j++) {
    const px = (j * 123 + W * 1000 - t * ((j % 3) + 1)) % W;
    rect(c, '#fff4', px, 9 + ((j * 137) % 155), 1 + (j % 4), 1);
  }
  for (let i = Math.max(0, s.gate - 1); i < Math.min(s.gate + 3, level.length); i++) {
    const g = level.gates[i],
      x = Math.round(X + g.x - s.x),
      y = Math.round(centerAt(g, t));
    if (x >= -18 && x < W + 18) {
      for (let j = -g.gap; j < g.gap; j += 6) rect(c, '#b4ffde99', x, y + j, 1, 3);
      if (i === s.gate) {
        rect(c, '#ddfffe9a', x - 4, y, 9, 1);
        rect(c, '#ddfffe9a', x, y - 4, 1, 9);
      }
      pylon(c, x, y - g.gap, true, g.gap < 6);
      pylon(c, x, y + g.gap, false, g.gap < 6);
    }
    const gx = X + g.gemX - s.x;
    if (i >= s.gate && (i > s.gate || !s.gem) && gx > -12 && gx < W + 12) crystal(c, gx, g.gemY, t);
  }
  if (opts.guide && !s.wait && !s.finished) {
    const g = level.gates[s.gate],
      cx = g.x - s.x,
      cy = centerAt(g, t) - s.y;
    for (let j = 8; j < cx - 5; j += 7) rect(c, '#fff9', X + j, s.y + (cy * j) / cx, 2, 2);
  }
  plane(c, X, s.y, s.v, t, s.wait > 0);
  if (opts.sensor) {
    c.strokeStyle = '#fff8';
    c.strokeRect(X - 6, Math.floor(s.y) - 6, 12, 12);
  }
  if (s.wait || s.finished || opts.stopped) {
    const label = s.finished
      ? 'RELAY COMPLETE'
      : opts.stopped
        ? 'TIME LIMIT'
        : 'RECOVERING  ' + (s.wait / 30).toFixed(1) + 's';
    rect(c, '#081627b8', 0, 0, W, H);
    c.font = 'bold 12px monospace';
    c.textAlign = 'center';
    c.fillStyle = s.finished ? '#a2f8cd' : '#ffe4ad';
    c.fillText(label, W / 2, H / 2 + 3);
    c.textAlign = 'start';
  }
}
