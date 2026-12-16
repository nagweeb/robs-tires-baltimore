// node scripts/shots.mjs <outdir> <widths, comma separated> <pages, comma separated> [viewport|full]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { serve } from './serve-dist.mjs';

const [, , out = 'qa', widths = '1440,390', pages = 'home,services,tire-finder,about,contact', mode = 'full'] = process.argv;
const H = { 320: 640, 375: 740, 390: 844, 430: 932, 768: 1024, 1024: 768, 1440: 900, 1920: 1080 };
fs.mkdirSync(out, { recursive: true });
const { server, url } = await serve();
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const w of widths.split(',').map(Number)) {
  const ctx = await browser.newContext({ viewport: { width: w, height: H[w] ?? 900 }, deviceScaleFactor: w < 800 ? 2 : 1, isMobile: w < 800, hasTouch: w < 800 });
  const page = await ctx.newPage();
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(w, m.type(), m.text().slice(0, 200)));
  page.on('pageerror', (e) => console.log(w, 'pageerror', e.message));
  for (const p of pages.split(',')) {
    await page.goto(`${url}/${p === 'home' ? '' : `${p}/`}`, { waitUntil: 'load' });
    if (await page.locator('[data-wheel-stage]').count()) await page.waitForSelector('[data-wheel-stage][data-state]', { timeout: 15000 }).catch(() => console.log('wheel timeout'));
    await page.waitForTimeout(900);
    if (mode === 'full') {
      // walk the page so lazy images load and reveals finish
      const h = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < h; y += 500) { await page.evaluate((v) => scrollTo(0, v), y); await page.waitForTimeout(90); }
      await page.evaluate(() => scrollTo(0, 0));
      await page.waitForTimeout(900);
    }
    await page.screenshot({ path: `${out}/${p}-${w}${mode === 'full' ? '' : '-fold'}.png`, fullPage: mode === 'full' });
  }
  await ctx.close();
}
await browser.close();
server.close();
