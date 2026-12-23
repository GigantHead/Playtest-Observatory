// Models receive only the bounded strategy packet. No tools, next-state
// observations, pilot code, raw game text or credentials in transcripts.
import { randomBytes, createHash } from 'node:crypto';
import { check } from '../web/engine/population.mjs';
import { instruction, decisionSchema, decision } from '../web/engine/strategy.mjs';
const validCount = (x) => (Number.isSafeInteger(x) && x >= 0 && x <= 1e9 ? x : null);
const maxBytes = 256 * 1024;
export async function requestJson(
  transport,
  url,
  { body, headers = {}, signal, timeout = 15000, max = maxBytes } = {}
) {
  const options = {
    method: body === undefined ? 'GET' : 'POST',
    redirect: 'error',
    credentials: 'omit',
    headers: {
      accept: 'application/json',
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...headers,
    },
    signal: AbortSignal.any([AbortSignal.timeout(timeout), ...(signal ? [signal] : [])]),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
  const result = await transport(url, options);
  if (!result.ok || result.redirected || Number(result.headers.get('content-length')) > max) {
    await result.body?.cancel().catch(() => {});
    const e = Error('Provider returned an unusable response.');
    e.category = !result.ok ? 'http' : 'format';
    throw e;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of result.body) {
    size += chunk.byteLength;
    if (size > max) throw Error('Invalid model response size.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export function payloadFor(provider, packet) {
  const { protocol, model, key } = provider;
  const headers = {};
  if (key) {
    if (protocol === 'messages') headers['x-api-key'] = key;
    else headers.authorization = 'Bearer ' + key;
  }
  const format = structuredClone(decisionSchema);
  if (!packet.previous)
    format.properties.cue.enum = format.properties.cue.enum.filter((c) => c !== 'memory');
  const messages = [
    { role: 'system', content: instruction },
    { role: 'user', content: JSON.stringify(packet) },
  ];
  let body;
  switch (protocol) {
    case 'ollama':
      body = {
        model,
        messages,
        format,
        stream: false,
        ...(provider.think === undefined ? {} : { think: provider.think }),
        options: { temperature: 0, num_predict: 96, num_ctx: 4096, seed: 737 },
      };
      break;
    case 'responses':
      body = { model, input: messages, store: false, max_output_tokens: 768 };
      break;
    case 'messages':
      headers['anthropic-version'] = '2023-06-01';
      body = { model, system: instruction, messages: messages.slice(1), max_tokens: 512 };
      break;
    case 'chat':
      body = { model, messages, stream: false, [provider.outputField ?? 'max_tokens']: 512 };
      break;
    case 'policy':
      body = { schema: 'the-gauntlet/decision/1', model, player: packet };
      break;
    default:
      throw Error('Invalid planner protocol.');
  }
  return { body, headers };
}

export function extract(protocol, data, packet) {
  const usage = {
    input: validCount(data?.usage?.input_tokens ?? data?.usage?.prompt_tokens ?? data?.prompt_eval_count),
    output: validCount(data?.usage?.output_tokens ?? data?.usage?.completion_tokens ?? data?.eval_count),
  };
  if (protocol === 'policy') return { ...decision(data, packet), usage };
  let raw;
  if (protocol === 'responses' && data?.status === 'completed') {
    const parts = data.output
      ?.filter((o) => o.type === 'message' && o.role === 'assistant')
      .flatMap((m) => m.content);
    if (parts?.length === 1 && parts[0].type === 'output_text') raw = parts[0].text;
  } else if (protocol === 'messages' && ['end_turn', 'stop_sequence'].includes(data?.stop_reason)) {
    const texts = data.content.filter((c) => c.type === 'text');
    if (texts.length === 1) raw = texts[0].text;
  } else if (
    protocol === 'chat' &&
    data?.choices?.length === 1 &&
    data.choices[0].finish_reason === 'stop'
  ) {
    raw = data.choices[0].message?.content;
  } else if (protocol === 'ollama' && data?.done === true && data.done_reason === 'stop') {
    raw = data.message?.content;
  }
  check(typeof raw === 'string' && raw.length <= 800, 'planner response');
  return { ...decision(JSON.parse(raw), packet), usage };
}
export async function askStrategy(provider, packet, signal, transport = fetch) {
  try {
    const req = payloadFor(provider, packet);
    const result = await requestJson(transport, provider.endpoint, {
      ...req,
      signal,
      timeout: provider.timeout,
    });
    return extract(provider.protocol, result, packet);
  } catch (e) {
    const error = signal?.aborted
      ? 'cancelled'
      : e.name === 'TimeoutError'
        ? 'timeout'
        : e.category === 'http'
          ? 'http'
          : e instanceof SyntaxError || /^Invalid /.test(e.message) || e.category === 'format'
            ? 'format'
            : 'unavailable';
    // Neither exception texts nor raw model completions go into logs or UI.
    return { error };
  }
}

// OpenRouter's official copy-code PKCE flow for desktop / headless apps.
// A single verifier is kept in server RAM and consumed once. No URL callback,
// subscription token access, polling or browser storage of provider keys.
export function routerLogin(transport = fetch, now = Date.now) {
  let pending = null,
    key = null,
    generation = 0;
  const forget = () => {
    pending = null;
    key = null;
    generation++;
  };
  return {
    begin() {
      forget();
      const verifier = randomBytes(32).toString('base64url');
      const challenge = createHash('sha256').update(verifier).digest('base64url');
      pending = { verifier, expires: now() + 600000 };
      const url = new URL('https://openrouter.ai/auth');
      url.searchParams.set('code_challenge', challenge);
      url.searchParams.set('code_challenge_method', 'S256');
      url.searchParams.set('key_label', 'The Gauntlet');
      url.searchParams.set('expiration', '1-hour');
      return { url: url.href };
    },
    async finish(code) {
      const current = pending,
        version = ++generation;
      pending = null;
      check(
        current &&
          current.expires > now() &&
          typeof code === 'string' &&
          /^[A-Za-z0-9._~-]{8,1024}$/.test(code),
        'or expired sign-in. Start a new sign-in'
      );
      try {
        const data = await requestJson(transport, 'https://openrouter.ai/api/v1/auth/keys', {
          body: { code, code_verifier: current.verifier, code_challenge_method: 'S256' },
          max: 8192,
          timeout: 20000,
        });
        if (version !== generation || typeof data?.key !== 'string' || !/^[-\w.]{10,512}$/.test(data.key))
          throw Error();
        key = data.key;
        return { connected: true };
      } catch {
        throw Error('Provider sign-in failed. Start another connection or use a server key.');
      }
    },
    forget,
    credential: () => key,
  };
}
