import { $, esc, actor, icon, btn, mark, empty, num, pct, stamp, badge } from './ui.mjs';
import { HZ, BUILDS } from './engine/course.mjs';
import { PROFILES, SKILLS, CONTROLLERS, JOBS } from './engine/pilots.mjs';
import { summarize, quantile, mean } from './engine/analysis.mjs';
import { mixed, describePanel } from './engine/roster.mjs';
import { auditPanel, bindAudit } from './profile-audit.mjs';

const seconds = (n) => (n == null ? '—' : num(n, 2) + 's');
const ticks = (n) => seconds(n == null ? null : n / HZ);
function meter(name, n, d, format) {
  return `<div class="meter">
    <div class="panel-title"><span>${name}</span><b>${d ? (format ?? pct(n / d)) : '—'}</b></div>
    <div class="track"><span style="width:${d ? (100 * n) / d : 0}%"></span></div>
    <small>${num(n)} / ${num(d)}</small></div>`;
}

function profileCard(r, key, i) {
  const rows = r.results.filter((x) => x.audience === key),
    a = PROFILES[key],
    s = summarize(rows);
  return `<article class="panel section profile-card" style="--ink:${a.color}">
    <div class="panel-title"><h2><span class="dot"></span>${a.title}</h2>${i ? mark('Contrast') : mark('Primary', 'ok')}</div>
    <p>${r.config.traits[key].some((v, j) => v !== a.values[j]) ? 'Edited profile · ' + r.config.traits[key].join(' / ') : a.aim} · ${s.n} pilots</p>
    ${meter('Course completion', s.finished, s.n)}
    ${meter('Gate clears per attempt', s.cleared, s.attempts)}
    ${meter('Crystals on first approach', s.firstCrystals, s.offers)}
    ${meter('Crystals including retries', s.crystals, s.offers)}
    <div class="metric-pair">
      <div><b>${num(s.points)}</b><small>Mean points</small></div>
      <div><b>${num(s.crashes / s.n, 2)}</b><small>Mean crashes</small></div>
      <div><b>${seconds(s.lost)}</b><small>Mean wait</small></div>
    </div>
   </article>`;
}
function courseMap(r) {
  const rows = r.pilots.map(() => Array.from({ length: r.config.length }, () => ({ tries: 0, misses: 0 })));
  for (const e of r.events) {
    const cell = rows[e.agent][e.data.gate - 1];
    if (!cell) continue;
    if (e.type === 'entry') cell.entry = e;
    if (e.type === 'crash') {
      cell.first ??= e;
      cell.misses++;
      cell.tries++;
    }
    if (e.type === 'gate') {
      cell.pass = e;
      cell.tries++;
    }
    if (e.type === 'finding') cell.finding = e;
  }
  const indices = rows[0].map((_, i) => i + 1);
  return `<div class="map-wrap">
    <div class="gate-map" style="--gates:${indices.length}">
    <span>Gate</span>${indices.map((i) => '<span>' + i + '</span>').join('')}
    ${rows
      .map(
        (line, i) =>
          `<span class="pilot-label">${r.pilots[i].name}</span>${line
            .map((cell, j) => {
              const e = cell.finding || cell.first || cell.pass || cell.entry;
              if (!e) return '<span class="unreached">·</span>';
              const cls = cell.finding
                ? 'error'
                : cell.pass
                  ? cell.misses
                    ? 'retry'
                    : 'clear'
                  : cell.misses
                    ? 'collision'
                    : 'pending';
              const label =
                r.pilots[i].name +
                ' gate ' +
                (j + 1) +
                ', ' +
                cell.misses +
                ' collisions, ' +
                (cell.pass ? 'cleared' : 'incomplete') +
                ', ' +
                e.id;
              return `<button class="${cls}" title="${label}" aria-label="${label}" data-do="event:${e.id}">${cell.finding ? '!' : cell.misses || (cell.pass ? '✓' : '…')}</button>`;
            })
            .join('')}`
      )
      .join('')}
    </div></div>`;
}
function findings(r) {
  const signals = r.events.filter((e) => e.type === 'finding');
  if (!signals.length)
    return `<div class="block hstack">${icon('check', 22)}
    <p>No rule violations observed on these paths. Checks cover score accounting, openings and recovery delay. Ordinary collisions are gameplay outcomes.</p></div>`;
  const first = new Map();
  for (const e of signals) {
    if (!first.has(e.data.code)) first.set(e.data.code, []);
    first.get(e.data.code).push(e);
  }
  return [...first.values()]
    .map((group) => {
      const e = group[0],
        d = e.data;
      return `<div class="finding-card block stack">
      <div class="panel-title"><h3>${mark(d.severity, 'bad')} ${esc(e.title)}</h3>${mark('Rule violation', 'warn')}</div>
      <p>Expected ${num(d.expected)}, observed ${num(d.observed)} ${esc(d.unit)}. ${group.length} pilots triggered this check. Verify from a fresh start before confirming a defect.</p>
      <div class="btn-row">${group.map((x) => btn('event:' + x.id, r.pilots[x.agent].name + ' · ' + x.id, 'eye', 'small')).join('')}</div>
     </div>`;
    })
    .join('');
}

export function render(app, A) {
  const r = A.recording(),
    c = r.config,
    stats = summarize(r.results);
  const impacted = r.events.filter((e) => e.type === 'crash'),
    hottest = new Map();
  for (const e of impacted) {
    const id = r.pilots[e.agent].seed + '-' + e.data.gate;
    const rec = hottest.get(id) || { e, n: 0, pilots: new Set() };
    rec.n++;
    rec.pilots.add(e.agent);
    hottest.set(id, rec);
  }
  const spot = [...hottest.values()].sort((a, b) => b.n - a.n)[0];
  const mismatch = stats.n % c.profiles.length !== 0;
  const first = `<div class="panel section stack">
      <div class="panel-title"><h2>${icon('target')} ${esc(c.question)}</h2>
        ${mark('Simulated play')}</div>
      <p><b>Audience</b> · ${esc(c.audience || PROFILES[c.profiles[0]].title)}</p>
      <p class="note">${describePanel(c)} · Seed ${c.seed} · ${c.length} gates · ${stamp(r.ticks)} of ${stamp(c.seconds * HZ)} · ${num(r.events.length)} events</p>
      ${mixed(c) ? '<p class="warn">Pilots have different assignments. Differences between groups may come from their jobs or controllers.</p>' : ''}
      ${mismatch ? '<p class="warn">The groups have unequal pilot counts. Re-run with matched columns before comparing audiences.</p>' : ''}
      ${r.pilots.some((a) => ['idle', 'direct', 'random'].includes(a.controller)) ? '<p class="warn">The baseline pilots ignore play preferences. Their outcomes cannot be attributed to the profile.</p>' : ''}
      <p>Each pilot supplies one simulated path. No people were surveyed in this run. Enjoyment, story and social experience remain unmeasured.</p>
     </div>`;
  $('#main').innerHTML = `<header class="page-head"><div>
    <h1>Run results</h1><p>Sky Relay · ${BUILDS[c.build].title} · ${r.status === 'snapshot' ? 'In progress' : r.status} · ${esc(r.id.slice(0, 8))}</p></div>
    <div class="actions">${btn('log', 'Full log', 'log') + btn('export', 'Export', 'download') + btn('review', 'Review', 'review', 'primary')}</div>
    </header>
    <div class="stack results-blocks">${first}
      <div class="group cards">${c.profiles.map((key, i) => profileCard(r, key, i)).join('')}</div>
      ${auditPanel(r)}
      <section class="panel section stack">
       <div class="panel-title"><h2>${icon('pulse')} Gate by gate</h2>${btn('view:experiments', 'Compare versions', 'lab', 'small')}</div>
       <p>Choose a cell for its evidence. Numbers count collisions. A check means a clean pass, amber means the pilot recovered and pink means a collision without a clear yet. An exclamation mark is a rule failure.</p>
       ${courseMap(r)}
       ${
         spot
           ? `<div class="control-row"><p class="grow">Most collisions · Gate ${spot.e.data.gate} on seed ${r.pilots[spot.e.agent].seed} had ${spot.n} across ${spot.pilots.size} pilots.</p>
         ${btn('event:' + spot.e.id, 'Inspect first miss', 'eye', 'small')}</div>`
           : ''
       }
      </section>
      <section class="panel section stack">
        <div class="panel-title"><h2>${icon('bars')} Pilot results</h2><small>Select a name for the game view</small></div>
        <div class="table-wrap"><table><thead><tr><th>Pilot</th><th>Audience</th><th>Seed</th><th>Gates</th><th>Crashes</th><th>Recovered¹</th><th>Crystals</th>
          <th>Closest²</th><th>1st clear</th><th>Wait</th><th>Finish</th><th>Points</th></tr></thead>
        <tbody>${r.results
          .map(
            (x, i) => `<tr>
          <td><button class="ghost small" data-do="pilot:${i}">${actor(r.pilots[i])}</button>
            <br><small>${CONTROLLERS[r.pilots[i].controller]} · ${JOBS[r.pilots[i].job]}</small></td><td>${badge(r.pilots[i])}</td>
          <td>${x.seed}</td><td>${x.cleared}/${c.length}</td><td>${x.crashes}</td><td>${x.recoveries}</td>
          <td>${x.crystals}/${x.offers}</td><td>${x.minMargin == null ? '—' : num(x.minMargin) + ' px'}</td>
          <td>${ticks(x.firstClear)}</td><td>${ticks(x.idleTicks)}</td><td>${x.finished ? ticks(x.ticks) : '—'}</td><td>${num(x.score)}</td>
         </tr>`
          )
          .join('')}</tbody></table></div>
        <p class="note">¹ Distinct gates cleared after at least one collision. ² Smallest clearance among successful passes. Times are simulated. An em dash indicates that the event has yet to occur.</p>
        <div class="group four">
        ${[
          ['First clear · median', seconds(stats.first), stats.firstCount + ' pilots with a clear'],
          ['Finish · median', seconds(stats.median), stats.finished + ' of ' + stats.n + ' finished'],
          ['Finish · p90', seconds(stats.p90), 'Finishers only'],
          ['Direction changes / s', num(stats.reversalRate, 2), 'Active time only'],
        ]
          .map(
            ([name, value, denom]) =>
              `<div class="block"><small>${name}</small><h2>${value}</h2><small>${denom}</small></div>`
          )
          .join('')}
        </div>
      </section>
      <section class="panel section stack">
        <div class="panel-title"><h2>${icon('flag')} Checks and findings</h2>${mark(stats.findings + ' pilot alerts')}</div>
        ${findings(r)}
      </section>
    </div>`;
  bindAudit(app, r);
}
export async function act(cmd, arg, el, app, A) {
  if (cmd === 'pilot') {
    app.focus = Number(arg);
    await A.go('room');
    return true;
  }
  return false;
}
