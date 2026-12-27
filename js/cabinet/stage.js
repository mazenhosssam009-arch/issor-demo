// The one 3D switchboard that every screen shares. Screens borrow it: they give it a place to stand,
// tell it what the project's data says about each part and which part to look at, and the cabinet
// moves there from wherever the last screen left it.
//
// It draws only when something changed, stops when the page is hidden, and is never needed: every
// screen works without it.

import * as THREE from '../../vendor/three/three.module.min.js';
import { buildCabinet } from './model.js';

const still = window.matchMedia('(prefers-reduced-motion: reduce)');
const FOV = 24;

const TONE = {
  review: { clay: 0x2b6a66, line: 0xd5ece6, glow: 0x000000, opacity: 0.85 },
  done: { clay: 0x2b6a66, line: 0xd5ece6, glow: 0x000000, opacity: 0.85 },
  none: { clay: 0x215653, line: 0x9cc4bd, glow: 0x000000, opacity: 0.4 },
  conflict: { clay: 0x7d2c38, line: 0xffa3a8, glow: 0x1d0408, opacity: 1 },
  missing: { clay: 0x235c5d, line: 0xbfe4ff, glow: 0x000000, opacity: 1, dash: 1 },
};

// The enclosure is most of what is on screen, so it carries a conflict in its outline, not its surface.
const SHELL_CONFLICT = { clay: 0x35575a, line: 0xff8f96, glow: 0x000000, opacity: 1 };

/** What to look at for each part, in millimetres, and what to open so it can be seen. */
const VIEWS = {
  whole: { at: [800, 1120, 300], size: [2300, 2500], yaw: 0.5, pitch: 0.13 },
  open: { at: [800, 1160, 420], size: [3500, 2750], yaw: 0.42, pitch: 0.12, doors: { meter: 1, breaker: 1, cable: 1, feeder: 1 }, slides: { covers: 1 } },
  exploded: { at: [800, 1280, 420], size: [3700, 3300], yaw: 0.56, pitch: 0.16, doors: { meter: 1, breaker: 1, cable: 1, feeder: 1 }, slides: { covers: 1, shell: 1, roof: 1, busbar: 1, incomer: 1, control: 1, supply: 1, feeders: 1 } },
  busbar: { at: [800, 1960, 420], size: [2050, 1250], yaw: 0.42, pitch: 0.2, slides: { covers: 2.8, roof: 2.8, busbar: 0.2 } },
  incomer: { at: [430, 1120, 560], size: [1500, 1350], yaw: 0.62, pitch: 0.14, doors: { breaker: 1 }, slides: { incomer: 0.55 } },
  feeders: { at: [1130, 900, 560], size: [1900, 1950], yaw: -0.5, pitch: 0.13, doors: { feeder: 1 }, slides: { feeders: 0.5 } },
  supply: { at: [400, 460, 500], size: [1500, 1250], yaw: 0.55, pitch: 0.16, doors: { cable: 1 }, slides: { supply: 0.6 } },
  control: { at: [330, 1610, 560], size: [1450, 1050], yaw: 0.34, pitch: 0.1, doors: { meter: 0.32 }, slides: { control: 0.4 } },
  barriers: { at: [820, 1100, 420], size: [3000, 2500], yaw: 0.34, pitch: 0.24, doors: { meter: 1, breaker: 1, cable: 1, feeder: 1 }, slides: { covers: 1 } },
  enclosure: { at: [800, 1120, 300], size: [2300, 2500], yaw: 0.66, pitch: 0.16 },
  nameplate: { at: [420, 700, 620], size: [900, 700], yaw: 0.26, pitch: 0.08 },
};
VIEWS.site = VIEWS.whole; VIEWS.scope = VIEWS.whole; VIEWS.general = VIEWS.whole;

/** Softboxes in a dark room: what the copper and paint reflect. */
function studio(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x0a2526);
  const box = (color, power, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0.6, 0);
    room.add(m);
  };
  box(0xfff3e6, 9, 5, 2.4, -3.4, 5, 4.5);
  box(0xe8fbff, 5, 1.2, 6, 6, 2, 1.5);
  box(0xffd9bd, 3.4, 1, 5, -6, 1.5, -0.5);
  box(0xffffff, 2.6, 8, 1.6, 0, 3.4, 6.5);
  box(0xffe3cf, 1.1, 9, 3, 1, 0.8, 8);
  box(0x1b5a58, 1.4, 14, 14, 0, -4, 0);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const { texture } = pmrem.fromScene(room, 0.03);
  room.traverse((n) => { n.geometry?.dispose(); n.material?.dispose(); });
  pmrem.dispose();
  return texture;
}

class Spring {
  constructor(value, rate = 5.2) { this.value = value; this.target = value; this.velocity = 0; this.rate = rate; }

  step(dt) {
    const k = this.rate * this.rate;
    this.velocity += (k * (this.target - this.value) - 2 * this.rate * this.velocity) * dt;
    this.value += this.velocity * dt;
    if (Math.abs(this.target - this.value) < 0.0004 && Math.abs(this.velocity) < 0.0006) { this.value = this.target; this.velocity = 0; return false; }
    return true;
  }

  snap() { this.value = this.target; this.velocity = 0; }
}

class Stage {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'stage-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.scene.environment = studio(this.renderer);
    this.scene.environmentIntensity = 1.25;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 60);
    this.cabinet = buildCabinet();
    this.scene.add(this.cabinet.root);

    const key = new THREE.DirectionalLight(0xfff1e2, 2.5);
    key.position.set(-2.4, 7.4, 4.6);
    key.target.position.set(0, 1, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -3.4, right: 3.4, top: 3.6, bottom: -3.6, near: 1, far: 16 });
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.012;
    key.shadow.radius = 7;
    this.scene.add(key, key.target);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: 0x021314, opacity: 0.42 }));
    floor.receiveShadow = true;
    this.scene.add(floor);

    this.springs = {
      x: new Spring(0), y: new Spring(1.12), z: new Spring(0), w: new Spring(2.3), h: new Spring(2.5), yaw: new Spring(0.5), pitch: new Spring(0.13),
      turn: new Spring(0, 9), tilt: new Spring(0, 9), left: new Spring(0), right: new Spring(0), top: new Spring(0), bottom: new Spring(0),
    };
    for (const name of this.cabinet.doors) this.springs[`door:${name}`] = new Spring(0, 4);
    for (const name of this.cabinet.slides) this.springs[`slide:${name}`] = new Spring(0, 4);
    for (const id of Object.keys(this.cabinet.parts)) this.springs[`level:${id}`] = new Spring(0, 2.6);
    this.states = {};
    this.looks = {};
    this.lit = null;
    this.focused = 'whole';
    this.host = null;
    this.handlers = {};
    this.last = 0;
    this.clean = false;
    this.ray = new THREE.Raycaster();
    this.point = new THREE.Vector3();
    this.observer = new ResizeObserver(() => this.resize());
    this.watcher = new IntersectionObserver(([entry]) => { this.visible = entry.isIntersecting; if (this.visible) this.wake(); });
    this.canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); this.lost = true; this.handlers.onlost?.(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.wake(); });
    this.paint();
  }

  /** Stand in `host`. `insets` are the pixels on each side that panels cover. */
  mount(host, { insets = {}, onhover, onselect, onframe, onlost, parallax = 0, turnable = true } = {}) {
    this.release();
    this.host = host;
    this.handlers = { onhover, onselect, onframe, onlost };
    this.parallax = still.matches ? 0 : parallax;
    host.prepend(this.canvas);
    this.setInsets(insets);
    // The first screen has nowhere to move from, so the cabinet starts in its place instead of crossing the text.
    if (!this.width) for (const side of ['left', 'right', 'top', 'bottom']) this.springs[side].snap();
    this.springs.turn.target = 0;
    this.springs.tilt.target = 0;
    this.visible = true;
    this.observer.observe(host);
    this.watcher.observe(host);
    this.controls = new AbortController();
    if (turnable) this.listen(host, this.controls.signal);
    this.resize();
  }

  /** Give the cabinet back; only the screen that holds it can. */
  release(host = this.host) {
    if (!host || host !== this.host) return;
    this.controls?.abort();
    this.observer.disconnect();
    this.watcher.disconnect();
    this.canvas.remove();
    this.host = null;
    this.handlers = {};
    this.light(null);
  }

  listen(host, signal) {
    let drag = null;
    let queued = null;
    const hover = () => {
      const event = queued;
      queued = null;
      if (!event || !this.host || drag) return;
      const id = this.pick(event);
      if (id === this.over) return;
      this.over = id;
      host.style.cursor = id ? 'pointer' : 'grab';
      this.handlers.onhover?.(id);
    };
    const mine = (event) => event.target === host || event.target === this.canvas;
    host.addEventListener('pointerdown', (event) => {
      if (event.button || !mine(event)) return;
      drag = { x: event.clientX, y: event.clientY, turn: this.springs.turn.target, tilt: this.springs.tilt.target, moved: false };
      host.setPointerCapture(event.pointerId);
    }, { signal });
    host.addEventListener('pointermove', (event) => {
      if (drag) {
        const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
        if (Math.hypot(dx, dy) > 5) drag.moved = true;
        if (!drag.moved) return;
        host.style.cursor = 'grabbing';
        this.springs.turn.target = drag.turn - dx * 0.0062;
        if (event.pointerType !== 'touch') this.springs.tilt.target = Math.max(-0.16, Math.min(0.42, drag.tilt + dy * 0.004));
        this.wake();
        return;
      }
      if (this.parallax && event.pointerType === 'mouse') {
        const box = host.getBoundingClientRect();
        this.springs.turn.target = -((event.clientX - box.left) / box.width - 0.5) * this.parallax;
        this.springs.tilt.target = ((event.clientY - box.top) / box.height - 0.5) * this.parallax * 0.4;
        this.wake();
      }
      if (!mine(event)) { if (this.over) { this.over = null; this.handlers.onhover?.(null); } return; }
      if (!queued) requestAnimationFrame(hover);
      queued = event;
    }, { signal });
    host.addEventListener('pointerup', (event) => {
      if (!drag) return;
      const { moved } = drag;
      drag = null;
      host.style.cursor = 'grab';
      if (!moved) { const id = this.pick(event); if (id) this.handlers.onselect?.(id); }
    }, { signal });
    host.addEventListener('pointercancel', () => { drag = null; }, { signal });
    host.addEventListener('pointerleave', () => { this.over = null; this.handlers.onhover?.(null); }, { signal });
  }

  pick(event) {
    const box = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1), this.camera);
    return this.ray.intersectObjects(this.cabinet.pickable, false)[0]?.object.userData.part || null;
  }

  setInsets(insets) {
    for (const side of ['left', 'right', 'top', 'bottom']) this.springs[side].target = insets[side] || 0;
    this.wake();
  }

  /** `states` is what partStates() returns: per part its totals and its condition. */
  setStates(states, { instant } = {}) {
    this.states = states;
    for (const id of Object.keys(this.cabinet.parts)) {
      const part = states[id] || {};
      const spring = this.springs[`level:${id}`];
      spring.target = part.level ?? (part.total ? part.settled / part.total : 0);
      if (instant) spring.snap();
    }
    this.paint();
    this.wake();
  }

  /** Look at a part, or at 'whole', 'open' or 'exploded'. */
  focus(name, { instant } = {}) {
    const view = VIEWS[name] || VIEWS.whole;
    this.focused = name || 'whole';
    const { springs } = this;
    springs.x.target = (view.at[0] - 800) / 1000;
    springs.y.target = view.at[1] / 1000;
    springs.z.target = (view.at[2] - 300) / 1000;
    [springs.w.target, springs.h.target] = [view.size[0] / 1000, view.size[1] / 1000];
    springs.yaw.target = view.yaw;
    springs.pitch.target = view.pitch;
    springs.turn.target = 0;
    springs.tilt.target = 0;
    for (const door of this.cabinet.doors) springs[`door:${door}`].target = view.doors?.[door] || 0;
    for (const slide of this.cabinet.slides) springs[`slide:${slide}`].target = view.slides?.[slide] || 0;
    if (instant) for (const spring of Object.values(springs)) spring.snap();
    this.wake();
  }

  /** Point out one part without moving to it. */
  light(id) {
    if (this.lit === id) return;
    this.lit = id;
    this.paint();
    this.wake();
  }

  paint() {
    for (const [id, part] of Object.entries(this.cabinet.parts)) {
      const state = this.states[id]?.state;
      const tone = id === 'enclosure' && state === 'conflict' ? SHELL_CONFLICT : TONE[state] || TONE.review;
      const on = this.lit === id;
      const u = part.uniforms;
      u.uClay.value.set(tone.clay);
      u.uLine.value.set(tone.line);
      u.uGlow.value.set(tone.glow);
      const quiet = this.lit && !on;
      if (on) { u.uClay.value.lerp(new THREE.Color(tone.line), 0.16); u.uLine.value.lerp(new THREE.Color(0xffffff), 0.55); }
      if (quiet) { u.uLine.value.lerp(new THREE.Color(TONE.none.line), 0.72); u.uClay.value.lerp(new THREE.Color(TONE.none.clay), 0.6); }
      u.uLineOpacity.value = on ? 1 : tone.opacity * (quiet ? 0.5 : 1);
      u.uDash.value = tone.dash && !on ? 1 : 0;
    }
  }

  /** Where a part's label point is, in pixels from the host's top left corner. */
  anchor(id) {
    const part = this.cabinet.parts[id];
    if (!part || !this.width) return null;
    part.anchor.getWorldPosition(this.point).project(this.camera);
    return { x: ((this.point.x + 1) / 2) * this.width, y: ((1 - this.point.y) / 2) * this.height };
  }

  resize() {
    if (!this.host) return;
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) return;
    if (width !== this.width || height !== this.height) {
      this.width = width;
      this.height = height;
      // Keep the number of shaded pixels bounded, so a laptop's integrated graphics stays smooth.
      const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3_600_000 / (width * height)));
      this.renderer.setPixelRatio(Math.max(1, ratio));
      this.renderer.setSize(width, height, false);
    }
    this.wake();
  }

  wake() {
    this.clean = false;
    if (this.frame || !this.host || document.hidden || this.lost) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame((now) => this.tick(now));
  }

  tick(now) {
    this.frame = 0;
    if (!this.host || document.hidden || !this.visible) return;
    let left = Math.min(0.1, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    let moving = false;
    if (still.matches) for (const spring of Object.values(this.springs)) spring.snap();
    else while (left > 0) {
      const dt = Math.min(left, 1 / 60);
      moving = false;
      for (const spring of Object.values(this.springs)) moving = spring.step(dt) || moving;
      left -= dt;
    }
    this.draw();
    if (moving) this.frame = requestAnimationFrame((t) => this.tick(t));
  }

  draw() {
    const { springs: s, camera, width: W, height: H } = this;
    if (!W) return;
    for (const name of this.cabinet.doors) this.cabinet.setDoor(name, s[`door:${name}`].value);
    for (const name of this.cabinet.slides) this.cabinet.setSlide(name, s[`slide:${name}`].value);
    for (const [id, part] of Object.entries(this.cabinet.parts)) {
      const level = s[`level:${id}`];
      part.uniforms.uLevel.value = level.value <= 0.002 ? -1 : level.value >= 0.998 ? 2 : level.value;
      part.uniforms.uBand.value = Math.min(1.6, Math.abs(level.velocity) * 5);
    }
    const free = { w: Math.max(120, W - s.left.value - s.right.value), h: Math.max(120, H - s.top.value - s.bottom.value) };
    const half = Math.tan((FOV * Math.PI) / 360);
    const distance = Math.max((s.h.value / 2 / half) * (H / free.h), (s.w.value / 2 / (half * (W / H))) * (W / free.w)) + 0.3;
    const yaw = s.yaw.value + s.turn.value;
    const pitch = Math.max(0.01, s.pitch.value + s.tilt.value);
    camera.aspect = W / H;
    camera.position.set(s.x.value + Math.sin(yaw) * Math.cos(pitch) * distance, s.y.value + Math.sin(pitch) * distance, s.z.value + Math.cos(yaw) * Math.cos(pitch) * distance);
    camera.lookAt(s.x.value, s.y.value, s.z.value);
    camera.setViewOffset(W, H, W / 2 - (s.left.value + free.w / 2), H / 2 - (s.top.value + free.h / 2), W, H);
    camera.updateMatrixWorld();
    this.scene.updateMatrixWorld();
    this.renderer.render(this.scene, camera);
    this.handlers.onframe?.();
  }
}

let stage = null;
let refused = null;

/** The shared cabinet, or an error if this browser cannot draw it. */
export function theStage() {
  if (refused) throw refused;
  if (stage?.lost) stage = null;
  try {
    stage ||= new Stage();
  } catch (error) {
    refused = error;
    throw error;
  }
  return stage;
}
