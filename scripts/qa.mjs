// Browser checks. Run `npm run build` first, then `node scripts/qa.mjs [url]`.
// With a URL it tests that deployment, without one it serves dist/ under the repository path.
import { chromium } from 'playwright-core';
import { AxeBuilder } from '@axe-core/playwright';
import { BASE, serve } from './serve-dist.mjs';

const local = process.argv[2] ? null : await serve();
const url = (process.argv[2] ?? local.url).replace(/\/$/, '');
const pages = ['/', '/services/', '/tire-finder/', '/about/', '/contact/'];
const widths = { 320: 640, 375: 740, 390: 844, 430: 932, 768: 1024, 1024: 768, 1440: 900, 1920: 1080 };
const TEL = 'tel:+14107520101';
let passed = 0;
const failed = [];
const ok = (cond, name) => { if (cond) passed++; else { failed.push(name); console.log('FAIL', name); } };

const gpu = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ channel: 'chrome', args: gpu });
const problems = [];
const own = (u) => u.startsWith(new URL(url).origin);
function watch(page, tag) {
  page.on('console', (m) => { if (m.type() === 'error' && own(m.location().url || url)) problems.push(`${tag} console: ${m.text().slice(0, 160)}`); });
  page.on('pageerror', (e) => problems.push(`${tag} exception: ${e.message}`));
  page.on('response', (r) => { if (own(r.url()) && r.status() >= 400) problems.push(`${tag} ${r.status()} ${r.url()}`); });
  return page;
}
const ready = (p) => p.waitForSelector('[data-wheel-stage][data-state="ready"]', { timeout: 20000 }).then(() => true, () => false);

// ---------- every page at every width
for (const [w, h] of Object.entries(widths)) {
  const phone = w < 768;
  const ctx = await browser.newContext({ viewport: { width: +w, height: h }, isMobile: phone, hasTouch: phone });
  const p = watch(await ctx.newPage(), w);
  for (const path of pages) {
    const tag = `${w} ${path}`;
    const res = await p.goto(url + path, { waitUntil: 'load' });
    ok(res.status() === 200, `${tag} loads`);
    for (let y = 0, H = await p.evaluate(() => document.documentElement.scrollHeight); y < H; y += 700) { await p.evaluate((v) => scrollTo(0, v), y); await p.waitForTimeout(40); }
    await p.waitForTimeout(250);
    const r = await p.evaluate(() => {
      const W = document.documentElement.clientWidth;
      const seen = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true });
      const hero = document.querySelector('.hero');
      let clash = false;
      if (hero && W >= 1000) {
        // the tire starts about 16% into its square stage
        const s = hero.querySelector('.wheel').getBoundingClientRect();
        clash = [...hero.querySelectorAll('h1 span, .hero-copy .lead, .hero-copy .btn')].some((e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect().right > s.left + s.width * 0.18; });
      }
      const footer = document.querySelector('.footer-base').getBoundingClientRect();
      const bar = document.querySelector('.action-bar');
      return {
        overflow: document.documentElement.scrollWidth - W,
        wide: [...document.querySelectorAll('main h1, main h2, main p, main a.btn, main button, main select, main table')].filter((e) => seen(e) && !e.closest('.svc-nav') && (e.getBoundingClientRect().right > W + 1 || e.getBoundingClientRect().left < -1)).map((e) => e.className || e.tagName),
        broken: [...document.images].filter((i) => i.complete && !i.naturalWidth && seen(i)).map((i) => i.currentSrc),
        clash, clipped: [...document.querySelectorAll('.seg > div, .btn')].filter((e) => seen(e) && e.scrollWidth > e.clientWidth + 1).length,
        h1: document.querySelectorAll('h1').length,
        noindex: document.querySelector('meta[name=robots]')?.content,
        concept: document.querySelector('.concept').textContent.includes('not the official website'),
        barShown: getComputedStyle(bar).display !== 'none',
        covered: getComputedStyle(bar).display !== 'none' && footer.bottom > bar.getBoundingClientRect().top,
        tels: [...document.querySelectorAll('a[href^="tel:"]')].map((a) => a.getAttribute('href')),
        small: [...document.querySelectorAll('a, button, select, summary, .seg label')].filter((e) => seen(e) && !e.closest('p, .skip')).filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.height < 24 || b.width < 24); }).map((e) => e.textContent.trim().slice(0, 30)),
        dash: document.body.innerText.includes('—'),
      };
    });
    ok(r.overflow <= 0, `${tag} no horizontal overflow (${r.overflow})`);
    ok(!r.wide.length, `${tag} nothing cut off: ${r.wide}`);
    ok(!r.broken.length, `${tag} images load: ${r.broken}`);
    ok(!r.clash, `${tag} hero text clear of the wheel`);
    ok(!r.clipped, `${tag} no clipped controls`);
    ok(r.h1 === 1, `${tag} one h1`);
    ok(r.noindex === 'noindex, nofollow', `${tag} noindex`);
    ok(r.concept, `${tag} concept notice`);
    ok(r.barShown === phone, `${tag} action bar ${phone ? 'shown' : 'hidden'}`);
    ok(!r.covered, `${tag} footer clear of action bar`);
    ok(r.tels.length && r.tels.every((t) => t === TEL), `${tag} phone links`);
    ok(!r.small.length, `${tag} tap targets: ${r.small}`);
    ok(!r.dash, `${tag} no em dashes`);
  }
  // menu
  await p.goto(`${url}/`);
  if (w < 1000) {
    const btn = p.locator('[data-menu-btn]');
    await btn.click();
    ok(await p.locator('#menu').isVisible(), `${w} menu opens`);
    ok(await p.evaluate(() => document.querySelector('main').inert), `${w} page inert behind menu`);
    await p.keyboard.press('Escape');
    ok(!(await p.locator('#menu').isVisible()) && await btn.evaluate((b) => b === document.activeElement), `${w} Escape closes menu, focus returns`);
    await btn.click();
    await p.locator('#menu a', { hasText: 'Tire Finder' }).click();
    await p.waitForURL('**/tire-finder/');
    ok(!(await p.locator('#menu').isVisible()), `${w} menu navigates`);
  } else {
    for (const [name, to] of [['Services', '/services/'], ['Tire Finder', '/tire-finder/'], ['About', '/about/'], ['Contact', '/contact/']]) {
      await p.locator('.desk-nav a', { hasText: name }).click();
      await p.waitForURL(`**${to}`);
      ok(await p.locator('.desk-nav [aria-current="page"]').innerText() === name, `${w} nav ${name}`);
    }
  }
  await ctx.close();
}

// ---------- links and base path
{
  const p = watch(await browser.newPage(), 'links');
  const links = new Map();
  for (const path of pages) {
    await p.goto(url + path);
    for (const l of await p.$$eval('a[href]', (as) => as.map((a) => [a.href, a.target, a.rel]))) links.set(l[0], l);
  }
  for (const [u, target, rel] of links.values()) {
    if (u.startsWith('tel:')) continue;
    if (!own(u)) { ok(target === '_blank' && rel.includes('noopener') && u.startsWith('https://'), `external link ${u}`); continue; }
    ok(new URL(u).pathname.startsWith(`${BASE}/`), `base path ${u}`);
    const r = await p.request.get(u);
    const hash = new URL(u).hash.slice(1);
    ok(r.status() === 200 && (!hash || (await r.text()).includes(`id="${hash}"`)), `link ${u}`);
  }
  for (const f of ['/favicon.svg', '/favicon-48.png', '/apple-touch-icon.png', '/og.jpg', '/site.webmanifest', '/robots.txt', '/models/wheel.glb']) ok((await p.request.get(url + f)).status() === 200, `asset ${f}`);
  const p2 = await browser.newPage();
  const miss = await p2.goto(`${url}/nope/`);
  ok(miss.status() === 404 && await p2.locator('h1').innerText() === 'WRONG TURN.', '404 page');
  await p2.close(); await p.close();
}

// ---------- tire finder
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const p = watch(await ctx.newPage(), 'finder');
  const text = () => p.locator('#request-text').innerText();
  const DEF = "Hi, I'm looking for two 225/45R17 tires. Do you have any new or used options available, and what would the price be?";
  // homepage preview hands over
  await p.goto(`${url}/`);
  await p.selectOption('[name=width]', '205'); await p.selectOption('[name=aspect]', '55'); await p.selectOption('[name=rim]', '16');
  await p.locator('.seg label', { hasText: '4' }).click(); await p.locator('.seg label', { hasText: 'Used' }).click();
  await p.getByRole('button', { name: 'Ask About Availability' }).click();
  await p.waitForURL('**/tire-finder/?size=205*');
  ok((await text()).startsWith("Hi, I'm looking for four 205/55R16 tires. Do you have any used options"), 'home preview carries over');

  await p.goto(`${url}/tire-finder/`);
  ok(await text() === DEF, 'default request matches the brief');
  ok(await ready(p), '3D wheel loads in finder');
  await p.selectOption('.cfg [name=width]', '275'); await p.selectOption('.cfg [name=aspect]', '40'); await p.selectOption('.cfg [name=rim]', '20');
  ok(await p.locator('[data-sum-size]').innerText() === '275/40R20', 'summary size');
  ok(await p.locator('[data-sidewall]').innerText() === '110' && await p.locator('[data-overall]').innerText() === '28.7', 'true dimensions');
  ok(await p.locator('[data-guide] tspan[data-part=width]').evaluate((e) => e.textContent) === '275', 'guide follows size');
  const type = async (v) => { await p.fill('#typed', v); await p.locator('[data-use]').click(); };
  await type('banana');
  ok(await p.locator('#typed').getAttribute('aria-invalid') === 'true' && (await p.locator('#typed-msg').innerText()).length > 10, 'bad size rejected with message');
  ok(await p.locator('[data-sum-size]').innerText() === '275/40R20', 'bad size does not change the request');
  await p.getByRole('button', { name: 'Write my request' }).click();
  ok(await p.evaluate(() => document.activeElement.id) === 'typed', 'submit stops on invalid size');
  await type('P235/65ZR17 104H');
  ok(await p.locator('[data-sum-size]').innerText() === '235/65R17' && !(await p.locator('#typed').getAttribute('aria-invalid')), 'typed size accepted');
  ok(await p.inputValue('#typed') === '235/65R17', 'manual size stays visible');
  await type('200/55R16');
  ok(await p.inputValue('.cfg [name=width]') === '200', 'manual width appears in the list');
  await type('205/55R16');
  ok(await p.inputValue('#typed') === '205/55R16', 'typed value replaces example');
  await p.selectOption('.cfg [name=rim]', '17');
  ok(await p.inputValue('#typed') === '205/55R17', 'dropdown updates manual field');
  await type('33x12.50R20');
  ok((await text()).includes('two 33x12.50R20 tires') && await p.locator('[data-custom]').isVisible(), 'flotation size kept as typed');
  await p.selectOption('.cfg [name=width]', '225'); await p.selectOption('.cfg [name=aspect]', '45'); await p.selectOption('.cfg [name=rim]', '17');
  await p.locator('.seg label', { hasText: '1' }).click(); await p.locator('.seg label', { hasText: 'New' }).first().click();
  await p.fill('#notes', '<b>Slow leak</b>');
  ok((await text()) === "Hi, I'm looking for one 225/45R17 tire. Do you have any new options available, and what would the price be? <b>Slow leak</b>.", 'quantity, type and notes, escaped');
  await p.getByRole('button', { name: 'Write my request' }).click();
  await p.waitForTimeout(900);
  ok(await p.evaluate(() => document.activeElement.id === 'request-h' && document.querySelector('#request').getBoundingClientRect().top < 200), 'submit moves to the request');
  await p.getByRole('button', { name: 'Copy request' }).click();
  await p.waitForTimeout(150);
  ok(await p.evaluate(() => navigator.clipboard.readText()) === await text(), 'copy request');
  ok(await p.locator('.req-actions .btn-red').getAttribute('href') === TEL, 'call from request');
  ok((await p.locator('.request').innerText()).includes('Nothing is sent from this page'), 'honest about not sending');
  await p.locator('[data-edit]').click(); await p.waitForTimeout(700);
  ok(await p.evaluate(() => document.activeElement.name) === 'width', 'edit returns to the size');
  const kept = await text();
  await p.goto(`${url}/contact/`);
  ok(await p.locator('#saved').innerText() === kept, 'contact page shows the saved request');
  await p.locator('[data-copy^="407"]').click(); await p.waitForTimeout(150);
  ok(await p.evaluate(() => navigator.clipboard.readText()) === '407 N Exeter Street, Baltimore, MD 21202', 'copy address');
  await p.goBack();
  await p.locator('[data-reset]').click();
  ok(await text() === DEF && !(await p.evaluate(() => sessionStorage.getItem('rt-request'))) && !p.url().includes('size='), 'reset');
  // unknown size
  await p.locator('[data-no-size]').click(); await p.waitForTimeout(600);
  await p.fill('#vehicle', '2016 Honda Accord');
  ok((await text()).includes("for my 2016 Honda Accord. I don't know the size yet"), 'unknown size with vehicle');
  await p.goto(`${url}/tire-finder/?size=unknown#help`);
  ok(await p.locator('[name=unknown]').isChecked() && await p.locator('#vehicle').isVisible(), 'unknown size link');
  await p.goto(`${url}/tire-finder/?size=%3Cscript%3E&qty=99&type=x`);
  ok(await text() === DEF, 'bad query ignored');
  // sidewall guide
  for (const part of ['aspect', 'radial', 'rim', 'width']) {
    await p.locator(`[data-parts] [data-part=${part}]`).focus();
    ok(await p.locator('[data-guide]').getAttribute('data-active') === part, `guide focus ${part}`);
  }
  await p.locator('[data-guide] tspan[data-part=rim]').dispatchEvent('click');
  ok(await p.locator('[data-parts] [data-part=rim]').getAttribute('aria-pressed') === 'true', 'guide tap on drawing');
  await ctx.close();
}

// ---------- homepage: selector, wheel, keyboard
{
  const p = watch(await browser.newPage({ viewport: { width: 1440, height: 900 } }), 'home');
  await p.goto(`${url}/`);
  await p.keyboard.press('Tab');
  ok(await p.evaluate(() => document.activeElement.className) === 'skip', 'skip link first');
  ok(await ready(p), '3D wheel loads in hero');
  const finish = p.locator('[data-wheel=finish]');
  for (const value of ['true', 'false']) {
    await finish.click();
    ok(await finish.getAttribute('aria-pressed') === value, 'wheel finish ' + value);
  }
  const yaw = () => p.evaluate(() => Number(document.querySelector('[data-wheel-stage]').dataset.yaw ?? NaN));
  const box = await p.locator('[data-wheel-stage] canvas').boundingBox();
  const x = box.x + box.width / 2, y = 450;
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 180, y, { steps: 8 }); await p.mouse.up();
  const dragged = await yaw();
  ok(dragged > -0.4, `drag turns the wheel (${dragged})`);
  await p.locator('[data-wheel=left]').click(); ok(await yaw() < dragged + 0.6, 'turn button');
  await p.locator('[data-wheel=reset]').click(); ok(Math.abs(await yaw() + 0.628) < 0.01, 'reset view');
  await p.locator('[data-wheel=pause]').click(); ok(await p.locator('[data-wheel=pause]').getAttribute('aria-pressed') === 'true', 'pause');
  for (const id of ['used-tires', 'tire-repair', 'mounting-balancing', 'wheels-rims', 'new-tires']) {
    await p.locator(`[aria-controls=panel-${id}]`).click();
    ok(await p.locator(`#panel-${id}`).evaluate((e) => e.hasAttribute('data-on')) && await p.locator('.picker-panel[data-on]').count() === 1, `selector ${id}`);
  }
  await p.locator('[aria-controls=panel-new-tires]').focus(); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
  ok(await p.locator('#panel-used-tires').evaluate((e) => e.hasAttribute('data-on')), 'selector by keyboard');
  await p.close();
}
// resizing the window never shows an empty wheel
{
  const p = watch(await browser.newPage({ viewport: { width: 1440, height: 900 } }), 'resize');
  await p.goto(`${url}/`); await ready(p);
  await p.evaluate(() => {
    window.seen = window.blank = 0;
    const c = document.querySelector('[data-wheel-stage] canvas');
    const x = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }).getContext('2d', { willReadFrequently: true });
    let first = true;
    new ResizeObserver(() => {
      if (first) { first = false; return; }
      x.clearRect(0, 0, 32, 32); x.drawImage(c, 0, 0, 32, 32); window.seen++;
      if (!x.getImageData(0, 0, 32, 32).data.some((v, i) => i % 4 === 3 && v)) window.blank++;
    }).observe(c.parentElement);
  });
  for (let i = 0; i < 10; i++) { await p.setViewportSize({ width: 1430 - i * 14, height: 900 }); await p.waitForTimeout(60); }
  const [seen, blank] = await p.evaluate(() => [window.seen, window.blank]);
  ok(seen > 4 && blank === 0, `wheel stays drawn while resizing (${blank} of ${seen} empty)`);
  await p.close();
}
// touch: a vertical swipe that starts on the wheel still scrolls
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = watch(await ctx.newPage(), 'touch');
  await p.goto(`${url}/`); await ready(p);
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 240, y: 330 }] });
  for (let i = 1; i <= 15; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 240 + i / 2, y: 330 - i * 15 }] }); await p.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(500);
  ok(await p.evaluate(() => scrollY) > 200, 'vertical swipe over the wheel scrolls');
  await p.evaluate(() => scrollTo(0, 0));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 260 }] });
  for (let i = 1; i < 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200 + i * 14, y: 260 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  ok(await p.evaluate(() => Number(document.querySelector('[data-wheel-stage]').dataset.yaw)) > -0.5, 'horizontal swipe turns the wheel');
  await ctx.close();
}
// reduced motion, no WebGL, no JavaScript
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const p = watch(await ctx.newPage(), 'reduced');
  await p.goto(`${url}/`); await ready(p);
  ok(await p.locator('[data-wheel=pause]').getAttribute('aria-pressed') === 'true', 'reduced motion starts paused');
  ok(await p.locator('.pre').count() === 0, 'reduced motion skips reveals');
  await ctx.close();

  const c2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await c2.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); }; });
  const q = watch(await c2.newPage(), 'nogl');
  await q.goto(`${url}/`);
  ok(await q.waitForSelector('[data-state=fallback]', { timeout: 8000 }).then(() => true, () => false), 'no WebGL falls back');
  await q.waitForSelector('[data-viewer=angles][data-loaded]');
  await q.waitForTimeout(700);
  const drawn = () => q.locator('[data-wheel-stage] canvas').evaluate((c) => {
    const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let solid = 0;
    for (let i = 3; i < px.length; i += 4) if (px[i] > 200) solid++;
    return getComputedStyle(c).opacity === '1' && solid / (c.width * c.height) > 0.3;
  });
  ok(await drawn(), 'fallback wheel visible');
  await q.locator('[data-wheel=reset]').click();
  await q.locator('[data-wheel=right]').click();
  ok(await q.waitForSelector('[data-frame="-4"]', { timeout: 5000 }).then(() => true, () => false), 'no WebGL turn');
  ok(await drawn(), 'turned fallback wheel visible');
  await q.locator('[data-wheel=reset]').click();
  ok(await q.waitForSelector('[data-frame="-18"]', { timeout: 5000 }).then(() => true, () => false), 'no WebGL reset');
  const rect=await q.locator('[data-wheel-stage] canvas').boundingBox();
  const x=rect.x+rect.width*.45, y=rect.y+rect.height*.5;
  await q.mouse.move(x,y); await q.mouse.down(); await q.mouse.move(x+100,y); await q.mouse.up();
  ok(await q.locator('[data-wheel-stage]').evaluate(el=>Number(el.dataset.yaw)>-.62),'no WebGL drag');
  await c2.close();

  const c3 = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
  const n = await c3.newPage();
  await n.goto(`${url}/`);
  ok(await n.locator('h1').isVisible() && await n.locator('.spec').innerText().then((t) => t.includes('9 AM to 6 PM')), 'works without JavaScript');
  await c3.close();
}
// ---------- accessibility
for (const w of [390, 1440]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
  for (const path of [...pages, '/tire-finder/?size=unknown', '/nope/']) {
    const p = await ctx.newPage();
    await p.goto(url + path); await p.waitForTimeout(500);
    const r = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).exclude('iframe').analyze();
    ok(!r.violations.length, `axe ${w} ${path}: ${r.violations.map((v) => `${v.id} x${v.nodes.length} ${v.nodes.slice(0, 2).map((n) => `${n.target} ${n.any[0]?.message ?? ''}`).join(' | ')}`).join('; ')}`);
    await p.close();
  }
  await ctx.close();
}
ok(!problems.length, `no console errors or missing files:\n  ${[...new Set(problems)].join('\n  ')}`);
console.log(`\n${passed} passed, ${failed.length} failed (${url})`);
await browser.close();
local?.server.close();
process.exit(failed.length ? 1 : 0);
