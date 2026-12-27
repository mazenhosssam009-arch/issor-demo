// The illustrative switchboard as a 3D model, built in code from the dimensions in parts.js.
//
// Every part can be shown two ways at once: as a drawing (flat clay with outlines) and as the real
// thing (painted steel, copper, moulded casings). `level` says how much of the part is real, from
// one end to the other, so the share of settled requirements can be read off the equipment itself.

import * as THREE from '../../vendor/three/three.module.min.js';
import { LAYOUT, SIZE } from './parts.js';

const MM = 0.001;
const X = (x) => (x - SIZE.w / 2) * MM;
const Y = (y) => y * MM;
const Z = (z) => (z - SIZE.d / 2) * MM;
const FRONT = SIZE.d;

const FINISH = {
  paint: { color: 0xd3d6d0, roughness: 0.44, metalness: 0.06 },
  frame: { color: 0x9aa09b, roughness: 0.55, metalness: 0.25 },
  zinc: { color: 0xb9bfc0, roughness: 0.38, metalness: 0.8 },
  copper: { color: 0xf4925a, roughness: 0.3, metalness: 0.62 },
  tinned: { color: 0xc9cac6, roughness: 0.32, metalness: 0.95 },
  resin: { color: 0x6b2c20, roughness: 0.6, metalness: 0 },
  casing: { color: 0x3a4043, roughness: 0.46, metalness: 0.08 },
  bezel: { color: 0x6f777a, roughness: 0.5, metalness: 0.05 },
  light: { color: 0xd9dcd8, roughness: 0.45, metalness: 0.02 },
  black: { color: 0x17191a, roughness: 0.62, metalness: 0 },
  screen: { color: 0x1d2c26, roughness: 0.2, metalness: 0, emissive: 0x7fd8b0, emissiveIntensity: 0.12 },
  red: { color: 0xb3282d, roughness: 0.4, metalness: 0 },
  green: { color: 0x1f8a55, roughness: 0.4, metalness: 0 },
  amber: { color: 0xd39a1e, roughness: 0.4, metalness: 0 },
  brown: { color: 0x6a4024, roughness: 0.6, metalness: 0 },
  grey: { color: 0x83898a, roughness: 0.6, metalness: 0 },
  blue: { color: 0x2c5fa3, roughness: 0.6, metalness: 0 },
  barrier: { color: 0xb4bab6, roughness: 0.45, metalness: 0.35 },
};

const ease = (t) => t * t * (3 - 2 * t);
const clamp = (t) => Math.max(0, Math.min(1, t));

function roundedShape(w, h, r) {
  const [x, y] = [w / 2, h / 2];
  const s = new THREE.Shape();
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r);
  s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r);
  s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
}

/** A pressed-sheet or moulded block with softened edges, so it catches light along its rim. */
function softBlock(w, h, d, radius = 4, bevel = 1.6, cutouts = []) {
  const b = Math.min(bevel, d / 3);
  const shape = roundedShape((w - b * 2) * MM, (h - b * 2) * MM, radius * MM);
  for (const [cx, cy, cw, ch] of cutouts) {
    const [x, y, hw, hh] = [cx * MM, cy * MM, (cw / 2) * MM, (ch / 2) * MM];
    const hole = new THREE.Path();
    hole.moveTo(x - hw, y - hh); hole.lineTo(x - hw, y + hh); hole.lineTo(x + hw, y + hh); hole.lineTo(x + hw, y - hh); hole.closePath();
    shape.holes.push(hole);
  }
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: (d - b * 2) * MM, bevelEnabled: true, bevelSize: b * MM, bevelThickness: b * MM, bevelSegments: 2, curveSegments: 3 });
  geometry.translate(0, 0, (-(d - b * 2) / 2) * MM);
  geometry.userData.outline = [w, h, d, cutouts];
  return geometry;
}

const block = (w, h, d) => new THREE.BoxGeometry(w * MM, h * MM, d * MM);
/** Turn a block about an axis, and the simple box its outline is drawn from with it. */
const turned = (geometry, axis, angle) => {
  geometry[`rotate${axis}`](angle);
  geometry.userData.turn = [axis, angle];
  return geometry;
};
const disc = (r, depth, segments = 24) => new THREE.CylinderGeometry(r * MM, r * MM, depth * MM, segments).rotateX(Math.PI / 2);

function plateTexture() {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [512, 200];
  const g = canvas.getContext('2d');
  g.fillStyle = '#d6d8d4'; g.fillRect(0, 0, 512, 200);
  g.strokeStyle = '#33393c'; g.lineWidth = 4; g.strokeRect(10, 10, 492, 180);
  g.fillStyle = '#23292c'; g.font = '600 40px Archivo, sans-serif'; g.fillText('MSB-01', 30, 62);
  g.font = '26px Archivo, sans-serif';
  ['Illustrative model', 'Ratings: see requirements'].forEach((line, i) => g.fillText(line, 30, 110 + i * 40));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Edges of the plain box behind a softened block, so a drawing shows one crisp line per edge. */
function outlineOf(geometry) {
  const { outline, turn } = geometry.userData;
  if (!outline) return new THREE.EdgesGeometry(geometry, 40);
  const [w, h, d, cutouts] = outline;
  const lines = [new THREE.EdgesGeometry(block(w, h, d))];
  for (const [x, y, cw, ch] of cutouts) lines.push(new THREE.EdgesGeometry(block(cw, ch, d)).translate(x * MM, y * MM, 0));
  const merged = merge(lines, false);
  if (turn) merged[`rotate${turn[0]}`](turn[1]);
  return merged;
}

function merge(geometries, shaded = true) {
  const flat = geometries.map((g) => (g.index ? g.toNonIndexed() : g));
  const joined = new THREE.BufferGeometry();
  for (const name of shaded ? ['position', 'normal'] : ['position']) {
    const total = flat.reduce((sum, g) => sum + g.attributes[name].array.length, 0);
    const array = new Float32Array(total);
    let at = 0;
    for (const g of flat) { array.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
    joined.setAttribute(name, new THREE.BufferAttribute(array, 3));
  }
  for (const g of new Set([...geometries, ...flat])) g.dispose();
  return joined;
}

const AXIS = { busbar: [1, 0, 0], control: [1, 0, 0], nameplate: [1, 0, 0] };

const COMMON = /* glsl */`
  uniform float uLevel; uniform vec3 uAxis; uniform vec2 uSpan;
  varying vec3 vPlace;
  float along() { return (dot(vPlace, uAxis) - uSpan.x) / (uSpan.y - uSpan.x); }`;

/** Let a standard material show as clay beyond the part's level. */
function drawable(material, uniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}\nuniform vec3 uClay; uniform vec3 uGlow; uniform float uBand;`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat at = along(); float real = step(at, uLevel);\ndiffuseColor.rgb = mix(uClay, diffuseColor.rgb, real);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.94, roughnessFactor, real);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= real;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = mix(uGlow, totalEmissiveRadiance + uGlow * 0.35, real) + vec3(1.0, 0.42, 0.16) * uBand * exp(-abs(at - uLevel) * 34.0);');
  };
  return material;
}

const lineMaterial = (uniforms) => new THREE.ShaderMaterial({
  uniforms, transparent: true,
  vertexShader: `varying vec3 vPlace; void main() { vPlace = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z -= 0.00045 * gl_Position.w; }`,
  fragmentShader: `${COMMON}
    uniform vec3 uLine; uniform float uLineOpacity; uniform float uDash;
    void main() {
      float real = step(along(), uLevel);
      if (uDash > 0.5 && fract((vPlace.x + vPlace.y + vPlace.z) * 26.0) > 0.58) discard;
      gl_FragColor = vec4(mix(uLine, vec3(0.012, 0.02, 0.02), real), mix(uLineOpacity, 0.3, real));
      #include <colorspace_fragment>
    }`,
});

export function buildCabinet() {
  const root = new THREE.Group();
  const parts = {};
  const movers = [];
  const doors = {};
  const pickable = [];
  const solids = new Map();
  const drawn = new Map();

  const partOf = (id) => {
    if (!parts[id]) {
      parts[id] = {
        id, group: new THREE.Group(), materials: new Map(), anchor: new THREE.Object3D(), box: new THREE.Box3(),
        uniforms: {
          uLevel: { value: 0 }, uAxis: { value: new THREE.Vector3(...(AXIS[id] || [0, 1, 0])) }, uSpan: { value: new THREE.Vector2(0, 1) },
          uClay: { value: new THREE.Color() }, uGlow: { value: new THREE.Color(0) }, uBand: { value: 0 },
          uLine: { value: new THREE.Color() }, uLineOpacity: { value: 1 }, uDash: { value: 0 },
        },
      };
      parts[id].line = lineMaterial(parts[id].uniforms);
    }
    return parts[id];
  };
  const material = (id, finish) => {
    const { materials, uniforms } = partOf(id);
    if (!materials.has(finish)) materials.set(finish, drawable(new THREE.MeshStandardMaterial(FINISH[finish]), uniforms));
    return materials.get(finish);
  };

  const bucket = (map, key, make) => { if (!map.has(key)) map.set(key, make()); return map.get(key); };
  function collect(id, geometry, finish, parent) {
    const holder = parent || partOf(id).group;
    bucket(drawn, `${holder.id}|${id}`, () => ({ id, holder, list: [] })).list.push(geometry.userData.lines);
    if (finish instanceof THREE.Material) {
      const mesh = new THREE.Mesh(geometry, drawable(finish, partOf(id).uniforms));
      mesh.userData.part = id;
      partOf(id).materials.set(finish.uuid, finish);
      holder.add(mesh);
      return;
    }
    bucket(solids, `${holder.id}|${id}|${finish}`, () => ({ id, holder, finish, list: [] })).list.push(geometry);
  }

  /** Add a shape to a part. Coordinates are millimetres in the assembled cabinet. */
  function add(id, geometry, finish, x, y, z, { parent, spin = 0 } = {}) {
    const lines = outlineOf(geometry);
    for (const g of [geometry, lines]) { if (spin) g.rotateZ(spin); g.translate(X(x), Y(y), Z(z)); }
    geometry.userData.lines = lines;
    partOf(id);
    collect(id, geometry, finish, parent);
  }
  function repeat(id, geometry, finish, positions, parent) {
    for (const [x, y, z] of positions) {
      const copy = geometry.clone();
      copy.userData = geometry.userData;
      const own = { ...geometry.userData };
      copy.userData = own;
      add(id, copy, finish, x, y, z, { parent });
    }
    geometry.dispose();
  }
  function tube(id, finish, points, radius, parent) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(X(x), Y(y), Z(z))), false, 'catmullrom', 0.25);
    const geometry = new THREE.TubeGeometry(curve, 28, radius * MM, 10);
    const path = curve.getPoints(20);
    const sides = [];
    for (const side of [-radius * MM, radius * MM]) for (let i = 1; i < path.length; i += 1) for (const q of [path[i - 1], path[i]]) sides.push(q.x + side, q.y, q.z);
    geometry.userData.lines = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(sides, 3));
    partOf(id);
    collect(id, geometry, finish, parent);
  }
  /** An object that travels by `offset` metres when its `slide` is drawn out. */
  const moves = (object, offset, slide, reach = 1) => movers.push({ object, home: object.position.clone(), offset: new THREE.Vector3(...offset), slide, reach });
  const sub = (id) => { const g = new THREE.Group(); partOf(id).group.add(g); return g; };
  const { busChamber, metering, incomer, cables, feeders, alley, bars } = LAYOUT;

  // ---------- enclosure ----------
  const E = 'enclosure';
  add(E, softBlock(1600, 96, 560, 3, 2), 'casing', 800, 48, 300);
  const posts = [];
  for (const x of [18, 800, 1582]) for (const z of [22, 578]) posts.push([x, 1150, z]);
  repeat(E, block(34, 2090, 34), 'frame', posts);
  for (const y of [112, 2184]) for (const z of [22, 578]) add(E, block(1560, 30, 30), 'frame', 800, y, z);
  const back = sub(E);
  for (const x of [400, 1200]) add(E, softBlock(792, 2092, 4, 3, 1), 'paint', x, 1150, 3, { parent: back });
  moves(back, [0, 0, -0.5], 'shell');
  for (const [x, direction] of [[2, -1], [1598, 1]]) {
    const side = sub(E);
    add(E, turned(softBlock(592, 2092, 5, 3, 1), 'Y', Math.PI / 2), 'paint', x, 1150, 300, { parent: side });
    const slots = [];
    for (let i = 0; i < 9; i += 1) slots.push([x + direction * 2.5, 300 + i * 22, 300]);
    repeat(E, block(3, 8, 300), 'black', slots, side);
    moves(side, [direction * 0.62, 0, 0], 'shell');
  }
  const roof = sub(E);
  add(E, turned(softBlock(1604, 604, 10, 4, 2), 'X', -Math.PI / 2), 'paint', 800, 2205, 300, { parent: roof });
  for (const x of [90, 710, 890, 1510]) {
    for (const z of [80, 520]) {
      add(E, new THREE.TorusGeometry(0.019, 0.006, 8, 20), 'zinc', x, 2234, z, { parent: roof });
      add(E, disc(13, 10, 16).rotateX(Math.PI / 2), 'zinc', x, 2214, z, { parent: roof });
    }
  }
  moves(roof, [0, 0.7, 0], 'roof');

  // Busbar chamber covers: bolted, so they lift away instead of swinging.
  for (const [i, x] of [400, 1200].entries()) {
    const cover = sub(E);
    add(E, softBlock(790, 352, 18, 5, 2.5), 'paint', x, 2016, FRONT + 9, { parent: cover });
    const louvres = [];
    for (let row = 0; row < 7; row += 1) for (const side of [-170, 170]) louvres.push([x + side, 1945 + row * 24, FRONT + 18.4]);
    repeat(E, block(240, 9, 3), 'black', louvres, cover);
    const bolts = [];
    for (const dx of [-365, 0, 365]) for (const dy of [-150, 150]) bolts.push([x + dx, 2016 + dy, FRONT + 20]);
    repeat(E, disc(8, 5, 6), 'zinc', bolts, cover);
    moves(cover, [i ? 0.05 : -0.05, 0.5, 0.3], 'covers');
  }

  // ---------- doors ----------
  function door(name, { x, y, w, h, hinge, cutouts = [], open = 1.95 }) {
    const pivot = new THREE.Group();
    const hingeX = hinge === 'left' ? x : x + w;
    pivot.position.set(X(hingeX), 0, Z(FRONT + 2));
    partOf(E).group.add(pivot);
    const inner = new THREE.Group();
    inner.position.set(-pivot.position.x, 0, -pivot.position.z);
    pivot.add(inner);
    add(E, softBlock(w - 8, h - 8, 20, 6, 3, cutouts), 'paint', x + w / 2, y + h / 2, FRONT + 12, { parent: inner });
    const lockX = hinge === 'left' ? x + w - 42 : x + 42;
    for (const ly of h > 900 ? [y + h * 0.25, y + h * 0.75] : [y + h / 2]) {
      add(E, softBlock(26, 104, 16, 10, 3), 'casing', lockX, ly, FRONT + 29, { parent: inner });
      add(E, disc(8, 7, 20), 'zinc', lockX, ly + 30, FRONT + 38, { parent: inner });
    }
    doors[name] = { pivot, home: pivot.position.clone(), angle: hinge === 'left' ? -open : open };
    return inner;
  }

  const meterDoor = door('meter', { x: 0, y: metering.y, w: 800, h: metering.h, hinge: 'left', cutouts: [[-235, 0, 214, 214]], open: 2.05 });
  const breakerDoor = door('breaker', { x: 0, y: incomer.y, w: 800, h: incomer.h, hinge: 'left', cutouts: [[0, 0, 372, 372]], open: 2.0 });
  const cableDoor = door('cable', { x: 0, y: cables.y, w: 800, h: cables.h, hinge: 'left', open: 1.92 });
  {
    const slots = [];
    for (let i = 0; i < 10; i += 1) slots.push([400, 180 + i * 22, FRONT + 22.4]);
    repeat(E, block(420, 8, 3), 'black', slots, cableDoor);
  }
  // Collar around the breaker cut-out.
  for (const [dx, dy, w, h] of [[0, 194, 408, 18], [0, -194, 408, 18], [-194, 0, 18, 370], [194, 0, 18, 370]]) {
    add(E, softBlock(w, h, 14, 2, 2), 'casing', 400 + dx, incomer.y + 300 + dy, FRONT + 27, { parent: breakerDoor });
  }
  // The feeder section opens as one door that carries six fronts and the cable alley cover.
  const feederDoor = door('feeder', { x: 804, y: alley.y, w: 792, h: 1722, hinge: 'right', open: 1.95 });
  for (const [i, f] of feeders.entries()) {
    const front = softBlock(f.w - 12, f.h - 12, 10, 5, 2.5);
    add(E, front, 'paint', f.x + f.w / 2, f.y + f.h / 2, FRONT + 26, { parent: feederDoor });
    add('feeders', disc(43, 9, 32), 'casing', f.x + 400, f.y + 140, FRONT + 35, { parent: feederDoor });
    add('feeders', softBlock(23, 78, 26, 9, 4), 'black', f.x + 400, f.y + 140, FRONT + 50, { parent: feederDoor });
    add('feeders', softBlock(150, 32, 4, 2, 1), 'light', f.x + 140, f.y + 200, FRONT + 33, { parent: feederDoor });
    add('feeders', disc(11, 9, 20), 'green', f.x + 92, f.y + 120, FRONT + 35, { parent: feederDoor });
    add('feeders', disc(11, 9, 20), 'red', f.x + 138, f.y + 120, FRONT + 35, { parent: feederDoor });
  }
  add(E, softBlock(alley.w - 14, alley.h - 10, 10, 5, 2.5), 'paint', alley.x + alley.w / 2 + 2, alley.y + alley.h / 2, FRONT + 26, { parent: feederDoor });

  // ---------- busbar ----------
  const B = 'busbar';
  const busbars = sub(B);
  bars.forEach((y, i) => add(B, softBlock(1500, 50, 11, 1.5, 1.2), 'copper', 800, y, 250 + i * 34, { parent: busbars }));
  const joints = [];
  bars.forEach((y, i) => { for (const dx of [-60, -20, 20, 60]) for (const dy of [-12, 12]) joints.push([800 + dx, y + dy, 260 + i * 34]); });
  repeat(B, disc(7.5, 9, 6), 'zinc', joints, busbars);
  bars.forEach((y, i) => add(B, softBlock(190, 50, 9, 1.5, 1), 'copper', 800, y, 241 + i * 34, { parent: busbars }));
  for (const x of [170, 620, 980, 1430]) {
    add(B, softBlock(34, 300, 22, 3, 2), 'resin', x, 2020, 216, { parent: busbars });
    bars.forEach((y, i) => add(B, softBlock(34, 74, 34 + i * 34, 3, 2), 'resin', x, y, 233 + i * 17, { parent: busbars }));
  }
  moves(busbars, [0, 0.3, 0.3], 'busbar');
  const droppers = sub(B);
  [285, 400, 515].forEach((x, i) => {
    add(B, softBlock(56, 520, 11, 1.5, 1.2), 'copper', x, 1680, 262 + i * 34, { parent: droppers });
    add(B, softBlock(56, 11, 150 - i * 34, 1.5, 1.2), 'copper', x, 1424, 196 + i * 17, { parent: droppers });
  });
  [1010, 1090, 1170].forEach((x, i) => add(B, softBlock(44, 1760, 10, 1.5, 1.2), 'copper', x, 980, 120 + i * 3, { parent: droppers }));
  moves(droppers, [0, 0.1, 0.02], 'busbar');

  // ---------- incomer: withdrawable air circuit-breaker ----------
  const I = 'incomer';
  const acb = sub(I);
  const cx = 400;
  const cy = incomer.y + 300;
  add(I, softBlock(430, 420, 270, 8, 5), 'casing', cx, cy, 440, { parent: acb });
  add(I, softBlock(352, 352, 34, 8, 5), 'bezel', cx, cy, 590, { parent: acb });
  add(I, softBlock(150, 128, 12, 5, 3), 'casing', cx - 78, cy + 88, 610, { parent: acb });
  add(I, block(112, 62, 3), 'screen', cx - 78, cy + 102, 617, { parent: acb });
  repeat(I, disc(7, 6, 16), 'light', [-122, -100, -78, -56, -34].map((dx) => [cx + dx, cy + 48, 617]), acb);
  add(I, softBlock(104, 128, 10, 5, 3), 'light', cx + 92, cy + 88, 610, { parent: acb });
  add(I, softBlock(42, 34, 12, 4, 3), 'green', cx + 68, cy + 112, 617, { parent: acb });
  add(I, softBlock(42, 34, 12, 4, 3), 'red', cx + 116, cy + 112, 617, { parent: acb });
  add(I, block(70, 22, 4), 'black', cx + 92, cy + 62, 616, { parent: acb });
  add(I, softBlock(300, 104, 16, 6, 4), 'casing', cx, cy - 86, 610, { parent: acb });
  add(I, softBlock(34, 150, 22, 9, 5), 'black', cx + 128, cy - 62, 628, { parent: acb });
  add(I, disc(20, 14, 28), 'black', cx - 100, cy - 86, 622, { parent: acb });
  for (const dx of [-226, 226]) add(I, softBlock(8, 470, 330, 2, 1.5), 'zinc', cx + dx, cy, 420, { parent: acb });
  for (const dx of [-115, 0, 115]) for (const dy of [125, -125]) add(I, softBlock(62, 14, 96, 2, 1.2), 'copper', cx + dx, cy + dy, 262, { parent: acb });
  add(I, softBlock(470, 14, 360, 2, 1.5), 'zinc', cx, cy - 232, 410, { parent: acb });
  moves(acb, [0, 0, 0.82], 'incomer');

  // ---------- control and metering ----------
  const C = 'control';
  const meter = new THREE.Group();
  meterDoor.add(meter);
  add(C, softBlock(208, 208, 26, 6, 4), 'casing', 165, metering.y + 200, FRONT + 26, { parent: meter });
  add(C, block(158, 104, 3), 'screen', 165, metering.y + 226, FRONT + 40, { parent: meter });
  repeat(C, softBlock(32, 16, 6, 3, 1.5), 'light', [-57, -19, 19, 57].map((dx) => [165 + dx, metering.y + 140, FRONT + 40]), meter);
  ['red', 'amber', 'green'].forEach((finish, i) => {
    add(C, disc(21, 12, 28), 'zinc', 420 + i * 84, metering.y + 250, FRONT + 26, { parent: meter });
    add(C, new THREE.SphereGeometry(0.0155, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), finish, 420 + i * 84, metering.y + 250, FRONT + 31, { parent: meter });
  });
  add(C, disc(24, 12, 28), 'casing', 504, metering.y + 140, FRONT + 26, { parent: meter });
  add(C, softBlock(11, 44, 18, 4, 3), 'black', 504, metering.y + 140, FRONT + 38, { parent: meter });
  const relays = sub(C);
  add(C, softBlock(660, 330, 4, 3, 1), 'zinc', 400, metering.y + 200, 330, { parent: relays });
  add(C, block(560, 35, 12), 'zinc', 400, metering.y + 260, 340, { parent: relays });
  add(C, block(560, 35, 12), 'zinc', 400, metering.y + 105, 340, { parent: relays });
  const breakers = Array.from({ length: 12 }, (_, i) => [170 + i * 30, metering.y + 260, 376]);
  repeat(C, softBlock(27, 88, 62, 3, 2), 'light', breakers, relays);
  repeat(C, softBlock(12, 24, 16, 3, 2), 'black', breakers.map(([x, y]) => [x, y + 6, 412]), relays);
  add(C, softBlock(110, 100, 78, 4, 3), 'casing', 600, metering.y + 260, 384, { parent: relays });
  repeat(C, softBlock(12, 56, 44, 2, 1), 'grey', Array.from({ length: 32 }, (_, i) => [160 + i * 14, metering.y + 105, 368]), relays);
  repeat(C, softBlock(12, 56, 45, 2, 1), 'blue', [8, 9, 20, 21].map((i) => [160 + i * 14, metering.y + 105, 368.5]), relays);
  moves(relays, [0, 0, 0.5], 'control');

  // ---------- supply terminals and incoming cables ----------
  const S = 'supply';
  const terminals = sub(S);
  const phases = ['brown', 'black', 'grey', 'blue'];
  phases.forEach((finish, i) => {
    const x = 215 + i * 124;
    add(S, softBlock(62, 250, 12, 2, 1.2), 'copper', x, 640, 330, { parent: terminals });
    repeat(S, disc(12, 14, 6), 'zinc', [[x, 580, 342], [x, 540, 342]], terminals);
    add(S, softBlock(54, 86, 9, 5, 2), 'tinned', x, 556, 341, { parent: terminals });
    add(S, new THREE.CylinderGeometry(0.021, 0.021, 0.075, 20), 'tinned', x, 478, 342, { parent: terminals });
    tube(S, finish, [[x, 446, 342], [x, 380, 344], [x + (i - 1.5) * 8, 260, 352], [x + (i - 1.5) * 12, 112, 350]], 24, terminals);
  });
  add(S, softBlock(560, 46, 40, 4, 2), 'resin', 400, 700, 306, { parent: terminals });
  add(S, softBlock(660, 34, 34, 3, 2), 'zinc', 400, 270, 330, { parent: terminals });
  moves(terminals, [0, -0.02, 0.5], 'supply');

  // ---------- outgoing feeders ----------
  const F = 'feeders';
  feeders.forEach((f, i) => {
    const unit = sub(F);
    const [ux, uy] = [f.x + 245, f.y + 140];
    add(F, softBlock(400, 236, 5, 3, 1), 'zinc', f.x + 250, uy, 262, { parent: unit });
    const size = i === 2 || i === 3 ? 1.12 : 1;
    add(F, softBlock(246 * size, 160 * size, 104, 7, 4), 'casing', ux, uy, 324, { parent: unit });
    add(F, softBlock(120 * size, 112 * size, 16, 5, 3), 'bezel', ux, uy, 382, { parent: unit });
    add(F, softBlock(34, 46, 34, 6, 4), 'black', ux, uy + 10, 400, { parent: unit });
    add(F, softBlock(64, 13, 4, 2, 1), 'light', ux, uy - 38, 391, { parent: unit });
    [-52, 0, 52].forEach((dy, phase) => {
      add(F, softBlock(46, 26, 8, 2, 1), 'copper', ux + 140 * size, uy + dy, 340, { parent: unit });
      const alleyX = alley.x + 45 + phase * 48;
      tube(F, phases[phase], [[ux + 150 * size, uy + dy, 344], [alley.x - 60, uy + dy, 350], [alleyX - 16, uy + dy - 6, 344 - i * 6], [alleyX, uy + dy - 60, 338 - i * 12], [alleyX, Math.max(118, uy + dy - 230), 330 - i * 12]], 8.5, unit);
      add(F, softBlock(58, 24, 7, 2, 1), 'copper', ux - 138 * size, uy + dy, 330, { parent: unit });
    });
    moves(unit, [0, 0, 0.62 - i * 0.05], 'feeders', 1 - (5 - i) * 0.06);
  });

  // ---------- internal separation ----------
  const P = 'barriers';
  const shelves = sub(P);
  const shelf = (w, d) => turned(softBlock(w, d, 4, 2, 1), 'X', -Math.PI / 2);
  for (const y of [metering.y - 6, incomer.y - 6]) add(P, shelf(764, 540), 'barrier', 400, y, 300, { parent: shelves });
  add(P, shelf(1560, 540), 'barrier', 800, busChamber.y - 6, 300, { parent: shelves });
  for (const f of feeders.slice(1)) add(P, shelf(548, 400), 'barrier', f.x + f.w / 2, f.y - 4, 370, { parent: shelves });
  add(P, turned(softBlock(400, 1715, 4, 2, 1), 'Y', Math.PI / 2), 'barrier', 1366, 968, 370, { parent: shelves });
  add(P, turned(softBlock(540, 1715, 4, 2, 1), 'Y', Math.PI / 2), 'barrier', 802, 968, 300, { parent: shelves });

  // ---------- nameplate ----------
  const plateFace = new THREE.MeshStandardMaterial({ map: plateTexture(), roughness: 0.35, metalness: 0.4 });
  add('nameplate', softBlock(212, 90, 4, 3, 1), 'zinc', 400, cables.y + 590, FRONT + 24, { parent: cableDoor });
  add('nameplate', new THREE.PlaneGeometry(0.2, 0.078), plateFace, 400, cables.y + 590, FRONT + 26.4, { parent: cableDoor });

  // ---------- anchors for callouts ----------
  const anchor = (id, x, y, z, parent) => { parts[id].anchor.position.set(X(x), Y(y), Z(z)); (parent || parts[id].group).add(parts[id].anchor); };
  anchor(B, 560, 2120, 356, busbars); anchor(I, 400, cy + 90, 624, acb); anchor(F, 1060, feeders[4].y + 140, 410);
  anchor(C, 165, metering.y + 230, FRONT + 40, meter); anchor(S, 340, 560, 350, terminals); anchor(P, 1100, feeders[3].y - 4, 560, shelves);
  anchor(E, 1200, 2210, 300, roof); anchor('nameplate', 400, cables.y + 590, FRONT + 28, cableDoor);

  // ---------- merge, so the whole cabinet is a few dozen draws ----------
  for (const { id, holder, finish, list } of solids.values()) {
    const mesh = new THREE.Mesh(merge(list), material(id, finish));
    mesh.userData.part = id;
    holder.add(mesh);
  }
  for (const { id, holder, list } of drawn.values()) holder.add(new THREE.LineSegments(merge(list, false), parts[id].line));
  for (const part of Object.values(parts)) root.add(part.group);
  root.traverse((node) => {
    if (!node.geometry) return;
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
      pickable.push(node);
    }
    node.geometry.computeBoundingBox();
    const part = parts[node.userData.part];
    part?.box.union(node.geometry.boundingBox);
  });
  for (const { uniforms, box } of Object.values(parts)) {
    const axis = uniforms.uAxis.value;
    uniforms.uSpan.value.set(box.min.dot(axis) - 0.004, box.max.dot(axis) + 0.004);
  }

  return {
    root, parts, pickable, slides: [...new Set(movers.map((m) => m.slide))], doors: Object.keys(doors),
    /** 0 closed, 1 open. */
    setDoor(name, t) { doors[name].pivot.rotation.y = doors[name].angle * ease(clamp(t)); },
    /** 0 in place, 1 drawn fully out, more to move it out of view. */
    setSlide(name, t) {
      for (const m of movers) {
        if (m.slide !== name) continue;
        m.object.position.copy(m.home).addScaledVector(m.offset, (t > 1 ? t : ease(clamp(t))) * m.reach);
        m.object.visible = t < 2.4;
      }
    },
    dispose() {
      root.traverse((node) => node.geometry?.dispose());
      for (const part of Object.values(parts)) { part.line.dispose(); for (const m of part.materials.values()) { m.map?.dispose(); m.dispose(); } }
    },
  };
}
