/* Optional publishing tool. Run after installing repository dev dependencies. */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
const root = dirname(fileURLToPath(import.meta.url));
const source = pathToFileURL(join(root, 'index.html')).href;
const ready = async (page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => i.decode()));
  });
export async function render({
  out,
  signature = '',
  channel = process.env.GAUNTLET_BROWSER,
  images = true,
  pdf = true,
}) {
  const browser = await chromium.launch({
    channel: channel || undefined,
    headless: true,
    chromiumSandbox: true,
  });
  const issues = [];
  try {
    const page = await browser.newPage({
      viewport: { width: 1056, height: 816 },
      deviceScaleFactor: 1,
      offline: true,
    });
    page.on('pageerror', (e) => issues.push(e.message));
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) issues.push('Unexpected remote request');
    });
    async function start(tab) {
      await tab.addInitScript(() => {
        window.PRINT_EDITION = true;
      });
      await tab.goto(source);
    }
    await start(page);
    await page.evaluate((svg) => {
      document.body.replaceChildren();
      window.LOCAL_SIGNATURE = svg;
    }, signature);
    await mkdir(out, { recursive: true });
    if (pdf) {
      await mkdir(join(out, 'pdf'), { recursive: true });
      await page.addStyleTag({ content: await readFile(join(root, 'edition.css'), 'utf8') });
      await page.addScriptTag({ path: join(root, 'edition.js') });
      await page.emulateMedia({ media: 'print' });
      const portraits = {};
      for (const file of (await readdir(join(root, 'art'))).filter((f) => /^\d\d-[a-z-]+\.webp$/.test(f))) {
        portraits[file.slice(3, -5)] =
          'data:image/webp;base64,' + (await readFile(join(root, 'art', file))).toString('base64');
      }
      await page.evaluate(async (uris) => {
        // Use JPEG streams inside the PDF so print engines need not embed raw bitmaps.
        window.PORTRAITS = Object.fromEntries(
          await Promise.all(
            CARDS.map(async (c) => {
              const img = new Image();
              img.src = uris[c.slug];
              await img.decode();
              const canvas = document.createElement('canvas');
              canvas.width = img.naturalWidth;
              canvas.height = img.naturalHeight;
              canvas.getContext('2d').drawImage(img, 0, 0);
              return [c.slug, canvas.toDataURL('image/jpeg', 0.94)];
            })
          )
        );
        document.title = 'The Gauntlet | Player field guide | Gigant Head';
        document.body.innerHTML = edition();
      }, portraits);
      await ready(page);
      const analysis = await page.evaluate(() => {
        const rect = (e) => e.getBoundingClientRect();
        const all = (sel) => [...document.querySelectorAll(sel)];
        if (all('.leaf').length !== 40) throw Error('Missing field guide pages.');
        for (const e of all('.recipe')) if (e.scrollHeight > e.clientHeight) e.classList.add('dense');
        const bad = all('.recipe,.print-body,.evidence-print,.intro-print,.results-print,.leaf').filter(
          (e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1
        );
        const badLinks = all('a[href^="#"]').filter((a) => !document.getElementById(a.hash.slice(1)));
        const over = all('.contact a').filter((a) => a.scrollWidth > a.clientWidth + 1);
        return {
          pages: all('.leaf').length,
          links: all('a').length,
          dense: all('.dense').length,
          errors: [
            ...bad.map((e) => [
              e.closest('.leaf').id,
              e.className,
              e.scrollHeight - e.clientHeight,
              e.scrollWidth - e.clientWidth,
            ]),
            ...badLinks.map((a) => a.href),
            ...over.map((a) => a.textContent),
          ],
          minGaps: all('.evidence-print').map((e) =>
            Math.round(rect(e.lastElementChild).top - rect(e.querySelector('.records')).bottom)
          ),
        };
      });
      console.log('Field guide', JSON.stringify(analysis));
      if (analysis.errors.length) issues.push(JSON.stringify(analysis.errors));
      const filename = join(out, 'pdf', 'The Gauntlet - Field Guide.pdf');
      const bytes = await page.pdf({
        printBackground: true,
        preferCSSPageSize: true,
        displayHeaderFooter: false,
        tagged: true,
        outline: true,
        margin: { top: 0, bottom: 0, left: 0, right: 0 },
      });
      if (Buffer.from(bytes).includes(Buffer.from('file:///')))
        issues.push('Local URI inside PDF. Inspect before distribution.');
      await writeFile(filename, bytes);
      console.log('PDF bytes', bytes.length);
      await page.addStyleTag({
        content: `@page {size:420px 680px;margin:0}
        html,body{width:420px;height:auto;min-height:0;margin:0;padding:0}
        .sleeve{display:block;width:420px;height:680px;break-after:page}
        .sleeve:last-child{break-after:auto}
        .card-face{border-radius:0;box-shadow:none}
      `,
      });
      await page.evaluate(() => {
        document.title = 'The Gauntlet | Individual card faces | Gigant Head';
        document.body.innerHTML = CARDS.map((c) => View.front(c) + View.back(c)).join('');
      });
      await ready(page);
      const singles = await page.pdf({
        printBackground: true,
        preferCSSPageSize: true,
        displayHeaderFooter: false,
        tagged: true,
      });
      if (singles.includes(Buffer.from('file:///'))) issues.push('Local URI inside loose cards.');
      await writeFile(join(out, 'pdf', 'The Gauntlet - Individual Cards.pdf'), singles);
      console.log('Individual cards', singles.length);
    }
    if (images) {
      const cardsPath = join(out, 'cards');
      await mkdir(cardsPath, { recursive: true });
      const view = await browser.newPage({
        viewport: { width: 420, height: 680 },
        deviceScaleFactor: 3,
        offline: true,
      });
      view.on('pageerror', (e) => issues.push(e.message));
      await start(view);
      await view.addStyleTag({
        content:
          'html,body{padding:0!important;margin:0!important;min-height:0!important} .card-face{border-radius:0;box-shadow:none}',
      });
      const list = await view.evaluate(() => CARDS.map((c) => [c.id, c.slug]));
      for (const [id, slug] of list) {
        for (const side of ['front', 'back']) {
          await view.evaluate(
            ({ id, side }) => {
              document.body.innerHTML = View[side](CARDS[id - 1]);
            },
            { id, side }
          );
          await ready(view);
          const fit = await view.evaluate((side) => {
            const root = document.querySelector('.card-face');
            const rect = (e) => e.getBoundingClientRect();
            const first = (s) => rect(document.querySelector(s));
            return [
              innerWidth,
              innerHeight,
              rect(root).width,
              rect(root).height,
              root.scrollHeight,
              root.scrollWidth,
              side === 'back'
                ? first('.rev-ask').top - first('.rev-dial').bottom
                : first('.card-foot').top - first('.traits').bottom,
              [...document.querySelectorAll('dd')].every(
                (e) => rect(e).height <= rect(e.parentNode).height
              ),
            ];
          }, side);
          if (
            fit[2] !== 420 ||
            Math.abs(fit[3] - 680) > 0.05 ||
            fit[4] > 681 ||
            fit[5] > 421 ||
            fit[6] < 1 ||
            !fit[7]
          )
            issues.push([id, side, fit]);
          const name = String(id).padStart(2, '0') + '-' + slug + '-' + side + '.png';
          await view.screenshot({ path: join(cardsPath, name), animations: 'disabled' });
        }
      }
      console.log(list.length * 2, 'card images at 1260 by 2040');
    }
  } finally {
    await browser.close();
  }
  if (issues.length) throw new Error(JSON.stringify(issues));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await render({ out: resolve(process.argv[2] || 'gauntlet-print') });
}
