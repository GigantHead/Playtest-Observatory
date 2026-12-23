import { sensitivity, validTerms } from '../engine/retry-weights.mjs';
import { act, esc, options, sign, saveBlob, csv } from './kit.mjs';

// Display recorded decisions beside a one-term calculation. No input is sent
// to a controller. Changing the slider cannot create an observed restart.
export function retryCheck(target, rows, { mode, study, link, expanded = false }) {
  if (!target) return;
  const terms = [
    ...new Set(rows.filter(validTerms).flatMap((r) => r.terms.filter(([, v]) => v !== 0).map(([k]) => k))),
  ];
  if (!terms.length) {
    target.hidden = true;
    target.innerHTML = '';
    return;
  }
  target.hidden = false;
  const prior = target.querySelector('#retryTerm')?.value;
  const previous = target.querySelector('#retryWeight')?.value ?? '50';
  const term = terms.includes(prior)
    ? prior
    : terms.includes('Recent friction')
      ? 'Recent friction'
      : terms[0];
  target.innerHTML = `<details class="retryTest" ${expanded ? 'open' : ''}><summary>How much does one assumption change retry choices?</summary>
  <div class="stack tight">
    <p>Keep each ${esc(mode)} player’s first ending and every other contribution fixed. Change the weight of one term to recalculate the request to play again.</p>
    <div class="retryFilters">
     <label>Term<select id="retryTerm">${options(
       terms.map((t) => [t, t]),
       term
     )}</select></label>
     <label>Weight <output for="retryWeight" id="retryPercent"></output><input id="retryWeight" type="range" min="0" max="200" step="5" value="50" aria-label="Term weight as a percent of the original"></label>
     <div class="row tight wrap"><button class="quiet" type="button" data-percent="0">Remove</button><button class="quiet" type="button" data-percent="100">Original</button></div>
    </div>
    <div id="retryRead" class="stack tight"></div>
    <small>Above zero requests a retry. A real restart also needs a new start in the game. Only the original run tested that. This calculation leaves play unchanged and cannot predict how people will feel.</small>
  </div></details>`;
  const slider = target.querySelector('#retryWeight'),
    choose = target.querySelector('#retryTerm'),
    out = target.querySelector('#retryRead');
  const bar = (label, n, total) =>
    `<div class="retryBar"><span>${label}</span><div><i style="width:${total ? (100 * n) / total : 0}%"></i></div><b>${n} / ${total}</b></div>`;
  function update() {
    const t = choose.value,
      percent = Number(slider.value);
    target.querySelector('#retryPercent').textContent = percent + '% of original';
    slider.setAttribute('aria-valuetext', percent + ' percent of original');
    const v = sensitivity(rows, t, percent);
    const headings = `<div class="stack tight">${bar('Confirmed restarts', v.actual, v.eligible)}${bar('Recalculated requests', v.requests, v.eligible)}</div>`;
    out.innerHTML = `${headings}<div class="row wrap"><span class="hint" role="status"><b class="aqua">${v.toRetry}</b> stop → retry request · <b class="gold">${v.toStop}</b> restart → stop · ${v.open} open · ${v.missing} missing breakdown</span>
      ${v.flips.length ? '<button type="button" class="textbtn" id="saveFlips">Download changes</button>' : ''}</div>
      ${
        v.flips.length
          ? `<div class="table-scroll"><table><thead><tr><th>${v.flips.length > 6 ? 'First six changes' : 'Changed choice'}</th><th>Contribution</th><th>Original margin</th><th>Recalculated</th><th>New request</th></tr></thead>
      <tbody>${v.flips
        .slice(0, 6)
        .map(
          (
            v
          ) => `<tr><td>${act(link(v.number), v.number + ' · ' + v.name, 'eye', 'textbtn')}</td><td>${sign(v.value)}</td>
      <td>${sign(v.margin)}</td><td>${sign(v.adjusted)}</td><td>${v.request ? 'Retry' : 'Stop'}</td></tr>`
        )
        .join('')}</tbody></table></div>`
          : ''
      }`;
    const save = out.querySelector('#saveFlips');
    if (save)
      save.onclick = () =>
        saveBlob(
          'gauntlet-retry-changes.csv',
          csv(v.flips.map((x) => ({ source: 'hypothetical request', study, mode, ...x }))),
          'text/csv'
        );
  }
  slider.value = previous;
  slider.oninput = update;
  choose.onchange = update;
  for (const el of target.querySelectorAll('[data-percent]'))
    el.onclick = () => {
      slider.value = el.dataset.percent;
      update();
    };
  update();
}
