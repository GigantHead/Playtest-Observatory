#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { lstat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { compact, createProject, diagnose, readProject, loadJson, version } from '../lib/project.mjs';
import { exportFiles, freeze, scoreFiles } from '../lib/player-files.mjs';
import { suitable, valid } from '../web/engine/participant.mjs';
import { csv } from '../web/engine/csv.mjs';

const help = `The Gauntlet ${version}   |   local browser playtesting

  gauntlet init <new-directory>
  gauntlet doctor [directory]
  gauntlet scan [directory] [--group N] [--record] [--out new-folder]
  gauntlet open [directory] [--no-open] [--port N] [--agents file] [--online]
                           [--study ID | --review scan-folder [--case N] | --example]
  gauntlet study [directory] [--record] [--out new-folder]
  gauntlet play [directory] --study ID [--no-open] [--port N]   (Garden Courier only)
  gauntlet freeze [directory] --study ID [--out new-folder]
  gauntlet score --forecast file --responses file-or-folder [--source game-events|self-report]
                 [--profile slug] [--out new-folder]

Use --json for machine output. The project defaults to the current directory.
Scan and study always include Native and Scout. Add --planner ollama=model:tag
or --agents profiles.json --planner local-id for extra local comparisons.
Repeat --planner for more local models or --responses for more answer files.
Only open --online enables optional remote models, with per-run confirmation.
Scan exits 2 when a metric rule or pilot alert fails. Errors exit 1.

Projects run a trusted JavaScript pilot. Review its code first.
Keep .gauntlet, recordings, reports and participant files private.
Run from a source checkout with npm run gauntlet -- <command>.
`;
const flags = {
  init: [],
  doctor: [],
  play: ['no-open', 'port', 'study'],
  scan: ['group', 'out', 'record', 'agents', 'planner'],
  open: ['no-open', 'port', 'agents', 'online', 'study', 'review', 'case', 'example'],
  study: ['agents', 'planner', 'record', 'out'],
  freeze: ['study', 'out'],
  score: ['forecast', 'responses', 'source', 'profile', 'out'],
};
const switches = ['record', 'no-open', 'online', 'example', 'json'];
const json = process.argv.includes('--json');
const say = (...lines) => {
  if (!json) console.log(...lines);
};
const log = (s) => {
  if (!json) console.error(s);
};
const output = (x) => {
  if (json) console.log(JSON.stringify(x));
};
const agents = (v) => (v.agents ? resolve(v.agents) : undefined);
const planners = (v) =>
  (v.planner || []).map((x) => {
    const [id, model, ...rest] = x.split('=');
    valid(
      /^[a-z][a-z0-9_-]{0,38}$/.test(id) &&
        !['native', 'scout'].includes(id) &&
        !rest.length &&
        model !== '',
      'planner. Use a local ID or ollama=model:tag. Native and Scout are already included'
    );
    return { id, model };
  });
function parse() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) {
    console.log(help);
    return;
  }
  if (args.includes('--version') || args.includes('-v')) {
    console.log(version);
    return;
  }
  const command = args.shift();
  valid(Object.hasOwn(flags, command), 'command. Run gauntlet --help');
  const options = Object.fromEntries(
    [...flags[command], 'json'].map((k) => [
      k,
      { type: switches.includes(k) ? 'boolean' : 'string', multiple: ['planner', 'responses'].includes(k) },
    ])
  );
  const {
    values: v,
    positionals,
    tokens,
  } = parseArgs({ args, allowPositionals: true, options, tokens: true });
  valid(
    positionals.length <= (command === 'score' ? 0 : 1) && (command !== 'init' || !!positionals[0]),
    'directory. See gauntlet --help'
  );
  const seen = new Set();
  for (const t of tokens.filter((t) => t.kind === 'option')) {
    valid(!seen.has(t.name) || options[t.name].multiple, 'repeated option');
    if (t.value !== undefined) valid(!!t.value.trim() && !t.value.startsWith('--'), 'option value');
    seen.add(t.name);
  }
  return { command, v, directory: positionals[0] || '.' };
}
function describe(bundle) {
  say('Study ' + bundle.study);
  say(
    'Forecast ready for ' +
      bundle.ready.length +
      ' starting activities from ' +
      bundle.profiles +
      ' simulated players.'
  );
  if (!bundle.ready.length)
    say(
      'Increase supported players per activity or allow more time for a real decision before collecting answers.'
    );
  say('Forecast, coverage, game invitation and offline form in ' + bundle.folder);
  output(bundle);
}
async function target(v, meta) {
  valid(
    Number(!!v.study) + Number(!!v.review) + Number(!!v.example) <= 1 && (!v.case || v.review),
    'open selection'
  );
  if (v.study) {
    valid(suitable(v.study), 'study ID');
    return '/live.html?view=validation&study=' + v.study;
  }
  if (v.example) return '/live.html?view=validation&example=1';
  if (!v.review) return '/live.html';
  const report = await loadJson(join(resolve(v.review), 'summary.json'), 128 * 1024 ** 2);
  const idx = Number(v.case ?? 1) - 1;
  valid(
    report.schema === 'the-gauntlet/scan/1' &&
      report.game === meta.gameHash &&
      report.pilot === meta.policyHash &&
      report.record &&
      Number.isInteger(idx) &&
      idx >= 0,
    'review. Select a scan saved with --record for this game and pilot'
  );
  const target =
    report.priority?.[idx]?.replay ?? (idx === 0 ? report.comparisons?.[0]?.rows?.[0]?.replay : null);
  valid(
    typeof target === 'string' &&
      /^\/live\.html\?view=results&recording=[a-f0-9-]{36}&compare=[a-f0-9-]{36}&screen=\d{1,2}&step=\d{1,4}$/.test(
        target
      ),
    'case. Check the scan priority list'
  );
  return target;
}
async function display(project, v) {
  const { openGame } = await import('../lib/bridge.mjs');
  const { serve, launch } = await import('../server.mjs');
  const port = Number(v.port ?? 0);
  valid(Number.isInteger(port) && port >= 0 && port <= 65535, 'port');
  const bridge = await openGame({ ...project, agents: agents(v), online: v.online === true });
  try {
    const endpoint = await target(v, bridge.info());
    const app = await serve({ port, dir: project.dir, bridge });
    const url = app.origin + endpoint;
    const quit = async () => {
      await app.close();
      process.exit(0);
    };
    for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, quit);
    output({ url, online: !!v.online });
    say('The Gauntlet  ' + url);
    say(
      v.online
        ? 'Remote options enabled. Review the recipient and per-run request limit.'
        : 'Local only. Press Ctrl+C to stop.'
    );
    if (!v['no-open']) launch(url);
  } catch (e) {
    await bridge.close();
    throw e;
  }
}
async function screen(project, v, signal) {
  const { scan, junit, scanRows } = await import('../lib/scan.mjs');
  const result = await scan(project, {
    group: v.group === undefined ? null : Number(v.group),
    record: !!v.record,
    agents: agents(v),
    planners: planners(v),
    signal,
    progress: (x) =>
      log(
        'Group ' + x.group + '/' + x.groups + ' · ' + x.controller + ' · ' + x.played + ' simulated players'
      ),
  });
  const folder = resolve(v.out || join(project.base, 'scans', result.id));
  await exportFiles(folder, {
    'summary.json': compact(result),
    'players.csv': csv(scanRows(result)),
    'junit.xml': junit(result),
  });
  if (!result.ok) process.exitCode = 2;
  output({ folder, result });
  say(
    (result.ok ? 'PASS' : 'CHECK FAILED') +
      ' · ' +
      result.profiles +
      ' simulated players per controller · ' +
      result.title
  );
  for (const [i, c] of result.controllers.entries()) {
    say(
      '  ' +
        c.label +
        ' · ' +
        c.retries +
        '/' +
        c.resolved +
        ' retries · ' +
        c.alerts +
        ' alerts' +
        (i ? ' · ' + result.changed[i - 1] + ' players used different controls vs Native' : '')
    );
    for (const t of c.checks)
      say(
        '    ' +
          (t.ok ? 'PASS ' : 'FAIL ') +
          t.metric +
          ' · ' +
          t.pass +
          '/' +
          t.total +
          ' in range · ' +
          t.missing +
          ' missing'
      );
  }
  if (result.unsupported.length)
    say('Partial pilot support for card IDs ' + result.unsupported.join(', ') + '.');
  say('Scan report, CSV and JUnit in ' + folder);
  if (result.review.ranked.length > 1)
    say(
      'For a 20% budget rounded up to whole groups, review group(s) ' +
        result.review.selected.join(', ') +
        '. Review a random sample too.'
    );
  const lead = result.priority[0];
  if (lead) {
    say(
      'Review group ' +
        lead.group +
        ', seat ' +
        lead.seat +
        ' · ' +
        lead.profile +
        ' · ' +
        lead.cause +
        ' · board ' +
        lead.seed +
        '.'
    );
    if (!result.record)
      say(
        'Rerun with --group ' +
          lead.group +
          ' --record to see this group. Add a local --planner for deeper review.'
      );
  } else say('No differences or issues flagged at the first ending or cutoff.');
  if (result.record) say('Use open with --review "' + folder + '" to inspect paired recordings.');
}

async function main() {
  const parsed = parse();
  if (!parsed) return;
  const { directory, command, v } = parsed;
  // Fail before an expensive scan or study. Creation is checked again at write.
  if (v.out) {
    const exists = await lstat(resolve(v.out)).catch((e) => {
      if (e.code !== 'ENOENT') throw e;
      return null;
    });
    if (exists) throw Error('Output already exists. Choose a new --out directory. Nothing was replaced.');
  }
  if (command === 'init') {
    const created = await createProject(directory);
    say(
      'Created ' +
        created.root +
        ' with ' +
        created.profiles +
        ' players. Next run gauntlet doctor "' +
        directory +
        '".'
    );
    return output(created);
  }
  if (command === 'score') {
    const data = await scoreFiles({
      inputs: v.responses,
      forecast: v.forecast,
      output: v.out,
      source: v.source,
      profile: v.profile,
    });
    const r = data.result;
    say(
      r.source +
        ' · ' +
        r.scores[0].n +
        ' scored / ' +
        r.selection +
        ' selected · ' +
        r.excluded +
        ' excluded'
    );
    if (!r.scores[0].n)
      say(
        'No matching first decisions. Check --source, starting activity, supported coverage and consent.'
      );
    else
      for (const row of r.scores)
        say(
          '  ' +
            row.label +
            (row.kind === 'pooled' ? ' · pooled' : '') +
            '   ' +
            row.brier.toFixed(4) +
            ' mean squared error'
        );
    say('Private aggregate JSON and CSV in ' + data.folder);
    return output(data);
  }
  const project = await readProject(directory);
  if (command === 'open') return display(project, v);
  if (command === 'play') {
    const { samplePlayer } = await import('../lib/garden-player.mjs');
    const { launch } = await import('../server.mjs');
    const port = Number(v.port ?? 0);
    valid(Number.isInteger(port) && port >= 0 && port <= 65535, 'port');
    const player = await samplePlayer(project, v.study, port);
    output({ url: player.origin });
    say('Garden Courier · ' + player.origin + ' · press Ctrl+C to stop.');
    for (const sig of ['SIGINT', 'SIGTERM'])
      process.once(sig, async () => {
        await player.close();
        process.exit(0);
      });
    if (!v['no-open']) launch(player.origin);
    return;
  }
  if (command === 'doctor') {
    const d = await diagnose(project);
    say('PASS · ' + d.title + ' · browser ' + d.browser + ' · Node ' + d.node);
    say(d.ticks + ' ticks · ' + d.metrics.join(', '));
    say(
      d.profiles +
        ' simulated players in ' +
        d.groups +
        ' group(s) · ' +
        d.unsupported.length +
        ' partial profiles.'
    );
    for (const warning of d.warnings) say('Check ' + warning);
    return output(d);
  }
  if (command === 'freeze') return describe(await freeze(project, v.study, v.out));
  const controller = new AbortController();
  const cancel = () => controller.abort();
  process.once('SIGINT', cancel);
  process.once('SIGTERM', cancel);
  try {
    if (command === 'scan') return await screen(project, v, controller.signal);
    const { study } = await import('../tools/agent-study.mjs');
    const result = await study(
      {
        ...project,
        record: !!v.record,
        agents: agents(v),
        planners: [{ id: 'scout' }, ...planners(v)],
        signal: controller.signal,
      },
      (p) =>
        log(
          p.plan
            ? 'Study ' + p.plan.id
            : p.done + ' / ' + p.total + ' simulated sessions · group ' + p.group + ' · ' + p.key
        )
    );
    return describe(await freeze(project, result.result.id, v.out));
  } finally {
    process.off('SIGINT', cancel);
    process.off('SIGTERM', cancel);
  }
}
main().catch((e) => {
  const message =
    e.name === 'AbortError' ? 'Stopped by request. Incomplete sessions cannot be scored.' : e.message;
  let hint = 'Check the command with gauntlet --help.';
  if (message.includes('gauntlet.json'))
    hint = 'Pass your project folder or run gauntlet init my-test in its parent.';
  if (message.includes('compatible Chrome'))
    hint = 'Install Chrome or Edge, or run npx playwright install chromium.';
  if (message.includes('hooks') || message.includes('pilot'))
    hint = 'Compare your game and pilot with the starter and docs/adapter.md.';
  if (e.code === 'EADDRINUSE') hint = 'Omit --port for an available loopback port.';
  if (json) console.log(JSON.stringify({ error: message, hint }));
  else console.error('The Gauntlet · ' + message + '\n' + hint);
  process.exitCode = 1;
});
