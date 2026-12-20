import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createTrongDongStadium } from './trong-dong-stadium.js';
import { createLowRiseZones } from './low-rise-zones.js';
import { createInfrastructure } from './infrastructure.js';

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
scene.environmentIntensity = 0.6;
scene.fog = new THREE.Fog(DAY.fog.clone(), 9000, 30000);

const camera = new THREE.PerspectiveCamera(45, 1, 1, 60000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.495; controls.minDistance = 30; controls.maxDistance = 30000;

// ánh sáng
const hemi = new THREE.HemisphereLight('#dfeeff', '#4a4636', 0.62); scene.add(hemi);   // giảm ánh sáng nền → tăng tương phản khối
const sun = new THREE.DirectionalLight('#fff1d6', 3.4);
// nắng xiên ~35° so với mặt đất, hướng Đông Nam; hộp bóng đổ bám theo điểm nhìn (xem followSun)
const SUN_DIR = new THREE.Vector3(Math.cos(THREE.MathUtils.degToRad(35)) * Math.SQRT1_2, Math.sin(THREE.MathUtils.degToRad(35)), Math.cos(THREE.MathUtils.degToRad(35)) * Math.SQRT1_2);
sun.position.copy(SUN_DIR).multiplyScalar(1500); sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -300, right: 300, top: 300, bottom: -300, near: 10, far: 4000 });
sun.shadow.radius = 2.5;   // r187 đã bỏ PCFSoftShadowMap → dùng PCF + bán kính lọc mềm mép bóng
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
scene.add(sun, sun.target);

// nền
// mặt nền chia lưới mịn và hạ thấp 3 m để không tranh độ sâu với ảnh vệ tinh (log depth)
const GROUND_TINT = new THREE.Color(1, 1, 1);
const groundMat = map => { const m = new THREE.MeshBasicMaterial({ map, toneMapped: false }); m.color = GROUND_TINT; return m; };
const base = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000, 60, 60), groundMat(null));
base.material.color = new THREE.Color('#55634f'); base.userData.day = base.material.color.clone();
base.rotation.x = -Math.PI / 2; base.position.y = -3; scene.add(base);
// lớp nhận bóng đổ của SVĐ trên nền ảnh
const shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.ShadowMaterial({ opacity: 0.45 }));
shadowCatcher.rotation.x = -Math.PI / 2; shadowCatcher.position.y = 0.28; shadowCatcher.receiveShadow = true; scene.add(shadowCatcher);

// ---- nền ảnh vệ tinh ----
function groundPlane(S, W, N, E, mat, y) {
  const [ax, az] = xz(N, W), [bx, bz] = xz(S, E);
  const sw = Math.max(1, Math.ceil((bx - ax) / 400)), sh = Math.max(1, Math.ceil((bz - az) / 400)); // chia lưới cho log depth
  const m = new THREE.Mesh(new THREE.PlaneGeometry(bx - ax, bz - az, sw, sh), mat);
  m.rotation.x = -Math.PI / 2; m.position.set((ax + bx) / 2, y, (az + bz) / 2); m.receiveShadow = true;
  return m;
}
const loader = new THREE.TextureLoader(); loader.setCrossOrigin('anonymous');
// 1) Sentinel-2 L2A ngày 28/11/2026, 10 m/px, đã nắn theo lat/lng – luôn có, không cần mạng ngoài
const s2Tex = loader.load('img/ve-tinh-s2-20261128.jpg'); s2Tex.colorSpace = THREE.SRGBColorSpace; s2Tex.anisotropy = 8;
const s2 = groundPlane(20.7795, 105.7480, 20.9605, 105.9245, groundMat(s2Tex), 0.08);
scene.add(s2);

// 2) ảnh vệ tinh độ phân giải cao dạng tile (tải trực tiếp trong trình duyệt), dày dần về phía SVĐ
const PROVIDERS = {
  esri: { url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`, attr: 'Ảnh chi tiết © Esri, Maxar, Earthstar Geographics' },
  google: { url: (z, x, y) => `https://mt${(x + y) % 4}.google.com/vt/lyrs=s&x=${x}&y=${y}&z=${z}`, attr: 'Ảnh chi tiết © Google' },
};
const LEVELS = [{ z: 14, r: 13000, y: 0.14 }, { z: 16, r: 2600, y: 0.2 }, { z: 17, r: 900, y: 0.24 }];
const tileGroup = new THREE.Group(); scene.add(tileGroup);
let tileGen = 0;
const lon2x = (lon, n) => (lon + 180) / 360 * n, lat2y = (lat, n) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n;
const x2lon = (x, n) => x / n * 360 - 180, y2lat = (y, n) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
function clearTiles() { tileGen++; for (const m of [...tileGroup.children]) { m.material.map?.dispose(); m.material.dispose(); m.geometry.dispose(); tileGroup.remove(m); } }
function loadTiles(key) {
  clearTiles(); const P = PROVIDERS[key]; const gen = tileGen;
  setAttr(key === 'none' ? '' : 'Đang tải ảnh chi tiết…');
  if (!P) return;
  let ok = 0, fail = 0, total = 0;
  const done = () => { if (gen !== tileGen) return; if (ok + fail === total) setAttr(ok ? P.attr : 'Không tải được ảnh chi tiết (bị chặn hoặc mất mạng) – đang dùng Sentinel-2'); };
  for (const L of LEVELS) {
    const n = 2 ** L.z, dLat = L.r / KZ, dLng = L.r / KX;
    const xa = Math.floor(lon2x(LNG0 - dLng, n)), xb = Math.floor(lon2x(LNG0 + dLng, n));
    const ya = Math.floor(lat2y(LAT0 + dLat, n)), yb = Math.floor(lat2y(LAT0 - dLat, n));
    for (let x = xa; x <= xb; x++) for (let y = ya; y <= yb; y++) {
      total++;
      loader.load(P.url(L.z, x, y), tex => {
        if (gen !== tileGen) { tex.dispose(); return; }
        tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
        tileGroup.add(groundPlane(y2lat(y + 1, n), x2lon(x, n), y2lat(y, n), x2lon(x + 1, n), groundMat(tex), L.y));
        ok++; done();
      }, undefined, () => { fail++; done(); });
    }
  }
}
function setAttr(t) { const el = document.getElementById('attr'); if (el) el.textContent = t; }

// 3) mặt bằng sử dụng đất tổng thể (đã nắn theo lat/lng), phủ lên ảnh vệ tinh
const PB = [[20.779881, 105.748634], [20.959929, 105.923872]];
const planTex = loader.load('img/tong-the-overlay.webp');
planTex.colorSpace = THREE.SRGBColorSpace; planTex.anisotropy = 8;
const plan = groundPlane(PB[0][0], PB[0][1], PB[1][0], PB[1][1], Object.assign(groundMat(planTex), { transparent: true, opacity: 0.7, depthWrite: false }), 0.27);
plan.visible = false; scene.add(plan);
// mặt bằng quy hoạch chi tiết 1/500 Khu B (đã nắn theo ảnh vệ tinh)
const kbTex = loader.load('img/khu-b-1-500-overlay.webp'); kbTex.colorSpace = THREE.SRGBColorSpace; kbTex.anisotropy = 8;
const kbPlan = groundPlane(20.785634, 105.786026, 20.914863, 105.883506, Object.assign(groundMat(kbTex), { transparent: true, opacity: 0.85, depthWrite: false }), 0.27);
kbPlan.visible = false; scene.add(kbPlan);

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
  overlay.add(ribbon(pts, 14, ZC[k], 1.5, 0.9));   // đặt trên mọi lớp đường/nhà thấp (≤ 1,0 m) để không đè xuyên mặt đường
  let sx = 0, sz = 0; for (const p of pts) { sx += p[0]; sz += p[1]; }
  const lb = label('Khu ' + k, '#fff', 1.1); lb.position.set(sx / pts.length, 350, sz / pts.length); overlay.add(lb);
}
const RC = { ct01: ['#18d1c4', 40], ql1a: ['#ff2a55', 36], r120: ['#b45cff', 45], ql21b: ['#ff9f1c', 28], ql21c: ['#ffe14d', 28], vensong: ['#7cfc4a', 22], hsr: ['#ffffff', 16] };
for (const [k, [col, w]] of Object.entries(RC)) {
  const r = GEO.roads[k]; if (!r) continue;
  const parts = Array.isArray(r[0][0]) ? r : [r];
  for (const p of parts) overlay.add(ribbon(p.map(([a, b]) => xz(a, b)), Math.max(5, w * 0.22), col, 1.6, 0.75));   // nét chỉ dẫn mảnh, nổi trên mặt đường thật
}

// sân vận động
const stadium = createTrongDongStadium({ radius: 204, height: 80, scale: 1 });
stadium.group.rotation.y = Math.PI / 2;   // trục dọc sân Bắc – Nam (giả định)
scene.add(stadium.group);

const $ = id => document.getElementById(id);
// Các phân khu A, B, C, D: nhà liền kề / biệt thự (createLowRiseZones) + hạ tầng (createInfrastructure)
// B theo bản đồ 1/500, C theo bản đồ 1/2000, A & D theo mặt bằng sử dụng đất tổng thể (thô hơn)
const ZONES = {};
const KB = ZONES;   // tương thích debug cũ
const forZones = f => { for (const z of Object.values(ZONES)) f(z); };
async function buildZone(key) {
  const k = key.toLowerCase();
  const [parcels, infraData] = await Promise.all([fetch(`data/khu-${k}-parcels.json`).then(r => r.json()), fetch(`data/khu-${k}-infra.json`).then(r => r.json())]);
  await new Promise(r => setTimeout(r, 30));
  const civic = infraData.civic || [], civicBig = civic.filter(c => c.area >= 12000), pocket = civic.filter(c => c.area < 12000).map(c => c.polygon);
  const lowRise = createLowRiseZones({ parcels, civic: civicBig, avoidRoads: infraData.roads, exclude: [{ center: [0, 0], radius: 285 }], seed: 2026 + key.charCodeAt(0), debug: new URLSearchParams(location.search).has('debug') });
  await new Promise(r => setTimeout(r, 0));
  const infra = createInfrastructure({ roads: [...infraData.roads, ...lowRise.streets], water: infraData.water, green: [...infraData.green, ...pocket], ground: infraData.ground, trees: [...(infraData.trees || []), ...lowRise.trees],
    plaza: key === 'B' ? { center: [0, 0], rIn: 204, rOut: 265 } : false, seed: 7 + key.charCodeAt(0) });
  lowRise.trees.length = 0;
  lowRise.group.position.y = LIFT; infra.group.position.y = LIFT;
  const z = ZONES[key] = { key, lowRise, infra, group: new THREE.Group() };
  z.group.add(lowRise.group, infra.group); scene.add(z.group);
  const n = $('night').checked; lowRise.setNightMode(n); infra.setNightMode(n);
  for (const [id, f] of Object.entries(KB_TOGGLES)) f($(id).checked);
  z.group.visible = $('zone' + key).checked;
  return z;
}
const LIFT = 0.6;  // nâng lớp hạ tầng/nhà thấp tầng lên trên các lớp ảnh nền (0.08–0.27 m)
function zoneStatus(loading) {
  let lk = 0, bt = 0, cv = 0, rd = 0; forZones(z => { lk += z.lowRise.stats.LK; bt += z.lowRise.stats.BT; cv += z.lowRise.stats.CV; rd += z.infra.roads.length; });
  $('kbSt').textContent = (loading ? `Đang dựng Khu ${loading}… · ` : '') + `Liền kề ${lk.toLocaleString('vi-VN')} lô · Biệt thự ${bt.toLocaleString('vi-VN')} lô · ${cv} công trình công cộng · ${rd.toLocaleString('vi-VN')} tuyến đường`;
}
(async () => {
  const want = new URLSearchParams(location.search).get('zones');   // ?zones=B,C – chỉ dựng một số khu
  const order = ['B', 'C', 'A', 'D'].filter(k => !want || want.toUpperCase().includes(k));
  for (let i = 0; i < order.length; i++) {
    const key = order[i];
    if (i === 0) $('kbSt').textContent = 'Đang dựng Khu B…'; else zoneStatus(key);
    try { await buildZone(key); } catch (e) { console.error(e); $('kbSt').textContent = `Lỗi dựng Khu ${key}: ` + e.message; return; }
    zoneStatus(order[i + 1] || null);
  }
})();
const KB_TOGGLES = {
  kbLK: v => forZones(z => { z.lowRise.setVisible('LK', v); z.lowRise.setVisible('CV', v); }), kbBT: v => forZones(z => z.lowRise.setVisible('BT', v)),
  kbRoads: v => forZones(z => z.infra.setVisible('roads', v)), kbPlaza: v => forZones(z => z.infra.setVisible('plaza', v)), kbGreen: v => forZones(z => z.infra.setVisible('greenery', v)),
  kbLights: v => forZones(z => z.infra.setVisible('lights', v)), kbWater: v => forZones(z => z.infra.setVisible('water', v)), kbPlan: v => kbPlan.visible = v,
};
for (const [id, f] of Object.entries(KB_TOGGLES)) $(id).onchange = e => f(e.target.checked);
for (const key of 'ABCD') $('zone' + key).onchange = e => { if (ZONES[key]) ZONES[key].group.visible = e.target.checked; };
const lbS = label('SVĐ Trống Đồng', '#ffd36b', 1.2); lbS.position.set(0, 160, 0); overlay.add(lbS);

// UI
$('roof').oninput = e => { stadium.setRoofOpen(e.target.value / 100); $('roofV').textContent = e.target.value + '%'; };
$('cut').onchange = e => stadium.setCutaway(e.target.checked);
$('plan').onchange = e => plan.visible = e.target.checked;
$('planOp').oninput = e => plan.material.opacity = e.target.value / 100;
$('s2').onchange = e => s2.visible = e.target.checked;
$('hires').onchange = e => loadTiles(e.target.value);
loadTiles($('hires').value);
$('zones').onchange = e => overlay.visible = e.target.checked;
$('night').onchange = e => {
  const n = e.target.checked; stadium.setNightMode(n); forZones(z => { z.lowRise.setNightMode(n); z.infra.setNightMode(n); });
  scene.background.copy(n ? NIGHT.bg : DAY.bg); scene.fog.color.copy(n ? NIGHT.fog : DAY.fog);
  hemi.intensity = n ? 0.18 : 0.62; GROUND_TINT.setScalar(n ? 0.16 : 1); base.material.color.copy(base.userData.day).multiplyScalar(n ? 0.16 : 1); shadowCatcher.material.opacity = n ? 0.15 : 0.45; scene.environmentIntensity = n ? 0.12 : 0.6; sun.intensity = n ? 0.25 : 3.4; sun.color.set(n ? '#9fb4ff' : '#fff1d6');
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

// hộp bóng đổ của mặt trời bám theo tâm nhìn, cỡ hộp theo khoảng cách camera (gần: bóng sắc nét từng dãy nhà)
let shadowHalf = 0;
function followSun() {
  const t = controls.target, d = camera.position.distanceTo(t), half = Math.min(1800, Math.max(260, d * 0.75));
  sun.target.position.set(t.x, 0, t.z); sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 2000); sun.target.updateMatrixWorld();
  if (Math.abs(half - shadowHalf) > shadowHalf * 0.15) { shadowHalf = half; Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half }); sun.shadow.camera.updateProjectionMatrix(); }
}
const timer = new THREE.Timer();
renderer.setAnimationLoop(() => {
  timer.update(); const dt = Math.min(timer.getDelta(), 0.1);
  if (fly) { let t = (performance.now() - fly.s) / fly.ms; if (t >= 1) { t = 1; } const e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    camera.position.lerpVectors(fly.p0, fly.p1, e); controls.target.lerpVectors(fly.t0, fly.t1, e); if (t === 1) fly = null; }
  controls.update(); followSun(); stadium.update(dt); forZones(z => { if (z.group.visible) { z.infra.update(dt, camera); z.lowRise.update(camera); } }); renderer.render(scene, camera);
});
$('load').remove();
window.sa3d = { scene, camera, renderer, s2, base, plan, tileGroup, stadium, KB };
