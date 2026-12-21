import { course, startState, tick, BUILDS, HZ, clamp } from './engine/course.mjs';
import { PROFILES, SKILLS, TRAITS, CONTROLLERS } from './engine/pilots.mjs';
import { PROBE_METRICS, STUDY_LENGTH, STUDY_SECONDS, PROBE_PANELS } from './engine/probes.mjs';
import { calibration, responseGroups } from './engine/responses.mjs';
import { classify, stratum, audienceResults } from './engine/audiences.mjs';
import { editor, bindTarget, readTarget, preferenceQuestions, audienceReport } from './audiences.mjs';
import { bindForecasts, rule } from './forecasts.mjs';
import { predictBehavior } from './engine/hypothesis.mjs';
import { draw } from './art/sky.mjs';
import {
  $,
  $$,
  btn,
  ib,
  select,
  field,
  mark,
  dialog,
  close,
  esc,
  api,
  empty,
  num,
  pct,
  stamp,
  saveBlob,
  toast,
  when,
  icon,
} from './ui.mjs';

const choices = {
  A: 'A',
  B: 'B',
  both: 'Both equally appealing',
  neither: 'Neither',
  unsure: 'Unsure',
  skip: 'Skip',
};
const whys = {
  unsure: 'No reason specified',
  control: 'Control feel',
  challenge: 'Difficulty',
  discovery: 'Discovery',
  clarity: 'Readable cues',
  recovery: 'Retry cost',
  other: 'Something else',
};
const available = Object.fromEntries(Object.entries(BUILDS).filter(([, b]) => !b.fault));
const skills = Object.fromEntries(SKILLS.map((v, i) => [i, v.title]));
let savedTarget = null;
let records = [],
  previous = null,
  test = null,
  stopped = null,
  selection = null;
function cleanup() {
  stopped?.();
  stopped = null;
}
function panel(body) {
  cleanup();
  $('#bar').hidden = true;
  $('#main').innerHTML = `<div class="study-focus stack">${body}</div>`;
  window.scrollTo(0, 0);
}

function report() {
  const groups = responseGroups(records);
  if (!records.length)
    return empty(
      'No player responses collected',
      'A completed bot test never adds a response to this list.'
    );
  return `<p>Each row keeps the profile, preferences, familiarity, version pair and selection method together. Reusing a code links multiple responses from one person. A response is a choice on one course, with no claim of a representative sample.</p>
  <div class="table-wrap"><table>
    <thead><tr><th>Audience</th><th>Pair</th><th>Codes</th><th>A</th><th>B</th><th>Both</th><th>Neither</th><th>Unsure</th><th>Skip</th><th>Forecast¹</th><th>Enjoyment²</th><th>Challenge fit³</th><th>Behavior</th></tr></thead><tbody>
    ${groups
      .map(({ rows: list, eligible, correct, prefer, rated, participants, challenge }, i) => {
        const r = list[0];
        return `<tr><td>${r.target ? 'Four preferences · ' + classify(r.target, r.traits.custom) + ' · Seed ' + r.seed : PROFILES[r.audience].title} · ${SKILLS[r.skill].title}<br><small>${r.traits[r.audience].join(' / ')}</small></td>
        <td>${BUILDS[r.builds[0]].title} · ${BUILDS[r.builds[1]].title}<br><small>${r.selection ? r.selection.mode + ' · ' + PROBE_METRICS[r.selection.plan.metric] + ' · ' + PROBE_PANELS[r.selection.plan.panel ?? 'original'] : r.target?.hypothesis ? rule(r.target.hypothesis) : 'Manual'}</small></td>
        <td>${participants}</td>
        ${Object.keys(choices)
          .map((k) => '<td>' + list.filter((x) => x.choice === k).length + '</td>')
          .join('')}
        <td>${eligible ? correct + ' / ' + eligible : '—'}</td>
        <td>${rated ? [prefer.A, prefer.tied, prefer.B].join(' / ') : '—'}</td>
        <td>${challenge[1].map((v, i) => v + ' of ' + list.filter((row) => row.outcomes[i].challenge).length).join(' · ')}</td>
        <td>${btn('calibrate:' + i, 'Check pilots', 'lab', 'small')}</td></tr>`;
      })
      .join('')}</tbody></table></div>
   <small>¹ Correct forecasts among decisive choices predicted before play. ² Count of higher enjoyment ratings for A, ties and higher for B among pairs answering both questions. ³ Felt about right among those rating the challenge, A then B. Trait values follow the order in the editor. Counts include linked repeats.</small>
   <div id="calibration"></div>
   <details><summary>Check repeats and uncertainty</summary><div class="stack">
   <p>Among decisive answers, how many favored B? Compare all answers, one instance of each response pattern per code and each code's earliest decisive choice. Repeats can reflect real preferences. No rows have been removed from the original counts.</p>
   <div class="table-wrap"><table><thead><tr><th>Group</th><th>Extra plays¹</th><th>Repeated answers²</th><th>All B</th><th>Distinct B</th><th>First B</th><th>95% interval³</th></tr></thead>
   <tbody>${groups
     .map(({ rows, sensitivity: s }, i) => {
       const r = rows[0];
       return `<tr><td>#${i + 1} · ${PROFILES[r.audience].short} · ${SKILLS[r.skill].title}<br><small>${BUILDS[r.builds[0]].title} · ${BUILDS[r.builds[1]].title} · ${r.selection?.mode ?? 'manual'}</small></td>
       <td>${s.repeatedCourses}</td><td>${s.repeatedAnswers}</td>
       ${[s.all, s.unique, s.one].map((x) => `<td>${x.n ? x.b + ' / ' + x.n : '—'}</td>`).join('')}
       <td>${s.interval ? s.interval.map((v) => pct(v)).join(' to ') : '—'}</td></tr>`;
     })
     .join('')}</tbody></table></div>
   <small>¹ Additional responses on the same course with the same code. ² Identical choice, reason and flight ratings within a code, including omissions. ³ Approximate Wilson interval for the share preferring B among first decisive choices, assuming independent codes. A new code can still be the same person. Neither recruitment bias nor course selection is accounted for.</small>
   </div></details>
   <details><summary>Inspect or erase individual responses</summary>
   ${records
     .map(
       (r) => `<div class="panel-title response-row"><span>
    ${when(r.created)} · ${PROFILES[r.audience].title} · code ${r.participant.slice(0, 8)} · ${r.order} ·
    ${choices[r.choice]} · ${whys[r.reason]}</span>${ib('erase-rating:' + r.file, 'Remove response', 'trash', 'small ghost')}</div>`
     )
     .join('')}
   </details>`;
}

export async function render(app, A, demo = false) {
  cleanup();
  $('#bar').hidden = false;
  app.pageCleanup = cleanup;
  test = null;
  const r = await api('rating');
  if (app.view !== 'study') return;
  records = r;
  selection = app.probe ?? null;
  app.probe = null;
  const plan = selection?.plan;
  const active = plan ? null : savedTarget;
  const c = app.s.config,
    primary = plan?.profile ?? c.profiles[0];
  const a = plan?.builds[0] ?? active?.builds[0] ?? (available[c.build] ? c.build : 'standard'),
    b = plan?.builds[1] ?? active?.builds[1] ?? (a === 'precise' ? 'standard' : 'precise');
  $('#main').innerHTML = `<header class="page-head"><div><h1>Player study</h1>
      <p>Collect a person's preference after playing two versions. Version names stay hidden during play.</p></div>
      ${mark('Human input · local only', 'ok')}</header>
    <div class="stack">
      <section class="section panel stack">
        <h2>${icon('study')} Researcher setup</h2>
        ${plan ? `<div class="panel-title block"><p><b>${selection.mode === 'selected' ? 'Selected disagreement test' : 'Unranked comparison'}</b> · ${PROFILES[plan.profile].title} · ${skills[plan.skill]} · ${PROBE_METRICS[plan.metric]}. The pair is locked. No preference forecast is assumed.</p>${btn('clear-probe', 'Use manual setup', '', 'small')}</div>` : ''}
        <p>Define the intended audience before handing over the controls. Both flights use the same course for up to 25 seconds or six gates each. Keep the setup hidden from the player.</p>
        <div class="group three">
          ${field('A · First option', 'studyA', select('studyA', available, a))}
          ${field('B · Second option', 'studyB', select('studyB', available, b))}
          ${field('Base seed', 'humanSeed', `<input id="humanSeed" type="number" min="0" max="2147483647" value="${selection?.seed ?? active?.seed ?? c.seed}">`)}
        </div>
        ${plan ? '' : editor(active?.target)}
        <div id="regularStudy"><div class="group two">
          ${field('Intended audience', 'intended', select('intended', PROFILES, primary))}
          ${field('Prediction for that audience', 'forecast', select('forecast', { none: 'No prediction', A: 'Prefer A', B: 'Prefer B' }, 'none'))}
        </div></div>
        <div class="block stack">
          <p>Starting order is randomized, then balanced within comparable groups. Repetition can teach a route. <span id="regularHint">Forecasts count only when the player picks the intended profile and any targeted skill level.</span></p>
          ${previous ? `<label class="control-row"><input id="reuse" type="checkbox"> Same participant as the previous response · ${previous.slice(0, 8)}</label>` : ''}
          <div class="panel-title"><small>For an informal, voluntary test. No names, recordings or cloud requests.</small>
            ${btn('hand-off', 'Hand to player', 'right', 'primary')}</div>
        </div>
      </section>
      <section class="panel section stack">
       <div class="panel-title"><h2>${icon('archive')} Local responses · ${records.length}</h2>
       ${records.length ? btn('export-ratings', 'Export responses', 'download', 'small') : ''}</div>
       ${audienceReport(records)}
       ${report()}
      </section>
    </div>`;
  if (plan) for (const id of ['#studyA', '#studyB', '#intended', '#humanSeed']) $(id).disabled = true;
  else bindTarget(active?.target);
  const load = ({ target, builds, seed }, example = false) => {
    savedTarget = { target, builds, seed };
    render(app, A, example)
      .then(() => {
        if (!example) window.scrollTo(0, 0);
      })
      .catch(A.showError);
  };
  for (const b of $$('.reuse-plan'))
    b.onclick = () => load(audienceResults(records)[Number(b.dataset.plan)]);
  bindForecasts(records, readTarget, load, demo);
}

function intake(app) {
  const seed = Number($('#humanSeed').value);
  if (!$('#humanSeed').value || !$('#humanSeed').checkValidity()) throw Error('Choose a valid seed.');
  const builds = [$('#studyA').value, $('#studyB').value];
  const target = readTarget();
  if (!selection) savedTarget = target ? { target, builds, seed } : null;
  test = {
    seed,
    builds,
    selection,
    target,
    intended: target ? 'custom' : $('#intended').value,
    prediction: target ? 'none' : $('#forecast').value,
    participant: $('#reuse')?.checked && previous ? previous : crypto.randomUUID(),
    outcomes: [null, null],
    round: 0,
  };
  panel(`<div class="panel section stack">
    <div class="panel-title"><h1>Fly two short routes</h1>${mark('Voluntary')}</div>
    <p>Try two versions of Sky Relay and tell us which you would choose to play again. There is no right answer. You can stop at any time or skip a question.</p>
    <div class="block stack"><h3>What will be kept?</h3>
     <p>Only after you save, this computer keeps a random code, the time, your optional ratings and choices, your selected play preferences and skill, the course settings, play order and basic outcomes. The operator can compare play with simulated pilots, export responses or erase your record using your code. No names, video, audio or individual key presses are saved.</p>
    ${target?.hypothesis ? '<p>A local pilot will also simulate both flights from your initial answers. If you save, the prediction may be stored with your response and compared with your results.</p>' : ''}
     <p>If you prefer not to share this, choose Leave. Use the same code when repeating a test with this operator.</p>
    </div>
    <div class="group two">
    ${target ? '' : field('What would you enjoy today?', 'preference', select('preference', { none: 'Choose a play style', ...PROFILES }, 'none'))}
    ${field('Familiarity with flying controls', 'familiarity', select('familiarity', { none: 'Choose familiarity', ...skills }, 'none'))}
    </div>
    <div id="preferences">${target ? preferenceQuestions() : ''}</div>
    <label class="control-row"><input id="agree" type="checkbox"> I agree to play and to this local collection if I choose Save.</label>
    <div class="panel-title">${btn('leave', 'Leave', 'back', 'ghost')}${btn('instructions', 'Continue', 'right', 'primary')}</div>
  </div>`);
  if (target) return;
  $('#preference').onchange = (e) => {
    const key = e.target.value;
    if (key === 'none') {
      $('#preferences').innerHTML = '';
      return;
    }
    const values =
      selection?.plan.profile === key
        ? selection.plan.traits
        : (app.s.config.traits[key] ?? PROFILES[key].values);
    $('#preferences').innerHTML =
      `<div class="stack block"><p>${PROFILES[key].aim}. Move the sliders to describe your preferences today. Higher means more.</p>
      <div class="group two">${TRAITS.map((label, i) =>
        field(
          label + ' · <output id="pr' + i + '">' + values[i] + '</output>',
          'hv' + i,
          `<input type="range" min="0" max="100" id="hv${i}" value="${values[i]}">`
        )
      ).join('')}</div>
       <p class="note">Story and social preferences are recorded but cannot be tested in this single-player course.</p></div>`;
    $('#preferences').oninput = (event) => {
      $('#pr' + event.target.id.slice(2)).textContent = event.target.value;
    };
  };
}
function confirmParticipation() {
  const target = test.target;
  const audience = target ? 'custom' : $('#preference').value,
    skill = $('#familiarity').value;
  if (audience === 'none' || skill === 'none' || !$('#agree').checked)
    throw Error('Choose preferences and consent before playing, or select Leave.');
  const traits = target
    ? [0, 1, 2, 3].map((i) => Number($('#interest' + i).value))
    : TRAITS.map((_, i) => Number($('#hv' + i).value));
  const arm = target ? classify(target, traits) : null;
  const same = target
    ? records.filter(
        (x) =>
          x.target &&
          stratum(x) === stratum({ ...test, skill }) &&
          classify(x.target, x.traits.custom) === arm
      )
    : records.filter(
        (x) =>
          !x.target &&
          x.audience === audience &&
          x.skill === skill &&
          x.selection?.mode === selection?.mode &&
          (x.selection?.plan?.panel ?? 'original') === (selection?.plan?.panel ?? 'original') &&
          x.builds.join('/') === test.builds.join('/')
      );
  const balance = same.reduce((t, x) => t + (x.order === 'AB' ? 1 : -1), 0);
  const order =
    balance > 0
      ? 'BA'
      : balance < 0
        ? 'AB'
        : crypto.getRandomValues(new Uint8Array(1))[0] % 2
          ? 'AB'
          : 'BA';
  Object.assign(test, { audience, skill, traits: { [audience]: traits }, order });
  test.forecast = predictBehavior(test, traits, arm);
  if (audience !== test.intended || (selection && selection.plan.skill !== skill)) test.prediction = 'none';
  ready();
}
function ready() {
  panel(`<div class="panel section stack">
    <div class="panel-title"><h1>Flight ${test.round + 1} of 2</h1>${mark('25 seconds maximum')}</div>
    <p>Steer through the gap between the towers. A gate gives 100 points. The gold crystals add 35 points each and are optional. A collision brings you back to the last checkpoint.</p>
    <canvas class="human-screen" width="384" height="170" aria-label="Preview of the control exercise"></canvas>
    <p>Hold the up arrow or W to climb. Hold the down arrow or S to dive. Release to coast. On a touch screen, hold the large buttons below the game. Your flight starts when you press Start.</p>
    <div class="panel-title">${btn('leave', 'Leave', 'back', 'ghost')}${btn('fly', 'Start flight', 'play', 'primary')}</div>
   </div>`);
  draw($('.human-screen'), startState(), course(test.seed, 'standard', 6), 1, { guide: true });
}
function fly() {
  const side = test.order[test.round] === 'A' ? 0 : 1;
  const level = course(test.seed, test.builds[side], STUDY_LENGTH),
    s = startState();
  const limit = STUDY_SECONDS * HZ;
  panel(`<div class="panel section stack flight">
    <div class="panel-title"><h2>Flight ${test.round + 1} of 2</h2><b id="pilotScore"></b><span id="remaining" class="mono"></span></div>
    <canvas class="human-screen" width="384" height="170" aria-label="Playing Sky Relay"></canvas>
    <div class="fly-controls">${btn('up', 'Climb · W', 'tiltUp') + btn('down', 'Dive · S', 'tiltDown')}</div>
    <div class="panel-title">${btn('leave', 'Leave', 'back', 'ghost')}${btn('rest', 'Pause', 'pause')}</div></div>`);
  const canvas = $('.human-screen'),
    up = $('[data-do="up"]'),
    down = $('[data-do="down"]');
  const held = new Set(),
    inputKeys = ['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'];
  const abort = new AbortController(),
    opts = { signal: abort.signal };
  let paused = false,
    elapsed = 0,
    last = performance.now(),
    frame;
  const press = (e) => {
    if (inputKeys.includes(e.code)) {
      e.preventDefault();
      if (!paused) held.add(e.code);
    }
  };
  const lift = (e) => held.delete(e.code);
  window.addEventListener('keydown', press, opts);
  window.addEventListener('keyup', lift, opts);
  for (const [node, code] of [
    [up, 'ArrowUp'],
    [down, 'ArrowDown'],
  ]) {
    node.addEventListener(
      'pointerdown',
      (e) => {
        e.preventDefault();
        if (paused) return;
        held.add(code);
        node.setPointerCapture(e.pointerId);
      },
      opts
    );
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
      node.addEventListener(ev, () => held.delete(code), opts);
  }
  function setPause(value) {
    paused = value;
    held.clear();
    last = performance.now();
    $('[data-do="rest"]').textContent = paused ? 'Resume' : 'Pause';
    canvas.classList.toggle('frozen', paused);
  }
  test.rest = () => setPause(!paused);
  window.addEventListener('blur', () => setPause(true), opts);
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) setPause(true);
    },
    opts
  );
  stopped = () => {
    abort.abort();
    cancelAnimationFrame(frame);
  };
  function run(t) {
    if ($('#popup').open) setPause(true);
    if (!paused) elapsed += (clamp(t - last, 0, 150) * HZ) / 1000;
    last = t;
    const asc = held.has('KeyW') || held.has('ArrowUp'),
      desc = held.has('KeyS') || held.has('ArrowDown');
    up.classList.toggle('pressed', asc);
    down.classList.toggle('pressed', desc);
    while (!paused && elapsed >= 1 && !s.finished && s.t < limit) {
      tick(s, level, Number(desc) - Number(asc));
      elapsed--;
    }
    draw(canvas, s, level, 1);
    $('#pilotScore').textContent = s.gate + ' / 6 gates · ' + s.score + ' points';
    $('#remaining').textContent = stamp(limit - s.t + HZ - 1);
    if (s.finished || s.t === limit) {
      test.outcomes[side] = {
        ticks: s.t,
        cleared: s.gate,
        crashes: s.crashes,
        crystals: s.gems,
        firstCrystals: s.firstGems,
        offers: s.seen,
        idleTicks: s.idle,
      };
      rate();
      return;
    }
    frame = requestAnimationFrame(run);
  }
  frame = requestAnimationFrame(run);
}
function rate() {
  panel(`<div class="panel section stack">
    <h1>How was flight ${test.round + 1}?</h1>
    <p>Both questions are optional. Answer for the flight you just played.</p>
    ${field('How much did you enjoy that flight?', 'enjoyment', select('enjoyment', { skip: 'Skip this question', 1: '1 · Not at all', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7 · Very much' }, 'skip'))}
    ${field('How challenging did it feel?', 'challenge', select('challenge', { skip: 'Skip this question', low: 'Too easy', fit: 'About right', high: 'Too hard' }, 'skip'))}
    <div class="panel-title">${btn('leave', 'Leave', 'back', 'ghost')}${btn('rate', 'Continue', 'right', 'primary')}</div>
  </div>`);
}
function rated() {
  const side = test.order[test.round] === 'A' ? 0 : 1;
  const enjoyment = $('#enjoyment').value,
    challenge = $('#challenge').value;
  Object.assign(test.outcomes[side], {
    enjoyment: enjoyment === 'skip' ? null : Number(enjoyment),
    challenge: challenge === 'skip' ? null : challenge,
  });
  test.round++;
  if (test.round === 1) ready();
  else preference();
}
function inspectGroup(i) {
  const { rows, participants } = responseGroups(records)[i],
    r = rows[0];
  const metrics = Object.entries(PROBE_METRICS).map(([metric, title]) => [
    title,
    calibration(rows, metric),
  ]);
  $('#calibration').innerHTML = `<div class="block stack">
    <h3>${PROFILES[r.audience].title} · ${SKILLS[r.skill].title} · ${participants} ${participants === 1 ? 'code' : 'codes'} · ${rows.length} ${rows.length === 1 ? 'response' : 'responses'}</h3>
    <p>Mean absolute error in the predicted change from A to B for the exact courses and self-reported profile settings. Smaller is closer to observed behavior. Each code has equal weight after averaging its responses.</p>
    <div class="table-wrap"><table><thead><tr><th>Measure</th>${Object.keys(metrics[0][1])
      .map((key) => '<th>' + CONTROLLERS[key] + '</th>')
      .join('')}</tr></thead><tbody>
    ${metrics
      .map(
        ([title, values]) =>
          `<tr><td>${title}</td>${Object.values(values)
            .map((v) => '<td>' + num(v, 2) + '</td>')
            .join('')}</tr>`
      )
      .join('')}
    </tbody></table></div>
    <small>Descriptive for these codes only. Matching a person's performance cannot establish which version they enjoyed.</small></div>`;
}
function preference() {
  panel(`<div class="panel section stack">
    <h1>Which flight would you play again?</h1>
    <p>Choose the version you prefer, even if your score was lower. You can also decline to choose.</p>
    ${field(
      'Your choice',
      'humanPick',
      select(
        'humanPick',
        {
          unset: 'Select an answer',
          first: 'First flight',
          second: 'Second flight',
          both: choices.both,
          neither: choices.neither,
          unsure: choices.unsure,
          skip: choices.skip,
        },
        'unset'
      )
    )}
    ${field('What mattered most?', 'reason', select('reason', whys, 'unsure'))}
    <p class="note">Save stores this response locally. Leave discards it.</p>
    <div class="panel-title">${btn('leave', 'Leave', 'back', 'ghost')}${btn('submit', 'Save response', 'check', 'primary')}</div>
    </div>`);
}
export async function act(cmd, arg, el, app, A) {
  if (cmd === 'hand-off') intake(app);
  else if (cmd === 'clear-probe') await render(app, A);
  else if (cmd === 'calibrate') inspectGroup(Number(arg));
  else if (cmd === 'rate') rated();
  else if (cmd === 'leave') await render(app, A);
  else if (cmd === 'instructions') confirmParticipation();
  else if (cmd === 'fly') fly();
  else if (cmd === 'rest') test.rest();
  else if (cmd === 'submit') {
    const pick = $('#humanPick').value;
    if (pick === 'unset') throw Error('Select an answer or choose Skip.');
    const choice = pick === 'first' ? test.order[0] : pick === 'second' ? test.order[1] : pick;
    el.disabled = true;
    const {
      participant,
      builds,
      order,
      seed,
      audience,
      intended,
      traits,
      skill,
      prediction,
      outcomes,
      selection,
    } = test;
    try {
      await api('rating', {
        target: test.target,
        forecast: test.forecast,
        participant,
        builds,
        order,
        seed,
        audience,
        intended,
        traits,
        skill,
        prediction,
        outcomes,
        selection,
        choice,
        reason: $('#reason').value,
      });
      previous = participant;
      if (app.view === 'study')
        panel(`<div class="panel section stack"><h2>Response saved locally</h2>
        <p>Your code is <b class="mono">${previous.slice(0, 8)}</b>. The operator can use this code and the time to remove the response.</p>
        ${btn('leave', 'Return to researcher', 'back')}</div>`);
    } catch (e) {
      el.disabled = false;
      throw e;
    }
  } else if (cmd === 'export-ratings') saveBlob('local-responses.json', JSON.stringify(records));
  else if (cmd === 'erase-rating')
    dialog(
      'Erase this response?',
      '<p>Only this local answer will be erased. Exported copies are separate.</p>',
      btn('cancel', 'Keep') + btn('delete-response:' + arg, 'Erase', 'trash', 'danger')
    );
  else if (cmd === 'delete-response') {
    await api('remove', { kind: 'rating', file: arg });
    close();
    await render(app, A);
    toast('Response erased.');
  } else if (cmd !== 'up' && cmd !== 'down') return false;
  return true;
}
