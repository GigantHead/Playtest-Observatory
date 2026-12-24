// Trusted local, standalone games only. The policy module is a local CLI choice.
// No paths, scripts, URLs or arbitrary key sequences are accepted from dashboard requests.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID, createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { validHighlights } from '../web/engine/highlights.mjs';
import { createCatalog } from './agent-catalog.mjs';
import { startSignature } from './visit-check.mjs';
import { boardFor, makeRuntime, memoryAction, planSettings } from './agent-runtime.mjs';
import { setTimeout as delay } from 'node:timers/promises';
const sha = (data) => createHash('sha256').update(data).digest('hex');
const compact = (x) => JSON.stringify(x, null, 2) + '\n';
const onlyOnce = { flag: 'wx', mode: 0o600 };
const check = (condition, message) => {
  if (!condition) throw Error(message);
};
const bounded = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
const small = (v, n = 180) => String(v ?? '').slice(0, n);

async function startBrowser() {
  const { chromium } = await import('playwright');
  let last;
  for (const channel of ['chrome', 'msedge', undefined]) {
    try {
      return await chromium.launch({ channel, headless: true, chromiumSandbox: true });
    } catch (e) {
      last = e;
    }
  }

  throw Error('No compatible Chrome, Edge or Playwright Chromium. ' + small(last?.message, 120));
}
async function observe(lane, spec) {
  const result = await lane.page.evaluate(
    ([stateName, eventsName, skip]) => {
      const raw = window[stateName]();
      const state = typeof raw === 'string' ? JSON.parse(raw) : raw;
      const history = window[eventsName] ?? [];
      const count = Array.isArray(history) ? history.length : 0;
      return { state, events: count ? history.slice(count >= skip ? skip : 0) : [], count };
    },
    [spec.state, spec.events, lane.seen]
  );
  lane.seen = result.count;
  check(result.state && typeof result.state === 'object', 'Game must return structured state.');
  return result;
}

export function inputPlan(raw, spec) {
  const held = raw.hold ?? [],
    tap = raw.tap ?? [],
    clicks = raw.clicks ?? [];
  for (const keys of [held, tap]) {
    check(
      Array.isArray(keys) &&
        keys.length <= 12 &&
        keys.every(
          (k) =>
            typeof k === 'string' &&
            /^(Arrow(Up|Down|Left|Right)|Key[A-Z]|Digit[0-9]|[a-zA-Z0-9]|Enter|Space|Escape|Shift|Tab|Backspace)$/.test(
              k
            )
        ),
      'Invalid keyboard input.'
    );
  }
  check(
    tap.every((k) => !held.includes(k)),
    'Cannot hold and tap the same key.'
  );
  check(
    Array.isArray(clicks) &&
      clicks.length <= 20 &&
      clicks.every(
        (p) =>
          bounded(p.x, 0, spec.width) &&
          bounded(p.y, 0, spec.height) &&
          ['left', 'right'].includes(p.button ?? 'left')
      ),
    'Invalid click coordinates.'
  );
  const extras = {};
  if (raw.technique !== undefined) {
    check(
      Number.isInteger(raw.technique) &&
        raw.technique >= 0 &&
        raw.technique < spec.personas?.techniques?.length,
      'Invalid technique.'
    );
    extras.technique = raw.technique;
  }
  if (raw.point !== undefined) {
    check(
      bounded(raw.point?.x, 0, spec.width) && bounded(raw.point?.y, 0, spec.height),
      'Invalid pointer target.'
    );
    extras.point = { x: raw.point.x, y: raw.point.y };
  }
  if (raw.button !== undefined) {
    check(
      typeof raw.button === 'string' &&
        /^[a-zA-Z0-9_-]{1,40}$/.test(raw.button) &&
        Object.hasOwn(spec.buttons || {}, raw.button),
      'Invalid pilot button.'
    );
    extras.button = raw.button;
  }
  const ms = raw.ms ?? spec.stepMs;
  check(bounded(ms, 1, 2000), 'Invalid step duration.');
  return {
    ...extras,
    hold: [...new Set(held)],
    tap: [...tap],
    clicks: clicks.map(({ x, y, button }) => ({ x, y, button: button ?? 'left' })),
    ms,
    goal: small(raw.goal, 100),
    reason: small(raw.reason, 280),
  };
}

async function feed(lane, plan, spec) {
  for (const k of lane.held) if (!plan.hold.includes(k)) await lane.page.keyboard.up(k);
  for (const k of plan.tap) await lane.page.keyboard.press(k);
  if (plan.button) await lane.page.locator(spec.buttons[plan.button]).click({ timeout: 4000 });
  if (plan.clicks.length || plan.point) {
    const box =
      (spec.fixedCanvas && lane.box) || (await lane.page.locator(spec.canvas).first().boundingBox());
    if (spec.fixedCanvas) lane.box = box;
    check(box && box.width > 0 && box.height > 0, 'Missing playable area.');
    if (plan.point)
      await lane.page.mouse.move(
        box.x + (plan.point.x / spec.width) * box.width,
        box.y + (plan.point.y / spec.height) * box.height
      );
    for (const pt of plan.clicks)
      await lane.page.mouse.click(
        box.x + (pt.x / spec.width) * box.width,
        box.y + (pt.y / spec.height) * box.height,
        { button: pt.button }
      );
  }
  for (const k of plan.hold) if (!lane.held.includes(k)) await lane.page.keyboard.down(k);
  lane.held = plan.hold;
  await lane.page.evaluate(
    async ([advanceName, ms]) => {
      await window[advanceName](ms);
    },
    [spec.advance, plan.ms]
  );
  lane.elapsed += plan.ms;
}

export async function openGame(opts) {
  const game = resolve(opts.game),
    pilot = resolve(opts.pilot);
  check(['.htm', '.html'].includes(extname(game).toLowerCase()), 'Choose a single standalone HTML build.');
  check(
    ['.mjs', '.js'].includes(extname(pilot).toLowerCase()),
    'Choose a trusted local JavaScript pilot module.'
  );
  const gameHash = sha(await readFile(game)),
    policyHash = sha(await readFile(pilot));
  if (opts.replay) {
    check(
      opts.replay.manifest.gameHash === gameHash && opts.replay.manifest.policyHash === policyHash,
      'Record and input file hashes differ. Use the pinned files.'
    );
    check(
      opts.replay.steps > 0 && ['complete', 'stopped'].includes(opts.replay.status),
      'Recording is incomplete.'
    );
  }
  const entry = pathToFileURL(pilot);
  if (opts.paired) entry.searchParams.set('observatory', randomUUID());
  const mod = await import(entry.href);
  const spec = {
    width: 960,
    height: 540,
    viewport: { width: 1280, height: 800 },
    stepMs: 125,
    steps: 180,
    state: 'render_game_to_text',
    advance: 'advanceTime',
    events: '__PLAYTEST_EVENTS__',
    canvas: 'canvas',
    ...mod.spec,
  };
  const dynamic = !!spec.personas;
  // Trusted CLI batch mode. Never selected by a browser request. Game inputs,
  // clocks and observations stay identical. There is no replayable archive.
  const summarizeOnly = opts.summarizeOnly === true;
  if (summarizeOnly) check(dynamic && !opts.replay && !opts.paired, 'Invalid summary mode.');
  let seed = Number(opts.seed ?? (dynamic ? 737 : 1)),
    count = Number(opts.count ?? (dynamic ? 9 : spec.lanes?.length));
  let model, deck, population, roster, baseMix, techniques, version;
  const limit = Number(opts.count ?? 12);
  if (dynamic) {
    check(!opts.paired, 'Use one live persona test at a time. Replay a fixed control on the same build.');
    check(
      typeof mod.signals === 'function' && Number.isSafeInteger(limit) && bounded(limit, 1, 12),
      'Invalid persona pilot or count.'
    );
    model = await import('../web/engine/motivation.mjs');
    deck = await import('./live-cards.mjs');
    version = deck.version;
    check(
      spec.personas.highlights === undefined || validHighlights(spec.personas.highlights),
      'Unknown playtest highlight. See docs/brief.md.'
    );
    if (spec.personas.techniques) {
      techniques = await import('../web/engine/technique.mjs');
      techniques.validMethods(spec.personas.techniques);
      check(typeof mod.trial === 'function', 'Invalid technique evaluator.');
      const techniqueCode = await readFile(new URL('../web/engine/technique.mjs', import.meta.url), 'utf8');
      version = {
        model: 'motives/1 + techniques/1',
        modelHash: sha(deck.version.modelHash + techniqueCode),
      };
    }
    check(
      Array.isArray(spec.personas.actions) &&
        spec.personas.actions.length === 6 &&
        spec.personas.actions.every((a) => typeof a === 'string' && a.length <= 100),
      'Invalid action labels.'
    );
    population = await import('../web/engine/population.mjs');
    if (opts.replay)
      check(
        opts.replay.manifest.personas?.modelHash === version.modelHash,
        'Invalid version of the learning model.'
      );
    baseMix =
      opts.replay?.manifest.personas.config ??
      opts.initialMix ??
      population.defaults({ preset: spec.personas.preset, seed, steps: spec.steps, count });
    roster = population.buildRoster(baseMix, deck.cards, opts.replay ? 12 : limit);
    spec.lanes = roster.lanes;
    count = spec.lanes.length;
  }
  if (opts.replay) spec.steps = opts.replay.steps;
  check(
    typeof mod.decide === 'function' &&
      typeof mod.measure === 'function' &&
      Array.isArray(spec.lanes) &&
      Number.isInteger(count) &&
      bounded(count, 1, Math.min(12, spec.lanes.length)),
    'Invalid pilot interface or count.'
  );
  check(Number.isSafeInteger(seed) && bounded(seed, 0, 2147483647), 'Invalid seed.');
  check(
    spec.lanes
      .slice(0, count)
      .every(
        (p) => Number.isSafeInteger(p.seedOffset ?? 0) && bounded(seed + (p.seedOffset ?? 0), 0, 2147483647)
      ),
    'Invalid pilot seed offsets.'
  );
  check(
    Number.isInteger(spec.steps) &&
      bounded(spec.steps, 1, 2400) &&
      bounded(spec.stepMs, 1, 2000) &&
      bounded(spec.viewport.width, 300, 2560) &&
      bounded(spec.viewport.height, 200, 1600) &&
      bounded(spec.width, 1, 100000) &&
      bounded(spec.height, 1, 100000),
    'Invalid game settings.'
  );
  const base = resolve(opts.runs ?? join(homedir(), '.playtest-observatory', 'game-runs'));
  const meta = {
    title: small(spec.title || 'Local game', 80),
    question: small(spec.question, 260),
    revision: small(spec.revision, 100),
    gameHash,
    policyHash,
    viewport: spec.viewport,
    seed,
    steps: spec.steps,
    stepMs: spec.stepMs,
    count,
    mode: opts.replay ? 'Reproduced inputs' : 'Scripted · browser input',
    replayOf: opts.replay?.manifest.id,
  };
  let browser,
    lanes = [],
    folder,
    manifest,
    frame = null,
    phase = 'idle',
    n = 0,
    progress = null,
    endRequested = false;
  let problem = '',
    pauseRequested = false;
  const history = [];
  const catalog =
    dynamic && !opts.replay
      ? opts.catalog || (await createCatalog({ config: opts.agents, online: !!opts.online }))
      : null;
  let runtime, nextPlan, cancellation, match;
  const extras = () => (runtime ? { planning: { ...runtime.progress } } : {});
  function configure(mix) {
    if (!dynamic) return;
    roster = population.buildRoster(mix ?? baseMix, deck.cards, opts.replay ? 12 : limit);
    const { config } = roster;
    spec.lanes = roster.lanes;
    seed = config.seed;
    count = spec.lanes.length;
    spec.steps = opts.replay?.steps ?? config.steps;
    meta.seed = seed;
    meta.steps = spec.steps;
    meta.count = count;
    meta.personas = {
      ...version,
      ...(techniques ? { techniques: spec.personas.techniques } : {}),
      config,
      lanes: spec.lanes,
      limit,
      scope: small(spec.personas.scope, 450),
      actions: spec.personas.actions,
      ...(spec.personas.highlights ? { highlights: spec.personas.highlights } : {}),
      unsupported: spec.personas.unsupported || [],
    };
    meta.mode = opts.replay ? 'Reproduced inputs' : config.adapt ? 'Adaptive personas' : 'Fixed personas';
  }
  configure();
  const info = () => meta;
  async function view(index) {
    if (index != null) check(Number.isInteger(index) && index >= 0 && index <= n, 'Invalid frame.');
    const data =
      index == null || index === n ? frame : JSON.parse(await readFile(frameFile(index), 'utf8'));
    return { phase, latest: n, problem, manifest, frame: data, ...extras() };
  }
  const frameFile = (index) => join(folder, 'frame-' + String(index).padStart(5, '0') + '.json');
  async function start() {
    n = 0;
    frame = null;
    history.length = 0;
    problem = '';
    endRequested = false;
    pauseRequested = Boolean(opts.paired);
    check(
      sha(await readFile(game)) === gameHash && sha(await readFile(pilot)) === policyHash,
      'Build or policy changed. Restart to pin the new files.'
    );
    const id = randomUUID();
    if (!summarizeOnly) {
      folder = join(base, id);
      await mkdir(base, { recursive: true, mode: 0o700 });
      await mkdir(folder, { mode: 0o700 });
    }
    runtime = await makeRuntime({
      plan: nextPlan,
      catalog,
      base,
      meta,
      replay: opts.replay,
      signal: cancellation.signal,
    });
    if (endRequested) return;
    browser = await startBrowser();
    manifest = {
      ...meta,
      ...(runtime
        ? {
            strategy: runtime.spec,
            mode: opts.replay
              ? 'Reproduced inputs'
              : runtime.spec.label +
                ' · ' +
                (runtime.spec.memory === 'off'
                  ? 'Fresh'
                  : runtime.spec.prior.some(Boolean)
                    ? 'Returning'
                    : 'New players'),
          }
        : {}),
      schema: 'playtest-observatory/browser-v1',
      id,
      created: new Date().toISOString(),
      browser: browser.version(),
    };
    if (match) {
      check(
        !manifest.strategy.remote && startSignature(manifest) === match,
        'The study setup changed. Check the browser, model and original practice memory before recording this group.'
      );
      manifest.studyStart = match;
    }
    if (!summarizeOnly) await writeFile(join(folder, 'manifest.json'), compact(manifest), onlyOnce);
    lanes = await Promise.all(
      spec.lanes.slice(0, count).map(async (profile, i) => {
        const context = await browser.newContext({
          viewport: spec.viewport,
          acceptDownloads: false,
          serviceWorkers: 'block',
          offline: true,
          permissions: [],
          deviceScaleFactor: 1,
        });
        if (spec.silent)
          await context.addInitScript(() => {
            delete window.AudioContext;
            delete window.webkitAudioContext;
          });
        const url = pathToFileURL(game);
        const laneSeed = boardFor(manifest, profile);
        url.searchParams.set('test', '1');
        url.searchParams.set('seed', String(laneSeed));
        const errors = [];
        await context.route('**/*', (route) => {
          if (route.request().url() === url.href && route.request().isNavigationRequest())
            return route.continue();
          errors.push('Blocked additional resource.');
          return route.abort('blockedbyclient');
        });
        await context.routeWebSocket('**/*', (socket) => socket.close());
        const page = await context.newPage();
        page.setDefaultTimeout(8000);
        page.on('pageerror', (err) => errors.push(small(err.message)));
        page.on('console', (msg) => {
          if (msg.type() === 'error') errors.push(small(msg.text()));
        });
        page.on('dialog', async (d) => {
          errors.push('Unexpected dialog.');
          await d.dismiss().catch(() => {});
        });
        context.on('page', (popup) => {
          if (popup !== page) popup.close().catch(() => {});
        });
        await page.goto(url.href, { waitUntil: 'load', timeout: 12000 });
        await page
          .waitForFunction(
            ([s, a]) => typeof window[s] === 'function' && typeof window[a] === 'function',
            [spec.state, spec.advance],
            { timeout: 4500 }
          )
          .catch((err) => {
            if (err.name !== 'TimeoutError') throw err;
            throw Error(
              'Game hooks unavailable. Expose window.' +
                spec.state +
                '() and window.' +
                spec.advance +
                '(ms) in ?test=1. ' +
                (errors[0] || 'Use one standalone HTML file.')
            );
          });
        const lane = {
          id: i,
          profile,
          seed: laneSeed,
          page,
          errors,
          seen: 0,
          held: [],
          memory: {},
          agent: {},
          elapsed: 0,
          counts: {},
          state: null,
          previous: null,
        };
        return lane;
      })
    );
    await capture(0);
  }

  async function capture(index) {
    const start = performance.now();
    const values = await Promise.all(
      lanes.map(async (lane) => {
        if (lane.previous?.terminal) return lane.previous;
        const { id, profile, seed, memory, page, errors } = lane;
        const context = { id, profile, seed, memory, step: index - 1, elapsed: lane.elapsed };
        let plan = null;
        if (index > 0) {
          const raw = opts.replay
            ? opts.replay.history[index].lanes[id].plan
            : await mod.decide({
                ...context,
                ...(dynamic ? { mind: structuredClone(lane.previous.mind) } : {}),
                state: structuredClone(lane.state),
                events: structuredClone(lane.previous.events),
              });
          check(raw, 'Replay diverged from a terminal state.');
          plan = inputPlan(raw, spec);
          await feed(lane, plan, spec);
        }
        const { state, events } = await observe(lane, spec);
        lane.state = state;
        for (const ev of events) {
          const k = small(ev?.type ?? ev?.kind ?? 'event', 40);
          if (!Object.hasOwn(lane.counts, k))
            Object.defineProperty(lane.counts, k, { value: 0, enumerable: true, writable: true });
          lane.counts[k]++;
        }
        const m = await mod.measure({
          ...context,
          state: structuredClone(state),
          events: structuredClone(events),
          elapsed: lane.elapsed,
          counts: { ...lane.counts },
          step: index,
        });
        let mind;
        if (dynamic) {
          const signals = await mod.signals({
            id,
            profile,
            seed,
            step: index,
            elapsed: lane.elapsed,
            state: structuredClone(state),
            events: structuredClone(events),
            counts: { ...lane.counts },
            plan: structuredClone(plan),
          });
          mind = model.update(
            lane.agent,
            profile,
            runtime ? runtime.signals(lane, signals, model) : signals,
            index
          );
          if (runtime) await runtime.choose(lane, mind, index, m.terminal);
          if (techniques) {
            const trial = await mod.trial({
              events: structuredClone(events),
              state: structuredClone(state),
              plan: structuredClone(plan),
            });
            mind.practice = techniques.practice(
              lane.agent,
              spec.personas.techniques,
              mind,
              plan,
              trial,
              index
            );
          }
        }
        const metrics = Object.fromEntries(
          Object.entries(m.metrics || {})
            .filter(([_, v]) => Number.isFinite(v))
            .slice(0, 14)
        );
        const sample = summarizeOnly
          ? null
          : await page.screenshot({ type: 'jpeg', quality: 70, scale: 'css', timeout: 7000 });
        if (sample) check(sample.length > 1000 && sample.length < 4000000, 'Unusable screen capture.');
        check(!errors.length, errors[0] || 'Game page error.');
        if (index === 0 && sample) await writeFile(join(folder, 'start-' + id + '.jpg'), sample, onlyOnce);
        const out = {
          id,
          ...(mind ? { mind } : {}),
          name: small(profile.name, 36),
          lens: small(profile.lens, 40),
          audience: small(profile.audience, 55),
          seed,
          step: index,
          ms: Math.round(lane.elapsed),
          plan,
          events,
          metrics,
          state,
          status: small(
            mind?.choice
              ? mind.choice.again
                ? 'Retry chosen'
                : 'Stopped playing'
              : (m.status ?? 'active'),
            50
          ),
          terminal: Boolean(m.terminal || mind?.choice?.again === false),
          alerts: (m.alerts ?? []).slice(0, 10).map((x) => small(x, 220)),
          totals: { ...lane.counts },
          jpeg: sample?.toString('base64'),
        };
        lane.previous = out;
        return out;
      })
    );
    const data = { index, lanes: values, wallMs: Math.round(performance.now() - start) };
    if (!summarizeOnly) await writeFile(frameFile(index), JSON.stringify(data), onlyOnce);
    history.push({
      index,
      wallMs: data.wallMs,
      lanes: values.map(({ jpeg, state, ...rest }) =>
        rest.step === index ? rest : { ...rest, heldFrame: true, events: [], alerts: [], plan: null }
      ),
    });
    n = index;
    frame = data;
  }
  async function end(status) {
    phase = 'closing';
    if (browser) {
      await browser.close().catch(() => {});
      browser = null;
    }
    if (manifest && folder && !summarizeOnly) {
      const report = { manifest, status, problem, completed: new Date().toISOString(), steps: n, history };
      await writeFile(
        join(folder, 'report.json'),
        dynamic ? JSON.stringify(report) : compact(report),
        onlyOnce
      );
      if (frame)
        for (const row of frame.lanes)
          await writeFile(
            join(folder, 'end-' + row.id + '.jpg'),
            Buffer.from(row.jpeg, 'base64'),
            onlyOnce
          );
    }
    if (runtime) {
      await runtime.finish(status, lanes);
      if (manifest && folder && !summarizeOnly)
        await writeFile(join(folder, 'planner.json'), compact(runtime.progress), onlyOnce);
    }
    lanes = [];
    phase = status;
  }
  async function run(action) {
    try {
      if (action === 'start') {
        manifest = null;
        folder = null;
        runtime = null;
        cancellation = new AbortController();
        phase = 'loading';
        await start();
      }
      phase = 'running';
      while (!endRequested && !pauseRequested && n < spec.steps && !frame.lanes.every((l) => l.terminal)) {
        const t = performance.now();
        await capture(n + 1);
        if (action === 'step') break;
        const ms = spec.stepMs - (performance.now() - t);
        if (ms > 0 && !opts.fast) await delay(ms);
      }
      if (endRequested || n >= spec.steps || frame.lanes.every((l) => l.terminal))
        await end(endRequested ? 'stopped' : 'complete');
      else phase = 'paused';
    } catch (e) {
      problem = endRequested ? '' : small(e.message, 300);
      await end(endRequested ? 'stopped' : 'error').catch(() => {
        phase = 'error';
      });
    }
  }
  const studies =
    dynamic && !opts.replay && !summarizeOnly
      ? (await import('./agent-studies.mjs')).studyManager({
          game,
          pilot,
          base,
          info,
          catalog,
          free: () => ['idle', 'stopped', 'complete', 'error'].includes(phase) && !cohorts?.active(),
        })
      : null;
  const cohorts =
    dynamic && !opts.replay && !summarizeOnly
      ? (await import('./cohorts.mjs')).manager({
          game,
          pilot,
          runs: join(base, 'cohorts'),
          info,
          free: () => ['idle', 'stopped', 'complete', 'error'].includes(phase) && !studies?.active(),
        })
      : null;
  async function control({ action, mix, plan }) {
    if (action === 'pause' && ['running', 'loading'].includes(phase)) pauseRequested = true;
    else if (action === 'stop' && ['running', 'loading', 'paused'].includes(phase)) {
      endRequested = true;
      cancellation?.abort();
      if (phase === 'paused') progress = end('stopped');
    } else if (action === 'start' && ['idle', 'stopped', 'error', 'complete'].includes(phase)) {
      if (mix !== undefined) check(dynamic && !opts.replay, 'Invalid roster change.');
      check(
        !cohorts?.active() && !studies?.active(),
        'Finish the cohort or agent study before starting a live test.'
      );
      if (plan != null) check(catalog, 'Invalid agent selection.');
      const target = plan != null ? population.buildRoster(mix ?? baseMix, deck.cards, limit) : null;
      nextPlan = planSettings(
        plan,
        catalog,
        target ? { ...meta, count: target.lanes.length, personas: { config: target.config } } : meta
      );
      match = plan?.studyStart;
      // Native + fresh + practice board normally needs no strategy object.
      // Keep the descriptor for a study rerun so its initial state can be checked.
      if (match !== undefined && !nextPlan && plan.id === 'native')
        nextPlan = {
          id: 'native',
          model: '',
          memory: 'off',
          checks: 0,
          bank: plan.bank || 'Default',
          board: null,
        };
      if (match !== undefined)
        check(
          typeof match === 'string' &&
            /^[a-f0-9]{64}$/.test(match) &&
            nextPlan &&
            nextPlan.memory !== 'save' &&
            !catalog.list().find((p) => p.id === nextPlan.id)?.remote,
          'Invalid study visit.'
        );
      configure(mix);
      progress = run('start');
    } else if (['step', 'resume'].includes(action) && phase === 'paused') {
      pauseRequested = false;
      progress = run(action);
    } else throw Error('Invalid live test control.');
    return { phase };
  }
  // Only completed folders for this exact HTML build are available. Keep the most recent pair for synchronized viewing.
  const cached = new Map();
  async function recording(id) {
    check(
      typeof id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id),
      'Invalid game recording ID.'
    );
    if (cached.has(id)) {
      const a = cached.get(id);
      cached.delete(id);
      cached.set(id, a);
      return a;
    }
    const a = await archivedGame(join(base, id));
    check(a.info().id === id && a.info().gameHash === gameHash, 'Invalid build for selected recording.');
    cached.set(id, a);
    if (cached.size > 2) cached.delete(cached.keys().next().value);
    return a;
  }
  async function recordings() {
    const list = [];
    let dirs;
    try {
      dirs = await readdir(base, { withFileTypes: true });
    } catch (e) {
      if (e.code === 'ENOENT') return list;
      throw e;
    }
    for (const dir of dirs) {
      if (!dir.isDirectory() || !/^[a-f0-9-]{36}$/.test(dir.name)) continue;
      try {
        const m = JSON.parse(await readFile(join(base, dir.name, 'manifest.json'), 'utf8'));
        if (m.gameHash !== gameHash || m.id !== dir.name) continue;
        const r = JSON.parse(await readFile(join(base, dir.name, 'report.json'), 'utf8'));
        if (!r.history?.length) continue;
        list.push({
          id: m.id,
          created: m.created,
          mode: m.mode,
          count: m.count,
          seed: m.seed,
          steps: r.steps,
          status: r.status,
          version: m.revision,
          ...(m.personas ? { mix: m.personas.config.name, adapt: m.personas.config.adapt } : {}),
          policy: m.policyHash,
          ...(m.replayOf ? { replayOf: m.replayOf } : {}),
          ...(m.strategy
            ? {
                planner: m.strategy.id,
                board: m.strategy.board,
                returning: m.strategy.prior.filter(Boolean).length,
              }
            : {}),
          ended: r.history.at(-1).lanes.filter((l) => l.terminal).length,
        });
      } catch {
        /* In-progress and incomplete directories have no final report yet. */
      }
    }
    return list.sort((a, b) => String(b.created).localeCompare(String(a.created)));
  }
  return {
    info,
    ...(catalog
      ? {
          agents: {
            list: catalog.list,
            async act(body) {
              const { action } = body;
              if (studies && typeof action === 'string' && action.startsWith('study-'))
                return studies.act(body);
              if (action === 'list') return catalog.list();
              if (action === 'models') return catalog.models(body.id);
              if (['inspect', 'forget'].includes(action)) {
                if (action === 'forget')
                  check(
                    ['idle', 'complete', 'stopped', 'error'].includes(phase) &&
                      !cohorts?.active() &&
                      !studies?.active(),
                    'Finish the cohort or live test before forgetting players.'
                  );
                const group = population.buildRoster(body.mix, deck.cards, limit);
                return memoryAction(
                  catalog,
                  base,
                  {
                    ...meta,
                    count: group.lanes.length,
                    personas: { ...meta.personas, config: group.config, lanes: group.lanes },
                  },
                  body
                );
              }
              if (action !== 'logout')
                check(
                  ['idle', 'complete', 'stopped', 'error'].includes(phase),
                  'This session is active. Finish before changing accounts.'
                );
              return catalog.account(action, body.code);
            },
          },
        }
      : {}),
    cohorts,
    studies,
    view,
    control,
    recordings,
    recording,
    report: () => ({ manifest, status: phase, problem, steps: n, history, ...extras() }),
    wait: () => progress,
    close: async () => {
      endRequested = true;
      cancellation?.abort();
      if (!opts.catalog) catalog?.close();
      await cohorts?.close();
      await studies?.close();
      if (progress) await progress;
      if (phase === 'paused') await end('stopped');
    },
  };
}

function frameShape(frame, index, count, images = false) {
  check(
    frame?.index === index && Array.isArray(frame.lanes) && frame.lanes.length === count,
    'Invalid captured frame.'
  );
  for (const [id, lane] of frame.lanes.entries()) {
    check(
      lane?.id === id &&
        Number.isInteger(lane.step) &&
        bounded(lane.step, 0, index) &&
        Number.isSafeInteger(lane.seed) &&
        bounded(lane.seed, 0, 2147483647) &&
        Number.isFinite(lane.ms) &&
        typeof lane.name === 'string' &&
        typeof lane.status === 'string' &&
        typeof lane.terminal === 'boolean' &&
        typeof lane.metrics === 'object' &&
        lane.metrics &&
        Array.isArray(lane.events) &&
        Array.isArray(lane.alerts),
      'Invalid captured pilot.'
    );
    if (images)
      check(
        typeof lane.jpeg === 'string' &&
          lane.jpeg.length < 5400000 &&
          lane.jpeg.startsWith('/9j/') &&
          !/[^a-zA-Z0-9+/=]/.test(lane.jpeg),
        'Invalid screen data.'
      );
  }
}

// Load only an operator-specified local archive. No untrusted module is executed on replay.
export async function archivedGame(path) {
  const folder = resolve(path);
  const report = JSON.parse(await readFile(join(folder, 'report.json'), 'utf8'));
  const { manifest, steps } = report;
  if (manifest?.strategy) {
    try {
      report.planning = JSON.parse(await readFile(join(folder, 'planner.json'), 'utf8'));
    } catch {
      report.planning = { memory: 'unverified' };
    }
  }
  check(
    manifest?.schema === 'playtest-observatory/browser-v1' &&
      Number.isInteger(steps) &&
      bounded(steps, 0, 2400) &&
      Number.isInteger(manifest.count) &&
      bounded(manifest.count, 1, 12) &&
      /^[a-f0-9-]{36}$/.test(manifest.id) &&
      typeof manifest.title === 'string' &&
      /^[a-f0-9]{64}$/.test(manifest.gameHash) &&
      /^[a-f0-9]{64}$/.test(manifest.policyHash) &&
      bounded(manifest.stepMs, 1, 2000) &&
      Number.isInteger(manifest.viewport?.width) &&
      Number.isInteger(manifest.viewport?.height) &&
      Array.isArray(report.history) &&
      report.history.length === steps + 1,
    'Invalid browser recording.'
  );
  report.history.forEach((frame, index) => frameShape(frame, index, manifest.count));
  const info = () => ({ ...manifest, archive: true, steps });
  return {
    info,
    report: () => report,
    close: async () => {},
    control: () => {
      throw Error('Invalid archive control.');
    },
    view: async (index) => {
      const t = index ?? steps;
      check(Number.isInteger(t) && bounded(t, 0, steps), 'Invalid frame.');
      const frame = JSON.parse(
        await readFile(join(folder, 'frame-' + String(t).padStart(5, '0') + '.json'), 'utf8')
      );
      frameShape(frame, t, manifest.count, true);
      return {
        manifest,
        frame,
        phase: 'recorded',
        latest: steps,
        problem: report.problem,
        ...(report.planning ? { planning: report.planning } : {}),
      };
    },
  };
}
