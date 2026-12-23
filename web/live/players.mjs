import { api } from '../ui.mjs';
import { retryCheck } from './retry-check.mjs';
import {
  $,
  act,
  esc,
  num,
  sign,
  csv,
  saveBlob,
  options,
  heading,
  seconds,
  picture,
  modal,
  note,
  tag,
  close,
} from './kit.mjs';
import { selectPlayers, metricStats, value, studyModes, rerunGroup } from '../engine/player-review.mjs';
import { axes, labels } from '../engine/population.mjs';
import { goals } from '../engine/fieldwork.mjs';

const pageSize = 12;
const verdict = { restarted: 'Restart', stopped: 'Stop', pending: 'Pending', unreached: 'No ending' };
const tone = { restarted: 'aqua', stopped: 'gold' };
const goalName = (k) => labels[axes.indexOf(k)] || k;
const capitalize = (key) =>
  heading(
    String(key)
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replaceAll('_', ' ')
  );
const validStudy = (s, id) => s.page === 'pools' && s.studyId === id && $('#pastPools')?.value === id;
const searchOptions = (r) => [
  ['all', 'All players'],
  ...(r.matched
    ? [
        ['changed', 'Different retry choices'],
        ['both', 'Both choices resolved'],
      ]
    : []),
  ...(r.adaptive ? [['goals', 'Changed goal']] : []),
  ...((r.adaptive || r.fixed).differentRecommendation !== undefined
    ? [['technique', 'Technique reconsidered']]
    : []),
  ['open', 'Unresolved in any mode'],
  ['restarted', (r.adaptive ? 'Adaptive' : 'Fixed') + ' restarted'],
  ['stopped', (r.adaptive ? 'Adaptive' : 'Fixed') + ' stopped'],
];
const selector = (id, title, opts, current) =>
  `<label>${esc(title)}<select id="${id}">${options(opts, current)}</select></label>`;
const caption = (text, n) => `<span>${esc(text)} <b>${esc(n)}</b></span>`;

function row(s, p, field, modes) {
  const card = s.cards.find((c) => c.slug === p.card);
  const a = p.adaptive || p.fixed;
  const view = modes
    .map((mode) => {
      const d = p[mode];
      const label = verdict[d.first],
        time = seconds(d.firstMs ?? d.ms);
      return `<td>${tag(label, tone[d.first] || '')}<small>${time} · ${esc(d.driver || 'at cutoff')}</small></td>`;
    })
    .join('');
  const numbers = modes.map((m) => value(p, m, field));
  const delta = numbers.length === 2 && numbers.every((n) => n !== null) ? numbers[0] - numbers[1] : null;
  return `<tr><td><div class="mini">${card ? picture(card, 38) : ''}<div><b>${p.number} · ${esc(p.name)}</b><small>${esc(p.lens)} · ${esc(p.tier)}${p.partial ? ' · partial' : ''}</small></div></div></td>
  <td><b>${esc(goalName(p.initialGoal))} → ${esc(goalName(a.finalGoal))}</b><small>${a.goals} ${a.goals === 1 ? 'switch' : 'switches'} · skill ${sign(a.skillGain)}${a.recommendation != null ? ' · technique ↗' : ''}</small></td>
  ${view}
  ${field ? `<td>${numbers.map((n) => num(n, 2)).join(' / ')}${delta !== null ? `<small>Δ ${sign(delta)}</small>` : ''}</td>` : ''}
  <td>${act('profile:' + p.number, 'Inspect', 'eye', 'quiet', `aria-label="Inspect player ${p.number}, ${esc(p.name)}"`)}</td></tr>`;
}

function show(s) {
  const v = s.playersState;
  const box = $('#playerList');
  if (!box || !validStudy(s, v.id)) return;
  const modes = studyModes(s.study),
    field = v.field;
  const matched = modes.length === 2;
  const filtered = selectPlayers(v.players, v);
  if (v.order !== 'number' && field) {
    const key = (p) => {
      const a = value(p, modes[0], field),
        f = value(p, 'fixed', field);
      if (v.order === 'gap') return a == null || f == null ? -Infinity : Math.abs(a - f);
      return a == null ? -Infinity : v.order === 'high' ? a : -a;
    };
    filtered.sort((a, b) => key(b) - key(a) || a.number - b.number);
  }
  v.filtered = filtered;
  const last = Math.max(0, Math.floor((filtered.length - 1) / pageSize));
  v.page = Math.min(last, Math.max(0, v.page));
  const from = v.page * pageSize,
    items = filtered.slice(from, from + pageSize);
  const stats = field && metricStats(filtered, modes, field);
  const description = field
    ? `<div class="playerStats">${caption('Measured', stats.n + ' / ' + filtered.length)}
    ${modes.map((m) => caption(heading(m) + ' mean', num(stats.means[m], 2))).join('')}
    ${matched ? caption('Adaptive higher / same / lower', stats.greater + ' / ' + stats.same + ' / ' + stats.lower) : ''}</div>`
    : '';
  const title = `<span role="status">${filtered.length ? `${from + 1}–${from + items.length} of ${filtered.length}` : 'No matching'} ${filtered.length === 1 ? 'player' : 'players'}</span>`;
  const nav = `<div class="row wrap">${title}<div class="row tight wrap">${act('player-csv', 'Filtered CSV', 'download', 'quiet', filtered.length ? '' : 'disabled')}${act('players-prev', 'Back', 'back', 'quiet', v.page ? '' : 'disabled')}${act('players-next', 'Next', 'right', 'quiet', v.page < last ? '' : 'disabled')}</div></div>`;
  box.innerHTML =
    description +
    nav +
    (items.length
      ? `<div class="table-scroll"><table class="playerTable"><thead><tr><th>Profile</th><th>${heading(modes[0])} goals</th>${modes.map((m) => `<th>${heading(m)} choice</th>`).join('')}${field ? `<th>${esc(capitalize(field))}${matched ? ' · A / F' : ''}</th>` : ''}<th>Details</th></tr></thead>
   <tbody>${items.map((p) => row(s, p, field, modes)).join('')}</tbody></table></div>`
      : note('Try another search or clear a filter.'));
  const mode = modes[0],
    check = $('#cohortCheck');
  const votes = filtered.map((p) => ({ number: p.number, name: p.name, ...p[mode] }));
  retryCheck(check, votes, {
    study: v.id,
    mode,
    expanded: !!check.querySelector('details[open]'),
    link: (n) => 'profile:' + n,
  });
}
function editor(s) {
  const v = s.playersState,
    r = s.study,
    first = r.adaptive || r.fixed,
    fields = v.fields;
  const form = `<div class="playerFilters">
   <label>Player or number<input type="search" maxlength="80" placeholder="Name, approach or #" id="findPlayer" value="${esc(v.text)}"></label>
   ${selector('playerFilter', 'Behavior', searchOptions(r), v.filter)}
   ${selector('playerGoal', 'Starting goal', [['', 'All goals'], ...Object.keys(first.byGoal).map((k) => [k, goals[k] || k])], v.goal)}
   ${selector('playerSkill', 'Skill', [['', 'All levels'], ...Object.keys(first.bySkill).map((k) => [k, k])], v.tier)}
   ${
     fields.length
       ? selector(
           'playerMetric',
           'First attempt',
           fields.map((f) => [f, capitalize(f)]),
           v.field
         ) +
         selector(
           'playerOrder',
           'Order',
           [
             ['number', 'Profile number'],
             ...(r.matched ? [['gap', 'Largest difference']] : []),
             ['high', r.adaptive ? 'Adaptive high first' : 'Fixed high first'],
             ['low', r.adaptive ? 'Adaptive low first' : 'Fixed low first'],
           ],
           v.order
         )
       : ''
   }
  </div>`;
  $('#playerPanel').innerHTML = `<div class="stack">
    <div class="row wrap"><h2>Individual players</h2>${act('reset-players', 'Reset filters', 'retry', 'textbtn')}</div>${form}
    <p class="small">${fields.length ? 'Measurements use the first ending or the last observation before cutoff. ' : ''}${r.matched && fields.length ? 'A / F shows adaptive and fixed values. Means include the same players with readings in both modes. ' : ''}Goal changes and skill gains span the full session. Inspect a player to watch their group run again.</p>
    <div id="cohortCheck" hidden></div><div id="playerList" class="stack tight"></div></div>`;
  for (const [id, key] of Object.entries({
    findPlayer: 'text',
    playerFilter: 'filter',
    playerGoal: 'goal',
    playerSkill: 'tier',
    playerMetric: 'field',
    playerOrder: 'order',
  })) {
    const el = $('#' + id);
    if (el)
      el.oninput = () => {
        v[key] = el.value;
        v.page = 0;
        show(s);
      };
  }
  show(s);
}
export async function openPlayers(s, filter = '', scroll = true, { player, retry } = {}) {
  const id = s.studyId,
    box = $('#playerPanel');
  if (!validStudy(s, id) || !box) return;
  box.hidden = false;
  if (scroll) box.scrollIntoView({ block: 'start' });
  if (s.playersState?.id !== id) {
    box.innerHTML = note('Reading saved groups…');
    let result;
    try {
      result = await api('cohorts?players&id=' + encodeURIComponent(id));
    } catch (e) {
      if (box.isConnected) box.innerHTML = note('Could not read the original group files. ' + e.message);
      return;
    }
    if (!validStudy(s, id) || !box.isConnected) return;
    if (result?.id !== id || result.players?.length !== s.study.profiles) {
      box.innerHTML = note(
        'Individual results are unavailable. Open this study on the current local server.'
      );
      return;
    }
    const players = result.players,
      modes = studyModes(s.study);
    const fields = [
      ...new Set(players.flatMap((p) => modes.flatMap((m) => Object.keys(p[m].metrics)))),
    ].filter(Boolean);
    s.playersState = { id, players, fields };
    filter = filter || 'all';
  }
  const v = s.playersState;
  if (filter)
    Object.assign(v, {
      page: 0,
      field: v.fields[0] || '',
      order: 'number',
      text: '',
      goal: '',
      tier: '',
      filter: searchOptions(s.study).some(([k]) => k === filter) ? filter : 'all',
    });
  editor(s);
  if (scroll) $('#findPlayer').focus({ preventScroll: true });
  if (retry && $('#cohortCheck details')) $('#cohortCheck details').open = true;
  if (Number.isSafeInteger(player) && player > 0) {
    const selected = v.filtered.find((p) => p.number === player);
    if (selected) inspect(s, selected);
  }
}

function inspect(s, p) {
  const r = s.study,
    modes = studyModes(r),
    card = s.cards.find((c) => c.slug === p.card);
  const actions = modes
    .map((m) => {
      const d = p[m];
      return `<div class="playerRead"><div class="row wrap"><h3>${heading(m)}</h3>${tag(verdict[d.first], tone[d.first] || '')}</div>
      <p>${esc(d.driver || 'No ending observed')}${d.margin != null ? ' · margin ' + sign(d.margin) : ''} · ${seconds(d.firstMs ?? d.ms)}</p>
      <small>${d.goals} goal changes · skill ${sign(d.skillGain)} · peak friction ${num(d.peakFriction)} · ${d.discoveries} discoveries</small>
      ${d.terms ? `<details><summary>Signed terms</summary>${d.terms.map(([k, x]) => `<div class="row small"><span>${esc(k)}</span><b>${sign(x)}</b></div>`).join('')}</details>` : ''}
      ${d.recommendation != null ? `<small>First recommendation change at step ${d.recommendation}</small>` : ''}</div>`;
    })
    .join('');
  const selected = p[modes[0]],
    v = s.playersState;
  const bars = axes
    .map((k, i) => {
      const a = p.initial[k],
        b = selected.final[k];
      return `<div><span>${labels[i]}</span><span class="barMove"><i style="width:${Math.min(100, Math.max(0, Number(b)))}%"></i><em style="left:${Number(a)}%"></em></span>
    <span>${num(a)} → ${num(b)}</span></div>`;
    })
    .join('');
  const metricRows = v.fields
    .map(
      (k) =>
        `<tr><td>${esc(capitalize(k))}</td>${modes.map((m) => `<td>${num(value(p, m, k), 3)}</td>`).join('')}</tr>`
    )
    .join('');
  const width = r.config.count;
  const group = Math.floor((p.number - 1) / width);
  const size = Math.min(width, r.profiles - group * width);
  const blocked = s.blocked || s.processing;
  const can = width <= s.meta.personas.limit;
  const launch = blocked
    ? note('Finish the current test before starting this group.')
    : !can
      ? note('This study used a larger group. Open the server with that screen limit.')
      : `<p>Start ${size} local ${size === 1 ? 'game' : 'games'} with the saved assignments. Screen ${1 + ((p.number - 1) % width)} will be selected. This saves a new recording. The original study stays intact.</p>
    <div class="row wrap">${modes.map((mode, i) => act('rerun:' + p.number + ':' + mode, 'Watch ' + mode, 'play', i ? 'quiet' : 'primary')).join('')}</div>`;
  modal(
    `${p.number} · ${p.name}`,
    `<div class="stack"><div class="mini">${card ? picture(card, 56) : ''}<div><h3>${esc(p.lens)} · ${esc(p.setting)}</h3>
    <small>${esc(card?.title || p.card)} · ${esc(p.tier)} · skill ${num(p.skill)} · game seed ${p.gameSeed}</small></div></div>
    <div class="playerReadings">${actions}</div>
    ${r.matched ? `<p class="small">${p.firstInput == null ? 'Both versions issued the same controls over shared active steps.' : 'The first different input came at step ' + p.firstInput + '.'} The driver is the largest term supporting the modeled decision.</p>` : ''}
    <div class="stack tight">${launch}</div>
    <h3>${heading(modes[0])} preferences · start → end</h3><div class="playerBars">${bars}</div>
    ${metricRows ? `<details><summary>All first-attempt measurements</summary><div class="table-scroll"><table><thead><tr><th>Metric</th>${modes.map((m) => `<th>${heading(m)}</th>`).join('')}</tr></thead><tbody>${metricRows}</tbody></table></div></details>` : ''}
    ${note('Full-session changes may include later attempts. Repeating the group tests the saved starting conditions. A fresh run can differ if the game or browser is nondeterministic.')}
    </div>`
  );
  v.selected = p.number;
}
function exportPlayers(s, v) {
  const r = s.study;
  const rows = v.filtered.flatMap((p) =>
    studyModes(r).map((mode) => {
      const d = p[mode];
      const extra = (prefix, values) =>
        Object.fromEntries(Object.entries(values).map(([key, n]) => [prefix + key, n]));
      return {
        source: 'simulation',
        study: v.id,
        build: r.gameHash,
        model: r.modelHash,
        controller: r.policyHash,
        seed: r.config.seed,
        profile: p.number,
        card: p.card,
        cell: p.cell,
        approach: p.lens,
        setting: p.setting,
        tier: p.tier,
        initialSkill: p.skill,
        gameSeed: p.gameSeed,
        partial: p.partial,
        mode,
        initialGoal: p.initialGoal,
        finalGoal: d.finalGoal,
        firstChoice: d.first,
        firstChoiceMs: d.firstMs,
        margin: d.margin,
        driver: d.driver,
        lastMs: d.ms,
        skillGain: d.skillGain,
        goalChanges: d.goals,
        peakFriction: d.peakFriction,
        discoveries: d.discoveries,
        firstDifferentRecommendation: d.recommendation,
        firstInputDifference: p.firstInput,
        ...extra('term_', Object.fromEntries(d.terms || [])),
        ...extra('start_', p.initial),
        ...extra('end_', d.final),
        ...extra('first_', d.metrics),
      };
    })
  );
  saveBlob('gauntlet-players.csv', csv(rows), 'text/csv');
}
export function playerReview(s, cmd, id, mode, start) {
  if (cmd === 'players') return openPlayers(s);
  if (cmd === 'reset-players') return openPlayers(s, 'all', false);
  const v = s.playersState;
  if (!v || !validStudy(s, v.id)) return;
  if (cmd === 'player-csv') return exportPlayers(s, v);
  if (cmd === 'players-prev' || cmd === 'players-next') {
    v.page += cmd === 'players-prev' ? -1 : 1;
    show(s);
    $('#playerList').scrollIntoView({ block: 'start' });
    return;
  }
  const p = v.players[id - 1];
  if (!p || p.number !== id) return;
  if (cmd === 'profile') return inspect(s, p);
  if (cmd === 'rerun' && v.selected === id && $('#modal').open) {
    const { config, focus } = rerunGroup(s.study, p, mode, s.cards, s.meta);
    close();
    return start('start', config, focus);
  }
}
