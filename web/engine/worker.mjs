import { trial } from './analysis.mjs';
import { probes } from './probes.mjs';
import { profileAudit } from './profiles.mjs';
self.onmessage = ({ data }) => {
  try {
    if (data.audit) {
      postMessage({ audit: profileAudit(data.audit, data.contrast) });
      return;
    }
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
