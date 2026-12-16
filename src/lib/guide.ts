import type { TireSize } from './tire.ts';

export const PARTS = ['width', 'aspect', 'radial', 'rim'] as const;
export type Part = (typeof PARTS)[number];

const n = (v: number) => Math.round(v * 10) / 10;

/** Two dimension arrows and a line between them. */
function dim(x1: number, y1: number, x2: number, y2: number) {
  const flat = y1 === y2;
  const a = flat ? `M${n(x1 + 12)} ${n(y1 - 6)}l-12 6l12 6M${n(x2 - 12)} ${n(y2 - 6)}l12 6l-12 6` : `M${n(x1 - 6)} ${n(y1 + 12)}l6 -12l6 12M${n(x2 - 6)} ${n(y2 - 12)}l6 12l6 -12`;
  return `<path d="M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}${a}"/>`;
}

/**
 * The tire drawn to scale from its three numbers: side view on the left,
 * cut section on the right. Rendered on the server, then redrawn when the size changes.
 * viewBox is 900 by 580.
 */
export function guideSvg({ width, aspect, rim }: TireSize): string {
  const side = (width * aspect) / 100;
  const outer = (rim * 25.4) / 2 + side;
  const cx = 258, cy = 316, R = 248;
  const k = R / outer;
  const r = (rim * 25.4 * k) / 2;
  const h = side * k;
  const w = width * k;
  const sx = 690, l = sx - w / 2, e = sx + w / 2;
  const mid = r + h * 0.5;
  const font = Math.min(60, h * 0.62);
  const base = mid - font * 0.36;

  const cords = Array.from({ length: 120 }, (_, i) => {
    const a = (i * Math.PI) / 60, c = Math.cos(a), s = Math.sin(a);
    return `M${n(cx + c * (r + 6))} ${n(cy + s * (r + 6))}L${n(cx + c * (R - 10))} ${n(cy + s * (R - 10))}`;
  }).join('');
  const tread = Array.from({ length: 72 }, (_, i) => {
    const a = (i * Math.PI) / 36, c = Math.cos(a), s = Math.sin(a);
    return `M${n(cx + c * (R - 9))} ${n(cy + s * (R - 9))}L${n(cx + c * R)} ${n(cy + s * R)}`;
  }).join('');
  const spokes = Array.from({ length: 5 }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5, p = (d: number, o: number) => `${n(cx + Math.cos(a + o) * d)} ${n(cy + Math.sin(a + o) * d)}`;
    return `M${p(34, -0.35)}L${p(r - 12, -0.13)}M${p(34, 0.35)}L${p(r - 12, 0.13)}`;
  }).join('');

  // one half of the cut section: f is -1 for the top, 1 for the bottom
  const half = (f: number) => {
    const o = cy + f * R, b = cy + f * r, t = Math.min(13, h * 0.2), c = Math.min(w * 0.16, h * 0.5);
    const y = (d: number) => n(o - f * d);
    return `<path class="cut" d="M${n(l + w * 0.1)} ${n(b)}C${n(l - 5)} ${y(h * 0.62)} ${n(l - 2)} ${y(h * 0.3)} ${n(l + c * 0.4)} ${y(c * 0.5)}Q${n(l + c * 0.7)} ${n(o)} ${n(l + c * 1.5)} ${n(o)}H${n(e - c * 1.5)}Q${n(e - c * 0.7)} ${n(o)} ${n(e - c * 0.4)} ${y(c * 0.5)}C${n(e + 2)} ${y(h * 0.3)} ${n(e + 5)} ${y(h * 0.62)} ${n(e - w * 0.1)} ${n(b)}H${n(e - w * 0.1 - t)}C${n(e - t + 3)} ${y(h * 0.6)} ${n(e - t)} ${y(h * 0.42)} ${n(e - c - t * 0.6)} ${y(t * 1.5)}H${n(l + c + t * 0.6)}C${n(l + t)} ${y(h * 0.42)} ${n(l + t - 3)} ${y(h * 0.6)} ${n(l + w * 0.1 + t)} ${n(b)}Z"/>`;
  };
  const well = (f: number) => {
    const b = cy + f * r, d = cy + f * (r - 16);
    return `M${n(l + w * 0.06)} ${n(b + f * 9)}V${n(b)}H${n(l + w * 0.3)}L${n(l + w * 0.38)} ${n(d)}H${n(l + w * 0.62)}L${n(l + w * 0.7)} ${n(b)}H${n(e - w * 0.06)}V${n(b + f * 9)}`;
  };
  const top = cy - R, beadT = cy - r, beadB = cy + r, out = Math.min(e + 34, 846);

  return `
<defs><path id="size-arc" d="M${n(cx - base)} ${cy}A${n(base)} ${n(base)} 0 0 1 ${n(cx + base)} ${cy}"/></defs>
<circle class="body" cx="${cx}" cy="${cy}" r="${n((R + r) / 2)}" stroke-width="${n(h)}"/>
<path class="cords" d="${cords}"/>
<path class="ink" d="${tread}"/>
<circle class="ink" cx="${cx}" cy="${cy}" r="${R}"/>
<g class="rim-ink"><circle cx="${cx}" cy="${cy}" r="${n(r)}"/><circle cx="${cx}" cy="${cy}" r="${n(r - 9)}"/><circle cx="${cx}" cy="${cy}" r="30"/><path d="${spokes}"/></g>
<text class="side-text" style="font-size:${n(font)}px" text-anchor="middle"><textPath href="#size-arc" startOffset="50%"><tspan data-part="width">${width}</tspan><tspan class="slash">/</tspan><tspan data-part="aspect">${aspect}</tspan><tspan data-part="radial" dx="5">R</tspan><tspan data-part="rim" dx="2">${rim}</tspan></textPath></text>
${half(-1)}${half(1)}
<path class="rim-ink" d="${well(-1)}${well(1)}"/>
<path class="axis" d="M${cx - 20} ${cy}H${cx + 20}M${cx} ${cy - 20}V${cy + 20}M${n(l + w * 0.06)} ${n(beadT)}V${n(beadB)}M${n(e - w * 0.06)} ${n(beadT)}V${n(beadB)}"/>
<g class="dim" data-dim="width"><path class="ext" d="M${n(l)} ${n(top + 30)}V26M${n(e)} ${n(top + 30)}V26"/>${dim(l, 38, e, 38)}<text x="${n(e + 16)}" y="48">${width} mm</text></g>
<g class="dim" data-dim="aspect"><path class="ext" d="M${n(e - 14)} ${n(top)}H${n(out + 10)}M${n(e - 4)} ${n(beadT)}H${n(out + 10)}"/>${dim(out, top, out, beadT)}<text x="${n(sx)}" y="${n(beadT + 62)}" text-anchor="middle">${aspect}% = ${Math.round(side)} mm</text></g>
<g class="dim" data-dim="radial"><path class="ext" d="M${n(l + 10)} ${n(top + 9)}H${n(e - 10)}M${n(l + 10)} ${n(cy + R - 9)}H${n(e - 10)}"/><text x="${n(sx)}" y="${cy + 10}" text-anchor="middle">Radial cords</text></g>
<g class="dim" data-dim="rim"><path class="ext" d="M${cx} ${n(beadT)}H${n(sx + 12)}M${cx} ${n(beadB)}H${n(sx + 12)}"/>${dim(sx, beadT, sx, beadB)}<text x="${n(sx + 20)}" y="${cy + 10}">${rim} in</text></g>`;
}
