import { api } from '../ui.mjs';
import { $, esc, options, modal, seconds, icon, text, num, notify } from './kit.mjs';
import { labels } from '../engine/population.mjs';
import { controlInputs } from '../engine/matched.mjs';

const action = (p) =>
  p
    ? [
        ...p.hold,
        ...p.tap,
        p.button,
        ...p.clicks.map((pt) => 'Click ' + pt.x + ',' + pt.y),
        p.point ? 'Move ' + p.point.x + ',' + p.point.y : '',
      ]
        .filter(Boolean)
        .join(' · ') || 'Idle'
    : 'Start';
const elapsed = (ms) => seconds(ms) + '.' + String(Math.floor(ms / 10) % 100).padStart(2, '0');
const single = (side, i) => `<article class="duel-side" data-side="${i}">
 <div class="row"><b>${esc(side.label)}</b><time></time></div>
 <div class="duel-screen"><img alt="${esc(side.label)} recorded play"><small hidden>First attempt ended</small></div>
 <div class="duel-info"></div></article>`;
export async function pairedView(pair, index, ms, at) {
  let seat = index,
    step = 0,
    playing = false,
    timer,
    version = 0;
  modal(
    'Side-by-side replay',
    `<div id="duel">
 <div class="duel-head"><label>Player<select id="duelPlayer">${options(
   pair.rows.map((r, i) => [i, r.number + ' · ' + r.name]),
   index
 )}</select></label>
 <div><b id="duelBoundary"></b><p id="duelCount" class="small"></p></div></div>
 <div class="duel-screens">${single(pair.left, 0)}${single(pair.right, 1)}</div>
 <div class="duel-controls"><button aria-label="Previous step" id="duelPrevious" class="quiet">${icon('back')}</button>
 <button class="primary" id="duelPlay">Play</button>
 <button aria-label="Next step" id="duelNext" class="quiet">${icon('right')}</button>
 <input type="range" min="0" id="duelTime" aria-label="Compare replay step">
 <button class="quiet" id="duelChange">First change</button><span class="small" id="duelStep"></span></div>
 <p id="duelSummary" class="small" role="status"></p></div>`,
    'large'
  );
  const box = $('#modal'),
    root = $('#duel'),
    slider = $('#duelTime'),
    play = $('#duelPlay');
  const active = () => box.open && root.isConnected;
  const sides = [pair.left, pair.right];
  const max = () => Math.max(...sides.map((s) => s.rows[seat].step));
  const pause = () => {
    playing = false;
    clearTimeout(timer);
    play.textContent = 'Play';
  };
  const fetchFrame = (side, t, p) =>
    api(
      'live?recording=' +
        encodeURIComponent(side.id) +
        '&at=' +
        Math.min(t, side.rows[p].step) +
        '&seat=' +
        p
    );
  const draw = async (where, playOn = false) => {
    clearTimeout(timer);
    if (!playOn) pause();
    const rev = ++version,
      t = Math.min(max(), Math.max(0, where));
    const start = performance.now();
    slider.value = String(t);
    try {
      const frames = await Promise.all(sides.map((side) => fetchFrame(side, t, seat)));
      if (!active() || version !== rev) return;
      step = t;
      const held = frames.map((l) => l.step !== step);
      const changed =
        JSON.stringify(controlInputs(frames[0].plan)) !== JSON.stringify(controlInputs(frames[1].plan));
      for (const [i, l] of frames.entries()) {
        const el = root.querySelector('[data-side="' + i + '"]'),
          m = l.mind;
        el.querySelector('img').src = 'data:image/jpeg;base64,' + l.jpeg;
        el.querySelector('time').textContent = elapsed(l.ms);
        el.querySelector('.duel-screen small').hidden = !held[i];
        const metrics = Object.entries(l.metrics)
          .slice(0, 3)
          .map(([k, v]) => esc(k) + ' <b>' + num(v, 0) + '</b>')
          .join(' · ');
        const plan = action(l.plan);
        el.querySelector('.duel-info').innerHTML =
          `<div class="row wrap"><b>${esc(labels[l.intent?.focus ?? m.focus])}${l.intent?.planner ? ' · planner' : ''}</b><span>${esc(l.plan?.goal || 'Opening')}</span></div>
      <code>${esc(plan)}</code><small>${metrics} · Skill ${num(m.skill, 1)}</small>`;
      }
      text('#duelStep', 'Step ' + step + ' / ' + max());
      text(
        '#duelSummary',
        held.some(Boolean)
          ? 'One side is held at its first ending. Further steps are excluded from input differences.'
          : (changed ? 'Different inputs. ' : 'Same inputs. ') +
              (step === pair.rows[seat].first ? 'First change. ' : '') +
              'Goals show the intent before the move. Game values follow the move. Aligned by step.'
      );
      root.classList.toggle('different', changed && !held.some(Boolean));
      $('#duelPrevious').disabled = !step;
      $('#duelNext').disabled = step === max();
      if (playing && step < max())
        timer = setTimeout(() => draw(step + 1, true), Math.max(8, ms - (performance.now() - start)));
      else pause();
    } catch {
      if (active() && rev === version) {
        pause();
        text('#duelSummary', 'A recorded frame is unavailable. Check both local archives.');
      }
    }
  };
  const select = async (start) => {
    pause();
    const row = pair.rows[seat];
    text(
      '#duelBoundary',
      row.first === null ? 'Identical shared inputs' : 'First input change · step ' + row.first
    );
    text('#duelCount', row.changed + ' of ' + row.shared + ' shared steps differ · board ' + row.seed);
    slider.max = String(max());
    $('#duelChange').disabled = row.first === null;
    await draw(start ?? row.first ?? 0);
  };
  $('#duelPlayer').onchange = (e) => {
    seat = Number(e.target.value);
    select();
  };
  $('#duelPrevious').onclick = () => draw(step - 1);
  $('#duelNext').onclick = () => draw(step + 1);
  $('#duelChange').onclick = () => draw(pair.rows[seat].first ?? 0);
  slider.oninput = () => {
    pause();
    version++;
    timer = setTimeout(() => draw(+slider.value), 55);
  };
  play.onclick = () => {
    if (playing) {
      pause();
      return;
    }
    playing = true;
    play.textContent = 'Pause';
    draw(step === max() ? 0 : step + 1, true);
  };
  box.addEventListener(
    'close',
    () => {
      version++;
      pause();
    },
    { once: true }
  );
  await select(at);
}
