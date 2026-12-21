import { checkReview, REVIEW_INSTRUCTION, REVIEW_SCHEMA } from '../web/engine/review.mjs';

const endpoints = {
  grok: 'https://api.grok.com/v1/responses',
  openai: 'https://api.openai.com/v1/responses',
  ollama: 'http://127.0.0.1:11434/api/chat',
};

export function setupProvider(provider, model, env = process.env) {
  if (!provider) return null;
  if (!Object.hasOwn(endpoints, provider)) throw Error('Choose ollama, grok or openai.');
  model ||= provider === 'grok' ? 'grok-4.7' : '';
  if (provider === 'ollama' && /(?:[:/-]cloud)(?:$|[:/-])/i.test(model))
    throw Error('Choose an installed local model and disable cloud routing in Ollama.');
  if (!/^[a-zA-Z0-9._:/-]{1,90}$/.test(model) || /^(?:sk-|xai-)/.test(model))
    throw Error('Supply a model ID with --model. Supply credentials only in the environment.');
  const key =
    provider === 'grok' ? env.XAI_API_KEY : provider === 'openai' ? env.OPENAI_API_KEY : undefined;
  if (provider !== 'ollama' && !key) throw Error('Missing provider key in environment.');
  return { provider, model, key };
}

export function publicProvider(p) {
  return p ? { provider: p.provider, model: p.model, remote: p.provider !== 'ollama' } : null;
}

export async function askProvider(p, packet, transport = fetch) {
  if (!p) throw Error('Provider disabled.');
  const { provider, model, key } = p;
  const local = provider === 'ollama';
  const headers = { 'content-type': 'application/json' };
  if (!local) headers.authorization = 'Bearer ' + key;
  if (!packet.ids.length) throw Error('Review requires an event.');
  const schema = structuredClone(REVIEW_SCHEMA);
  schema.properties.run.enum = [packet.runID];
  schema.properties.evidence.items.enum = packet.ids;
  if (!packet.findingIDs.length) schema.properties.verdict.enum = ['watch', 'uncertain'];
  const input = [
    { role: 'system', content: REVIEW_INSTRUCTION },
    {
      role: 'user',
      content:
        packet.summary +
        ' Return one JSON object. Copy run ' +
        packet.runID +
        ' exactly. Keep observation and next under 40 words each.',
    },
  ];
  const body = local
    ? {
        model,
        messages: input,
        format: schema,
        stream: false,
        think: false,
        options: { temperature: 0, num_predict: 384, num_ctx: 4096 },
      }
    : {
        model,
        input,
        store: false,
        max_output_tokens: 1000,
        text: { format: { type: 'json_schema', name: 'review', strict: true, schema } },
      };
  let response;
  try {
    response = await transport(endpoints[provider], {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(75000),
      redirect: 'error',
    });
  } catch {
    throw Error('Provider unavailable or timed out. No retry was sent.');
  }
  if (!response.ok) throw Error('Provider returned HTTP ' + response.status + '. No retry was sent.');
  const data = await response.json();
  if (
    (local && (data.done !== true || data.done_reason === 'length')) ||
    (!local && data.status !== 'completed')
  )
    throw Error('Provider response incomplete.');
  const raw = local
    ? data.message?.content
    : data.output
        ?.find((o) => o.type === 'message' && o.role === 'assistant')
        ?.content?.find((c) => c.type === 'output_text')?.text;
  if (typeof raw !== 'string' || raw.length > 8000)
    throw Error('Provider did not supply a bounded review.');
  let decoded;
  try {
    decoded = JSON.parse(raw);
  } catch {
    throw Error('Expected a JSON review.');
  }
  const tokens = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : null);
  return {
    review: checkReview(decoded, packet),
    usage: {
      input: tokens(data.usage?.input_tokens ?? data.prompt_eval_count),
      output: tokens(data.usage?.output_tokens ?? data.eval_count),
    },
  };
}
