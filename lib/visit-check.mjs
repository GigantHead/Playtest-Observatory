import { createHash } from 'node:crypto';

// Compare starting conditions only. The new inputs can still diverge. Include
// every saved player memory but ignore the choice to write it after practice.
export function startSignature(m) {
  const p = m.strategy;
  return createHash('sha256')
    .update(
      JSON.stringify([
        m.gameHash,
        m.policyHash,
        m.personas.modelHash,
        m.browser,
        m.stepMs,
        m.steps,
        m.personas.config,
        m.personas.lanes,
        p.board,
        p.revision,
        p.fingerprint,
        p.prior,
      ])
    )
    .digest('hex');
}
