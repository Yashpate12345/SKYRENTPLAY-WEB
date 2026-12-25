// Rotating PS5 with its controller beside it. Bundled into ../js/viewer.js (Three.js is included in the bundle).
import {
  ACESFilmicToneMapping, AdditiveBlending, Box3, BoxGeometry, CanvasTexture, Color, DirectionalLight, Group,
  MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PMREMGenerator, PerspectiveCamera, PlaneGeometry,
  RingGeometry, Scene, SRGBColorSpace, Vector3, WebGLRenderer, BackSide
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const stage = document.getElementById('stage');
const canvas = document.getElementById('stage-canvas');
const spinBtn = document.getElementById('spin-toggle');
const lightBtns = [...document.querySelectorAll('[data-light]')];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

const SPEED = (Math.PI * 2) / 15; // one full turn every 15 seconds

const LOOKS = {
  studio: { key: 0xffffff, keyI: 1.35, rim: 0x3d86ff, rimI: 3.2, side: 0xbfd6ff, sideI: 0.6, env: 0.7, strip: 1.9, ring: 0x2f80ff, exposure: 1 },
  neon: { key: 0x4c7dff, keyI: 1.5, rim: 0x0a5cff, rimI: 7, side: 0x19c8ff, sideI: 2.6, env: 0.42, strip: 4, ring: 0x19a8ff, exposure: 1.05 }
};

// Swap the file's heavy materials (glass, extra coatings) for a light one that looks the same here.
const swapped = new Map();
function plain(m) {
  if (!swapped.has(m)) {
    swapped.set(m, new MeshStandardMaterial({
      name: m.name, color: m.color, map: m.map, metalness: m.metalness, roughness: m.roughness,
      metalnessMap: m.metalnessMap, roughnessMap: m.roughnessMap, side: m.side
    }));
  }
  return swapped.get(m);
}

async function start() {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;

  const scene = new Scene();
  const camera = new PerspectiveCamera(27, 1, 0.5, 40);
  scene.environment = makeStudio(renderer);

  const key = new DirectionalLight(0xffffff, 2);
  key.position.set(3, 5, 6);
  const rim = new DirectionalLight(0x3d86ff, 3);
  rim.position.set(-5, 3, -4);
  const side = new DirectionalLight(0xbfd6ff, 1);
  side.position.set(6, 1.5, -2);
  scene.add(key, rim, side);

  const gltf = await loadModel();
  const ps5 = gltf.scene.getObjectByName('console');
  const pad = gltf.scene.getObjectByName('controller');
  const strips = [];
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material = plain(o.material);
    if (m.name === 'strip') { strips.push(m); m.color.set(0x000000); m.emissive = new Color(0x0a48ff); }
    if (m.name === 'shell') { m.metalness = 0.12; m.roughness = 0.62; m.color.setRGB(1.36, 1.31, 1.2); }
    if (/^(SVGMat|Material)/.test(m.name)) { m.metalness = 0; m.roughness = 1; m.color.set(0x050506); } // printed logos
    for (const t of [m.map, m.roughnessMap]) if (t) t.anisotropy = 8;
  });

  // Bring the light strip forward so it glows along the edge of the black core, as on the real console.
  const light = gltf.scene.getObjectByName('ps5_Object_13');
  if (light) { light.scale.z *= 1.05; light.scale.y *= 1.004; }

  // Console and controller stand on the floor side by side, at their real sizes, and turn together as one set.
  const SIZE = 6;
  const PAD_FROM_CONSOLE = { x: -0.183, y: 0.0338, z: 0.01 }; // metres, as placed in the original model
  const spin = new Group();
  const pair = new Group();
  ps5.position.x += 0.0915;
  pad.position.set(pad.position.x + 0.0915 + PAD_FROM_CONSOLE.x, pad.position.y + PAD_FROM_CONSOLE.y, pad.position.z + PAD_FROM_CONSOLE.z);
  pair.add(ps5, pad);
  pair.scale.setScalar(SIZE);
  const floor = makeFloor();
  spin.add(pair, floor.shadow(0.0915 * SIZE, 0, 1.25, 1.75), floor.shadow(-0.0915 * SIZE, 0.06, 1.35, 1.0));
  scene.add(floor.group, spin);

  let quality = 1; // drops on slow devices, see frame()
  function layout() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, w < 700 ? 1.75 : 2) * quality);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const needW = 3.2, needH = 3.55;
    const t = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(needH / (2 * t), needW / (2 * t * camera.aspect));
    camera.position.set(0, 1.1 + dist * 0.2, dist);
    camera.lookAt(0, 0.86, 0);
    camera.updateProjectionMatrix();
    render();
  }

  // Lighting: values ease towards the chosen look.
  let look = LOOKS.studio;
  const now = { ...LOOKS.studio, key: new Color(LOOKS.studio.key), rim: new Color(LOOKS.studio.rim), side: new Color(LOOKS.studio.side), ring: new Color(LOOKS.studio.ring) };
  const tmp = new Color();
  function easeLook(k) {
    for (const c of ['key', 'rim', 'side', 'ring']) now[c].lerp(tmp.set(look[c]), k);
    for (const n of ['keyI', 'rimI', 'sideI', 'env', 'strip', 'exposure']) now[n] += (look[n] - now[n]) * k;
    key.color.copy(now.key); key.intensity = now.keyI;
    rim.color.copy(now.rim); rim.intensity = now.rimI;
    side.color.copy(now.side); side.intensity = now.sideI;
    floor.ring.color.copy(now.ring); floor.glow.color.copy(now.ring);
    scene.environmentIntensity = now.env;
    renderer.toneMappingExposure = now.exposure;
    strips.forEach((m) => { m.emissiveIntensity = now.strip; });
  }

  let angle = 0.5;
  let spinning = !reduceMotion.matches;
  let push = 0, dragging = false, lastX = 0;

  function render() { spin.rotation.y = angle; renderer.render(scene, camera); }

  // Only draw while the stage is on screen and the tab is open.
  let onScreen = true, raf = 0, last = 0, slow = 0;
  function frame(t) {
    raf = 0;
    const gap = (t - last) / 1000;
    const dt = Math.min(0.1, gap || 0.016);
    last = t;
    // If frames keep taking too long, draw fewer pixels so the turn stays smooth.
    if (gap < 0.5) slow = Math.max(0, slow + (gap > 0.03 ? 1 : -1));
    if (slow > 24 && quality > 0.5) { quality -= 0.2; slow = 0; layout(); }
    if (spinning && !dragging) { angle += SPEED * dt; }
    if (!dragging && Math.abs(push) > 0.0005) { angle += push * dt; push *= Math.exp(-2.4 * dt); }
    easeLook(1 - Math.exp(-6 * dt));
    render();
    const settling = Math.abs(now.env - look.env) > 0.004 || Math.abs(push) > 0.0005;
    if (spinning || dragging || settling) wake();
  }
  function wake() { if (!raf && onScreen && !document.hidden) raf = requestAnimationFrame(frame); }
  function sleep() { cancelAnimationFrame(raf); raf = 0; }
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; onScreen ? wake() : sleep(); }).observe(stage);
  document.addEventListener('visibilitychange', () => (document.hidden ? sleep() : wake()));

  // Drag sideways to turn. Vertical swipes still scroll the page (touch-action: pan-y in the CSS).
  let lastT = 0;
  canvas.addEventListener('pointerdown', (e) => {
    dragging = true; lastX = e.clientX; lastT = e.timeStamp; push = 0;
    canvas.setPointerCapture(e.pointerId);
    wake();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const d = (e.clientX - lastX) * 0.009;
    angle += d;
    push = MathUtils.clamp(d / Math.max(0.008, (e.timeStamp - lastT) / 1000), -9, 9);
    lastX = e.clientX; lastT = e.timeStamp;
  });
  const drop = (e) => { if (!dragging) return; dragging = false; if (e.timeStamp - lastT > 90) push = 0; wake(); };
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);

  function setSpin(on) {
    spinning = on;
    spinBtn.setAttribute('aria-pressed', String(!on));
    spinBtn.querySelector('span').textContent = on ? 'Pause' : 'Rotate';
    wake();
  }
  spinBtn.addEventListener('click', () => setSpin(!spinning));
  reduceMotion.addEventListener('change', () => setSpin(!reduceMotion.matches));
  lightBtns.forEach((b) => b.addEventListener('click', () => {
    look = LOOKS[b.dataset.light];
    lightBtns.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    wake();
  }));

  easeLook(1);
  layout();
  new ResizeObserver(layout).observe(stage);
  setSpin(spinning);
  stage.classList.add('is-live');
  // Used by the automated checks and to make the still pictures.
  stage.snapshot = () => { render(); return canvas.toDataURL('image/webp', 0.86); };
  stage.viewerState = () => ({ quality, angle, spinning, padFloor: new Box3().setFromObject(pad).min.y, padGap: pad.getWorldPosition(new Vector3()).distanceTo(ps5.getWorldPosition(new Vector3())), onScreen, running: !!raf, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles });
}

function loadModel() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  if (location.protocol !== 'file:') return loader.loadAsync('models/ps5.glb');
  // Opened by double-click: browsers block loading files from disk, so use the copy stored as a script.
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'models/ps5-offline.js';
    s.onerror = reject;
    s.onload = () => loader.parse(Uint8Array.from(atob(window.PS5_MODEL), (c) => c.charCodeAt(0)).buffer, '', resolve, reject);
    document.head.append(s);
  });
}

// A dark photo studio with soft light panels, so the white shell gets clean highlights.
function makeStudio(renderer) {
  const s = new Scene();
  s.add(new Mesh(new BoxGeometry(20, 12, 20), new MeshBasicMaterial({ color: 0x0d1524, side: BackSide })));
  const panel = (w, h, x, y, z, color, power) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  panel(9, 5, 0, 5.8, 2, 0xffffff, 5);
  panel(3, 8, -8, 1, 5, 0xffffff, 4.5);
  panel(3, 8, 8, 1, 4, 0xdfeaff, 3.5);
  panel(7, 5, 0, 1.5, 9, 0xffffff, 1.1);
  panel(5, 7, -6, 1, -7, 0x2f7bff, 6);
  panel(5, 7, 7, 0, -6, 0x1b5cff, 5);
  const p = new PMREMGenerator(renderer);
  const t = p.fromScene(s, 0.03).texture;
  p.dispose();
  return t;
}

function makeFloor() {
  const group = new Group();
  const radial = (stops) => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    stops.forEach(([o, a]) => r.addColorStop(o, `rgba(255,255,255,${a})`));
    g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    return new CanvasTexture(c);
  };
  const flat = (geo, mat, y) => { const m = new Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = y; group.add(m); return mat; };
  const glow = flat(new PlaneGeometry(4.6, 4.6), new MeshBasicMaterial({ map: radial([[0, 0.5], [0.35, 0.22], [1, 0]]), transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }), -0.012);
  const ring = flat(new RingGeometry(1.3, 1.317, 160), new MeshBasicMaterial({ transparent: true, opacity: 0.95, toneMapped: false }), -0.004);
  const dark = new MeshBasicMaterial({ map: radial([[0, 0.95], [0.45, 0.6], [1, 0]]), color: 0x000000, transparent: true, depthWrite: false });
  const shadow = (x, z, w, d) => {
    const m = new Mesh(new PlaneGeometry(w, d), dark);
    m.rotation.x = -Math.PI / 2; m.position.set(x, -0.006, z); m.renderOrder = 1;
    return m;
  };
  return { group, glow, ring, shadow };
}

// If 3D is not available the still picture behind the canvas stays visible.
start().catch((err) => { console.warn('3D view unavailable, showing the still picture instead.', err); stage.classList.add('is-still'); });
