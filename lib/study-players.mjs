import { readFile, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { validateMix, check, mixSeed, axes } from '../web/engine/population.mjs';
import { validTerms } from '../web/engine/retry-weights.mjs';
import { twin } from '../web/engine/matched.mjs';
import { summarizePool } from '../web/engine/cohort.mjs';

// Only read the numbered groups of an already verified, finished study. Never
// return directory paths, arbitrary group content or browser captures to the UI.
const valid = (ok) => check(ok, 'cohort group. Check the original files for this completed study');
const eligible = (x) => x === 'restarted' || x === 'stopped';
const index = (x, total) => Number.isSafeInteger(x) && x >= 0 && x <= total;

function observation(row, m, lane, num, mode) {
  const p = m.personas.lanes[lane],
    seed = m.seed + p.seedOffset;
  valid(
    row &&
      p &&
      p.number === num &&
      row.number === num &&
      row.mode === mode &&
      p.identity === mixSeed(m.seed, num + 50) &&
      row.identity === p.identity &&
      p.key === row.card &&
      p.cell + 1 === row.cell &&
      p.lens === row.lens &&
      p.knob === row.setting &&
      p.tier === row.tier &&
      p.name === row.name &&
      p.skill === row.skill &&
      row.gameSeed === seed &&
      same(p.initial, row.initial) &&
      p.adapt === (mode === 'adaptive')
  );
  valid(
    axes.includes(row.initialGoal) &&
      axes.includes(row.finalGoal) &&
      index(row.goals, m.steps + 1) &&
      index(row.activeSteps, m.steps) &&
      (row.firstDifferentRecommendation == null ||
        index(row.firstDifferentRecommendation, row.activeSteps)) &&
      (eligible(row.first) || ['pending', 'unreached'].includes(row.first))
  );
  if (row.first === 'unreached') valid(row.firstAt === null && row.firstMs === null);
  else valid(index(row.firstAt, row.activeSteps) && Number.isFinite(row.firstMs));
  if (row.firstTerms != null)
    valid(validTerms({ first: row.first, margin: row.margin, terms: row.firstTerms }));
  valid(
    Number.isFinite(row.ms) &&
      Number.isFinite(row.skillGain) &&
      Number.isFinite(row.peakFriction) &&
      Number.isInteger(row.discoveries) &&
      row.discoveries >= 0 &&
      Number.isSafeInteger(seed) &&
      axes.every((k) => Number.isFinite(row.initial?.[k]) && Number.isFinite(row.final?.[k]))
  );
  // Use a player's first ending, even when they started a much better run
  // later. An unfinished player contributes the last observed measurement.
  const metrics = row.first === 'unreached' ? row.metrics : row.firstMetrics;
  valid(
    !!metrics &&
      typeof metrics === 'object' &&
      !Array.isArray(metrics) &&
      Object.keys(metrics).length <= 14 &&
      Object.values(metrics).every(Number.isFinite)
  );
  return {
    first: row.first,
    firstMs: row.firstMs,
    ms: row.ms,
    margin: row.margin,
    terms: row.firstTerms ?? null,
    driver: row.driver,
    goals: row.goals,
    finalGoal: row.finalGoal,
    skillGain: row.skillGain,
    peakFriction: row.peakFriction,
    discoveries: row.discoveries,
    metrics,
    recommendation: row.firstDifferentRecommendation ?? null,
    final: row.final,
  };
}
export async function studyPlayers(folder, summary) {
  const config = validateMix(summary.config),
    n = config.pool || config.count;
  valid(n === summary.profiles && config.offset === 0);
  const modes = summary.matched ? ['adaptive', 'fixed'] : [config.adapt ? 'adaptive' : 'fixed'];
  const players = [],
    totals = [];
  for (let offset = 0; offset < n; offset += config.count) {
    const group = 1 + offset / config.count;
    const path = join(folder, 'group-' + String(group).padStart(5, '0') + '.json');
    const file = await lstat(path);
    valid(file.isFile() && file.size <= 4 * 1024 * 1024);
    const { manifests, rows, pairs } = JSON.parse(await readFile(path, 'utf8'));
    const width = Math.min(config.count, n - offset);
    valid(manifests.length === modes.length && rows.length === width * modes.length);
    for (const [i, m] of manifests.entries()) {
      const adapt = modes[i] === 'adaptive';
      valid(
        !m.replayOf &&
          m.count === width &&
          m.steps === config.steps &&
          m.seed === config.seed &&
          m.gameHash === summary.gameHash &&
          m.policyHash === summary.policyHash &&
          m.revision === summary.revision &&
          m.stepMs === summary.stepMs &&
          m.personas?.modelHash === summary.modelHash &&
          m.personas.lanes.length === width &&
          same(m.personas.config, { ...config, offset, adapt })
      );
    }
    if (summary.matched) valid(pairs.length === width && twin(...manifests));
    for (let lane = 0; lane < width; lane++) {
      const number = offset + lane + 1;
      const {
        identity,
        card,
        name,
        cell,
        lens,
        setting,
        gameSeed,
        tier,
        skill,
        partial,
        initial,
        initialGoal,
      } = rows[lane];
      const player = {
        number,
        identity,
        card,
        name,
        cell,
        lens,
        setting,
        gameSeed,
        tier,
        skill,
        partial,
        initial,
        initialGoal,
      };
      for (const [i, mode] of modes.entries()) {
        const row = rows[i * width + lane];
        valid(row.initialGoal === initialGoal);
        player[mode] = observation(row, manifests[i], lane, number, mode);
      }
      if (summary.matched) {
        const p = pairs[lane];
        valid(
          p.number === number &&
            p.id === lane &&
            p.adaptive === player.adaptive.first &&
            p.fixed === player.fixed.first &&
            p.paired === (eligible(p.adaptive) && eligible(p.fixed)) &&
            index(p.shared, config.steps) &&
            index(p.changed, p.shared) &&
            (p.changed === 0 ? p.firstInput === null : index(p.firstInput, p.shared) && p.firstInput > 0)
        );
        player.firstInput = p.firstInput;
      }
      players.push(player);
    }
    // Keep only the fields used for cross-checking the published totals.
    totals.push({
      pairs,
      rows: rows.map(
        ({
          number,
          mode,
          first,
          card,
          tier,
          initialGoal,
          goals,
          starts,
          techniques,
          firstDifferentRecommendation,
        }) => ({
          number,
          mode,
          first,
          card,
          tier,
          initialGoal,
          goals,
          starts,
          techniques: !!techniques,
          firstDifferentRecommendation,
        })
      ),
    });
  }
  const sums = summarizePool(totals, config, !!summary.matched);
  for (const [key, value] of Object.entries(sums)) valid(same(summary[key], value));
  return players;
}
