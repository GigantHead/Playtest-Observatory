/* Typeset the field guide. The interactive reader is separate. */
(() => {
  const { no, esc, number, pct, portrait, signature, front, group, icon } = View;
  const id = (c) => 'player-' + no(c.id);
  const item = (href, txt) => `<a href="#${href}">${txt}</a>`;
  const link = (href, txt) => `<a href="${esc(href)}">${esc(txt)}</a>`;
  const endnotes = (c) => 'evidence-' + Math.ceil(c.id / 4);
  const studio = `<div class="brand">${signature()}</div>`;
  const toc = item('cover', 'Card index');
  const title = 'The Gauntlet';
  const upper = (n, section) =>
    `<div class="run-line">${studio}<div><span>${section}</span><i></i>${n === 1 ? 'Volume 01' : toc}</div></div>`;
  const lower = (n, extra) =>
    `<div class="run-line end-line"><div><b>The Gauntlet</b><i></i>Player field guide</div><div>${extra}<i></i><b>${no(n)}</b></div></div>`;
  const page = (n, key, section, body, foot = 'First edition') =>
    `<section class="leaf" id="${key}">${upper(n, section)}<div class="print-body">${body}</div>${lower(n, foot)}</section>`;
  const label = (t) => `<div class="print-label">${t}</div>`;
  function cover() {
    return page(
      1,
      'cover',
      'An illustrated field guide',
      `<div class="front-cover">
      <div class="cover-copy">
      ${label('Player cards')}
      <h1>The<br>Gauntlet</h1>
      <p class="lede">What makes someone try again?</p>
      <p>Twenty-four fictional players. Seventy-two ways to play. A question for every person who picks up the controls.</p>
      <div class="directory">
        ${item('start', 'Use the deck')}${item('evidence-1', 'Community notes')}${item('overlap', 'Paired interests')}${item('titles', 'Five games')}${item('enjoyment', 'Enjoyment')}${item('session', 'During play')}${item('schedule', 'Three check-ins')}${item('mix', 'A thousand profiles')}${item('decision', 'An RPG decision')}${item('methods', 'Further reading')}
      </div>
      <p class="small">Choose a portrait to open a card.</p>
      </div>
      <div class="contact">${CARDS.map((c) => item(id(c), `${portrait(c, '')}<span><b>${no(c.id)}</b> ${esc(c.title)}</span>`)).join('')}</div>
      </div>`,
      'December 2026'
    );
  }
  function intro() {
    return page(
      2,
      'start',
      'Using the cards',
      `<div class="intro-print">
      <div class="top-copy">${label('A five-minute exercise')}<h1>Two players jump at a wall.</h1></div>
      <div class="split scene">
      ${[CARDS[0], CARDS[19]]
        .map(
          (
            c,
            i
          ) => `<article>${portrait(c, '')}<div>${label(item(id(c), c.name + ' · ' + c.title))}<h2>${i ? 'The teapot might fly.' : 'The exit is closer.'}</h2>
      <p>${i ? 'Ruckus wants to see what the room will do. If the wall stops interacting with loose objects, a joke disappears.' : 'Kip wants a faster line. If the change removes a reliable shortcut, every clean run gets slower.'}</p></div></article>`
        )
        .join('')}
      </div>
      <p class="big-thought">The input looks identical. Keeping the shortcut and keeping the joke are two different design decisions.</p>
      <div class="three">
      <section>${label('01 / Choose')}<h2>Pick a motive.</h2><p>Name the audience and the decision first. Start with one card and one route through the test. Add a second card when the same behavior has another plausible explanation.</p></section>
      <section>${label('02 / Vary')}<h2>Try the alternatives.</h2><p>Cross the three approaches with the three settings on each card. Hold player skill, experience and starting conditions fixed. Change one game feature at a time.</p></section>
      <section>${label('03 / Check')}<h2>Ask what mattered.</h2><p>Record exits, failures and missing opportunities. Compare the results to what players report. Keep disagreement visible, especially when the more successful version feels worse.</p></section>
      </div>
      <div class="end-note">The portraits, voices and behavior settings are invented. The research notes link to the evidence. No card supplies a population share or a score for human enjoyment.</div></div>`,
      item('player-01', 'Begin with Kip')
    );
  }
  function profile(c) {
    const data = `<div class="print-spread">
      <div class="card-side">${front(c)}</div>
      <article class="recipe">
        <div class="intro-note">${label(esc(c.name) + ' · ' + esc(c.kind))}<p>${esc(c.bio)}</p></div>
        <div class="three-ways">
        ${c.ways.map(([k, v], j) => `<div class="way"><span>${String.fromCharCode(65 + j)}</span><p><b>${esc(k)}.</b> ${esc(v)}</p></div>`).join('')}
        </div>
        <div class="parameter"><b>${esc(c.knob[0])}</b><p>${c.knob.slice(1).map(esc).join(' &nbsp; / &nbsp; ')}</p></div>
        <div class="do-it">
        <p><b>Compare.</b> ${esc(c.compare)}</p>
        <p><b>Record.</b> ${esc(c.measure)}</p>
        <p><b>Stop.</b> ${esc(c.stop)}</p>
        </div>
        <div class="voice-test">${label('Ask a player')}<p>${esc(c.ask)}</p></div>
      </article></div>`;
    return page(
      c.id + 2,
      id(c),
      'Card ' + no(c.id) + ' of 24',
      data,
      item(endnotes(c), 'Evidence') +
        ' &nbsp; / &nbsp; ' +
        item(id(CARDS[c.other - 1]), 'Compare with ' + esc(CARDS[c.other - 1].name))
    );
  }
  function evidence(index) {
    const cards = CARDS.slice(4 * (index - 1), 4 * index);
    const first = cards[0].id;
    return page(
      index + 26,
      'evidence-' + index,
      'Community notes · ' + no(first) + ' to ' + no(first + 3),
      `<div class="evidence-print">
      <div class="top-copy"><h1>What players said</h1><p>Each note combines several readings. Follow the links for the original context. Each poll shows its most selected answer. Voters opted in.</p></div>
      <div class="records">${cards
        .map((c) => {
          const p = group(c)[{ 2: 2, 5: 1, 6: 1, 24: 1 }[c.id] || 0];
          const high = p.counts.indexOf(Math.max(...p.counts));
          return `<article class="evidence-row">
          <div class="rec-left">${item(id(c), portrait(c, '') + '<b>' + no(c.id) + ' &nbsp; ' + esc(c.title) + '</b>')}</div>
          <div class="rec-middle"><p>${esc(c.reading)}</p><div class="refs">
          ${c.evidence.map((e, i) => link(e.url, `[${i + 1}${e.access === 'index' ? '*' : ''}]`)).join(' &nbsp; ')}
          </div></div>
          <div class="rec-right"><b>${link(p.url, p.title)}</b>
          <p>${esc(p.community)}${p.access === 'index' ? '*' : ''} · ${esc(p.year)}<br><strong>${esc(p.labels[high])}</strong> · ${number(p.counts[high])} of ${number(p.n)}</p>
          <p>${esc(c.limit)}</p></div>
          </article>`;
        })
        .join('')}</div>
      <p class="index-note">Numbered links open readings for that row. An asterisk marks indexed text. The offline guide includes individual notes, vote splits and alternate polls.</p></div>`,
      item('methods', 'Reading the sources')
    );
  }
  function overlap() {
    const entry = SURVEY.sets[5][75];
    const names = ['Under 50', '50 to &lt;75', '75 to 100'];
    const osf = link('https://osf.io/au863/', 'Tondello et al. · public files');
    return page(
      33,
      'overlap',
      'Human survey evidence',
      `<div class="results-print">
      <div class="top-copy">${label('An action player can be a planner')}<h1>Keep the combinations.</h1></div>
      <div class="split outcome">
        <div>
        <h2>What one group reported</h2>
        <p>Of 332 respondents in a 2018 survey, 180 scored at least 75 out of 100 on action elements. We looked at two more scores from those same people.</p>
        <p><b>97</b> scored high on strategy. <b>78</b> scored high on challenge. Only <b>41</b> were high on both. Another <b>46</b> paired a middle challenge score with high strategy.</p>
        <p>This is a broad action-interest sample. No one here was recruited as Fuse. We cannot infer how many Call of Duty players like to rush.</p></div>
        <div class="count-grid"><div>${label('2018 · 180 respondents')}<h3>Challenge by strategic management</h3></div>
          <table><thead><tr><th>Challenge</th>${names.map((t) => '<th>' + t + '</th>').join('')}<th>All</th></tr></thead>
          <tbody>${names.map((row, i) => `<tr><th>${row}</th>${names.map((_, j) => `<td class="${j === 2 && i > 0 ? 'high' : ''}">${entry.cells[i * 3 + j]}</td>`).join('')}<td>${entry.rows[i]}</td></tr>`).join('')}
          <tr><th>All</th>${entry.cols.map((n) => '<td>' + n + '</td>').join('')}<td>${entry.n}</td></tr></tbody></table>
          <p class="small">Strategy increases from left to right. Each cell counts people. A score below a cutoff need not mean dislike.</p>
        </div>
      </div>
      <div class="split followup">
      <div><h2>Two different RPG questions</h2><p>In 2017, 56 of 149 people with high interest in RPG elements also scored high on progression and virtual goods. Multiplying their two group shares would predict about 46.</p>
      <p>A separate ${link(group(CARDS[3])[0].url, 'skill-tree poll')} found 128 enthusiastic, 52 indifferent and 17 strongly opposed. Neither source tells us the split among linear, tree and gear progression.</p></div>
      <div><h2>Can an old mix travel?</h2>
      <p>We tried predicting three 2018 tables with 2017 data. Keeping the old combinations beat multiplying the old margins once and did worse twice.</p>
      <p>Even the closer predictions missed by 16 to 28 percentage points in total variation. Different questions and volunteer samples complicate transfer. Collect local counts when the choice matters.</p></div>
      </div>
      <div class="end-note">The 75 cutoff is a design choice. The offline guide includes 65 and 85, score quartiles and a sensitivity check for every card. &nbsp; ${osf}</div>
    </div>`,
      item('titles', 'The five-game study')
    );
  }
  function predictions() {
    const check = TITLES.checks[0];
    return page(
      34,
      'titles',
      'Predicting a preference',
      `<div class="results-print">
      <div class="top-copy">${label('894 pre-release responses · September 2021')}<h1>One extra question helps.</h1></div>
      <div class="split outcome">
        <div>
        <h2>How much does practice matter?</h2>
        <p>Fans of five games rated reasons to play before release. We hid one response at a time and forecast that person’s interest in absorption and social play together.</p>
        <p>Knowing the game reduced average prediction error by <b>9.4%</b> relative to treating the five groups as one. Add one answer about wanting to practice skills and the reduction reached <b>14.5%</b>.</p>
        <p>Practice interest alone worked best for Final Fantasy XVI. Try asking what someone wants today, even within a familiar audience.</p></div>
        <div class="count-grid prediction-grid"><div>${label('Mean Brier loss · lower is better')}<h3>What the forecast knew</h3></div>
          <table><thead><tr><th>Game</th><th>Pooled</th><th>Title</th><th>Practice</th><th>Both</th></tr></thead>
          <tbody>${[...TITLES.titles, 'All responses']
            .map((name, i) => {
              const data = i === 5 ? check.loss : check.byGame[i];
              return `<tr><th>${esc(name)}</th>${data.map((n) => `<td class="${n === Math.min(...data) ? 'best' : ''}">${n.toFixed(3)}</td>`).join('')}</tr>`;
            })
            .join('')}</tbody></table>
          <p class="small">Sample sizes in survey title order · 135, 159, 46, 114, 440.</p>
        </div>
      </div>
      <div class="split followup">
      <div><h2>Keep the story in the test.</h2>
        <p>Of 135 people anticipating Far Cry 6, 74 rated both practice and story at least 5 out of 7. Another 39 rated story that highly with a lower practice score.</p>
        <p>Try a faster transition. Check time back to control and whether both groups still understand the next clue.</p></div>
      <div><h2>Keep the claim small.</h2>
        <p>We estimated nine possible combinations from everyone except the person being scored. Small groups borrowed a weight of 20 observations from the wider sample.</p>
        <p>These answers came from one sitting. They cannot establish enjoyment after release. A new game needs a fresh test.</p></div>
      </div>
      <div class="end-note">New analysis of ${link('https://journals.sagepub.com/doi/full/10.1177/15554120231182498', 'Possler, Daneels & Bowman (2024)')} · ${link('https://osf.io/ezt8r/', 'Data')} · ${link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}. Across checks · 8.5% to 14.8% less error.</div>
    </div>`,
      item('enjoyment', 'After play')
    );
  }
  function afterPlay() {
    const result = EXPERIENCE.groups[0].rates.map((g) => g['2']);
    return page(
      35,
      'enjoyment',
      'Recollections after play',
      `<div class="results-print">
      <div class="top-copy">${label('Enjoyment · 1,551 unscreened response sets')}<h1>Did it fit? Could I do it?</h1></div>
      <div class="split outcome">
        <div><h2>Ask about fit and mastery.</h2>
        <p>Fit asks whether difficulty felt right. Mastery asks whether someone felt capable. A score averages three ratings from −3 to +3. We count +2 or more as high.</p>
        <p>With lower fit but high mastery, <b>265 of 284</b> reported high enjoyment. With lower ratings on both measures, <b>330 of 497</b> did. A lower rating can still be positive.</p>
        <p>Try making a fight easier. Separately, try making the attack easier to read. Ask which change helped.</p></div>
        <div class="count-grid enjoyment-grid"><div>${label('High enjoyment · threshold +2')}<h3>How many gave a high rating?</h3></div>
        ${result
          .map(
            (v, i) => `<div class="range-row">
            <div><span>Fit ${i > 1 ? '≥' : '&lt;'} +2 · Mastery ${i % 2 ? '≥' : '&lt;'} +2</span><b>${v.k} / ${v.n} · ${pct(v.share)}</b></div>
            <div class="xp-bar"><i style="width:${100 * v.share}%"></i><span style="left:${100 * v.lo}%;width:${100 * (v.hi - v.lo)}%"></span></div>
          </div>`
          )
          .join('')}
          <p class="small">The light line shows how far each rate could move with any 33 removals. It is a sensitivity check.</p>
        </div>
      </div>
      <div class="split followup">
        <div><h2>Why 33 removals?</h2><p>The study reports 1,518 responses after screening. The public item table contains 1,551 without exclusion flags. We used all its rows.</p>
        <p>If the study sample is a subset, any 33 deletions leave the first two bars in separate ranges, 64.0–71.1% and 92.4–100%. This does not reconstruct the screened sample.</p></div>
        <div><h2>A log can miss a great night.</h2><p>People recalled a recent or memorable game. They answered every measure together. Nearly four in ten gave the highest possible enjoyment score.</p>
        <p>Use this to pick questions. These associations cannot validate a bot’s opinion of a game.</p></div>
      </div>
      <div class="end-note">${link('https://doi.org/10.1145/3613904.3642270', 'Perrig et al. (2024)')} · ${link('https://osf.io/8xuhr/', 'Independent Validation of the Player Experience Inventory')} · ${link('https://itemresponsewarehouse.org/tables/fivpei_perrig_2023_pxi/', 'Item Response Warehouse v85_0')} · ${link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}. New analysis by Gigant Head.</div>
    </div>`,
      item('session', 'During play')
    );
  }
  const coltag = `<div class="end-note">${link('https://arxiv.org/abs/2507.03391', 'Volden et al. · COLTAG playtest')} · ${link('https://zenodo.org/records/17723526', 'Thomas Volden · Data v1')} · ${link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}. New event windows and forecasts by Gigant Head. One supervised study with frequent interruptions.</div>`;
  function duringPlay() {
    const f = SESSIONS.forecasts.engagement['0.05'];
    const rows = [
      'Game log',
      'Log + first three answers',
      'Log + previous answer',
      'Log + updated history',
    ];
    return page(
      36,
      'session',
      'During play',
      `<div class="results-print">
      <div class="top-copy">${label('40 sessions · 747 reports')}<h1>Confused and engaged.</h1></div>
      <div class="split outcome">
        <div><h2>Both can be true.</h2>
        <p>While playing the puzzle game COLTAG, people could choose two feelings. They picked confusion and engagement together <b>97 times</b>. Frustration and engagement appeared together <b>28 times</b>.</p>
        <p>In 35 of 40 sessions the same player sometimes picked engagement and sometimes left it out. We tried to recognize their answer before seeing it.</p>
        <p>We counted presses, successful and failed interactions, and successful and failed plans before each prompt. We added the report number. Would earlier answers help?</p></div>
        <div class="count-grid session-grid"><div>${label('Predicting engagement')}<h3>How much did we miss?</h3></div>
          ${rows.map((name, i) => `<div class="range-row"><div><span>${name}</span><b>${f.loss[i + 2].toFixed(4)}</b></div><div class="xp-bar"><i style="width:${(100 * f.loss[i + 2]) / 0.3}%"></i></div></div>`).join('')}
          <p class="small">Mean squared probability error in 627 reports. Shorter is better. Sessions count equally. Bar scale 0 to 0.30.</p></div>
      </div>
      <div class="split followup">
        <div><h2>History helped in 32 of 40.</h2><p>Using the last answer and all earlier answers reduced average error by 34% against the game log. Eight sessions got worse. For each prediction, we trained only on other sessions.</p>
        <p>Recognizing an answer about the last stretch says little about what will happen in the next one.</p></div>
        <div><h2>Keep the goal and the moment.</h2><p>Nib still wants to solve the puzzle alone. What changes is whether the next minute feels worth the effort. Keep both signals in the test.</p>
        <p>The updated model needs human feedback. Giving a bot a fictional memory cannot reproduce that evidence.</p></div>
      </div>${coltag}
    </div>`,
      item('schedule', 'Three check-ins')
    );
  }
  function checkins() {
    const f = SPARSE.engagement['0.05'];
    const rating = SPARSE.enjoyment['0.05'];
    const rows = [
      [1, 2, 3],
      [1, 4, 7],
      [5, 6, 7],
    ];
    return page(
      37,
      'schedule',
      'Asking less often',
      `<div class="results-print">
      <div class="top-copy">${label('An exploratory follow-up · same 40 sessions')}<h1>Three chances to ask.</h1></div>
      <div class="split outcome">
        <div><h2>Which three would you take?</h2>
        <p>Suppose you can only see three of the first seven answers. We kept the game log and hid all the other answers. From step eight on, we predicted engagement in 467 reports.</p>
        <p>The spaced set beat the opening set in <b>26 sessions</b> and lost in 14. Against three recent reports it split evenly, 20 to 20.</p>
        <p>For confusion and frustration, the last three worked better on average. The pattern depends on the question.</p></div>
        <div class="count-grid schedule-grid"><div>${label('Step 8 onward · mean error')}<h3>Engagement during play</h3></div>
        <div class="schedule-set">
         <div><span>Prompt</span>${[1, 2, 3, 4, 5, 6, 7].map((n) => `<b>${n}</b>`).join('')}<span>Error ↓</span></div>
         ${rows.map((row, i) => `<div><span>${['Opening', 'Spaced', 'Recent'][i]}</span>${[1, 2, 3, 4, 5, 6, 7].map((n) => `<i class="${row.includes(n) ? 'lit' : ''}"></i>`).join('')}<span>${f.loss[i + 1].toFixed(4)}</span></div>`).join('')}
        </div>
        <p class="small">Amber marks the answers we could see. With only the game log, error was ${f.loss[0].toFixed(4)}. The study describes minutes, but the median logged play interval was 30 seconds. We use prompt numbers.</p></div>
      </div>
      <div class="split followup">
        <div><h2>And the whole game?</h2><p>For the final enjoyment rating, the three opening answers did best. We used the shares of engagement, confusion and frustration in those answers alone.</p>
        <p>Average miss on a −3 to +3 scale was ${rating.mae[2].toFixed(2)} points for opening, ${rating.mae[3].toFixed(2)} for spaced and ${rating.mae[4].toFixed(2)} for recent. Predicting the mean missed by ${rating.mae[0].toFixed(2)}.</p></div>
        <div><h2>Try this in one game.</h2><p>Choose a question first. Ask after an early decision, a setback and a chance to change plans. Keep a separate end rating. Try another schedule with different players.</p>
        <p>Only 32 end ratings survived. Everyone still saw the frequent prompts. This test cannot tell us how interruptions changed play.</p></div>
      </div>${coltag}
    </div>`,
      item('mix', 'A thousand profiles')
    );
  }
  function replay() {
    const poll = POLLS.filter((p) => p.id === 2)[2];
    const quota = [17, 48, 63, 321, 112, 439];
    const answers = [
      'Level 1, no hits',
      'Finish at level 1',
      'Solo · popular build',
      'Solo · other build',
      'Help · popular build',
      'Help · other build',
    ];
    return page(
      38,
      'mix',
      'From votes to a test plan',
      `<div class="results-print">
      <div class="top-copy">${label('Flint / Duelist · A Souls community poll')}<h1>A thousand profiles. Whose?</h1></div>
      <div class="split outcome">
        <div><h2>Help and mastery can coexist.</h2>
        <p>On ResetEra, 526 voters chose a description of their Souls play. Of the 492 who described help and builds, <b>231</b> combined assistance with a build outside the popular recommendations.</p>
        <p>The first two answers describe claimed ability. They leave the player’s usual choices unknown.</p>
        <p>The poll groups several kinds of help. It never asked about difficulty settings.</p></div>
        <div class="count-grid mix-grid"><div>${label('One question · six alternatives')}<h3>Replay these responses</h3></div>
        <table><thead><tr><th>Answer in brief</th><th>Votes</th><th>Profiles</th></tr></thead><tbody>
        ${answers.map((a, i) => `<tr><th>${a}</th><td>${poll.counts[i]}</td><td class="${i === 5 ? 'high' : ''}">${quota[i]}</td></tr>`).join('')}
        <tr><th>Total</th><td>526</td><td>1,000</td></tr></tbody></table>
        <p class="small">Scale to 1,000. Round down and allocate the spare slots to the largest remainders.</p></div>
      </div>
      <div class="split followup">
        <div><h2>What to test next</h2><p>Let Flint meet a boss alone with a self-made build. After a loss, offer an ally without changing the fight. Also try a run where the offer never appears.</p>
        <p>Record availability, use, recovery time and the next attempt. Ask whether help spoiled the win, made it possible or changed what the player learned.</p></div>
        <div><h2>What this count cannot do</h2><p>There are still 526 votes. Repeating the 1,000 profiles three times produces 3,000 paired trials. It tells us about more situations for the same profiles.</p>
        <p>Use the offline planner to reproduce the six counts. It assigns no combat policy to a self-description.</p></div>
      </div>
      <div class="end-note">${link(poll.url, 'ResetEra · Souls play, 2024')} · Indexed snapshot, shortened options. Collect fresh counts for your game. ${item('player-02', 'Meet Flint')}.</div>
    </div>`,
      item('decision', 'An RPG decision')
    );
  }
  function decision() {
    return page(
      39,
      'decision',
      'Designing for a particular group',
      `<div class="results-print">
      <div class="top-copy">${label('Hem / Outfitter · An RPG example')}<h1>How should I learn this move?</h1></div>
      <div class="split outcome">
        <div><h2>Start with a specific audience.</h2>
        <p>Imagine an RPG with short solo sessions. You want first-time players who enjoy experimenting with equipment. Ask what they hope to try, before showing the card.</p>
        <p>Offer the same move at the same cost and point in the game. Should a level grant it automatically? Would they choose a branch? Would they equip a new item?</p>
        <p>Then ask how many optional fights they would accept. Save both answers together. Count other and unsure separately.</p></div>
        <div class="count-grid decision-grid"><div>${label('Where to record each answer')}<h3>Optional fights for an upgrade</h3></div>
        <table><thead><tr><th>Gets the move by</th><th>None</th><th>Three</th><th>Ten</th></tr></thead><tbody>
        ${['Level', 'Branch', 'Gear'].map((s, r) => `<tr><th>${s}</th>${[1, 2, 3].map((c) => `<td class="${r === 1 && c === 2 ? 'high' : ''}">${['A', 'B', 'C'][r]}${c}</td>`).join('')}</tr>`).join('')}
        </tbody></table>
        <p class="small">These are cell names. A player who wants a branching path and accepts three fights adds one to B2. Leave all nine frequencies unknown until you have answers.</p></div>
      </div>
      <div class="split followup">
        <div><h2>First, cover the possibilities.</h2><p>Try every cell, even the combinations you would rarely expect. Compare level and branch first. Then compare level and gear. Hold timing, power and starting gear fixed.</p>
        <p>Compare use of the move, time to recover from a poor choice and visits to the equipment menu. Record exits.</p></div>
        <div><h2>Then, listen for disagreement.</h2><p>Run a second set with your group’s proportions. Keep the two reports separate. Ask fresh players which version they would play again and what they would change.</p>
        <p>In one poll 128 of 197 loved trees. In another, 3 of 94 picked trees over five alternatives. Neither fills this grid.</p></div>
      </div>
      <div class="end-note">${link(POLLS.find((p) => p.id === 4).url, 'ResetEra · Trees (indexed)')} · ${link(POLLS.find((p) => p.id === 4 && p.community.startsWith('GameFAQs')).url, 'GameFAQs · Six systems')}. Different groups and questions. This example audience is fictional. ${item('player-04', 'Meet Hem')}.</div>
    </div>`,
      item('methods', 'Methods and reading')
    );
  }
  const references = [
    ['https://osf.io/au863/', 'Two public survey files'],
    [
      'https://www.gamefulbits.com/wp-content/uploads/2017/09/2017-A-Framework-and-Taxonomy-of-Videogame-Playing-Preferences.pdf',
      'Playing preferences taxonomy',
    ],
    [
      'https://www.gamefulbits.com/wp-content/uploads/2019/06/2019-A-Trait-Model-and-Scale-of-Game-Playing-Preferences.pdf',
      'Five player traits',
    ],
    [
      'https://www.gamefulbits.com/wp-content/uploads/2019/08/2019-Player-Characteristics-and-Video-Game-Preferences.pdf',
      'Player characteristics',
    ],
    ['https://journals.sagepub.com/doi/10.1177/15554120241242332', '28 dimensions of play'],
    ['https://playerexperienceinventory.org/instrument', 'Player Experience Inventory'],
  ];
  function methods() {
    return page(
      40,
      'methods',
      'Methods and reading',
      `<div class="results-print">
      <div class="top-copy">${label('Putting the cards to work')}<h1>Whose game is this?</h1></div>
      <div class="split outcome">
      <div><h2>Start with a decision.</h2><p>Specify a title, audience, platform, context and design choice. Ask what players would do before revealing a portrait or giving the behavior a name. Let them pick another answer or decline.</p>
      <p>Keep one primary response per person for a particular session. Save overlapping motives separately. Use the joint counts for this sample. Report missing answers and people who leave.</p>
      <p>A balanced nine-case panel exposes neglected paths. A weighted panel repeats the proportions you supply. Neither creates additional human evidence.</p></div>
      <div><h2>Check what the bots miss.</h2>
      <p>Use a fresh group of people for the check. Alternate the order of matched builds. Ask which they would play again, why, and how much they enjoyed each. Retain ties, neither and unsure.</p>
      <p>Compare your predictions with simple alternatives and the participants’ own choices. Check each group as well as overall accuracy. Treat repeated runs by one person as related.</p>
      <p>Stop at a comfort request. Keep the right to pause or decline. Treat a missing opportunity as untested.</p></div>
      </div>
      <div class="split followup"><div><h2>What we reviewed</h2>
      <p>Targeted English-language forum discussions, developer accounts and research, including conflicting views. The offline guide links 118 distinct readings and 42 poll snapshots. Self-selection, platform and wording limit every poll. Fictional dialogue is original.</p>
      <p>Survey groups overlap. The two years used different instruments. No user records, participant quotes or proprietary audience weights are included.</p></div>
      <div><h2>Read the foundations</h2><div class="reading-links">${references.map(([url, title]) => link(url, title)).join('')}</div>
      </div></div>
      <div class="end-note">Gigant Head · First edition, December 2026. Original text and generated portraits under Apache 2.0. Studio identity reserved. Inter and Space Grotesk under the SIL Open Font License. Third-party sources retain their own terms.</div>
    </div>`,
      item('cover', 'Return to the cards')
    );
  }
  globalThis.edition = () =>
    cover() +
    intro() +
    CARDS.map(profile).join('') +
    [1, 2, 3, 4, 5, 6].map(evidence).join('') +
    overlap() +
    predictions() +
    afterPlay() +
    duringPlay() +
    checkins() +
    replay() +
    decision() +
    methods();
})();
