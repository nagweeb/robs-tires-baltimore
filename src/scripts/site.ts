import { exceptions, week } from '../data/business.ts';
import { turntable } from './turntable.ts';
import { getStatus, formatSpan, localClock } from '../lib/hours.ts';

const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];

// ---- opening status, in Baltimore time
function status() {
  const now = new Date();
  const s = getStatus(now, week, exceptions);
  const label = s.holiday ? `${s.holiday}: hours may differ, call first` : s.label;
  $$('[data-status]').forEach((el) => { el.textContent = label; el.dataset.open = String(s.open && !s.holiday); });
  $$('[data-today]').forEach((el) => { el.textContent = formatSpan(s.today); });
  const { day } = localClock(now);
  $$('[data-day]').forEach((el) => el.toggleAttribute('data-now', Number(el.dataset.day) === day));
}
status();
setInterval(status, 30_000);

// ---- header and mobile menu
const header = document.querySelector<HTMLElement>('[data-header]')!;
const onScroll = () => header.toggleAttribute('data-scrolled', scrollY > 24);
onScroll();
addEventListener('scroll', onScroll, { passive: true });

const btn = document.querySelector<HTMLButtonElement>('[data-menu-btn]')!;
const menu = document.querySelector<HTMLElement>('[data-menu]')!;
const label = btn.querySelector('[data-menu-label]')!;
function setMenu(open: boolean) {
  menu.hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
  label.textContent = open ? 'Close' : 'Menu';
  document.documentElement.toggleAttribute('data-menu-open', open);
  for (const el of $$('main, .site-footer, .action-bar')) el.inert = open;
}
btn.addEventListener('click', () => setMenu(!!menu.hidden));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); btn.focus(); } });
matchMedia('(min-width: 1000px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });
addEventListener('pageshow', () => setMenu(false));

// ---- copy buttons: data-copy holds the text, or data-copy-from points at an element
export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const t = Object.assign(document.createElement('textarea'), { value: text });
    t.style.cssText = 'position:fixed;opacity:0';
    document.body.append(t);
    const previous = document.activeElement;
    try {
      t.select();
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      t.remove();
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    }
  }
}
document.addEventListener('click', async (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>('[data-copy],[data-copy-from]');
  if (!b) return;
  const text = b.dataset.copy ?? document.querySelector(b.dataset.copyFrom!)?.textContent?.trim() ?? '';
  const ok = await copy(text);
  if (!ok && b.dataset.copyFrom) {
    const source = document.querySelector(b.dataset.copyFrom);
    const selection = window.getSelection();
    if (source && selection) selection.selectAllChildren(source);
  }
  const out = b.querySelector<HTMLElement>('[data-copy-label]')!;
  out.dataset.idle ??= out.textContent!;
  out.textContent = ok ? 'Copied' : 'Copy manually';
  b.toggleAttribute('data-copied', ok);
  clearTimeout(Number(b.dataset.timer));
  b.dataset.timer = String(setTimeout(() => { out.textContent = out.dataset.idle!; b.removeAttribute('data-copied'); }, ok ? 2200 : 6000));
});

// ---- one quiet reveal per section
if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  $$('[data-reveal]').forEach((el) => {
    if (el.getBoundingClientRect().top > innerHeight) { el.classList.add('pre'); io.observe(el); }
  });
}

// ---- the wheel: live 3D with a graphics card, rendered frames without one
const stage = document.querySelector<HTMLElement>('[data-wheel-stage]');
if (stage) {
  const start = async () => {
    const canvas = stage.querySelector('canvas')!;
    canvas.addEventListener('webglcontextlost', () => turntable(stage), {once:true});
    try {
      const { mountWheel } = await import('./wheel.ts');
      const handle = await mountWheel(stage);
      if (!handle) return turntable(stage);
      dispatchEvent(new CustomEvent('wheel-ready', { detail: handle }));
    } catch { turntable(stage); }
  };
  new IntersectionObserver(([entry], io) => {
    if (!entry.isIntersecting) return;
    io.disconnect();
    void start();
  }, { rootMargin: '200px' }).observe(stage);
}
