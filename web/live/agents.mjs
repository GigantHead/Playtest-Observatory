import { api } from '../ui.mjs';
import {
  $,
  act,
  esc,
  tag,
  options,
  icon,
  modal,
  close,
  notify,
  text,
  seconds,
  note,
  picture,
} from './kit.mjs';
import { buildRoster } from '../engine/population.mjs';
import { goals, cues, instruction, reasonNames } from '../engine/strategy.mjs';
export const memoryNames = { off: 'Fresh every time', read: 'Read only', save: 'Remember visits' };
const source = (s) => s.agents.find((a) => a.id === s.plan.id);
const roster = (s) => buildRoster(s.mix, s.cards, s.meta.personas.limit).lanes;
export const cueLabel = (cue) => reasonNames[cues.indexOf(cue)] || cue;
export const newPlan = () => ({
  id: 'native',
  model: '',
  checks: 4,
  bank: 'Default',
  board: null,
  memory: 'off',
});
const account = (body) => api('agents', body);
const builtIn = (p) => ['scout', 'native', 'weights'].includes(p.protocol);
const count = (s) =>
  s.mix.pool ? Math.max(0, Math.min(s.mix.count, s.mix.pool - s.mix.offset)) : s.mix.count;
export function agentLabel(s) {
  if (!s.agents?.length) return '';
  const p = source(s);
  return s.mix.adapt
    ? (p.remote ? 'Online · ' : '') + p.label + ' · ' + memoryNames[s.plan.memory]
    : 'Fixed · no planner or memory';
}
function strategyText(p) {
  switch (p.protocol) {
    case 'native':
      return 'The original adaptive controller. Learns from in-game events and chooses its own goals.';
    case 'scout':
      return 'A lightweight learner for any CPU. Weighs each goal against past results and gives less familiar goals a chance.';
    case 'weights':
      return 'Your local matrix scores the six goals from player traits and prior evidence. No inference server needed.';
    case 'ollama':
      return 'Choose weights installed on this PC. Use an offline Ollama server with cloud routing disabled.';
    case 'policy':
      return 'A custom service chooses from six goals using the structured player summary.';
    default:
      return p.remote
        ? 'An online model chooses short-term goals. Usage may incur provider charges.'
        : 'Run a local or custom model through a compatible server. Check that the server itself stays offline.';
  }
}
function option(p, s) {
  const selected = p.id === s.plan.id;
  return `<button class="agent-choice" data-cmd="agent-select:${esc(p.id)}" aria-pressed="${selected}">
 <span class="agent-icon">${icon({ native: 'pin', scout: 'target', weights: 'sliders', ollama: 'crystal', policy: 'gate' }[p.protocol] || 'pulse', 21)}</span>
 <span><strong>${esc(p.label)}</strong><small>${esc(builtIn(p) ? (p.id === 'native' ? 'Original controller' : 'Runs on this CPU') : p.host)}</small></span>
 <span class="agent-dot">${selected ? icon('check', 16) : ''}</span></button>`;
}
function connect(s, p) {
  const f = s.plan;
  const models = s.localModels?.[p.id] || [];
  return `<div class="stack tight">
 <div class="row wrap"><h2>${esc(p.label)}</h2>${tag(p.remote ? 'Online · metered' : builtIn(p) ? 'On device' : 'Loopback', p.remote ? 'gold' : 'aqua')}</div>
 <p>${esc(strategyText(p))}</p>
 ${!builtIn(p) ? `<div class="path">${esc(p.protocol)} · ${esc(p.host)}</div>` : ''}
 ${p.needsModel ? `<label>Model ID<input id="plannerModel" type="text" maxlength="150" value="${esc(f.model)}" autocomplete="off" spellcheck="false" placeholder="${p.remote ? 'Enter a supported model ID' : 'Scan or enter a model ID'}"></label>` : p.model ? `<div class="path">${esc(p.model)}</div>` : ''}
 ${p.canList ? `<div class="stack tight">${act('agent-scan', 'Find local models', 'search', 'quiet fit', 'id="scanPlanner"')}${models.length ? `<label>Available on this server<select id="modelList">${options([['', 'Choose installed weights'], ...models.map((m) => [m.model, m.model + (m.bytes ? ' · ' + (m.bytes / 1073741824).toFixed(1) + ' GiB' : '')])], f.model)}</select></label>` : ''}</div>` : ''}
 ${p.credential ? `<p class="small">${p.signedIn ? 'Signed in for this server session.' : p.ready ? 'Server credential configured.' : 'Set ' + esc(p.credential) + ' in the server environment.'}</p>` : ''}
 ${p.id === 'router' ? act(p.signedIn ? 'agent-logout' : 'agent-login', p.signedIn ? 'Disconnect sign-in' : 'Sign in with OpenRouter', 'gate', 'quiet fit') : ''}
 </div>`;
}
function controls(s, p) {
  const f = s.plan;
  return `<div class="stack tight">
 <h3>Visit settings</h3>
 <div class="inputs">
 <label>Player memory<select id="memoryMode">${options(Object.entries(memoryNames), f.memory)}</select></label>
 ${
   p.id === 'native'
     ? ''
     : `<label>Checks per player<select id="plannerChecks">${options(
         Array.from({ length: 8 }, (_, i) => [i + 1, i + 1]),
         f.checks
       )}</select></label>`
 }
 </div>
 <p class="small">${f.memory === 'off' ? 'Ignore prior visits and leave stored players untouched.' : f.memory === 'read' ? 'Recall prior practice without updating it. A new player starts fresh.' : 'Remember practice, preferences and discoveries after a complete, successful visit. The next visit starts a fresh game.'}</p>
 ${f.memory === 'off' ? '' : `<div class="agent-line"><label>Memory bank<input id="memoryBank" maxlength="32" autocomplete="off" value="${esc(f.bank)}"></label>${act('agent-inspect', 'Inspect players', 'eye', 'quiet', 'id="inspectBank"')}</div><p class="small">Use the same audience, seed, planner and check count to meet the same players again. Change the board below to test what carries over.</p>`}
 <label>Board seed override <input type="number" min="0" max="2147483647" id="boardSeed" placeholder="Use audience seed · ${esc(s.mix.seed)}" value="${esc(f.board ?? '')}"></label>
 <p class="small">Leave blank for the original board selection. This changes game seeds independently of the roster.</p>
 </div>`;
}
function scope(s, p) {
  const n = count(s),
    a = s.plan;
  return `<div class="agent-budget">
 <div class="row wrap"><strong>${n} players · ${seconds(s.mix.steps * s.meta.stepMs)}</strong>
 <span>${p.id === 'native' ? 'No planner calls' : (p.remote ? 'Up to ' : '≤ ') + n * a.checks + (builtIn(p) ? ' local choices' : ' requests')}</span></div>
 <p class="small">${p.id === 'native' ? 'Your pilot handles every input.' : 'The native pilot handles movement and retry decisions. A planner can set a goal for up to ten seconds of game time. The simulation waits during inference.'}</p></div>`;
}
export function agents(s) {
  const p = source(s),
    online = s.agents.filter((v) => v.remote);
  $('#desk').className = 'sheet';
  $('#desk').innerHTML = `<div class="sheet-head">
 <div><span class="kicker">${esc(s.meta.title)} &nbsp; / &nbsp; Live tests</span><h1>Agents & memory</h1></div>
 <div class="row wrap">${act('study-open', 'Agent studies', 'lab', 'quiet')}${act('val-open', 'Validate agents', 'review', 'quiet')}${act('mixer', 'Audience', 'study', 'quiet')}${act('agent-default', 'Reset agents', 'retry', 'quiet')}</div></div>
 <div class="agent-layout">
 <div class="stack">
 <section class="panel stack">
 <div><span class="kicker">01 &nbsp; / &nbsp; Strategy</span><h2>Choose who sets the goals</h2></div>
 <div class="agent-grid">${s.agents
   .filter((v) => !v.remote)
   .map((v) => option(v, s))
   .join('')}</div>
 <p class="small">Native and Scout work with no accounts, services or downloads. Your pilot connects any selected strategy to the game.</p>
 ${online.length ? `<details ${p.remote ? 'open' : ''}><summary>Online providers · explicit approval per run</summary><div class="agent-grid inset">${online.map((v) => option(v, s)).join('')}</div></details>` : `<details><summary>Online models are off</summary><p class="small inset">To allow online choices, start the server with <code>--online</code>. Choose OpenAI, Grok, Claude, Gemini, OpenRouter or a configured HTTPS endpoint. A model key or OpenRouter sign-in is required for the presets. No browser passwords or subscription cookies are used.</p></details>`}
 <details><summary>Bring your own model</summary><div class="stack tight inset"><p>Use an installed model in Ollama, or serve an OpenAI-compatible endpoint locally. For other ports, weights or a custom policy server, load a trusted configuration at startup.</p>
 <code class="path">npm run personas -- --agents examples/agents.json</code>
 <p class="small">See docs/agents.md for the model contract and examples. Never store keys in the model ID, mix or configuration file.</p></div></details>
 </section>
 <section class="panel stack"><div class="row"><h3>${esc(s.mix.name)}</h3>${act('mixer', 'Edit lineup', 'sliders', 'textbtn')}</div>
 <div id="agentSeats"></div>
 <p class="small">Compare strategies and memory on a new board. A local study runs the whole audience, including groups beyond this lineup.</p>
 <div class="row wrap">${act('study-open', 'View comparisons', 'bars', 'textbtn')}${act('study-prepare', 'New comparison', 'lab', 'quiet', p.remote ? 'disabled' : '')}</div></section>
 </div>
 <div class="panel stack agent-work">
 <span class="kicker">02 &nbsp; / &nbsp; Next live test</span>
 ${connect(s, p)}${controls(s, p)}${scope(s, p)}
 <p id="agentWarning" role="alert" class="error" hidden></p>
 ${act('start', p.remote ? 'Review online test' : 'Start live test', p.remote ? 'right' : 'play', 'primary cta', 'id="startAgents"')}
 ${act('agent-packet', 'What can the model see?', 'info', 'textbtn fit')}
 </div></div>`;
  try {
    $('#agentSeats').innerHTML = roster(s)
      .map(
        (p) => `<span title="${esc(p.name + ' · ' + p.tier)}">${picture(s.cards[p.card - 1], 42)}</span>`
      )
      .join('');
  } catch {
    $('#agentSeats').textContent = 'Check the audience settings.';
  }
  const edit = (id, fn, redraw = false) => {
    const el = $('#' + id);
    if (el)
      el[el.tagName === 'SELECT' ? 'onchange' : 'oninput'] = () => {
        fn(el.value);
        if (redraw) agents(s);
        else updateAgents(s);
      };
  };
  edit('memoryMode', (v) => (s.plan.memory = v), true);
  edit('plannerChecks', (v) => (s.plan.checks = Number(v)), true);
  edit(
    'modelList',
    (v) => {
      if (v) s.plan.model = v;
    },
    true
  );
  edit('plannerModel', (v) => (s.plan.model = v.trim()));
  edit('memoryBank', (v) => (s.plan.bank = v));
  edit('boardSeed', (v) => (s.plan.board = v === '' ? null : Number(v)));
  updateAgents(s);
}
function validate(s) {
  const p = source(s),
    f = s.plan;
  roster(s);
  if (!s.mix.adapt)
    throw Error('Select Adaptive under Audience to use these controls. Fixed tests always start fresh.');
  if (!p.ready) throw Error('Connect this provider or choose a local agent.');
  if (
    p.needsModel &&
    (!/^[A-Za-z0-9][A-Za-z0-9._+/@:-]{0,149}$/.test(f.model) ||
      /^(?:sk-|xai-|AIza|ghp_|Bearer|eyJ[A-Za-z0-9]{12})/i.test(f.model))
  )
    throw Error('Enter a model ID. Never paste a credential.');
  if (f.memory !== 'off' && !/^[A-Za-z0-9][A-Za-z0-9 _-]{0,31}$/.test(f.bank))
    throw Error('Use a short bank name starting with a letter or number. Spaces, _ and - are allowed.');
  if (f.board !== null && (!Number.isInteger(f.board) || f.board < 0 || f.board > 2147483647))
    throw Error('Choose a whole board seed from 0 to 2147483647.');
  if (s.blocked || s.processing) throw Error('A test is active. Finish it before starting a new one.');
}
export function updateAgents(s) {
  if (s.page !== 'agents') return;
  let warning = '';
  try {
    validate(s);
  } catch (e) {
    warning = e.message;
  }
  text('#agentWarning', warning);
  $('#agentWarning').hidden = !warning;
  $('#startAgents').disabled = !!warning;
  if ($('#inspectBank')) $('#inspectBank').disabled = !!warning;
}
const packetDescription =
  'The planner receives a public persona type, skill tier, goal, attempt, priorities, counts of successful and difficult moments, practice results and modeled signals. When memory is on it can also see a summary of previous visits. It receives no screenshots, game files, raw event text or volunteer data.';
export function startSelected(s, control) {
  if (!s.agents.length || !s.mix.adapt) return control('start', s.mix);
  validate(s);
  const p = source(s),
    mix = structuredClone(s.mix);
  const plan = {
    ...s.plan,
    model: p.model || s.plan.model,
    bank: s.plan.memory === 'off' ? 'Default' : s.plan.bank,
  };
  if (!p.remote) return control('start', mix, 0, plan);
  const max = count(s) * plan.checks;
  s.reviewOnline = {
    mix,
    plan: { ...plan, confirm: { provider: p.id, model: plan.model, host: p.host, max } },
  };
  modal(
    'Approve this online run?',
    `<div class="stack">
 <h3>${esc(p.label)} · ${esc(p.host)}</h3><span class="path">${esc(plan.model)}</span>
 <p>Up to <b>${max} requests</b> for ${count(s)} players. The provider may bill you per token or request. Check your limits first. Timeouts can still cost money.</p>
 <p>${packetDescription}</p><p>${esc(memoryNames[plan.memory])} · ${esc(mix.name)}. Your provider’s retention and routing settings apply.</p>
 <div class="row wrap">${act('close', 'Cancel', '', 'quiet')}${act('agent-approve', 'Send during this test', 'send', 'primary')}</div></div>`
  );
}
function summaryMemory(s, entries) {
  const seats = roster(s);
  return `<div class="table-scroll"><table><thead><tr><th>Player</th><th>Prior visits</th><th>Last skill</th><th>Most used goal</th><th>Known discoveries</th><th>Last first choice</th></tr></thead><tbody>
 ${entries.map((r, i) => `<tr><td>${esc(seats[i].name)} · ${seats[i].number}</td><td>${r?.visits || 0}</td><td>${r?.skill ?? '—'}</td><td>${esc(r?.favorite || '—')}</td><td>${r?.known ?? '—'}</td><td>${esc(r?.first || 'New player')}</td></tr>`).join('')}</tbody></table></div>`;
}
export async function agentAction(s, cmd, a, control) {
  if (cmd === 'agent-approve') {
    const config = s.reviewOnline;
    if (!config || !$('#modal').open) return;
    s.reviewOnline = null;
    close();
    return control('start', config.mix, 0, config.plan);
  }
  if (cmd === 'agent-packet')
    return modal(
      'The strategy request',
      `<div class="stack">
 <p>${packetDescription}</p><p>External services receive this information once per check. A local server could forward it, so use only a trusted offline setup. A successful response selects one goal and one cue. The game controller always owns the keys, pointer and retry choice.</p>
 <div class="path">${esc(goals.join(' / '))}</div>
 <details><summary>Instructions for language models</summary><p class="inset">${esc(instruction)}</p></details>
 <p class="small">If a request fails, model calls stop for the run. The native controller continues. Results identify the gap and no visit is saved. Completed replays never make model calls.</p></div>`
    );
  if (s.page !== 'agents') return;
  if (cmd === 'agent-select') {
    if (!s.agents.some((p) => p.id === a)) return;
    if (a !== s.plan.id) {
      s.plan.id = a;
      s.plan.model = '';
    }
    agents(s);
  } else if (cmd === 'agent-default') {
    s.plan = newPlan();
    agents(s);
  } else if (cmd === 'agent-scan') {
    const button = $('#scanPlanner'),
      id = s.plan.id;
    button.disabled = true;
    text(button, 'Checking this PC…');
    try {
      const rows = await account({ action: 'models', id });
      if (s.page !== 'agents' || s.plan.id !== id) return;
      s.localModels ??= {};
      s.localModels[id] = rows;
      if (!s.plan.model && rows.length === 1) s.plan.model = rows[0].model;
      agents(s);
      notify(
        rows.length
          ? rows.length + ' installed model' + (rows.length === 1 ? '' : 's') + '.'
          : 'No local weights found.'
      );
    } finally {
      button.disabled = false;
      text(button, 'Find local models');
    }
  } else if (cmd === 'agent-inspect') {
    validate(s);
    const request = structuredClone({ plan: s.plan, mix: s.mix });
    const { entries, signature } = await account({ action: 'inspect', ...request });
    if (s.page !== 'agents' || JSON.stringify(request) !== JSON.stringify({ plan: s.plan, mix: s.mix }))
      return;
    const n = entries.filter(Boolean).length;
    s.visitReview = { signature, ...request };
    modal(
      'Player memory · ' + s.plan.bank,
      `<div class="stack"><p>${n} of ${entries.length} players have prior visits in this setup. Skills and preferences move partway back toward the starting profile between visits.</p>${summaryMemory(s, entries)}
  <p class="small">The last outcome is the first retry decision from the most recent stored visit. An unreached ending or a pending choice has no confirmed result.</p>
  ${n ? act('agent-clear', 'Forget these players', 'trash', 'quiet fit') : ''}</div>`,
      'large'
    );
  } else if (cmd === 'agent-clear' && s.visitReview) {
    modal(
      'Forget these players?',
      `<div class="stack"><p>Clear the selected group’s saved visit summaries for <b>${esc(s.visitReview.plan.bank)}</b> on this build and planner. Other groups, historical recordings and their starting snapshots stay intact. This cannot be undone in the app.</p><div class="row">${act('close', 'Cancel', '', 'quiet')}${act('agent-forget', 'Clear saved visits', 'trash', 'primary')}</div></div>`
    );
  } else if (cmd === 'agent-forget' && s.visitReview) {
    const req = s.visitReview;
    s.visitReview = null;
    close();
    const r = await account({ action: 'forget', ...req });
    notify('Cleared ' + r.cleared + ' stored player records.');
  } else if (cmd === 'agent-login') {
    const { url } = await account({ action: 'login' });
    if (s.page !== 'agents' || s.plan.id !== 'router') return;
    modal(
      'Connect OpenRouter',
      `<div class="stack">
  <p>OpenRouter will ask you to sign in on its own site and authorize a new key. Choose an expiry and spending limit there. Usage is charged to your OpenRouter account.</p>
  <a class="inline quiet" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Continue on OpenRouter ↗</a>
  <label>One-time authorization code<input id="connectCode" type="password" autocomplete="off" maxlength="1024" spellcheck="false"></label>
  <p class="small">The code expires in ten minutes. Only paste the code issued for this request. The key stays in this server’s memory. Disconnecting removes local access. You can revoke the key under OpenRouter settings.</p>
  <div class="row">${act('close', 'Cancel', '', 'quiet')}${act('agent-exchange', 'Connect account', 'gate', 'primary')}</div></div>`
    );
  } else if (cmd === 'agent-exchange' || cmd === 'agent-logout') {
    const code = $('#connectCode')?.value.trim();
    if (cmd === 'agent-exchange' && !code) throw Error('Enter the one-time authorization code.');
    close();
    await account({ action: cmd === 'agent-exchange' ? 'exchange' : 'logout', code });
    s.agents = await account({ action: 'list' });
    if (s.page === 'agents') agents(s);
    notify(
      code
        ? 'OpenRouter connected for this session.'
        : 'Disconnected sign-in. Configured environment keys are separate.'
    );
  }
}
