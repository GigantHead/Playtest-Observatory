import { BUILDS, HZ, round } from './course.mjs';
import { Session, settings } from './session.mjs';

// The operator chooses a behavior to examine, independently of the question about enjoyment.
// The first seed is held aside before ranking. It is never eligible as the stress case.
export const PROBE_METRICS = {
  crystals: 'Crystals',
  firstCrystals: 'Crystals on first approach',
  cleared: 'Cleared gates',
  crashes: 'Collisions',
  idleTicks: 'Waiting time (s)',
};
export const PROBE_POLICIES = ['search', 'neural', 'adapted'];
export const PROBE_PANELS = {
  original: 'Original and mixed training',
  goals: 'Varied profiles and explicit goals',
};
export const PANEL_SIZE = 24;
export const STUDY_LENGTH = 6;
export const STUDY_SECONDS = 25;
const side = (row, metric) => (metric === 'idleTicks' ? row.idleTicks / HZ : row[metric]);

export function probePlan(input) {
  const { seed, builds, profile, traits, skill, metric } = input;
  const panel = input.panel ?? 'original';
  if (
    typeof panel !== 'string' ||
    !Object.hasOwn(PROBE_PANELS, panel) ||
    !Object.hasOwn(PROBE_METRICS, metric) ||
    typeof metric !== 'string' ||
    !['0', '1', '2'].includes(skill) ||
    !Array.isArray(builds) ||
    builds.length !== 2 ||
    builds.some((b) => typeof b !== 'string' || !Object.hasOwn(BUILDS, b) || BUILDS[b].fault) ||
    !Number.isInteger(seed) ||
    !Array.isArray(traits)
  )
    throw Error('Invalid course selection.');
  const c = settings({ seed, count: 1, skill, profiles: [profile], traits: { [profile]: traits } });
  return { seed, builds: builds.slice(), profile, traits: c.traits[profile], skill, metric, panel };
}

export function probes(input) {
  const plan = probePlan(input);
  const { seed, builds, profile, traits, skill, metric } = plan;
  const rows = [];
  for (let i = 0; i <= PANEL_SIZE; i++) {
    // Separate sequence from the comparison panel. Same course for both sides and all controllers.
    const courseSeed = (seed + 17102731 + i * 196613) % 2147483648;
    const policies = plan.panel === 'goals' ? ['search', 'varied', 'guided'] : PROBE_POLICIES;
    const cases = policies.map((controller) => {
      const sides = builds.map((build) => {
        const [r] = new Session(
          {
            profiles: [profile],
            count: 1,
            seed: courseSeed,
            traits: { [profile]: traits },
            controller,
            skill,
            build,
            job: 'choice',
            length: STUDY_LENGTH,
            seconds: STUDY_SECONDS,
          },
          false
        )
          .advance(Infinity)
          .rows();
        return {
          value: round(side(r, metric)),
          crystals: r.crystals,
          offers: r.offers,
          cleared: r.cleared,
          firstCrystals: r.firstCrystals,
          crashes: r.crashes,
          waiting: round(r.idleTicks / HZ),
        };
      });
      return { controller, sides, delta: round(sides[1].value - sides[0].value) };
    });
    const ds = cases.map((c) => c.delta),
      min = Math.min(...ds),
      max = Math.max(...ds);
    rows.push({ seed: courseSeed, index: i, cases, split: min < 0 && max > 0, spread: round(max - min) });
  }
  const candidates = rows
    .slice(1)
    .sort((a, b) => Number(b.split) - Number(a.split) || b.spread - a.spread || a.index - b.index);
  return {
    plan,
    rows,
    control: rows[0],
    selected: candidates[0],
    opposite: candidates.filter((x) => x.split).length,
  };
}

// Regenerate the selection server-side. A user-supplied delta is never accepted as evidence.
export function selectedCase(input, seed, builds) {
  if (!input) return null;
  const { mode } = input;
  if (!['selected', 'control'].includes(mode)) throw Error('Unknown selection method.');
  const result = probes(input.plan);
  const example = result[mode];
  if (seed !== example.seed || result.plan.builds.some((b, i) => b !== builds[i]))
    throw Error('Selected course and recorded flight differ.');
  return { mode, plan: result.plan, example, candidates: PANEL_SIZE };
}
