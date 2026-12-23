import { axes, buildRoster, check } from './population.mjs';
import { goals } from './fieldwork.mjs';

export const studyModes = (study) => ['adaptive', 'fixed'].filter((m) => study[m]);
export const decided = (row) => ['restarted', 'stopped'].includes(row?.first);
export function selectPlayers(players, { filter = 'all', text = '', tier = '', goal = '' } = {}) {
  const search = text.trim().toLowerCase();
  return players.filter((p) => {
    if (tier && p.tier !== tier) return false;
    if (goal && p.initialGoal !== goal) return false;
    if (
      search &&
      (/^#?\d+$/.test(search)
        ? p.number !== Number(search.replace('#', ''))
        : ![p.card, p.name, p.lens, p.setting, goals[p.initialGoal]]
            .join(' ')
            .toLowerCase()
            .includes(search))
    )
      return false;
    const { adaptive: a, fixed: f } = p;
    const current = a || f;
    const resolved = (!a || decided(a)) && (!f || decided(f));
    switch (filter) {
      case 'changed':
        return a && f && resolved && a.first !== f.first;
      case 'both':
        return a && f && resolved;
      case 'open':
        return !resolved;
      case 'restarted':
      case 'stopped':
        return current.first === filter;
      case 'goals':
        return current.goals > 0;
      case 'technique':
        return current.recommendation != null;
      default:
        return true;
    }
  });
}
export const value = (player, mode, field) => {
  const metrics = player[mode]?.metrics;
  return metrics && Object.hasOwn(metrics, field) && Number.isFinite(metrics[field])
    ? metrics[field]
    : null;
};
export function metricStats(players, modes, field) {
  // Pair only observed measurements. A missing reading must not become a zero.
  const measured = players.filter((p) => modes.every((m) => value(p, m, field) !== null));
  const n = measured.length,
    means = {};
  for (const m of modes) means[m] = n ? measured.reduce((s, p) => s + value(p, m, field), 0) / n : null;
  const deltas =
    modes.length === 2 ? measured.map((p) => value(p, 'adaptive', field) - value(p, 'fixed', field)) : [];
  return {
    n,
    means,
    greater: deltas.filter((x) => x > 0).length,
    same: deltas.filter((x) => !x).length,
    lower: deltas.filter((x) => x < 0).length,
  };
}

// Preserve the whole group's offset, including a partial last group. Never
// move the selected player to a new seed or silently substitute another card.
export function rerunGroup(study, player, mode, cards, host) {
  check(
    host?.personas &&
      !host.archive &&
      study.gameHash === host.gameHash &&
      study.policyHash === host.policyHash &&
      study.revision === host.revision &&
      study.modelHash === host.personas.modelHash &&
      study.stepMs === host.stepMs,
    'study version. Open the matching game, controller and model'
  );
  check(
    studyModes(study).includes(mode) &&
      Number.isInteger(player?.number) &&
      player.number > 0 &&
      player.number <= study.profiles,
    'study player or mode'
  );
  const index = player.number - 1;
  const focus = index % study.config.count;
  const { config, lanes } = buildRoster(
    { ...study.config, adapt: mode === 'adaptive', offset: index - focus },
    cards,
    host.personas.limit
  );
  const p = lanes[focus];
  check(
    p &&
      p.number === player.number &&
      p.identity === player.identity &&
      p.key === player.card &&
      p.cell + 1 === player.cell &&
      p.skill === player.skill &&
      p.tier === player.tier &&
      config.seed + p.seedOffset === player.gameSeed &&
      axes.every((k) => p.initial[k] === player.initial[k]),
    'assigned player. Check the saved settings and model'
  );
  return { config, focus, size: lanes.length };
}
