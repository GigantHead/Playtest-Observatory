import {
  $,
  api,
  btn,
  ib,
  mark,
  esc,
  dialog,
  close,
  empty,
  toast,
  stamp,
  when,
  pct,
  num,
  saveBlob,
} from './ui.mjs';
import { PROFILES } from './engine/pilots.mjs';
import { BUILDS } from './engine/course.mjs';
import { playback } from './engine/session.mjs';

let sessions = [],
  opinions = [];
function draw(query = '') {
  const visible = sessions.filter((r) =>
    [
      r.id,
      r.config.seed,
      BUILDS[r.config.build].title,
      r.config.question,
      r.config.audience,
      ...r.config.profiles.map((k) => PROFILES[k].title),
    ]
      .join(' ')
      .toLowerCase()
      .includes(query.toLowerCase())
  );
  $('#runList').innerHTML = visible.length
    ? visible
        .map((r) => {
          const c = r.config,
            s = r.summary,
            key = r.file;
          const notes = opinions.filter((v) => v.recording === key);
          return `<article class="section panel stack">
      <div class="panel-title">
       <div class="hstack flexwrap"><h2>Sky Relay · ${BUILDS[c.build].title}</h2>
        ${mark(r.status)}${s.findings ? mark(s.findings + ' findings', 'bad') : ''}
       </div>
       <span class="note">${when(r.created)} · ${esc(r.id.slice(0, 8))} · ${num(r.bytes / 1024, 0)} KB</span>
      </div>
      <p>${esc(c.question)}</p>
      <p class="note">${PROFILES[c.profiles[0]].title} · Seed ${c.seed} · ${stamp(r.ticks)} · ${s.n} pilots · ${s.finished} finished · ${pct(s.clearRate)} gate success · ${s.crashes} collisions</p>
      ${notes
        .map(
          (
            v
          ) => `<details class="block"><summary>${esc(v.source)} opinion · ${esc(v.review.verdict)} · ${when(v.created)}</summary>
        <p>${esc(v.review.observation)}</p><p>${esc(v.review.next)}</p><p>Evidence · ${esc(v.review.evidence.join(', ') || 'None')}</p>
        ${btn('note-json:' + v.file, 'Export opinion', 'download', 'small')}</details>`
        )
        .join('')}
      <div class="panel-title"><div class="btn-row">
        ${
          btn('replay:' + key, 'Replay', 'play', 'small primary') +
          btn('report:' + key, 'Results', 'bars', 'small') +
          btn('rerun:' + key, 'Run again', 'retry', 'small') +
          btn('download:' + key, 'JSON', 'download', 'small')
        }</div>
        ${ib('forget:' + key, 'Remove recording', 'trash', 'small ghost')}</div>
     </article>`;
        })
        .join('')
    : empty(
        'No matching recordings',
        query
          ? 'Try a different search.'
          : 'Completed tests save here. You can also save a snapshot during a run.',
        btn('view:room', 'View monitor', 'wall')
      );
}
export async function render(app, A) {
  const [s, n] = await Promise.all([api('play'), api('review')]);
  if (app.view !== 'library') return;
  sessions = s;
  opinions = n;
  $('#main').innerHTML = `<header class="page-head">
    <div><h1>History</h1><p>${s.length} local recordings · ${num(s.reduce((a, b) => a + b.bytes, 0) / 1048576, 2)} MB · Stored on this computer</p></div>
    <div class="actions">
      <input type="search" id="search" aria-label="Search saved tests" placeholder="Search tests or seeds">
      <input type="file" id="import" accept=".json,application/json" hidden>
      ${btn('import', 'Open JSON', 'book') + btn('save', 'Save current', 'save', 'primary')}
    </div></header>
    <div id="runList" class="stack"></div>`;
  $('#search').oninput = (e) => draw(e.target.value);
  $('#import').onchange = A.guard(async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 24 * 1024 * 1024) throw Error('Choose a full JSON recording smaller than 24 MB.');
    let r;
    try {
      r = JSON.parse(await file.text());
    } catch {
      throw Error('Choose a JSON recording exported from the monitor.');
    }
    playback(r).verify(true);
    await A.openRun(r);
    toast('Recording validated. Save to keep a local copy.');
  });
  draw();
}

export async function act(cmd, arg, el, app, A) {
  if (cmd === 'import') {
    $('#import').click();
    return true;
  }
  if (cmd === 'note-json') {
    saveBlob('review-' + arg + '.json', JSON.stringify(opinions.find((v) => v.file === arg)));
    return true;
  }
  if (!['replay', 'report', 'rerun', 'download', 'forget', 'remove'].includes(cmd)) return false;
  const r = sessions.find((v) => v.file === arg);
  if (!r) throw Error('No such recording.');
  if (cmd === 'forget') {
    dialog(
      'Remove this recording?',
      `<p>This removes the selected local file and its saved opinions. Downloaded exports and human responses are separate.</p>`,
      btn('cancel', 'Keep') + btn('remove:' + arg, 'Remove', 'trash', 'danger')
    );
    return true;
  }
  if (cmd === 'remove') {
    await api('remove', { kind: 'play', file: arg });
    app.saved.delete(r.id + '-' + r.ticks + '-' + r.status);
    close();
    await render(app, A);
    toast('Recording removed.');
    return true;
  }
  if (cmd === 'rerun') {
    A.begin(r.config);
    return true;
  }
  const run = await api('play/' + arg);
  if (cmd === 'download') {
    saveBlob('sky-relay-' + r.id.slice(0, 8) + '.json', JSON.stringify(run));
    return true;
  }
  app.focus = null;
  await A.openRun(run, arg, cmd === 'report' ? run.ticks : 0);
  if (cmd === 'report') await A.go('results');
  return true;
}
