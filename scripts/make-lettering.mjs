// Renders blender/lettering.png from the same code the website uses.
// node scripts/make-lettering.mjs
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const font = fs.readFileSync('node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2').toString('base64');
const code = fs.readFileSync('src/scripts/lettering.js', 'utf8').replace('export function', 'function');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.setContent(`<style>@font-face{font-family:Anton;src:url(data:font/woff2;base64,${font})}</style><p style="font-family:Anton">x</p>`);
const url = await page.evaluate(async (src) => {
  await document.fonts.load('40px Anton');
  const c = Object.assign(document.createElement('canvas'), { width: 8192, height: 180 });
  new Function('ctx', `${src}; drawLettering(ctx, 8192, 180, '225/45R17')`)(c.getContext('2d'));
  return c.toDataURL('image/png');
}, code);
fs.writeFileSync('blender/lettering.png', Buffer.from(url.split(',')[1], 'base64'));
await browser.close();
