import * as original from './weights.mjs';
import * as adapted from './adapted.mjs';
import * as varied from './varied.mjs';
import * as guided from './guided.mjs';
import { vector, goalInputs } from './features.mjs';
const networks = { neural: original, adapted, varied, guided };

const probability = (xs) => {
  const max = Math.max(...xs);
  const exps = xs.map((x) => Math.exp(x - max));
  const total = exps.reduce((a, b) => a + b, 0);
  return exps.map((v) => v / total);
};

export function predict(o, values, k, controller = 'neural', seek, horizon) {
  const { shape, parameters } = networks[controller];
  let x = vector(o, values, k);
  if (controller === 'varied') x.push(0, 0, 0);
  if (controller === 'guided') {
    if (typeof seek !== 'boolean' || !Number.isSafeInteger(horizon)) throw Error('Explicit goal required.');
    x.push(...goalInputs(o, seek, horizon));
  }
  if (shape[0] !== x.length) throw Error('Input shape mismatch.');
  for (let n = 1; n < shape.length; n++) {
    const w = parameters[2 * n - 2],
      z = parameters[2 * n - 1].slice(),
      width = shape[n];
    for (let i = 0; i < x.length; i++) {
      const value = x[i];
      if (!value) continue;
      for (let j = 0; j < width; j++) z[j] += w[i * width + j] * value;
    }
    if (n < shape.length - 1) for (let j = 0; j < width; j++) z[j] = Math.max(0, z[j]);
    x = z;
  }
  const scores = probability(x.slice(0, 3));
  const move = scores.indexOf(Math.max(...scores)) - 1;
  const route = probability(x.slice(3))[1];
  return { move, scores, route };
}
