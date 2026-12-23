/* The Gauntlet | Offline study planner. No controller, network or storage. */
(() => {
  'use strict';
  const sum = (xs) => xs.reduce((a, b) => a + b, 0);
  const BANDS = ['Below 50', '50 to <75', '75 to 100'];
  const int = (value, min, max, label) => {
    if (!Number.isSafeInteger(value) || value < min || value > max)
      throw new Error(
        `${label} must be a whole number from ${min.toLocaleString('en-US')} to ${max.toLocaleString('en-US')}.`
      );
    return value;
  };
  function counts(xs, length) {
    if (!Array.isArray(xs) || xs.length !== length)
      throw new Error('Complete every cell, including zeros.');
    return xs.map((n) => int(n, 0, 1_000_000, 'Each count'));
  }
  function population(entries) {
    if (!entries.length || !entries.every((e) => e && Number.isSafeInteger(e.weight) && e.weight >= 0))
      throw new Error('Enter non-negative counts.');
    const n = sum(entries.map((e) => e.weight));
    if (!n) throw new Error('Add at least one count to build a panel.');
    if (n > 216_000_000) throw new Error('The input total is too large.');
    return n;
  }
  function cells(card, weights = Array(9).fill(1)) {
    return counts(weights, 9).map((weight, i) => {
      const [branch, policy] = card.ways[Math.floor(i / 3)];
      const setting = card.knob[1 + (i % 3)];
      return {
        card: card.id,
        key: `${card.slug}/${i + 1}`,
        label: branch + ' · ' + setting,
        branch,
        policy,
        axis: card.knob[0],
        setting,
        weight,
      };
    });
  }
  function source({ mode, card, poll, survey, titleChoice, tally, threshold = 75, mix, context = '' }) {
    let entries, title, note, url, kind, basis;
    const where = String(context).trim();
    if (where.length > 100 || /[\r\n\t]/.test(where))
      throw new Error('Keep the audience label to 100 characters on one line.');
    switch (mode) {
      case 'coverage':
        entries = cells(card);
        title = card.title + ' · balanced coverage';
        note =
          'Nine designed cases have equal weight. This is a coverage test. No human shares were estimated.';
        kind = 'design';
        break;
      case 'deck':
        entries = mix.flatMap((c) => cells(c));
        title = 'Whole deck · balanced coverage';
        note =
          'Each card and each case gets the same weight. This is a coverage exercise. A person can relate to several cards.';
        kind = 'design';
        break;
      case 'custom':
        if (!where) throw new Error('Name the audience and source, or label these counts a scenario.');
        if (new Set(mix.map((m) => m.card.id)).size !== mix.length)
          throw new Error('Only one table per card is allowed.');
        entries = mix.flatMap((m) => cells(m.card, m.counts));
        title = 'Your joint counts';
        note =
          'Entered locally. For sample proportions use one primary card and one cell per independent respondent, all from the same audience and decision. Keep missing answers and overlaps separate.';
        kind = 'entered';
        break;
      case 'shift':
      case 'ask': {
        if (!tally || tally.card !== card.id || !tally.included)
          throw new Error(
            'Collect a pair of listed answers to make a roster. Other answers remain in the tally.'
          );
        if (
          !where ||
          tally.audience !== where ||
          tally.included + tally.other + tally.unsure !== tally.denominator
        )
          throw new Error('Check the audience and eligible total.');
        if ((tally.mode || 'ask') !== mode) throw new Error('Use matching prompts for both questions.');
        const update = mode === 'shift';
        const weights = counts(tally.eligible, 9);
        entries = update
          ? weights.map((weight, i) => {
              const a = Math.floor(i / 3),
                b = i % 3;
              const first = card.ways[a][0],
                second = card.ways[b][0];
              return {
                card: card.id,
                key: `${card.slug}/shift/${a + 1}/${b + 1}`,
                label: first + ' → ' + second,
                branch: first,
                setting: second,
                axis: tally.columnQuestion,
                weight,
                scenario: tally.scenario,
                first: tally.rowLabels[a],
                second: tally.columnLabels[b],
                policy: `First · ${tally.rowLabels[a]} Then · ${tally.columnLabels[b]}`,
              };
            })
          : cells(card, weights);
        if (population(entries) !== tally.included)
          throw new Error('The tally does not match its eligible counts.');
        title = card.title + (update ? ' · two decisions' : ' · local choices');
        basis = `${tally.included} eligible of ${tally.denominator} submitted · ${tally.other} other or mixed · ${tally.unsure} unsure`;
        note =
          basis +
          (update
            ? '. The same person answered before and after a described change. Keep these stated choices together. No causal or behavioral effect is established.'
            : '. Local intentions supply the proportions. Instructions and settings are designed approximations. Repeated draws add no responses.');
        kind = 'entered';
        break;
      }
      case 'poll':
        if (
          !poll ||
          poll.id !== card.id ||
          poll.labels.length !== poll.counts.length ||
          sum(poll.counts) !== poll.n
        )
          throw new Error('Select a matching poll.');
        entries = poll.labels.map((label, i) => ({
          card: card.id,
          key: `${card.slug}/vote/${i + 1}`,
          label,
          weight: poll.counts[i],
        }));
        title = poll.title;
        note = 'Replay of opt-in answers only. ' + poll.caution;
        url = poll.url;
        kind = 'answers';
        basis = poll.community + ' · ' + poll.year;
        break;
      case 'survey': {
        if (![65, 75, 85].includes(threshold) || !survey?.[threshold])
          throw new Error('Choose a supported survey cutoff.');
        const [anchor, a, b] = survey.axes;
        const g = survey[threshold];
        if (sum(g.cells) !== g.n) throw new Error('Survey totals differ.');
        entries = counts(g.cells, 9).map((weight, i) => ({
          card: card.id,
          key: `${card.slug}/survey/${threshold}/${i + 1}`,
          weight,
          label: `${a} ${BANDS[Math.floor(i / 3)]} · ${b} ${BANDS[i % 3]}`,
          scoreA: a,
          bandA: BANDS[Math.floor(i / 3)],
          scoreB: b,
          bandB: BANDS[i % 3],
        }));
        title = `${survey.year} survey · ${anchor} at least ${threshold}`;
        note =
          'Two score bands reported by the same people. This is a related survey slice. Card membership, actions and enjoyment were not measured by these counts.';
        url = 'https://osf.io/au863/';
        basis = `Tondello et al. · ${g.n} of ${survey.base} respondents`;
        kind = 'scores';
        break;
      }
      case 'title': {
        const [study, i, key] = titleChoice || [];
        if (
          !study ||
          !Number.isInteger(i) ||
          i < 0 ||
          i >= study.titles.length ||
          !['motives', 'items'].includes(key)
        )
          throw new Error('Select a game and an interest pair.');
        const bands = ['1 to <3', '3 to <5', '5 to 7'];
        const [a, b] = key === 'items' ? ['Practice', 'Story'] : ['Absorption', 'Social'];
        const weights = counts(study[key][i], 9);
        if (sum(weights) !== study.n[i]) throw new Error('Game counts differ.');
        entries = weights.map((weight, j) => ({
          key: `title/${i + 1}/${key}/${j + 1}`,
          weight,
          label: `${a} ${bands[Math.floor(j / 3)]} · ${b} ${bands[j % 3]}`,
          scoreA: a,
          bandA: bands[Math.floor(j / 3)],
          scoreB: b,
          bandB: bands[j % 3],
        }));
        title = `${study.titles[i]} · ${a} and ${b.toLowerCase()}`;
        basis = `Possler, Daneels & Bowman · ${study.n[i]} pre-release responses, September 2021`;
        note =
          'Replay of paired survey answers from this game’s volunteers. It assigns no card, controller behavior or enjoyment rating.';
        kind = 'scores';
        url = 'https://osf.io/ezt8r/';
        break;
      }
      default:
        throw new Error('Choose a source for this panel.');
    }
    return { mode, kind, title, basis, url, note, context: where, total: population(entries), entries };
  }

  // Mulberry32. This generator is for repeatable testing only.
  function stream(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(xs, random) {
    for (let i = xs.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [xs[i], xs[j]] = [xs[j], xs[i]];
    }
    return xs;
  }
  function allocate(entries, size, method, seed) {
    const total = population(entries);
    int(size, 1, 10_000, 'Profiles');
    int(seed, 0, 4294967295, 'Seed');
    const random = stream(seed);
    const observed = entries.map(() => 0);
    if (method === 'quota') {
      // Integer remainders avoid floating point tie errors. A seeded shuffle breaks exact ties.
      const parts = shuffle(
        entries.map(({ weight }, i) => {
          const num = weight * size;
          observed[i] = Math.floor(num / total);
          return { i, rem: num % total };
        }),
        random
      ).sort((a, b) => b.rem - a.rem);
      const remaining = size - sum(observed);
      for (const { i } of parts.slice(0, remaining)) observed[i]++;
    } else if (method === 'draw') {
      const upper = [];
      let s = 0;
      for (const { weight } of entries) upper.push((s += weight));
      for (let p = 0; p < size; p++) {
        const r = random() * total;
        observed[upper.findIndex((x) => x > r)]++;
      }
    } else throw new Error('Select fixed quotas or random draws.');
    return observed;
  }
  function plan(src, { size, repeats, method, seed }) {
    int(repeats, 1, 20, 'Runs per profile');
    int(size, 1, 10_000, 'Profiles');
    if (size * repeats > 50_000) throw new Error('Use at most 50,000 paired trials in one export.');
    const total = population(src.entries);
    if (src.total !== total) throw new Error('Check the source count.');
    int(seed, 0, 4294967295, 'Seed');
    let reference = src.entries;
    let bootstrap = null;
    if (method === 'bootstrap') {
      if (src.kind === 'design') throw new Error('Resampling needs a set of responses.');
      if (total > 10_000)
        throw new Error(
          'Resampling accepts up to 10,000 original observations. Use quotas or draws instead.'
        );
      const weights = allocate(reference, total, 'draw', (seed ^ 0x1341270b) >>> 0);
      reference = src.entries.map((e, i) => ({ ...e, weight: weights[i] }));
      bootstrap = {
        weights,
        variation: sum(weights.map((n, i) => Math.abs(n - src.entries[i].weight))) / (2 * total),
        absent: src.entries.filter((e, i) => e.weight > 0 && !weights[i]).length,
        meaning:
          'Resample whole observed cells with replacement at the original input size, then use fixed quotas. A sensitivity scenario. It cannot invent unobserved answers or correct selection.',
      };
    }
    const counts = allocate(reference, size, bootstrap ? 'quota' : method, seed);
    const errors = reference.map((e, i) => Math.abs(e.weight / total - counts[i] / size));
    return {
      schema: 'the-gauntlet/panel/1',
      source: src,
      size,
      repeats,
      method,
      seed,
      bootstrap,
      counts,
      trials: size * repeats,
      maxGap: Math.max(...errors),
      totalVariation: sum(errors) / 2,
      omitted: src.entries.filter((e, i) => e.weight > 0 && !counts[i]).length,
      warning:
        'Study plan only. A trial pairs A and B using the same start seed. These are synthetic assignments. Repeats are nested in a profile. No model of human enjoyment is implied.',
    };
  }
  function* trials(p) {
    const { source: src, seed, counts, repeats } = p;
    // Interleave cohorts, balance A-first/B-first within each stratum, alternate on repeats.
    const balance = stream(seed ^ 0x31c44852);
    const roster = shuffle(
      counts.flatMap((n, i) => {
        const first = balance() < 0.5 ? 0 : 1;
        return Array.from({ length: n }, (_, j) => [i, (j + first) % 2]);
      }),
      stream(seed ^ 0x372f15da)
    );
    for (let j = 0; j < roster.length; j++) {
      const [i, first] = roster[j];
      const profile = 'P' + String(j + 1).padStart(5, '0');
      // Both transforms are injective within the supported ID ranges for one export.
      const profileSeed = (seed + Math.imul(j + 1, 0x9e3779b1)) >>> 0;
      for (let r = 0; r < repeats; r++) {
        const trialSeed = ((seed ^ 0x69a985ab) + Math.imul(20 * j + r + 1, 0x85ebca6b)) >>> 0;
        yield {
          profile,
          profileSeed,
          cell: src.entries[i].key,
          repeat: r + 1,
          trialSeed,
          order: (first + r) % 2 === 0 ? 'AB' : 'BA',
        };
      }
    }
  }
  const escapeCsv = (s) => {
    let v = String(s ?? '');
    if (/^[\s\u0000-\u001F]*[=+\-@]/.test(v)) v = "'" + v;
    return '"' + v.replaceAll('"', '""') + '"';
  };
  function csv(p) {
    const meta = p.source;
    const items = new Map(
      meta.entries.map((e, i) => [e.key, { ...e, resampled: p.bootstrap?.weights[i] }])
    );
    const header = [
      'schema',
      'mode',
      'audience',
      'question',
      'basis',
      'url',
      'source_total',
      'seed',
      'allocation',
      'profile',
      'profile_seed',
      'repeat',
      'paired_seed',
      'order',
      'card',
      'cell',
      'weight',
      'resampled_weight',
      'scenario',
      'branch',
      'instruction',
      'axis',
      'setting',
      'scope',
      'initial_situation',
    ];
    const lines = [header.join(',')];
    for (const t of trials(p)) {
      const e = items.get(t.cell);
      lines.push(
        [
          p.schema,
          meta.mode,
          meta.context,
          meta.title,
          meta.basis,
          meta.url,
          meta.total,
          p.seed,
          p.method,
          t.profile,
          t.profileSeed,
          t.repeat,
          t.trialSeed,
          t.order,
          e.card,
          e.key,
          e.weight,
          e.resampled,
          e.label,
          e.branch,
          e.policy,
          e.axis,
          e.setting,
          meta.kind === 'scores' || meta.kind === 'answers'
            ? 'Response replay only'
            : meta.mode === 'shift'
              ? 'Paired intentions'
              : 'Designed behavior',
          e.scenario,
        ]
          .map(escapeCsv)
          .join(',')
      );
    }
    return '\ufeff' + lines.join('\r\n') + '\r\n';
  }
  function json(p, cards) {
    const selected = new Set(p.source.entries.filter((x) => x.weight > 0).map((x) => x.card));
    const briefs = cards
      .filter((c) => selected.has(c.id))
      .map(({ id, name, title, kind, compare, measure, stop, limit, ask }) =>
        p.source.kind === 'design' || p.source.kind === 'entered'
          ? { id, name, title, kind, compare, measure, stop, limit, ask }
          : { id, name, title, kind }
      );
    return JSON.stringify({ ...p, briefs, pairs: Array.from(trials(p)) }, null, 2);
  }
  function parseMatrix(raw) {
    const lines = raw.trim().split(/\r?\n/);
    const tokens = lines.map((s) => s.trim().split(/\s*[,;\t]\s*| +/));
    if (tokens.length !== 3 || tokens.some((t) => t.length !== 3 || t.some((v) => !/^\d{1,7}$/.test(v))))
      throw new Error('Paste three rows of three whole numbers, with no headings.');
    return counts(tokens.flat().map(Number), 9);
  }
  globalThis.Panel = Object.freeze({
    source,
    cells,
    plan,
    trials,
    allocate,
    parseMatrix,
    csv,
    json,
    BANDS: Object.freeze(BANDS),
  });
})();
