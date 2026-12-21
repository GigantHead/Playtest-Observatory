import { trial } from './analysis.mjs';
import { probes } from './probes.mjs';
self.onmessage = ({ data }) => {
  try {
    if (data.probe) {
      postMessage({ probes: probes(data.probe) });
      return;
    }
    const result = trial(data.config, data.alternate, data.n, (done, total) =>
      postMessage({ done, total })
    );
    postMessage({ result });
  } catch (err) {
    postMessage({ error: err.message });
  }
};
