import { improvementPrompt } from '../engine/brief.mjs';
const escape = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

export function briefMarkup(data, { cards = [], jump = false, remix = false } = {}) {
  const total = data.profiles.length;
  const panel = (p, i) => {
    const art = cards.find((c) => c.slug === p.key)?.art;
    const face =
      art && /^\/portraits\/[0-9]{2}-[a-z-]+\.webp$/.test(art)
        ? `<img alt="" loading="lazy" width="76" height="88" src="${art}">`
        : `<span aria-hidden="true" class="bf-monogram">${escape(p.title.charAt(0))}</span>`;
    const button =
      jump && Number.isInteger(p.example.seat) && Number.isInteger(p.example.step)
        ? `<button type="button" data-cmd="jump:${p.example.seat}:${p.example.step}" class="bf-link">Watch this moment <span aria-hidden="true">↗</span></button>`
        : '';
    return `<article class="bf-profile" data-persona="${i}">${face}<div><h3>${escape(p.title)}</h3>
      <p>${escape(p.text)}</p>${button}</div></article>`;
  };
  return `<section class="bf" aria-label="Playtest brief">
    <div class="bf-intro"><div><span class="bf-kicker">${escape(data.scope)}</span>
    <p class="bf-score">${escape(data.summary)}</p></div>
    <button type="button" class="bf-copy" data-copy>Copy AI prompt</button></div>
    ${data.warnings.map((t) => `<p class="bf-warning">${escape(t)}</p>`).join('')}
    ${!total && remix ? '<button type="button" data-cmd="brief-mix">Choose supported goals</button>' : ''}
    <p class="bf-note">${escape(data.caveat)}</p>
    <h2>Common themes</h2>
    <div class="bf-themes">${data.themes
      .map(
        (x, i) => `<article><span class="bf-kicker">${i ? '0' + (i + 1) : '01 · Start here'}</span>
      <h3>${escape(x.title)}</h3><p>${escape(x.body)}</p></article>`
      )
      .join('')}</div>
    ${
      total
        ? `<section class="bf-people" aria-label="Feedback by persona">
      <div class="bf-top"><h2>What might bring them back?</h2>
      ${total > 1 ? `<select data-filter aria-label="Choose a persona">${data.profiles.map((p, i) => `<option value="${i}">${escape(p.title)}</option>`).join('')}<option value="all">Show all (${total})</option></select>` : ''}</div>
      <div aria-live="polite">${data.profiles.map(panel).join('')}</div></section>`
        : ''
    }
    <div class="bf-prompt">
      <details data-prompt><summary>Read the full AI prompt</summary>
      <p>Includes all personas shown in this report, even when just one is selected. Review it before sharing. No model is contacted here.</p>
      <textarea readonly rows="9" spellcheck="false" aria-label="Improvement prompt">${escape(improvementPrompt(data))}</textarea>
      <div class="bf-tools"><button type="button" class="bf-copy" data-copy>Copy AI prompt</button><button type="button" data-save>Save as text</button></div>
      </details>
      <span data-message class="bf-feedback" role="status"></span>
    </div>
    ${data.comparisons.length ? `<details><summary>What changed across tests?</summary>${data.comparisons.map((s) => `<p>${escape(s)}</p>`).join('')}</details>` : ''}
    <details><summary>How to read this brief</summary>
      <p>The first attempt ends at the first decision or the last observed step. A retry counts only after a new start. A missing ending and an unconfirmed request are separate from a stop.</p>
      <p>A success means the pilot marked a practice action, reward or breakthrough. The first theme highlights missing decisions or the most widespread opening or repeated setback when one exists. Other ideas are ordered by how many bots encountered each moment. Groups can overlap.</p>
      <p>The starting interests and the suggestions come from the persona deck. The counts come from the game and the pilot. Test each idea against the existing game before adopting it.</p>
    </details>
  </section>`;
}

// Self-contained so an exported report can work offline with a hashed script.
export function wireBrief(root) {
  const one = (q) => root.querySelector(q);
  const field = one('textarea'),
    status = one('[data-message]'),
    prompt = one('[data-prompt]');
  const selector = one('[data-filter]');
  const choose = () => {
    for (const p of root.querySelectorAll('[data-persona]'))
      p.hidden = !!selector && selector.value !== 'all' && selector.value !== p.dataset.persona;
  };
  choose();
  if (selector) selector.addEventListener('change', choose);
  for (const b of root.querySelectorAll('[data-copy]'))
    b.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(field.value);
        status.textContent = 'Full prompt copied.';
        for (const button of root.querySelectorAll('[data-copy]')) button.textContent = 'Copied';
        setTimeout(() => {
          if (!root.isConnected) return;
          for (const button of root.querySelectorAll('[data-copy]')) button.textContent = 'Copy AI prompt';
        }, 2400);
      } catch {
        prompt.open = true;
        field.focus();
        field.select();
        status.textContent = 'The full prompt is selected. Use your device’s Copy command.';
      }
    });
  one('[data-save]').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([field.value], { type: 'text/plain;charset=utf-8' }));
    a.download = 'improvement-prompt.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
}
