/**
 * The wheel for browsers without a graphics card to draw on: WebGL missing, blocked, or
 * emulated on the processor (Chrome with hardware acceleration off). It plays frames
 * rendered from the same model by scripts/render-angles.mjs, one every two degrees.
 */
const STEP = 2;
const LAST = 36; // frames run from -36 to 36
const REST = -18;
const RAD = (STEP * Math.PI) / 180;

export function turntable(stage: HTMLElement) {
  if (stage.dataset.viewer) return;
  stage.dataset.viewer = 'angles';
  stage.dataset.state = 'fallback';

  // fresh nodes: the old canvas may be tied to a lost WebGL context, the old buttons to the 3D view
  const old = stage.querySelector('canvas')!;
  const canvas = old.cloneNode() as HTMLCanvasElement;
  old.replaceWith(canvas);
  const ctx = canvas.getContext('2d');
  const controls = stage.querySelector<HTMLElement>('.wheel-controls')!;
  const bar = controls.cloneNode(true) as HTMLElement;
  controls.replaceWith(bar);
  for (const name of ['finish', 'pause']) bar.querySelector(`[data-wheel="${name}"]`)?.remove();
  if (!ctx) return;

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v: number) => Math.max(-LAST, Math.min(LAST, v));
  const frames = new Map<number, HTMLImageElement>();
  const loading = new Set<number>();
  let angle = REST, goal = REST, speed = 0, frame = 0, last = 0, shown = NaN, touched = false;

  async function load(i: number) {
    if (frames.has(i) || loading.has(i)) return;
    loading.add(i);
    const img = new Image();
    img.src = new URL(`../angles/${i}.webp`, new URL(stage.dataset.model!, location.href)).href;
    try { await img.decode(); frames.set(i, img); } catch { /* try again if it is needed later */ }
    loading.delete(i);
    if (i === Math.round(angle) || Number.isNaN(shown)) draw();
  }

  /** The wanted frame, or the closest one that has arrived. */
  function draw() {
    const want = Math.round(angle);
    let best = NaN;
    for (const i of frames.keys()) if (Number.isNaN(best) || Math.abs(i - want) < Math.abs(best - want)) best = i;
    if (best !== want) void load(want);
    if (Number.isNaN(best) || best === shown) return;
    const img = frames.get(best)!;
    if (canvas.width !== img.naturalWidth) canvas.width = canvas.height = img.naturalWidth;
    ctx!.clearRect(0, 0, canvas.width, canvas.height);
    ctx!.drawImage(img, 0, 0);
    shown = best;
    stage.dataset.frame = String(best);
  }

  function tick(now: number) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    angle = calm.matches ? goal : goal + (angle - goal) * Math.exp(-speed * dt);
    const done = Math.abs(goal - angle) < 0.05;
    if (done) angle = goal;
    draw();
    frame = done ? 0 : requestAnimationFrame(tick);
  }
  function turnTo(value: number, rate: number) {
    goal = clamp(value);
    speed = rate;
    stage.dataset.yaw = (goal * RAD).toFixed(3);
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
  }

  const on = (name: string, fn: () => void) => bar.querySelector(`[data-wheel="${name}"]`)?.addEventListener('click', () => { touched = true; fn(); });
  on('left', () => turnTo(goal - 14, 6));
  on('right', () => turnTo(goal + 14, 6));
  on('reset', () => turnTo(REST, 5));

  let px = 0, pt = 0, flick = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    touched = true; px = e.clientX; pt = e.timeStamp; flick = 0;
    canvas.setPointerCapture(e.pointerId);
    stage.dataset.drag = '';
  });
  canvas.addEventListener('pointermove', (e) => {
    if (stage.dataset.drag === undefined) return;
    // same feel as the 3D wheel: 3.4 radians across the stage
    const d = ((e.clientX - px) / canvas.clientWidth) * (3.4 / RAD);
    flick = flick * 0.6 + (d / Math.max(1, e.timeStamp - pt)) * 0.4;
    px = e.clientX; pt = e.timeStamp;
    turnTo(goal + d, 30);
  });
  const drop = (e: PointerEvent) => {
    if (stage.dataset.drag === undefined) return;
    delete stage.dataset.drag;
    if (e.timeStamp - pt < 90) turnTo(goal + flick * 160, 6);
  };
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);

  // resting frame first, then outwards from it, a few at a time
  stage.dataset.yaw = (REST * RAD).toFixed(3);
  const order = Array.from({ length: LAST * 2 + 1 }, (_, i) => i - LAST).sort((a, b) => Math.abs(a - REST) - Math.abs(b - REST));
  const ahead = async () => { for (let i = order.shift(); i !== undefined; i = order.shift()) await load(i); };
  void load(REST).then(async () => {
    const near = order.splice(0, 13);
    await Promise.all(near.map(load));
    // one slow quarter look around, so it is clear the wheel turns
    if (!touched && !calm.matches) {
      turnTo(REST + 6, 2.2);
      setTimeout(() => { if (!touched) turnTo(REST, 1.8); }, 1900);
    }
    await Promise.all([ahead(), ahead(), ahead()]);
    stage.dataset.loaded = '';
  });
}
