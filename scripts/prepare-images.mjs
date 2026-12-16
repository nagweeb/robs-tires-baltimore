// Grades the licensed photos to one monochrome look and stores web masters in src/assets.
// Real reds in a frame (gloves, a power tool) are kept, quietly. Everything else goes to neutral.
// node scripts/prepare-images.mjs <folder with originals> <folder with Blender renders> [contact sheet]
import sharp from 'sharp';
import fs from 'node:fs';

const [, , photos, renders, sheet] = process.argv;
const out = 'src/assets/img';
fs.mkdirSync(out, { recursive: true });

async function grade(input, { gain = 1, contrast = 1.08, pivot = 70, red = false }) {
  const { data, info } = await sharp(input).rotate()
    .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
    .removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 3) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const y = 0.32 * r + 0.56 * g + 0.12 * b;
    const l = Math.max(0, (y * gain - pivot) * contrast + pivot);
    let keep = 0;
    if (red) {
      const max = Math.max(r, g, b), min = Math.min(r, g, b), c = max - min;
      if (max === r && c > 60 && c / max > 0.55) {
        const hue = Math.abs((g - b) / c) * 60;
        keep = Math.max(0, 1 - hue / 17) * Math.min(1, (c - 60) / 50) * 0.8;
      }
    }
    const k = l / Math.max(y, 1);
    // a trace of cool in the neutrals, to sit on graphite
    data[i] = Math.min(255, l * 0.99 * (1 - keep) + r * k * keep);
    data[i + 1] = Math.min(255, l * 0.99 * (1 - keep) + g * k * keep);
    data[i + 2] = Math.min(255, l * 1.015 * (1 - keep) + b * k * keep);
  }
  return sharp(data, { raw: info });
}

const list = [
  ['new', 'new-tires', { gain: 0.78, contrast: 1.1 }],
  ['used', 'used-tires', { gain: 0.8, contrast: 1.12 }],
  ['repair', 'repair', { gain: 0.9, contrast: 1.08 }],
  ['mount', 'mounting', { gain: 1, contrast: 1.06, red: true }],
  ['balance', 'balancing', { gain: 1.08, contrast: 1.05, red: true }],
  ['rim', 'rims', { gain: 0.78, contrast: 1.15 }],
  ['shop', 'workshop', { gain: 0.92, contrast: 1.08 }],
  ['herring', 'herringbone', { gain: 0.85, contrast: 1.1 }],
  ['lug', 'lug', { gain: 0.8, contrast: 1.15, red: true }],
  ['tower', 'engine-house-6', { gain: 0.74, contrast: 1.22 }],
];
for (const [src, name, g] of list) await (await grade(`${photos}/${src}.jpg`, g)).jpeg({ quality: 86, mozjpeg: true }).toFile(`${out}/${name}.jpg`);

const bg = { r: 9, g: 9, b: 11 };
for (const [src, name] of [['heroL', 'wheel'], ['exploded', 'exploded']]) await sharp(`${renders}/${src}.png`).webp({ quality: 90, alphaQuality: 95 }).toFile(`${out}/${name}.webp`);
for (const n of ['tread', 'sidewall']) await sharp(`${renders}/${n}.png`).flatten({ background: bg }).jpeg({ quality: 88 }).toFile(`${out}/${n}.jpg`);
for (const n of ['wall-wide', 'wall-tall']) await sharp(`${renders}/${n}.png`).removeAlpha().linear(0.92, -22).jpeg({ quality: 88 }).toFile(`${out}/${n}.jpg`);

if (sheet) {
  const files = fs.readdirSync(out);
  const tiles = await Promise.all(files.map(async (f, i) => ({
    input: await sharp(`${out}/${f}`).resize(380, 300, { fit: 'contain', background: '#09090b' }).flatten({ background: '#09090b' }).png().toBuffer(),
    left: (i % 5) * 384, top: Math.floor(i / 5) * 304,
  })));
  await sharp({ create: { width: 1920, height: 304 * Math.ceil(files.length / 5), channels: 3, background: '#09090b' } }).composite(tiles).png().toFile(sheet);
}