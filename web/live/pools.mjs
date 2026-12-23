import { openPlayers } from './players.mjs';
import { api } from '../ui.mjs';
import {
  $,
  act,
  esc,
  num,
  saveBlob,
  options,
  fmtDate,
  picture,
  tag,
  write,
  notify,
  note,
  csv,
  modal,
  close,
} from './kit.mjs';
import { goals } from '../engine/fieldwork.mjs';
import { validateMix } from '../engine/population.mjs';

let timer,
  request = 0,
  last = '';

const active = (state) => ['running', 'stopping'].includes(state.phase);
const cancelTimer = () => {
  clearTimeout(timer);
  request++;
};
const metric = (title, value, hint) =>
  `<div class="measure"><span>${esc(title)}</span><strong>${esc(value)}</strong><small>${esc(hint)}</small></div>`;
const modes = (r) => ['adaptive', 'fixed'].filter((m) => r[m]);
const label = (mode) => (mode === 'adaptive' ? 'Adaptive' : 'Fixed');
const ratio = (r) => r.restarted + ' / ' + r.eligible;
const name = (s, k, v) =>
  k === 'byCard' ? s.cards.find((c) => c.slug === v)?.title || v : k === 'byGoal' ? goals[v] || v : v;
const dash = (s, k, v) => {
  const text = esc(name(s, k, v));
  if (k !== 'byCard') return text;
  const c = s.cards.find((c) => c.slug === v);
  return c
    ? `<div class="mini">${picture(c, 38)}<div><b>${esc(c.name)}</b><small>${text}${s.meta.personas.unsupported.includes(c.id) ? ' · partial' : ''}</small></div></div>`
    : text;
};
function visual(r) {
  const widths = [r.restarted, r.stopped, r.unreached + r.pending].map(
    (n) => Math.max(0, Math.min(100, (100 * n) / (r.profiles || 1))) || 0
  );
  return `<div class="outcome-strip" aria-hidden="true">${widths.map((w) => `<i style="width:${w}%"></i>`).join('')}</div>`;
}
function rows(s, r, k) {
  const keys = Object.keys(r[modes(r)[0]][k]);
  if (k === 'byCard')
    keys.sort((a, b) => s.cards.findIndex((c) => c.slug === a) - s.cards.findIndex((c) => c.slug === b));
  return keys
    .map(
      (id) =>
        `<tr><td>${dash(s, k, id)}</td>${modes(r)
          .map((mode) => {
            const x = r[mode][k][id];
            return `<td>${visual(x)}<small>${esc(x.restarted)} restarted · ${esc(x.stopped)} stopped · ${esc(x.unreached + x.pending)} open</small></td><td>${esc(ratio(x))}</td><td>${esc(x.changedGoal)} / ${esc(x.profiles)}</td>`;
          })
          .join('')}</tr>`
    )
    .join('');
}
function display(s) {
  const r = s.study;
  if (!r || s.page !== 'pools') return;
  const k = s.breakdown || 'byCard';
  const first = r[modes(r)[0]],
    b = r.matched;
  $('#poolData').innerHTML = `<section class="panel stack">
 <div class="row wrap"><div><span class="kicker">Completed · ${esc(fmtDate(r.completed))}</span><h2>${esc(r.config.name)} · ${esc(r.profiles)} ${r.profiles === 1 ? 'profile' : 'profiles'}</h2></div>
 <div class="row wrap">${act('players', 'Explore players', 'eye', 'primary')}${act('pool-feedback', 'Plan feedback', 'review', 'quiet')}${act('copy-pool', 'Use this mix', 'study', 'quiet')}${act('pool-csv', 'CSV', 'download', 'quiet')}${act('pool-json', 'JSON', 'download', 'quiet')}</div></div>
 <div class="statline">${modes(r)
   .map((m) => metric(label(m) + ' retries', ratio(r[m]), 'Resolved first choices'))
   .join('')}
 ${metric('Changed goals', first.changedGoal + ' / ' + r.profiles, label(modes(r)[0]) + ' · at least once')}
 ${b ? metric('Changed decisions', b.adaptiveOnly + b.fixedOnly + ' / ' + b.eligible, 'Resolved in both modes') : metric('Open cases', first.unreached + first.pending, 'Unresolved or pending')}</div>
 ${
   b
     ? `<h3>Which players made different choices?</h3>
 <p>Of ${esc(b.eligible)} with an ending and resolved decision in both modes, ${esc(b.bothRestarted)} restarted in both and ${esc(b.bothStopped)} stopped in both. ${esc(b.adaptiveOnly)} restarted only in adaptive mode and ${esc(b.fixedOnly)} only in fixed mode. We excluded ${esc(b.excluded)} from this comparison because they lacked a matched choice.</p>
 <p class="small">The two versions issued different controls for ${esc(b.changedInputs)} of ${esc(r.profiles)} profiles over shared active steps. Changes include both motor skill and priorities. Reaching an ending can itself depend on the mode.</p>`
     : ''
 }
 ${first.differentRecommendation !== undefined ? `<p class="small">For ${esc(first.differentRecommendation)} profiles the technique recommendation differed from current priorities alone at least once. This counts suggestions, even if no later action was possible.</p>` : ''}
 </section>
 <section id="playerPanel" class="panel" hidden></section>
 <section class="panel stack"><div class="row wrap"><h2>Where did responses differ?</h2>
 <select id="breakdown" aria-label="Compare by">${options(
   [
     ['byCard', 'Persona'],
     ['byGoal', 'Starting goal'],
     ['bySkill', 'Skill tier'],
   ],
   k
 )}</select></div>
 <p class="small">Each bar shows all profiles in a group. Retry fractions use resolved choices only. Goal changes count profiles once. Open includes missing endings and pending decisions.</p>
 <div class="table-scroll"><table class="pooltable"><thead><tr><th>Group</th>${modes(r)
   .map((m) => `<th>${label(m)}</th><th>Retries</th><th>Changed goal</th>`)
   .join('')}</tr></thead>
 <tbody>${rows(s, r, k)}</tbody></table></div>
 ${note('A simulation tests the controller under the chosen assumptions. Partial means some signature mechanics were unavailable. Small groups can produce extreme fractions.')}
 <details><summary>Study settings</summary><div class="hashes">${esc(r.scope)}<br>Seed · ${esc(r.config.seed)} · ${esc(r.config.maps)} · ${esc(r.config.steps)} steps<br>Game · ${esc(r.gameHash)}<br>Controller · ${esc(r.policyHash)}<br>Model · ${esc(r.modelHash)}</div></details></section>`;
  $('#breakdown').onchange = (e) => {
    s.breakdown = e.target.value;
    const visible = !$('#playerPanel').hidden;
    display(s);
    if (visible) openPlayers(s, '', false).catch((e) => notify(e.message, true));
    $('#breakdown').focus({ preventScroll: true });
  };
}
function exportStudy(s) {
  const r = s.study,
    items = [];
  for (const mode of modes(r))
    for (const key of ['byCard', 'byGoal', 'bySkill']) {
      for (const [id, row] of Object.entries(r[mode][key])) {
        items.push({
          source: 'simulation',
          build: r.gameHash,
          model: r.modelHash,
          study: r.config.name,
          completed: r.completed,
          seed: r.config.seed,
          mode,
          breakdown: key,
          category: id,
          label: name(s, key, id),
          ...row,
        });
      }
    }
  saveBlob('gauntlet-cohort.csv', csv(items), 'text/csv');
}
async function choose(s, id) {
  const value = await api('cohorts?id=' + encodeURIComponent(id));
  if (s.page !== 'pools' || $('#pastPools').value !== id) return;
  s.study = value;
  s.studyId = id;
  display(s);
  if (s.openStudy?.id === id) {
    const { filter, player, retry } = s.openStudy;
    s.openStudy = null;
    await openPlayers(s, filter, true, { player, retry });
  }
}
async function list(s, selected) {
  const data = await api('cohorts?list');
  if (s.page !== 'pools') return;
  const el = $('#pastPools');
  if (!data.length) {
    el.hidden = true;
    $('#poolData').innerHTML = note(
      'Complete a study to see results here. Only the current game build, controller and model are listed.'
    );
    return;
  }
  const id = data.some((m) => m.id === selected) ? selected : data[0].id;
  if (s.openStudy && id !== s.openStudy.id) {
    s.openStudy = null;
    notify('That study is unavailable on this build. Showing the latest compatible study.', true);
  }
  el.hidden = false;
  el.innerHTML = options(
    data.map((v) => [
      v.id,
      fmtDate(v.completed) + ' · ' + v.name + ' · ' + v.count + (v.matched ? ' paired' : ''),
    ]),
    id
  );
  el.onchange = () => {
    s.openStudy = null;
    $('#poolData').innerHTML = note('Opening saved study…');
    choose(s, el.value).catch((e) => notify(e.message, true));
  };
  await choose(s, id);
}

async function status(s, initial = false) {
  cancelTimer();
  const key = request;
  try {
    const v = await api('cohorts');
    if (key !== request || s.page !== 'pools') return;
    s.processing = active(v);
    const c = v.current;
    const progress = `<div class="stack"><div class="row wrap"><h3>${esc(v.name)} · ${v.done} / ${v.total} profiles</h3>${v.phase === 'stopping' ? tag('Stopping…') : act('stop-pool', 'Stop study', 'stop', 'quiet')}</div>
    <progress max="${v.total}" value="${v.done}" aria-label="Completed profiles"></progress>
    <small>${c ? (c.adapt ? 'Adaptive' : 'Fixed') + ' · group begins at ' + (c.offset + 1) + ' · ' + c.steps + ' / ' + c.limit + ' steps' : 'Preparing next group'} · ${v.matched ? 'Matched controls' : 'Single mode'}</small>
    <p class="small">This uses the game locally and continues while the server runs. Live tests are available after the study finishes.</p></div>`;
    write(
      '#studyStatus',
      s.processing
        ? progress
        : v.phase === 'stopped'
          ? note('Study stopped. Completed group files remain on disk. Incomplete studies are excluded.')
          : v.phase === 'error'
            ? note(
                'The study could not finish. Check available disk space and try the mix as a live test to inspect the game. Restart the server if your files changed.'
              )
            : ''
    );
    for (const el of [$('#runPool'), $('#matchPool')])
      el.disabled = s.processing || s.blocked || !s.readyForStudy;
    if (initial || v.id !== last) {
      last = v.id;
      await list(s, initial ? s.studyId : v.id);
    }
  } catch (e) {
    notify(e.message, true);
  } finally {
    if (key === request && s.page === 'pools')
      timer = setTimeout(() => status(s), s.processing ? 900 : 3000);
  }
}
export function pools(s) {
  cancelTimer();
  const d = s.mix;
  let ok = true;
  try {
    validateMix(d, s.meta.personas.limit);
  } catch {
    ok = false;
  }
  s.readyForStudy = ok;
  const n = d.pool || d.count;
  $('#desk').className = 'sheet';
  $('#desk').innerHTML =
    `<div class="sheet-head"><div><span class="kicker">${esc(s.meta.title)} / Population studies</span><h1>Test the full audience</h1></div>${act('mixer', 'Edit audience', 'study', 'quiet')}</div>
 <div class="stack"><section class="panel stack">
 <div class="row wrap"><div><h2>${ok ? esc(d.name) + ' · ' + n + (n === 1 ? ' profile' : ' profiles') : 'Choose a valid audience first'}</h2>
 <p class="muted">${ok ? Math.ceil(n / d.count) + (n === d.count ? ' group' : ' groups') + ' · up to ' + d.count + (d.count === 1 ? ' game' : ' games') + ' at once · ' + d.steps + ' steps · seed ' + d.seed : 'Edit the highlighted settings in Audience.'}</p></div>
 <div class="row wrap">${act('one-mode', 'Run ' + (d.adapt ? 'adaptive' : 'fixed'), 'play', 'quiet', 'id="runPool" disabled')}${act('both-modes', 'Run matched study', 'lab', 'primary', 'id="matchPool" disabled')}</div></div>
 <p>Run from group one, in order. Matched studies play each profile twice, once with learning and once with fixed preferences. Each group saves a compact summary. Choose Explore players to watch a saved group run again with live screens.</p>
 <div id="studyStatus"></div></section>
 <div class="row wrap"><h2>Saved studies</h2><select id="pastPools" aria-label="Completed studies" hidden></select></div>
 <div id="poolData" class="stack"></div></div>`;
  status(s, true);
}
export async function poolAction(s, cmd) {
  if (cmd === 'pool-csv') return exportStudy(s);
  if (cmd === 'pool-json') return saveBlob('gauntlet-cohort.json', JSON.stringify(s.study, null, 2));
  if (cmd === 'one-mode' || cmd === 'both-modes') {
    const d = validateMix(s.mix, s.meta.personas.limit),
      paired = cmd === 'both-modes';
    const n = (d.pool || d.count) * (paired ? 2 : 1);
    return modal(
      'Start ' + n + ' local game sessions?',
      `<div class="stack"><p>${esc(d.name)} · ${paired ? 'Adaptive and fixed' : 'Single mode'} · up to ${d.count} simultaneous games. This can take a long time and use significant CPU. Closing the tab leaves the study running. Stop it under Cohorts.</p>
    <p>Each completed group saves local measurements without screenshots. Only a completed study enters the comparison.</p>
    <div class="row wrap">${act('close', 'Cancel', '', 'quiet')}${act(paired ? 'confirm-both' : 'confirm-one', 'Start study', 'play', 'primary')}</div></div>`
    );
  }
  if (cmd === 'stop-pool')
    return modal(
      'Stop this study?',
      `<div class="stack"><p>Completed group files will remain on disk. A new study starts from the first group.</p>
 <div class="row wrap">${act('close', 'Continue study', '', 'quiet')}${act('confirm-stop', 'Stop study', 'stop', 'primary')}</div></div>`
    );
  if (['confirm-both', 'confirm-one', 'confirm-stop'].includes(cmd)) {
    close();
    const x = await api(
      'cohorts',
      cmd === 'confirm-stop'
        ? { action: 'stop' }
        : { action: 'start', mix: s.mix, matched: cmd === 'confirm-both' }
    );
    s.processing = active(x);
    if (s.page === 'pools') await status(s);
  }
}
