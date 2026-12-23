import {
  SURVEY,
  DETAILED,
  goals,
  finalGoals,
  interests,
  importance,
  laterFactors,
  level,
  factors,
  ratings,
  retry,
  answers,
  week,
} from '../engine/fieldwork.mjs';
// This function is embedded in a portable file by sheet(). No framework,
// remote resources, arbitrary study labels, server or player tracking.
function respondent(link, schema, legacy, axes) {
  const get = (id) => document.getElementById(id);
  let first = null;
  const error = (x) => (get('message').textContent = x);
  const words = (key) => get(key).value;
  const keys = ['goal', 'experience', 'enjoyment', 'frustration', 'intent', 'again', 'reason'];
  function deliver(data) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download =
      'gauntlet-response-' + data.token.slice(0, 8) + (data.week === 'pending' ? '' : '-week') + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    error(
      'Your copy is ready. Share it only if you choose to. Keep the original file for a follow-up. Nothing was uploaded.'
    );
  }
  function show(section) {
    for (const el of document.querySelectorAll('section')) el.hidden = el.id !== section;
    error('');
    window.scrollTo(0, 0);
  }
  get('begin').onclick = () => {
    if (!get('agree').checked) return error('Read the study note and choose whether to take part.');
    if (!words('goal') || !words('experience')) return error('Choose one option for each question.');
    first = {
      schema,
      source: 'self-report',
      consent: true,
      ...link,
      token: crypto.randomUUID(),
      goal: words('goal'),
      experience: words('experience'),
      interests: Object.fromEntries(axes.map((k) => [k, words('pref-' + k) || 'skip'])),
      weekReason: 'skip',
    };
    show('break');
  };
  get('played').onclick = () => show('post');
  get('save').onclick = () => {
    if (keys.slice(2).some((k) => !words(k)))
      return error('Choose one option for each question. You can skip any rating.');
    const row = { ...first, week: 'pending', finalGoal: words('finalGoal') || 'skip' };
    for (const k of keys.slice(2)) row[k] = words(k);
    deliver(row);
  };
  get('follow').onclick = () => get('prior').click();
  get('prior').onchange = async (e) => {
    try {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 8192) throw Error();
      const x = JSON.parse(await f.text());
      if (
        ![schema, legacy].includes(x.schema) ||
        x.source !== 'self-report' ||
        x.consent !== true ||
        x.study !== link.study ||
        x.build !== link.build ||
        !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x.token) ||
        x.week !== 'pending'
      )
        throw Error();
      const previous = { schema: x.schema, source: 'self-report', consent: true, ...link, token: x.token };
      for (const key of keys) {
        if (typeof x[key] !== 'string' || !x[key] || ![...get(key).options].some((o) => o.value === x[key]))
          throw Error();
        previous[key] = x[key];
      }
      if (x.schema === schema) {
        if (
          x.weekReason !== 'skip' ||
          !x.interests ||
          typeof x.finalGoal !== 'string' ||
          !x.finalGoal ||
          ![...get('finalGoal').options].some((o) => o.value === x.finalGoal)
        )
          throw Error();
        previous.finalGoal = x.finalGoal;
        previous.interests = {};
        for (const k of axes) {
          const v = x.interests[k];
          if (typeof v !== 'string' || !v || ![...get('pref-' + k).options].some((o) => o.value === v))
            throw Error();
          previous.interests[k] = v;
        }
      }
      first = previous;
      get('week').value = '';
      get('weekReason').value = '';
      get('weekReason').closest('label').hidden = true;
      get('confirm').checked = false;
      show('later');
    } catch {
      error('Use your first response file for this exact study.');
    } finally {
      e.target.value = '';
    }
  };
  get('week').onchange = () => {
    get('weekReason').closest('label').hidden =
      first.schema !== schema || !['yes', 'no'].includes(words('week'));
    get('weekReason').value = '';
  };
  get('finish').onclick = () => {
    if (!get('confirm').checked || !words('week'))
      return error('Confirm the full week has passed and choose one answer.');
    const week = words('week');
    const item = { ...first, week };
    if (first.schema === schema)
      item.weekReason = ['yes', 'no'].includes(week) ? words('weekReason') || 'skip' : 'skip';
    deliver(item);
  };
  for (const btn of document.querySelectorAll('.discard')) btn.onclick = () => location.reload();
}
export function sheet(link) {
  const field = (id, question, list, hint = '') =>
    `<label>${question}<small>${hint}</small><select id="${id}"><option value="">Select one…</option>${Object.entries(
      list
    )
      .map(([k, v]) => `<option value="${k}">${v}</option>`)
      .join('')}</select></label>`;
  // All player-facing wording is fixed. Only the two non-identifying study IDs vary.
  const data = JSON.stringify({ study: link.study, build: link.build }).replaceAll('<', '\\u003c');
  const script =
    '(' +
    respondent.toString() +
    ')(' +
    data +
    ',' +
    [DETAILED, SURVEY, Object.keys(interests)].map((v) => JSON.stringify(v)).join(',') +
    ');';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
 <meta name="viewport" content="width=device-width,initial-scale=1"><title>Player check-in · The Gauntlet</title>
 <style>
 *{box-sizing:border-box}[hidden]{display:none!important}summary{color:#f6b76b;cursor:pointer}body{color:#e9e1d3;background:#10151b;font:16px/1.55 system-ui;margin:0}main{max-width:680px;margin:auto;padding:44px 24px}
 h1{font-size:clamp(30px,5vw,43px);line-height:1.08;letter-spacing:-.04em;margin:18px 0}
 p,small{color:#b8c3cb}small{font-size:14px;display:block;font-weight:400}strong,#message{color:#f6b76b}strong{letter-spacing:2px;font-size:12px}
 button,select{background:#202c36;color:inherit;border-radius:9px;font:inherit;border:1px solid #41535e;padding:12px 14px;max-width:100%;cursor:pointer}
 select{display:block;width:100%;margin-top:8px}button{margin:10px 6px 0 0;font-weight:650}
 button.main{background:#f6b76b;color:#10151b}label{display:block;margin:20px 0;font-weight:600}input{width:19px;height:19px;vertical-align:middle}button:focus-visible,select:focus-visible{outline:3px solid #82d3cb}
 </style></head><body><main><strong>THE GAUNTLET &nbsp; / &nbsp; PLAYER CHECK-IN</strong>
 <section id="pre"><h1>Before you play</h1><p>Participation is optional. Your responses will help the game team compare play experiences. There is no right answer. You can close this page at any time.</p>
 <p>This page works offline. If you choose to save, it creates a file with your answers, a random response code, the study and a game build code. It asks for no name and sends nothing. Sharing the file gives the study organizer those answers. Ask them about access, deletion and how long they keep it.</p>
 ${field('goal', 'What would you most like to do today?', goals)}
 ${field('experience', 'How familiar are you with games like this?', level)}
 <details><summary>Optional · What do you enjoy in games?</summary><p>How much does each of these matter to you today? You can leave any item blank.</p>
 ${Object.entries(interests)
   .map(([key, label]) => field('pref-' + key, label, importance))
   .join('')}</details>
 <label><input type="checkbox" id="agree"> I choose to take part and understand what is saved.</label>
 <button id="begin" class="main">Continue</button><button id="follow">Open my 7-day follow-up</button><input id="prior" type="file" hidden accept=".json"></section>
 <section id="break" hidden><h1>Play at your own pace</h1><p>Keep this tab open. Return here once you are done playing. You decide when to stop.</p><button class="main" id="played">I finished playing</button><button class="discard">Discard</button></section>
 <section id="post" hidden><h1>How did it go?</h1>
 ${field('enjoyment', 'How much did you enjoy playing?', ratings, '1 = not at all. 7 = very much.')}
 ${field('frustration', 'How frustrated did you feel?', ratings, '1 = not at all. 7 = extremely.')}
 ${field('again', 'What happened after the first attempt ended?', retry, 'Choose “no free choice” for an automatic restart or if someone asked you to continue.')}
 ${field('intent', 'Would you choose to play on another day?', answers)}
 ${field('reason', 'What mattered most when deciding whether to try again in this session?', factors)}
 ${field('finalGoal', 'What were you trying to do by the end?', finalGoals, 'Optional. Your goal might have stayed the same.')}
 <button class="main" id="save">Save my response</button><button class="discard">Discard</button></section>
 <section id="later" hidden><h1>One week later</h1>
 <p>Your original choices will stay together with this answer under the same random code.</p>
 ${field('week', 'Did you come back to play by choice between 24 hours and 7 days after your first session?', { yes: 'Yes', no: 'No, although I had access', unavailable: week.unavailable, unknown: 'Unsure / skip' })}
 ${field('weekReason', 'What most influenced whether you came back?', laterFactors, 'Optional. Think about the week after you played.')}
 <label><input type="checkbox" id="confirm"> A full week has passed and I choose to add this answer.</label>
 <button id="finish" class="main">Save updated response</button><button class="discard">Discard</button></section>
 <p id="message" role="status"></p></main><script>${script}</script></body></html>`;
}
