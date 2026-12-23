import {
  $,
  $$,
  icon,
  esc,
  num,
  act,
  tiny,
  picture,
  tag,
  text,
  write,
  seconds,
  sign,
  tick,
  avg,
  heading,
  note,
  modal,
} from './kit.mjs';
import { axes, labels } from '../engine/population.mjs';
import { planMarker, planTile, statusLine, planWarning } from './strategy-panel.mjs';

export const phaseName = {
  idle: 'Ready',
  loading: 'Opening',
  running: 'Live',
  paused: 'Paused',
  closing: 'Saving',
  error: 'Error',
  stopped: 'Finished early',
  complete: 'Complete',
  recorded: 'Recording',
};
export const tone = (p) =>
  p === 'running' ? 'aqua' : p === 'error' ? 'red' : p === 'paused' ? 'gold' : '';
export const reason = (m) =>
  m.choice
    ? m.choice.again
      ? 'Chose another attempt'
      : 'Chose to stop'
    : m.switched
      ? m.switched.from + ' → ' + m.switched.to
      : m.lastReason;
export function controls(s) {
  const t = s.phase,
    record = s.recording || s.meta.archive;
  if (t === 'running' || t === 'paused')
    return (
      (t === 'paused'
        ? tiny('step', 'Advance one observation', 'jump') + act('resume', 'Resume', 'play', 'primary')
        : act('pause', 'Pause', 'pause', 'primary')) + act('stop', 'Finish', 'stop', 'quiet')
    );
  if (t === 'loading' || t === 'closing')
    return tag(phaseName[t] + '…') + (t === 'loading' ? act('stop', 'Cancel', 'stop', 'quiet') : '');
  return (
    (record && !s.meta.archive ? act('home', 'Back to session', 'pulse', 'quiet') : '') +
    (s.frame
      ? act('playback', s.playing ? 'Pause replay' : 'Replay', s.playing ? 'pause' : 'play', 'quiet')
      : '') +
    (s.meta.archive ? '' : act('mixer', 'New test', 'plus', 'primary'))
  );
}
const graphic = (seq) => {
  const lines = [
    ['skill', 'aqua'],
    ['interest', 'gold'],
    ['strain', 'coral'],
  ];
  const end = seq.length,
    skip = Math.max(1, Math.ceil(end / 340));
  const samples = seq.filter((_, i) => i % skip === 0 || i === end - 1);
  return `<svg class="spark" aria-label="Skill, curiosity and friction over time, scaled 0 to 100" role="img" viewBox="0 0 308 76" preserveAspectRatio="none">
  <path class="guide" d="M0 4H308M0 38H308M0 72H308"/>
  ${lines.map(([k, c]) => `<polyline class="${c}" points="${samples.map((r, i) => Math.round((i / (samples.length - 1 || 1)) * 307) + ',' + Math.round(72 - r.mind[k] * 0.68)).join(' ')}"/>`).join('')}
 </svg>`;
};
export function marker(l) {
  const m = l.mind;
  if (m.strategy?.decision) return planMarker(l);
  if (m.choice)
    return [
      m.choice.again ? 'Retry decision' : 'Stop decision',
      m.choice.reason + ' · margin ' + sign(m.choice.margin),
    ];
  if (m.notes.some((n) => n.type === 'start'))
    return ['Attempt ' + m.visits, m.visits === 1 ? 'Started play' : 'New start confirmed'];
  if (m.switched) return [m.switched.from + ' → ' + m.switched.to, m.lastReason];
  const result = m.practice?.last;
  if (result && !result.success)
    return [
      m.practice.rows[result.index].name + ' · missed',
      'Next up · ' + m.practice.rows[m.practice.next].name,
    ];
  const important = m.notes.find((n) => ['novelty', 'stalled', 'setback', 'breakthrough'].includes(n.type));
  if (important) return [important.label, l.plan?.goal || 'Observed'];
  return null;
}
function changeLines(seq, count) {
  const list = [];
  for (let i = seq.length - 1; i >= 0 && list.length < count; i--) {
    const l = seq[i],
      mark = marker(l);
    if (!mark) continue;
    list.push(`<button class="change" data-cmd="seek:${l.step}">
    <time>${seconds(l.ms)}</time>
    <span><strong>${esc(mark[0])}</strong><small>${esc(mark[1])}</small></span>${icon('right', 13)}</button>`);
  }
  return list.join('') || '<p class="small">Waiting for the first change.</p>';
}
function trials(m) {
  const b = m.practice;
  if (!b) return '';
  return `<div class="lesson"><div class="row"><b>Techniques</b><small>Success / tried</small></div>
 ${b.rows.map((t) => `<div class="row"><span class="${t.index === b.next ? 'amber' : ''}">${esc(t.name)}</span><small>${t.success} / ${t.trials}</small></div>`).join('')}
 <small>${b.exploring ? 'Practice sequence' : m.fixed ? 'Fixed preference' : b.prior === b.next ? 'Current preference' : 'Adjusted by experience'} · ${esc(b.rows[b.next].name)}</small></div>`;
}
function subOverview(s, rows) {
  const l = rows[s.focus],
    seq = historyFor(s, l),
    m = l.mind;
  if (s.side === 'changes')
    return `<div class="row"><b>Turning points</b>${act('ledger', 'Full log', 'log', 'textbtn')}</div><p class="small">Select any event to inspect its frame.</p><div>${changeLines(seq, 50)}</div>`;
  if (s.side === 'numbers') {
    const stats = Object.keys(l.metrics).map((k) => [
      k,
      l.metrics[k],
      avg(rows.map((r) => r.metrics[k]).filter(Number.isFinite)),
    ]);
    return `<div class="stat-table"><div><small>Game measure</small><small>Here</small><small>Group mean</small></div>${stats.map(([k, v, mean]) => `<div><span>${esc(heading(k))}</span><b>${num(v)}</b><span>${num(mean)}</span></div>`).join('')}</div>
   <p class="small">Latest sample per screen, including final samples for players who stopped.</p>
   ${act('raw', 'Inspect game state', 'book', 'quiet fit')}`;
  }
  const p = s.manifest.personas.lanes[l.id];
  const decision = m.latestChoice;
  return `${planTile(s, l, seq)}<div class="row"><span class="kicker">Modeled signals</span>${tiny('model', 'About these signals', 'info')}</div>
  <div class="keyline">${[
    ['Skill', 'skill', 'aqua'],
    ['Curiosity', 'interest', 'gold'],
    ['Friction', 'strain', 'coral'],
  ]
    .map(([title, k, cls]) => `<span class="${cls}">${title} <b>${num(m[k], 0)}</b></span>`)
    .join('')}</div>
  ${graphic(seq)}
  <div class="row minihead"><b>Preferences</b><small>Now &nbsp; / &nbsp; change</small></div>
  <div class="readings">${axes
    .map((k, i) => {
      const v = m.values[k],
        d = v - p.initial[k];
      return `<div class="${k === m.tactic ? 'chosen' : ''}"><span>${labels[i]}</span><span class="meter"><b style="width:${v}%"></b><i style="left:${p.initial[k]}%"></i></span><b>${num(v, 0)}</b><small>${Math.abs(d) < 0.05 ? '—' : sign(d)}</small></div>`;
    })
    .join('')}</div>
  <button data-cmd="model" class="return"><span><small>${decision ? 'Last decision' : 'Retry margin'}</small><strong>${decision ? (decision.again ? (decision.confirmed === null ? 'Try again' : 'Restarted') : 'Stopped') : esc(m.driver)}</strong></span><b>${sign(decision?.margin ?? m.margin)}</b>${icon('info', 14)}</button>
  ${trials(m)}
  <div class="row minihead"><b>Turning points</b>${act('side:changes', 'All changes', 'right', 'textbtn')}</div>
  <div>${changeLines(seq, 5)}</div>`;
}
const historyFor = (s, l) =>
  s.history
    .slice(0, l.step + 1)
    .map((f) => f.lanes[l.id])
    .filter((r) => r?.mind && !r.heldFrame);

function portrait(s, l) {
  const p = s.manifest.personas.lanes[l.id];
  return picture(s.cards[p.card - 1], 36);
}
function tile(s, l) {
  return `<article class="screen" data-slot="${l.id}">
  <button class="tile-main" data-cmd="watch:${l.id}" aria-label="Watch ${esc(l.name)}, screen ${l.id + 1}">
  <span class="shot"><img class="capture" alt="${esc(s.meta.title)} screen ${l.id + 1}"></span>
  <span class="tile-title">${portrait(s, l)}<span><b>${esc(l.name)}</b><small>${esc(l.audience)}</small></span><span class="tele"></span></span>
  <span class="tile-foot"><span class="motion-mark"></span><span class="intent"></span><small class="trailing"></small></span>
  </button>${tiny('zoom:' + l.id, 'Expand ' + l.name + ' screen ' + (l.id + 1), 'expand')}</article>`;
}
export function renderRoom(s) {
  $('#desk').className = 'live';
  $('#desk').innerHTML =
    `<div class="room-head"><div class="title-unit"><div class="row"><h1>${esc(s.meta.title)}</h1><span id="phase"></span></div><small id="sessionlabel"></small></div>
  <div class="row tight wrap" id="liveButtons"></div></div>
 <div class="warning" id="problem" role="alert" hidden></div>
 <div id="studio"><div id="stage"><div id="wall"></div>
  <div class="scrub"><div class="row compact" id="time-controls"></div>
  <span id="clock"></span>
  <input aria-label="Review captured frames" id="scrub" type="range" min="0" value="0" max="1">
  <span id="endclock"></span>
  <div class="row compact" id="snapback"></div>
  ${tiny('wide', 'Toggle full wall', 'wall')}
  </div></div>
  <aside id="side" class="panel">
   <div id="who"></div>
   <div id="callout"></div>
   <div class="row tabs">${['Profile', 'Changes', 'Numbers'].map((v) => act('side:' + v.toLowerCase(), v, '', 'tab')).join('')}</div>
   <div id="panelBody"></div>
  </aside>
 </div>`;
  $('#scrub').oninput = (e) => s.seek(+e.target.value);
  paint(s);
}
export function paint(s) {
  if (s.page !== 'room') return;
  const { frame, manifest, phase, focus } = s,
    meta = manifest || s.meta;
  const frozen = s.pos !== null,
    playing = s.playing;
  write(
    '#phase',
    tag(
      frozen ? (playing ? 'Replay' : 'Review') : phaseName[phase] || 'Ready',
      frozen ? 'gold' : tone(phase)
    )
  );
  text(
    '#sessionlabel',
    [
      meta.personas.config.name,
      statusLine(s) || (meta.personas.config.adapt ? 'Adaptive' : 'Fixed'),
      meta.count + ' bots',
      'Seed ' + meta.seed,
    ].join('  /  ')
  );
  write('#liveButtons', (s.zoom ? act('unzoom', 'All screens', 'back', 'quiet') : '') + controls(s));
  const problem = $('#problem');
  const warn = s.problem || planWarning(s);
  problem.hidden = !warn;
  text(problem, warn || '');
  const wall = $('#wall');
  if (!frame || !manifest) {
    wall.className = 'emptywall';
    wall.dataset.id = '';
    wall.innerHTML = `<div><span class="kicker">The Gauntlet</span><h2>${phase === 'loading' ? 'Opening isolated games…' : phase === 'error' ? 'Test stopped' : 'Ready for a new group'}</h2><p>${esc(meta.question)}</p>${phase !== 'loading' ? act('mixer', 'Choose audience', 'study', 'primary') : ''}</div>`;
    for (const id of ['who', 'callout', 'panelBody', 'time-controls', 'snapback']) write('#' + id, '');
    text('#clock', '0:00');
    text('#endclock', '0:00');
    $('#scrub').disabled = true;
    return;
  }
  if (!frame.lanes[focus]) s.focus = 0;
  const rows = frame.lanes,
    l = rows[s.focus],
    p = manifest.personas.lanes[s.focus];
  const id = manifest.id + (s.zoom ? '-' + s.focus : '-all'),
    n = s.zoom ? 1 : rows.length;
  if (wall.dataset.id !== id) {
    wall.dataset.id = id;
    wall.className = s.zoom
      ? 'single screens'
      : n > 1 && meta.viewport.width / meta.viewport.height < 1.5
        ? 'screens portrait-mode'
        : 'screens';
    const cols = n === 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4;
    wall.style.setProperty('--cols', cols);
    wall.style.setProperty('--rows', Math.ceil(n / cols));
    wall.innerHTML = (s.zoom ? [l] : rows).map((r) => tile(s, r)).join('');
  }
  $('#studio').classList.toggle('wide', s.wide);
  for (const el of $$('.screen')) {
    const r = rows[Number(el.dataset.slot)];
    const selected = r.id === s.focus;
    el.classList.toggle('selected', selected);
    el.classList.toggle('ended', r.terminal);
    el.querySelector('.tile-main').setAttribute('aria-pressed', String(selected));
    const img = el.querySelector('.capture');
    if (img.dataset.t !== String(r.step)) {
      img.dataset.t = String(r.step);
      img.src = 'data:image/jpeg;base64,' + r.jpeg;
    }
    const pair = Object.entries(r.metrics)
      .slice(0, 2)
      .map(([k, v]) => heading(k) + ' ' + num(v, 0));
    const tele = el.querySelector('.tele');
    if (tele.dataset.value !== pair.join('|')) {
      tele.dataset.value = pair.join('|');
      tele.innerHTML = pair.map((v) => '<span>' + esc(v) + '</span>').join('');
    }
    const caption = r.terminal
      ? 'Stopped'
      : r.mind.pending !== null
        ? 'Retry chosen'
        : r.plan?.goal || 'Opening';
    text(el.querySelector('.intent'), caption);
    el.querySelector('.intent').title = r.terminal ? r.mind.choice?.reason || r.status : caption;
    text(el.querySelector('.trailing'), r.terminal ? 'Final' : '#' + (r.mind.visits || 1));
  }
  const c = s.cards[p.card - 1];
  write(
    '#who',
    `<div class="profile">${picture(c, 54)}<div><span class="kicker">${esc(c.title)} · ${s.focus + 1}/${rows.length}</span><h2>${esc(c.name)}</h2><small>${esc(p.lens)} · ${esc(p.tier)}</small></div>
 ${tiny('zoom:' + l.id, s.zoom ? 'Show all screens' : 'Expand player', s.zoom ? 'wall' : 'expand')}</div>`
  );
  const m = l.mind;
  write(
    '#callout',
    `<div class="row"><span class="kicker">${esc(labels[m.focus])} ${m.fixed ? '· Fixed' : ''}</span><span class="small">${esc(l.status)}</span></div>
  <strong>${esc(l.terminal ? 'Stop here' : m.pending !== null ? 'Try again' : meta.personas.actions[m.focus])}</strong>
  <p>${esc(l.terminal || m.pending !== null ? m.latestChoice?.reason : l.plan?.reason || m.lastReason)}</p>
  ${m.practice ? `<small class="next-shot">${esc(m.practice.last ? m.practice.rows[m.practice.last.index].name + (m.practice.last.success ? ' worked' : ' missed') + ' · ' : l.plan?.technique != null ? 'Using ' + m.practice.rows[l.plan.technique].name + ' · ' : '')}${l.terminal ? 'Final attempt' : 'Next ' + esc(m.practice.rows[m.practice.next].name)}${m.practice.exploring ? ' · practice' : m.practice.next !== m.practice.prior ? ' · learned' : ''}</small>` : ''}`
  );
  for (const tab of $$('.tab'))
    tab.setAttribute('aria-pressed', String(tab.dataset.cmd === 'side:' + s.side));
  const body = $('#panelBody');
  const key = [manifest.id, s.focus, s.side].join('/');
  if (
    body.dataset.key !== key ||
    s.pos !== null ||
    (!body.matches(':focus-within') &&
      !body.matches(':active') &&
      (!body.matches(':hover') || s.side !== 'changes'))
  ) {
    body.dataset.key = key;
    write('#panelBody', subOverview(s, rows));
  }
  const scrub = $('#scrub');
  scrub.disabled = s.latest === 0;
  scrub.max = Math.max(1, s.latest);
  if (!scrub.matches(':active')) scrub.value = frame.index;
  scrub.setAttribute('aria-valuetext', 'Step ' + frame.index + ' of ' + s.latest);
  const paused = ['recorded', 'stopped', 'complete', 'error'].includes(phase) || frozen;
  write(
    '#time-controls',
    tiny('prev', 'Previous frame', 'step') +
      (paused
        ? tiny('playback', playing ? 'Pause replay' : 'Play recording', playing ? 'pause' : 'play')
        : '') +
      tiny('next', 'Next frame', 'jump')
  );
  const latestMs = Math.max(...s.history.at(-1).lanes.map((r) => r.ms));
  text('#clock', seconds(Math.max(...rows.map((r) => r.ms))));
  text('#endclock', seconds(latestMs));
  write(
    '#snapback',
    frozen
      ? act('latest', phase === 'running' ? 'Live' : 'Latest', 'pulse', 'textbtn')
      : `<small class="stepno">Step ${frame.index} / ${phase === 'recorded' ? s.latest : meta.steps}</small>`
  );
}
function tipping(q) {
  const influential = q.terms.filter(([, v]) => v !== 0 && Math.round((q.margin - v) * 10) > 0 !== q.again);
  if (!influential.length) return '<p>Removing any single term leaves the same choice.</p>';
  return `<p>Holding everything else fixed, removing <b>${influential.map(([name]) => esc(name)).join('</b> or <b>')}</b> would reverse this choice in the model.</p>`;
}
export function modelInfo(s) {
  const l = s.frame?.lanes[s.focus],
    m = l?.mind,
    q = m?.latestChoice;
  modal(
    'What changed?',
    `<div class="stack">
  ${note('Every signal here comes from a controller rule. No player has reported an emotion. The retry margin is a decision threshold, not a percentage.')}
  <p>${esc((s.manifest || s.meta).personas.scope)}</p>
  ${
    m
      ? `<p><b>${esc(l.name)} · ${esc(l.lens)}</b><br>${esc(s.cards[s.manifest.personas.lanes[l.id].card - 1].ways[s.manifest.personas.lanes[l.id].variant][1])}</p>
  <p><b>Current goal</b> · ${esc(m.goal)}<br>Last cue at step ${m.lastAt} · ${esc(m.lastReason)}<br>${m.switches} goal changes · ${m.distinct} discoveries · ${m.visits} starts.</p>`
      : ''
  }
  <p>Skill grows with practice. First discoveries raise curiosity. Setbacks raise friction and the priority of safety. A new goal must beat the old one by enough to justify a switch. White ticks show starting preferences on a 0–100 scale.</p>
  ${m?.practice ? trials(m) + '<p>Fresh players try each technique once when possible. Returning players can start with discounted practice counts. Only resolved opportunities count. The learner combines priorities with its own history and a bonus for less familiar techniques. The fixed control records the same counts without using them.</p>' : ''}
  <p>At an ending, a positive margin leads to a retry. A later game start must confirm it. The fixed control keeps its original skills and preferences and still considers the number of completed attempts.</p>
  ${q ? `<div class="block"><h3>Attempt ${q.attempt} · ${esc(q.outcome)}</h3>${q.terms.map(([k, v]) => `<div class="row"><span>${esc(k)}</span><b>${sign(v)}</b></div>`).join('')}<div class="row total"><b>${q.again ? (q.confirmed === null ? 'Retry requested' : 'Restart confirmed') : 'Stop'}</b><strong>${sign(q.margin)}</strong></div></div>${tipping(q)}<small>This calculation describes the rule at this moment. Changing a game mechanic might also change the rest of the run.</small>` : '<small>No completed attempt for this player yet.</small>'}
 </div>`
  );
}
