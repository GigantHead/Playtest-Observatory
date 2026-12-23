(() => {
  'use strict';
  if (window.PRINT_EDITION === true) return;
  const { esc, no, number, pct, icon, portrait, signature, front, back, tile, ext, group } = View;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const main = $('#content');
  const find = (id) => CARDS.find((c) => c.slug === id);
  const option = (value, label, selected) =>
    `<option value="${esc(value)}" ${selected ? 'selected' : ''}>${esc(label)}</option>`;
  const cardOptions = (card) =>
    CARDS.map((c) => option(c.slug, no(c.id) + ' · ' + c.title + ' / ' + c.name, c === card)).join('');
  const button = (act, text, svg = '', cls = '') =>
    `<button type="button" data-act="${act}" class="${cls}">${svg ? icon(svg) : ''}${esc(text)}</button>`;
  const href = (dest, text, svg = '', cls = '') =>
    `<a class="btn ${cls}" href="#${dest}">${esc(text)}${svg ? icon(svg) : ''}</a>`;
  const head = (title, label, text, big = false) =>
    `<div class="cover ${big ? '' : 'compact'}"><div><div class="eyebrow">${label}</div><h1>${title}</h1></div><p>${text}</p></div>`;
  const fact = (key, text) => `<div class="fact"><h3>${esc(key)}</h3><p>${esc(text)}</p></div>`;
  const prompt = (c) =>
    `<div class="prompt"><span class="eyebrow">Ask a player</span><p>${esc(c.ask)}</p></div>`;
  const dial = (c) =>
    `<div class="dial"><b>${esc(c.knob[0])}</b><p>${c.knob.slice(1).map(esc).join(' &nbsp; · &nbsp; ')}</p></div>`;
  const subject = (c) =>
    `<div class="mini">${portrait(c, '')}<div><div class="eyebrow">${no(c.id)} · ${esc(c.name)}</div><h2>${esc(c.title)}</h2><p class="small">${esc(c.kind)}</p></div></div>`;
  const state = {
    q: '',
    area: 'All',
    current: CARDS[0],
    face: 0,
    source: 'coverage',
    cut: 75,
    seed: 412,
    size: 1000,
    repeats: 1,
    allocation: 'quota',
    context: '',
    tables: new Map(),
    left: CARDS[1],
    right: CARDS[7],
    playlist: CARDS,
    lastCard: null,
    lastTab: 'bio',
    fromGallery: false,
    lastDraw: null,
    poll: 0,
    titleId: 0,
    pairKey: 'items',
  };
  const areas = ['All', 'Mastery', 'Systems', 'Discovery', 'Expression', 'Company'];
  const nav = $('nav');
  const navLinks = $$('nav a');
  let currentPage = '';
  let printCard = CARDS[0];
  const skip = $('.skip');
  skip.onclick = (e) => {
    e.preventDefault();
    main.focus();
  };
  $('.draw').insertAdjacentHTML('afterbegin', icon('shuffle'));
  function updateTitle(label) {
    document.title = label + ' · The Gauntlet · Gigant Head';
    $('.brand').innerHTML =
      signature() + (currentPage === 'cards' ? '' : '<span class="crumb">The Gauntlet</span>');
    navLinks.forEach((a) => a.toggleAttribute('aria-current', false));
    const navItem = nav.querySelector(`[href="#${currentPage === 'card' ? 'cards' : currentPage}"]`);
    navItem?.setAttribute('aria-current', 'page');
  }
  const aliases = [
    '',
    'speedrunning speedrun glitches sequence break fastest any% glitchless route hunting',
    'soulslike souls fan dark souls elden ring challenge boss combat high difficulty grind',
    'roguelike rogue-lite rogue-like roguelite build next run meta progression synergies combinations deckbuilder',
    'rpg jrpg tech tree linear progression equipment perks leveling levelling grind skill tree loot upgrades',
    '4x rts tactical real time turn based turn-based top down isometric strategy complexity',
    'cod call of duty fps tps action game aim combat melee button mashing brawler spectacle juice hit stop',
    'open world exploration discovery compass map navigation',
    'lore narrative story environmental worldbuilding',
    'character creator rpg customization customisation protagonist dialogue avatar choices',
    'achievements platinum 100% completion checklist collectibles',
    'creative base building housing decoration architecture',
    'factory management automation spreadsheet min max minmax logistics systems',
    'esports fighting games multiplayer pvp competition ranked',
    'cooperative teamwork support healing coop co-op healer medic',
    'social multiplayer couch split screen local party',
    'cozy cosy wholesome life sim relaxing farming comfort',
    'puzzle logic puzzles clues hints escape',
    'horror survival horror jumpscare fear scary thriller',
    'music timing performance beat rhythm precision',
    'mayhem sandbox exploits physics breaking chaos comedy',
    'stealth sneaking infiltration silent assassin pacifist',
    'survival crafting survivalist resource management hunger thirst endurance',
    'cars vehicles simracing driving motorsport racing drifting',
    'sports franchise football soccer baseball roster team management',
  ];
  function search() {
    const pieces = state.q.trim().toLocaleLowerCase().split(/\s+/);
    state.playlist = CARDS.filter((c) => {
      const words = [
        aliases[c.id],
        c.name,
        c.title,
        c.slug,
        c.kind,
        c.area,
        c.bio,
        c.loves,
        c.likes,
        c.dislikes,
        c.reading,
        c.ways.flat().join(' '),
        c.evidence.map((x) => x.label).join(' '),
        group(c)
          .map((p) => p.title)
          .join(' '),
      ]
        .join(' ')
        .toLocaleLowerCase();
      return (state.area === 'All' || state.area === c.area) && pieces.every((p) => words.includes(p));
    });
    $$('.filters button').forEach((b) =>
      b.setAttribute('aria-pressed', b.dataset.filter === state.area ? 'true' : 'false')
    );
    $('#results').textContent = state.playlist.length + ' of ' + CARDS.length + ' cards';
    $('#gallery').innerHTML =
      state.playlist.map(tile).join('') ||
      `<div class="empty"><h2>No cards match those filters.</h2>${button('clear', 'Clear filters')}</div>`;
  }
  function gallery() {
    updateTitle('Player cards');
    main.innerHTML =
      head(
        'The Gauntlet',
        'A field guide to play &nbsp; / &nbsp; Vol. 01',
        'What makes someone try again? Open a card to meet a player, explore three ways they might play and choose what to test.',
        true
      ) +
      `<div class="filterbar">
      <div class="filters" role="group" aria-label="Filter motivations">${areas.map((a) => `<button type="button" data-filter="${a}">${icon(a === 'All' ? 'all' : a)}${a === 'All' ? 'All ' + CARDS.length : a}</button>`).join('')}</div>
      <label class="search">${icon('search')}<span class="visually-hidden">Search players, games and interests</span><input id="query" type="search" autocomplete="off" placeholder="Search cards or games" value="${esc(state.q)}"></label></div>
      <p id="results" class="visually-hidden" aria-live="polite"></p>
      <section class="gallery" id="gallery" aria-label="Player cards"></section>
      <p class="small related">These characters and their lines are fictional. Interests can overlap. <a href="#research">Read how the deck was researched.</a></p>`;
    search();
    $('#query').addEventListener('input', (e) => {
      state.q = e.target.value;
      search();
    });
  }

  const access = (x) => (x.access === 'page' ? 'Page reviewed' : 'Indexed text');
  const bars = (labels, values, total) =>
    `<div class="bars">${labels
      .map(
        (label, i) => `<div>
      <div class="bar-label"><span>${esc(label)}</span><span>${number(values[i])} &nbsp;·&nbsp; ${pct(values[i] / total)}</span></div>
      <div class="bar"><i class="${values[i] === Math.max(...values) ? 'peak' : ''}" style="width:${(100 * values[i]) / total}%"></i></div></div>`
      )
      .join('')}</div>`;
  function pollBlock(p, action = true) {
    return `<div class="sample box">
      <div class="line small"><span>${ext(p.url, p.community)} · ${esc(p.year)}</span><span>${number(p.n)} votes</span></div>
      <h3>${esc(p.title)}</h3>
      ${bars(p.labels, p.counts, p.n)}
      <p class="small">${esc(p.caution)} <span>${access(p)}.</span></p>
      ${action ? `<div class="actions">${href('plan/' + CARDS[p.id - 1].slug + '/poll/' + group(CARDS[p.id - 1]).indexOf(p), 'Replay this mix', 'arrow')}</div>` : ''}
    </div>`;
  }
  function detailBody(c, tab) {
    if (tab === 'test')
      return `${fact('What changes', c.compare)}${fact('What to log', c.measure)}${fact('When to stop', c.stop)}${fact('What the log can miss', c.limit)}${prompt(c)}
    <details class="brief"><summary>What could change their mind?</summary><p>${esc(QUESTIONS[c.id - 1].change)}</p><p>${esc(QUESTIONS[c.id - 1].watch)}</p><p class="small">Test this separately. Count the original and revised choices together, including people who stay with the first one.</p></details>
    <div class="actions">${href('plan/' + c.slug + '/ask', 'Ask these players', 'arrow') + href('plan/' + c.slug + '/shift', 'Change the situation')}</div>`;
    if (tab === 'evidence')
      return `<p class="reading">These opt-in answers belong to their original question. They tell us which differences to test. They cannot establish how common this character is.</p>
    ${group(c)
      .map((p) => pollBlock(p))
      .join('')}
    <div class="source-heading"><h3>Field notes</h3><p class="small">Paraphrases of discussions and studies. Indexed text indicates a search excerpt.</p></div>
    <ul class="citations">${c.evidence.map((s) => `<li>${ext(s.url, s.label)} <small>· ${access(s)}</small><p>${esc(s.note)}</p></li>`).join('')}</ul>
    <div class="actions">${href('plan/' + c.slug + '/survey', 'Explore related survey scores', 'chart')}</div>`;
    return `<p class="reading">${esc(c.reading)}</p>
      <h3>Three ways to play</h3><ol class="ways">${c.ways.map(([label, text], i) => `<li><span>${String.fromCharCode(65 + i)}</span><div><h3>${esc(label)}</h3><p>${esc(text)}</p></div></li>`).join('')}</ol>
      ${dial(c)}`;
  }
  function cardPage(c, tab) {
    if (!['test', 'evidence', 'bio'].includes(tab)) tab = 'bio';
    const related = CARDS[c.other - 1];
    if (state.current !== c) state.face = 0;
    state.current = c;
    state.lastCard = c;
    state.lastTab = tab;
    state.left = c;
    state.right = related;
    printCard = c;
    updateTitle(c.name + ' · ' + c.title);
    const deck = state.playlist.includes(c) && state.playlist.length > 1 ? state.playlist : CARDS;
    const pos = deck.indexOf(c);
    const step = (offset) => 'card/' + deck[(pos + offset + deck.length) % deck.length].slug + '/' + tab;
    const pager = (direction, offset) =>
      `<a class="btn sq" aria-label="${offset < 0 ? 'Previous' : 'Next'} card" id="go-${direction}" href="#${step(offset)}">${icon(direction)}</a>`;
    main.innerHTML = `<div class="detail-nav">
      <a href="#cards" class="btn flat">${icon('all')} ${state.q || state.area !== 'All' ? 'Back to results' : 'All cards'}</a>
      <div class="pager">${pager('left', -1)}<span>${no(pos + 1)} &nbsp;/&nbsp; ${no(deck.length)}</span>${pager('right', 1)}</div></div>
      <div class="detail">
        <div class="card-stage"><div id="face">${state.face ? back(c) : front(c)}</div>
        <div class="card-tools">${button('flip', state.face ? 'Show front' : 'Flip card', 'flip') + button('print', 'Print both sides', 'print')}</div></div>
        <article class="story">
          <div class="eyebrow">${esc(c.kind)}</div><h1>${esc(c.name)} the ${esc(c.title)}</h1>
          <p class="intro">${esc(c.bio)}</p>
          <div class="tabs" role="group" aria-label="Sections">
            ${[
              ['bio', 'Play styles'],
              ['test', 'Test plan'],
              ['evidence', 'Evidence'],
            ]
              .map(
                ([k, label]) =>
                  `<a data-tab="${k}" href="#card/${c.slug}/${k}" ${tab === k ? 'aria-current="page"' : ''}>${label}</a>`
              )
              .join('')}
          </div>
          <div id="section">${detailBody(c, tab)}</div>
          <div class="actions">${href('plan/' + c.slug + '/coverage', 'Plan a test', 'arrow', 'main-action') + href('compare/' + c.slug + '/' + related.slug, 'Compare with ' + related.name)}</div>
          <p class="related">Related card &nbsp; <a href="#card/${related.slug}">${esc(related.title)} ${icon('arrow')}</a></p>
        </article>
      </div>`;
  }
  function comparePage(a, b) {
    state.left = a;
    state.right = b;
    updateTitle('Compare players');
    const col = (c, i) => `<article>
      <label class="field">Player ${i}<select class="comparer" data-slot="${i}">${cardOptions(c)}</select></label>
      ${subject(c)}
      ${fact('Loves', c.loves) + fact('Dislikes', c.dislikes) + fact('A choice to watch', c.ways[0][1]) + fact('What to measure', c.measure) + fact('A possible misread', c.limit) + prompt(c)}
      <div class="actions">${href('card/' + c.slug, 'Read card', 'arrow') + href('plan/' + c.slug + '/coverage', 'Plan a test')}</div>
    </article>`;
    main.innerHTML =
      head(
        'Compare two players',
        'Audience design',
        'Try two motives for the same action. A repeated room can mean practice, a hunt for loot or a shortcut that nearly worked.'
      ) + `<div class="comparison">${col(a, 1) + col(b, 2)}</div>`;
    $$('.comparer').forEach((sel) =>
      sel.addEventListener('change', () => {
        const next = find(sel.value);
        const first = sel.dataset.slot === '1';
        const other = first ? b : a;
        if (other === next) {
          location.hash = 'compare/' + b.slug + '/' + a.slug;
          return;
        }
        location.hash = 'compare/' + (first ? next : a).slug + '/' + (first ? b : next).slug;
      })
    );
  }

  const labels = {
    coverage: 'One card · nine test cases',
    deck: 'All 24 cards · 216 test cases',
    ask: 'Count local responses · two questions',
    shift: 'Change the situation · two decisions',
    custom: 'Your joint counts · one or more cards',
    poll: 'Community poll · answer mix',
    survey: 'Survey · paired interests',
    title: 'Five games · pre-release interests',
  };
  const table = (cap, cols, rows, cell) => `<div class="table-wrap"><table><caption>${esc(cap)}</caption>
    <thead><tr><th scope="col">Group</th>${cols.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((row, i) => `<tr><th scope="row">${esc(row)}</th>${cols.map((col, j) => `<td>${cell(i, j, row, col)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>`;
  const titlesRef = 'https://journals.sagepub.com/doi/full/10.1177/15554120231182498';
  const titlePairs = { motives: 'Absorption and social interaction', items: 'Practice and story' };
  const loss = (v) => v.toFixed(4);
  function titleForm() {
    const i = state.titleId,
      k = state.pairKey;
    const [a, b] =
      k === 'items'
        ? ['interest in improving through practice', 'interest in experiencing the story']
        : ['absorption', 'social interaction'];
    const cells = TITLES[k][i],
      n = TITLES.n[i],
      bands = ['1 to <3', '3 to <5', '5 to 7'];
    return `<div class="source-info">
      <label class="field">Game in the September 2021 survey<select id="titleId">${TITLES.titles.map((name, j) => option(j, name, i === j)).join('')}</select></label>
      <label class="field">Interests<select id="pairKey">${Object.entries(titlePairs)
        .map(([v, t]) => option(v, t, v === k))
        .join('')}</select></label>
      <h3>${n} responses before release</h3>
      <p>Rows show <b>${a}</b>. Columns show <b>${b}</b>. Each person answered on a seven-point scale.</p>
      ${table(k === 'items' ? 'Two individual answers' : 'Two average scores', bands, bands, (r, c) => cells[r * 3 + c])}
      <p><b>${cells[8]} of ${n}</b> scored 5 or more on both (${pct(cells[8] / n)}). ${cells.filter((x) => x < 5).length} of 9 cells have fewer than five observations.</p>
      <p class="small">${k === 'items' ? 'Each is a single question. Practice interest does not measure ability. The story question is also part of absorption.' : 'Absorption includes story, wonder, exploration, subject matter and soundtrack. Social interaction also includes competition.'} These are selected forum volunteers. Empty cells are possible elsewhere. The two tables overlap. Never combine their weights.</p>
      <p class="small">${ext(titlesRef, 'Possler, Daneels & Bowman')} · ${ext('https://osf.io/ezt8r/', 'Data')} · ${ext('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')} · <a href="#research/titles">What did the game predict?</a></p></div>`;
  }
  function titleFindings() {
    const s = TITLES.checks[0];
    const delta = (x) => ((1 - x / s.loss[0]) * 100).toFixed(1) + '%';
    const rows = [...TITLES.titles, 'All responses', 'Equal title weight'];
    const scores = [...s.byGame, s.loss, s.equal];
    return `<section id="titles"><h2>What does the title tell us?</h2>
      <p>A game is an informative starting point. A second question can help. Among the 135 people anticipating Far Cry 6, 74 gave high marks to both practicing skills and experiencing the story. Another 39 rated story highly while giving practice a lower score. Both groups belong in an action test.</p>
      <p>We reanalyzed 894 survey responses from five fan communities in ${ext(titlesRef, 'Possler, Daneels and Bowman’s study')}. We hid one answer row at a time. From the others we forecast the hidden person’s combined interest in absorption and social interaction. These are motivations stated before release in September 2021.</p>
      <p>Knowing the game reduced the average error by <b>${delta(s.loss[1])}</b> relative to pooling everyone. Adding one question about practicing skills brought the reduction to <b>${delta(s.loss[3])}</b>. The practice question alone did best for Final Fantasy XVI. This is one sample of these five titles. The characters did not make the predictions.</p>
      ${table('Mean Brier loss · lower is better', ['Pooled', 'Game', 'Practice', 'Both'], rows, (r, j) => loss(scores[r][j]))}
      <p class="small">Averages differ because the five samples range from 46 to 440 responses. Each title uses its survey-era name. These numbers say nothing directly about skill, enjoyment after release or errors on a new game.</p>
      <details><summary>How we checked each prediction</summary>
      <p>Use nine possible answers, one for each combination of low, middle and high interest. For each answer, square the gap between its forecast probability and its actual result (one or zero). Add the nine terms, then average over people. A perfect forecast scores zero.</p>
      <p>Divide 1–7 scores at 3 and 5. Exclude the held-out row even from the baseline. Smooth each game or practice group with the weight of 20 pooled responses. Smooth a game plus practice group toward its game. Every forecast was also checked in a direct loop. Changing those weights, cutoffs or missing-item rules gave reductions of 8.5% to 14.8% for the combination versus pooling.</p>
      <p>Respondents answered all questions together. The link between answers can reflect the survey as well as genuine preference. The original scale definitions used the same study. Independent players and real play remain the next test. ${ext('https://osf.io/ezt8r/', 'Public study files')} · ${ext('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}. New tables and predictions by Gigant Head.</p></details>
      <div class="actions">${href('plan/audience/title', 'Explore all five samples', 'arrow', 'main-action')}</div></section>`;
  }
  function scoreTable(c) {
    const study = SURVEY.sets[c.id - 1],
      g = study[state.cut],
      [base, a, b] = study.axes;
    const names = ['Under 50', '50 to <75', '75 to 100'];
    const limits = g.interval.map(pct).join(' to ');
    return `<div class="source-info">
      <label class="field">Include people scoring at least<select id="threshold">${[65, 75, 85].map((t) => option(t, t + ' on ' + base.toLowerCase().replace('rpg', 'RPG'), state.cut === t)).join('')}</select></label>
      <h3>${g.n} of ${study.base} respondents</h3>
      <p>Rows show <b>${esc(a)}</b>. Columns show <b>${esc(b)}</b>. Each respondent supplies both scores. This sample was selected on ${esc(base.toLowerCase().replace('rpg', 'RPG'))}, independent of the fictional card.</p>
      ${table('Survey counts · ' + study.year, names, names, (i, j) => g.cells[3 * i + j])}
      <p><b>${g.cells[8]} of ${g.n}</b> scored at least 75 on both. That is ${pct(g.cells[8] / g.n)} with a nominal 95% Wilson interval of ${limits}.</p>
      <p class="small">This interval assumes independent observations and cannot correct self-selection. ${g.cells.filter((x) => x < 5).length} of 9 cells contain fewer than five observations. Zeros mean no observations here.</p>
      <details><summary>Quartiles and cutoff check</summary>
      ${table('Score distribution', ['25th', 'Median', '75th'], study.axes, (i, j) => g.q[i][j].toFixed(1))}
      ${table('Change the anchor cutoff', ['People', 'Both high', 'Distance*'], ['65', '75', '85'], (i, j, t) => [study[t].n, pct(study[t].cells[8] / study[t].n), pct(study[t].tv)][j])}
      <p class="small">* Total variation from multiplying that sample’s two margins. The two score bands stay fixed when the anchor changes.</p></details>
      <p class="small">${ext('https://osf.io/au863/', 'Tondello et al.')} · <a href="#research/surveys">Methods and limitations</a></p></div>`;
  }
  const studyGroups = new Map();
  const isLocal = () => state.source === 'ask' || state.source === 'shift';
  const localKey = (card) => state.source + '/' + card.id;
  function localGroup(card) {
    if (!studyGroups.has(localKey(card)))
      studyGroups.set(localKey(card), { cells: Tally.empty(), label: '' });
    return studyGroups.get(localKey(card));
  }
  const localReport = (c) => {
    const g = localGroup(c);
    return Tally.report(c, QUESTIONS[c.id - 1], g.label, g.cells, state.source);
  };
  function askForm(c) {
    const g = localGroup(c);
    const t = Tally.summarize(g.cells);
    const q = QUESTIONS[c.id - 1];
    const labelRows = [...c.ways.map((w) => w[0]), 'Other or mixed', 'Unsure'];
    const shift = state.source === 'shift';
    const kept = t.eligible[0] + t.eligible[4] + t.eligible[8];
    return `<div class="source-info">
      <h3>${shift ? 'What could change their mind?' : 'One decision at a time'}</h3>
      ${shift ? `<p>Ask for one choice, then change the situation. Each person sees the second prompt only after choosing. The second choice can match the first.</p>` : ''}
      <p>Ask one person in your target group to choose between actions. The two questions hide the card, artwork and totals. The three listed answers rotate. Alternatives stay available.</p>
      <details><summary>Check the situation before asking</summary>
        <p>${esc(q.situation)}</p><ol>${q.options.map((a) => `<li>${esc(a)}</li>`).join('')}</ol>
        <p>${esc(shift ? q.change : q.question)}</p><p>${shift ? 'Offer the same choices again. ' + esc(q.watch) : c.knob.slice(1).map(esc).join(' · ')}</p>
        <p class="small">Use only with a suitable audience. If these options miss how your game works, ask an adapted question outside the guide and enter its joint counts separately.</p></details>
      <p class="small">Name one group and decision above. Leave out names and contact details. Ask before showing the questions. Count each person once for this decision. Keep different decisions separate.</p>
      <div class="actions">${button('respond', 'Open questions', 'arrow', 'main-action')}</div>
      <div class="line tally-line"><b>Eligible answer pairs · ${number(t.included)} of ${number(t.denominator)}</b></div>
      <p class="small">Other or mixed · ${number(t.other)} &nbsp; / &nbsp; Unsure on either · ${number(t.unsure)}. Unsure takes priority. Leaving without submitting does not add a count.</p>
      ${table(shift ? 'First choice ↓ / after the change →' : 'All submitted pairs', shift ? labelRows : [...c.knob.slice(1), 'Other', 'Unsure'], labelRows, (i, j) => g.cells[5 * i + j])}
      ${shift && t.included ? `<p class="switch-result"><b>${number(t.included - kept)} of ${number(t.included)} switched</b> · ${number(kept)} kept their choice among listed pairs.</p><p class="small">Both answers come from the same person. The order or repetition may affect the answers. These counts cannot tell us what caused a switch. Keep this exercise separate from the other two-question form.</p>` : ''}
      <div class="actions">${button('save-counts', 'Save counts', 'download') + button('clear-counts', 'Clear this tally', '', 'flat')}</div>
      <p class="small">Totals live only on this page until refresh or close. Save counts before leaving. Only pairs with two listed options weight the test plan. An answer is a stated intention. It supplies no rating of fun.</p>
    </div>`;
  }
  function askModal(c) {
    const g = localGroup(c);
    if (!g.label.trim()) {
      $('#context').focus();
      return;
    }
    const dlg = document.createElement('dialog');
    dlg.className = 'question-window';
    dlg.setAttribute('aria-labelledby', 'q-name');
    const oldTitle = document.title,
      hash = location.hash;
    const mode = state.source,
      shift = mode === 'shift';
    const q = QUESTIONS[c.id - 1];
    const [a, b] = Tally.orders(c.id, Tally.summarize(g.cells).denominator);
    const group = (key, topic, options, order) => `<fieldset><legend>${esc(topic)}</legend>
       ${[...order, 3, 4].map((i) => `<label><input type="radio" name="${key}" value="${i}" required><span>${esc([...options, 'Something else or a mix', 'I’m not sure'][i])}</span></label>`).join('')}
       </fieldset>`;
    let saved = false;
    const finish = () => {
      if (location.hash === '#questions') {
        document.title = oldTitle;
        history.replaceState(null, '', hash);
      }
      dlg.remove();
      if (currentPage === 'plan' && state.source === mode && state.current === c) {
        if (saved) planner(c, mode);
        $('[data-act="respond"]')?.focus({ preventScroll: true });
      }
    };
    function dismiss() {
      if (dlg.open) dlg.close();
    }
    function form(first = null) {
      const later = shift && first !== null;
      dlg.innerHTML = `<form>
        <div class="eyebrow">Two choices</div><h2 id="q-name">How would you play?</h2>
        <p>Pick the closest answer for today. There is no wrong answer.</p>
        ${later ? group('setting', q.change + ' With this change, which would you pick now?', q.options, b) : group('action', q.situation, q.options, a)}
        ${shift ? '' : group('setting', q.question, c.knob.slice(1), b)}
        <div class="actions"><button type="submit" class="main-action">${shift && !later ? 'Continue to the second choice' : 'Add my choices to the tally'}</button>
        <button type="button" class="cancel-q">Leave without counting</button></div>
        <p class="small">The facilitator can see the change in counts. The guide saves no name, time or individual record. You can leave before submitting.</p>
      </form>`;
      $('.cancel-q').onclick = dismiss;
      dlg.querySelector('form').onsubmit = (e) => {
        e.preventDefault();
        if (saved) return;
        const info = new FormData(e.target);
        if (shift && !later) {
          if (info.has('action')) form(Number(info.get('action')));
          return;
        }
        if ((!later && !info.has('action')) || !info.has('setting')) return;
        g.cells = Tally.record(
          g.cells,
          later ? first : Number(info.get('action')),
          Number(info.get('setting'))
        );
        saved = true;
        dlg.innerHTML = `<div class="eyebrow">Recorded</div><h2 id="q-name">Thank you.</h2><p>Please hand the device back to the facilitator.</p><button type="button" class="cancel-q">Return to the tally</button>`;
        $('.cancel-q').onclick = dismiss;
        $('.cancel-q').focus();
      };
      dlg.scrollTop = 0;
      dlg.querySelector('#q-name').tabIndex = -1;
      dlg.querySelector('#q-name').focus({ preventScroll: true });
    }
    dlg.innerHTML = `<div class="eyebrow">Optional study</div><h2 id="q-name">Two quick choices</h2>
      <p>You will see a game situation and two questions. You can stop without submitting. The guide adds your answers to a local count that the facilitator can see and export. It collects no name, time or contact details.</p>
      <p class="small">Someone who knows the previous totals might work out your choices. Take part only if you are comfortable with that and know how the facilitator will use the counts.</p>
      <div class="actions"><button class="main-action begin-q">I agree to take part</button><button class="cancel-q">No thanks</button></div>`;
    document.body.append(dlg);
    document.title = 'Two choices · The Gauntlet';
    // A URL and window title can otherwise give away the prompt's character.
    history.replaceState(null, '', '#questions');
    dlg.addEventListener('close', finish, { once: true });
    dlg.querySelector('.cancel-q').onclick = dismiss;
    dlg.querySelector('.begin-q').onclick = () => form();
    dlg.showModal();
    dlg.querySelector('#q-name').tabIndex = -1;
    dlg.querySelector('#q-name').focus({ preventScroll: true });
  }
  function customForm(c) {
    if (!state.tables.has(c.id)) state.tables.set(c.id, Array(9).fill(0));
    const rows = c.ways.map((w) => w[0]),
      cols = c.knob.slice(1);
    const vals = state.tables.get(c.id);
    return `<div class="source-info">
    <h3>Count one choice per player</h3>
    <p>Enter counts for this audience. Rows are ways to play. Columns vary one preference. Use a single response per person across all cards. Keep missing, mixed and other answers outside the eligible total and report them separately.</p>
    ${table(c.knob[0], cols, rows, (i, j, row, col) => `<input data-cell="${3 * i + j}" min="0" max="1000000" type="number" inputmode="numeric" aria-label="${esc(row + ' · ' + col)}" value="${vals[i * 3 + j] ?? ''}">`)}
    <details><summary>Paste a 3 × 3 count table</summary>
      <p class="small">Use numbers only. Commas, tabs and spaces work. This replaces the nine cells for this card.</p>
      <textarea rows="3" aria-label="Nine counts" id="paste" autocomplete="off" spellcheck="false"></textarea>
      ${button('paste', 'Apply table')}<p class="small" role="status" id="pasteState"></p>
    </details>
    <div class="line"><b>Cards in this sample</b>${button('zero', 'Zero this card', '', 'flat')}</div>
    <div id="included"></div>
    <p class="small">Change the player above to include another card. Counts stay on this page until you reload it. All cards use the same audience label.</p>
    </div>`;
  }
  function included() {
    if (!$('#included')) return;
    const other = [...state.tables].filter(([, values]) => values.some((x) => x !== 0));
    $('#included').innerHTML =
      other
        .map(
          ([id, values]) =>
            `<div class="line list-row"><a href="#plan/${CARDS[id - 1].slug}/custom">${esc(CARDS[id - 1].title)}</a><span>${values.every((x) => Number.isInteger(x) && x >= 0) ? number(values.reduce((a, b) => a + b, 0)) : 'Check counts'}</span></div>`
        )
        .join('') || '<p class="small">No positive counts yet.</p>';
  }
  const choicesBrief = (c) =>
    `<details class="brief"><summary>Review the three approaches</summary><ol class="ways">${c.ways.map(([label, t], i) => `<li><span>${String.fromCharCode(i + 65)}</span><div><h3>${esc(label)}</h3><p>${esc(t)}</p></div></li>`).join('')}</ol></details>`;
  function sourceForm(c) {
    if (state.source === 'title') return titleForm();
    if (isLocal()) return askForm(c);
    if (state.source === 'survey') return scoreTable(c);
    if (state.source === 'custom') return choicesBrief(c) + customForm(c);
    if (state.source === 'poll') {
      const p = group(c);
      return `<div class="source-info">${p.length > 1 ? `<label class="field">Question<select id="question">${p.map((v, j) => option(j, v.title, j === state.poll)).join('')}</select></label>` : ''}${pollBlock(p[state.poll] || p[0], false)}<p class="small">Replays answer shares only. A poll about skill trees cannot assign a progression style to a character.</p></div>`;
    }
    if (state.source === 'deck')
      return `<p class="reading">Give every one of the 24 cards and its nine cases equal time. This covers 216 combinations. Change to your own counts to weight them differently.</p>`;
    return `<div class="source-info"><p>Cross three play styles with three settings. Each combination gets the same weight so less obvious cases have a turn.</p>${choicesBrief(c)}${dial(c)}<p class="small">These settings are design choices. To follow measured proportions, choose your own joint counts.</p></div>`;
  }
  const numField = (id, label, value, min, max) =>
    `<label class="field" for="${id}">${label}<input id="${id}" type="number" min="${min}" max="${max}" inputmode="numeric" value="${value ?? ''}"></label>`;
  function planner(c, mode, poll = 0) {
    state.current = c;
    state.source = Object.hasOwn(labels, mode) ? mode : 'coverage';
    state.poll = Number.isInteger(poll) && group(c)[poll] ? poll : 0;
    const tallying = isLocal();
    const canResample = !['coverage', 'deck'].includes(state.source);
    if (!canResample && state.allocation === 'bootstrap') state.allocation = 'quota';
    const named = tallying ? localGroup(c).label : state.context;
    updateTitle('Plan a test');
    main.innerHTML =
      head(
        'Plan a test',
        'Audience planner',
        'Build a repeatable roster for two game versions. Export it as a research plan. The guide runs offline and never launches a game.'
      ) +
      `<div class="planning">
      <section class="plan-input">
        <div class="box">
        <label class="field">Starting point<select id="mode">${Object.entries(labels)
          .map(([v, label]) => option(v, label, state.source === v))
          .join('')}</select></label>
        ${!['deck', 'title'].includes(state.source) ? `<label class="field">Player card<select id="player">${cardOptions(c)}</select></label>` : ''}
        <label class="field">Audience and source ${!tallying && state.source !== 'custom' ? '(optional)' : ''}
          <input id="context" maxlength="100" autocomplete="off" type="text" value="${esc(named)}" ${tallying && Tally.summarize(localGroup(c).cells).denominator ? 'readonly' : ''} placeholder="e.g. First-time players · design scenario">
        </label>
        <div id="inputSource">${sourceForm(c)}</div>
        </div>
        ${['deck', 'title'].includes(state.source) ? '' : `<p class="small related"><a href="#card/${c.slug}/test">Open ${esc(c.name)}’s test plan ${icon('arrow')}</a></p>`}
      </section>
      <section class="plan-output">
        <div class="box">
          <h2>Paired trials</h2>
          <div class="form-top">${numField('size', 'Profiles', state.size, 1, 10000) + numField('repeats', 'Runs per profile', state.repeats, 1, 20) + numField('seed', 'Seed', state.seed, 0, 4294967295)}</div>
          <label class="field">Allocation<select id="allocation">${option('quota', 'Fixed quotas · nearest whole profiles', state.allocation === 'quota') + option('draw', 'Seeded random draws · with replacement', state.allocation === 'draw') + (canResample ? option('bootstrap', 'Resample original answers, then allocate', state.allocation === 'bootstrap') : '')}</select></label>
          ${canResample ? `<details class="alloc-help"><summary>Which method should I use?</summary><p class="small">Fixed quotas follow the input as closely as whole profiles allow. Draws add variation at your requested size. Resampling first redraws the original number of observations, then assigns quotas. Change the seed to test sensitivity to another mix. Only use resampling for independent responses. It cannot fill missing groups.</p></details>` : ''}
          <div id="status" role="status"></div>
          <div class="actions">${button('json', 'Export JSON', 'download', 'main-action') + button('csv', 'Export CSV', 'download')}</div>
          <p class="small export-note">A trial uses the same start seed in A and B. Repeats keep the profile and change the trial seed. Repeats never increase the number of independent players.</p>
        </div>
        <div class="box" id="distribution"></div>
      </section>
    </div>`;
    wirePlan();
    refreshPlan();
  }
  function makePlan() {
    const card = state.current;
    const asking = isLocal();
    const context = asking ? localGroup(card).label : state.context;
    const meta = Panel.source({
      mode: state.source,
      context,
      card,
      tally: asking ? localReport(card) : null,
      poll: group(card)[state.poll],
      survey: SURVEY.sets[card.id - 1],
      titleChoice: [TITLES, state.titleId, state.pairKey],
      threshold: state.cut,
      mix:
        state.source === 'deck'
          ? CARDS
          : [...state.tables.entries()]
              .sort(([a], [b]) => a - b)
              .map(([id, counts]) => ({ card: CARDS[id - 1], counts })),
    });
    return Panel.plan(meta, {
      size: state.size,
      repeats: state.repeats,
      seed: state.seed,
      method: state.allocation,
    });
  }
  function pulse(p) {
    const isDesign = p.source.kind === 'design';
    const label = {
      poll: 'Original votes',
      survey: 'Survey responses',
      title: 'Pre-release responses',
      custom: 'Entered counts',
      ask: 'Eligible answers',
      shift: 'Eligible decisions',
    }[p.source.mode];
    if (isDesign)
      return `<p class="small">Planned coverage across ${number(p.source.entries.length)} cases. No audience shares assumed.</p>`;
    const n = p.source.total;
    const replicas = p.size > n ? ' Extra profiles repeat evidence.' : '';
    const foot = p.bootstrap
      ? `<p class="small">One resample of ${number(n)} inputs moved <b>${pct(p.bootstrap.variation)}</b> of the mix before allocation. ${p.bootstrap.absent} original cells disappeared. The export contains both sets of counts.</p>`
      : '';
    return `<div class="source-size"><b>${label} · ${number(n)}</b><span>${number(p.size)} simulated profiles${replicas}</span></div>${foot}`;
  }
  function uncertainty(p) {
    if (p.source.kind === 'design') return '';
    const n = p.source.total;
    const rows = p.source.entries.map((e) => e.label);
    const z = 1.95996398454;
    const items = p.source.entries.map(({ weight }, i) => {
      const f = weight / n;
      const mid = (f + (z * z) / (2 * n)) / (1 + (z * z) / n);
      const half = (z * Math.sqrt((f * (1 - f) + (z * z) / (4 * n)) / n)) / (1 + (z * z) / n);
      return [
        number(weight),
        pct(f),
        pct(Math.max(0, mid - half)) + ' to ' + pct(Math.min(1, mid + half)),
        p.bootstrap ? number(p.bootstrap.weights[i]) : '',
      ];
    });
    const columns = ['Input', 'Share', '95% range'];
    if (p.bootstrap) columns.push('Resampled');
    return `<details><summary>How uncertain are the input shares?</summary>
      <p class="small">If each count represents one independent answer, these are individual Wilson intervals at the original input size. They do not apply to made-up scenarios. They cannot correct who opted in, overlap across people or changes of game. The ranges are separate and should not be added.</p>
      ${table('Original shares · ' + number(n) + ' inputs', columns, rows, (r, c) => items[r][c])}
      <p class="small">A zero can still have a nonzero upper limit. Run a separate balanced panel to test missing cases. Changing the number of simulated profiles cannot narrow these ranges.</p></details>`;
  }
  function refreshPlan() {
    included();
    const box = $('#distribution');
    const status = $('#status');
    const exports = $$('.plan-output button');
    if (isLocal()) {
      const g = localGroup(state.current);
      $('[data-act="respond"]').disabled = !g.label.trim();
      for (const btn of $$('[data-act="save-counts"],[data-act="clear-counts"]'))
        btn.disabled = !Tally.summarize(g.cells).denominator;
    }
    let p;
    try {
      p = makePlan();
    } catch (e) {
      exports.forEach((b) => (b.disabled = true));
      box.hidden = true;
      status.innerHTML = `<p class="validation">${esc(e.message)}</p>`;
      return;
    }
    box.hidden = false;
    exports.forEach((b) => (b.disabled = false));
    const { entries, kind } = p.source;
    status.innerHTML = `<div class="stat"><strong>${number(p.trials)}</strong><span>pairs &nbsp; / &nbsp; ${number(p.trials * 2)} plays</span></div>
      <p class="small">${number(p.size)} simulated profile IDs · ${number(p.counts.filter((x) => x > 0).length)} occupied cells</p>
      ${pulse(p)}
      ${p.omitted ? `<p class="validation">${p.omitted} positive-weight cells received no profile in this panel.</p>` : ''}`;
    const rows = state.source === 'deck' || state.source === 'custom';
    const ids = rows ? [...new Set(entries.filter((e) => e.weight).map((e) => e.card))] : [];
    const totals = ids.map((id) => entries.reduce((v, e, i) => v + (e.card === id ? p.counts[i] : 0), 0));
    const detail = ids
      .map((id) => {
        const title = CARDS[id - 1]?.title || 'Survey';
        const mask = entries.map((e, i) => (e.card === id ? i : -1)).filter((i) => i >= 0);
        return `<details ${ids.length === 1 ? 'open' : ''}><summary>${esc(title)} · case counts</summary><div class="dist">${mask.map((i) => `<div class="list-row line"><span>${esc(entries[i].label)}</span><b>${number(p.counts[i])}</b></div>`).join('')}</div></details>`;
      })
      .join('');
    box.innerHTML = `<div class="eyebrow">Allocated profiles</div><h3>${esc(p.source.title)}</h3><p class="small">${esc(p.source.note)}</p>
    ${
      rows
        ? bars(
            ids.map((id) => CARDS[id - 1].title),
            totals,
            p.size
          ) + detail
        : bars(
            entries.map((e) => e.label),
            p.counts,
            p.size
          )
    }
    <p class="small">Largest cell gap from the ${p.bootstrap ? 'resampled' : 'requested'} shares &nbsp; <b>${(100 * p.maxGap).toFixed(2)} pp</b>. This is allocation error in percentage points. It says nothing about the accuracy of the source.</p>
    ${uncertainty(p)}`;
  }
  function wirePlan() {
    const c = state.current;
    $('#mode').onchange = (e) => {
      location.hash = 'plan/' + c.slug + '/' + e.target.value;
    };
    if ($('#player'))
      $('#player').onchange = (e) => {
        location.hash = 'plan/' + e.target.value + '/' + state.source;
      };
    if ($('#question'))
      $('#question').onchange = (e) => {
        location.hash = 'plan/' + c.slug + '/poll/' + e.target.value;
      };
    for (const field of ['titleId', 'pairKey'])
      if ($('#' + field))
        $('#' + field).onchange = (e) => {
          state[field] = field === 'titleId' ? Number(e.target.value) : e.target.value;
          $('#inputSource').innerHTML = titleForm();
          wirePlan();
          refreshPlan();
          $('#' + field).focus({ preventScroll: true });
        };
    if ($('#threshold'))
      $('#threshold').onchange = (e) => {
        state.cut = Number(e.target.value);
        $('#inputSource').innerHTML = scoreTable(c);
        wirePlan();
        refreshPlan();
        $('#threshold').focus({ preventScroll: true });
      };
    $('#allocation').onchange = (e) => {
      state.allocation = e.target.value;
      refreshPlan();
    };
    $('#context').oninput = (e) => {
      if (isLocal()) localGroup(c).label = e.target.value;
      else state.context = e.target.value;
      refreshPlan();
    };
    for (const id of ['size', 'seed', 'repeats'])
      $('#' + id).oninput = (e) => {
        state[id] = e.target.value === '' ? null : e.target.valueAsNumber;
        refreshPlan();
      };
    $$('[data-cell]').forEach((input) => {
      input.oninput = () => {
        state.tables.get(c.id)[+input.dataset.cell] = input.value === '' ? null : input.valueAsNumber;
        refreshPlan();
      };
    });
  }
  function fillCounts(data) {
    state.tables.set(state.current.id, data);
    $$('[data-cell]').forEach((el, i) => (el.value = data[i]));
    refreshPlan();
  }
  function download(type) {
    const p = makePlan();
    const isJSON = type === 'json';
    const content = isJSON ? Panel.json(p, CARDS) : Panel.csv(p);
    save(content, isJSON, `gauntlet-${p.source.mode}-${p.seed}.${type}`);
  }
  function save(content, isJSON, name) {
    const blob = new Blob([content], { type: isJSON ? 'application/json' : 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  const refs = {
    'ton.0':
      'https://www.gamefulbits.com/wp-content/uploads/2019/08/2019-Player-Characteristics-and-Video-Game-Preferences.pdf',
    'ton.1':
      'https://www.gamefulbits.com/wp-content/uploads/2019/06/2019-A-Trait-Model-and-Scale-of-Game-Playing-Preferences.pdf',
    'codebook.0':
      'https://www.gamefulbits.com/wp-content/uploads/2017/09/2017-A-Framework-and-Taxonomy-of-Videogame-Playing-Preferences.pdf',
    'challstudy.5': 'https://journals.sagepub.com/doi/10.1177/15554120241242332',
    'indie.0': 'https://playerexperienceinventory.org/instrument',
    'indie.2':
      'https://www.researchgate.net/publication/364959390_miniPXI_Development_and_Validation_of_an_Eleven-Item_Measure_of_the_Player_Experience_Inventory',
    'qw.2': 'https://quanticfoundry.com/gamer-motivation-model/',
    'otherstudy.3': 'https://www.sciencedirect.com/science/article/abs/pii/S0747563215002046',
    'rivalstudy.0': 'https://www.activision.com/cdn/research/CallofDuty_Matchmaking_Series_2.pdf',
    'otherstudy.0': 'https://nickyee.com/pubs/Yee%20-%20Motivations%20%28in%20press%29.pdf',
    'pax.0':
      'https://www.resetera.com/threads/how-do-you-think-the-majority-of-cod-players-want-to-play.774848/',
    'polrpg2.0': 'https://www.resetera.com/threads/which-rpg-elements-are-most-important-to-you.1335460/',
    'pac.3': 'https://www.resetera.com/threads/trend-camera-shake-do-you-want-it.454045/',
    'puzzlehints.0': 'https://www.sift.net/sites/default/files/publications/wauck_iui2017hints.pdf',
    'so3.2': 'https://www.mmi-basel.ch/extras/2017_Petralito.pdf',
  };
  const link = (key, text) => ext(refs[key], text);
  const measureName = {
    challenge: 'Challenge fit',
    mastery: 'Mastery',
    autonomy: 'Autonomy',
    curiosity: 'Curiosity',
    progress: 'Progress feedback',
    goals: 'Clear goals',
    appeal: 'Audiovisual appeal',
    control: 'Ease of control',
    immersion: 'Immersion',
    meaning: 'Meaning',
  };
  function experienceRows(pair = 0, t = 2) {
    const selected = EXPERIENCE.groups[pair];
    const [a, b] = selected.axes.map((k) => measureName[k]);
    const values = selected.rates.map((x) => x[t]);
    return `<div class="xp-figure" role="group" aria-label="Share reporting enjoyment at the chosen threshold">${values
      .map((v, i) => {
        const highA = i > 1,
          highB = i % 2 === 1;
        const lo = Math.round(v.lo * 1000) / 10,
          hi = Math.round(v.hi * 1000) / 10;
        return `<div class="xp-line">
        <div class="line"><span>${a} ${highA ? '≥' : '&lt;'} +2 · ${b.toLowerCase()} ${highB ? '≥' : '&lt;'} +2</span><b>${pct(v.share)}</b></div>
        <div class="xp-bar" aria-hidden="true"><i style="width:${v.share * 100}%"></i><span style="left:${100 * v.lo}%;width:${(v.hi - v.lo) * 100}%"></span></div>
        <div class="small line"><span>${v.k} of ${v.n} responses</span><span>Removal range ${lo}% to ${hi}%</span></div>
      </div>`;
      })
      .join('')}</div>
    <p class="small">The light line shows the lowest and highest possible share for that row after any 33 removals from the full table. The ranges are separate worst cases. They are not sampling intervals.</p>`;
  }
  function experienceStudy() {
    return `<section id="enjoyment"><h2>Feeling capable and wanting a challenge</h2>
      <p>Ask two questions after a hard fight. Did the difficulty suit you? Did you feel capable? In one set of game recollections, people could give a lower rating to the first experience and still give high marks to the second and to their enjoyment.</p>
      <p>We analyzed <b>1,551</b> complete item sets from the ${ext('https://itemresponsewarehouse.org/tables/fivpei_perrig_2023_pxi/', 'Item Response Warehouse')}. The original ${ext('https://doi.org/10.1145/3613904.3642270', 'Perrig et al. study')} screened out 33 responses and reported 1,518. We cannot identify those exclusions in this table. The chart uses all rows and tests the effect of any 33 exclusions if the published sample is a subset.</p>
      <p>Each measure averages three responses on a scale from −3 to +3. We split the two experiences at +2. Try changing the definition of high enjoyment below. Challenge fit describes whether difficulty felt right, regardless of which difficulty someone chose.</p>
      <div class="box xp-box">
      <div class="xp-pickers"><label class="field">Experiences<select id="xp-pair"><option value="0">Challenge fit and mastery</option><option value="1">Autonomy and curiosity</option></select></label>
      <label class="field">Enjoyment<select id="xp-target"><option value="1">At least +1</option><option value="2" selected>At least +2</option><option value="3">Maximum of +3</option></select></label></div>
      <div id="xp-result" aria-live="polite">${experienceRows()}</div></div>
      <p>At the +2 threshold, 265 of 284 with lower challenge fit but high mastery reported high enjoyment. That compares with 330 of 497 with lower ratings on both. The two ranges remain separate under any 33 removals. A lower score can still be positive.</p>
      <p>At the maximum, only 137 and 83 clear the bar in those same groups. Choose a meaningful threshold <em>before</em> seeing the results and always inspect the distribution. The questionnaire is a recollection of a game. No bot can supply those answers on someone’s behalf.</p>
      <details><summary>All ten experiences and the prediction check</summary>
        <p>The table shows the share with enjoyment at least +2 within each experience band. All ten rows reuse these same respondents.</p>
        ${table(
          'High enjoyment by experience score',
          ['Under +1', '+1 to <+2', '+2 or more'],
          Object.keys(measureName).map((k) => measureName[k]),
          (r, j) => {
            const v = EXPERIENCE.tables[Object.keys(measureName)[r]].upper[j];
            return v.k + ' / ' + v.n + ' · ' + pct(v.share);
          }
        )}
        <p>We predicted one held-out response at a time. Mean squared probability error was 0.1260 using the remaining overall rate, 0.1164 with challenge fit, and 0.1043 with fit and mastery. The equivalent errors with autonomy, then autonomy plus curiosity, were 0.1055 and 0.0955. We used three bands and gave the larger group a weight of 20. Smaller error is better. The removal ranges above do not apply to these forecasts.</p>
        <p>All answers came from one sitting. Shared enthusiasm or how a person uses a rating scale may explain part of these links. This check uses subjective reports as inputs and as the outcome. It cannot predict enjoyment from telemetry or prove that adding a feature will work. The five-game analysis uses a different outcome and loss scale.</p>
      </details>
      <p class="small">Source · Perrig, Scharowski, Brühlmann, von Felten &amp; Aeschbach (2024), ${ext('https://osf.io/8xuhr/', 'Independent Validation of the Player Experience Inventory')}, standardized by Item Response Warehouse, v85_0. ${ext('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}. New recoding, tables and analyses by Gigant Head. ${ext('https://playerexperienceinventory.org/instrument', 'Scale definitions')}.</p>
    </section>`;
  }
  function sessionRows(word = 'engagement', penalty = '0.05') {
    const current = SESSIONS.forecasts[word][penalty],
      s = SPARSE[word][penalty];
    const base = current.loss[2];
    const change = (i) => {
      const v = 100 * (1 - current.loss[i] / base);
      return Math.abs(v).toFixed(1) + '% ' + (v >= 0 ? 'less' : 'more') + ' error';
    };
    const d = SESSIONS.variation[word];
    const deltas = current.through;
    const rows = [
      'Group mean',
      'Report number',
      'Game log',
      'Log + first three',
      'Log + previous',
      'Log + updated history',
      'History + report number',
    ];
    const chosen = [2, 3, 4, 5];
    return `<p>Players selected <b>${word}</b> in <b>${d.total} of 747</b> reports. In ${d.mixed} of 40 sessions they selected it at least once and also left it out at least once. It changed status across ${d.transitions[1] + d.transitions[2]} of 707 adjacent report pairs.</p>
      <div class="check-bars" role="group" aria-label="Mean Brier loss. Shorter bars mean less error.">${chosen.map((i) => `<div><div><b>${rows[i]}</b><span>${loss(current.loss[i])} · ${i === 2 ? 'reference' : change(i)}</span></div><i aria-hidden="true"><b style="width:${(100 * current.loss[i]) / 0.3}%"></b></i></div>`).join('')}</div>
      <p>For ${word}, updating the history reduced error in ${deltas.counts[0]} sessions and increased it in ${deltas.counts[2]}. Each session counts equally. The bars show mean squared probability error on a scale from 0 to 0.30. A shorter bar means a better prediction.</p>
      <details><summary>All seven forecasts and a later test</summary>
        ${table('Held-out error · lower is better', ['By session', 'By report', 'Step 7+'], rows, (i, j) => loss([current.loss, current.rows, current.late.loss][j][i]))}
        <p>The first two columns use the same 627 reports. Giving each report equal weight favors longer sessions. The last uses 507 reports from step 7 onward, weighted by session, after three steps without access to any new answers in the fixed model.</p>
      </details>
      <h3>What if you only see three answers?</h3>
      <p>Keep the same game log. Reveal three answers at the start, space them apart or take the last three before step 8. Refit from step 8 and compare on identical reports. These are different targets from the chart above.</p>
      ${table('Three prompts · mean error by session', ['Step 8+', 'Step 11+'], ['Log only', '1 · 2 · 3', '1 · 4 · 7', '5 · 6 · 7', '1 only', '7 only', 'Updated history'], (i, j) => loss((j ? s.late : s).loss[i]))}
      <p>Spacing the questions instead of taking the first three helped in ${s.spacing.counts[0]} sessions and hurt in ${s.spacing.counts[2]}. We scored 467 reports from 40 sessions. Starting later leaves 348 from 36. This follow-up hides answers after collection. Everybody still experienced the original prompts.</p>`;
  }
  function sessionStudy() {
    const ratings = SPARSE.enjoyment['0.05'];
    return `<section id="sessions"><h2>What can the game log tell us?</h2>
      <p>In ${ext('https://arxiv.org/abs/2507.03391', 'Volden and colleagues’ COLTAG playtest')}, 40 people played one unfamiliar puzzle game. They could report two feelings at once. In 97 of 747 reports, players chose both confusion and engagement. In 28, they chose frustration and engagement.</p>
      <p>We hid one complete session from training at a time. At each prompt we tried to recognize what the player would report about the stretch just played. We used the report number and five counts from the game, then added different amounts of the player’s earlier feedback. No portrait or bot made a prediction.</p>
      <div class="xp-study">
        <div class="xp-pickers"><label class="field">Report to predict<select id="report-word"><option value="engagement">Engagement</option><option value="confusion">Confusion</option><option value="frustration">Frustration</option></select></label>
          <label class="field">Model penalty<select id="report-penalty"><option value="0.05">0.05 · primary</option><option value="0.01">0.01 · lighter</option><option value="0.2">0.20 · stronger</option></select></label></div>
        <div id="report-results" aria-live="polite">${sessionRows()}</div>
      </div>
      <h3>Enjoying the whole game is a different question.</h3>
      <p>Thirty-two end ratings survived a logging problem. The final enjoyment item ranges from −3 to +3. We predicted it from activity through report 7 or from the proportions of three emotions in three earlier answers. All forecasts below use the primary penalty.</p>
      ${table('Final enjoyment · 32 held-out ratings', ['Absolute error', 'Squared error'], ['Mean alone', 'Early activity', '1 · 2 · 3', '1 · 4 · 7', '5 · 6 · 7'], (i, j) => loss((j ? ratings.mse : ratings.mae)[i]))}
      <p>The first three answers helped most here. Even then, the average miss was more than one point. Three spaced answers worked better for recognizing later engagement. The best time to ask could depend on what you want to learn.</p>
      <p><b>Design implication</b> · Keep a player’s goal distinct from their changing state. A solver can be confused and delighted by the same clue. Ask whether they want more time, a hint or a different puzzle before treating confusion as a problem.</p>
      <details><summary>What went into these forecasts?</summary>
      <p>The game log counts presses, successful and failed interactions, and successful and failed plans between the previous submission and the next survey opening. We exclude events tied with either boundary. The paper describes minute intervals. The logs show a median 30 seconds of play between prompts. We use report numbers.</p>
      <p>Each model trains on the other sessions with equal weight per session. We fit a linear probability model with a penalty on large weights after standardizing the predictors. We cap probabilities at zero and one. “First three” uses a fixed fraction. “Previous” uses one answer. “Updated history” uses the previous answer and the fraction of past reports with that word.</p>
      <p>Reports are related, game state is only partly visible and frequent interruption may change what people say. The study measured one game. The eight missing end ratings were never filled in. An agent cannot replace human answers with its own guesses and inherit this performance.</p></details>
      <p class="small">Thomas Volden · ${ext('https://zenodo.org/records/17723526', 'COLTAG data v1')} · ${ext('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}. New summaries, event windows and forecasts by Gigant Head. See session-plan.md and sparse-plan.md in the source edition.</p></section>`;
  }
  function research() {
    updateTitle('Research');
    const library = [
      [
        'challstudy.5',
        '28 dimensions of play',
        'A qualitative synthesis supports considering several motives for the same action.',
      ],
      [
        'otherstudy.0',
        'Motivations of play in online games',
        'Achievement, social connection and immersion can coexist in a player.',
      ],
      [
        'otherstudy.3',
        'The Trojan Player Typology',
        'The authors compared survey motivations with behavior. This is a model of the kind of validation the cards still need.',
      ],
      [
        'qw.2',
        'Quantic Foundry · gamer motivation model',
        'A useful comparison for the range of interests. The deck uses no proprietary population weights.',
      ],
      [
        'codebook.0',
        'Playing preferences · 2017 taxonomy',
        'Use Table 1 for the numbered design-element components.',
      ],
      [
        'ton.1',
        'A trait model and scale of game playing preferences',
        'A player’s challenge orientation is distinct from a liking for action elements.',
      ],
      [
        'ton.0',
        'Player characteristics and video game preferences',
        'Table 4 explains why progression is available only for the first dataset.',
      ],
      [
        'indie.0',
        'Player Experience Inventory',
        'Separate what the controls or feedback did from the experience the player reports.',
      ],
      [
        'indie.2',
        'miniPXI',
        'A brief player experience instrument. The character questions here are original conversation prompts.',
      ],
      [
        'rivalstudy.0',
        'Call of Duty · skill in matchmaking',
        'An example of measuring changes in actual play across skill levels. Returning to play and liking a change are separate outcomes.',
      ],
    ];
    main.innerHTML =
      head(
        'Research notes',
        'Reading the evidence',
        'A character is a proposal for how to test a game. Let people disagree with it. Change the brief when they do.'
      ) +
      `
      <div class="notes">
      <aside class="contents"><h3>In this guide</h3>${[
        ['start', 'What a card means'],
        ['six', 'The first six'],
        ['titles', 'Five games'],
        ['enjoyment', 'Enjoyment'],
        ['sessions', 'During play'],
        ['surveys', 'Two surveys'],
        ['votes', 'Community polls'],
        ['fork', 'A Souls example'],
        ['local', 'Your audience'],
        ['credits', 'Credits & sources'],
      ]
        .map(([id, s]) => `<a href="#research/${id}">${s}</a>`)
        .join('')}</aside>
      <article class="prose">
      <section id="start"><h2>One player, several reasons</h2>
      <p>Kip and Ruckus both jump at a wall. Kip wants to shave three seconds off a delivery. Ruckus wants to see if a teapot can fly. Change the wall and either player may be disappointed for a different reason.</p>
      <p>Use a card for one session and one decision. Let a player switch priorities with a friend, a different goal or another hour of experience. Set skill, input method, familiarity and access needs separately. Rotate duties such as checking maps, story, responsiveness or the opening minutes across cards.</p>
      <p>These are 24 invented characters with original lines. The 72 play styles and their adjustable settings are proposals. The evidence tab on each card links to specific readings, including dissent. A poll or a survey score cannot tell us who belongs to a card.</p></section>
      <section id="six"><h2>What changed after reading players</h2>
      <p>Each link opens the underlying community notes, poll wording and counterexamples.</p>
      ${[
        'Time a declared category. Log the time spent finding and rehearsing a shortcut as well as the final record.',
        'Keep an always-hardest option. Look for learning, an interesting world and the choice to ask for help. In one Spirit Ashes poll, 476 of 2,724 reported using them only when struggling.',
        'Distinguish permanent power, extra build options and learning. In one 675-vote poll, 249 required carry-over progression and another 261 preferred it.',
        'Test a linear award, a branch and equipment separately. Among 197 responses on skill trees, 128 loved them, 52 were indifferent and 17 strongly disliked them. In a different Final Fantasy poll with six systems to choose from, only 3 of 94 picked trees. Different people answered different questions. Neither result tells us how to divide the three paths.',
        'Change order timing, information and camera separately. In one small Humankind poll 31 of 42 chose sequential turns. Both choices were turn formats. Separately, a space-strategy site reported 67 for turn-based, 19 for real time and 11 with no preference.',
        'Keep both simple and technical play. Test movement pace separately from impact visibility. In one action RPG experiment the two middle amounts of feedback beat both extremes. In a Black Ops 6 poll, 499 of 802 planned to start with the campaign.',
      ]
        .map(
          (s, i) => `<p><a href="#card/${CARDS[i].slug}/evidence">${CARDS[i].title}</a> &nbsp;${esc(s)}</p>`
        )
        .join('')}</section>
      ${titleFindings()}
      ${experienceStudy()}
      ${sessionStudy()}
      <section id="surveys"><h2>Keep the combinations people reported</h2>
      <p>We analyzed two public files from ${ext('https://osf.io/au863/', 'Tondello and colleagues')}. The 2017 file has 188 respondents and the 2018 file has 332. The surveys used different instruments. We analyzed them separately and kept only summaries. Both were volunteer samples.</p>
      <p>In 2018, 180 people scored at least 75 out of 100 on action elements. Of these, 97 met the same threshold for strategic management and 78 for challenge. <b>41 met both.</b> A separate 46 scored in the middle challenge band and high on strategy. Neither result defines the Call of Duty audience.</p>
      <p>In 2017, 149 people scored high on RPG elements. Of these, 56 scored high on both progression and virtual goods. Combining the two margins independently would predict about 46. The scale combines different forms of growth. It cannot identify a preferred upgrade path.</p>
      <p>Choose a row to explore its full table. These are related groups selected on an interest. The same survey respondent may appear in many rows. Never add these groups together.</p>
      <div class="table-wrap"><table class="survey-index"><thead><tr><th>Card</th><th>Anchor ≥75</th><th>People</th><th>Both high</th></tr></thead><tbody>${CARDS.map(
        (c, i) => {
          const s = SURVEY.sets[i],
            g = s[75];
          return `<tr><th scope="row"><a href="#plan/${c.slug}/survey">${no(c.id)} ${esc(c.title)}</a></th><td>${esc(s.axes[0])}</td><td>${g.n}/${s.base}</td><td title="${esc(s.axes.slice(1).join(' & '))}">${g.cells[8]}</td></tr>
        <tr class="sub"><td colspan="4">${s.year} · High on both ${esc(s.axes[1].toLowerCase().replace('rpg', 'RPG'))} and ${esc(s.axes[2].toLowerCase().replace('rpg', 'RPG'))}</td></tr>`;
        }
      ).join('')}</tbody></table></div>
      <h3>Would an older mix transfer?</h3>
      <p>For three sets of shared concepts we used 2017 to approximate 2018. The joint model keeps nine combinations. The product model treats the two preferences as independent. Smaller distances are closer to the later sample.</p>
      ${table(
        'Total variation from the later sample',
        ['2017 joint', '2017 product'],
        SURVEY.transfer.map((t) => CARDS[t.card - 1].title),
        (i, j) => pct(SURVEY.transfer[i][j ? 'product' : 'joint'])
      )}
      <p>Keeping the earlier joint mix helped once and hurt twice. None of the gaps between methods exceeded two percentage points. Recruitment, wording and scale changes can all matter. These results give little reason to carry an old audience estimate into a new game unchanged.</p>
      <details><summary>How these numbers were calculated</summary><p>2017 means from 1 to 5 were mapped to 0 to 100 with 25 × (mean − 1). We used published 2018 scores as given. The anchor cutoffs of 65, 75 and 85 are design choices. The two other scores fall into below 50, 50 to below 75 or 75 and above. Lower scores do not necessarily mean dislike.</p>
      <p>For two probability tables, total variation is half the sum of their absolute cell differences. The nominal Wilson interval shown in the planner covers one cell under an independent sampling model. It does not resolve coverage bias, threshold choices, multiple comparisons or uncertainty about how scores translate to actions.</p></details></section>
      <section id="votes"><h2>Listen for disagreements</h2>
      <p>We searched English-language player discussions, official forums, developer accounts and studies. We deliberately looked for objections to each idea. The evidence tabs link to 118 distinct readings, plus 42 poll snapshots across the deck. Two cards share one reading. Some sites exposed only indexed text. No usernames, post text or voter records are bundled.</p>
      <p>Only mutually allocated vote totals that reconcile with the displayed total enter a poll replay. The original prompts can be playful or leading. One response might reflect more than one motive. We preserve every option and use counts before rounding. These are opt-in snapshots, with no weighting for geography, platform, forum activity or a game’s overall audience.</p>
      <p>We left out a ${link('pax.0', 'Call of Duty poll')} asking readers what they thought other people wanted. We also left out ${link('polrpg2.0', 'a multiple-choice RPG poll')} with 967 selections by 398 voters. Turning those selections into exclusive players would erase overlap.</p></section>
      <section id="fork"><h2>One decision, two preferences</h2>
      <p>In one Souls poll, 526 people selected one description. Two options described level-one feats people thought they could manage. The remaining four paired a usual approach to help with use of a popular optimized build. Keep the original six answers intact, or be explicit about the subset.</p>
      ${table(
        'Four usual-play answers · 492 voters',
        ['Popular build', 'Other build', 'Total'],
        ['Solo', 'Use help', 'Total'],
        (r, j) =>
          [
            [33, 169, 202],
            [59, 231, 290],
            [92, 400, 492],
          ][r][j]
      )}
      <p>Here, “help” combines multiple kinds of assistance. Among these 492 answers, 231 pair help with an off-meta build. A controller that always pairs help with optimization would miss that combination entirely.</p>
      <p>A 1,000-profile replay of all six options assigns 17 and 48 to the ability claims. It assigns 63, 321, 112 and 439 to the four play answers in row order. These are synthetic allocations of 526 votes. The extra profiles don’t add evidence.</p>
      <div class="actions">${href('plan/duelist/poll/2', 'Replay this poll', 'arrow', 'main-action') + href('card/duelist/evidence', 'Read the debate')}</div>
      <p>To turn this into a real pilot, measure when people call an ally, whether one was available and what help meant to them. A fixed rule like “summon on the third failure” is an experiment to test. The poll did not supply a retry threshold.</p>
      </section>
      <section id="local"><h2>Calibrate for one game</h2>
      <p>Each card has a two-question version with the character hidden. Agree on the audience and one decision. Use each person once. The browser keeps totals until you reload. Choose <b>Save counts</b> for the full table including alternatives. A roster uses only pairs of listed answers. These questions are original prompts and have not been validated as a scale.</p>
      <div class="actions">${href('plan/outfitter/ask', 'Try the RPG questions', 'arrow') + href('plan/speedrunner/shift', 'One timed attempt left')}</div>
      <ol><li>Write down the audience, build, platform, prior experience, time budget and one question before testing. State whose experience might be missing.</li>
      <li>Ask a player privately why they want to play today. Let them choose a main motive in their own words, including an unlisted one. Record secondary motives separately.</li>
      <li>Present concrete actions without portraits or character names. Randomize their order. Ask which they would try first and what would change their mind. Track other, uncertain and skipped answers.</li>
      <li>Enter counts only for a shared group and one decision. Assign each eligible respondent once to a primary approach and a setting. If the setting is unknown, leave it unestimated and test coverage separately.</li>
      <li>Keep a holdout group of distinct people. Match starts across versions, counterbalance order, and record preference for A, B, neither, equal or unsure. Report who declined or stopped. Compare per-person enjoyment and the reason with behavior.</li>
      <li>Check whether the cards predict held-out choices better than simple alternatives. Look at rare groups and mistakes. Retire a rule if it keeps failing. A thousand generated profiles cannot shrink the uncertainty of a small human sample.</li></ol>
      <p>${href('plan/outfitter/custom', 'Enter local counts', 'arrow', 'main-action')}</p></section>
      <section id="credits"><h2>Credits &amp; sources</h2><p>Published by Gigant Head. Original fictional characters and scenarios. Portraits made with image generation. A linked reference indicates the source of an observation and implies no endorsement. All third-party names belong to their respective owners.</p>
      <ul class="citations">${library.map(([id, t, note]) => `<li>${link(id, t)}<p>${esc(note)}</p></li>`).join('')}</ul>
      <h3>Open materials</h3>
      <p>Original guide, code and illustrations under Apache 2.0. The studio identity remains with Gigant Head. Space Grotesk Bold and Inter Regular are used under the SIL Open Font License. Sources, games and their assets keep their own terms.</p>
      <div id="licenses"></div>
      <p class="small">This file makes no automatic requests. Following an external reference opens its own website. Counts are held in memory until the page is closed or refreshed. Exports are saved by your browser.</p></section>
      </article></div>`;
    const drawExperience = () => {
      $('#xp-result').innerHTML = experienceRows(+$('#xp-pair').value, +$('#xp-target').value);
    };
    $('#xp-pair').onchange = drawExperience;
    $('#xp-target').onchange = drawExperience;
    const drawReports = () => {
      $('#report-results').innerHTML = sessionRows($('#report-word').value, $('#report-penalty').value);
    };
    $('#report-word').onchange = drawReports;
    $('#report-penalty').onchange = drawReports;
    const licenses = $('#licenses');
    if (window.NOTICES) {
      for (const [title, notice] of Object.entries(window.NOTICES)) {
        licenses.insertAdjacentHTML(
          'beforeend',
          `<details><summary>${esc(title)}</summary><pre>${esc(notice)}</pre></details>`
        );
      }
    } else
      licenses.innerHTML =
        '<p><a href="../../LICENSE">Apache 2.0</a> · <a href="fonts/space-grotesk-OFL.txt">Space Grotesk</a> · <a href="fonts/inter-OFL.txt">Inter</a></p>';
  }

  main.addEventListener('click', (e) => {
    const filter = e.target.closest('[data-filter]');
    if (filter) {
      state.area = filter.dataset.filter;
      search();
    }
    const tile = e.target.closest('[data-id]');
    if (tile) state.fromGallery = true;
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const c = state.current;
    switch (b.dataset.act) {
      case 'draw': {
        const deck = currentPage === 'cards' && state.playlist.length ? state.playlist : CARDS;
        const pool = deck.length > 1 ? deck.filter((x) => x !== state.lastCard) : deck;
        const picked = pool[Math.floor(Math.random() * pool.length)];
        location.hash = 'card/' + picked.slug;
        break;
      }
      case 'flip':
        state.face = 1 - state.face;
        $('#face').innerHTML = state.face ? back(c) : front(c);
        b.innerHTML = icon('flip') + (state.face ? 'Show front' : 'Flip card');
        break;
      case 'print':
        printCard = c;
        preparePrint();
        window.print();
        break;
      case 'clear':
        state.area = 'All';
        state.q = '';
        $('#query').value = '';
        search();
        $('#query').focus();
        break;
      case 'respond':
        askModal(c);
        break;
      case 'save-counts':
        save(
          JSON.stringify(localReport(c), null, 2),
          true,
          'gauntlet-counts-' + state.source + '-' + c.slug + '.json'
        );
        break;
      case 'clear-counts':
        if (
          window.confirm(
            'Clear every submitted choice for this card? Save counts first if you want to keep them.'
          )
        ) {
          studyGroups.delete(localKey(c));
          planner(c, state.source);
          $('#context').focus();
        }
        break;
      case 'zero':
        fillCounts(Array(9).fill(0));
        $('#pasteState').textContent = '';
        break;
      case 'paste':
        try {
          fillCounts(Panel.parseMatrix($('#paste').value));
          $('#pasteState').textContent = 'All nine counts applied to ' + c.title + '.';
        } catch (err) {
          $('#pasteState').textContent = err.message;
        }
        break;
      case 'csv':
      case 'json':
        download(b.dataset.act);
        break;
    }
  });
  window.addEventListener('keydown', (e) => {
    if (
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.shiftKey ||
      e.defaultPrevented ||
      e.target.closest('textarea,input,select,[contenteditable]')
    )
      return;
    if (currentPage === 'card') {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        $('#go-' + (e.key === 'ArrowLeft' ? 'left' : 'right')).click();
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        location.hash = 'cards';
      }
      if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        $('[data-act="flip"]').click();
      }
    }
  });
  function preparePrint() {
    $('#print').innerHTML =
      currentPage === 'card' ? `<div class="print-row">${front(printCard) + back(printCard)}</div>` : '';
    document.body.classList.toggle('card-print', currentPage === 'card');
  }
  window.addEventListener('beforeprint', preparePrint);
  window.addEventListener('afterprint', () => {
    $('#print').replaceChildren();
    document.body.classList.remove('card-print');
  });
  function route(initial = false) {
    $('dialog.question-window[open]')?.close();
    const [p, id, sub, t] = location.hash.slice(1).split('/');
    const old = currentPage;
    currentPage = ['card', 'plan', 'compare', 'research'].includes(p) ? p : 'cards';
    const card = find(id);
    if (currentPage === 'card' && !card) currentPage = 'cards';
    let scroll = true;
    const preserve = old === currentPage && !initial;
    const focus = document.activeElement?.id;
    if (currentPage === 'card') {
      if (preserve && card === state.current) scroll = false;
      cardPage(card, sub);
    } else if (currentPage === 'compare') {
      const a = card || state.left;
      const b = find(sub) || state.right;
      comparePage(a, b === a ? CARDS[a.other - 1] : b);
      scroll = !preserve;
    } else if (currentPage === 'plan') {
      planner(
        card || (id && id !== 'audience' ? CARDS[0] : state.current),
        sub || (id ? 'coverage' : state.source),
        t === undefined ? 0 : Number(t)
      );
      scroll = !preserve;
    } else if (currentPage === 'research') {
      research();
    } else {
      gallery();
      if (old === 'card' && state.lastCard) {
        const last = main.querySelector(`[data-id="${state.lastCard.id}"]`);
        if (last) {
          last.focus({ preventScroll: true });
          last.scrollIntoView({ block: 'nearest' });
          scroll = false;
        }
      }
    }
    if (scroll) {
      if (!initial) main.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    } else if (currentPage === 'card') {
      $('.tabs a[aria-current]')?.focus({ preventScroll: true });
    } else if (currentPage === 'plan' && focus && ['player', 'mode', 'question'].includes(focus))
      document.getElementById(focus)?.focus({ preventScroll: true });
    if (
      currentPage === 'research' &&
      id &&
      [
        'start',
        'six',
        'titles',
        'enjoyment',
        'sessions',
        'surveys',
        'votes',
        'fork',
        'local',
        'credits',
      ].includes(id)
    )
      document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.addEventListener('hashchange', () => route());
  route(true);
})();
