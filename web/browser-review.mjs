import { $, btn, field, mark, select, dialog, esc, saveBlob } from './ui.mjs';
import { browserPacket, questions, labels } from './engine/browser-review.mjs';
import { botLink, checkReview } from './engine/review.mjs';

const button = (id, text, cls = '') => `<button type="button" id="${id}" class="${cls}">${text}</button>`;

export function reviewBrowser(report, at, focus) {
  if (!report.history[at]) throw Error('No capture at this step. Reopen the recording.');
  const lanes = report.history[at].lanes;
  const keys = [...new Set(lanes.flatMap((l) => Object.keys(l.metrics)))];
  if (!keys.length) throw Error('Add numeric measures to the game pilot before using review.');
  const pilots = Object.fromEntries(
    lanes.map((l) => [l.id, l.name + ' · seed ' + l.seed + ' · step ' + l.step])
  );
  const columns = { none: 'Do not include', ...Object.fromEntries(keys.map((k, i) => [i, k])) };
  const primary = focus ?? 0;
  const interval = Math.max(0, Math.min(at, lanes[primary].step) - 10);
  dialog(
    'Review a browser capture',
    `<div class="stack">
    <div class="panel-title"><h3>Step ${at} · ${esc(report.manifest.id.slice(0, 8))}</h3>${mark('Manual handoff')}</div>
    <p>The selection stays on this step while a live run continues. Choose local metrics and the names the reviewer will see. Held frames use the pilot’s last active step. Terminal status alone cannot identify a win.</p>
    <div id="captureOptions" class="stack">
      <div class="group two">
        ${field('Pilot 1', 'packetPilot', select('packetPilot', pilots, primary))}
        ${field('Pilot 2', 'packetOther', select('packetOther', { none: 'One pilot only', ...pilots }, 'none'))}
        ${field('Start step', 'packetFrom', `<input id="packetFrom" type="number" min="0" max="${at}" value="${interval}" required>`)}
        ${field('Review question', 'packetQuestion', select('packetQuestion', questions, 'stability'))}
      </div>
      ${[0, 1]
        .map(
          (i) => `<div class="group two">
       ${field('Local metric ' + (i + 1), 'metric' + i, select('metric' + i, columns, 'none'))}
       ${field('Label in draft', 'publicLabel' + i, select('publicLabel' + i, labels, i ? 'progress' : 'score'))}
      </div>`
        )
        .join('')}
    </div>
    <div id="packetStatus" aria-live="polite" class="note"></div>
    <div id="captureShare" hidden>
      <div class="stack"><div id="captureLinks" class="btn-row"></div>
       ${field('Exact draft · values rounded to six significant digits', 'captureDraft', '<textarea rows="6" id="captureDraft" readonly></textarea>')}
       <p class="note">Check the labels, values, times and counts before sharing. The Grok Bot link opens a draft. The application and operating system may see the link. No API request is made. You send the message yourself.</p>
       <div class="control-row">
         ${field('Bot ID · optional', 'captureBot', '<input id="captureBot" autocomplete="off" maxlength="128" placeholder="Primary bot">', 'grow')}
         ${button('captureCopy', 'Copy draft') + button('captureOpen', 'Open Grok draft')}
       </div>
       ${field('Reply from a reviewer · paste JSON', 'captureReply', '<textarea id="captureReply" rows="3" maxlength="4500" placeholder="Paste only the JSON response"></textarea>')}
       <div class="control-row">${button('captureValidate', 'Check reply', 'primary')}<span id="replyMessage" role="status"></span></div>
       <div id="validatedReview"></div>
      </div>
    </div>
   </div>`,
    btn('cancel', 'Close'),
    'wide'
  );
  let packet;
  function clearReply() {
    $('#validatedReview').replaceChildren();
    $('#replyMessage').textContent = '';
  }
  function refresh() {
    clearReply();
    $('#captureShare').hidden = true;
    $('#captureDraft').value = '';
    $('#captureReply').value = '';
    $('#captureCopy').textContent = 'Copy draft';
    packet = null;
    const status = $('#packetStatus');
    const metrics = [0, 1]
      .filter((i) => $('#metric' + i).value !== 'none')
      .map((i) => ({ key: keys[Number($('#metric' + i).value)], label: $('#publicLabel' + i).value }));
    if (!metrics.length) {
      status.textContent =
        'Nothing selected. Choose a numeric metric to preview a draft. Local field names, images, game text and controls stay on this computer.';
      return;
    }
    try {
      const ids = [$('#packetPilot').value, $('#packetOther').value]
        .filter((k) => k !== 'none')
        .map(Number);
      packet = browserPacket(report, {
        at,
        ids,
        metrics,
        start: $('#packetFrom').valueAsNumber,
        question: $('#packetQuestion').value,
      });
      status.textContent =
        'Opening a step closes this draft. Changing the selection creates a new reference and clears the reply.';
      $('#captureLinks').innerHTML = packet.facts
        .map((f) =>
          btn(
            'game-jump:' + f.step + '-' + f.agent,
            f.id + ' · ' + lanes[f.agent].name + ' #' + f.step,
            'eye',
            'small'
          )
        )
        .join('');
      $('#captureDraft').value = packet.draft;
      $('#captureShare').hidden = false;
    } catch (e) {
      status.textContent = e.message;
    }
  }
  $('#captureOptions').oninput = refresh;
  $('#captureReply').oninput = clearReply;
  $('#captureOpen').onclick = () => {
    try {
      window.location.assign(botLink(packet, $('#captureBot').value));
    } catch (e) {
      $('#packetStatus').textContent = e.message;
    }
  };
  $('#captureCopy').onclick = async (e) => {
    const el = e.currentTarget;
    try {
      await navigator.clipboard.writeText(packet.draft);
      el.textContent = 'Copied';
    } catch {
      el.textContent = 'Select and copy the draft';
    }
  };
  $('#captureValidate').onclick = () => {
    clearReply();
    try {
      const review = checkReview(JSON.parse($('#captureReply').value), packet);
      $('#validatedReview').innerHTML = `<div class="block stack">
        <div class="panel-title">${mark('Reviewer · ' + review.verdict)}${button('downloadOpinion', 'Download review')}</div>
        <p>${esc(review.observation)}</p><p><b>Next test</b> · ${esc(review.next)}</p>
        <p class="note">Reference IDs checked. Interpretations are unverified. The download includes the recording ID, selected excerpt, local step references and reply. Keep the recording to revisit the evidence.</p>
      </div>`;
      $('#downloadOpinion').onclick = () =>
        saveBlob(
          'review-' + packet.runID + '.json',
          JSON.stringify(
            {
              schema: 'playtest-observatory/browser-review-v1',
              recording: report.manifest.id,
              source: 'manual',
              packet,
              review,
            },
            null,
            2
          )
        );
    } catch (e) {
      $('#replyMessage').textContent = e instanceof SyntaxError ? 'Paste a valid JSON object.' : e.message;
    }
  };
  refresh();
}
