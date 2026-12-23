import { readFile, stat } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { check } from '../web/engine/population.mjs';
import { validateWeights, localDecision } from '../web/engine/strategy.mjs';
import { digest } from './agent-memory.mjs';
import { requestJson, askStrategy, routerLogin } from './agent-transport.mjs';
const onlineProfiles = [
  ['openai', 'OpenAI', 'responses', 'https://api.openai.com/v1/responses', 'OPENAI_API_KEY'],
  ['grok', 'Grok', 'responses', 'https://api.grok.com/v1/responses', 'XAI_API_KEY'],
  ['anthropic', 'Claude', 'messages', 'https://api.anthropic.com/v1/messages', 'ANTHROPIC_API_KEY'],
  [
    'gemini',
    'Gemini',
    'chat',
    'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    'GEMINI_API_KEY',
  ],
  ['router', 'OpenRouter', 'chat', 'https://openrouter.ai/api/v1/chat/completions', 'OPENROUTER_API_KEY'],
].map(([id, label, protocol, endpoint, credential]) => ({ id, label, protocol, endpoint, credential }));

const localProfiles = [
  { id: 'native', label: 'Native', protocol: 'native' },
  { id: 'scout', label: 'Scout · built-in learner', protocol: 'scout' },
  { id: 'ollama', label: 'Ollama', protocol: 'ollama', endpoint: 'http://127.0.0.1:11434/api/chat' },
  {
    id: 'studio',
    label: 'LM Studio / compatible',
    protocol: 'chat',
    endpoint: 'http://127.0.0.1:1234/v1/chat/completions',
  },
];
const modelOK = (s) =>
  typeof s === 'string' &&
  /^[A-Za-z0-9][A-Za-z0-9._+/@:-]{0,149}$/.test(s) &&
  !/^(?:sk-|xai-|AIza|ghp_|Bearer|eyJ[A-Za-z0-9]{12})/i.test(s);
const localModel = (s) => modelOK(s) && !/(?:^|[:/_.-])cloud(?:$|[:/_.-])/i.test(s);
const idOK = (s) => typeof s === 'string' && /^[a-z][a-z0-9_-]{0,38}$/.test(s);
async function jsonFile(file) {
  check((await stat(file)).size <= 96 * 1024, 'planner file size');
  return JSON.parse(await readFile(file, 'utf8'));
}
function endpointFor(raw, online) {
  const url = new URL(raw);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  check(
    !url.username &&
      !url.password &&
      !url.hash &&
      !url.search &&
      ((local && ['http:', 'https:'].includes(url.protocol)) ||
        (!local && online && url.protocol === 'https:')),
    'planner endpoint. Use loopback or explicitly enable remote HTTPS'
  );
  return { endpoint: url.href, remote: !local, host: url.host };
}
function connection(raw, online) {
  const { id, protocol, label, credential, model, timeout = 90000, outputField } = raw;
  check(idOK(id) && typeof label === 'string' && label.length > 0 && label.length <= 54, 'planner name');
  check(['ollama', 'chat', 'responses', 'messages', 'policy'].includes(protocol), 'planner protocol');
  const target = endpointFor(raw.endpoint, online);
  check(!target.remote || protocol !== 'ollama', 'Ollama location');
  if (protocol === 'ollama') check(new URL(raw.endpoint).pathname === '/api/chat', 'Ollama API path');
  check(
    credential === undefined ||
      (typeof credential === 'string' && /^[A-Z][A-Z0-9_]{0,65}_API_KEY$/.test(credential)),
    'planner environment variable'
  );
  check(model === undefined || (target.remote ? modelOK(model) : localModel(model)), 'model ID');
  check(Number.isInteger(timeout) && timeout >= 500 && timeout <= 180000, 'planner timeout');
  check(
    outputField === undefined || ['max_tokens', 'max_completion_tokens'].includes(outputField),
    'token cap'
  );
  check(raw.think === undefined || raw.think === false, 'thinking option');
  const fields = [
    'id',
    'label',
    'protocol',
    'endpoint',
    'credential',
    'model',
    'timeout',
    'outputField',
    'think',
  ];
  check(
    Object.keys(raw).every((k) => fields.includes(k)),
    'planner option. Supply secrets by environment name only'
  );
  return { id, protocol, label, credential, model, timeout, outputField, think: raw.think, ...target };
}

export async function createCatalog({ config, online = false, transport = fetch, env = process.env } = {}) {
  const byID = new Map(),
    login = routerLogin(transport);
  const levels = new Set(['native', 'scout', 'weights']);
  for (const p of [...localProfiles, ...(online ? onlineProfiles : [])])
    byID.set(p.id, levels.has(p.protocol) ? p : connection(p, online));
  if (config) {
    const cfg = await jsonFile(config);
    check(
      cfg?.schema === 'the-gauntlet/agents/1' && Array.isArray(cfg.profiles) && cfg.profiles.length <= 32,
      'planner configuration'
    );
    for (const p of cfg.profiles) {
      check(
        p && idOK(p.id) && !byID.has(p.id) && ![...onlineProfiles].some((b) => b.id === p.id),
        'duplicate planner'
      );
      if (p.protocol === 'weights') {
        check(
          typeof p.file === 'string' &&
            p.file.endsWith('.json') &&
            typeof p.label === 'string' &&
            p.label.length <= 54 &&
            p.label.length > 0 &&
            Object.keys(p).every((k) => ['label', 'id', 'protocol', 'file'].includes(k)),
          'local policy path'
        );
        const weights = validateWeights(await jsonFile(resolve(dirname(resolve(config)), p.file)));
        byID.set(p.id, { id: p.id, label: p.label, protocol: p.protocol, weights });
      } else byID.set(p.id, connection(p, online));
    }
  }
  const keyFor = (p) => (p.id === 'router' && login.credential()) || (p.credential && env[p.credential]);
  const get = (id) => {
    const p = byID.get(id);
    check(!!p, 'planner');
    return p;
  };
  const list = () =>
    [...byID.values()].map((p) => ({
      id: p.id,
      label: p.label,
      protocol: p.protocol,
      remote: !!p.remote,
      host: p.host || null,
      needsModel: !!p.endpoint && !p.model,
      model: p.model || '',
      canList:
        !p.remote &&
        !p.model &&
        (p.protocol === 'ollama' || (p.protocol === 'chat' && p.endpoint.endsWith('/chat/completions'))),
      credential: p.credential ?? null,
      ready: !p.credential || !!keyFor(p),
      signedIn: p.id === 'router' && !!login.credential(),
    }));
  async function scan(p, signal) {
    const ollama = p.protocol === 'ollama';
    check(
      !p.remote && (ollama || (p.protocol === 'chat' && p.endpoint.endsWith('/chat/completions'))),
      'local model source'
    );
    try {
      const key = keyFor(p);
      const url = ollama
        ? new URL('/api/tags', p.endpoint).href
        : p.endpoint.slice(0, -'/chat/completions'.length) + '/models';
      const r = await requestJson(transport, url, {
        signal,
        headers: key ? { authorization: 'Bearer ' + key } : {},
        timeout: 16000,
        max: 1024 * 1024,
      });
      const rows = ollama ? r.models : r.data;
      return rows.slice(0, 512).flatMap((x) => {
        const name = ollama ? x.name : x.id;
        if (!localModel(name) || x.remote_model || x.remote_host) return [];
        if (
          ollama &&
          (!Number.isSafeInteger(x.size) ||
            x.size < 1 ||
            typeof x.digest !== 'string' ||
            !/^[a-f0-9]{64}$/.test(x.digest))
        )
          return [];
        return [{ model: name, ...(ollama ? { digest: x.digest, bytes: x.size } : {}) }];
      });
    } catch {
      throw Error('Provider unavailable. Start the selected local model server and check its port.');
    }
  }
  async function prepare(id, chosen, { signal, preview = false } = {}) {
    const p = get(id);
    check(!p.model || !chosen || chosen === p.model, 'configured model');
    const model = p.model || chosen || '';
    check(p.endpoint ? (p.remote ? modelOK(model) : localModel(model)) : !model, 'model ID');
    const key = keyFor(p);
    if (!preview && p.credential && !key)
      throw Error('Missing provider key. Check server settings or sign in first.');
    let fingerprint = '',
      think = p.think;
    if (p.protocol === 'ollama') {
      const tag = (await scan(p, signal)).find((x) => x.model === model);
      check(tag, 'local model. Select an installed Ollama model');
      fingerprint = tag.digest;
      // Inspect aliases too. A locally registered tag can redirect to a cloud model.
      let meta;
      try {
        meta = await requestJson(transport, new URL('/api/show', p.endpoint).href, {
          body: { model },
          headers: key ? { authorization: 'Bearer ' + key } : {},
          signal,
          max: 3 * 1024 * 1024,
          timeout: 30000,
        });
      } catch {
        throw Error('Provider could not verify the local model. Check Ollama.');
      }
      check(
        !meta.remote_model &&
          !meta.remote_host &&
          !meta.details?.remote_model &&
          !meta.details?.remote_host &&
          meta.details &&
          typeof meta.details.family === 'string' &&
          meta.details.family.length > 0,
        'model location. Choose offline weights'
      );
      if (think === undefined && meta.capabilities?.includes('thinking') && !/^gpt-oss/i.test(model))
        think = false;
    }
    const fingerprintID = digest(
      JSON.stringify([
        p.protocol,
        p.id,
        model,
        p.endpoint ?? '',
        fingerprint,
        p.weights ?? [],
        think,
        p.outputField,
      ])
    );
    const details = {
      id: p.id,
      model,
      label: p.label,
      protocol: p.protocol,
      remote: !!p.remote,
      host: p.host || null,
      fingerprint: fingerprintID,
      ...(fingerprint ? { digest: fingerprint } : {}),
    };
    return {
      details,
      choose: async (packet, signal) => {
        if (preview || p.protocol === 'native') throw Error('Invalid planner call.');
        if (!p.endpoint) return localDecision(packet, p.weights);
        if (p.id === 'router' && keyFor(p) !== key) return { error: 'disconnected' };
        return askStrategy({ ...p, model, key, think }, packet, signal, transport);
      },
    };
  }
  return {
    list,
    prepare,
    models: (id) => scan(get(id)),
    async account(action, code) {
      check(online && byID.has('router'), 'sign-in. Start the server with --online to allow it');
      if (action === 'login') return login.begin();
      if (action === 'exchange') return login.finish(code);
      if (action === 'logout') {
        login.forget();
        return { connected: false };
      }
      throw Error('Invalid connection action.');
    },
    close: () => login.forget(),
  };
}
