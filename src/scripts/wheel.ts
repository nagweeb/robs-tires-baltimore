/**
 * The interactive wheel. One model serves the hero and the Tire Finder.
 *
 * Markup comes from components/Wheel.astro: a square stage with a rendered poster.
 * The poster matches the opening camera, so the canvas can fade in over it. If WebGL
 * is unavailable the multi-angle viewer takes over.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { drawLettering } from './lettering.js';
import { formatSize, type TireSize } from '../lib/tire.ts';

const PITCHES = 68;
const MM = 100; // the model uses 1 unit = 100 mm
const REF = { width: 225, aspect: 45, rim: 17 };
const REF_RIM = (REF.rim * 25.4) / 2;
const REF_SIDE = (REF.width * REF.aspect) / 100;
const REST = { yaw: -36 * THREE.MathUtils.DEG2RAD, roll: -8 * THREE.MathUtils.DEG2RAD };

export interface WheelHandle {
  setSize(size: TireSize, label?: string): void;
  /** A still at the given angle, as a PNG data URL. Used by scripts/render-angles.mjs. */
  snapshot(yaw: number, px: number): string;
}

const damp = (a: number, b: number, rate: number, dt: number) => b + (a - b) * Math.exp(-rate * dt);

export async function mountWheel(stage: HTMLElement): Promise<WheelHandle | null> {
  const canvas = stage.querySelector('canvas')!;
  const finder = stage.dataset.mode === 'finder';
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const small = matchMedia('(max-width: 800px)').matches;

  let renderer: THREE.WebGLRenderer;
  try {
    // Null when WebGL would run on the processor: too slow to feel right, so frames are used instead.
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
    if (!context) return null;
    renderer = new THREE.WebGLRenderer({
      context,
      canvas, alpha: true, antialias: true, powerPreference: 'high-performance',
    });
  } catch {
    stage.dataset.state = 'fallback';
    return null;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.78;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28.07, 1, 5, 40);
  camera.position.set(0, 1.1, 17);
  camera.lookAt(0, 0, 0);

  // ---------------------------------------------------------------- studio
  // Light cards in the same places as the Blender rig, baked into a reflection map.
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x050506);
  const card = (pos: [number, number, number], size: [number, number], power: number, color = 0xffffff) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(...size),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }),
    );
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    studio.add(m);
  };
  card([-4, 9, 9], [13, 3.6], 11);
  card([9, 4, 2], [1.6, 9], 20);
  card([-13, 1, 8], [3.6, 10], 9);
  card([-2, -8, 14], [10, 3], 2.2);
  card([5, 6, -8], [8, 3], 12);
  card([8, -6, -1], [1, 4], 2, 0xff1a1a);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(studio, 0.015, 0.1, 60).texture;
  pmrem.dispose();

  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-3, 8, 10);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 4, far: 22 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  const rake = new THREE.DirectionalLight(0xffffff, 3);
  rake.position.set(9, 4.5, 1.2);
  const back = new THREE.DirectionalLight(0xffffff, 1.2);
  back.position.set(5, 7, -8);
  scene.add(key, rake, back);

  // ----------------------------------------------------------------- model
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  let gltf;
  try {
    gltf = await loader.loadAsync(stage.dataset.model!);
    await document.fonts.load('40px Anton').catch(() => {});
  } catch {
    renderer.dispose();
    stage.dataset.state = 'fallback';
    return null;
  }

  // A context loss during the async model load may already have activated the viewer.
  if (stage.dataset.viewer) { renderer.dispose(); return null; }

  const root = new THREE.Group();
  const spin = new THREE.Group();
  const fixed = new THREE.Group();
  root.add(spin, fixed);
  scene.add(root);

  // envMap is set per material, because envMapIntensity is ignored for scene.environment
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ envMap: env, ...o });
  const lin = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b);
  const materials: Record<string, THREE.MeshStandardMaterial> = {
    rubber: std({ color: lin(0.02, 0.02, 0.021), roughness: 0.62, vertexColors: true, envMapIntensity: 0.4 }),
    sidewall: std({ color: lin(0.016, 0.016, 0.017), roughness: 0.52, vertexColors: true, envMapIntensity: 0.34 }),
    face: std({ color: lin(0.74, 0.75, 0.77), metalness: 1, roughness: 0.22, vertexColors: true }),
    window: std({ color: lin(0.06, 0.062, 0.068), metalness: 0.85, roughness: 0.36, vertexColors: true }),
    lip: std({ color: lin(0.78, 0.79, 0.81), metalness: 1, roughness: 0.17 }),
    barrel: std({ color: lin(0.16, 0.165, 0.175), metalness: 1, roughness: 0.4, vertexColors: true, envMapIntensity: 0.6 }),
    disc: std({ color: lin(0.36, 0.36, 0.37), metalness: 1, roughness: 0.38, envMapIntensity: 0.42 }),
    hat: std({ color: lin(0.04, 0.04, 0.044), metalness: 0.7, roughness: 0.5, envMapIntensity: 0.5 }),
    caliper: std({ color: lin(0.5, 0.01, 0.016), roughness: 0.32, envMapIntensity: 0.32 }),
    nut: std({ color: lin(0.55, 0.56, 0.58), metalness: 1, roughness: 0.22 }),
    cap: std({ color: lin(0.012, 0.012, 0.013), roughness: 0.24, envMapIntensity: 0.6 }),
    mark: std({ color: lin(0.56, 0.012, 0.018), roughness: 0.4, envMapIntensity: 0.3 }),
  };

  // moulded lettering, redrawn whenever the size changes
  const strip = document.createElement('canvas');
  strip.width = Math.min(small ? 4096 : 8192, renderer.capabilities.maxTextureSize);
  strip.height = Math.round((strip.width * 180) / 8192);
  const ctx = strip.getContext('2d')!;
  drawLettering(ctx, strip.width, strip.height, formatSize(REF));
  const letters = new THREE.CanvasTexture(strip);
  letters.wrapS = THREE.RepeatWrapping;
  letters.flipY = false;
  letters.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const lettering = std({
    color: lin(0.2, 0.2, 0.203), roughness: 0.55, envMapIntensity: 0.5, alphaMap: letters, bumpMap: letters, bumpScale: 1.4,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });

  type Part = { geo: THREE.BufferGeometry; rest: Float32Array; kind: 'tire' | 'wheel' | 'brake' };
  const parts: Part[] = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    let node: THREE.Object3D = mesh;
    while (node.parent && node.parent !== gltf.scene) node = node.parent;
    const name = node.name;

    // unpack the quantised attributes to plain floats in model space
    const geo = new THREE.BufferGeometry();
    for (const key of Object.keys(mesh.geometry.attributes)) {
      const a = mesh.geometry.attributes[key];
      const arr = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) arr[i * a.itemSize + c] = a.getComponent(i, c);
      geo.setAttribute(key, new THREE.BufferAttribute(arr, a.itemSize));
    }
    geo.setIndex(mesh.geometry.index);
    geo.applyMatrix4(mesh.matrixWorld);

    const matName = (mesh.material as THREE.Material).name;
    const mat = name === 'lettering' ? lettering : name === 'lip' ? materials.lip : materials[matName];
    const kind = name === 'tire_wedge' || name === 'lettering' ? 'tire' : ['disc', 'hat', 'caliper'].includes(name) ? 'brake' : 'wheel';
    if (mat.vertexColors && !geo.attributes.color) {
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
    }

    let obj: THREE.Mesh;
    if (name === 'tire_wedge') {
      const inst = new THREE.InstancedMesh(geo, mat, PITCHES);
      const m = new THREE.Matrix4();
      for (let i = 0; i < PITCHES; i++) inst.setMatrixAt(i, m.makeRotationZ((i * Math.PI * 2) / PITCHES));
      inst.frustumCulled = false;
      obj = inst;
    } else {
      obj = new THREE.Mesh(geo, mat);
      obj.castShadow = name === 'spokes' || name === 'lip' || name === 'caliper';
      obj.receiveShadow = kind !== 'tire';
      if (name === 'lettering') obj.renderOrder = 2;
    }
    parts.push({ geo, rest: (geo.attributes.position.array as Float32Array).slice(), kind });
    (name === 'caliper' ? fixed : spin).add(obj);
  });

  // ---------------------------------------------------- true-to-size shape
  const shape = { width: REF.width, side: REF_SIDE, rim: REF_RIM };
  const goal = { ...shape };
  let shaped = '';

  /** Rebuild the model for a tire size. Radii and widths follow the real numbers. */
  function reshape() {
    const id = `${shape.width.toFixed(1)}|${shape.side.toFixed(1)}|${shape.rim.toFixed(1)}`;
    if (id === shaped) return;
    shaped = id;
    const push = (shape.width - REF.width) / 2;
    const FLANGE = 18;
    for (const { geo, rest, kind } of parts) {
      const pos = geo.attributes.position.array as Float32Array;
      for (let i = 0; i < rest.length; i += 3) {
        const x = rest[i] * MM, y = rest[i + 1] * MM, z = rest[i + 2] * MM;
        const r = Math.hypot(x, y) || 1e-4;
        let r2 = r, z2 = z;
        if (kind === 'tire') {
          const h = r - REF_RIM;
          r2 = shape.rim + (h < FLANGE ? h : FLANGE + ((h - FLANGE) * (shape.side - FLANGE)) / (REF_SIDE - FLANGE));
          z2 = (z * shape.width) / REF.width;
        } else {
          const hub = 72;
          r2 = r > REF_RIM ? shape.rim + r - REF_RIM : r > hub ? hub + ((r - hub) * (shape.rim - hub)) / (REF_RIM - hub) : r;
          if (kind === 'wheel') z2 = z > 0 ? z + push : z - push * 0.9;
        }
        const k = r2 / r;
        pos[i] = (x * k) / MM; pos[i + 1] = (y * k) / MM; pos[i + 2] = z2 / MM;
      }
      geo.attributes.position.needsUpdate = true;
    }
    // keep the tire inside the frame, but let big sizes look big
    const outer = shape.rim + shape.side;
    root.scale.setScalar(Math.pow((REF_RIM + REF_SIDE) / outer, 0.62));
  }

  // -------------------------------------------------------------- behaviour
  let yaw = REST.yaw, yawV = 0, yawGoal: number | null = null;
  let roll = REST.roll, rollV = 0;
  let pitch = 0, lookX = 0, lookY = 0, aimX = 0, aimY = 0;
  let paused = calm.matches, dragging = false;
  let visible = true, frame = 0, last = 0, awake = 0;
  const LIMIT = 1.22;

  const canDraw = () => visible && !document.hidden && !stage.dataset.viewer;
  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }
  const wake = (seconds = 2.5) => {
    awake = Math.max(awake, performance.now() + seconds * 1000);
    if (!frame && canDraw()) { last = 0; frame = requestAnimationFrame(tick); }
  };

  let dpr = Math.min(devicePixelRatio, small ? 1.75 : 2);
  let slow = 0;
  const resize = () => {
    const s = Math.round(stage.clientWidth);
    if (!s || stage.dataset.viewer) return;
    renderer.setPixelRatio(dpr);
    renderer.setSize(s, s, false);
    wake();
  };

  function tick(now: number) {
    frame = 0;
    if (!canDraw()) return;
    const raw = last ? now - last : 16;
    const dt = Math.min(raw / 1000, 0.05);
    last = now;

    // if the device cannot keep up, drop resolution first, then shadows
    slow = raw > 22 && raw < 200 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 12) {
      slow = 0;
      if (dpr > 1) { dpr = Math.max(1, dpr - 0.4); resize(); }
      else if (key.castShadow) key.castShadow = false;
      else if (dpr > 0.75) { dpr = 0.75; resize(); }
    }

    if (!dragging) {
      if (yawGoal !== null) {
        yaw = damp(yaw, yawGoal, 5, dt);
        if (Math.abs(yaw - yawGoal) < 0.002) { yaw = yawGoal; yawGoal = null; }
      } else {
        yaw += yawV * dt;
        yawV = damp(yawV, 0, 2.6, dt);
        if (Math.abs(yaw) > LIMIT) { yaw = damp(yaw, Math.sign(yaw) * LIMIT, 9, dt); yawV *= 0.8; }
      }
      const idle = paused ? 0 : finder ? -0.05 : -0.1;
      rollV = damp(rollV, idle, 1.6, dt);
      roll += rollV * dt;
    }
    lookX = damp(lookX, aimX, 4, dt);
    lookY = damp(lookY, aimY, 4, dt);
    pitch = lookY * 0.07;

    const before = shaped;
    shape.width = damp(shape.width, goal.width, 7, dt);
    shape.side = damp(shape.side, goal.side, 7, dt);
    shape.rim = damp(shape.rim, goal.rim, 7, dt);
    reshape();

    root.rotation.set(pitch, yaw + lookX * 0.1, 0);
    spin.rotation.z = roll;
    for (const m of Object.values(materials)) m.envMapRotation.y = lookX * 0.35;
    key.position.x = -3 + lookX * 2.5;
    renderer.render(scene, camera);

    const moving = !paused || dragging || before !== shaped || now < awake;
    if (moving && !frame && canDraw()) frame = requestAnimationFrame(tick);
  }

  // horizontal drags turn the wheel, vertical swipes still scroll the page
  let px = 0, pt = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || stage.dataset.viewer) return;
    dragging = true; yawGoal = null; yawV = 0; px = e.clientX; pt = e.timeStamp;
    canvas.setPointerCapture(e.pointerId);
    stage.dataset.drag = '';
    wake();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = ((e.clientX - px) / stage.clientWidth) * 3.4;
    const dt = Math.max(1, e.timeStamp - pt) / 1000;
    px = e.clientX; pt = e.timeStamp;
    const resist = Math.abs(yaw) > LIMIT && Math.sign(dx) === Math.sign(yaw) ? 0.25 : 1;
    yaw += dx * resist;
    roll -= dx * 0.55;
    yawV = THREE.MathUtils.clamp(yawV * 0.6 + (dx / dt) * 0.4, -5, 5);
    rollV = THREE.MathUtils.clamp(-yawV * 0.6, -3, 3);
    stage.dataset.yaw = yaw.toFixed(3);
    wake();
  });
  const drop = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    if (e.timeStamp - pt > 90) yawV = 0;
    delete stage.dataset.drag;
    wake(4);
  };
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);

  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    addEventListener('pointermove', (e) => {
      if (calm.matches || paused || !canDraw()) return;
      aimX = (e.clientX / innerWidth) * 2 - 1;
      aimY = (e.clientY / innerHeight) * 2 - 1;
      wake(1.2);
    }, { passive: true });
  }

  const turn = (d: number) => {
    yawGoal = THREE.MathUtils.clamp((yawGoal ?? yaw) + d, -LIMIT, LIMIT); yawV = 0;
    rollV = -d * 2;
    stage.dataset.yaw = yawGoal.toFixed(3);
    wake(3);
  };
  const on = (name: string, fn: () => void) => stage.querySelector(`[data-wheel="${name}"]`)?.addEventListener('click', fn);
  on('left', () => turn(-0.5));
  on('right', () => turn(0.5));
  on('reset', () => { yawGoal = REST.yaw; yawV = 0; stage.dataset.yaw = REST.yaw.toFixed(3); wake(3); });
  const finish = stage.querySelector<HTMLButtonElement>('[data-wheel="finish"]');
  const silver = materials.face.color.clone();
  finish?.addEventListener('click', () => {
    const graphite = finish.getAttribute('aria-pressed') !== 'true';
    finish.setAttribute('aria-pressed', String(graphite));
    finish.title = graphite ? 'Restore silver finish' : 'Preview graphite finish';
    materials.face.color.copy(graphite ? lin(0.16, 0.165, 0.18) : silver);
    materials.face.roughness = graphite ? 0.31 : 0.22;
    wake(0.25);
  });
  const pauseBtn = stage.querySelector<HTMLButtonElement>('[data-wheel="pause"]');
  const setPaused = (v: boolean) => {
    paused = v;
    if (v) { rollV = 0; aimX = aimY = 0; }
    pauseBtn?.setAttribute('aria-pressed', String(v));
    wake(2);
  };
  pauseBtn?.addEventListener('click', () => setPaused(!paused));
  calm.addEventListener('change', () => setPaused(calm.matches));

  resize();
  reshape();
  root.rotation.y = yaw;
  spin.rotation.z = roll;
  renderer.render(scene, camera);
  stage.dataset.state = 'ready';

  // Setting the size clears the canvas, so draw again before this frame is shown.
  const sizeObserver = new ResizeObserver(() => {
    if (stage.dataset.viewer) return;
    resize();
    renderer.render(scene, camera);
  });
  const viewObserver = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (canDraw()) wake(); else stop();
  });
  sizeObserver.observe(stage);
  viewObserver.observe(stage);
  document.addEventListener('visibilitychange', () => { if (canDraw()) wake(); else stop(); });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    stage.dataset.state = 'fallback';
    delete stage.dataset.drag;
    dragging = visible = false;
    stop();
    sizeObserver.disconnect();
    viewObserver.disconnect();
    renderer.dispose();
  }, { once: true });
  setPaused(paused);

  let label = formatSize(REF);
  return {
    setSize(size, text) {
      if (stage.dataset.viewer) return;
      const next = text ?? formatSize(size);
      const side = Math.max((size.width * size.aspect) / 100, 34);
      const rim = (size.rim * 25.4) / 2;
      if (next === label && size.width === goal.width && side === goal.side && rim === goal.rim) return;
      Object.assign(goal, { width: size.width, side, rim });
      if (calm.matches) Object.assign(shape, goal);
      if (next !== label) {
        label = next;
        drawLettering(ctx, strip.width, strip.height, next);
        letters.needsUpdate = true;
      }
      wake();
    },
    snapshot(at, px) {
      stop();
      renderer.setPixelRatio(1);
      renderer.setSize(px, px, false);
      root.rotation.set(0, at, 0);
      spin.rotation.z = REST.roll;
      renderer.render(scene, camera);
      const data = canvas.toDataURL('image/png');
      resize();
      return data;
    },
  };
}
