// Additional synthetic experiments. Independent player evidence is never inferred here.
import assert from 'node:assert/strict';
import { writeFile, mkdir } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HZ, course, startState, tick, round, ENGINE } from '../web/engine/course.mjs';
import { Session, settings, playback } from '../web/engine/session.mjs';
import { agents, decide } from '../web/engine/pilots.mjs';
import { difference, mean, quantile } from '../web/engine/analysis.mjs';

// Preserve the original benchmark set when adding controllers.
const policies = ['search', 'neural', 'reflex', 'direct', 'random', 'idle'];
const variants = ['standard', 'precise', 'swift', 'rush'];
const profileKeys = settings().profiles;
const groups = ['all', ...profileKeys, 'skill0', 'skill1', 'skill2'];
const endpoints = {
  finish: (r) => 100 * Number(r.finished),
  crystals: (r) => r.crystals,
  crashes: (r) => r.crashes,
  waiting: (r) => r.idleTicks / HZ,
  gates: (r) => r.cleared,
  movement: (r) => r.verticalTravel,
};

export function seeds(n = 64) {
  const seen = new Set(),
    test = [];
  for (const [start, size] of [
    [10000, 64],
    [30000, 8],
    [70000, n],
  ]) {
    for (let i = 0; i < size; i++) {
      const seed = start + i * 100003;
      for (const s of new Set(agents(settings({ seed })).map((a) => a.seed))) {
        assert.ok(!seen.has(s));
        seen.add(s);
      }
      if (start === 70000) test.push(seed);
    }
  }
  return test;
}
function group(a, k) {
  return k === 'all' || k === a.audience || k === 'skill' + a.skill;
}
function logBin(map, k, d) {
  const current = (map[k] ??= { n: 0, matches: 0, routeMatches: 0 });
  current.n++;
  current.matches += +d.move;
  current.routeMatches += +d.seek;
}
function scoreBuckets(counts) {
  return Object.fromEntries(
    Object.entries(counts).map(([k, v]) => [
      k,
      {
        ...v,
        commandPct: round((100 * v.matches) / v.n),
        routePct: round((100 * v.routeMatches) / v.n),
      },
    ])
  );
}

function fidelity(blocks) {
  const counts = {},
    swapped = {},
    equalized = {};
  const profileValues = settings().traits;
  for (const seed of blocks)
    for (const build of variants) {
      const panel = agents(settings({ seed, build }));
      for (const a of panel)
        for (const driver of ['search', 'neural']) {
          const s = startState(),
            level = course(a.seed, build);
          let wait = 0,
            move = 0;
          while (!s.finished && s.t < 75 * HZ) {
            if (!s.wait && wait <= 0) {
              const teacher = decide(s, level, a),
                neural = decide(s, level, { ...a, controller: 'neural' });
              const active = driver === 'search' ? teacher : neural;
              wait = active.ticks;
              move = active.move;
              const results = { neural };
              if (driver === 'search') {
                for (const other of ['reflex', 'direct'])
                  results[other] = decide(s, level, { ...a, controller: other });
                if (build === 'standard') {
                  for (const key of profileKeys.filter((k) => k !== a.key)) {
                    const override = decide(s, level, { ...a, key, values: profileValues[key] });
                    const same = decide(s, level, { ...a, key, values: a.values });
                    const pair = [key, a.key].sort().join('_');
                    for (const [map, alternative] of [
                      [swapped, override],
                      [equalized, same],
                    ]) {
                      const d = {
                        move: teacher.intended === alternative.intended,
                        seek: teacher.seeking === alternative.seeking,
                      };
                      logBin(map, pair, d);
                      if (teacher.crystalVisible) logBin(map, pair + '-offer', d);
                    }
                  }
                }
              }
              for (const [key, pred] of Object.entries(results)) {
                const d = {
                  move: teacher.intended === pred.intended,
                  seek: teacher.seeking === pred.seeking,
                };
                for (const g of ['all', a.key, 'skill' + a.skill])
                  logBin(counts, [build, driver, key, g].join('/'), d);
              }
            }
            tick(s, level, move);
            wait = s.wait ? 0 : wait - 1;
          }
        }
    }
  for (const v of Object.values(equalized)) assert.equal(v.matches, v.n);
  return {
    agreement: scoreBuckets(counts),
    swapped: scoreBuckets(swapped),
    equalProfiles: scoreBuckets(equalized),
  };
}

function behavior(blocks) {
  const data = {},
    means = {},
    effects = {},
    drift = {};
  for (const controller of policies) {
    for (const build of variants) {
      const label = controller + '/' + build;
      const rows = blocks.map((seed) =>
        new Session({ seed, controller, build }, false).advance(Infinity).rows()
      );
      for (const g of groups) {
        const key = label + '/' + g;
        const values = (data[key] = {});
        means[key] = {};
        for (const [metric, score] of Object.entries(endpoints)) {
          const v = (values[metric] = rows.map((block) =>
            mean(block.filter((r) => group(r, g)).map(score))
          ));
          means[key][metric] = round(mean(v));
          if (build !== 'standard') {
            const ref = data[controller + '/standard/' + g][metric];
            const diffs = v.map((z, i) => z - ref[i]);
            (effects[key] ??= {})[metric] = difference(diffs);
            if (controller !== 'search') {
              const base = data['search/standard/' + g][metric],
                target = data['search/' + build + '/' + g][metric];
              const gap = diffs.map((d, i) => d - (target[i] - base[i]));
              const a = mean(diffs),
                b = mean(target) - mean(base);
              const tolerance = metric === 'finish' ? 1 : 0.01;
              (drift[key] ??= {})[metric] = {
                ...difference(gap),
                reverse: Math.abs(a) > tolerance && Math.abs(b) > tolerance && a * b < 0,
              };
            }
          }
        }
      }
    }
  }
  return { means, effects, drift };
}

export function challenges(blocks) {
  const result = {};
  for (const controller of [...policies, 'targeted-retry']) {
    for (const build of ['standard', 'double', 'wall', 'stall']) {
      const code = { double: 'score', wall: 'opening', stall: 'recovery' }[build];
      const test = {
        flights: 0,
        exposed: 0,
        flagged: 0,
        missedAfterExposure: 0,
        falseAlerts: 0,
        verified: 0,
        reproduced: 0,
      };
      const delays = [];
      for (const seed of blocks) {
        const config =
          controller === 'targeted-retry'
            ? { seed, controller: 'search', job: 'retry', build }
            : { seed, build, controller };
        const session = new Session(config).advance(Infinity);
        const r = session.snapshot();
        assert.ok(playback(r).verify(true));
        test.verified++;
        const repeated = new Session(config).advance(Infinity).snapshot();
        assert.deepEqual(r.events, repeated.events);
        assert.deepEqual(r.results, repeated.results);
        test.reproduced++;
        for (const l of session.lanes) {
          const log = r.events.filter((e) => e.agent === l.a.id);
          const point = log.find((e) =>
            build === 'double'
              ? e.type === 'gate' && e.data.gate === 2
              : build === 'wall'
                ? e.type === 'entry' && e.data.gate === 3
                : build === 'stall'
                  ? e.type === 'retry'
                  : false
          );
          const found = l.signals.find((e) => e.data.code === code);
          if (point) test.exposed++;
          if (found) {
            assert.ok(point);
            test.flagged++;
            delays.push(found.t - point.t);
          }
          if (point && !found) test.missedAfterExposure++;
          test.falseAlerts += l.signals.filter((e) => e.data.code !== code).length;
          test.flights++;
        }
      }
      test.delayMedianTicks = quantile(delays, 0.5);
      result[controller + '/' + build] = test;
    }
  }
  return result;
}

export function benchmark(quick = false) {
  const blocks = seeds(quick ? 3 : 64);
  console.log('Comparing commands on the same observations.');
  const imitation = fidelity(blocks);
  console.log('Comparing outcomes and changes across matched seed blocks.');
  const episodes = behavior(blocks);
  const faults = challenges(blocks.slice(0, quick ? 1 : 8));
  return { engine: ENGINE, blocks, variants, policies, imitation, episodes, faults };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { values } = parseArgs({ options: { quick: { type: 'boolean' }, out: { type: 'string' } } });
  const result = benchmark(values.quick);
  const out = resolve(values.out ?? 'artifacts');
  await mkdir(out, { recursive: true });
  await writeFile(join(out, 'benchmark.json'), JSON.stringify(result, null, 2) + '\n');
  console.log('Test decisions', result.imitation.agreement['standard/search/neural/all']);
  for (const k of policies) console.log(k, result.episodes.means[k + '/standard/all']);
  console.log('Full results written to', join(out, 'benchmark.json'));
}
