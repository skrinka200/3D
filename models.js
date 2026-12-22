'use strict';
/* Low-poly models. Static parts are merged into few meshes so phones keep up. */
window.Models = (() => {
const rnd = (a, b) => a + Math.random() * (b - a);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* collects coloured primitives and merges them into one mesh */
function Builder() {
  const pos = [], nor = [], col = [];
  const c = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  return {
    add(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      m.compose(V(...p), q.setFromEuler(e.set(...r)), V(...s));
      g.applyMatrix4(m);
      c.set(color);
      const P = g.attributes.position.array, N = g.attributes.normal.array;
      for (let i = 0; i < P.length; i += 3) {
        pos.push(P[i], P[i + 1], P[i + 2]); nor.push(N[i], N[i + 1], N[i + 2]); col.push(c.r, c.g, c.b);
      }
      return this;
    },
    mesh(parent, extra) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const o = new THREE.Mesh(g, new THREE.MeshPhongMaterial(Object.assign({ vertexColors: true, shininess: 25, specular: 0x222222 }, extra)));
      o.castShadow = o.receiveShadow = true;
      if (parent) parent.add(o);
      return o;
    },
  };
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (r, w = 12, h = 10) => new THREE.SphereGeometry(r, w, h);
/* box with bevelled edges (profile in the z/y plane, extruded along x) */
function bevel(w, h, d, b = 0.12) {
  const s = new THREE.Shape();
  const x = d / 2 - b, y = h / 2 - b;
  s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w - 2 * b, bevelThickness: b, bevelSize: b, bevelSegments: 2 });
  g.translate(0, 0, -(w - 2 * b) / 2);
  g.rotateY(Math.PI / 2);
  return g;
}
const HALF = Math.PI / 2;

function vehicle() {
  const car = new THREE.Group();
  const Y = 0xf5ab00, DARK = 0x2a2e37, STEEL = 0x8d96a5, BLACK = 0x15171c;
  const b = Builder();
  for (const sx of [-1.28, 1.28]) {
    b.add(bevel(0.5, 0.56, 3.5, 0.1), DARK, [sx, 0.55, 0]);
    b.add(bevel(0.78, 0.1, 4.1, 0.04), Y, [sx, 1.13, 0]);              // fender
  }
  b.add(bevel(1.9, 0.75, 3.7), Y, [0, 1.15, 0]);
  b.add(bevel(1.7, 0.45, 1.25), Y, [0, 1.65, -1.2]);                   // engine cover
  for (let i = 0; i < 5; i++) b.add(box(1.2, 0.04, 0.09), BLACK, [0, 1.9, -1.62 + i * 0.2]);
  for (let i = 0; i < 8; i++) {                                        // hazard stripes at the back
    b.add(box(0.22, 0.26, 0.05), i % 2 ? BLACK : 0xffd21f, [-0.77 + i * 0.22, 1.15, -1.87]);
  }
  // cab: frame posts + roof
  for (const x of [-0.82, 0.82]) for (const z of [-0.6, 0.85]) b.add(box(0.12, 1.3, 0.12), Y, [x, 2.15, z]);
  b.add(bevel(1.85, 0.2, 1.75, 0.08), DARK, [0, 2.88, 0.12]);
  b.add(box(1.7, 0.14, 1.55), Y, [0, 1.55, 0.12]);
  b.add(box(0.5, 0.5, 0.15), BLACK, [0, 1.9, -0.25]);                  // seat
  b.add(box(0.45, 0.2, 0.3), BLACK, [0, 1.75, 0.6]);                   // dashboard
  b.add(cyl(0.14, 0.14, 1.35, 10), STEEL, [0.68, 2.35, -1.35]);        // exhaust
  b.add(cyl(0.19, 0.19, 0.16, 10), BLACK, [0.68, 3.08, -1.35]);
  b.add(cyl(0.28, 0.28, 0.7, 14), 0xc23b2a, [-0.55, 2.15, -1.2], [0, 0, HALF]); // tank
  b.add(box(0.03, 0.9, 0.03), BLACK, [-0.75, 3.4, -0.5]);              // antenna
  for (const x of [-0.6, 0.6]) {                                       // hydraulic arms + lamps
    b.add(cyl(0.13, 0.13, 0.7, 10), DARK, [x, 1.05, 1.95], [HALF, 0, 0]);
    b.add(cyl(0.08, 0.08, 0.6, 10), 0xd7dde6, [x, 1.05, 2.35], [HALF, 0, 0]);
    b.add(box(0.3, 0.22, 0.14), DARK, [x, 2.98, 0.98]);
  }
  b.add(cyl(0.95, 0.95, 0.3, 20), DARK, [0, 1.25, 2.15], [HALF, 0, 0]); // drill mount
  b.mesh(car, { shininess: 60, specular: 0x444444 });

  const glass = new THREE.Mesh(box(1.62, 1.1, 1.4), new THREE.MeshPhongMaterial({ color: 0x9fdcff, transparent: true, opacity: 0.32, shininess: 120, specular: 0xffffff, depthWrite: false }));
  glass.position.set(0, 2.2, 0.12); car.add(glass);
  for (const x of [-0.6, 0.6]) {
    const l = new THREE.Mesh(box(0.22, 0.15, 0.03), new THREE.MeshBasicMaterial({ color: 0xfff6c0 }));
    l.position.set(x, 2.98, 1.06); car.add(l);
  }
  const beacon = new THREE.Mesh(ball(0.16), new THREE.MeshBasicMaterial({ color: 0xff7a1a }));
  beacon.position.set(-0.4, 3.08, 0.1); car.add(beacon);

  // wheels
  const wg = Builder();
  wg.add(cyl(0.4, 0.4, 0.56, 14), STEEL, [0, 0, 0], [0, 0, HALF]);
  wg.add(cyl(0.15, 0.15, 0.62, 8), Y, [0, 0, 0], [0, 0, HALF]);
  for (let i = 0; i < 3; i++) wg.add(box(0.6, 0.07, 0.68), DARK, [0, 0, 0], [i * Math.PI / 3, 0, 0]);
  const proto = wg.mesh();
  const wheels = [];
  for (const sx of [-1.28, 1.28]) for (const z of [-1.45, -0.48, 0.48, 1.45]) {
    const w = proto.clone(); w.position.set(sx, 0.55, z); car.add(w); wheels.push(w);
  }

  // moving tread links along a stadium-shaped loop
  const R = 0.48, L = 2.9, ARC = Math.PI * R, LOOP = 2 * L + 2 * ARC, N = 34;
  const links = new THREE.InstancedMesh(box(0.72, 0.12, 0.17), new THREE.MeshLambertMaterial({ color: BLACK }), N * 2);
  links.castShadow = true; links.frustumCulled = false; car.add(links);
  const dummy = new THREE.Object3D();
  let offset = 0;
  function roll(dist) {
    offset = ((offset + dist) % LOOP + LOOP) % LOOP;
    for (let i = 0; i < N; i++) {
      let s = (i / N * LOOP + offset) % LOOP, y, z, a;
      if (s < L) { z = -L / 2 + s; y = 0.55 + R; a = 0; }
      else if ((s -= L) < ARC) { const t = s / R; z = L / 2 + Math.sin(t) * R; y = 0.55 + Math.cos(t) * R; a = t; }
      else if ((s -= ARC) < L) { z = L / 2 - s; y = 0.55 - R; a = Math.PI; }
      else { const t = (s - L) / R; z = -L / 2 - Math.sin(t) * R; y = 0.55 - Math.cos(t) * R; a = Math.PI + t; }
      for (let side = 0; side < 2; side++) {
        dummy.position.set(side ? 1.28 : -1.28, y, z); dummy.rotation.set(a, 0, 0); dummy.updateMatrix();
        links.setMatrixAt(i * 2 + side, dummy.matrix);
      }
    }
    links.instanceMatrix.needsUpdate = true;
    for (const w of wheels) w.rotation.x += dist / 0.4;
  }
  roll(0);

  // drill head, spins around +z
  const drillHead = new THREE.Group();
  const d = Builder();
  d.add(cyl(0.86, 0.86, 0.18, 20), Y, [0, 0, 0.08], [HALF, 0, 0]);
  [[0.82, 0.6, 0.17], [0.62, 0.42, 0.6], [0.44, 0.25, 1.03]].forEach(([r0, r1, z], i) =>
    d.add(cyl(r1, r0, 0.43, 12), i % 2 ? 0x767f8e : 0xc3cad4, [0, 0, z + 0.215], [HALF, 0, 0]));
  d.add(new THREE.ConeGeometry(0.26, 0.55, 10), 0xe9edf2, [0, 0, 1.73], [HALF, 0, 0]);
  for (const phase of [0, Math.PI]) {
    const pts = [];
    for (let i = 0; i <= 50; i++) {
      const t = i / 50, a = t * Math.PI * 4 + phase, r = 0.87 * (1 - t) + 0.08;
      pts.push(V(Math.cos(a) * r, Math.sin(a) * r, 0.15 + t * 1.6));
    }
    d.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 70, 0.07, 5), 0x4b525f);
    for (let i = 4; i < 46; i += 6) d.add(new THREE.ConeGeometry(0.08, 0.22, 5), 0xf0f3f7, [pts[i].x * 1.1, pts[i].y * 1.1, pts[i].z],
      [0, 0, Math.atan2(pts[i].y, pts[i].x) - HALF]);
  }
  d.mesh(drillHead, { shininess: 90, specular: 0x777777 });
  drillHead.position.set(0, 1.25, 2.25);
  drillHead.scale.set(1.2, 1.2, 1.1);
  car.add(drillHead);
  return { car, drillHead, roll, beacon };
}

function miner(g) {
  const limb = (x, y, build) => {
    const p = new THREE.Group(); p.position.set(x, y, 0);
    const b = Builder(); build(b); b.mesh(p); g.add(p); return p;
  };
  const legs = [-0.17, 0.17].map(x => limb(x, 0.82, b => {
    b.add(cyl(0.13, 0.11, 0.68, 8), 0x31538a, [0, -0.34, 0]);
    b.add(bevel(0.26, 0.18, 0.42, 0.05), 0x4a3020, [0, -0.73, 0.06]);
  }));
  const arms = [-0.47, 0.47].map(x => limb(x, 1.5, b => {
    b.add(cyl(0.11, 0.09, 0.55, 8), 0xe8702a, [0, -0.28, 0]);
    b.add(ball(0.11, 8, 6), 0x5b4636, [0, -0.6, 0]);
  }));
  const b = Builder();
  b.add(bevel(0.72, 0.74, 0.42, 0.1), 0xe8702a, [0, 1.2, 0]);
  b.add(box(0.74, 0.08, 0.44), 0xf4f4c0, [0, 1.16, 0]);                 // reflective strip
  b.add(box(0.74, 0.1, 0.44), 0x3a2b20, [0, 0.86, 0]);                  // belt
  b.add(bevel(0.5, 0.56, 0.26, 0.08), 0x56604a, [0, 1.22, -0.33]);      // backpack
  b.add(ball(0.27), 0xf0c29a, [0, 1.82, 0]);
  for (const x of [-0.09, 0.09]) b.add(ball(0.035, 6, 5), 0x222222, [x, 1.84, 0.25]);
  b.add(ball(0.17, 10, 8), 0x6b4226, [0, 1.72, 0.14], [0, 0, 0], [1.2, 0.7, 0.8]); // beard
  b.add(new THREE.SphereGeometry(0.31, 14, 8, 0, Math.PI * 2, 0, HALF), 0xffd51f, [0, 1.91, 0]);
  b.add(cyl(0.36, 0.36, 0.04, 16), 0xffd51f, [0, 1.92, 0]);
  b.add(box(0.14, 0.12, 0.09), 0xffffff, [0, 2.02, 0.3]);
  b.mesh(g);
  return { legs, arms };
}

/* rock with displaced vertices; shared corners stay together */
function lump(detail, jitter) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join();
    if (!seen.has(k)) seen.set(k, 1 + rnd(-jitter, jitter));
    const s = seen.get(k);
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s);
  }
  g.computeVertexNormals();
  return g;
}
function crystalGeo() {          // hexagonal prism with a pointed tip
  const parts = [[cyl(0.16, 0.2, 0.6, 6), 0.3], [new THREE.ConeGeometry(0.16, 0.3, 6), 0.75]];
  return parts.map(([g, y]) => { g.translate(0, y, 0); return g; });
}
const oreCache = {};
function ore(type, color) {
  const list = oreCache[type] || (oreCache[type] = [0, 1, 2].map(() => {
    const rock = Builder(), gem = Builder(), shape = crystalGeo();
    rock.add(lump(1, 0.22), 0x75685d, [0, 0.4, 0], [0, rnd(0, 6), 0], [1, 0.7, 1]);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + rnd(0, 0.6);
      rock.add(lump(0, 0.25), 0x5f544c, [Math.cos(a) * 0.95, 0.12, Math.sin(a) * 0.95], [0, a, 0], [0.3, 0.22, 0.3]);
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, tilt = i ? 0.25 + (i % 4) * 0.28 : 0, s = i ? rnd(0.6, 0.95) : 1.15;
      const up = V(Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a));
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), up));
      const at = [up.x * 0.98, 0.32 + up.y * 0.62, up.z * 0.98];
      if (type === 'coal' || type === 'iron') gem.add(lump(0, 0.3), color, [at[0], at[1] + 0.1, at[2]], [rnd(0, 3), rnd(0, 3), 0], [0.42 * s, 0.36 * s, 0.42 * s]);
      else for (const g of shape) gem.add(g, color, at, [e.x, e.y, e.z], [s * 1.2, s, s * 1.2]);
    }
    const flat = { flatShading: true };
    const metal = type === 'coal' ? { shininess: 90, specular: 0x8890a0 }
      : { emissive: new THREE.Color(color).multiplyScalar(type === 'iron' ? 0.12 : 0.35), shininess: 100, specular: 0xffffff };
    return [rock.mesh(null, flat), gem.mesh(null, Object.assign(metal, flat))];
  }));
  const g = new THREE.Group();
  for (const m of list[Math.floor(rnd(0, 3))]) g.add(m.clone());
  return g;
}
let crystalProto = null;
function crystal() {
  if (!crystalProto) {
    const b = Builder();
    for (const [x, tilt, s] of [[0, 0, 1], [-0.22, 0.4, 0.65], [0.22, -0.45, 0.55]]) {
      b.add(new THREE.OctahedronGeometry(0.34), 0xff5fd2, [x, -(1 - s) * 0.3, 0], [0, x * 3, tilt], [s, s * 1.7, s]);
    }
    crystalProto = b.mesh(null, { emissive: 0x8a1a6a, shininess: 120, specular: 0xffffff, flatShading: true });
  }
  return crystalProto.clone();
}

function base(scene, z) {
  const b = Builder();
  b.add(bevel(7, 3.4, 4.3, 0.15), 0xd9dde5, [0, 1.7, z]);
  for (let x = -3.2; x <= 3.3; x += 0.8) b.add(box(0.12, 3.2, 0.08), 0xc2c8d2, [x, 1.7, z + 2.18]);
  for (const s of [-1, 1]) b.add(box(7.6, 0.18, 2.75), 0xc7452f, [0, 3.95, z + s * 1.22], [s * 0.42, 0, 0]);
  b.add(box(7.7, 0.22, 0.3), 0x8f2f20, [0, 4.52, z]);
  b.add(box(2.6, 2.4, 0.12), 0x39404e, [0, 1.2, z + 2.22]);
  for (let y = 0.3; y < 2.3; y += 0.3) b.add(box(2.4, 0.04, 0.04), 0x252a35, [0, y, z + 2.3]);
  for (const x of [-2.3, 2.3]) {
    b.add(box(1.2, 1, 0.1), 0x3a4a63, [x, 2, z + 2.2]);
    b.add(box(1, 0.8, 0.06), 0x9fdcff, [x, 2, z + 2.26]);
    b.add(box(0.06, 0.8, 0.04), 0x3a4a63, [x, 2, z + 2.3]);
  }
  for (const [x, zz] of [[-3.9, 1.2], [-3.9, 0.3]]) {                   // barrels
    b.add(cyl(0.4, 0.4, 1, 14), 0x2f7a57, [x, 0.5, z + zz]);
    for (const y of [0.25, 0.75]) b.add(cyl(0.43, 0.43, 0.08, 14), 0x1e513a, [x, y, z + zz]);
  }
  b.add(bevel(0.9, 0.9, 0.9, 0.05), 0xa8753f, [3.9, 0.45, z + 1]);
  b.add(bevel(0.7, 0.7, 0.7, 0.05), 0xbb8850, [3.9, 1.25, z + 0.9], [0, 0.4, 0]);
  b.add(cyl(0.12, 0.16, 6.4, 8), 0x9aa1ad, [4.7, 3.2, z - 0.5]);
  b.add(box(2, 1.1, 0.1), 0xffb627, [5.7, 5.7, z - 0.5]);
  b.add(cyl(0.9, 0.2, 0.3, 16), 0xe8ecf2, [-2, 4.9, z - 0.3], [-0.7, 0, 0.3]); // dish
  b.add(cyl(0.05, 0.05, 0.7, 6), 0x555c69, [-2, 4.55, z - 0.3]);
  b.mesh(scene);
}

function scenery(scene, world) {
  const m = Builder();
  for (let i = 0; i < 64; i++) {
    const a = i / 64 * Math.PI * 2, r = rnd(114, 130), h = rnd(14, 34), w = rnd(11, 18), x = Math.cos(a) * r, z = Math.sin(a) * r;
    const g = new THREE.ConeGeometry(w, h, 7), rot = rnd(0, 6);
    m.add(g, [0x7d654f, 0x6f5a4a, 0x8a6e55][i % 3], [x, h / 2 - 1, z], [0, rot, 0]);
    if (h > 24) m.add(new THREE.ConeGeometry(w * 0.31, h * 0.3, 7), 0xf1f4fa, [x, h * 0.85 - 1 + 0.1, z], [0, rot, 0]);
  }
  m.mesh(scene, { flatShading: true, shininess: 0 }).castShadow = false;
  const s = Builder();
  for (let i = 0; i < 260; i++) {
    const x = rnd(-world, world), z = rnd(-world, world);
    if (Math.hypot(x, z) < 14) continue;
    if (i % 4) { const r = rnd(0.12, 0.4); s.add(new THREE.DodecahedronGeometry(r), 0x8d7864, [x, r * 0.4, z], [rnd(0, 3), rnd(0, 3), 0]); }
    else for (let k = 0; k < 6; k++) s.add(new THREE.ConeGeometry(0.06, rnd(0.4, 0.8), 4), 0x8a8a3c, [x + rnd(-0.2, 0.2), 0.25, z + rnd(-0.2, 0.2)], [rnd(-0.6, 0.6), 0, rnd(-0.6, 0.6)]);
  }
  s.mesh(scene, { flatShading: true, shininess: 0 }).castShadow = false;
}

return { vehicle, miner, ore, crystal, base, scenery };
})();
