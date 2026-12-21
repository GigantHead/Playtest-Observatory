import * as original from './weights.mjs';
import * as adapted from './adapted.mjs';
import { vector } from './features.mjs';

const probability = (xs) => {
  const max = Math.max(...xs);
  const exps = xs.map((x) => Math.exp(x - max));
  const total = exps.reduce((a, b) => a + b, 0);
  return exps.map((v) => v / total);
};

export function predict(o, values, k, controller = 'neural') {
  const { shape, parameters } = controller === 'adapted' ? adapted : original;
  let x = vector(o, values, k);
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
