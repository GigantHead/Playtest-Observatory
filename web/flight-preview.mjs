import { $, icon, mark, num, select } from './ui.mjs';
import { draw } from './art/sky.mjs';
import { BUILDS, HZ } from './engine/course.mjs';
import { SKILLS, CONTROLLERS, TRAITS } from './engine/pilots.mjs';
import { sensitivityControls, bindSensitivity } from './sensitivity.mjs';
import { PROBE_METRICS } from './engine/probes.mjs';
import { pairedStudy } from './engine/paired.mjs';
import { units } from './engine/hypothesis.mjs';

const role = {
  primary: 'Primary',
  contrast: 'Contrast',
  midpoint: 'Midpoint',
  first: 'Setting 1',
  second: 'Setting 2',
};
const names = ['A', 'B'];
const time = (t) => (t / HZ).toFixed(2) + ' s';

export function flightControls() {
  return `<div class="control-row">
    <button type="button" id="watchFlights" class="primary small">${icon('wall')} Watch six flights</button>
    <label for="pilotSkill">Familiarity</label>${select('pilotSkill', SKILLS, '0')}
    ${sensitivityControls()}
  </div>
  <div id="sensitivityOutput" hidden></div>
  <div id="flightComparison" aria-label="Six simulated flights" role="region" hidden></div>`;
}

export function bindFlights(plan, atSplit = false) {
  const root = $('#flightComparison');
  if (!root) return;
  const h = plan.target.hypothesis;
  function watch(startPaused, within = null) {
    const skill = $('#pilotSkill').value;
    const { seek, lanes, splits, end } = pairedStudy(plan, skill, within);
    const changes = within
      ? within.pair[0]
          .flatMap((x, i) =>
            x === within.pair[1][i] ? [] : [TRAITS[i] + ' ' + x + ' → ' + within.pair[1][i]]
          )
          .join(' · ')
      : '';
    root.innerHTML = `<div class="stack flight-deck">
      <div class="panel-title">
        <div><h3>${within ? 'Within ' + role[within.arm] : 'Paired flights'} · ${SKILLS[skill].title}</h3>
        <p class="note">Seed ${plan.seed} · ${CONTROLLERS[h.controller]} · ${PROBE_METRICS[h.metric]}</p></div>
        ${mark('Simulation · no responses')}
      </div>
      ${within ? `<p>Setting 1 → Setting 2 · <b>${changes}</b> · Test rule favors the ${h[within.arm]} value</p>` : ''}
      <div class="control-row flight-toolbar">
        <button type="button" id="flightPlay" class="small"></button>
        <button type="button" id="flightStep" class="small">${icon('step', 14)} Step</button>
        <input aria-label="Flight timeline" id="flightTime" type="range" min="0" step="1" max="${end}" value="0">
        <span id="flightClock" class="mono"></span>
        <select aria-label="Flight speed" id="flightSpeed">${[0.25, 0.5, 1, 2, 4].map((v) => `<option value="${v}" ${v === 1 ? 'selected' : ''}>${v}×</option>`).join('')}</select>
      </div>
      <div class="forecast-wall">
        ${lanes
          .map(
            ({ arm, side, build, values }) => `<article class="flight-card ${arm}">
          <div class="panel-title"><b>${role[arm]}</b>${mark(names[side] + ' · ' + BUILDS[build].title, 'vote-' + names[side])}</div>
          <canvas aria-label="${role[arm]} flying version ${names[side]}" class="branch"></canvas>
          <div class="flight-state"><span></span><strong class="mono"></strong></div>
          <small class="note">Interests · ${values.join(' / ')}</small>
        </article>`
          )
          .join('')}
      </div>
      <div class="control-row"><b>First different input</b>
        ${splits.map((t, i) => (t ? `<button type="button" class="small jump-input" data-tick="${t}">${icon('jump', 14)} ${names[i]} · ${time(t)}</button>` : `<small>${names[i]} · No split</small>`)).join('')}
        <span class="note">${within ? 'Setting 1 vs setting 2' : 'Primary vs contrast'} on the same version</span>
      </div>
    </div>`;
    root.hidden = false;
    const deck = root.firstElementChild;
    const refs = [...deck.querySelectorAll('.flight-card')].map((el) => ({
      canvas: el.querySelector('canvas'),
      action: el.querySelector('.flight-state span'),
      value: el.querySelector('strong'),
    }));
    const slider = $('#flightTime'),
      clock = $('#flightClock'),
      play = $('#flightPlay'),
      step = $('#flightStep'),
      speed = $('#flightSpeed');
    let t = 0,
      frame = null,
      last = 0,
      remainder = 0;
    function paint(to) {
      const flights = seek(to);
      t = to;
      clock.textContent = time(t) + ' / ' + time(end);
      slider.value = t;
      slider.setAttribute('aria-valuetext', time(t) + ' · tick ' + t);
      step.disabled = t >= end;
      flights.forEach(({ lane: l, score, done }, i) => {
        const ref = refs[i];
        // A profile keeps the same landscape on A and B. Rendering never enters the simulation.
        draw(ref.canvas, l.s, l.level, Math.floor(i / 2), { stopped: done && !l.s.finished });
        const label = l.s.finished
          ? 'Route complete'
          : done
            ? 'Time limit'
            : l.s.wait
              ? 'Recovering'
              : (l.decision?.title ?? 'Ready');
        if (ref.action.textContent !== label) ref.action.textContent = label;
        const display = num(units(score, h.metric), 3) + (h.metric === 'idleTicks' ? ' s' : '');
        if (ref.value.textContent !== display) ref.value.textContent = display;
      });
    }
    function pause(to = t) {
      if (frame != null) cancelAnimationFrame(frame);
      frame = null;
      paint(to);
      play.innerHTML = to === end ? icon('retry', 14) + ' Replay' : icon('play', 14) + ' Play';
    }
    function run(now) {
      if (!deck.isConnected) return;
      remainder += (Math.max(0, Math.min(200, now - last)) * HZ * Number(speed.value)) / 1000;
      last = now;
      const n = Math.floor(remainder);
      remainder -= n;
      if (t + n >= end) return pause(end);
      if (n > 0) paint(t + n);
      frame = requestAnimationFrame(run);
    }
    function begin() {
      if (t === end) paint(0);
      play.innerHTML = icon('pause', 14) + ' Pause';
      last = performance.now();
      remainder = 0;
      frame = requestAnimationFrame(run);
    }
    play.onclick = () => (frame == null ? begin() : pause());
    step.onclick = () => pause(Math.min(end, t + 1));
    slider.oninput = () => pause(slider.valueAsNumber);
    for (const b of deck.querySelectorAll('.jump-input')) b.onclick = () => pause(Number(b.dataset.tick));
    pause(startPaused ? (splits.find((x) => x != null) ?? 0) : 0);
    if (!startPaused) begin();
    deck.scrollIntoView({ block: deck.offsetHeight > innerHeight ? 'start' : 'center' });
  }
  $('#watchFlights').onclick = () => watch(false);
  $('#pilotSkill').onchange = () => {
    if (!root.hidden) watch(true);
  };
  bindSensitivity(plan, (skill, within) => {
    $('#pilotSkill').value = skill;
    watch(true, within);
  });
  if (atSplit) watch(true);
}
