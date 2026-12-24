import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { improvementPrompt } from '../web/engine/brief.mjs';
import { briefMarkup, wireBrief } from '../web/live/brief-view.mjs';

const pin = (s) => "'sha256-" + createHash('sha256').update(s).digest('base64') + "'";
const html = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export async function briefFiles(data, title) {
  const css = (await readFile(new URL('../web/live/brief.css', import.meta.url), 'utf8')).replaceAll(
    '\r\n',
    '\n'
  );
  const script = '(' + wireBrief.toString().replaceAll('\r\n', '\n') + ")(document.querySelector('.bf'));";
  const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${pin(script)}; style-src ${pin(css)}; base-uri 'none'; form-action 'none'">
<title>${html(title)} · Playtest brief</title><style>${css}</style></head>
<body class="bf-page"><main><span class="bf-kicker">The Gauntlet · Simulation</span>
<h1>${html(title)}</h1>${briefMarkup(data)}</main><script>${script}</script></body></html>`;
  return { 'brief.html': page, 'improvement-prompt.txt': improvementPrompt(data) };
}
