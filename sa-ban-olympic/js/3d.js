import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createTrongDongStadium } from './trong-dong-stadium.js';

const GEO = window.GEO;
const [LAT0, LNG0] = GEO.pois.stadium;                  // vị trí SVĐ thật
const KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KZ = 110574;
const xz = (lat, lng) => [(lng - LNG0) * KX, -(lat - LAT0) * KZ]; // Đông = +x, Bắc = −z

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
const DAY = { bg: new THREE.Color('#9cc3e6'), fog: new THREE.Color('#b9d3ea') };
const NIGHT = { bg: new THREE.Color('#070b14'), fog: new THREE.Color('#0a1020') };
scene.background = DAY.bg.clone();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.9;
scene.fog = new THREE.Fog(DAY.fog.clone(), 9000, 30000);

const camera = new THREE.PerspectiveCamera(45, 1, 1, 60000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.495; controls.minDistance = 30; controls.maxDistance = 30000;

// ánh sáng
const hemi = new THREE.HemisphereLight('#dfeeff', '#4a4636', 1.1); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1d6', 2.6);
sun.position.set(-420, 620, 260); sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -300, right: 300, top: 300, bottom: -300, near: 10, far: 2000 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
scene.add(sun, sun.target);

// nền
const base = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), new THREE.MeshStandardMaterial({ color: '#5d6b58', roughness: 1 }));
base.rotation.x = -Math.PI / 2; base.receiveShadow = true; scene.add(base);

// mặt bằng sử dụng đất tổng thể (đã nắn theo lat/lng)
const PB = [[20.779881, 105.748634], [20.959929, 105.923872]];
const [x0, z0] = xz(PB[1][0], PB[0][1]), [x1, z1] = xz(PB[0][0], PB[1][1]);
const planTex = new THREE.TextureLoader().load('img/tong-the-overlay.webp');
planTex.colorSpace = THREE.SRGBColorSpace; planTex.anisotropy = 8;
const plan = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0),
  new THREE.MeshStandardMaterial({ map: planTex, transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
plan.rotation.x = -Math.PI / 2; plan.position.set((x0 + x1) / 2, 0.15, (z0 + z1) / 2); plan.receiveShadow = true;
scene.add(plan);

// ranh giới khu + đường: dải phẳng
function ribbon(pts, w, color, y, opacity = 1) {
  const pos = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    pos.push(p[0] - dz * w / 2, y, p[1] + dx * w / 2, p[0] + dz * w / 2, y, p[1] - dx * w / 2);
    if (i) { const k = 2 * i; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.renderOrder = 1; return m;
}
function label(text, color, size = 1) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 128;
  g.font = 'bold 64px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,.65)'; g.strokeText(text, 256, 64); g.fillStyle = color; g.fillText(text, 256, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, sizeAttenuation: false }));
  s.scale.set(0.16 * size, 0.04 * size, 1); s.renderOrder = 10; return s;
}
const overlay = new THREE.Group(); scene.add(overlay);
const ZC = { A: '#2f6fe4', B: '#e53935', C: '#f2b705', D: '#2ea44f' };
for (const k of 'ABCD') {
  const pts = GEO[k].map(([a, b]) => xz(a, b)); pts.push(pts[0]);
  overlay.add(ribbon(pts, 28, ZC[k], 0.6, 0.95));
  let sx = 0, sz = 0; for (const p of pts) { sx += p[0]; sz += p[1]; }
  const lb = label('Khu ' + k, '#fff', 1.1); lb.position.set(sx / pts.length, 350, sz / pts.length); overlay.add(lb);
}
const RC = { ct01: ['#18d1c4', 40], ql1a: ['#ff2a55', 36], r120: ['#b45cff', 45], ql21b: ['#ff9f1c', 28], ql21c: ['#ffe14d', 28], vensong: ['#7cfc4a', 22], hsr: ['#ffffff', 16] };
for (const [k, [col, w]] of Object.entries(RC)) {
  const r = GEO.roads[k]; if (!r) continue;
  const parts = Array.isArray(r[0][0]) ? r : [r];
  for (const p of parts) overlay.add(ribbon(p.map(([a, b]) => xz(a, b)), w, col, 0.8));
}

// sân vận động
const stadium = createTrongDongStadium({ radius: 204, height: 80, scale: 1 });
stadium.group.rotation.y = Math.PI / 2;   // trục dọc sân Bắc – Nam (giả định)
scene.add(stadium.group);
const lbS = label('SVĐ Trống Đồng', '#ffd36b', 1.2); lbS.position.set(0, 160, 0); overlay.add(lbS);

// UI
const $ = id => document.getElementById(id);
$('roof').oninput = e => { stadium.setRoofOpen(e.target.value / 100); $('roofV').textContent = e.target.value + '%'; };
$('cut').onchange = e => stadium.setCutaway(e.target.checked);
$('plan').onchange = e => plan.visible = e.target.checked;
$('zones').onchange = e => overlay.visible = e.target.checked;
$('night').onchange = e => {
  const n = e.target.checked; stadium.setNightMode(n);
  scene.background.copy(n ? NIGHT.bg : DAY.bg); scene.fog.color.copy(n ? NIGHT.fog : DAY.fog);
  hemi.intensity = n ? 0.18 : 1.1; scene.environmentIntensity = n ? 0.12 : 0.9; sun.intensity = n ? 0.25 : 2.6; sun.color.set(n ? '#9fb4ff' : '#fff1d6');
  renderer.toneMappingExposure = n ? 1.25 : 1.0;
};
$('tog').onclick = () => { $('ui').classList.toggle('min'); $('tog').textContent = $('ui').classList.contains('min') ? '▸' : '▾'; };
let spin = false; $('bSpin').onclick = () => { spin = !spin; controls.autoRotate = spin; controls.autoRotateSpeed = 0.6; };

// bay camera
let fly = null;
function flyTo(pos, target, ms = 1800) { fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: new THREE.Vector3(...pos), t1: new THREE.Vector3(...target), s: performance.now(), ms }; }
$('bClose').onclick = () => flyTo([380, 230, 420], [0, 25, 0]);
$('bAll').onclick = () => flyTo([2500, 13000, 9000], [0, 0, -2500]);

camera.position.set(380, 230, 420); controls.target.set(0, 25, 0);
const qs = new URLSearchParams(location.search);
if (qs.has('roof')) { stadium.setRoofOpen(+qs.get('roof'), true); $('roof').value = +qs.get('roof') * 100; $('roofV').textContent = $('roof').value + '%'; }
if (qs.has('night')) { $('night').checked = true; $('night').onchange({ target: $('night') }); }
if (qs.has('cut')) { $('cut').checked = true; stadium.setCutaway(true); }
if (qs.has('cam')) { const v = qs.get('cam').split(',').map(Number); camera.position.set(v[0], v[1], v[2]); controls.target.set(v[3] ?? 0, v[4] ?? 25, v[5] ?? 0); }

function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

const timer = new THREE.Timer();
renderer.setAnimationLoop(() => {
  timer.update(); const dt = Math.min(timer.getDelta(), 0.1);
  if (fly) { let t = (performance.now() - fly.s) / fly.ms; if (t >= 1) { t = 1; } const e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    camera.position.lerpVectors(fly.p0, fly.p1, e); controls.target.lerpVectors(fly.t0, fly.t1, e); if (t === 1) fly = null; }
  controls.update(); stadium.update(dt); renderer.render(scene, camera);
});
$('load').remove();
