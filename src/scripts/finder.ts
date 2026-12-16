import {
  DEFAULT, conditionLabel, dimensions, formatSize, fromQuery, inquiry, parseSize, qtyLabel, sizeLabel, toQuery,
  type Condition, type Selection, type TireSize,
} from '../lib/tire.ts';
import { guideSvg } from '../lib/guide.ts';
import type { WheelHandle } from './wheel.ts';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
const form = $<HTMLFormElement>('[data-finder]');
const field = <T extends Element = HTMLInputElement>(name: string) => $<T>(`[name="${name}"]`, form);
const selects = { width: field<HTMLSelectElement>('width'), aspect: field<HTMLSelectElement>('aspect'), rim: field<HTMLSelectElement>('rim') };
const typed = field('typed');
const vehicle = field('vehicle');
const notes = field<HTMLTextAreaElement>('notes');
const unknown = field('unknown');
const msg = $('[data-msg]');
const custom = $('[data-custom]');
const guide = $<SVGElement>('[data-guide]');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const fresh = (): Selection => ({ ...DEFAULT, size: { ...DEFAULT.size } });
const initial = fromQuery(location.search);
let state: Selection = { ...fresh(), ...initial };
if (initial.size || initial.custom) typed.value = sizeLabel(state);
let wheel: WheelHandle | null = null;
let drawn = formatSize(DEFAULT.size);

/** Flotation sizes such as 33x12.50R20 turned into the metric triple, for drawing only. */
function metric(s: Selection): TireSize {
  const m = s.custom?.match(/^([\d.]+)x([\d.]+)R(\d+)$/);
  if (!m) return s.size;
  const [h, w, rim] = m.slice(1).map(Number);
  const width = Math.round(w * 25.4);
  return { width, aspect: Math.round((((h - rim) / 2) * 25.4 * 100) / width), rim };
}

const set = (sel: string, text: string) => { $(sel).textContent = text; };

function render(save = true) {
  const shape = metric(state);
  // The parser also accepts widths ending in zero, absent from the usual list.
  const width = String(state.size.width);
  if (![...selects.width.options].some((option) => option.value === width)) {
    selects.width.add(new Option(width, width));
  }
  // controls
  for (const k of ['width', 'aspect', 'rim'] as const) selects[k].value = String(state.size[k]);
  for (const r of form.querySelectorAll<HTMLInputElement>('[name="qty"]')) r.checked = Number(r.value) === state.qty;
  for (const r of form.querySelectorAll<HTMLInputElement>('[name="type"]')) r.checked = r.value === state.condition;
  unknown.checked = state.unknown;
  $('[data-known]').hidden = state.unknown;
  $('[data-unknown]').hidden = !state.unknown;
  custom.hidden = !state.custom;
  if (state.custom) custom.textContent = `Using ${state.custom} as typed. Change a number above to go back to the metric size.`;

  // numbers, request, drawing
  const d = dimensions(shape);
  set('[data-sidewall]', state.unknown ? '?' : String(d.sidewallMm));
  set('[data-overall]', state.unknown ? '?' : String(d.overallIn));
  set('[data-sum-size]', state.unknown ? 'Size to check' : sizeLabel(state));
  set('[data-sum-qty]', qtyLabel(state.qty));
  set('[data-sum-type]', conditionLabel(state.condition));
  set('[data-text]', inquiry(state));
  const id = formatSize(shape);
  if (id !== drawn) {
    drawn = id;
    guide.innerHTML = guideSvg(shape);
    set('[data-val="width"]', String(shape.width));
    set('[data-val="aspect"]', String(shape.aspect));
    set('[data-val="rim"]', String(shape.rim));
  }
  wheel?.setSize(shape, state.unknown ? 'YOUR SIZE' : sizeLabel(state));

  if (save) {
    try { sessionStorage.setItem('rt-request', inquiry(state)); } catch { /* private mode: the request still shows here */ }
    history.replaceState(null, '', `${location.pathname}?${toQuery(state)}${location.hash}`);
  }
}

function error(text: string) {
  msg.textContent = text;
  msg.toggleAttribute('data-error', !!text);
  if (text) typed.setAttribute('aria-invalid', 'true');
  else typed.removeAttribute('aria-invalid');
}

/** Applies the typed size. Returns false, with a message, when it cannot be read. */
function useTyped() {
  const p = parseSize(typed.value);
  if (!p.ok) { error(p.error); return false; }
  error('');
  if (p.size) { state.size = p.size; state.custom = null; } else state.custom = p.custom;
  typed.value = sizeLabel(state);
  msg.textContent = `Set to ${sizeLabel(state)}.`;
  render();
  return true;
}

const goTo = (el: Element, focus?: HTMLElement) => {
  el.scrollIntoView({ behavior: calm.matches ? 'instant' : 'smooth', block: 'start' });
  focus?.focus({ preventScroll: true });
};

form.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.name in selects) { state.size = { ...state.size, [t.name]: Number(t.value) }; state.custom = null; typed.value = sizeLabel(state); error(''); }
  else if (t.name === 'qty') state.qty = Number(t.value);
  else if (t.name === 'type') state.condition = t.value as Condition;
  else if (t.name === 'unknown') { state.unknown = t.checked; error(''); typed.value = state.unknown ? '' : sizeLabel(state); }
  else return;
  render();
  if (t.name === 'unknown' && t.checked) vehicle.focus();
});
form.addEventListener('input', (e) => {
  if (e.target === vehicle) state.vehicle = vehicle.value;
  else if (e.target === notes) state.notes = notes.value;
  else { if (e.target === typed && msg.textContent) error(''); return; }
  render();
});
$('[data-use]').addEventListener('click', () => { if (!useTyped()) typed.focus(); });
typed.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  useTyped();
});
form.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!state.unknown && typed.value.trim() && typed.value !== sizeLabel(state)) {
    if (!useTyped()) { typed.focus(); return; }
  } else {
    if (!state.unknown) { typed.value = sizeLabel(state); error(''); }
    render();
  }
  goTo($('#request'), $('#request-h'));
});

$('[data-edit]').addEventListener('click', () => goTo($('#configure'), state.unknown ? vehicle : selects.width));
$('[data-reset]').addEventListener('click', () => {
  state = fresh();
  form.reset();
  error('');
  render(false);
  try { sessionStorage.removeItem('rt-request'); } catch { /* nothing was stored */ }
  history.replaceState(null, '', location.pathname);
  goTo($('#configure'), selects.width);
});
$('[data-no-size]').addEventListener('click', () => {
  state.unknown = true;
  typed.value = '';
  error('');
  render();
  goTo($('#configure'), vehicle);
});

// ---- sidewall guide: hover, focus or tap a part, on the drawing or in the list
const partButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-parts] button')];
const pick = (id?: string) => {
  if (!id) return;
  guide.setAttribute('data-active', id);
  for (const b of partButtons) b.setAttribute('aria-pressed', String(b.dataset.part === id));
};
for (const b of partButtons) for (const ev of ['mouseenter', 'focus', 'click']) b.addEventListener(ev, () => pick(b.dataset.part));
for (const ev of ['pointerover', 'click']) guide.addEventListener(ev, (e) => pick((e.target as SVGElement).dataset?.part));

addEventListener('wheel-ready', (e) => {
  wheel = (e as CustomEvent<WheelHandle>).detail;
  render(false);
});
render(location.search.length > 1);
