import { api } from '../ui.mjs';
import {
  $,
  act,
  esc,
  fmtDate,
  options,
  modal,
  close,
  notify,
  saveBlob,
  csv,
  tag,
  note,
  picture,
  openFile,
} from './kit.mjs';
import { freezeStudy, verifyForecast, invitation, MIN_BOTS, LIMITS } from '../engine/forecast.mjs';
import { choices, collection, mergePlayers, suitable } from '../engine/participant.mjs';
import { factors, laterFactors } from '../engine/fieldwork.mjs';
import { evaluate, tableRows } from '../engine/validation.mjs';
import { checkIn } from './check-in.mjs';
import { workedExample } from './worked-example.mjs';

const packets = new Map();
const imported = new Map();
const query = (action, rest = {}) => api('agents', { action: 'study-' + action, ...rest });
const decimal = (x, n = 3) => (x == null ? '—' : x.toFixed(n));
const odds = (p) => (p === null ? '—' : Math.round(100 * p) + '%');
const ratio = (d) => (d.n ? d.yes + ' / ' + d.n : '—');
const signed = (x) => (x === null ? '—' : (x > 0 ? '+' : '') + decimal(x));
const table = (labels, rows) =>
  `<div class="v-scroll" tabindex="0"><table><thead><tr>${labels.map((l) => `<th scope="col">${esc(l)}</th>`).join('')}</tr></thead><tbody>${rows.map((cells) => `<tr>${cells.map((cell, i) => (i ? `<td>${cell}</td>` : `<th scope="row">${cell}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
const panel = (title, number, content) =>
  `<section class="panel stack"><div><span class="kicker">${number}</span><h2>${title}</h2></div>${content}</section>`;
const count = (label, n, help) =>
  `<div class="measure"><span>${esc(label)}</span><strong>${esc(n)}</strong><small>${esc(help)}</small></div>`;
const emptyLabels = {
  unknownVisit: 'First visit unclear',
  returning: 'Played before',
  unmatched: 'No matching activity',
  unsupported: 'Outside pilot scope',
  thin: 'Too few bot choices',
  absent: 'No bots',
  unknownChoice: 'Choice unknown',
  noChoice: 'No free decision',
  eligible: 'Scored',
};
const aggregate = (d) =>
  Object.entries(d)
    .map(([k, n]) => tag(emptyLabels[k] + ' · ' + n, k === 'eligible' ? 'aqua' : ''))
    .join(' ');
const optionsFor = (id, name, labels, current) =>
  `<label>${esc(name)}<select id="${id}">${options(labels, current)}</select></label>`;
const bySize = (counts, labels) =>
  Object.entries(counts)
    .filter(([k]) => k !== 'skip')
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `<li>${esc(labels[k])} <b>${v}</b></li>`)
    .join('') || '<li>None yet</li>';

function missingChoices(scores) {
  const n = scores[0].sensitivity?.unknown;
  if (!n) return '';
  const data = scores
    .filter((x) => x.kind === 'profile')
    .flatMap((row, i) => {
      const s = row.sensitivity;
      return [
        [i ? 'Native' : null, s.vsNative],
        ['Fixed 50%', s.vsHalf],
        ['Own pooled rate', s.vsPooled],
      ]
        .filter(([label]) => label)
        .map(([label, v]) => [
          esc(row.label),
          label,
          signed(v.observed),
          signed(v.low) + ' to ' + signed(v.high),
          v.minToErase === 0
            ? 'Tied now'
            : v.minToErase === null
              ? 'Beyond these answers'
              : v.minToErase + ' of ' + n,
        ]);
    });
  return `<details open><summary>Could the ${n} unknown first ${n === 1 ? 'choice' : 'choices'} change the result?</summary>
 <p>Each could be a stop, a retry or no opportunity. Both forecasts face the same outcome for each person. The last column shows how many answers could erase the observed difference in the most unfavorable case.</p>
 ${table(['Estimate', 'Compared with', 'Error difference', 'Possible range', 'Minimum to tie or reverse'], data)}
 <p class="small">Negative values favor the first estimate. Only submitted unknowns count. Confirmed unavailable choices, people who sent nothing and other sources stay out. This is a sensitivity check for missing decisions.</p></details>`;
}
function compare(r) {
  const ref = r.scores[0];
  if (!ref.n)
    return `<div class="v-wait"><h3>Waiting for a first free choice</h3><p>${!r.ready ? 'Run more simulated players in the same supported starting activities first.' : 'Import either game records or offline answers. Each source gets its own score.'} A voluntary retry requires a real choice at the first ending. An automatic next round does not count.</p></div>`;
  const detail = table(
    ['Estimate', 'Predicted', 'Actual', 'Squared error', 'Δ vs Native', 'Paired SE', 'Equal goals'],
    r.scores.map((m) => [
      esc(m.label) + (m.kind === 'pooled' ? ' · pooled' : ''),
      odds(m.predicted),
      odds(m.actual),
      decimal(m.brier),
      signed(m.delta),
      decimal(m.se),
      decimal(m.equalProfileError),
    ])
  );
  return `<div><h3>Which estimates came closest?</h3><p>Same ${ref.n} resolved choices across ${ref.profileCount} starting activities. Lower mean squared error is better. Negative differences favor that row over Native. Treat small samples as descriptive.</p></div>
 ${detail}
 ${missingChoices(r.scores)}
 <details><summary>Reliability by probability range</summary>
 <p>Among forecasts in each range, compare the predicted rate with the share who chose to retry. Ranges include their lower endpoint.</p>
 ${table(
   ['Profile forecast', 'Range', 'People', 'Expected', 'Actual'],
   r.scores
     .filter((m) => m.kind === 'profile')
     .flatMap((m) =>
       m.calibration
         .filter((b) => b.n)
         .map((b) => [
           esc(m.label),
           odds(b.from) + ' – ' + odds(b.to),
           b.n,
           odds(b.predicted),
           odds(b.actual),
         ])
     )
 )}
 <p class="small">Pooled uses the same controller across all qualifying bot profiles. Equal goals weights each represented activity equally. Paired standard error describes variation across people for fixed predictions and ignores clustering, selection and bot uncertainty.</p></details>`;
}
function stories(r) {
  const p = r.people,
    d = r.linked;
  const pair = d.linked
    ? `<p>${d.linked} shared codes across both sources, including returning players and unmatched activities. Agreement at the first choice was ${d.again.agree} / ${d.again.n} resolved pairs and for later return ${d.week.agree} / ${d.week.n}. Linked records are never pooled.</p>`
    : '';
  const week = `<p>${p.week.pending || 0} waiting for a full week · ${p.week.unavailable || 0} had no opportunity · ${p.week.unknown || 0} unknown. Only confirmed yes or no counts.</p>`;
  if (r.source !== 'self-report') return week + pair;
  const happiness = [
    [p, 'All matched'],
    [p.retried, 'Retried'],
    [p.stopped, 'Stopped'],
    [p.returned, 'Came back'],
    [p.stayedAway, 'Did not return'],
  ];
  return `${week}${pair}<div><h3>What players said</h3><p>Optional ratings from 1 to 7. People may enjoy playing and still decide to stop.</p></div>
 ${table(
   ['Group', 'Players', 'Enjoyment', 'Ratings', 'Frustration', 'Ratings', 'Intend to return'],
   happiness.map(([v, label]) => [
     label,
     v.n,
     decimal(v.enjoyment.mean, 2),
     v.enjoyment.n,
     decimal(v.frustration.mean, 2),
     v.frustration.n,
     ratio(v.intent),
   ])
 )}
 <div class="v-grid">${[
   [p.retried, 'Why retry?', false],
   [p.stopped, 'Why stop?', false],
   [p.returned, 'Why return?', true],
   [p.stayedAway, 'Why stay away?', true],
 ]
   .map(
     ([v, label, later]) =>
       `<div class="v-wait"><h3>${label}</h3><ul>${later ? bySize(v.weekReasons, laterFactors) : bySize(v.reasons, factors)}</ul></div>`
   )
   .join('')}</div>
 <details><summary>Changing goals · ${p.shifted} of ${p.known} named a different activity</summary><p>Based on people who chose specific activities both times. Scoring always uses their goal before play.</p>
 <div class="v-grid"><div><h3>Also interested in</h3><ul>${bySize(p.secondary, choices)}</ul></div><div><h3>At the end</h3><ul>${bySize(p.after, choices)}</ul></div></div></details>`;
}

function secondary(r, example) {
  return panel(
    'Does simulated retry help predict anything else?',
    example ? '04 / Example only' : '04 / Exploratory',
    `<p>All matching first visits from this source, across every activity. Each random player code stays in either training or evaluation. We compare the starting goal alone with grouping goals by a controller’s simulated retry rate in thirds.</p>
 ${r.exploratory
   .map(
     (
       x
     ) => `<div class="stack tight"><h3>${x.outcome === 'week' ? 'Voluntary return · 24 to 168 hours' : 'High enjoyment · 6 or 7 out of 7'}</h3>
 <div>${x.train} training · ${x.test} held out · ${x.missing} missing</div>
 ${
   x.ready
     ? table(
         ['Training rule', 'Predicted', 'Actual', 'Squared error', 'Δ vs goal alone'],
         x.scores.map((m) => [
           esc(m.label) + (m.key.startsWith('bands') ? ' · thirds' : m.postPlay ? ' · after play' : ''),
           odds(m.predicted),
           odds(m.actual),
           decimal(m.brier),
           signed(m.delta),
         ])
       )
     : `<p class="small">Waiting for at least ${LIMITS.train} training and ${LIMITS.test} held-out answers for this outcome.</p>`
 }</div>`
   )
   .join('')}
 <p class="small">Rows marked “after play” use first-session answers to predict one-week return. They need actual player observations. The minimum is a reporting rule. It does not establish reliability. Never tune to held-out answers. Scheduled bot visits cannot establish human enjoyment or retention.</p>`
  );
}
function coverageView(state, r) {
  const order = { ready: 0, thin: 1, absent: 2, unsupported: 3 };
  const included = r.profiles
    .filter((g) => !r.profile || g.profile === r.profile)
    .sort((a, b) => order[a.status] - order[b.status] || b.n - a.n);
  const labels = { unsupported: 'Partial pilot', thin: 'Too few', absent: 'No bots', ready: 'Included' };
  const measure = (p, real = false) =>
    p === null
      ? '—'
      : `<span class="v-prob${real ? ' v-real' : ''}"><b>${odds(p)}</b><span aria-hidden="true"><i style="width:${100 * p}%"></i></span></span>`;
  const headers = [
    'Starting goal',
    'Coverage',
    'Bots',
    ...r.controllers.map((x) => x.label),
    'Player retries',
  ];
  const profiles = included.map((g) => {
    const card = state.cards[r.profiles.indexOf(g)];
    return [
      `<span class="v-person">${picture(card, 40)}<span><b>${esc(card.title)}</b><small>${esc(choices[g.profile])}</small></span></span>`,
      tag(labels[g.status], g.status === 'ready' ? 'aqua' : ''),
      g.n,
      ...g.predictions.map(({ p, brier, ifAllOpenStop, ifAllOpenRetry }, i) => {
        const { yes, no, open } = g.outcomes[i];
        return `${measure(p)}<small>${yes} / ${yes + no} · ${open} open</small>${open && p !== null ? `<small>Range ${odds(ifAllOpenStop)}–${odds(ifAllOpenRetry)}</small>` : ''}${brier == null ? '' : `<small>Error ${decimal(brier)}</small>`}`;
      }),
      g.people.retry.n
        ? `${measure(g.people.retry.yes / g.people.retry.n, true)}<small>${ratio(g.people.retry)}</small>`
        : '—',
    ];
  });
  const listed = profiles.filter((_, i) => included[i].n || included[i].selected || r.profile);
  const rest = profiles.filter((x) => !listed.includes(x));
  return panel(
    'Forecast by starting activity',
    state.val.example ? '03 / Example only' : '03 / Coverage',
    `<p>First-visit bot retry estimates use one extra retry and one extra stop to stabilize small groups. Each estimate shows actual bot retries / resolved decisions and unresolved visits. A partial pilot cannot support a prediction here.</p>
 ${r.flat.length ? note('The same estimate applies to every covered activity for ' + r.flat.join(', ') + '. This forecast cannot distinguish these audiences.') : ''}
 ${included.some((g) => g.status === 'ready' && g.outcomes.some((o) => o.open)) ? '<p class="small">Ranges show two hypothetical extremes if every unresolved bot stopped or every one retried. This checks sensitivity to missing choices. No confidence interval is implied.</p>' : ''}
 ${!included.length ? note('That starting answer has no simulated profile.') : table(headers, listed)}
 ${rest.length ? `<details><summary>${rest.length} activities outside this sample</summary>${table(headers, rest)}</details>` : ''}
 <p class="small">Every controller needs at least ${MIN_BOTS} resolved bot choices per activity. A starting preference is a rough match to one aspect of a persona. It does not define the person.</p>`
  );
}
function controls(v, r) {
  const { f } = v;
  const eligible = r.people.retry.n;
  const files = `<div class="v-flow">
 <div><span class="kicker">A / Before play</span><h3>Freeze predictions</h3><p>Keep this file and the game build before anyone starts.</p>${act('val-forecast', 'Save forecast', 'download', 'quiet')}</div>
 <div><span class="kicker">B / Invite</span><h3>Ask for a goal</h3><p>Give volunteers the offline form. For game integration, use the SDK invitation.</p><div class="v-actions">${act('val-form', 'Offline form', 'download', 'quiet')}${act('val-invite', 'SDK JSON', '', 'textbtn')}</div></div>
 <div><span class="kicker">C / After play</span><h3>Compare choices</h3><p>Import consented files locally. No answers are sent to the server.</p>${act('val-import', 'Import answers', 'plus', 'primary')}<input id="v-upload" type="file" multiple accept=".json,application/json" hidden></div>
 </div>`;
  const tools = `<div class="v-actions">
 ${act('val-report', 'Report JSON', 'download', 'quiet')}
 ${act('val-csv', 'Profile CSV', 'download', 'quiet')}
 ${r.records ? act('val-collection', 'Save private collection', 'archive', 'quiet') + act('val-withdraw', 'Remove a player', '', 'textbtn') + act('val-clear', 'Clear answers', '', 'textbtn') : ''}
 </div>`;
  return `<section class="panel stack v-lead">
 <div class="row wrap"><div><span class="kicker">01 / ${v.example ? 'Illustration' : 'First free retry'}</span><h2>${v.example ? 'Fictional example · no real answers' : r.records ? 'Compare against player choices' : r.ready ? 'Ready for player evidence' : 'More simulation needed'}</h2></div>${tag(v.example ? 'Example only' : r.ready + ' / 24 activities covered', 'aqua')}</div>
 ${v.example ? note('All predictions and answers in this example are invented. Your studies and files stay separate.') : files}
 ${!r.ready ? note('No starting activity qualifies yet. Select more players per supported activity and run a new comparison before inviting volunteers.') : ''}
 ${
   !v.example
     ? `<details><summary>Forecast ${f.lock.slice(0, 12)} · ${f.profiles} simulated players × ${f.controllers.length} controllers</summary>
 <p>${esc(fmtDate(f.completed))} · Board ${f.board} · ${esc(f.maps)} · ${f.steps} ticks · ${f.checks} checks · browser ${esc(f.browser)}</p>
 <p>Study <code>${esc(f.study)}</code></p><p>Game build <code>${f.build}</code></p><p>Fingerprint <code>${f.lock}</code></p>
 <p>${f.controllers.map((c) => esc(c.label) + (c.model ? ' · ' + esc(c.model) : '')).join('<br>')}</p>
 <p>Choose one primary source and save the forecast before inspecting outcomes. A fingerprint links files but cannot prove when they were created.</p></details>`
     : ''
 }</section>
 <section class="panel stack" id="v-evidence">
 <div class="row wrap"><div><span class="kicker">02 / ${v.example ? 'Example only' : 'One source at a time'}</span><h2>Player evidence</h2></div>
 <div class="v-actions">
 ${optionsFor(
   'v-source',
   'Source',
   [
     ['game-events', 'Game events · ' + (r.sources['game-events'] || 0)],
     ['self-report', 'Self-reports · ' + (r.sources['self-report'] || 0)],
   ],
   v.source
 )}
 ${optionsFor('v-profile', 'Starting activity', [['', 'All starting activities'], ...Object.entries(choices)], v.profile || '')}</div></div>
 <div class="v-grid">
 ${count('Matched first visits', r.people.n, 'of ' + r.selection + ' selected records')}
 ${count('First retry', ratio(r.people.retry), eligible ? 'of those with a free choice' : 'No resolved decisions')}
 ${count('One-week return', ratio(r.people.later), 'voluntary visits only')}
 ${count('Excluded from retry', r.excluded, 'see eligibility below')}
 </div>
 ${r.selection ? `<div class="v-actions">${aggregate(r.reasons)}</div>` : ''}
 ${compare(r)}
 ${stories(r)}
 ${v.example ? '' : tools + `<p class="small">Answers are kept in this tab until reload. A collection contains player codes for both sources. Reports omit codes but small groups can be recognizable. Keep files private.</p>`}
 </section>`;
}
function save(v, name, value) {
  saveBlob(
    'gauntlet-' + name + '-' + v.f.lock.slice(0, 10) + '.json',
    JSON.stringify(value, null, 2) + '\n'
  );
}
const guarded = (fn) => async () => {
  try {
    await fn();
  } catch (e) {
    notify(e.message, true);
  }
};
async function paint(s, v, focus) {
  const record = (v.revision = (v.revision || 0) + 1);
  const r = await evaluate(v.f, v.players, v);
  if (s.page !== 'validation' || s.val !== v || record !== v.revision) return;
  v.r = r;
  const origin =
    imported.has(s.validationId) && !v.example
      ? note(
          'Using a saved forecast. ' +
            (v.f.build === s.meta.gameHash
              ? 'It matches this game file.'
              : 'This is a different game build. Only answers for the imported forecast can be used.') +
            ' The original study logs are not checked here.'
        )
      : '';
  $('#v-result').innerHTML = origin + controls(v, r) + coverageView(s, r) + secondary(r, v.example);
  for (const key of ['source', 'profile']) {
    const id = '#v-' + key;
    $(id).onchange = guarded(async () => {
      v[key] = $(id).value || null;
      await paint(s, v, id);
    });
  }
  if (!v.example)
    $('#v-upload').onchange = guarded(async () => {
      const files = Array.from($('#v-upload').files);
      if (!files.length) return;
      const current = v.players;
      $('#v-upload').value = '';
      if (files.length > 1000 || files.reduce((n, t) => n + t.size, 0) > 32 * 1024 ** 2)
        throw Error('Use batches of up to 1,000 files and 32 MB.');
      const incoming = await Promise.all(files.map((file) => openFile(file, 32 * 1024 ** 2)));
      if (s.val !== v || v.players !== current)
        throw Error('This collection changed. Import those files again.');
      const players = mergePlayers(invitation(v.f), [collection(invitation(v.f), v.players), ...incoming]);
      v.players = players;
      if (!players.some((x) => x.source === v.source)) v.source = players[0]?.source || 'game-events';
      await paint(s, v);
      notify(players.length + ' unique source records in this tab. Repeated answers count once.');
    });
  if (focus) $(focus)?.focus({ preventScroll: true });
}

export async function validationPage(s) {
  const desk = $('#desk');
  s.val = null;
  desk.className = 'sheet validation';
  desk.innerHTML = `<div class="sheet-head"><div><span class="kicker">${esc(s.meta.title)} / Feedback</span><h1>Validate agents</h1></div>
 <div class="v-actions">${act('study-open', 'Agent studies', 'lab', 'quiet')}${act('feedback', 'Single-run feedback', 'review', 'quiet')}</div></div>
 <div class="stack"><div class="v-actions" id="v-list">Looking for completed studies…</div><div class="stack" id="v-result" aria-live="polite"></div></div>`;
  const list = $('#v-list'),
    body = $('#v-result');
  const data = await query('list');
  if (!list.isConnected) return;
  const available =
    data.find((t) => t.id === s.validationId) ||
    (imported.has(s.validationId) ? { id: s.validationId } : null);
  const selected = s.valExample ? 'demo' : (available?.id ?? (s.validationId ? '' : data[0]?.id || ''));
  const options = data.map((x) => [
    x.id,
    x.name + ' · ' + x.profiles + ' players · ' + fmtDate(x.completed) + ' · ' + x.id.slice(0, 8),
  ]);
  list.innerHTML =
    optionsFor(
      'v-index',
      'Study',
      [
        ['', 'Choose a comparison'],
        ...options,
        ...[...imported].map(([id, x]) => [
          id,
          'Saved forecast · build ' + x.build.slice(0, 8) + ' · ' + x.lock.slice(0, 10),
        ]),
        ['demo', 'Worked example · fictional data'],
      ],
      selected
    ) +
    (s.valExample
      ? act('val-exit', 'Exit example', 'back', 'quiet')
      : act('val-example', 'Try a worked example', 'play', 'quiet'));
  if (!s.valExample) {
    list.insertAdjacentHTML(
      'beforeend',
      act('val-load', 'Load forecast', '', 'quiet') +
        '<input type="file" id="v-file" accept=".json,application/json" hidden>'
    );
    $('#v-file').onchange = guarded(async () => {
      const file = $('#v-file').files[0];
      if (!file) return;
      $('#v-file').value = '';
      const f = await verifyForecast(await openFile(file, 1024 ** 2));
      if (!list.isConnected) return;
      s.validationId = 'saved-' + f.lock;
      imported.set(s.validationId, f);
      await validationPage(s);
    });
  }
  $('#v-index').onchange = guarded(async () => {
    const id = $('#v-index').value;
    s.valExample = id === 'demo';
    if (!s.valExample) s.validationId = id;
    if (!id) s.validationId = 'empty';
    await validationPage(s);
  });
  if (!selected) {
    body.innerHTML = `<section class="panel stack"><h2>${data.length ? 'Select a completed comparison' : 'Make a forecast before collecting answers'}</h2><p>${data.length && s.validationId !== 'empty' ? 'This study is unavailable for the current game and pilot. ' : ''}Run Native and Scout with an audience of your choice. Include enough players for at least three resolved decisions per controller and activity.</p>
   <div class="v-actions">${act('mixer', 'Choose audience', 'study', 'quiet')}${act('study-open', 'Open agent studies', 'lab', 'primary')}</div></section>`;
    return;
  }
  body.innerHTML = '<p class="panel">Checking saved visits and computing the forecast…</p>';
  try {
    let v;
    if (s.valExample) v = await workedExample();
    else {
      const f = imported.get(selected) ?? (await freezeStudy(await query('read', { id: selected })));
      v = packets.get(f.lock) || { f, players: [], source: 'game-events', profile: null };
      packets.set(f.lock, v);
    }
    if (!body.isConnected) return;
    if (!v.example) {
      s.validationId = selected;
      if (!imported.has(selected)) s.visitId = selected;
    }
    s.val = v;
    await paint(s, v);
  } catch (e) {
    if (body.isConnected) body.innerHTML = note(e.message);
  }
}
export async function validationAction(s, cmd, go) {
  if (['val-open', 'val-study', 'val-example', 'val-exit'].includes(cmd)) {
    s.valExample = cmd === 'val-example';
    if (cmd === 'val-study') s.validationId = s.visitId;
    return go('validation');
  }
  if (cmd === 'val-load' && s.page === 'validation') return $('#v-file')?.click();
  const v = s.val;
  if (!v || s.page !== 'validation' || v.example || !v.r) return;
  const invite = invitation(v.f);
  if (cmd === 'val-import') return $('#v-upload').click();
  if (cmd === 'val-form')
    return saveBlob('player-check-in-' + v.f.lock.slice(0, 10) + '.html', checkIn(invite), 'text/html');
  if (cmd === 'val-forecast') return save(v, 'forecast', v.f);
  if (cmd === 'val-invite') return save(v, 'invite', invite);
  if (cmd === 'val-report') return save(v, 'report-' + v.source, v.r);
  if (cmd === 'val-collection') return save(v, 'private-players', collection(invite, v.players));
  if (cmd === 'val-csv')
    return saveBlob(
      'gauntlet-profiles-' + v.source + '-' + v.f.lock.slice(0, 10) + '.csv',
      csv(tableRows(v.r)),
      'text/csv'
    );
  if (cmd === 'val-clear' || cmd === 'val-withdraw') {
    const one = cmd === 'val-withdraw';
    return modal(
      one ? 'Remove one player' : 'Clear this collection?',
      `<div class="stack"><p>${one ? 'Enter the full private player code. This removes both sources for this study.' : 'All answers for this study will be removed from this tab.'} Files on disk are unchanged. Replace or delete any saved copies separately.</p>
    ${one ? '<label>Player code<input id="v-code" autocomplete="off" spellcheck="false" maxlength="36"></label>' : ''}
    <div class="row">${act('close', 'Cancel', '', 'quiet')}${act(one ? 'val-remove' : 'val-empty', 'Confirm removal', '', 'primary')}</div></div>`
    );
  }
  if (cmd === 'val-remove' || cmd === 'val-empty') {
    if (!$('#modal').open) return;
    if (cmd === 'val-remove') {
      const code = $('#v-code').value.trim().toLowerCase();
      if (!suitable(code) || !v.players.some((x) => x.token === code))
        throw Error('No matching code in this collection.');
      v.players = v.players.filter((x) => x.token !== code);
    } else v.players = [];
    close();
    await paint(s, v);
  }
}
