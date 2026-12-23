// This page reads the existing example's in-memory events after consent.
// Use the same player SDK in your own game with its own choice and retry events.
import { choices, NEW, startPlayer } from '/engine/participant.mjs';
const $ = (id) => document.getElementById(id);
const { invite, seeds } = await (await fetch('/settings.json')).json();
let player, opened, frame, watch, cursor, offered, answered;
const elapsed = () => Math.floor(performance.now() - opened);
function options(id, items) {
  $(id).add(new Option('Choose an answer', ''));
  for (const [value, label] of items) $(id).add(new Option(label, value));
}
options(
  'profile',
  Object.entries(choices).sort((a, b) => a[1].localeCompare(b[1], 'en'))
);
options('firstVisit', Object.entries(NEW));
function mode() {
  const paired = $('paired').checked;
  $('pairing').hidden = !paired;
  $('fresh').hidden = paired;
  $('link').required = paired;
  $('profile').required = $('firstVisit').required = !paired;
}
$('paired').onchange = mode;
mode();
function show(target) {
  for (const node of document.querySelectorAll('section')) node.hidden = node.id !== target;
  $('error').textContent = '';
  window.scrollTo(0, 0);
}
function clear() {
  clearInterval(watch);
  player?.discard();
  player = null;
  $('frame').replaceChildren();
  $('record').textContent = '';
  document.querySelector('form').reset();
  mode();
  show('start');
}
function observe() {
  const events = frame.contentWindow.__PLAYTEST_EVENTS__;
  if (!events || !player || answered) return;
  // Consume every event in order even if delivery and restart occurred
  // during the same browser frame. A reset before delivery is not a retry.
  while (cursor < events.length && !answered) {
    const e = events[cursor++];
    if (e.type === 'delivery' && !offered) {
      player.offer(elapsed());
      offered = true;
    }
    if (e.type === 'ready' && offered) {
      player.retry(elapsed());
      answered = true;
      clearInterval(watch);
    }
  }
}
function load(data) {
  player = data;
  const boards = seeds[player?.profile]?.length ? seeds[player.profile] : Object.values(seeds).flat();
  const board = boards[Math.floor(Math.random() * boards.length)];
  cursor = 0;
  offered = false;
  answered = false;
  frame = document.createElement('iframe');
  frame.title = 'Garden Courier game';
  frame.src = '/garden.html?test=1&seed=' + board;
  $('status').textContent = player
    ? 'Playtest in progress · local only'
    : 'Playing without a response file';
  $('discard').hidden = !player;
  $('end').disabled = true;
  frame.onload = () => {
    if (!frame.contentWindow.__PLAYTEST_EVENTS__) {
      clear();
      $('error').textContent = 'Could not open the game.';
      return;
    }
    opened = performance.now();
    if (player) watch = setInterval(observe, 150);
    $('end').disabled = false;
    frame.contentWindow.focus();
  };
  $('frame').replaceChildren(frame);
  show('board');
}
$('skip').onclick = () => load(null);
document.querySelector('form').onsubmit = (e) => {
  e.preventDefault();
  try {
    const before = $('paired').checked
      ? { link: JSON.parse($('link').value) }
      : { profile: $('profile').value, firstVisit: $('firstVisit').value };
    // The sample server has already checked the exact game file hash.
    load(startPlayer(invite, { ...before, optIn: $('consent').checked, build: invite.build }));
  } catch (error) {
    $('error').textContent =
      error instanceof SyntaxError ? 'Paste the complete record shown in the form.' : error.message;
    $('error').focus();
  }
};
$('discard').onclick = $('clear').onclick = clear;
$('end').onclick = () => {
  if (!player) return clear();
  clearInterval(watch);
  observe();
  if (!answered) player.stop(elapsed());
  const response = player.snapshot({ coveredThroughMs: elapsed() });
  $('record').textContent = JSON.stringify(response, null, 2);
  $('frame').replaceChildren();
  show('review');
};
$('save').onclick = () => {
  const link = document.createElement('a');
  link.download = 'player-' + player.token.slice(0, 8) + '-events.json';
  link.href = URL.createObjectURL(new Blob([$('record').textContent + '\n'], { type: 'application/json' }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
};
window.addEventListener('pagehide', clear);
