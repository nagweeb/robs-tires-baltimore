// node scripts/prepare-images.mjs <Blender renders>
import sharp from 'sharp';
const renders = process.argv[2];
const out = 'src/assets/img';
const bg = '#09090b';
for (const [src, name] of [['heroL', 'wheel'], ['exploded', 'exploded']]) await sharp(`${renders}/${src}.png`).webp({ quality: 90, alphaQuality: 95 }).toFile(`${out}/${name}.webp`);
for (const n of ['tread', 'sidewall']) await sharp(`${renders}/${n}.png`).flatten({ background: bg }).jpeg({ quality: 88 }).toFile(`${out}/${n}.jpg`);
for (const n of ['wall-wide', 'wall-tall']) await sharp(`${renders}/${n}.png`).removeAlpha().linear(0.92, -22).jpeg({ quality: 88 }).toFile(`${out}/${n}.jpg`);
