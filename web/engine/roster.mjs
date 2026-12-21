import { JOBS, CONTROLLERS, PROFILES, agents, LEARNED } from './pilots.mjs';

export function compatible(controller, job) {
  if (LEARNED.includes(controller)) return ['choice', 'opening'].includes(job);
  return true;
}

// A roster contains only bounded labels and enumerated local actions. No script, prompt or link.
export function validateRoster(raw, count) {
  if (!Array.isArray(raw) || raw.length !== count || count < 1 || count > 12)
    throw Error('One role per pilot is required.');
  const names = new Set();
  return raw.map((row, i) => {
    if (!row || Object.keys(row).sort().join(',') !== 'controller,job,name')
      throw Error('Use only name, controller and job for pilot ' + (i + 1) + '.');
    const { name, controller, job } = row;
    if (
      typeof name !== 'string' ||
      !/^[\p{L}\p{N}][\p{L}\p{N} -]{0,11}$/u.test(name) ||
      name !== name.trim()
    )
      throw Error('Pilot ' + (i + 1) + ' needs a short name of 1–12 letters, digits, spaces or hyphens.');
    if (names.has(name.toLowerCase())) throw Error('Use a different name for each pilot.');
    names.add(name.toLowerCase());
    if (
      typeof controller !== 'string' ||
      !Object.hasOwn(CONTROLLERS, controller) ||
      typeof job !== 'string' ||
      !Object.hasOwn(JOBS, job)
    )
      throw Error('Unknown local controller or role for ' + name + '.');
    if (!compatible(controller, job))
      throw Error('Use Audience behavior or First encounter for the neural pilot ' + name + '.');
    if (['idle', 'direct', 'random'].includes(controller) && job !== 'choice')
      throw Error(
        'Baseline ' + name + ' ignores test roles. Select Audience behavior or a different controller.'
      );
    return { name, controller, job };
  });
}
export function parseRoster(input, count) {
  if (typeof input !== 'string' || input.length > 3500) throw Error('Paste a short roster as JSON.');
  let list;
  try {
    list = JSON.parse(input);
  } catch {
    throw Error('Paste only a JSON array of roles.');
  }
  return validateRoster(list, count);
}
export function rosterDraft(config) {
  const panel = agents({ ...config, roster: [] });
  const mapped = panel.map((a) => PROFILES[a.key].short + '/' + a.skill).join(',');
  const draft = `Design a Sky Relay playtest roster. Pilots steer through moving gaps and may collect crystals. Return only a JSON array of ${config.count} objects. Each has exactly {"name":"Kite","controller":"search","job":"choice"}. Use unique names of 1-12 letters or digits. Match this order (audience/control skill 0 new, 1 practiced, 2 expert): ${mapped}. Mix useful specialties. search and reflex can use choice (audience behavior), action (gate timing), route (crystals), input (reversals), edges (boundaries), retry (recovery) or opening (new players). neural, adapted, varied and guided imitate search and allow choice or opening only. direct, random and idle are baselines with choice only. No code or commentary.`;
  if (draft.length > 1000) throw Error('Roster draft exceeds the link limit.');
  return { draft };
}

export function mixed(config) {
  return Boolean(
    config.roster?.length && new Set(config.roster.map((r) => r.controller + '/' + r.job)).size > 1
  );
}
export const describePanel = (config) => {
  if (mixed(config)) return 'Individual assignments';
  const { controller, job } = config.roster?.[0] ?? config;
  return CONTROLLERS[controller] + ' · ' + JOBS[job];
};
