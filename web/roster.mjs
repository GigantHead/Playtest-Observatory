import { $, $$, esc, field, select, icon, toast } from './ui.mjs';
import { agents, JOBS, CONTROLLERS, PROFILES, SKILLS } from './engine/pilots.mjs';
import { rosterDraft, parseRoster, validateRoster } from './engine/roster.mjs';
import { botLink } from './engine/review.mjs';

export function rolesHTML(existing) {
  return `<details id="rosterDetails" class="block" ${existing ? 'open' : ''}>
    <summary>Individual pilot roles and Grok Bot setup</summary>
    <div class="stack">
      <label class="control-row"><input type="checkbox" id="assign" ${existing ? 'checked' : ''}> Override the shared controller and assignment</label>
      <p class="note">Use a specialist team to look for failures. Choose shared settings for a comparison that isolates play preferences. An opening specialist always uses newcomer controls.</p>
      <div id="rosterEditor" class="stack" hidden>
        <div class="panel-title"><h3>Local pilots</h3><button type="button" class="small" id="specialists">Try a specialist team</button></div>
        <div id="roleList" class="stack"></div>
        <details><summary>Ask a bot to suggest roles</summary>
          <div class="stack">
            <p>Use a saved personality in Grok Bot, or paste this request into another assistant. The bot chooses local pilots and jobs. The game stays here. No names, personal notes or game files go into this draft.</p>
            <textarea id="teamDraft" readonly rows="6" aria-label="Team request"></textarea>
            <div class="control-row">
              <input id="teamId" class="grow" maxlength="128" placeholder="Bot ID · optional" aria-label="Team suggestion bot ID" autocomplete="off">
              <button type="button" class="small" id="openTeam">${icon('send')} Open Grok draft</button>
            </div>
            <p class="note">A blank ID targets your primary bot. Verify the destination, send the draft yourself, then paste the answer. Check the list before starting.</p>
            <textarea rows="4" maxlength="3500" id="suggestion" placeholder='[{"name":"Pip","controller":"search","job":"retry"}]' aria-label="Paste JSON roles"></textarea>
            <div class="btn-row"><button type="button" class="small" id="acceptTeam">Load and inspect roles</button>
              <button type="button" class="small ghost" id="copyTeam">Show current JSON</button></div>
          </div>
        </details>
        <p class="warn" id="roleError" role="status" hidden></p>
      </div>
    </div>
  </details>`;
}

export function bindRoles(c) {
  let draft = null;
  const roles = c.roster.slice();
  function refresh() {
    const enabled = $('#assign').checked;
    $('#rosterEditor').hidden = !enabled;
    $('#controller').disabled = $('#job').disabled = enabled;
    const count = Number($('#count').value);
    $('#skill').disabled = !enabled && $('#job').value === 'opening';
    if (!enabled || !Number.isInteger(count) || count < 1 || count > 12 || count < c.profiles.length) {
      draft = null;
      return;
    }
    const config = {
      ...c,
      count,
      skill: $('#skill').value,
      controller: $('#controller').value,
      job: $('#job').value,
      roster: [],
    };
    const base = agents(config);
    draft = rosterDraft(config);
    $('#teamDraft').value = draft.draft;
    $('#roleList').innerHTML = base
      .map((a, i) => {
        const row = (roles[i] ??= { name: a.name, controller: a.controller, job: a.job });
        const skill =
          row.job === 'opening' ? 0 : config.skill === 'mixed' ? a.col % 3 : Number(config.skill);
        return `<div class="role-row">
        <span>${i + 1} · ${PROFILES[a.key].short}<br><small>${SKILLS[skill].title}</small></span>
        ${field('Name', 'rName' + i, `<input id="rName${i}" type="text" maxlength="12" value="${esc(row.name)}">`)}
        ${field('Controller', 'rCtrl' + i, select('rCtrl' + i, CONTROLLERS, row.controller))}
        ${field('Assignment', 'rJob' + i, select('rJob' + i, JOBS, row.job))}
      </div>`;
      })
      .join('');
    base.forEach((_, i) => {
      for (const [prefix, key] of [
        ['rName', 'name'],
        ['rCtrl', 'controller'],
        ['rJob', 'job'],
      ]) {
        $('#' + prefix + i).oninput = (e) => {
          roles[i][key] = e.target.value;
        };
      }
    });
  }
  const collect = () =>
    $('#assign').checked
      ? validateRoster(roles.slice(0, Number($('#count').value)), Number($('#count').value))
      : [];
  const run = (action) => () => {
    $('#roleError').hidden = true;
    try {
      action();
    } catch (e) {
      $('#roleError').hidden = false;
      $('#roleError').textContent = e.message;
    }
  };
  $('#specialists').onclick = run(() => {
    const sequence = [
      ['search', 'retry'],
      ['search', 'route'],
      ['adapted', 'choice'],
      ['reflex', 'input'],
      ['search', 'action'],
      ['neural', 'choice'],
      ['search', 'edges'],
      ['search', 'choice'],
      ['direct', 'choice'],
    ];
    for (const [i, row] of roles.entries()) [row.controller, row.job] = sequence[i % sequence.length];
    refresh();
  });
  $('#openTeam').onclick = run(() => {
    if (!draft) throw Error('Set a valid pilot count first.');
    location.assign(botLink(draft, $('#teamId').value));
  });
  $('#acceptTeam').onclick = run(() => {
    const input = parseRoster($('#suggestion').value, Number($('#count').value));
    roles.splice(0, roles.length, ...input);
    refresh();
    $('#roleList').scrollIntoView({ block: 'start' });
    toast('Roles loaded. Check the assignments before starting.');
  });
  $('#copyTeam').onclick = run(() => {
    $('#suggestion').value = JSON.stringify(collect(), null, 2);
  });
  // Avoid replacing a focused field as its change event bubbles to the test form.
  $('#rosterDetails').onchange = (e) => {
    e.stopPropagation();
    if (e.target.id === 'assign') refresh();
    if (e.target.id.startsWith('rJob')) {
      const index = Number(e.target.id.slice(4));
      const config = { ...c, count: Number($('#count').value), skill: $('#skill').value, roster: roles };
      const a = agents(config)[index];
      if (a) e.target.closest('.role-row').querySelector('small').textContent = SKILLS[a.skill].title;
    }
  };
  return { refresh, collect };
}
