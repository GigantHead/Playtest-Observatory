/* Shared screen and print card faces. */
(() => {
  'use strict';
  const esc = (s) =>
    String(s)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  const no = (n) => String(n).padStart(2, '0');
  const number = (x) => x.toLocaleString('en-US');
  const pct = (x) => (100 * x).toFixed(1) + '%';
  const paths = {
    Mastery: 'M12 2l3 6 6 1-4.5 4.5 1.1 6.5-5.6-3-5.6 3 1.1-6.5L3 9l6-1z',
    Systems: 'M12 2l9 5-9 5-9-5zM3 12l9 5 9-5M3 17l9 5 9-5',
    Discovery: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM16.5 7.5l-3 6-6 3 3-6z',
    Expression:
      'M4 13Q1 9 7 5c6-4 13-1 13 5s-4 4-7 6c-3 2 1 5-3 5-3 0-5-2-6-4M8 10h.02M12 7h.02M16 10h.02M3 21l5-6',
    Company:
      'M3 19v-2c0-3 2-5 6-5s6 2 6 5v2M12 6.8a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 1 1 6.4 0ZM16 4a3.2 3.2 0 0 1 0 6.2M17 12.5c3 .4 4 2.1 4 4.5v2',
    heart: 'M12 20 3.9 12A5.5 5.5 0 0 1 12 4.65 5.5 5.5 0 0 1 20.1 12Z',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    all: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    left: 'M14 5l-7 7 7 7',
    right: 'M10 5l7 7-7 7',
    arrow: 'M3 12h17M14 6l6 6-6 6',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15.2 15.2 21 21',
    shuffle:
      'M3 6h3.5c4.2 0 6.8 12 11 12h3M17 15l3 3-3 3M3 18h3c1.4 0 2.4-1.3 3.5-3M14 8c1-1.4 2-2 3.5-2H20M17 3l3 3-3 3',
    print: 'M6 8V3h12v5M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11.5h1',
    flip: 'M4 8c2.5-5 13.5-5 16 0M16 8h4V4M20 16c-2.5 5-13.5 5-16 0M4 20v-4h4',
    out: 'M6 18 18 6M7 6h11v11',
    download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
    book: 'M12 6Q9 3 2.5 5v14c4-1.5 7-1 9.5 1 2.5-2 5.5-2.5 9.5-1V5Q15 3 12 6Zm0 0v14',
    chart: 'M4 20V10M12 20V4M20 20v-7',
    close: 'M5 5l14 14M5 19 19 5',
  };
  const icon = (k) =>
    `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
  const asset = (c) => window.PORTRAITS?.[c.slug] || `art/${no(c.id)}-${c.slug}.webp`;
  const portrait = (c, alt = c.alt, lazy = false) =>
    `<img class="portrait" width="1254" height="1254" ${lazy ? 'loading="lazy"' : ''} src="${asset(c)}" alt="${esc(alt)}">`;
  const signature = () => window.LOCAL_SIGNATURE || '<span class="studio">Gigant Head</span>';
  function foot(c) {
    return `<div class="card-foot"><b>The Gauntlet</b><i></i><span>${esc(c.area)}</span>${icon(c.area)}</div>`;
  }
  const front = (
    c
  ) => `<div class="sleeve"><article class="card-face" aria-label="${esc(c.name)}, the ${esc(c.title)}">
    <div class="portrait-box">${portrait(c)}<div class="shade"></div><span class="serial">${no(c.id)}</span>
      <div class="identity"><div class="byline"><b>${esc(c.name)}</b><span></span>${esc(c.kind)}</div>
      <h2>${esc(c.title)}</h2></div>
    </div>
    <p class="voice">“${esc(c.voice)}”</p>
    <dl class="traits">${[
      ['Loves', 'heart'],
      ['Likes', 'plus'],
      ['Dislikes', 'minus'],
    ]
      .map(([k, shape]) => `<div><dt>${icon(shape)}${k}</dt><dd>${esc(c[k.toLowerCase()])}</dd></div>`)
      .join('')}</dl>
    ${foot(c)}</article></div>`;
  const back = (
    c
  ) => `<div class="sleeve"><article class="card-face reverse" aria-label="${esc(c.title)}, reverse">
    <div class="rev-name">${portrait(c, '')}<div><div class="rev-label">${no(c.id)} &nbsp; / &nbsp; ${esc(c.name)}</div><h2>${esc(c.title)}</h2></div></div>
    <div class="rev-bio">${esc(c.bio)}</div>
    <div class="rev-label">Three ways to play</div>
    <div class="rev-ways">${c.ways.map(([k, p]) => `<p><b>${esc(k)}.</b> ${esc(p)}</p>`).join('')}</div>
    <div class="rev-dial"><b>${esc(c.knob[0])}</b><span>${c.knob.slice(1).map(esc).join(' &nbsp;·&nbsp; ')}</span></div>
    <div class="rev-ask"><div class="rev-label">Ask a player</div><p>${esc(c.ask)}</p></div>
    ${foot(c)}</article></div>`;
  function tile(c) {
    return `<a class="tile" data-id="${c.id}" href="#card/${c.slug}" aria-label="${esc(c.name)}, the ${esc(c.title)}. ${esc(c.kind)}">
      <div class="tile-art">${portrait(c, '', c.id > 8)}<span class="serial">${no(c.id)}</span></div>
      <div class="tile-text">
        <div class="byline">${icon(c.area)}<b>${esc(c.name)}</b><span></span>${esc(c.area)}</div>
        <h2>${esc(c.title)}</h2>
        <p>${esc(c.kind)} ${icon('arrow')}</p>
      </div></a>`;
  }
  const ext = (url, title) =>
    `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)}${icon('out')}</a>`;
  const group = (c) => window.POLLS.filter((p) => p.id === c.id);
  globalThis.View = Object.freeze({
    esc,
    no,
    number,
    pct,
    icon,
    portrait,
    signature,
    front,
    back,
    tile,
    ext,
    group,
  });
})();
