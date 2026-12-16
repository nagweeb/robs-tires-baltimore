export type Condition = 'new' | 'used' | 'either';

export interface TireSize { width: number; aspect: number; rim: number; }

export interface Selection {
  size: TireSize;
  /** Sizes that do not use the metric format, such as 33x12.50R20, kept as typed. */
  custom: string | null;
  unknown: boolean;
  vehicle: string;
  qty: number;
  condition: Condition;
  notes: string;
}

const range = (a: number, b: number, step: number) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step);

export const WIDTHS = range(125, 355, 10);
export const ASPECTS = range(25, 85, 5);
export const RIMS = [...range(13, 24, 1), 26, 28];
export const QTYS = [1, 2, 3, 4, 5, 6];

export const DEFAULT: Selection = {
  size: { width: 225, aspect: 45, rim: 17 },
  custom: null, unknown: false, vehicle: '', qty: 2, condition: 'either', notes: '',
};

export const formatSize = (s: TireSize) => `${s.width}/${s.aspect}R${s.rim}`;

export type Parsed =
  | { ok: true; size: TireSize; custom: null }
  | { ok: true; size: null; custom: string }
  | { ok: false; error: string };

/** Reads what people actually type: 225/45R17, P225/45ZR17 94W, 225 45 17, 33x12.50R20. */
export function parseSize(input: string): Parsed {
  const t = input.trim().toUpperCase().replace(/\s+/g, ' ');
  if (!t) return { ok: false, error: 'Type the size from your tire, for example 225/45R17.' };

  const flot = t.match(/^(?:LT ?)?(\d{2}(?:\.\d{1,2})?) ?[X*] ?(\d{1,2}(?:\.\d{1,2})?) ?-?R? ?(\d{2})(?:LT)?(?: .*)?$/);
  if (flot) {
    const [h, w, d] = flot.slice(1).map(Number);
    if (h >= 24 && h <= 44 && w >= 7 && w <= 16 && d >= 13 && d <= 28 && h > d) {
      return { ok: true, size: null, custom: `${flot[1]}x${flot[2]}R${flot[3]}` };
    }
    return { ok: false, error: 'That does not read as a tire size. Check the numbers on the sidewall.' };
  }

  const m = t.match(/^(?:P|LT|ST|T)? ?(\d{3}) ?[\/\- ] ?(\d{2}) ?[\/\- ]? ?(?:Z?RF?|[BD])? ?-? ?(\d{2})(?:C|LT)?(?: .*)?$/);
  if (!m) return { ok: false, error: 'Use the format 225/45R17: width, aspect ratio, then rim diameter.' };
  const [width, aspect, rim] = m.slice(1).map(Number);
  if (width < 125 || width > 355 || width % 5) return { ok: false, error: `${width} is not a usual tire width. Most run from 125 to 355 and end in 5.` };
  if (aspect < 25 || aspect > 85 || aspect % 5) return { ok: false, error: `${aspect} is not a usual aspect ratio. Most run from 25 to 85 in steps of 5.` };
  if (!RIMS.includes(rim)) return { ok: false, error: `${rim} is not a usual rim diameter. Most run from 13 to 28 inches.` };
  return { ok: true, size: { width, aspect, rim }, custom: null };
}

/** Plain geometry from the three numbers. Says nothing about what fits a vehicle. */
export function dimensions(s: TireSize) {
  const sidewall = (s.width * s.aspect) / 100;
  const overall = s.rim * 25.4 + sidewall * 2;
  return { sidewallMm: Math.round(sidewall), overallIn: Math.round((overall / 25.4) * 10) / 10 };
}

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six'];

export const sizeLabel = (s: Selection) => (s.unknown ? 'Size not known yet' : s.custom ?? formatSize(s.size));
export const qtyLabel = (n: number) => `${n} ${n === 1 ? 'tire' : 'tires'}`;
export const conditionLabel = (c: Condition) => ({ new: 'New', used: 'Used', either: 'New or used' })[c];

export function inquiry(s: Selection): string {
  const n = WORDS[s.qty] ?? String(s.qty);
  const noun = s.qty === 1 ? 'tire' : 'tires';
  const kind = { new: 'new', used: 'used', either: 'new or used' }[s.condition];
  const ask = `Do you have any ${kind} options available, and what would the price be?`;
  const vehicle = s.vehicle.trim();
  const notes = s.notes.trim();
  const open = s.unknown
    ? `Hi, I'm looking for ${n} ${noun}${vehicle ? ` for my ${vehicle}` : ''}. I don't know the size yet. Can you help me work it out?`
    : `Hi, I'm looking for ${n} ${sizeLabel(s)} ${noun}.`;
  return [open, ask, notes && `${notes}${/[.!?]$/.test(notes) ? '' : '.'}`].filter(Boolean).join(' ');
}

export function toQuery(s: Selection) {
  const q = new URLSearchParams();
  if (s.unknown) q.set('size', 'unknown');
  else if (s.custom) q.set('size', s.custom);
  else q.set('size', formatSize(s.size));
  q.set('qty', String(s.qty));
  q.set('type', s.condition);
  return q.toString();
}

export function fromQuery(search: string): Partial<Selection> {
  const q = new URLSearchParams(search);
  const out: Partial<Selection> = {};
  const size = q.get('size');
  if (size === 'unknown') out.unknown = true;
  else if (size) {
    const p = parseSize(size);
    if (p.ok) { if (p.size) out.size = p.size; out.custom = p.custom; }
  }
  const qty = Number(q.get('qty'));
  if (QTYS.includes(qty)) out.qty = qty;
  const type = q.get('type');
  if (type === 'new' || type === 'used' || type === 'either') out.condition = type;
  return out;
}