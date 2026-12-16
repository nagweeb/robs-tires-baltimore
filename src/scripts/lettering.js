/**
 * Draws the moulded sidewall lettering as a height map (white = raised).
 * The strip wraps once around the tire: x runs clockwise, starting at 3 o'clock,
 * and the top of the strip is the outer edge.
 *
 * Used at run time by the 3D wheel, and offline to make blender/lettering.png.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} w strip width in px
 * @param {number} h strip height in px
 * @param {string} size tire size, for example 225/45R17
 */
export function drawLettering(ctx, w, h, size) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  /** @param {string} t @param {number} turn 0..1 clockwise from 3 o'clock @param {number} px @param {number} stretch @param {string} font @param {string} tone @param {number} [dy] */
  const put = (t, turn, px, stretch, font, tone, dy = 0) => {
    for (const wrap of [-1, 0, 1]) {
      ctx.save();
      ctx.translate((turn + wrap) * w, h / 2 + dy * h);
      ctx.scale(stretch, 1);
      ctx.font = `${px * h}px ${font}`;
      ctx.fillStyle = tone;
      ctx.fillText(t, 0, 0);
      ctx.restore();
    }
  };
  const big = 'Anton, Impact, sans-serif';

  // 0.75 is the top of the tire, 0.25 the bottom
  put("ROB'S TIRES", 0.75, 0.62, 1.5, big, '#fff', 0.02);
  put("ROB'S TIRES", 0.25, 0.62, 1.5, big, '#fff', 0.02);
  put(size, 0.965, 0.5, 1.4, big, '#f2f2f2', 0.02);
  put(size, 0.465, 0.5, 1.4, big, '#f2f2f2', 0.02);
  put('BALTIMORE MD', 0.565, 0.24, 1.7, big, '#b5b5b5', 0.14);
  put('BALTIMORE MD', 0.065, 0.24, 1.7, big, '#b5b5b5', 0.14);

  // fine serrations between the words, cut the way real moulds fill empty space
  ctx.fillStyle = '#6f6f6f';
  const serr = (/** @type {number} */ a, /** @type {number} */ b) => {
    const step = w / 620;
    for (let x = a * w; x < b * w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, h * 0.72);
      ctx.lineTo(x + step * 0.45, h * 0.72);
      ctx.lineTo(x + step * 1.75, h * 0.34);
      ctx.lineTo(x + step * 1.3, h * 0.34);
      ctx.fill();
    }
  };
  serr(0.13, 0.168);
  serr(0.335, 0.4);
  serr(0.63, 0.668);
  serr(0.835, 0.9);
}
