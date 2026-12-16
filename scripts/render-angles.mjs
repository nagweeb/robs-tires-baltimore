// Renders public/angles/*.webp from the live 3D wheel, for browsers without a graphics card.
// Run `npm run build` first, on a machine with a graphics card. Build again afterwards.
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import fs from 'node:fs';
import { serve } from './serve-dist.mjs';

const { server, url } = await serve();
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
await page.addInitScript(() => addEventListener('wheel-ready', (e) => { window.wheel = e.detail; }));
await page.goto(`${url}/`);
await page.waitForFunction(() => window.wheel, null, { timeout: 30000 });
// the frames cannot follow the chosen size, so the sidewall names the trade instead
await page.evaluate(() => window.wheel.setSize({ width: 225, aspect: 45, rim: 17 }, 'NEW & USED'));
const out = 'public/angles';
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
let bytes = 0;
for (let i = -36; i <= 36; i++) {
  const data = await page.evaluate((deg) => window.wheel.snapshot((deg * Math.PI) / 180, 1800), i * 2);
  const file = await sharp(Buffer.from(data.split(',')[1], 'base64')).resize(900).webp({ quality: 80, alphaQuality: 90, effort: 6 }).toBuffer();
  fs.writeFileSync(`${out}/${i}.webp`, file);
  bytes += file.length;
}
console.log(`73 frames, ${Math.round(bytes / 1024)} KB`);
await browser.close();
server.close();
