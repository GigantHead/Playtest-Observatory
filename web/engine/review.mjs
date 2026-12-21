import { BUILDS } from './course.mjs';
import { PROFILES } from './pilots.mjs';

export const REVIEW_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['run', 'verdict', 'evidence', 'observation', 'next'],
  properties: {
    run: { type: 'string' },
    verdict: { type: 'string', enum: ['investigate', 'watch', 'uncertain'] },
    evidence: { type: 'array', items: { type: 'string' } },
    observation: { type: 'string' },
    next: { type: 'string' },
  },
};
export const REVIEW_INSTRUCTION =
  'Simulated play. State only what was measured, then one test. No causal or enjoyment claims. Cite only listed event IDs. Use investigate only with a finding ID, otherwise watch or uncertain. A crash is legal. A clear earns 100 regardless of margin.';

function eventFact(e) {
  const a = 'P' + (e.agent + 1);
  const n = e.data.gate ? ' G' + e.data.gate : '';
  const detail =
    e.type === 'finding'
      ? ' ' + e.data.code + ' expected ' + e.data.expected + ' got ' + e.data.observed
      : ['gate', 'crash'].includes(e.type)
        ? ' margin ' + e.data.margin + 'px'
        : e.type === 'retry'
          ? ' waited ' + e.data.ticks + ' ticks'
          : '';
  return e.id + ' ' + a + ' t' + e.t + ' ' + (e.type === 'entry' ? 'approach' : e.type) + n + detail;
}

// Intentionally omit question text, private game data, files, model keys and free-form messages.
export function packet(run) {
  const f = run.events.filter((e) => e.type === 'finding');
  const select = [];
  const use = (e) => {
    if (e && !select.includes(e) && select.length < 4) select.push(e);
  };
  use(f[0]);
  if (f.length) use(run.events.find((e) => e.id === f[0].data.source));
  for (const kind of ['crash', 'retry', 'crystal', 'gate', 'finish'])
    use(run.events.find((e) => e.type === kind));
  for (const e of run.events) if (e.type !== 'decision') use(e);
  const blocks = run.config.profiles.map((key) => {
    const rows = run.results.filter((r) => r.audience === key);
    const total = (k) => rows.reduce((n, r) => n + Number(r[k]), 0);
    return (
      PROFILES[key].short +
      ' ' +
      rows.length +
      ' pilots, ' +
      total('cleared') +
      '/' +
      total('attempts') +
      ' gates, ' +
      total('crystals') +
      '/' +
      total('offers') +
      ' crystals'
    );
  });
  const runID = run.id.slice(0, 8) + '-' + run.ticks;
  // Withhold the version label so a reviewer cannot simply read a fault name.
  const summary =
    'Run ' +
    runID +
    '. Sky Relay, seed ' +
    run.config.seed +
    ', 30 ticks/s. Retry rule ' +
    BUILDS[run.config.build].wait +
    ' ticks. ' +
    blocks.join('. ') +
    '. ' +
    select.map(eventFact).join('. ') +
    '.';
  const draft =
    REVIEW_INSTRUCTION +
    ' ' +
    summary +
    ' Return only JSON {"run":"' +
    runID +
    '","verdict":"...","evidence":["event ID"],"observation":"...","next":"..."}. Pick one verdict.';
  if (draft.length > 1000) throw Error('Review packet exceeds deep link budget.');
  return {
    runID,
    ids: select.map((e) => e.id),
    findingIDs: select.filter((e) => e.type === 'finding').map((e) => e.id),
    facts: select.map((e) => ({ id: e.id, text: eventFact(e) })),
    summary,
    draft,
  };
}

export function botLink(packet, id = '') {
  const bot = id.trim();
  if (!/^[a-zA-Z0-9_-]{0,128}$/.test(bot)) throw Error('Enter only the bot ID from its link.');
  const q = new URLSearchParams();
  if (bot) q.set('id', bot);
  q.set('text', packet.draft);
  return 'grokbot://app/v1/prompt?' + q.toString().replaceAll('+', '%20');
}

export function checkReview(v, p) {
  if (
    !v ||
    typeof v !== 'object' ||
    Object.keys(v).sort().join(',') !== 'evidence,next,observation,run,verdict'
  )
    throw Error('Expected run, verdict, evidence, observation and next.');
  if (v.run !== p.runID) throw Error('This response belongs to another recording.');
  if (!REVIEW_SCHEMA.properties.verdict.enum.includes(v.verdict)) throw Error('Invalid verdict.');
  if (
    !Array.isArray(v.evidence) ||
    v.evidence.length > p.ids.length ||
    !v.evidence.every((id) => p.ids.includes(id)) ||
    new Set(v.evidence).size !== v.evidence.length ||
    (v.verdict !== 'uncertain' && v.evidence.length === 0)
  )
    throw Error('Use the supplied evidence IDs. Uncertain can have no evidence.');
  if (v.verdict === 'investigate' && !v.evidence.some((id) => p.findingIDs.includes(id)))
    throw Error(
      'Use investigate only when citing a supplied rule finding. Otherwise use watch or uncertain.'
    );
  for (const field of ['observation', 'next']) {
    const value = v[field];
    if (typeof value !== 'string' || !value.trim() || value.length > 800)
      throw Error('Use 1–800 characters in ' + field + '.');
    if ((value.match(/\bE[0-9]+\b/g) || []).some((id) => !v.evidence.includes(id)))
      throw Error('Statement cites an event missing from the evidence list.');
  }
  return v;
}

export function localReview(run, p = packet(run)) {
  const events = run.events.filter((e) => p.ids.includes(e.id));
  const finding = events.find((e) => e.type === 'finding');
  const crash = events.find((e) => e.type === 'crash');
  const gate = events.find((e) => e.type === 'gate');
  const example = finding || crash || gate;
  return checkReview(
    {
      run: p.runID,
      evidence: example ? [example.id] : [],
      verdict: finding ? 'investigate' : example ? 'watch' : 'uncertain',
      observation: finding
        ? finding.title +
          '. Expected ' +
          finding.data.expected +
          ', observed ' +
          finding.data.observed +
          '.'
        : crash
          ? 'Pilot ' +
            (crash.agent + 1) +
            ' missed gate ' +
            crash.data.gate +
            ' by ' +
            Math.abs(crash.data.margin) +
            ' px.'
          : gate
            ? 'Pilot ' +
              (gate.agent + 1) +
              ' cleared gate ' +
              gate.data.gate +
              ' with ' +
              gate.data.margin +
              ' px to spare.'
            : 'No gate outcome in the available evidence.',
      next: finding
        ? 'Repeat on a fresh start and compare the same rule on the original course.'
        : crash
          ? 'Hold the course fixed. Change only recovery time. Compare successful retries by skill.'
          : 'Run the same pilots on narrower gates. Compare clearance and missed crystals separately.',
    },
    p
  );
}
