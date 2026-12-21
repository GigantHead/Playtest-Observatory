import { chromium } from 'playwright';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { serve } from '../server.mjs';

async function browser() {
  let last;
  for (const channel of ['chrome', 'msedge', undefined]) {
    try {
      return await chromium.launch({ channel, headless: true, chromiumSandbox: true });
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

export async function sandbox(fn) {
  const folder = await mkdtemp(join(tmpdir(), 'observatory-ui-'));
  let b;
  try {
    b = await browser();
    console.log('Browser', b.version());
    await fn(folder, b);
  } finally {
    await b?.close();
    await rm(folder, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 });
  }
}

export async function withPage(dir, b, options, fn) {
  const server = await serve({ dir, ...options });
  const errors = [];
  let page;
  try {
    page = await b.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('request', (req) => {
      if (!req.url().startsWith(server.origin + '/') && !req.url().startsWith('data:'))
        errors.push('Unexpected external request.');
    });
    page.setDefaultTimeout(10000);
    const hit = async (action) =>
      page
        .locator('[data-do="' + action + '"]:visible')
        .first()
        .click();
    const visible = async (selector) => page.locator(selector).first().waitFor({ state: 'visible' });
    const fit = async () => {
      const width = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert(width <= 1, 'Page is too wide by ' + width + 'px');
    };
    const get = async (name) => (await fetch(server.origin + '/api/' + name)).json();
    await page.goto(server.origin);
    await fn({ p: page, server, hit, visible, fit, get });
    assert.deepEqual(errors, []);
  } catch (e) {
    if (errors.length) console.error(errors);
    throw e;
  } finally {
    await page?.close();
    await server.close();
  }
}
