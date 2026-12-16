import {chromium} from 'playwright-core';
import {serve} from './serve-dist.mjs';
import assert from 'node:assert/strict';
const local = process.argv[2] ? null : await serve();
const base = process.argv[2] || local.url;
try {
  for (const disabled of [false,true]) {
    const browser = await chromium.launch({channel:'chrome',args:disabled?['--disable-webgl']:[]});
    try {
      for (const path of ['/','/tire-finder/']) {
        const page = await browser.newPage({viewport:{width:path==='/'?1366:390,height:844},reducedMotion:'reduce'});
        await page.goto(base+path,{waitUntil:'domcontentloaded'});
        const stage = page.locator('[data-wheel-stage]');
        await stage.scrollIntoViewIfNeeded();
        await page.waitForSelector('[data-wheel-stage][data-state] .wheel-controls',{timeout:20000});
        const state = await stage.getAttribute('data-state');
        console.log(browser.version(),path,disabled?'WebGL disabled':'default',state);
        if(disabled) assert.equal(state,'fallback');
        await stage.locator('[data-wheel=right]').click();
        if(state==='fallback') {
          await page.waitForFunction(()=> {
            const img = document.querySelector('[data-wheel-stage] img');
            return img.currentSrc.endsWith('/angles/-5.webp') && img.complete && img.naturalWidth>0;
          });
          const width = await stage.locator('img').evaluate(async img => {
            await img.decode();
            const bitmap = await createImageBitmap(img);
            const pixels = bitmap.width;
            bitmap.close();
            return pixels;
          });
          assert.equal(width,820);
        } else assert.ok(Number(await stage.getAttribute('data-yaw'))>-.62);
        assert.doesNotMatch(await page.content(),/malachite|stock photo/i);
        await page.close();
      }
    } finally { await browser.close(); }
  }
} finally {local?.server.close();}
