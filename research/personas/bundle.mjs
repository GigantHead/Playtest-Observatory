/* Build a single offline document. Run with Node 20+ from a repository checkout. */
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFile(join(root, name), 'utf8').then((s) => s.replaceAll('\r\n', '\n'));
const uri = async (file, type) =>
  'data:' + type + ';base64,' + (await readFile(join(root, file))).toString('base64');
const packed = (o) => JSON.stringify(o).replaceAll('<', '\\u003c');
export async function bundle() {
  const images = {};
  const arts = (await readdir(join(root, 'art'))).filter((f) => /^\d\d-[a-z-]+\.webp$/.test(f)).sort();
  for (const file of arts) images[file.slice(3, -5)] = await uri('art/' + file, 'image/webp');
  if (Object.keys(images).length !== 24) throw new Error('Expected 24 separate portraits.');
  const disclaimers = {
    'Apache License 2.0': await read('../../LICENSE'),
    'Space Grotesk · SIL Open Font License': await read('fonts/space-grotesk-OFL.txt'),
    'Inter · SIL Open Font License': await read('fonts/inter-OFL.txt'),
  };
  let style = await read('style.css');
  for (const [, file] of style.matchAll(/url\(\s*['"]?(fonts\/[a-z0-9-]+\.woff2)['"]?\s*\)/g))
    style = style.replaceAll(file, await uri(file, 'font/woff2'));
  let html = (await read('index.html')).replace(
    '<link rel="stylesheet" href="style.css">',
    () => '<style>' + style + '</style>'
  );
  html = html.replace(
    '</head>',
    () =>
      `<script>window.NOTICES=${packed(disclaimers)};window.PORTRAITS=${packed(images)};</script>\n</head>`
  );
  for (const [whole, file] of html.matchAll(/<script src="([a-z-]+\.js)"><\/script>/g)) {
    const code = (await read(file)).replaceAll(/<\/script/gi, '<\\/script');
    html = html.replace(whole, () => '<script>\n' + code + '\n</script>');
  }
  if (
    html.includes('<script src=') ||
    /url\(\s*['"]?fonts\//.test(style) ||
    (style.match(/data:font\/woff2;base64,/g) || []).length !== 2
  )
    throw new Error('Offline packaging incomplete.');
  return html;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const path = resolve(process.argv[2] || 'The-Gauntlet.html');
  if (
    !path.toLowerCase().endsWith('.html') ||
    path.toLowerCase() === join(root, 'index.html').toLowerCase()
  )
    throw new Error('Choose a new output HTML filename.');
  await writeFile(path, await bundle());
  console.log('Wrote the offline field guide.');
}
