import { HZ } from './engine/course.mjs';
import { MOVE } from './engine/pilots.mjs';
import { rescue } from './engine/rescue.mjs';
import { draw } from './art/sky.mjs';
import { $, btn, dialog, esc, mark, num, saveBlob } from './ui.mjs';

export function showRescue(run, id) {
  const { summary: s, pilot, level, observed, alternative } = rescue(run, id);
  const last = s.windows.at(-1);
  const heading = alternative
    ? `Last chance · ${num(s.rescueTicks / HZ, 3)} s before contact`
    : 'No clear in this window';
  const panel = (title, key, path) => `<div class="stack">
    <div class="panel-title"><h3>${title}</h3>${mark(num(path.margin, 3) + ' px', path.cleared ? 'ok' : 'bad')}</div>
    <canvas class="branch" width="384" height="170" id="${key}Game" aria-label="${title} approach"></canvas>
    <div class="panel-title"><span id="${key}Move"></span><small>${path.cleared ? 'Cleared' : 'Collision'} at tick ${s.contact}</small></div>
   </div>`;
  dialog(
    'Alternative controls · ' + id,
    `<div class="stack">
    <div class="panel-title"><h2>${heading}</h2>${mark('Simulation · ' + pilot.name)}</div>
    <p>Gate ${s.gate} · seed ${s.seed}. Replayed the same approach up to each decision, then tried every combination of climb, coast and dive up to contact, beginning with the last input.</p>
    <div class="${alternative ? 'group two' : 'branch-single'}">
      ${panel('Recorded', 'before', observed)}
      ${alternative ? panel('Possible clear', 'after', alternative) : ''}
    </div>
    <div class="control-row">
      <button id="branchPlay" type="button" class="small">Play slowly</button>
      <input id="branchTime" class="grow" type="range" min="0" max="${observed.frames.length - 1}" step="1" aria-label="Inspect approach">
      <span id="branchClock" class="mono"></span>
    </div>
    ${
      alternative
        ? `<p>${last.best.changes} changed ${last.best.changes === 1 ? 'command' : 'commands'}.
      ${last.best.retained ? 'The alternative kept at least as many crystals.' : 'All clears from this late decision sacrificed a crystal.'}
      ${last.decisions > 1 ? 'Every shorter window ended in a collision.' : ''}</p>
      <div class="table-wrap"><table><thead><tr><th>Decision</th><th>Tick</th><th>Recorded</th><th>Alternative</th></tr></thead>
      <tbody>${s.alternative
        .map(
          (row) => `<tr><td>${esc(row.id)}</td><td>${row.t}</td><td>${MOVE[row.original + 1]}</td>
        <td>${row.original === row.move ? MOVE[row.move + 1] : mark(MOVE[row.move + 1], 'ok')}</td></tr>`
        )
        .join('')}</tbody></table></div>`
        : `<p class="warn">No sequence cleared the gate in the final ${last.decisions} decisions.
        ${s.exhaustedApproach ? 'This covers one approach from its exact starting state.' : 'An earlier change might have worked.'} Other starting states, timing or abilities remain untested.</p>`
    }
    <details><summary>Search counts and limits</summary>
      <div class="table-wrap"><table><thead><tr><th>Inputs</th><th>Lead time</th><th>Clears</th><th>Kept pickup count</th></tr></thead>
      <tbody>${s.windows.map((w) => `<tr><td>${w.decisions}</td><td>${num(w.leadTicks / HZ, 3)} s</td><td>${w.clears} / ${num(w.tested)}</td><td>${w.keep}</td></tr>`).join('')}</tbody></table></div>
      <p>The horizon ends at the first window with a solution or seven decisions. The clock shows states before each tick, ending just before impact. Each input lasts for the original command interval. The search has hindsight and assumes perfect execution. A possible save does not establish whether a person saw the cue or could react.</p>
    </details>
  </div>`,
    btn('event:' + id, 'Back to event', 'back', 'ghost') +
      '<div class="spacer"></div><button id="exportBranch" type="button">Save trace</button>' +
      btn('cancel', 'Done', 'check', 'primary'),
    'wide'
  );
  const slider = $('#branchTime'),
    play = $('#branchPlay');
  const paint = (i) => {
    for (const [key, path] of [
      ['before', observed],
      ['after', alternative],
    ])
      if (path) {
        const state = path.frames[i];
        draw($('#' + key + 'Game'), state, level, pilot.theme);
        $('#' + key + 'Move').textContent = MOVE[state.move + 1];
      }
    $('#branchClock').textContent =
      'Tick ' + (observed.frames[i].t + 1) + ' · ' + (observed.frames.length - i) + ' left';
    slider.value = i;
  };
  let frame = 0;
  const pause = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    play.textContent = 'Play slowly';
  };
  slider.oninput = () => {
    pause();
    paint(Number(slider.value));
  };
  play.onclick = () => {
    if (frame) {
      pause();
      return;
    }
    let now;
    const render = (t) => {
      if (!slider.isConnected || !$('#popup').open) return;
      // A frame timestamp can precede the click. Use one clock for the whole animation.
      now ??= t;
      const i = Math.floor(((t - now) * HZ) / 4000);
      if (i >= observed.frames.length) {
        pause();
        return;
      }
      paint(i);
      frame = requestAnimationFrame(render);
    };
    play.textContent = 'Pause';
    frame = requestAnimationFrame(render);
  };
  $('#exportBranch').onclick = () =>
    saveBlob('sky-relay-' + id + '-branch.json', JSON.stringify(s, null, 2));
  paint(observed.frames.length - 1);
}
