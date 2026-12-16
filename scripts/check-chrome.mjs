import {chromium} from 'playwright-core';
import {serve} from './serve-dist.mjs';
import assert from 'node:assert/strict';
const local = process.argv[2] ? null : await serve();
const base = process.argv[2] || local.url;
try {
  // the last mode is Chrome with hardware acceleration off: WebGL exists but runs on the processor
  for (const mode of ['default','WebGL disabled','software WebGL']) {
    const browser = await chromium.launch({channel:'chrome',args:{'WebGL disabled':['--disable-webgl'],'software WebGL':['--disable-gpu','--enable-unsafe-swiftshader']}[mode]??[]});
    try {
      for (const path of ['/','/tire-finder/']) {
        const page = await browser.newPage({viewport:{width:path==='/'?1366:390,height:844},reducedMotion:'reduce'});
        await page.goto(base+path,{waitUntil:'domcontentloaded'});
        const stage = page.locator('[data-wheel-stage]');
        await stage.scrollIntoViewIfNeeded();
        await page.waitForSelector('[data-wheel-stage][data-state] .wheel-controls',{timeout:20000});
        const state = await stage.getAttribute('data-state');
        console.log(browser.version(),path,mode,state);
        if(mode!=='default') assert.equal(state,'fallback');
        await stage.locator('[data-wheel=right]').click();
        if(state==='fallback') {
          await page.waitForSelector('[data-wheel-stage][data-frame="-4"]');
          assert.equal(await stage.locator('canvas').evaluate(c => c.width),900);
        } else assert.ok(Number(await stage.getAttribute('data-yaw'))>-.62);
        assert.doesNotMatch(await page.content(),/malachite|stock photo/i);
        await page.close();
      }
    } finally { await browser.close(); }
  }
} finally {local?.server.close();}
