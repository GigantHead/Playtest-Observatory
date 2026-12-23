import { checkInvite, definitions, validateEntry } from '../engine/participant.mjs';

// Embedded on purpose. The participant needs only a browser and the HTML file.
// The form contains no game, simulated observations or controller estimates.
function fill(invite, defs, validate) {
  const $ = (id) => document.getElementById(id);
  const { ENTRY, choices, NEW, activities, endChoice, returnChoice, factors, laterFactors } = defs;
  let active = null;
  const select = (id, labels, required = true) => {
    const element = $(id);
    element.add(new Option(required ? 'Choose an answer' : 'Skip this question', ''));
    for (const [key, text] of Object.entries(labels)) element.add(new Option(text, key));
    element.required = required;
  };
  const display = (id) => {
    for (const section of document.querySelectorAll('section')) section.hidden = section.id !== id;
    $('error').textContent = '';
    $('reset').hidden = id === 'start';
    $(id).querySelector('h1').focus();
    window.scrollTo(0, 0);
  };
  const fail = (error) => {
    $('error').textContent = error.message;
    $('error').focus();
  };
  const reset = () => {
    active = null;
    document.querySelectorAll('form').forEach((f) => f.reset());
    $('response').value = '';
    $('againWeek').hidden = true;
    $('link').textContent = '';
    $('code').textContent = '';
    display('start');
  };
  const values = Object.entries(activities).sort((a, b) => a[1].localeCompare(b[1], 'en'));
  const sorted = Object.fromEntries(values);
  const goals = { ...sorted, other: choices.other, unsure: choices.unsure };
  select('profile', goals);
  select('secondary', sorted, false);
  select('firstVisit', NEW);
  select('again', endChoice);
  select('after', goals);
  for (const id of ['enjoyment', 'frustration'])
    select(
      id,
      { 1: '1 · Not at all', 2: 2, 3: 3, 4: '4 · Moderately', 5: 5, 6: 6, 7: '7 · Very much' },
      false
    );
  select('intent', { yes: 'Yes', no: 'No', unknown: 'Unsure or prefer to skip' });
  select('reason', factors, false);
  select('week', Object.fromEntries(Object.entries(returnChoice).filter(([k]) => k !== 'pending')));
  select('weekReason', laterFactors, false);
  $('status').textContent = 'Build ' + invite.build.slice(0, 10) + ' · Study ' + invite.study.slice(0, 8);
  $('reset').onclick = reset;
  $('decline').onclick = () => {
    reset();
    display('declined');
  };
  $('begin').onsubmit = (e) => {
    e.preventDefault();
    if (!$('agree').checked) return;
    const firstVisit = $('firstVisit').value,
      profile = $('profile').value,
      secondary = $('secondary').value || null;
    if (profile === secondary) return fail(Error('Pick a different second interest or skip it.'));
    if (!globalThis.crypto?.randomUUID)
      return fail(Error('Open this file in a recent browser on your computer.'));
    active = {
      ...invite,
      schema: ENTRY,
      source: 'self-report',
      consent: true,
      token: crypto.randomUUID(),
      profile,
      secondary,
      firstVisit,
    };
    $('code').textContent = active.token;
    // Optional and deliberately separate from submitting the questionnaire.
    $('link').textContent = JSON.stringify({ ...invite, token: active.token, profile, firstVisit });
    display('playing');
  };
  $('finish').onclick = () => display('last');
  const save = (row) => {
    const record = validate(row, invite, defs);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(record, null, 2) + '\n'], { type: 'application/json' })
    );
    a.download =
      'player-' + record.token.slice(0, 8) + (record.week === 'pending' ? '' : '-week') + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    active = record;
    $('againWeek').hidden = record.week !== 'pending';
    display('done');
  };
  $('download').onclick = () => save(active);
  $('answers').onsubmit = (e) => {
    e.preventDefault();
    const n = (id) => ($(id).value ? Number($(id).value) : null);
    try {
      save({
        ...active,
        again: $('again').value,
        after: $('after').value,
        enjoyment: n('enjoyment'),
        frustration: n('frustration'),
        intent: $('intent').value,
        reason: $('reason').value || 'skip',
        week: 'pending',
        weekReason: 'skip',
      });
    } catch (error) {
      fail(error);
    }
  };
  $('response').onchange = async () => {
    const file = $('response').files[0];
    if (!file) return;
    $('response').value = '';
    try {
      if (file.size > 8192) throw Error('Choose the small original JSON response.');
      const row = validate(JSON.parse(await file.text()), invite, defs);
      if (row.source !== 'self-report' || row.week !== 'pending')
        throw Error('Choose your original first-session file.');
      active = row;
      display('follow');
    } catch (error) {
      fail(error instanceof SyntaxError ? Error('Choose the original JSON file.') : error);
    }
  };
  $('week').onchange = () => {
    $('weekReason').disabled = !['yes', 'no'].includes($('week').value);
    if ($('weekReason').disabled) $('weekReason').value = '';
  };
  $('later').onsubmit = (e) => {
    e.preventDefault();
    if (!$('passed').checked || !$('againConsent').checked) return;
    try {
      save({ ...active, week: $('week').value, weekReason: $('weekReason').value || 'skip' });
    } catch (error) {
      fail(error);
    }
  };
  reset();
}
const style = `
:root{color-scheme:dark;font:16px/1.55 system-ui,sans-serif;color:#fff8ea;background:#10151b;accent-color:#f6b76b}
*{box-sizing:border-box;min-width:0}body{margin:auto;padding:clamp(14px,5vw,48px) 16px 56px;max-width:690px}
header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:22px}
header b{letter-spacing:.15em;font-size:13px}header i{display:inline-block;border:4px solid #f6b76b;border-radius:4px;width:17px;height:17px;transform:rotate(45deg);margin:0 12px 0 3px;vertical-align:-4px}
small,summary{font-size:.87rem;color:#84d9c3}small{letter-spacing:.08em;font-weight:700}section{background:#171e25;border:1px solid #35424c;border-top:3px solid #f6b76b;border-radius:16px;padding:clamp(16px,5vw,36px)}
h1{font-size:clamp(25px,5vw,35px);line-height:1.12;margin:.4em 0;letter-spacing:-.04em;outline:0}
p,header span,details{color:#bcc9d2;font-size:.93rem}strong{color:#fff8ea}summary{font-weight:650;cursor:pointer}details{margin:20px 0 0}code{display:block;overflow-wrap:anywhere;padding:12px;background:#10151b;border-radius:6px;color:#fff8ea;font-size:14px}
label{display:block;margin:19px 0 0;font-weight:600}label:has(input[type=checkbox]){display:flex;align-items:flex-start;font-weight:450;gap:10px}input[type=checkbox]{flex-shrink:0;width:19px;height:19px}
select,button,input[type=file]{max-width:100%;padding:11px 12px;font:inherit;cursor:pointer;border-radius:9px;background:#202932;color:#fff8ea;border:1px solid #455561}
select,input[type=file]{display:block;width:100%;margin:6px 0 0}select{white-space:normal}button{font-weight:650;margin:20px 6px 0 0}button[type=submit],#finish{background:#f6b76b;color:#10151b;border-color:#f6b76b}
button:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid #84d9c3;outline-offset:3px}button:hover{border-color:#84d9c3}#error{color:#ff978b}#error:empty{display:none}
`;
export function checkIn(invite) {
  checkInvite(invite);
  const data = (v) => JSON.stringify(v).replaceAll('<', '\\u003c');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; object-src 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Player check-in · The Gauntlet</title><style>${style}</style></head>
<body><header><b><i></i> THE GAUNTLET</b><span id="status">Local player check-in</span></header>
<noscript>This local form needs JavaScript. No answers are sent over the network.</noscript>
<section id="start" hidden>
<small>01 / BEFORE PLAY</small><h1 tabindex="-1">What brings you to the game?</h1>
<p>Help the developer compare playtesting predictions with real experiences. You decide whether to take part. You can play without answering, skip questions or stop at any time.</p>
<p>This form stays on your device. It saves only your choices, a random code and test identifiers in a file you can review. Nothing is sent automatically. The developer can link answers with the same code. Small groups can be recognizable. Ask how files will be kept and use your code to request removal.</p>
<details><summary>Already played? Add a one-week follow-up</summary>
<label>Open your original first-session response<input type="file" id="response" accept=".json,application/json"></label></details>
<form id="begin" autocomplete="off">
<label>Is this your first time playing this build?<select id="firstVisit"></select></label>
<label>What would you most like to do today?<select id="profile"></select></label>
<label>Anything else that interests you? (Optional)<select id="secondary"></select></label>
<label><input type="checkbox" id="agree" required>I agree to share answers I choose to send with this game’s developer for playtesting.</label>
<button type="submit">Continue to play</button><button type="button" id="decline">Decline</button></form></section>
<section hidden id="playing"><small>02 / PLAY</small><h1 tabindex="-1">Play as you normally would.</h1>
<p>Leave this tab open. Start the game separately and stop when you want. Come back here when you’re done.</p>
<button id="finish" type="button">I’ve finished playing</button>
<details><summary>My code and optional game pairing</summary>
<p>Keep this private code if you want to withdraw your contribution.</p><code id="code"></code>
<p>Only if you separately agree to game recording, you can copy this pairing record into the matching game. It contains your code, test identifiers, starting activity and first-visit answer. The game must ask permission again.</p><code id="link"></code></details></section>
<section hidden id="last"><small>03 / AFTER PLAY</small><h1 tabindex="-1">How did it go?</h1>
<p>There’s no right answer. You may skip any question or discard your answers below.</p>
<form id="answers" autocomplete="off">
<label>At the first ending, what happened?<select id="again"></select></label>
<label>What most influenced that decision? (Optional)<select id="reason"></select></label>
<label>How much did you enjoy the game? (Optional)<select id="enjoyment"></select></label>
<label>How frustrated did you feel? (Optional)<select id="frustration"></select></label>
<label>By the end, what did you most want to do?<select id="after"></select></label>
<label>Would you like to play again in the next week?<select id="intent"></select></label>
<button type="submit">Save my answers</button></form></section>
<section hidden id="follow"><small>OPTIONAL / ONE WEEK LATER</small><h1 tabindex="-1">What happened over the week?</h1>
<p>Only count visits you chose yourself between 24 hours and seven days after you started. Leave out required sessions and reminders to play.</p>
<form id="later" autocomplete="off">
<label>Did you play again by choice in that time?<select id="week"></select></label>
<label>What most influenced this? (Optional)<select id="weekReason" disabled></select></label>
<label><input id="passed" required type="checkbox">At least seven full days have passed since the start of my first session.</label>
<label><input id="againConsent" required type="checkbox">I agree to share this update with the developer under the same code.</label>
<button type="submit">Save updated answers</button></form></section>
<section id="done" hidden><small>LOCAL DOWNLOAD</small><h1 tabindex="-1">Thank you for taking part.</h1>
<p>Look for the JSON file in your downloads. Review it and share it privately with the developer only if you wish. The form sends nothing. Keep your code to request withdrawal.</p>
<p id="againWeek">An optional follow-up is available after seven full days. Keep this file and open the same form again then. Choose “Add a one-week follow-up”.</p>
<button id="download" type="button">Download again</button></section>
<section hidden id="declined"><small>CHECK-IN CLOSED</small><h1 tabindex="-1">You can play without the form.</h1><p>No file was created. Close this tab when you’re ready.</p></section>
<p tabindex="-1" role="alert" id="error"></p><button id="reset" type="button" hidden>Clear this tab and start over</button>
<script>'use strict'; (${fill.toString()})(${data(invite)},${data(definitions)},${validateEntry.toString()});</script></body></html>`;
}
