import { formatSize } from '../lib/tire.ts';

// service selector
const picker = document.querySelector('[data-picker]');
const buttons = [...(picker?.querySelectorAll<HTMLButtonElement>('.picker-btn') ?? [])];
const narrow = matchMedia('(max-width: 999px)');
const show = (b: HTMLButtonElement) => {
  const close = b.getAttribute('aria-expanded') === 'true' && narrow.matches;
  const top = b.getBoundingClientRect().top;
  for (const x of buttons) {
    const on = x === b && !close;
    x.setAttribute('aria-expanded', String(on));
    document.getElementById(x.getAttribute('aria-controls')!)!.toggleAttribute('data-on', on);
  }
  // opening one panel closes another above it: keep the tapped row under the thumb
  if (narrow.matches) scrollBy({ top: b.getBoundingClientRect().top - top, behavior: 'instant' });
};
buttons.forEach((b, i) => {
  b.addEventListener('click', () => show(b));
  b.addEventListener('keydown', (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    buttons[(i + step + buttons.length) % buttons.length].focus();
  });
});
narrow.addEventListener('change', () => {
  if (!narrow.matches && !buttons.some((b) => b.getAttribute('aria-expanded') === 'true')) show(buttons[0]);
});

// the compact finder hands its choices to the full one
const form = document.querySelector<HTMLFormElement>('[data-home-finder]');
form?.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = new FormData(form);
  const size = formatSize({ width: Number(f.get('width')), aspect: Number(f.get('aspect')), rim: Number(f.get('rim')) });
  location.href = `${form.action}?${new URLSearchParams({ size, qty: String(f.get('qty')), type: String(f.get('type')) })}#request`;
});
