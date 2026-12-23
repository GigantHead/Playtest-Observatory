/* One session and one choice per person. The tally never stores a participant list. */
(() => {
  'use strict';
  const permutations = [
    [0, 1, 2],
    [1, 2, 0],
    [2, 0, 1],
    [0, 2, 1],
    [2, 1, 0],
    [1, 0, 2],
  ];
  function orders(cardId, n) {
    if (!Number.isSafeInteger(n) || n < 0 || !Number.isInteger(cardId) || cardId < 1 || cardId > 24)
      throw Error('Invalid response count or prompt.');
    // Within each six responses each question uses all six presentation orders.
    // Across 36 responses each possible pair of orders occurs once.
    const i = n % 6,
      j = Math.floor(n / 6) % 6;
    return [[...permutations[(cardId + i) % 6]], [...permutations[(5 * i + j + cardId * 3) % 6]]];
  }
  const total = (cells) => cells.reduce((s, n) => s + n, 0);
  const empty = () => Array(25).fill(0);
  function valid(cells) {
    if (
      !Array.isArray(cells) ||
      cells.length !== 25 ||
      cells.some((x) => !Number.isSafeInteger(x) || x < 0 || x > 1_000_000)
    )
      throw Error('Expected twenty-five non-negative counts.');
    return cells;
  }
  function record(cells, row, col) {
    valid(cells);
    if (![row, col].every((x) => Number.isInteger(x) && x >= 0 && x < 5))
      throw Error('Answer both questions or close without counting.');
    const next = cells.slice();
    next[5 * row + col]++;
    return valid(next);
  }
  function summarize(cells) {
    valid(cells);
    const eligible = [],
      denominator = total(cells);
    let other = 0,
      unsure = 0;
    cells.forEach((v, i) => {
      const a = Math.floor(i / 5),
        b = i % 5;
      if (a === 4 || b === 4) unsure += v;
      else if (a === 3 || b === 3) other += v;
      else eligible.push(v);
    });
    return { eligible, denominator, included: total(eligible), other, unsure };
  }
  function report(card, question, label, cells, mode = 'ask') {
    if (!['ask', 'shift'].includes(mode)) throw Error('Unknown question type.');
    const shift = mode === 'shift';
    if (!label?.trim() || label.length > 100 || /[\t\r\n]/.test(label) || question.id !== card.id)
      throw Error('Check the audience and prompt.');
    const { eligible, denominator, included, other, unsure } = summarize(cells);
    const extra = ['Other or mixed', 'Unsure'];
    return {
      schema: 'the-gauntlet/question/1',
      mode,
      audience: label.trim(),
      card: card.id,
      scenario: question.situation,
      rowLabels: [...question.options, ...extra],
      columnQuestion: shift
        ? question.change + ' With this change, which would you pick now?'
        : question.question,
      columnLabels: [...(shift ? question.options : card.knob.slice(1)), ...extra],
      counts: Array.from({ length: 5 }, (_, i) => cells.slice(5 * i, 5 * i + 5)),
      denominator,
      included,
      other,
      unsure,
      eligible,
      order: 'Rotate listed options in sixes. Both fallback choices come last.',
      interpretation:
        'One answer pair per counted session. Unsure on either question takes precedence over Other. Unsubmitted sessions are not recorded. A roster uses the nine listed combinations only. The answers measure intentions. Verify actual behavior and enjoyment separately.',
    };
  }
  globalThis.Tally = Object.freeze({ orders, empty, record, summarize, report });
})();
