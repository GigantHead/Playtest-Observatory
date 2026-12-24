import { agentLabel, newPlan } from './agents.mjs';
import {
  $,
  $$,
  icon,
  esc,
  num,
  act,
  tiny,
  picture,
  options,
  tag,
  text,
  write,
  pc,
  sign,
  seconds,
  modal,
  note,
  saveBlob,
  notify,
  openFile,
} from './kit.mjs';
import {
  labels,
  tiers,
  presets,
  defaults,
  buildRoster,
  fromPlan,
  sum,
  validateMix,
  MAX_POOL,
} from '../engine/population.mjs';

const field = (label, id, value, min, max, extra = '') =>
  `<label class="amount">${esc(label)}<input id="${id}" type="number" min="${min}" max="${max}" value="${value}" ${extra}></label>`;
const ranges = (label, id, value, min, max) =>
  `<label class="slider" for="${id}"><span>${esc(label)}</span><input type="range" id="${id}" min="${min}" max="${max}" value="${value}"><output for="${id}" id="out-${id}">${sign(value)}</output></label>`;

function visual(c, i, m) {
  return `<article id="member-${i}" class="member">
 <button class="character" data-cmd="details:${i}" aria-label="Edit ${esc(c.name)} and play styles">
   ${picture(c, 76)}
   <span><strong>${esc(c.name)}</strong><span>${esc(c.title)}</span></span>
   <span id="share-${i}" class="small"></span>
 </button>
 <div class="weight"><input type="range" id="r-${i}" min="0" max="${Math.max(100, m.weights[i])}" value="${m.weights[i]}" aria-label="${c.name} relative weight">
   <input type="number" id="w-${i}" min="0" max="1000000" value="${m.weights[i]}" aria-label="${c.name} weight">
 </div></article>`;
}
export function mixer(s) {
  const { cards, mix: m, meta } = s,
    cap = meta.personas.limit;
  const preset =
    Object.keys(presets).find(
      (k) =>
        presets[k][0] === m.name &&
        JSON.stringify(defaults({ preset: k }).weights) === JSON.stringify(m.weights)
    ) || '';
  $('#desk').className = 'sheet';
  $('#desk').innerHTML = `
 <div class="sheet-head"><div><span class="kicker">${esc(meta.title)} &nbsp; / &nbsp; Test design</span><h1>Choose your audience</h1></div>
  <div class="row wrap">${act('load', 'Import', 'book', 'quiet')}<input id="loadMix" type="file" accept=".json,application/json" hidden>${act('save-mix', 'Save mix', 'download', 'quiet')}${act('help', 'Guide', 'info', 'quiet')}</div></div>
 <div class="mixer">
 <div class="mix-left">
 <section class="panel stack">
 <div class="inputs">
  <label>Target audience<select id="preset">${options([['', 'Custom mix'], ...Object.entries(presets).map(([k, v]) => [k, v[0]])], preset)}</select></label>
  <label>Audience name<input id="audienceName" maxlength="56" value="${esc(m.name)}" placeholder="Short group name"></label>
 </div>
 <section class="stack tight"><div class="row"><div><h2>Player weights</h2><p class="muted">Choose a portrait to edit its three play styles. A weight of zero leaves it out.</p></div></div>
 <div class="row wrap"><div class="row wrap"><button class="soft" data-cmd="all">Equal weights</button>${meta.personas.unsupported.length && meta.personas.unsupported.length < cards.length ? '<button class="soft" data-cmd="supported" title="Keep supported weights or select all supported personas when none remain">Supported only</button>' : ''}<button class="soft" data-cmd="clear">Clear</button></div><span class="hint" id="coverage"></span></div><p class="small amber" hidden id="partialGoals"></p></section>
 <div class="members">${cards.map((c, i) => visual(c, i, m)).join('')}</div>
 ${note('These weights describe a scenario you choose. The percentages are relative shares of the target group. A live group can differ, especially when there are few screens.')}
 </section>
 <section class="panel stack"><div><span class="kicker">Individual differences</span><h2>Skill distribution</h2>
 <p class="muted">Set relative weights independently of preferences. Pilot skill describes the controller, with effects defined by the game.</p></div>
 <div class="inputs three">${tiers.map((t, i) => field(t, 'tier-' + i, m.skills[i], 0, 1000000)).join('')}</div>
 <div id="skillbar"></div>
 <h2>Adjust starting preferences</h2>
 <p class="muted">Zero keeps each card’s starting priorities. Positive values increase a motive for everyone. Individual variation changes how far players can differ.</p>
 <div class="biases">${labels.map((t, i) => ranges(t, 'shift-' + i, m.bias[i], -50, 50)).join('')}${ranges('Variation', 'spread', m.spread, 0, 35)}</div>
 ${act('neutral', 'Restore starting values', 'retry', 'quiet fit')}
 </section>
 </div>
 <aside class="mix-side">
 <div class="panel stack">
  <div class="row"><h2>Your next group</h2>${tag('Simulated', 'gold')}</div>
  <div class="inputs">
  <label>Live screens<select id="count">${options(
    Array.from({ length: cap }, (_, i) => [i + 1, i + 1]),
    m.count
  )}</select></label>
  ${field('Seed', 'seed', m.seed, 0, 2147483647)}
  <label>Learning<select id="adapt">${options(
    [
      [1, 'Adaptive'],
      [0, 'Fixed control'],
    ],
    Number(m.adapt)
  )}</select></label>
  <label>Test length<select id="steps">${options(
    [
      ...new Set([
        Math.max(1, Math.round(20000 / meta.stepMs)),
        ...[60, 135, 240, 360].map((v) => Math.round((1000 * v) / meta.stepMs)),
        meta.personas.config.steps,
        m.steps,
      ]),
    ]
      .filter((x) => x <= 2400)
      .sort((a, b) => a - b)
      .map((v) => [v, seconds(v * meta.stepMs)]),
    m.steps
  )}</select></label>
 </div>
 ${s.agents.length ? `<button class="agent-link" data-cmd="agents">${icon('target', 20)}<span><b>Agents & memory</b><small id="agentLabel">${esc(agentLabel(s))}</small></span>${icon('right', 16)}</button>` : ''}
 <details id="advanced" ${m.pool ? 'open' : ''}><summary>Sampling & larger groups</summary><div class="stack inset">
 <div class="inputs">
  <label>Assignment<select id="method">${options(
    [
      ['quota', 'Fixed quotas'],
      ['draw', 'Random draws'],
    ],
    m.method
  )}</select></label>
  <label>Game seeds<select id="maps">${options(
    [
      ['shared', 'Same board'],
      ['varied', 'Varied boards'],
    ],
    m.maps
  )}</select></label>
 </div>
 <div class="inputs two">
 ${field('Pool size', 'pool', m.pool, 0, MAX_POOL)}
 ${field('Group', 'group', 1 + m.offset / m.count, 1, Math.ceil((m.pool || m.count) / m.count))}
 </div>
 <p class="small">Zero uses one group. Larger pools are divided into groups of this many screens. Run one group at a time, up to 10,000 profiles. Keep all settings unchanged between groups.</p>${s.hasPools ? act('pools', 'Run all groups in Cohorts', 'lab', 'quiet fit') : ''}</div></details>
 <p class="error" role="alert" id="mixError" hidden></p>
 ${act('start', 'Start live test', 'play', 'primary cta', 'id="startMix"')}
 <p class="small" id="noticeActive"></p>
 <div class="row"><span class="kicker">Lineup</span><span id="allocation" class="small"></span></div>
 <div id="lineup"></div>
 <div class="row wrap">${act('skills', 'Edit skill & preferences', 'sliders', 'textbtn')}${act('reset-mix', 'Reset', 'retry', 'textbtn')}</div>
 </div>
 <p class="small fine">${esc(meta.personas.scope)}</p>
 <p class="small fine">${esc(meta.mode)} · Isolated browsers · Local recordings include game state, inputs and screenshots.</p>
 </aside></div>`;
  $('#loadMix').onchange = async (e) => {
    try {
      const file = e.target.files[0];
      if (!file) return;
      const x = await openFile(file, 12 * 1024 * 1024);
      const imported = x.schema === 'the-gauntlet/audience/1' ? validateMix(x.config, cap) : fromPlan(x, m);
      s.mix = validateMix(imported, cap);
      mixer(s);
      notify(
        x.config
          ? 'Audience loaded.'
          : 'Imported the card counts only. Game seeds, repeats and A/B assignments stay separate.'
      );
    } catch (e) {
      notify(e.message, true);
    } finally {
      e.target.value = '';
    }
  };
  $('#desk').oninput = (e) => {
    const { id, value } = e.target,
      v = e.target.valueAsNumber;
    if (id === 'preset') return;
    if (id === 'audienceName') m.name = value;
    else if (['steps', 'count'].includes(id)) m[id] = Number(value);
    else if (id === 'adapt') m.adapt = !!Number(value);
    else if (id === 'maps' || id === 'method') m[id] = value;
    else if (id === 'pool' || id === 'seed') m[id] = v;
    else if (id === 'group') m.offset = (v - 1) * m.count;
    else if (id === 'spread') {
      m.spread = v;
      text('#out-spread', v);
    } else if (/^(shift|tier)-/.test(id)) {
      const [key, i] = id.split('-');
      if (key === 'tier') m.skills[i] = v;
      else {
        m.bias[i] = v;
        text('#out-' + id, sign(v));
      }
    } else if (/^[rw]-/.test(id)) {
      const i = +id.slice(2);
      m.weights[i] = v;
      if (id[0] === 'r') $('#w-' + i).value = v;
      else if (Number.isFinite(v)) {
        const input = $('#r-' + i);
        input.max = Math.max(v, +input.max);
        input.value = v;
      }
      $('#preset').value = '';
    } else return;
    if (['pool', 'count'].includes(id)) {
      m.offset = 0;
      $('#group').value = '1';
      $('#group').max = Math.ceil((m.pool || m.count) / m.count);
    }
    updateMix(s);
  };
  $('#preset').onchange = (e) => {
    if (!e.target.value) return;
    const preset = e.target.value;
    s.mix = defaults({ preset, seed: m.seed || 0, steps: m.steps, count: m.count });
    if (preset === 'all') s.mix.pool = 24;
    mixer(s);
  };
  updateMix(s);
}
export function updateMix(s) {
  const { mix: m, cards, meta } = s;
  text('#agentLabel', agentLabel(s));
  const total = sum(m.weights);
  cards.forEach((_, i) => {
    text('#share-' + i, pc(m.weights[i], total));
    $('#member-' + i).classList.toggle('on', m.weights[i] > 0);
  });
  text('#coverage', m.weights.filter((w) => w > 0).length + ' of 24 included');
  const partial = meta.personas.unsupported.filter((i) => m.weights[i - 1] > 0).length;
  $('#partialGoals').hidden = !partial;
  text(
    '#partialGoals',
    partial +
      ' selected ' +
      (partial === 1 ? 'persona has' : 'personas have') +
      ' goals this pilot cannot fully test. Their runs stay in the log and are excluded from the brief.'
  );
  const sw = sum(m.skills);
  write(
    '#skillbar',
    `<div class="row skillkey">${tiers.map((t, i) => `<span>${t} ${pc(m.skills[i], sw)}</span>`).join('')}</div><div class="segments">${m.skills.map((w) => `<span style="width:${sw > 0 ? (w / sw) * 100 : 0}%"></span>`).join('')}</div>`
  );
  let warning = '';
  try {
    const { lanes, totals } = buildRoster(m, cards, meta.personas.limit);
    const pool = m.pool || m.count;
    text('#allocation', lanes[0].number + '–' + lanes.at(-1).number + ' of ' + num(pool));
    const omitted = totals.filter((n, i) => m.weights[i] > 0 && !n).length;
    write(
      '#lineup',
      lanes
        .map(
          (l) =>
            `<button class="pick" data-cmd="details:${l.card - 1}">${picture(cards[l.card - 1], 36)}<span><b>${esc(l.name)} <small>${esc(l.audience)}</small></b><small>${esc(l.lens)}</small></span><small>${esc(l.tier)} · ${l.skill}</small></button>`
        )
        .join('') +
        (omitted
          ? `<p class="small amber">${omitted} weighted cards have no slot. Increase pool size to include more.</p>`
          : '')
    );
    text(
      '#noticeActive',
      s.processing
        ? s.visiting
          ? 'An agent study is running. Open Agents for progress.'
          : 'A full study is running. See Cohorts for progress.'
        : s.blocked
          ? 'A session is active. Finish it in the live room before starting a new one.'
          : lanes.length +
            ' screens · ' +
            seconds(m.steps * meta.stepMs) +
            ' simulated time · ' +
            (m.adapt ? 'Adaptive' : 'Fixed') +
            ' · ' +
            (m.pool
              ? 'Group ' + (1 + m.offset / m.count) + ' of ' + Math.ceil(pool / m.count)
              : 'One group')
    );
  } catch (e) {
    warning = e.message;
    text('#lineup', '');
    text('#allocation', '');
    text('#noticeActive', '');
  }
  text('#mixError', warning);
  $('#mixError').hidden = !warning;
  $('#startMix').disabled = !!warning || s.blocked || !!s.processing;
}
function settings(s, i) {
  const c = s.cards[i],
    m = s.mix;
  modal(
    c.name + ' · ' + c.title,
    `<div class="stack">
 <div class="cardbio">${picture(c, 126)}<div><span class="kicker">${esc(c.kind)}</span><h3>“${esc(c.voice)}”</h3><p>${esc(c.bio)}</p></div></div>
 <p><b>Loves</b> &nbsp; ${esc(c.loves)}<br><b>Likes</b> &nbsp; ${esc(c.likes)}<br><b>Dislikes</b> &nbsp; ${esc(c.dislikes)}</p>
 ${s.meta.personas.unsupported.includes(c.id) ? note('Partial match. Some signature mechanics are unavailable here. The bot uses the closest available alternatives.') : ''}
 <div><h3>Adjust play style weights</h3><p class="small">${esc(c.knob[0])}. Larger weights make a combination more common. This game translates the three settings into shorter or longer commitment and persistence.</p></div>
 <div class="grid9"><span></span>${c.knob
   .slice(1)
   .map((x) => `<b>${esc(x)}</b>`)
   .join('')}
 ${c.ways
   .map(
     ([name], r) =>
       `<b>${esc(name)}</b>` +
       c.knob
         .slice(1)
         .map(
           (t, j) =>
             `<input type="number" min="0" max="1000000" value="${m.cells[i][r * 3 + j]}" aria-label="${esc(name + ' • ' + t)}">`
         )
         .join('')
   )
   .join('')}</div>
 <details><summary>Read the three approaches</summary>${c.ways.map(([name, a]) => `<p><b>${esc(name)}</b> · ${esc(a)}</p>`).join('')}</details>
 <label>Overall weight<input type="number" id="overall" min="0" max="1000000" value="${m.weights[i]}"></label>
 <div class="row wrap">${act('alone:' + i, 'Only ' + c.name, 'target', 'quiet')}${act('apply:' + i, 'Apply weights', 'check', 'primary')}</div>
 <div role="alert" id="caseError" class="error"></div>
 </div>`
  );
}
export function mixAction(s, cmd, arg) {
  const m = s.mix;
  if (cmd === 'details') settings(s, Number(arg));
  if (cmd === 'alone' || cmd === 'apply') {
    const idx = Number(arg),
      values = $$('.grid9 input').map((n) => n.valueAsNumber),
      n = $('#overall').valueAsNumber;
    if (![...values, n].every((x) => Number.isSafeInteger(x) && x >= 0 && x <= 1e6) || !sum(values)) {
      text('#caseError', 'Use whole numbers. Keep at least one combination above zero.');
      return;
    }
    m.cells[idx] = values;
    if (cmd === 'alone') {
      m.weights.fill(0);
      m.name = s.cards[idx].title + ' study';
      m.offset = 0;
    }
    m.weights[idx] = cmd === 'alone' ? Math.max(1, n) : n;
    $('#modal').close();
    mixer(s);
  }
  if (cmd === 'load') $('#loadMix').click();
  if (cmd === 'save-mix')
    saveBlob(
      'gauntlet-audience.json',
      JSON.stringify({ schema: 'the-gauntlet/audience/1', config: validateMix(m) }, null, 2)
    );
  if (cmd === 'supported') {
    const skip = s.meta.personas.unsupported;
    const keep = (w, i) => (skip.includes(i + 1) ? 0 : w);
    const weights = m.weights.map(keep);
    m.weights = sum(weights) > 0 ? weights : weights.map((_, i) => keep(10, i));
    m.offset = 0;
    m.name = 'Supported goals';
    mixer(s);
  }
  if (cmd === 'clear' || cmd === 'all') {
    m.weights.fill(cmd === 'all' ? 10 : 0);
    m.name = 'Custom audience';
    mixer(s);
  }
  if (cmd === 'neutral') {
    m.bias.fill(0);
    m.spread = 10;
    m.skills = [3, 4, 2];
    mixer(s);
  }
  if (cmd === 'reset-mix') {
    s.plan = newPlan();
    s.mix = structuredClone(s.original);
    mixer(s);
  }
  if (cmd === 'skills') $('#tier-0').focus();
}
