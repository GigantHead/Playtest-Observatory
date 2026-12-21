import { BUILDS, HZ } from './engine/course.mjs';
import { settings, DEFAULT } from './engine/session.mjs';
import { JOBS, PROFILES, CONTROLLERS, SKILLS, TRAITS, MOVE, LEARNED } from './engine/pilots.mjs';
import { eventsCSV, runCSV, runReport } from './engine/outputs.mjs';
import { packet, localReview, checkReview, botLink } from './engine/review.mjs';
import {
  $,
  $$,
  field,
  select,
  actor,
  badge,
  btn,
  ib,
  esc,
  icon,
  stamp,
  num,
  mark,
  empty,
  api,
  dialog,
  toast,
  close,
  info,
  saveBlob,
} from './ui.mjs';
import { typeTitle, eventLine } from './room.mjs';
import { rolesHTML, bindRoles } from './roster.mjs';
import { challengePair } from './engine/profiles.mjs';

const numberField = (label, key, current, min, max) =>
  field(
    label,
    key,
    `<input id="${key}" type="number" min="${min}" max="${max}" value="${current}" required>`
  );
const textField = (label, key, current, max) =>
  field(label, key, `<input id="${key}" value="${esc(current)}" maxlength="${max}">`);
let currentLog, review, design;

function planner(config) {
  design = structuredClone(config);
  const c = design;
  const profileChoices = { none: 'No comparison', ...PROFILES };
  const skills = { mixed: 'Mixed skills', ...Object.fromEntries(SKILLS.map((s, i) => [i, s.title])) };
  dialog(
    'Design a playtest',
    `<div class="stack" id="testForm">
    <div class="stack">
      <div class="panel-title"><h3>${icon('target')} Audience and question</h3>
        ${btn('challenge-pair', 'Load challenge example', 'target', 'small ghost')}</div>
      <div class="group three">
        ${field('Primary audience', 'p0', select('p0', PROFILES, c.profiles[0]))}
        ${field('Comparison 1', 'p1', select('p1', profileChoices, c.profiles[1] ?? 'none'))}
        ${field('Comparison 2', 'p2', select('p2', profileChoices, c.profiles[2] ?? 'none'))}
      </div>
      ${textField('Who is this game for?', 'audience', c.audience, 220)}
      ${textField('What should this test tell you?', 'question', c.question, 180)}
      <details class="block" id="traitDetails"><summary>Adjust the preference profiles</summary>
        <div class="stack" id="traits"></div>
        <p class="note">These are policy settings from 0 to 100. The first four affect trajectory search, the neural pilots and reactive steering. This game cannot test social play or story. They are recorded for future studies.</p>
      </details>
    </div><hr>
    <div class="stack">
      <h3>${icon('sliders')} Test conditions</h3>
      <div class="group three">
        ${field('Sky Relay version', 'build', select('build', BUILDS, c.build))}
        ${field('Controller', 'controller', select('controller', CONTROLLERS, c.controller))}
        ${field('Assignment', 'job', select('job', JOBS, c.job))}
      </div>
      <div class="group four">
        ${numberField('Pilots · 1 to 12', 'count', c.count, 1, 12)}
        ${field('Control skill', 'skill', select('skill', skills, c.skill))}
        ${numberField('Course seed', 'seed', c.seed, 0, 2147483647)}
        ${numberField('Duration in seconds', 'seconds', c.seconds, 5, 180)}
      </div>
      ${rolesHTML(c.roster?.length)}
      <details><summary>Route and presentation</summary><div class="group two">
       ${numberField('Gates per course', 'length', c.length, 1, 60)}
       ${field('Landscapes', 'themes', select('themes', { varied: 'Vary across screens', paired: 'Match across audiences' }, c.themes))}
      </div></details>
      <div class="block"><p id="preview"></p><p id="pairNote"></p></div>
    </div>
    <label class="control-row note"><input id="keepCurrent" type="checkbox"/>Save the current recording before starting</label>
   </div>`,
    btn('reset-design', 'Defaults', '', 'ghost') +
      `<div class="spacer"></div>` +
      btn('cancel', 'Cancel') +
      btn('start-design', 'Start test', 'play', 'primary'),
    'wide'
  );
  for (const k of Object.keys(PROFILES)) c.traits[k] ??= [...PROFILES[k].values];
  const roles = bindRoles(c);
  $('#testForm').getRoster = roles.collect;
  function refresh() {
    const profiles = [0, 1, 2].map((i) => $('#p' + i).value).filter((k) => k !== 'none');
    const count = Number($('#count').value);
    const ctrl = $('#controller').value;
    const job = $('#job').value;
    $('#skill').disabled = job === 'opening';
    if (job === 'opening' && !$('#assign').checked) $('#skill').value = '0';
    const build = BUILDS[$('#build').value];
    $('#preview').textContent =
      build.note +
      ' ' +
      (ctrl === 'search'
        ? 'Search tests three controls before each input.'
        : LEARNED.includes(ctrl)
          ? {
              neural: 'Learned on the original course.',
              adapted: 'Learned on four courses with corrections from trajectory search.',
              varied: 'Learns the target and steering on many preference combinations.',
              guided: 'An explicit profile rule chooses the target. A local network steers.',
            }[ctrl] + ' Choose Audience behavior or First encounter.'
          : ctrl === 'reflex'
            ? 'Reactive steering uses only the current target.'
            : 'This baseline ignores preferences.');
    const balance = count % profiles.length === 0;
    $('#pairNote').className = 'note' + (balance ? '' : ' warn');
    $('#pairNote').textContent = balance
      ? 'Each profile gets ' + count / profiles.length + ' pilots. Columns share seed and ability.'
      : 'Uneven groups. Choose a multiple of ' + profiles.length + ' for balanced comparisons.';
    c.profiles = profiles;
    roles.refresh();
    $('#traits').innerHTML = [...new Set(profiles)]
      .map(
        (key) => `<div><h3 style="color:${PROFILES[key].color}">${PROFILES[key].title}</h3>
      <p>Template goal · ${PROFILES[key].aim}</p>
      <div class="group three">
      ${TRAITS.map((label, i) =>
        field(
          label + ' · <output id="out-' + key + i + '">' + c.traits[key][i] + '</output>',
          'trait-' + key + i,
          `<input id="trait-${key}${i}" data-dim="${i}" data-key="${key}" type="range" min="0" max="100" value="${c.traits[key][i]}">`
        )
      ).join('')}
     </div></div>`
      )
      .join('');
    const enabled = new Set(profiles).size === profiles.length && count >= profiles.length;
    $('[data-do="start-design"]').disabled = !enabled;
    if (!enabled) {
      $('#pairNote').className = 'warn note';
      $('#pairNote').textContent =
        count < profiles.length
          ? 'Include at least one pilot per audience.'
          : 'Choose different comparison profiles or remove one.';
    }
  }
  $('#traits').oninput = (e) => {
    const { key, dim } = e.target.dataset;
    c.traits[key][Number(dim)] = Number(e.target.value);
    $('#out-' + key + dim).textContent = e.target.value;
  };
  $('#testForm').onchange = (e) => {
    if (e.target.id === 'p0') {
      const prev = c.profiles[0];
      for (const name of ['p1', 'p2'])
        if ($('#' + name).value === e.target.value) $('#' + name).value = prev;
      if ([DEFAULT.audience, PROFILES[prev].aim, ''].includes($('#audience').value))
        $('#audience').value = PROFILES[e.target.value].aim;
    }
    if (e.target.type !== 'range') refresh();
  };
  refresh();
}

function showExport(run) {
  dialog(
    'Export recording',
    `<div class="stack">
    <p>${run.pilots.length} pilots · ${num(run.events.length)} events · ${stamp(run.ticks)} recorded · ${esc(run.status)}</p>
    <div class="group two">
      ${
        btn('save-json', 'Full replay · JSON', 'download', 'primary') +
        btn('save-brief', 'Report · Markdown', 'book') +
        btn('save-table', 'Pilot metrics · CSV', 'bars') +
        btn('save-events', 'All events · CSV', 'log')
      }
    </div>
    <p>The JSON contains inputs, evidence and the final states. Reopen it from History. Exports include your test settings. Review them before sharing.</p></div>`,
    btn('cancel', 'Done')
  );
}
function reviewUI(run) {
  const p = packet(run),
    local = localReview(run, p);
  review = { run, p };
  dialog(
    'Evidence review',
    `<div class="stack">
    <div class="block stack">
      <div class="panel-title"><h3>${icon('target')} Local rule check</h3>${mark(local.verdict)}</div>
      <p>${esc(local.observation)}</p>
      <p><b>Next test</b> · ${esc(local.next)}</p>
      <div class="btn-row">${local.evidence.map((id) => btn('event:' + id, id, 'eye', 'small')).join('')}</div>
      <span class="note">Generated from measurements. This is a rule-based suggestion.</span>
    </div>
    <div class="panel-title"><h3>${icon('send')} Grok Bot draft</h3><small>${p.draft.length} / 1,000 characters</small></div>
    <textarea rows="6" id="draft" readonly aria-label="Grok review draft">${esc(p.draft)}</textarea>
    <p class="note">Only the text above goes into the link. Enter the final ID from your bot's link, or leave blank to open your primary bot. The app fills an empty composer. Check the destination and send it yourself.</p>
    <div class="control-row"><input class="grow" id="botId" placeholder="Bot ID · optional" aria-label="Grok Bot ID" autocomplete="off">
      ${btn('copy', 'Copy', 'copy') + btn('draft', 'Open draft', 'send')}</div>
    <details class="block" id="pasteBox"><summary>Import a reply</summary>
      <p>Paste just the JSON response. The run and supplied event IDs must match. A valid response remains a reviewer opinion.</p>
      <textarea aria-label="Review response JSON" id="reviewText" rows="5" style="width:100%;margin:10px 0" maxlength="5000"></textarea>
      ${btn('import-review', 'Check response', 'check')}</details>
    ${
      info.provider
        ? `<details class="block"><summary>Optional ${esc(info.provider.provider)} review · ${esc(info.provider.model)}</summary>
      <p>${info.provider.remote ? 'This sends the instruction and summary in the draft above to a paid external API. Billing and retention terms apply.' : 'This sends a structured job to Ollama on this computer. Confirm the chosen model is local and cloud routing is off.'} No game files, design question or custom audience description are sent. This will make one request.</p>
      ${btn('ask', info.provider.remote ? 'Send one paid request' : 'Run local model', 'send', '')}</details>`
        : '<p class="note">Model APIs are off. Use the draft for an existing bot. Local Ollama, Grok and OpenAI reviews require an explicit server launch option.</p>'
    }
    <div id="reviewResult"></div>
   </div>`,
    btn('cancel', 'Done'),
    'wide'
  );
}
function showReview(v, source, usage) {
  checkReview(v, review.p);
  review.result = v;
  review.source = source;
  $('#reviewResult').innerHTML = `<div class="stack block">
    <h3>Reviewer opinion · ${esc(source)} ${mark(v.verdict)}</h3>
      <p>${esc(v.observation)}</p><p>${esc(v.next)}</p>
      <p class="note">Check the interpretation against the cited measurements. Matching IDs establish only that the events exist.</p>
      ${review.p.facts
        .filter((f) => v.evidence.includes(f.id))
        .map((f) => `<div class="mono">${esc(f.text)}</div>`)
        .join('')}
      <p class="note">Citations · ${esc(v.evidence.join(', ') || 'None')}
      ${usage ? ` · Tokens ${usage.input ?? '—'} in / ${usage.output ?? '—'} out` : ''}</p>
    ${btn('keep-review', 'Save opinion with recording', 'save', 'primary')}</div>`;
  $('#reviewResult').scrollIntoView({ block: 'nearest' });
}
export async function open(cmd, arg, app, A) {
  if (cmd === 'design') return planner(app.s.config);
  if (cmd === 'restart')
    return dialog(
      'Restart this test?',
      `<p>This begins a fresh run on the same seeds. Save a copy if you want to keep the current inputs.</p>`,
      btn('cancel', 'Cancel', '', 'ghost') +
        btn('repeat', 'Restart', 'retry') +
        btn('save-repeat', 'Save and restart', 'save', 'primary')
    );
  if (cmd === 'log') return logView(app, true);
  if (cmd === 'latest') return inspect(app.s.lanes[app.focus]?.decision?.id ?? 'E0', app);
  if (cmd === 'event') return inspect(arg, app);
  if (cmd === 'export') return showExport(A.recording());
  if (cmd === 'review') {
    const run = A.recording();
    if (!run.ticks)
      return dialog(
        'Review',
        empty('Nothing to review yet', 'Start the run to collect evidence.'),
        btn('cancel', 'Close')
      );
    return reviewUI(run);
  }
}
export async function act(cmd, arg, el, app, A) {
  if (cmd === 'rescue') return (await import('./rescue.mjs')).showRescue(A.recording(), arg);
  if (cmd === 'start-design') {
    const config = collect();
    if (!config) return;
    if ($('#keepCurrent').checked && app.s.t) await A.save(A.recording(), true);
    return A.begin(config);
  }
  if (cmd === 'reset-design') return planner(DEFAULT);
  if (cmd === 'challenge-pair') {
    planner({ ...DEFAULT, ...challengePair });
    $('#traitDetails').open = true;
    return;
  }
  if (cmd === 'repeat' || cmd === 'save-repeat') {
    if (cmd === 'save-repeat' && app.s.t) await A.save(A.recording(), true);
    return A.begin(app.s.config);
  }
  if (cmd === 'back-log') return logView(app, false);
  if (cmd === 'jump-event' || cmd === 'before') {
    const event = A.recording().events[Number(arg.slice(1)) - 1];
    app.focus = event.agent;
    await A.go('room');
    A.seek(Math.max(0, event.t - (cmd === 'before' ? 2 * HZ : 0)));
    return;
  }
  if (['save-table', 'save-events', 'save-json', 'save-brief'].includes(cmd)) {
    const r = A.recording(),
      name = 'sky-relay-' + r.id.slice(0, 8) + '-' + r.ticks;
    if (cmd === 'save-table') saveBlob(name + '-pilots.csv', runCSV(r), 'text/csv');
    if (cmd === 'save-events') saveBlob(name + '-events.csv', eventsCSV(r), 'text/csv');
    if (cmd === 'save-json') saveBlob(name + '.json', JSON.stringify(r));
    if (cmd === 'save-brief') saveBlob(name + '.md', runReport(r), 'text/markdown');
    return;
  }
  if (cmd === 'copy') {
    await navigator.clipboard.writeText(review.p.draft);
    el.textContent = 'Copied';
  }
  if (cmd === 'draft') window.location.assign(botLink(review.p, $('#botId').value));
  if (cmd === 'import-review') {
    let data;
    try {
      data = JSON.parse($('#reviewText').value);
    } catch {
      throw Error('Paste a valid JSON object without Markdown formatting.');
    }
    showReview(data, 'pasted');
  }
  if (cmd === 'ask') {
    el.disabled = true;
    const original = el.textContent,
      job = review;
    el.textContent = 'Waiting for response…';
    try {
      const file = await A.save(job.run, true);
      if (!el.isConnected || job !== review || !$('#popup').open) return;
      const answer = await api('ask', { file, approved: job.p.draft });
      if (el.isConnected && job === review) showReview(answer.review, info.provider.provider, answer.usage);
    } finally {
      el.disabled = false;
      el.textContent = original;
    }
  }
  if (cmd === 'keep-review') {
    const current = review;
    const file = await A.save(current.run, true);
    await api('review', { file, review: current.result, source: current.source });
    close();
    toast('Reviewer opinion saved in History.');
  }
}
function collect() {
  const values = {};
  for (const key of ['count', 'seed', 'length', 'seconds']) {
    const input = $('#' + key);
    if (!input.checkValidity()) {
      input.reportValidity();
      return;
    }
    values[key] = Number(input.value);
  }
  for (const key of ['build', 'controller', 'job', 'skill', 'themes', 'question', 'audience'])
    values[key] = $('#' + key).value;
  return settings({ ...design, ...values, roster: $('#testForm').getRoster() });
}
function logView(app, reset) {
  if (reset || !currentLog)
    currentLog = { pilot: app.focus == null ? 'any' : String(app.focus), kind: 'any', q: '', limit: 100 };
  const s = app.s,
    l = currentLog;
  const all = app.source?.events ?? s.events;
  const pilots = Object.fromEntries(s.lanes.map((x) => [x.a.id, x.a.name]));
  dialog(
    'Event log',
    `<div class="stack">
    <div class="control-row">
      <input type="search" id="logSearch" aria-label="Search event log" placeholder="Event ID, gate, crystal…" class="grow" value="${esc(l.q)}">
      <select id="logPilot" aria-label="Filter by pilot">${selectOptions({ any: 'All pilots', ...pilots }, l.pilot)}</select>
      <select id="logKind" aria-label="Filter by event">${selectOptions({ any: 'All events', ...typeTitle }, l.kind)}</select>
    </div><span class="note" id="matches"></span>
    <div id="events"></div><div id="moreLog"></div>
   </div>`,
    btn('save-events', 'Events CSV', 'download') + btn('cancel', 'Close'),
    'wide'
  );
  function display() {
    const q = l.q.trim().toLowerCase();
    const list = all
      .filter(
        (e) =>
          (l.pilot === 'any' || e.agent === Number(l.pilot)) &&
          (l.kind === 'any' || e.type === l.kind) &&
          (!q ||
            (e.id + ' ' + e.title + ' ' + pilots[e.agent] + ' ' + JSON.stringify(e.data))
              .toLowerCase()
              .includes(q))
      )
      .reverse();
    $('#matches').textContent =
      num(list.length) + ' of ' + num(all.length) + ' events · Newest first · 30 ticks per second';
    $('#events').innerHTML = list.length
      ? list
          .slice(0, l.limit)
          .map((e) => eventLine(e, s, true))
          .join('')
      : empty('No matching events', 'Try another filter.');
    $('#moreLog').innerHTML =
      list.length > l.limit ? '<button type="button" id="showMore">Show 100 more</button>' : '';
    if ($('#showMore'))
      $('#showMore').onclick = () => {
        l.limit += 100;
        display();
      };
  }
  $('#logSearch').oninput = (e) => {
    l.q = e.target.value;
    l.limit = 100;
    display();
  };
  $('#logPilot').onchange = (e) => {
    l.pilot = e.target.value;
    l.limit = 100;
    display();
  };
  $('#logKind').onchange = (e) => {
    l.kind = e.target.value;
    l.limit = 100;
    display();
  };
  display();
}
function selectOptions(items, chosen) {
  return Object.entries(items)
    .map(([k, v]) => `<option value="${k}" ${k === chosen ? 'selected' : ''}>${esc(v)}</option>`)
    .join('');
}
function inspect(id, app) {
  const list = app.source?.events ?? app.s.events;
  const e = list[Number(id.slice(1)) - 1];
  if (!e)
    return dialog(
      'Event details',
      empty('No input yet', 'Advance at least one tick to record an input.'),
      btn('cancel', 'Close')
    );
  const a = app.s.lanes[e.agent].a;
  const prev = list
    .slice(0, Number(id.slice(1)))
    .reverse()
    .find((item) => item.agent === e.agent && item.type === 'decision');
  const d = prev?.data;
  const options = d?.alternatives
    ?.map(
      (o) => `<div class="block"><small>${MOVE[o.move + 1]}</small><h2>${num(o.cost, 2)}
    ${o.move === d.intended ? mark('Plan', 'ok') : ''}</h2></div>`
    )
    .join('');
  dialog(
    'Evidence · ' + e.id,
    `<div class="stack">
    <div class="hstack flexwrap">${actor(a)}${badge(a)}<div class="spacer"></div>
      <span class="time">${stamp(e.t)} · tick ${e.t}</span></div>
    <h2>${icon(e.type === 'crash' ? 'crash' : 'target')} ${esc(e.title)}</h2>
    ${
      e.type === 'crash'
        ? `<div class="panel-title block"><div><h3>Could a different input have saved this flight?</h3>
      <p>Check legal controls from the last seven decisions.</p></div>${btn('rescue:' + e.id, 'Try alternatives', 'lab', 'primary')}</div>`
        : ''
    }
    ${
      d
        ? `<div class="block stack"><h3>Last input · ${prev.id} · ${esc(d.label)}</h3><p>${esc(d.rationale)}</p>
      ${options ? `<div class="group three">${options}</div><p class="note">Lower route cost wins. A simulated slip may change the executed input.</p>` : ''}
      ${
        d.modelScores
          ? `<div class="group three">${d.modelScores.map((v, i) => `<div class="block"><small>${MOVE[i]}</small><h2>${num(v * 100)}%</h2></div>`).join('')}</div>
      <p class="note">Model scores describe imitation of simulated actions. They are unrelated to human preference probabilities.</p>`
          : ''
      }
      <p>Observed ship Y ${num(d.shipY)} px · Target Y ${num(d.targetY)} px · Command interval ${d.ticks} ticks</p></div>`
        : ''
    }
    <details ${e.type !== 'decision' ? 'open' : ''}><summary>Recorded fields</summary><pre>${esc(JSON.stringify(e.data, null, 2))}</pre></details>
    <p class="note">Pilot seed ${a.seed} · Policy evidence for one simulated decision. Seeking reconstructs the game from recorded controls.</p>
    </div>`,
    btn('back-log', 'Event log', 'log', 'ghost') +
      `<div class="spacer"></div>` +
      btn('jump-event:' + id, 'At event', 'target') +
      btn('before:' + id, '2s before', 'step', 'primary')
  );
}
