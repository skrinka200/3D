'use strict';
(() => {
const $ = id => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SAVE_KEY = 'vrtac3d-v1';
const WORLD = 95;

/* ---------- data ---------- */
const ORES = {
  coal:    { name: 'Uhlí',    color: 0x22242a, value: 5,   hard: 1.0, need: 1, count: 26, min: 14, max: 55 },
  iron:    { name: 'Železo',  color: 0xc0673a, value: 12,  hard: 1.6, need: 1, count: 18, min: 22, max: 70 },
  gold:    { name: 'Zlato',   color: 0xffc933, value: 35,  hard: 2.6, need: 2, count: 13, min: 42, max: 85 },
  diamond: { name: 'Diamant', color: 0x67e8ff, value: 110, hard: 4.0, need: 3, count: 8,  min: 62, max: 90 },
};
const UPGRADES = {
  drill:  { name: 'Vrták',  desc: 'vrtá rychleji a tvrdší rudy', base: 150, max: 5 },
  cargo:  { name: 'Náklad', desc: 'víc místa na rudu',           base: 100, max: 6 },
  engine: { name: 'Motor',  desc: 'rychlejší jízda',             base: 120, max: 5 },
  tank:   { name: 'Nádrž',  desc: 'delší dojezd',                base: 80,  max: 5 },
};
const price = k => Math.round(UPGRADES[k].base * Math.pow(2.1, S.up[k] - 1));
const capacity = () => 10 + (S.up.cargo - 1) * 10;
const tankMax = () => 100 + (S.up.tank - 1) * 50;
const topSpeed = () => 11 + (S.up.engine - 1) * 2.5;
const drillPower = () => 1 + (S.up.drill - 1) * 0.7;

/* ---------- save ---------- */
const fresh = () => ({
  money: 0, fuel: 100,
  up: { drill: 1, cargo: 1, engine: 1, tank: 1 },
  cargo: { coal: 0, iron: 0, gold: 0, diamond: 0 },
  pos: { x: 0, z: 9, a: 0 },
  opt: { steer: 'arrows', sens: 1, sound: true, shadows: true },
});
let S = fresh();
try {
  const d = JSON.parse(localStorage.getItem(SAVE_KEY));
  if (d) for (const k in S) S[k] = typeof S[k] === 'object' ? Object.assign(S[k], d[k]) : (d[k] ?? S[k]);
} catch (e) { /* no storage */ }
let wiping = false;
function save() {
  if (wiping) return;
  S.pos = { x: car.position.x, z: car.position.z, a: car.rotation.y };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* no storage */ }
}
const cargoCount = () => Object.values(S.cargo).reduce((a, b) => a + b, 0);

/* ---------- scene ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: $('scene'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = S.opt.shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ecbee);
scene.fog = new THREE.Fog(0x9ecbee, 60, 170);
const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 300);
scene.add(new THREE.HemisphereLight(0xdfefff, 0x8a6a45, 0.75));
const sun = new THREE.DirectionalLight(0xfff1d6, 0.8);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 100 });
scene.add(sun, sun.target);

const mat = (c, extra) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, extra));
function mesh(geo, m, x = 0, y = 0, z = 0, parent = scene) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}
const box = (w, h, d, c, x, y, z, p) => mesh(new THREE.BoxGeometry(w, h, d), mat(c), x, y, z, p);
const cyl = (r1, r2, h, c, x, y, z, p, seg = 12) => mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat(c), x, y, z, p);

/* ground with colour noise */
{
  const g = new THREE.PlaneGeometry(260, 260, 90, 90);
  g.rotateX(-Math.PI / 2);
  const col = [], c = new THREE.Color();
  for (let i = 0; i < g.attributes.position.count; i++) {
    c.setHSL(0.085, 0.38, 0.43 + rnd(-0.04, 0.04));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const ground = mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  ground.castShadow = false;
  for (let i = 0; i < 70; i++) {          // mountains around the map
    const a = i / 70 * Math.PI * 2, r = rnd(112, 128), h = rnd(10, 30);
    mesh(new THREE.ConeGeometry(rnd(9, 16), h, 6), mat(0x76604e, { flatShading: true }), Math.cos(a) * r, h / 2 - 1, Math.sin(a) * r);
  }
  for (let i = 0; i < 220; i++) {         // pebbles
    const p = mesh(new THREE.DodecahedronGeometry(rnd(0.1, 0.4)), mat(0x8d7864), rnd(-WORLD, WORLD), 0.1, rnd(-WORLD, WORLD));
    p.castShadow = false;
  }
}

/* base: sell pad + building */
const BASE = { x: 0, z: 0, r: 9 };
const building = { x: 0, z: -10, r: 4.2 };
{
  const pad = mesh(new THREE.CylinderGeometry(BASE.r, BASE.r, 0.1, 40), mat(0x555d6b), 0, 0.03, 0);
  pad.castShadow = false;
  const ring = mesh(new THREE.TorusGeometry(BASE.r, 0.18, 8, 60), mat(0xffb627, { emissive: 0x553300 }), 0, 0.12, 0);
  ring.rotation.x = Math.PI / 2;
  box(7, 3.6, 4.5, 0xd9dde5, 0, 1.8, building.z);
  box(7.6, 0.5, 5.1, 0xc7452f, 0, 3.85, building.z);
  box(2.4, 2.3, 0.2, 0x39404e, 0, 1.15, building.z + 2.3);
  cyl(0.15, 0.15, 6, 0x999999, 4.6, 3, building.z);
  box(2, 1.1, 0.12, 0xffb627, 5.6, 5.4, building.z);
}

/* ---------- drill vehicle ---------- */
const car = new THREE.Group();
const drillHead = new THREE.Group();
const wheels = [];
const driver = new THREE.Group();
{
  for (const sx of [-1.25, 1.25]) {
    box(0.65, 0.75, 3.9, 0x23262e, sx, 0.55, 0, car);
    for (const z of [-1.4, -0.47, 0.47, 1.4]) {
      const w = cyl(0.42, 0.42, 0.74, 0x6b7280, sx, 0.48, z, car, 8);
      w.rotation.z = Math.PI / 2;
      wheels.push(w);
    }
  }
  box(2.1, 0.7, 3.5, 0xf2a900, 0, 1.15, 0, car);
  box(1.7, 1.2, 1.5, 0xf2a900, 0, 2.05, -0.3, car);
  box(1.74, 0.65, 1.2, 0x7fd0ff, 0, 2.2, -0.3, car);
  box(1.4, 0.68, 1.54, 0x7fd0ff, 0, 2.2, -0.3, car);
  box(1.9, 0.16, 1.7, 0x333844, 0, 2.73, -0.3, car);
  cyl(0.16, 0.16, 1.3, 0x444a55, 0.7, 2.1, -1.45, car);
  mesh(new THREE.SphereGeometry(0.16), mat(0xff5533, { emissive: 0xaa2200 }), -0.6, 2.92, -0.3, car);
  box(1.6, 0.5, 0.5, 0x444a55, 0, 1.15, 1.95, car);
  // drill: cone + spiral, spins around its own axis (+z)
  const cone = mesh(new THREE.ConeGeometry(0.85, 1.9, 14), mat(0xb8c0cc, { flatShading: true }), 0, 0, 0.95, drillHead);
  cone.rotation.x = Math.PI / 2;
  const pts = [];
  for (let i = 0; i <= 90; i++) {
    const t = i / 90, a = t * Math.PI * 7, r = 0.87 * (1 - t) + 0.03;
    pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, t * 1.9));
  }
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.08, 6), mat(0x5b6370), 0, 0, 0, drillHead);
  drillHead.position.set(0, 1.25, 2.15);
  drillHead.scale.set(1.3, 1.3, 1.15);
  car.add(drillHead);
}
car.position.set(S.pos.x, 0, S.pos.z);
car.rotation.y = S.pos.a;
scene.add(car);

function person(g) {
  const legs = [];
  for (const x of [-0.18, 0.18]) {
    const leg = new THREE.Group();
    leg.position.set(x, 0.8, 0);
    box(0.25, 0.8, 0.3, 0x2f4a7a, 0, -0.4, 0, leg);
    g.add(leg); legs.push(leg);
  }
  box(0.7, 0.75, 0.4, 0xe8702a, 0, 1.18, 0, g);
  mesh(new THREE.SphereGeometry(0.28, 12, 10), mat(0xf0c29a), 0, 1.82, 0, g);
  mesh(new THREE.SphereGeometry(0.31, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xffd51f), 0, 1.9, 0, g);
  box(0.12, 0.1, 0.06, 0xffffff, 0, 1.98, 0.29, g);
  return legs;
}
const legs = person(driver);
driver.visible = false;
scene.add(driver);
let onFoot = false;

/* ---------- ores & crystals ---------- */
const ores = [];
const shardGeo = new THREE.OctahedronGeometry(0.5);
const rockGeo = new THREE.DodecahedronGeometry(1);
function freeSpot(min, max) {
  let x, z, tries = 0;
  do {
    const a = rnd(0, Math.PI * 2), d = rnd(min, max);
    x = Math.cos(a) * d; z = Math.sin(a) * d;
  } while (++tries < 60 && (Math.abs(x) > WORLD - 3 || Math.abs(z) > WORLD - 3 ||
    Math.hypot(x - car.position.x, z - car.position.z) < 8 ||
    ores.some(o => o.g.visible && Math.hypot(x - o.g.position.x, z - o.g.position.z) < 5)));
  return [x, z];
}
function spawn(o, at) {
  const t = ORES[o.type];
  o.size = rnd(1.1, 1.8);
  o.max = o.hp = o.size * t.hard * 2.4;
  o.units = Math.round(o.size * 3);
  o.given = 0;
  const [x, z] = at || freeSpot(t.min, t.max);
  o.g.position.set(x, 0, z);
  o.g.scale.setScalar(o.size);
  o.g.visible = true;
}
function makeOre(type, at) {
  const t = ORES[type], g = new THREE.Group();
  const stone = mesh(rockGeo, mat(0x6e645c, { flatShading: true }), 0, 0.45, 0, g);
  stone.scale.set(1, 0.75, 1);
  const shard = mat(t.color, { flatShading: true, emissive: t.color, emissiveIntensity: type === 'coal' ? 0 : 0.3 });
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4, up = 0.35 + (i % 4) * 0.25, r = Math.sqrt(1 - ((up - 0.45) / 0.9) ** 2) * 0.9;
    const s = mesh(shardGeo, shard, Math.cos(a) * r, up, Math.sin(a) * r, g);
    s.rotation.set(rnd(0, 3), rnd(0, 3), 0);
    s.scale.setScalar(rnd(0.5, 0.85));
  }
  scene.add(g);
  const o = { type, g, respawn: 0 };
  spawn(o, at);
  ores.push(o);
}
// a few easy deposits right next to the base so the first minute is quick
makeOre('coal', [12, 12]); makeOre('coal', [-14, 8]); makeOre('iron', [0, 22]);
for (const [type, t] of Object.entries(ORES)) for (let i = 0; i < t.count; i++) makeOre(type);

const crystals = [];
const crystalMat = mat(0xff5fd2, { emissive: 0x8a1a6a, flatShading: true });
function placeCrystal(c, at) {
  const [x, z] = at || freeSpot(14, 60);
  c.m.position.set(x, 0.8, z);
  c.m.visible = true;
}
for (let i = 0; i < 24; i++) {
  const c = { m: mesh(shardGeo, crystalMat), respawn: 0 };
  c.m.scale.set(0.7, 1.2, 0.7);
  placeCrystal(c, i === 0 ? [-7, 15] : null);
  crystals.push(c);
}

/* debris particles */
const debris = [];
const debrisGeo = new THREE.TetrahedronGeometry(0.18);
for (let i = 0; i < 40; i++) {
  const m = mesh(debrisGeo, new THREE.MeshBasicMaterial());
  m.visible = false;
  debris.push({ m, v: new THREE.Vector3(), life: 0 });
}
let dNext = 0;
function burst(p, color) {
  const d = debris[dNext++ % debris.length];
  d.m.position.copy(p);
  d.m.material.color.setHex(color);
  d.v.set(rnd(-4, 4), rnd(3, 7), rnd(-4, 4));
  d.life = 0.8;
  d.m.visible = true;
}

/* ---------- audio ---------- */
let audio = null;
function initAudio() {
  if (audio) { audio.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const ctx = new AC();
  const voice = type => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; g.gain.value = 0; o.connect(g).connect(ctx.destination); o.start();
    return { o, g };
  };
  audio = { ctx, motor: voice('sawtooth'), drill: voice('square') };
}
function beep(freq) {
  if (!audio || !S.opt.sound) return;
  const { ctx } = audio, o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.12, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
  o.connect(g).connect(ctx.destination);
  o.start(); o.stop(ctx.currentTime + 0.2);
}

/* ---------- input ---------- */
const key = {}, touch = {};
let wheelAngle = 0, wheelId = null, wheelLast = 0;
const held = { left: 'left', rightArrow: 'right', gas: 'gas', brake: 'brake', drill: 'drill' };
for (const [id, name] of Object.entries(held)) {
  const el = $(id), pointers = new Set();
  const update = () => { touch[name] = pointers.size > 0; el.classList.toggle('on', touch[name]); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); pointers.add(e.pointerId); update(); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
    el.addEventListener(ev, e => { pointers.delete(e.pointerId); update(); });
  el.clear = () => { pointers.clear(); update(); };
}
const wheel = $('wheel');
const pointerAngle = e => {
  const r = wheel.getBoundingClientRect();
  return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2);
};
wheel.addEventListener('pointerdown', e => { e.preventDefault(); wheel.setPointerCapture(e.pointerId); wheelId = e.pointerId; wheelLast = pointerAngle(e); });
wheel.addEventListener('pointermove', e => {
  if (e.pointerId !== wheelId) return;
  const a = pointerAngle(e);
  let d = a - wheelLast;
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  wheelLast = a;
  wheelAngle = clamp(wheelAngle + d, -2.1, 2.1);
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
  wheel.addEventListener(ev, e => { if (e.pointerId === wheelId) wheelId = null; });

const KEYS = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'drill' };
addEventListener('keydown', e => {
  if (e.code === 'Escape') { openPanel(anyPanel() ? null : 'settings'); return; }
  if (anyPanel()) return;
  if (KEYS[e.code]) { key[KEYS[e.code]] = true; e.preventDefault(); initAudio(); }
  if (e.code === 'KeyE' && !e.repeat) toggleFoot();
  if (e.code === 'KeyB' && !e.repeat && nearBase()) openPanel('shop');
});
addEventListener('keyup', e => { if (KEYS[e.code]) key[KEYS[e.code]] = false; });
function releaseAll() {
  for (const k in key) key[k] = false;
  for (const id in held) $(id).clear();
  wheelId = null; wheelAngle = 0;
}
addEventListener('blur', releaseAll);
document.addEventListener('contextmenu', e => e.preventDefault());
const down = n => key[n] || touch[n];

/* ---------- UI ---------- */
let toastTimer = 0, lastToast = '';
function toast(text) {
  const t = $('toast');
  if (text === lastToast && t.classList.contains('show')) return;
  lastToast = t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}
const anyPanel = () => ['shop', 'settings', 'start'].some(id => !$(id).classList.contains('hidden'));
function openPanel(id) {
  for (const p of ['shop', 'settings', 'start']) $(p).classList.toggle('hidden', p !== id);
  releaseAll();
  if (id === 'shop') renderShop();
}
for (const b of document.querySelectorAll('.close')) b.onclick = () => openPanel(null);
$('playBtn').onclick = () => { initAudio(); openPanel(null); toast('Táhni prstem po obrazovce a otáčíš kameru.'); };
$('setBtn').onclick = () => openPanel('settings');
$('baseBtn').onclick = () => openPanel('shop');
$('exitBtn').onclick = () => toggleFoot();
$('towBtn').onclick = () => {
  car.position.set(0, 0, 6); car.rotation.y = 0; speed = 0;
  if (onFoot) toggleFoot(true);
  S.fuel = tankMax(); save(); toast('Vrták je zpátky na základně.');
};
let camMode = 0;
$('camBtn').onclick = () => { camMode = (camMode + 1) % 3; };

const playerPos = () => onFoot ? driver.position : car.position;
const nearBase = () => Math.hypot(playerPos().x, playerPos().z) < BASE.r + 1;

const cargoValue = () => Object.entries(S.cargo).reduce((s, [k, n]) => s + n * ORES[k].value, 0);
const carAtBase = () => Math.hypot(car.position.x, car.position.z) < BASE.r + 1;
function renderShop() {
  const v = cargoValue(), sell = $('sellBtn');
  sell.disabled = !v || !carAtBase();
  sell.textContent = !carAtBase() ? 'Na prodej dovez vrták na základnu' : v ? `Prodat náklad za ${v} $` : 'Náklad je prázdný';
  const list = $('upgrades');
  list.textContent = '';
  for (const [k, u] of Object.entries(UPGRADES)) {
    const lvl = S.up[k], max = lvl >= u.max;
    const row = document.createElement('div');
    row.className = 'up';
    row.innerHTML = `<div><b>${u.name} ${lvl}/${u.max}</b><small>${u.desc}</small></div>`;
    const b = document.createElement('button');
    b.dataset.up = k;
    b.textContent = max ? 'MAX' : price(k) + ' $';
    b.disabled = max || S.money < price(k);
    b.onclick = () => {
      S.money -= price(k); S.up[k]++;
      if (k === 'tank') S.fuel = tankMax();
      beep(880); save(); renderShop();
    };
    row.appendChild(b);
    list.appendChild(row);
  }
}
$('sellBtn').onclick = () => {
  const v = cargoValue();
  S.money += v;
  for (const k in S.cargo) S.cargo[k] = 0;
  beep(1200); toast(`Prodáno za ${v} $`); save(); renderShop();
};

function applySteerMode() {
  const w = S.opt.steer === 'wheel';
  $('wheel').classList.toggle('hidden', !w);
  $('arrows').classList.toggle('hidden', w);
}
$('optSteer').value = S.opt.steer;
$('optSens').value = S.opt.sens;
$('optSound').checked = S.opt.sound;
$('optShadows').checked = S.opt.shadows;
$('optSteer').onchange = e => { S.opt.steer = e.target.value; applySteerMode(); save(); };
$('optSens').oninput = e => { S.opt.sens = +e.target.value; save(); };
$('optSound').onchange = e => { S.opt.sound = e.target.checked; save(); };
$('optShadows').onchange = e => { S.opt.shadows = e.target.checked; sun.castShadow = e.target.checked; save(); };
sun.castShadow = S.opt.shadows;
renderer.shadowMap.enabled = true;
$('fullBtn').onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  else toast('Tenhle prohlížeč to neumí. Přidej hru na plochu.');
};
$('resetBtn').onclick = () => {
  if (!confirm('Opravdu smazat peníze a upgrady?')) return;
  wiping = true;
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* no storage */ }
  location.reload();
};
applySteerMode();

/* ---------- exit / enter ---------- */
let speed = 0;
function toggleFoot(force) {
  if (!onFoot) {
    if (Math.abs(speed) > 2) return toast('Nejdřív zastav.');
    const a = car.rotation.y;
    driver.position.set(car.position.x + Math.cos(a) * 2.6, 0, car.position.z - Math.sin(a) * 2.6);
    pushOut(driver.position, 0.5, false);
    driver.rotation.y = a;
    driver.visible = true;
    onFoot = true; speed = 0;
    toast('Jdeš pěšky. Sbírej růžové krystaly.');
  } else {
    if (!force && driver.position.distanceTo(car.position) > 4.5) return toast('Pojď blíž k vrtáku.');
    driver.visible = false;
    onFoot = false;
  }
  $('exitBtn').textContent = onFoot ? '🚜 Nastoupit' : '🚶 Vystoupit';
  $('drill').classList.toggle('hidden', onFoot);
  $('gas').lastElementChild.textContent = onFoot ? 'JÍT' : 'PLYN';
  $('brake').lastElementChild.textContent = onFoot ? 'ZPĚT' : 'BRZDA';
  releaseAll();
}

/* keep a circle of radius r out of rocks, building, parked drill and map edge */
function pushOut(p, r, againstCar) {
  const solids = ores.filter(o => o.g.visible).map(o => [o.g.position.x, o.g.position.z, o.size * 0.9]);
  solids.push([building.x, building.z, building.r]);
  if (againstCar) solids.push([car.position.x, car.position.z, 2]);
  let hit = false;
  for (const [x, z, sr] of solids) {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), min = r + sr;
    if (d < min) {
      p.x = x + (d ? dx / d : 1) * min;
      p.z = z + (d ? dz / d : 0) * min;
      hit = true;
    }
  }
  p.x = clamp(p.x, -WORLD, WORLD);
  p.z = clamp(p.z, -WORLD, WORLD);
  return hit;
}

/* ---------- update ---------- */
function steerInput(dt) {
  const k = (down('left') ? 1 : 0) - (down('right') ? 1 : 0);
  if (wheelId === null) wheelAngle *= Math.max(0, 1 - dt * 8);
  $('wheel').firstElementChild.style.transform = `rotate(${wheelAngle}rad)`;
  const w = S.opt.steer === 'wheel' ? -wheelAngle / 2.1 : 0;
  return clamp(k + w, -1, 1) * S.opt.sens;
}

function drive(dt, turn) {
  const hasFuel = S.fuel > 0;
  const max = hasFuel ? topSpeed() : 2;
  if (down('gas')) speed += (speed < 0 ? 22 : 9) * dt;
  else if (down('brake')) speed -= (speed > 0 ? 22 : 6) * dt;
  else speed -= Math.sign(speed) * Math.min(Math.abs(speed), 6 * dt);
  speed = clamp(speed, -5, max);
  // tracked vehicle: can also pivot on the spot
  const moving = Math.min(1, Math.abs(speed) / 4);
  car.rotation.y += turn * dt * (1.1 + 0.8 * moving) * (speed < -0.5 ? -1 : 1);
  car.position.x += Math.sin(car.rotation.y) * speed * dt;
  car.position.z += Math.cos(car.rotation.y) * speed * dt;
  if (pushOut(car.position, 1.8, false)) speed *= Math.max(0, 1 - dt * 8);
  for (const w of wheels) w.rotation.x += speed * dt * 2;
  S.fuel = Math.max(0, S.fuel - (Math.abs(speed) * 0.045 + Math.abs(turn) * 0.1) * dt);
}

function walk(dt, turn) {
  const dir = down('gas') ? 1 : down('brake') ? -0.6 : 0;
  driver.rotation.y += turn * dt * 2.6;
  driver.position.x += Math.sin(driver.rotation.y) * dir * 5.5 * dt;
  driver.position.z += Math.cos(driver.rotation.y) * dir * 5.5 * dt;
  pushOut(driver.position, 0.5, true);
  const swing = dir ? Math.sin(performance.now() / 90) * 0.6 : 0;
  legs[0].rotation.x = swing; legs[1].rotation.x = -swing;
  for (const c of crystals) {
    if (c.m.visible && Math.hypot(c.m.position.x - driver.position.x, c.m.position.z - driver.position.z) < 1.3) {
      c.m.visible = false; c.respawn = 90;
      S.money += 15; beep(1500); toast('Krystal +15 $');
    }
  }
}

let target = null, drilling = false;
function mine(dt) {
  target = null; drilling = false;
  if (onFoot) return;
  const a = car.rotation.y;
  const tip = new THREE.Vector3(car.position.x + Math.sin(a) * 3.4, 1.15, car.position.z + Math.cos(a) * 3.4);
  let best = 1.3;
  for (const o of ores) {
    if (!o.g.visible) continue;
    const d = Math.hypot(o.g.position.x - tip.x, o.g.position.z - tip.z) - o.size;
    if (d < best) { best = d; target = o; }
  }
  if (!down('drill')) return;
  drilling = true;
  drillHead.rotation.z += dt * 18;
  if (!target) return;
  const t = ORES[target.type];
  if (S.up.drill < t.need) return toast(`${t.name}: potřebuješ vrták úrovně ${t.need}.`);
  if (cargoCount() >= capacity()) return toast('Náklad je plný. Jeď prodat na základnu.');
  if (S.fuel <= 0) return toast('Došlo palivo.');
  target.hp -= drillPower() * dt * 2;
  S.fuel = Math.max(0, S.fuel - dt * 0.6);
  if (Math.random() < dt * 25) burst(tip, t.color);
  const due = Math.min(target.units, Math.floor((1 - target.hp / target.max) * target.units + 1e-6));
  while (target.given < due && cargoCount() < capacity()) {
    target.given++; S.cargo[target.type]++; beep(500 + t.value * 5);
  }
  target.g.scale.setScalar(target.size * (0.5 + 0.5 * Math.max(0, target.hp / target.max)));
  if (target.hp <= 0) {
    // if the cargo filled up first, leave a sliver so nothing is lost
    if (target.given < target.units) target.hp = 0.01;
    else { target.g.visible = false; target.respawn = 45; target = null; }
  }
}

/* camera: straight behind by default; drag to look around, pinch / mouse wheel to zoom */
const RETURN_DELAY = 1.5;            // seconds without touching before it goes back
const view = { yaw: 0, pitch: 0, zoom: 1, idle: 0 };
const fingers = new Map();
const canvas = $('scene');
const spread = () => { const [p, q] = [...fingers.values()]; return Math.hypot(p.x - q.x, p.y - q.y); };
canvas.addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  view.idle = 0;
});
canvas.addEventListener('pointermove', e => {
  const f = fingers.get(e.pointerId);
  if (!f) return;
  if (fingers.size === 1) {
    view.yaw -= (e.clientX - f.x) * 0.008;
    view.yaw = Math.atan2(Math.sin(view.yaw), Math.cos(view.yaw));
    view.pitch = clamp(view.pitch + (e.clientY - f.y) * 0.005, -0.5, 0.8);
    f.x = e.clientX; f.y = e.clientY;
  } else {
    const before = spread();
    f.x = e.clientX; f.y = e.clientY;
    const after = spread();
    if (before && after) view.zoom = clamp(view.zoom * before / after, 0.6, 2);
  }
  view.idle = 0;
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
  canvas.addEventListener(ev, e => fingers.delete(e.pointerId));
canvas.addEventListener('wheel', e => { view.zoom = clamp(view.zoom * (e.deltaY > 0 ? 1.1 : 0.9), 0.6, 2); view.idle = 0; }, { passive: true });

const camPos = new THREE.Vector3(), look = new THREE.Vector3();
let first = true;
function updateCamera(dt) {
  if (!fingers.size && (view.idle += dt) > RETURN_DELAY) {
    const k = Math.exp(-dt * 4);
    view.yaw *= k; view.pitch *= k; view.zoom = 1 + (view.zoom - 1) * k;
  }
  const p = playerPos(), a = (onFoot ? driver : car).rotation.y;
  const portrait = camera.aspect < 1;
  let dist = [9.5, 17, 4][camMode], h = [10, 15, 26][camMode];
  if (onFoot) { dist *= 0.65; h *= 0.65; }
  if (portrait) { dist *= 1.2; h *= 1.2; }
  const radius = Math.hypot(dist, h - 1) * view.zoom;
  const pitch = clamp(Math.atan2(h - 1, dist) + view.pitch, 0.15, 1.45);
  const yaw = a + view.yaw, flat = Math.cos(pitch) * radius;
  camPos.set(p.x - Math.sin(yaw) * flat, 1 + Math.sin(pitch) * radius, p.z - Math.cos(yaw) * flat);
  if (first) { camera.position.copy(camPos); first = false; }
  else camera.position.lerp(camPos, 1 - Math.exp(-dt * (fingers.size ? 14 : 5)));
  // look ahead in the default view, at the vehicle itself when looking around
  const ahead = 3 * Math.max(0, Math.cos(view.yaw));
  look.set(p.x + Math.sin(a) * ahead, portrait ? 0 : 1, p.z + Math.cos(a) * ahead);
  camera.lookAt(look);
  sun.position.set(p.x + 20, 35, p.z + 12);
  sun.target.position.copy(p);
}

const mapCtx = $('map').getContext('2d');
function drawMap() {
  const c = mapCtx, p = playerPos(), a = (onFoot ? driver : car).rotation.y, scale = 1.25;
  c.clearRect(0, 0, 130, 130);
  c.save();
  c.translate(65, 65);
  c.rotate(a - Math.PI);              // heading is always up
  const dot = (x, z, color, r, stick) => {
    let dx = (x - p.x) * scale, dz = (z - p.z) * scale;
    const d = Math.hypot(dx, dz);
    if (d > 58) { if (!stick) return; dx *= 58 / d; dz *= 58 / d; }
    c.fillStyle = color; c.beginPath(); c.arc(dx, dz, r, 0, 7); c.fill();
  };
  for (const o of ores) if (o.g.visible) dot(o.g.position.x, o.g.position.z, o.type === 'coal' ? '#111' : '#' + ORES[o.type].color.toString(16).padStart(6, '0'), 3);
  for (const k of crystals) if (k.m.visible) dot(k.m.position.x, k.m.position.z, '#ff5fd2', 2);
  dot(0, 0, '#ffb627', 6, true);
  if (onFoot) dot(car.position.x, car.position.z, '#fff', 4, true);
  c.restore();
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(65, 57); c.lineTo(70, 71); c.lineTo(60, 71); c.fill();
}

function hud() {
  $('money').textContent = S.money;
  $('cargoBar').style.width = cargoCount() / capacity() * 100 + '%';
  $('cargoTxt').textContent = `Náklad ${cargoCount()}/${capacity()}`;
  $('fuelBar').style.width = S.fuel / tankMax() * 100 + '%';
  $('fuelTxt').textContent = `Palivo ${Math.ceil(S.fuel)}`;
  $('cargoList').textContent = Object.entries(S.cargo).filter(([, n]) => n).map(([k, n]) => `${ORES[k].name} ${n}`).join(' · ');
  $('target').classList.toggle('hidden', !target);
  if (target) {
    $('targetName').textContent = ORES[target.type].name;
    $('targetBar').style.width = Math.max(0, target.hp / target.max) * 100 + '%';
  }
  $('baseBtn').classList.toggle('hidden', !nearBase());
  $('towBtn').classList.toggle('hidden', !(S.fuel <= 0 && !carAtBase()));
}

function step(dt) {
  if (!anyPanel()) {
    const turn = steerInput(dt);
    if (onFoot) walk(dt, turn); else drive(dt, turn);
    mine(dt);
    if (carAtBase() && S.fuel < tankMax()) S.fuel = Math.min(tankMax(), S.fuel + dt * 60);
    for (const o of ores) if (!o.g.visible && (o.respawn -= dt) <= 0) spawn(o);
    for (const k of crystals) {
      if (!k.m.visible && (k.respawn -= dt) <= 0) placeCrystal(k);
      k.m.rotation.y += dt * 2;
    }
    for (const d of debris) if (d.life > 0) {
      d.life -= dt; d.v.y -= 18 * dt;
      d.m.position.addScaledVector(d.v, dt);
      d.m.visible = d.life > 0;
    }
  }
  if (audio) {
    const on = S.opt.sound && !anyPanel() && !document.hidden, now = audio.ctx.currentTime;
    audio.motor.o.frequency.setTargetAtTime(45 + Math.abs(speed) * 7, now, 0.05);
    audio.motor.g.gain.setTargetAtTime(on && !onFoot ? 0.025 : 0, now, 0.05);
    audio.drill.o.frequency.setTargetAtTime(target ? 130 + rnd(-30, 30) : 220, now, 0.02);
    audio.drill.g.gain.setTargetAtTime(on && drilling ? 0.035 : 0, now, 0.03);
  }
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let last = performance.now(), saveClock = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  updateCamera(dt);
  hud();
  drawMap();
  renderer.render(scene, camera);
  if ((saveClock += dt) > 2) { saveClock = 0; save(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => { if (document.hidden) { releaseAll(); save(); audio?.ctx.suspend(); } else audio?.ctx.resume(); });

/* ---------- PWA ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js').catch(() => {});
let installEvent = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; $('installBtn').classList.remove('hidden'); });
$('installBtn').onclick = () => { installEvent?.prompt(); installEvent = null; $('installBtn').classList.add('hidden'); };

window.GAME = { get state() { return S; }, car, driver, ores, crystals, get onFoot() { return onFoot; } };
})();
