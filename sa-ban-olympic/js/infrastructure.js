/**
 * Hạ tầng Phân khu B: đường, vỉa hè, dải phân cách, quảng trường quanh SVĐ, cây xanh, đèn đường, mặt nước.
 *
 *   import { createInfrastructure } from './infrastructure.js';
 *   const infra = createInfrastructure({ roads, water, green, plaza: { center:[0,0], rIn:204, rOut:265 } });
 *   scene.add(infra.group);  infra.update(delta);  infra.setNightMode(true);  infra.setVisible('lights', false);
 *
 * roads: [{ width, points:[[x,z],...], hasMedian, hasCrosswalk }]  · water / green: [[[x,z],...], ...]
 * Không truyền gì → bố cục mặc định quanh SVĐ (đại lộ 120 m, vành đai quảng trường, lưới đường nội khu).
 *
 * Cao độ phân lớp (m, so với gốc group): cỏ công viên 0.08 · mặt hồ 0.10 (kè đá 0.13) · vỉa hè 0.18 · lòng nhựa 0.24 ·
 * vạch kẻ 0.27 · dải phân cách nổi 0.40 · quảng trường 0.32. Vỉa hè vẽ nguyên bề rộng ở dưới, lòng nhựa liền mạch ở trên,
 * nắp tròn tại đầu tuyến và nút giao → ngã tư khép kín. Mặt nhựa dùng UV theo tọa độ thế giới nên các đoạn chồng nhau
 * trùng khít điểm ảnh. Vạch kẻ chia theo ô 500 m, chỉ hiện khi camera gần (< 1.800 m).
 */
import * as THREE from 'three';

// thứ tự lớp (m, so với mặt ảnh vệ tinh của group): cỏ công viên < nước < kè < vỉa hè < lòng nhựa < vạch < dải phân cách nổi < quảng trường
const Y = { ground: 0.05, grass: 0.08, water: 0.10, bankHi: 0.13, walk: 0.18, guide: 0.21, asphalt: 0.24, mark: 0.27, median: 0.40, plaza: 0.32, glow: 0.25 };
const C = {
  asphalt: '#2F343C', white: '#F0F2F5', yellow: '#E5A91C', curb: '#A6ABB2', walk: '#A8A49B', guideDark: '#8C9096', guideCream: '#DED9CE',
  plaza: '#D2CBC0', bronze: '#9C8464', blueGrey: '#7B828A', grass: '#3A5F35', grass2: '#466E3E', mulch: '#4A3A2B', water: '#1C4E63',
  pole: '#262B33', trunk: '#5A4434', leafA: '#2E5D2F', leafB: '#467D3E', lampBlvd: '#FFF0D4', lampLocal: '#FFC864', uplight: '#FFCC66',
};

const cnv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const mkTex = (c, rep = [1, 1], srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 8; return t; };
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ---------- texture ----------
function asphaltTex() { const [c, g] = cnv(512, 512); g.fillStyle = C.asphalt; g.fillRect(0, 0, 512, 512); const r = rng(1);
  for (let i = 0; i < 30000; i++) { const v = r(); g.fillStyle = `rgba(${v < .5 ? '0,0,0' : '160,165,175'},${.05 + r() * .1})`; g.fillRect(r() * 512, r() * 512, 1 + r() * 1.5, 1 + r() * 1.5); }
  for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, 60 + i * 80 + r() * 20, 512, 14); } // vết lốp mờ
  return mkTex(c); }
function pavingTex(base, joint, w = 2, h = 1) { const [c, g] = cnv(256, 256); g.fillStyle = base; g.fillRect(0, 0, 256, 256); const r = rng(7);
  const bw = 256 / (4 * w / h), bh = 256 / 8;
  for (let y = 0; y < 8; y++) for (let x = -1; x < 4 * w / h + 1; x++) { g.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,255,255'},${r() * .07})`; g.fillRect(x * bw + (y % 2) * bw / 2, y * bh, bw, bh); }
  g.strokeStyle = joint; g.lineWidth = 2;
  for (let y = 0; y <= 8; y++) { g.beginPath(); g.moveTo(0, y * bh); g.lineTo(256, y * bh); g.stroke(); for (let x = -1; x < 4 * w / h + 1; x++) { const X = x * bw + (y % 2) * bw / 2; g.beginPath(); g.moveTo(X, y * bh); g.lineTo(X, y * bh + bh); g.stroke(); } }
  return mkTex(c); }
function grassTex() { const [c, g] = cnv(256, 256); g.fillStyle = C.grass; g.fillRect(0, 0, 256, 256); const r = rng(3);
  for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(70,110,62,${.15 + r() * .3})`; g.beginPath(); g.arc(r() * 256, r() * 256, 6 + r() * 20, 0, 7); g.fill(); }
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < .5 ? '25,55,22' : '110,160,80'},.3)`; g.fillRect(r() * 256, r() * 256, 1, 2); }
  return mkTex(c); }
function groundTex() { const [c, g] = cnv(256, 256); g.fillStyle = '#5E7B4D'; g.fillRect(0, 0, 256, 256); const r = rng(5);   // nền cỏ hoàn thiện trong khu ở
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(${r() < .5 ? '84,112,66' : '104,132,80'},${.2 + r() * .3})`; g.beginPath(); g.arc(r() * 256, r() * 256, 8 + r() * 26, 0, 7); g.fill(); }
  for (let i = 0; i < 7000; i++) { g.fillStyle = `rgba(${r() < .5 ? '40,62,34' : '130,160,96'},.25)`; g.fillRect(r() * 256, r() * 256, 1, 2); }
  return mkTex(c); }
function waterBump() { const [c, g] = cnv(256, 256); g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256); const r = rng(4);
  for (let i = 0; i < 500; i++) { g.strokeStyle = `rgba(${r() < .5 ? '255,255,255' : '0,0,0'},.25)`; g.lineWidth = 1 + r() * 2; g.beginPath(); const x = r() * 256, y = r() * 256; g.moveTo(x, y); g.quadraticCurveTo(x + 10, y - 4, x + 22, y); g.stroke(); }
  return mkTex(c, [1, 1], false); }
function plazaTex(rIn, rOut) { // nhìn từ trên: vòng đồng tâm + nan quạt, phủ [-rOut, rOut]
  const N = 2048, k = N / (2 * rOut), [c, g] = cnv(N, N); g.translate(N / 2, N / 2);
  g.fillStyle = C.plaza; g.beginPath(); g.arc(0, 0, rOut * k, 0, 7); g.fill();
  const r = rng(8);
  for (let i = 0; i < 20000; i++) { const a = r() * 7, d = (rIn + r() * (rOut - rIn)) * k; g.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,255,255'},.05)`; g.fillRect(Math.cos(a) * d, Math.sin(a) * d, 3, 3); }
  g.strokeStyle = 'rgba(90,80,70,.35)'; g.lineWidth = 1.2;
  for (let rr = rIn; rr <= rOut; rr += 3) { g.beginPath(); g.arc(0, 0, rr * k, 0, 7); g.stroke(); }
  for (let i = 0; i < 288; i++) { const a = i / 288 * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * rIn * k, Math.sin(a) * rIn * k); g.lineTo(Math.cos(a) * rOut * k, Math.sin(a) * rOut * k); g.stroke(); }
  for (const [rr, col, w] of [[rIn + 6, C.bronze, 2.2], [rIn + 18, C.blueGrey, 1.4], [rIn + 34, C.bronze, 1.4], [rOut - 4, C.blueGrey, 2.2]]) { g.strokeStyle = col; g.lineWidth = w * k; g.beginPath(); g.arc(0, 0, rr * k, 0, 7); g.stroke(); }
  // dải lát dẫn hướng hướng tâm (xám đậm – kem)
  for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; g.strokeStyle = i % 2 ? C.guideDark : C.guideCream; g.lineWidth = 1.6 * k; g.beginPath(); g.moveTo(Math.cos(a) * (rIn + 6) * k, Math.sin(a) * (rIn + 6) * k); g.lineTo(Math.cos(a) * (rIn + 18) * k, Math.sin(a) * (rIn + 18) * k); g.stroke(); }
  const t = mkTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
function glowTex() { const [c, g] = cnv(128, 128); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,220,150,1)'); gr.addColorStop(.4, 'rgba(255,200,120,.35)'); gr.addColorStop(1, 'rgba(255,190,100,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return mkTex(c); }

// ---------- mặt cắt ngang theo cấp đường (khoảng cách từ tim, m) ----------
function section(w, hasMedian) {
  if (w >= 100) { const half = w / 2; return { median: 19.5, carr: 37, sep: 42, service: 49, walk: half, lanes: 5, guide: true, lamp: 'blvd', lampEvery: 27, treeEvery: 10, median2: true }; }
  if (w >= 30) { const half = w / 2, walkW = w >= 45 ? 7 : 5, med = hasMedian ? (w >= 45 ? 4 : 2) : 0; return { median: med, carr: half - walkW, walk: half, lanes: Math.max(2, Math.round((half - walkW - med) / 3.5)), lamp: 'main', lampEvery: 28, treeEvery: 10 }; }
  if (w >= 17) { const walkW = w >= 20 ? 3.5 : 3; return { median: 0, carr: w / 2 - walkW, walk: w / 2, lanes: 2, lamp: 'local', lampEvery: 30, treeEvery: 11, oneSideLamp: true }; }
  const walkW = w >= 15 ? 3 : 2.5; return { median: 0, carr: w / 2 - walkW, walk: w / 2, lanes: 1, lamp: 'local', lampEvery: 32, treeEvery: 12, oneSideLamp: true };
}

// ============================================================
export function createInfrastructure(options = {}) {
  const seed = options.seed ?? 7;
  const R = rng(seed);
  const plaza = options.plaza === false ? null : { center: [0, 0], rIn: 204, rOut: 265, ...(options.plaza || {}) };
  let roads = options.roads?.length ? options.roads : defaultRoads();
  const water = options.water || (options.roads ? [] : defaultWater());
  const green = options.green || (options.roads ? [] : defaultGreen());
  // làm sạch polyline: bỏ điểm trùng (< 1,5 m) và chỗ gập ngược (> 150° trên đoạn ngắn) – nguyên nhân vỉa hè phình / nhọn tại nút
  const cleanPts = P => { const q = [P[0]];
    for (let i = 1; i < P.length; i++) { const l = q[q.length - 1]; if (Math.hypot(P[i][0] - l[0], P[i][1] - l[1]) < 1.5) { if (i === P.length - 1 && q.length > 1) q[q.length - 1] = P[i]; continue; } q.push(P[i]); }
    for (let i = 1; i < q.length - 1; i++) { const a = q[i - 1], b = q[i], c = q[i + 1], ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1], la = Math.hypot(ux, uz), lb = Math.hypot(vx, vz);
      if ((ux * vx + uz * vz) / (la * lb) < -0.87 && Math.min(la, lb) < 6) { q.splice(i, 1); i = Math.max(0, i - 2); } }
    return q; };
  roads = roads.filter(r => r.points?.length >= 2).map(r => ({ ...r, points: cleanPts(r.points) })).filter(r => r.points.length >= 2).map(r => ({ ...r, sec: section(r.width, r.hasMedian) }));

  const group = new THREE.Group(); group.name = 'Infrastructure';
  const stats = {};
  const marks = [];
  const L = { roads: new THREE.Group(), marks: new THREE.Group(), plaza: new THREE.Group(), greenery: new THREE.Group(), lights: new THREE.Group(), water: new THREE.Group() };
  for (const g of Object.values(L)) group.add(g);
  L.roads.add(L.marks);

  // ----- vật liệu -----
  const asphaltT = asphaltTex();
  const mats = {
    asphalt: new THREE.MeshStandardMaterial({ map: asphaltT, roughness: 0.88, metalness: 0.04 }),
    white: new THREE.MeshStandardMaterial({ color: C.white, roughness: 0.6 }),
    yellow: new THREE.MeshStandardMaterial({ color: C.yellow, roughness: 0.6 }),
    curb: new THREE.MeshStandardMaterial({ color: C.curb, roughness: 0.82, metalness: 0.05 }),
    walk: new THREE.MeshStandardMaterial({ map: pavingTex(C.walk, 'rgba(90,88,84,.45)'), roughness: 0.80, metalness: 0.05 }),
    guide: new THREE.MeshStandardMaterial({ map: pavingTex(C.guideCream, 'rgba(110,112,118,.8)', 1, 1), color: '#e8e4dc', roughness: 0.8 }),
    ground: new THREE.MeshStandardMaterial({ map: groundTex(), roughness: 0.95, metalness: 0 }),
    grass: new THREE.MeshStandardMaterial({ map: grassTex(), roughness: 0.94, metalness: 0 }),
    mulch: new THREE.MeshStandardMaterial({ color: C.mulch, roughness: 0.96 }),
    water: new THREE.MeshStandardMaterial({ color: C.water, metalness: 0.75, roughness: 0.12, transparent: true, opacity: 0.90, bumpMap: waterBump(), bumpScale: 0.6 }),
    bank: new THREE.MeshStandardMaterial({ map: pavingTex('#9a9890', 'rgba(60,60,60,.5)', 1, 1), roughness: 0.85 }),
    plaza: new THREE.MeshStandardMaterial({ map: plaza ? plazaTex(plaza.rIn, plaza.rOut) : null, roughness: 0.78, metalness: 0.05 }),
    pole: new THREE.MeshStandardMaterial({ color: C.pole, metalness: 0.80, roughness: 0.35 }),
    trunk: new THREE.MeshStandardMaterial({ color: C.trunk, roughness: 0.92 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, flatShading: true }),
    lampBlvd: new THREE.MeshStandardMaterial({ color: '#d9d4c8', emissive: C.lampBlvd, emissiveIntensity: 0, roughness: 0.4 }),
    lampLocal: new THREE.MeshStandardMaterial({ color: '#d9d4c8', emissive: C.lampLocal, emissiveIntensity: 0, roughness: 0.4 }),
    uplight: new THREE.MeshStandardMaterial({ color: '#555', emissive: C.uplight, emissiveIntensity: 0, roughness: 0.4 }),
    glow: new THREE.MeshBasicMaterial({ map: glowTex(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
  };
  for (const k of ['walk', 'grass', 'bank', 'guide']) worldUV(mats[k], k === 'grass' ? 1 / 24 : 1 / 4);
  worldUV(mats.asphalt, 1 / 12);

  // ----- chỉ mục không gian: kiểm tra điểm có nằm trong lòng đường của đường khác -----
  const CELL = 40, grid = new Map(), gk = (i, j) => i * 100003 + j;
  roads.forEach((r, ri) => { const hw = r.sec.service || r.sec.carr; for (let k = 0; k < r.points.length - 1; k++) { const [ax, az] = r.points[k], [bx, bz] = r.points[k + 1];
    for (let i = Math.floor((Math.min(ax, bx) - hw) / CELL); i <= Math.floor((Math.max(ax, bx) + hw) / CELL); i++) for (let j = Math.floor((Math.min(az, bz) - hw) / CELL); j <= Math.floor((Math.max(az, bz) + hw) / CELL); j++) { const kk = gk(i, j); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push([ri, ax, az, bx, bz, hw]); } } });
  const inOtherCarriage = (x, z, self, pad = 0) => { const Lst = grid.get(gk(Math.floor(x / CELL), Math.floor(z / CELL))); if (!Lst) return false;
    for (const [ri, ax, az, bx, bz, hw] of Lst) { if (ri === self) continue; const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / l2; t = Math.max(0, Math.min(1, t)); if (Math.hypot(x - ax - t * dx, z - az - t * dz) < hw + pad) return true; } return false; };
  // đường nhánh chỉ đâm vào (ngã ba) không cắt dải phân cách / dải xanh của tuyến chính
  const distRoad = (x, z, r) => { let d = 1e9; for (let k = 0; k < r.points.length - 1; k++) { const [ax, az] = r.points[k], [bx, bz] = r.points[k + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / l2; t = Math.max(0, Math.min(1, t)); d = Math.min(d, Math.hypot(x - ax - t * dx, z - az - t * dz)); } return d; };
  const tee = roads.map(() => new Set());
  { const ends = []; roads.forEach((r, rj) => { ends.push([r.points[0], rj], [r.points[r.points.length - 1], rj]); });
    roads.forEach((r, ri) => { if (!(r.sec.median > 0 || r.sec.sep)) return; const hw = (r.sec.service || r.sec.carr) + 2;
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of r.points) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      for (const [p, rj] of ends) if (rj !== ri && p[0] > x0 - hw && p[0] < x1 + hw && p[1] > z0 - hw && p[1] < z1 + hw && distRoad(p[0], p[1], r) < hw) tee[ri].add(rj); }); }
  const inCrossing = (x, z, self, pad = 0) => { const Lst = grid.get(gk(Math.floor(x / CELL), Math.floor(z / CELL))); if (!Lst) return false;
    for (const [ri, ax, az, bx, bz, hw] of Lst) { if (ri === self || tee[self].has(ri)) continue; const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / l2; t = Math.max(0, Math.min(1, t)); if (Math.hypot(x - ax - t * dx, z - az - t * dz) < hw + pad) return true; } return false; };
  const inPlaza = (x, z, pad = 0) => plaza && Math.hypot(x - plaza.center[0], z - plaza.center[1]) < plaza.rOut + pad;

  // ----- bộ đệm hình học -----
  const buf = {}; const B = k => buf[k] || (buf[k] = { p: [], n: [] });
  const quad = (k, a, b, c, d, nx = 0, ny = 1, nz = 0) => { const q = B(k); for (const v of [a, b, c, a, c, d]) { q.p.push(v[0], v[1], v[2]); q.n.push(nx, ny, nz); } };
  const hquad = (k, a, b, c, d, y) => { // mặt nằm ngang hướng lên (tự đảo chiều quấn)
    const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const P = cr < 0 ? [a, b, c, d] : [a, d, c, b];
    quad(k, ...P.map(v => [v[0], y, v[1]]));
  };
  const vwall = (k, a, b, y0, y1, nx, nz) => { // tường đứng từ a→b, pháp tuyến (nx,nz)
    const cr = -(b[1] - a[1]) * nx + (b[0] - a[0]) * nz;
    if (cr > 0) quad(k, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], nx, 0, nz);
    else quad(k, [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [b[0], y0, b[1]], nx, 0, nz);
  };

  // instance
  const inst = {}; const I = k => inst[k] || (inst[k] = { m: [], c: [], hasC: false, n: 0 });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const addI = (k, x, y, z, sx, sy, sz, ang = 0, color = null) => { Q.setFromAxisAngle(UP, ang); M.compose(V.set(x, y, z), Q, S.set(sx, sy, sz)); const q = I(k); q.n++;
    for (let e = 0; e < 16; e++) q.m.push(M.elements[e]);
    if (color) { q.c.push(color.r, color.g, color.b); q.hasC = true; } else if (k === 'crownA' || k === 'crownB' || k === 'shrub') { leafCol.set(C.leafA); q.c.push(leafCol.r, leafCol.g, leafCol.b); q.hasC = true; } else q.c.push(1, 1, 1); };
  const leafCol = new THREE.Color();
  const tree = (x, z, y0, scale = 1) => {
    const h = (4 + R() * 2.5) * scale, cr = (2.6 + R() * 1.4) * scale;
    addI('trunk', x, y0 + h / 2, z, 0.18 * scale, h, 0.18 * scale);
    addI('crownA', x, y0 + h + cr * 0.2, z, cr, cr * 0.85, cr, R() * 6, leafCol.set(C.leafA).offsetHSL(0, 0, (R() - .5) * .06).clone());
    addI('crownB', x + (R() - .5) * cr * .5, y0 + h + cr * 0.85, z + (R() - .5) * cr * .5, cr * 0.65, cr * 0.6, cr * 0.65, R() * 6, leafCol.set(C.leafB).offsetHSL(0, 0, (R() - .5) * .06).clone());
  };
  const lamp = (x, z, y0, ang, kind, double = false) => {
    const h = kind === 'blvd' ? 12 : kind === 'main' ? 10 : 8;
    addI('pole', x, y0 + h / 2, z, 0.14, h, 0.14);
    for (const s of double ? [1, -1] : [1]) {
      const ax = Math.cos(ang) * 1.2 * s, az = Math.sin(ang) * 1.2 * s;
      addI('arm', x + ax, y0 + h, z + az, 2.4, 0.12, 0.12, -ang);
      addI(kind === 'blvd' ? 'headBlvd' : 'headLocal', x + ax * 1.9, y0 + h - 0.15, z + az * 1.9, 0.8, 0.18, 0.35, -ang);
      addI('glow', x + ax * 1.9, Y.glow + 0.002 * (I('glow').n % 7), z + az * 1.9, h * 1.6, 1, h * 1.6);
    }
  };

  // ----- dựng từng tuyến đường -----
  const STEP = 6, MCELL = 500;
  const tri = (k, a, b, c, y) => { const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); const q = B(k);
    for (const v of cr < 0 ? [a, b, c] : [a, c, b]) { q.p.push(v[0], y, v[1]); q.n.push(0, 1, 0); } };
  const disc = (k, cx, cz, r, y) => { const n = Math.max(12, Math.min(40, Math.round(r * 1.2))); for (let i = 0; i < n; i++) { const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
    tri(k, [cx, cz], [cx + Math.cos(a0) * r, cz + Math.sin(a0) * r], [cx + Math.cos(a1) * r, cz + Math.sin(a1) * r], y); } };
  const mk = (k, x, z) => k + '|' + Math.floor(x / MCELL) + ',' + Math.floor(z / MCELL);   // vạch kẻ: bộ đệm theo ô 500 m (LOD)
  // nắp nút: đầu mỗi tuyến + giao điểm giữa các tuyến
  const caps = [];
  roads.forEach((r, ri) => { const s = r.sec; for (const p of [r.points[0], r.points[r.points.length - 1]]) {
    let rc = s.service || s.carr, rw = s.walk;
    // đầu tuyến cắm vào lòng tuyến khác (ngã ba): nắp tròn không được lòi ra phía bên kia tuyến đó
    const Lst = grid.get(gk(Math.floor(p[0] / CELL), Math.floor(p[1] / CELL))) || [];
    for (const [rj, ax, az, bx, bz, hw] of Lst) { if (rj === ri) continue; const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; let t = ((p[0] - ax) * dx + (p[1] - az) * dz) / l2; t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(p[0] - ax - t * dx, p[1] - az - t * dz); if (d >= hw) continue;
      const q = p === r.points[0] ? r.points[1] : r.points[r.points.length - 2], ex = p[0] - q[0], ez = p[1] - q[1];
      if (Math.abs(ex * dx + ez * dz) / (Math.hypot(ex, ez) * Math.sqrt(l2) || 1) > 0.8) continue;                     // gần song song: không phải ngã ba
      rc = Math.min(rc, hw - d); rw = Math.min(rw, roads[rj].sec.walk - d); }
    caps.push([p[0], p[1], Math.max(0, rc), rw]); } });
  { const SG = new Map(), key = (i, j) => i * 100003 + j, C2 = 200;
    roads.forEach((r, ri) => { for (let k = 0; k < r.points.length - 1; k++) { const [ax, az] = r.points[k], [bx, bz] = r.points[k + 1];
      for (let i = Math.floor(Math.min(ax, bx) / C2); i <= Math.floor(Math.max(ax, bx) / C2); i++) for (let j = Math.floor(Math.min(az, bz) / C2); j <= Math.floor(Math.max(az, bz) / C2); j++) { const kk = key(i, j); if (!SG.has(kk)) SG.set(kk, []); SG.get(kk).push([ri, ax, az, bx, bz]); } } });
    const seen = new Set();
    for (const [cell, L] of SG) for (let u = 0; u < L.length; u++) for (let v = u + 1; v < L.length; v++) {
      const [ra, ax, az, bx, bz] = L[u], [rb, cx, cz, dx, dz] = L[v]; if (ra === rb) continue;
      const ex = bx - ax, ez = bz - az, fx = dx - cx, fz = dz - cz, den = ex * fz - ez * fx; if (Math.abs(den) < 1e-6) continue;
      const t = ((cx - ax) * fz - (cz - az) * fx) / den, w = ((cx - ax) * ez - (cz - az) * ex) / den; if (t < 0 || t > 1 || w < 0 || w > 1) continue;
      const x = ax + ex * t, z = az + ez * t; if (Math.floor(x / C2) * 100003 + Math.floor(z / C2) !== cell) continue;
      const id = Math.round(x) + ',' + Math.round(z); if (seen.has(id)) continue; seen.add(id);
      const sa = roads[ra].sec, sb = roads[rb].sec; caps.push([x, z, Math.min(sa.service || sa.carr, sb.service || sb.carr), Math.min(sa.walk, sb.walk)]);
    } }
  for (const [x, z, rc, rw] of caps) { if (rw <= 0.5 || inPlaza(x, z, rw)) continue; disc('walk', x, z, rw, Y.walk); if (rc > 0.5) disc('asphalt', x, z, rc, Y.asphalt); }
  // bo cong góc nút giao: lòng đường (bó vỉa bán kính R) + mép ngoài vỉa hè (đồng tâm)
  const roadLen = roads.map(r => { let L = 0; for (let k = 0; k < r.points.length - 1; k++) L += Math.hypot(r.points[k + 1][0] - r.points[k][0], r.points[k + 1][1] - r.points[k][1]); return L; });
  const fillet = (k, P, da, db, R, y) => {   // vùng giữa 2 mép thẳng gặp nhau tại P và cung tròn tiếp xúc bán kính R
    const cosφ = da[0] * db[0] + da[1] * db[1], φ = Math.acos(Math.max(-1, Math.min(1, cosφ)));
    if (φ < 0.12 || φ > 2.8 || R <= 0.3) return;
    const td = R / Math.tan(φ / 2), Ta = [P[0] + da[0] * td, P[1] + da[1] * td], Tb = [P[0] + db[0] * td, P[1] + db[1] * td];
    let bx = da[0] + db[0], bz = da[1] + db[1]; const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
    const hc = R / Math.sin(φ / 2), C = [P[0] + bx * hc, P[1] + bz * hc];
    const a0 = Math.atan2(Ta[1] - C[1], Ta[0] - C[0]); let a1 = Math.atan2(Tb[1] - C[1], Tb[0] - C[0]); let da1 = a1 - a0; while (da1 > Math.PI) da1 -= 2 * Math.PI; while (da1 < -Math.PI) da1 += 2 * Math.PI;
    const nseg = Math.max(4, Math.round(Math.abs(da1) * R / 1.5)); let prev = Ta;
    for (let i = 1; i <= nseg; i++) { const a = a0 + da1 * i / nseg, q = i === nseg ? Tb : [C[0] + Math.cos(a) * R, C[1] + Math.sin(a) * R]; tri(k, P, prev, q, y); prev = q; }
  };
  { const seenJ = new Set(); let nF = 0;
    for (const [x, z] of caps) {
      const jk = Math.round(x / 4) + ',' + Math.round(z / 4); if (seenJ.has(jk) || inPlaza(x, z, 30)) continue; seenJ.add(jk);
      const Lst = grid.get(gk(Math.floor(x / CELL), Math.floor(z / CELL))); if (!Lst) continue;
      const best = new Map();
      for (const e of Lst) { const [ri, ax, az, bx, bz, hw] = e, dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / l2; t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(x - ax - t * dx, z - az - t * dz); if (d > hw + 2) continue; const b = best.get(ri); if (!b || d < b.d) best.set(ri, { d, ax, az, bx, bz, t }); }
      if (best.size < 2) continue;
      const arms = [];
      for (const [ri, b] of best) { const r = roads[ri], sec = r.sec, c = sec.service || sec.carr, w = sec.walk;
        const l = Math.hypot(b.bx - b.ax, b.bz - b.az) || 1, ux = (b.bx - b.ax) / l, uz = (b.bz - b.az) / l, O = [b.ax + ux * l * b.t, b.az + uz * l * b.t];
        // vị trí dọc tuyến
        let sAlong = 0; for (let k2 = 0; k2 < r.points.length - 1; k2++) { const [px, pz] = r.points[k2], [qx, qz] = r.points[k2 + 1]; if (px === b.ax && pz === b.az && qx === b.bx && qz === b.bz) { sAlong += l * b.t; break; } sAlong += Math.hypot(qx - px, qz - pz); }
        const Lr = roadLen[ri], R0 = sec.guide ? 15 : (r.width >= 30 ? 12 : 8);
        if (Lr - sAlong > 3) arms.push({ d: [ux, uz], O, c, w, len: Lr - sAlong, R0 });
        if (sAlong > 3) arms.push({ d: [-ux, -uz], O, c, w, len: sAlong, R0 });
      }
      if (arms.length < 2) continue;
      arms.sort((p, q) => Math.atan2(p.d[1], p.d[0]) - Math.atan2(q.d[1], q.d[0]));
      for (let i = 0; i < arms.length; i++) {
        const A = arms[i], Bm = arms[(i + 1) % arms.length];
        const cr = A.d[0] * Bm.d[1] - A.d[1] * Bm.d[0], dot = A.d[0] * Bm.d[0] + A.d[1] * Bm.d[1];
        if (cr <= 0.05 || dot < -0.95) continue;                         // góc giữa 2 nhánh liền kề phải < 180°
        const nA = [-A.d[1], A.d[0]], nB = [Bm.d[1], -Bm.d[0]];              // pháp tuyến hướng vào góc phố
        const edge = (o) => { const pa = [A.O[0] + nA[0] * o.a, A.O[1] + nA[1] * o.a], pb = [Bm.O[0] + nB[0] * o.b, Bm.O[1] + nB[1] * o.b];
          const den = A.d[0] * Bm.d[1] - A.d[1] * Bm.d[0]; const t = ((pb[0] - pa[0]) * Bm.d[1] - (pb[1] - pa[1]) * Bm.d[0]) / den; return [pa[0] + A.d[0] * t, pa[1] + A.d[1] * t]; };
        const Pc = edge({ a: A.c, b: Bm.c }), Pw = edge({ a: A.w, b: Bm.w });
        const φ = Math.acos(Math.max(-1, Math.min(1, dot))), sh = Math.sin(φ / 2), tn = Math.tan(φ / 2);
        if (φ < 0.12) continue;                                          // 2 tuyến gần như song song chập nhau
        if (inPlaza(Pc[0], Pc[1], 4)) continue;
        // tuyến lệch (đỉnh góc mép đường nằm xa bất thường so với nút) → bỏ; góc nhọn thì đỉnh xa tự nhiên ~ bề rộng / sin(φ/2)
        const dPc = Math.hypot(Pc[0] - x, Pc[1] - z), dPw = Math.hypot(Pw[0] - x, Pw[1] - z);
        if (dPc > 1.3 * Math.max(A.c, Bm.c) / sh + 6 || dPw > 1.3 * Math.max(A.w, Bm.w) / sh + 6 || dPw > 160) continue;
        // chiều dài khả dụng của mỗi nhánh tính từ đỉnh góc (không để cung vượt quá đầu tuyến)
        const room = P => Math.min(A.len - ((P[0] - A.O[0]) * A.d[0] + (P[1] - A.O[1]) * A.d[1]), Bm.len - ((P[0] - Bm.O[0]) * Bm.d[0] + (P[1] - Bm.O[1]) * Bm.d[1]));
        const sw = Math.min(A.w - A.c, Bm.w - Bm.c), acute = φ < 1.0;
        const tdC = Math.min(acute ? 0.85 * room(Pc) : Infinity, Math.min(A.len, Bm.len) * (acute ? 0.85 : 0.45)), tdW = acute ? 0.85 * room(Pw) : tdC;
        if (tdC <= 0.5 || tdW <= 0.5) continue;
        let R = Math.min(A.R0, Bm.R0);
        if (acute) R = Math.max(Math.min(R, 4), sw + 1.2);                  // mũi đảo nhọn: bo tròn mũi vỉa hè (bán kính ≥ ~1,2 m)
        R = Math.min(R, tdC * tn);
        fillet('asphalt', Pc, A.d, Bm.d, R, Y.asphalt + 0.002);
        const Rw = Math.max(acute ? 0.8 : 2.5, R - sw);
        fillet('walk', Pw, A.d, Bm.d, Math.min(Rw, tdW * tn), Y.walk);
        nF++;
      }
    }
    stats.fillets = nF;
  }

  roads.forEach((r, ri) => {
    const s = r.sec, pts = densify(r.points, STEP);
    const n = pts.length; if (n < 2) return;
    const nor = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l, dx / l, dz / l]; });
    const off = (i, o) => [pts[i][0] + nor[i][0] * o, pts[i][1] + nor[i][1] * o];
    const strip = (k, o0, o1, y, trim = true) => {
      for (let i = 0; i < n - 1; i++) {
        const mid = off(i, (o0 + o1) / 2), mid2 = off(i + 1, (o0 + o1) / 2), mx = (mid[0] + mid2[0]) / 2, mz = (mid[1] + mid2[1]) / 2;
        if (trim && (inCrossing(mx, mz, ri, 0.5) || inPlaza(mx, mz))) continue;
        if (!trim && inPlaza(mx, mz, -2)) continue;
        hquad(k, off(i, o0), off(i, o1), off(i + 1, o1), off(i + 1, o0), y);
      }
    };
    const carr = s.service ? s.service : s.carr;
    // 1) vỉa hè nguyên bề rộng ở dưới (không cắt – lòng nhựa đường khác phủ lên ở nút giao)
    strip('walk', -s.walk, s.walk, Y.walk, false);
    if (s.guide) for (const sg of [-1, 1]) { const g0 = sg * (carr + 3.5), g1 = sg * (carr + 5); strip('guide', Math.min(g0, g1), Math.max(g0, g1), Y.guide); }
    // 2) lòng nhựa liền mạch ở trên
    strip('asphalt', -carr, carr, Y.asphalt, false);
    // 3) dải phân cách nổi (cắt tại nút giao) + bó vỉa đứng
    const island = (o0, o1) => { strip('grass', o0 + 0.25, o1 - 0.25, Y.median); strip('curbTop', o0, o0 + 0.25, Y.median); strip('curbTop', o1 - 0.25, o1, Y.median); sideCurb(o0, Y.median, 1); sideCurb(o1, Y.median, -1); };
    if (s.median > 0) island(-s.median, s.median);
    if (s.sep) for (const sg of [-1, 1]) { const a = sg * s.carr, b = sg * s.sep; island(Math.min(a, b), Math.max(a, b)); }
    function sideCurb(o, y, side) { for (let i = 0; i < n - 1; i++) { const a = off(i, o), d = off(i + 1, o), mx = (a[0] + d[0]) / 2, mz = (a[1] + d[1]) / 2; if (inCrossing(mx, mz, ri, 0.5) || inPlaza(mx, mz)) continue; vwall('curb', a, d, Y.asphalt, y, -nor[i][0] * side, -nor[i][1] * side); } }

    // 4) vạch kẻ (y = 0.27) – theo ô 500 m để tắt khi nhìn xa
    const mark = (k, o, w, dash, gap) => { let acc = 0;
      for (let i = 0; i < n - 1; i++) { acc += STEP; const on = dash === 0 || (acc % (dash + gap)) < dash; if (!on) continue;
        const mid = off(i, o), mx = mid[0], mz = mid[1]; if (inOtherCarriage(mx, mz, ri, 3) || inPlaza(mx, mz)) continue;
        const a = off(i, o - w / 2), b = off(i, o + w / 2), len = dash ? Math.min(1, dash / STEP) : 1;
        const c = [b[0] + (off(i + 1, o + w / 2)[0] - b[0]) * len, b[1] + (off(i + 1, o + w / 2)[1] - b[1]) * len], d = [a[0] + (off(i + 1, o - w / 2)[0] - a[0]) * len, a[1] + (off(i + 1, o - w / 2)[1] - a[1]) * len];
        hquad(mk(k, mx, mz), a, b, c, d, Y.mark); } };
    const laneW = (s.carr - s.median) / s.lanes;
    if (s.median === 0) { mark('yellow', -0.12, 0.12, 0, 0); mark('yellow', 0.12, 0.12, 0, 0); }
    for (const sg of [-1, 1]) for (let l = 1; l < s.lanes; l++) mark('white', sg * (s.median + l * laneW), 0.15, 3, 6);
    // vạch đi bộ qua đường ở hai đầu tuyến
    if (r.hasCrosswalk) for (const end of [0, n - 1]) {
      const i = end, dir = end === 0 ? 1 : -1; const base = [pts[i][0] + nor[i][2] * dir * (s.walk + 1), pts[i][1] + nor[i][3] * dir * (s.walk + 1)];
      for (let o = -carr + 0.5; o < carr - 0.5; o += 1.0) {
        const p0 = [base[0] + nor[i][0] * o, base[1] + nor[i][1] * o], p1 = [p0[0] + nor[i][0] * 0.5, p0[1] + nor[i][1] * 0.5];
        const q0 = [p0[0] + nor[i][2] * dir * 4, p0[1] + nor[i][3] * dir * 4], q1 = [p1[0] + nor[i][2] * dir * 4, p1[1] + nor[i][3] * dir * 4];
        if (!inPlaza(p0[0], p0[1]) && !inOtherCarriage(q0[0], q0[1], ri, 0)) hquad(mk('white', p0[0], p0[1]), p0, p1, q1, q0, Y.mark);
      }
    }
    // 5) cây bóng mát & đèn đường
    let acc = R() * 10;
    for (let i = 0; i < n; i++) {
      acc += STEP;
      const treeOff = carr + 1.6, lampOff = carr + 0.8;
      if (acc % s.treeEvery < STEP) for (const sg of [-1, 1]) { const p = off(i, sg * treeOff); if (!inOtherCarriage(p[0], p[1], ri, 6) && !inPlaza(p[0], p[1], 4)) tree(p[0], p[1], Y.walk, s.walk - carr > 4 ? 1.15 : 0.85); }
      if (s.median >= 3 && acc % 12 < STEP) { const p = off(i, 0); if (!inCrossing(p[0], p[1], ri, 6) && !inPlaza(p[0], p[1], 4)) tree(p[0], p[1], Y.median, s.median2 ? 1.3 : 0.9); }
      if (s.sep && acc % 10 < STEP) for (const sg of [-1, 1]) { const p = off(i, sg * (s.carr + s.sep) / 2); if (!inCrossing(p[0], p[1], ri, 6) && !inPlaza(p[0], p[1], 4)) tree(p[0], p[1], Y.median, 1.1); }   // hàng cây dải xanh đại lộ
      if (acc % s.lampEvery < STEP) {
        const ang = Math.atan2(nor[i][1], nor[i][0]);
        if (s.median2) { const p = off(i, 0); if (!inOtherCarriage(p[0], p[1], ri, 3) && !inPlaza(p[0], p[1], 4)) lamp(p[0], p[1], Y.median, ang, 'blvd', true); }
        for (const sg of s.oneSideLamp ? [i % 2 ? 1 : -1] : [-1, 1]) { const p = off(i, sg * lampOff); if (!inOtherCarriage(p[0], p[1], ri, 3) && !inPlaza(p[0], p[1], 4)) lamp(p[0], p[1], Y.walk, ang + (sg < 0 ? 0 : Math.PI), s.lamp); }
      }
    }
  });

  // ----- quảng trường đồng tâm quanh SVĐ -----
  if (plaza) {
    const [cx, cz] = plaza.center, { rIn, rOut } = plaza;
    const ring = new THREE.RingGeometry(rIn, rOut, 192, 4); ring.rotateX(-Math.PI / 2);
    { const p = ring.attributes.position, uv = ring.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + rOut) / (2 * rOut), 1 - (p.getZ(i) + rOut) / (2 * rOut)); }
    const pm = new THREE.Mesh(ring, mats.plaza); pm.position.set(cx, Y.plaza, cz); pm.receiveShadow = true; L.plaza.add(pm);
    // gờ bậc ngoài (chuyển tiếp xuống mặt đường)
    for (let i = 0; i < 192; i++) { const a0 = i / 192 * Math.PI * 2, a1 = (i + 1) / 192 * Math.PI * 2; vwall('plazaEdge', [cx + Math.cos(a0) * rOut, cz + Math.sin(a0) * rOut], [cx + Math.cos(a1) * rOut, cz + Math.sin(a1) * rOut], Y.asphalt - 0.04, Y.plaza, Math.cos((a0 + a1) / 2), Math.sin((a0 + a1) / 2)); }
    const gateA = plaza.gateAngle ?? 0; const isGate = a => [0, 1, 2, 3].some(k => Math.abs(Math.atan2(Math.sin(a - gateA - k * Math.PI / 2), Math.cos(a - gateA - k * Math.PI / 2))) < 0.11);
    // bồn hoa + cây xanh vòng ngoài, chừa 4 cửa A–D
    for (let i = 0; i < 96; i++) { const a = i / 96 * Math.PI * 2; if (isGate(a)) continue;
      const rb = rIn + 42; addI('bed', cx + Math.cos(a) * rb, Y.plaza + 0.25, cz + Math.sin(a) * rb, 9, 0.5, 3.2, -a + Math.PI / 2);
      addI('shrub', cx + Math.cos(a) * rb, Y.plaza + 0.75, cz + Math.sin(a) * rb, 8, 0.6, 2.4, -a + Math.PI / 2, leafCol.set(C.leafB).clone());
      if (i % 2 === 0) tree(cx + Math.cos(a) * (rOut - 9), cz + Math.sin(a) * (rOut - 9), Y.plaza, 1.1); }
    // bậc thềm dẫn vào 4 cửa khán đài
    for (let k = 0; k < 4; k++) { const a = gateA + k * Math.PI / 2;
      for (let s = 0; s < 4; s++) addI('step', cx + Math.cos(a) * (rIn + 3 + s * 1.2), Y.plaza + 0.15 * (4 - s) / 2, cz + Math.sin(a) * (rIn + 3 + s * 1.2), 1.2, 0.15 * (4 - s), 36 - s * 2, -a);
    }
    // đèn hắt thấp dọc vành quảng trường
    for (let i = 0; i < 240; i++) { const a = i / 240 * Math.PI * 2; addI('uplight', cx + Math.cos(a) * (rOut - 1.2), Y.plaza + 0.3, cz + Math.sin(a) * (rOut - 1.2), 0.25, 0.6, 0.25); }
  }

  const inWater = (x, z) => water.some(W => pip(x, z, W));
  // ----- nền hoàn thiện khu ở (phủ kín đất trống giữa lô và đường bao) -----
  for (const g of options.ground || []) {
    const P = smoothPoly(g.outer, 1); if (P.length < 3) continue;
    const shp = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z)));
    for (const h of g.holes || []) { const H = smoothPoly(h, 1); if (H.length >= 3) shp.holes.push(new THREE.Path(H.map(([x, z]) => new THREE.Vector2(x, -z)))); }
    const geo = new THREE.ShapeGeometry(shp); geo.rotateX(-Math.PI / 2);
    { const p = geo.attributes.position, uv = []; for (let i = 0; i < p.count; i++) uv.push(p.getX(i) / 24, p.getZ(i) / 24); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
    const m = new THREE.Mesh(geo, mats.ground); m.position.y = Y.ground; m.receiveShadow = true; L.greenery.add(m);
  }
  // cây xanh lấp khoảng trống trong ô phố (danh sách từ createLowRiseZones)
  for (const [x, z, s] of options.trees || []) if (!inWater(x, z) && !inPlaza(x, z, 4) && !inOtherCarriage(x, z, -1, 3)) tree(x, z, Y.ground, s || 0.9 + R() * 0.4);
  // ----- cây xanh công viên (biên làm mượt Chaikin 2 lượt) -----
  for (const P0 of green) {
    const P = smoothPoly(P0); if (P.length < 3) continue;
    const shp = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z))); const geo = new THREE.ShapeGeometry(shp); geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, mats.grass); m.position.y = Y.grass; m.receiveShadow = true; L.greenery.add(m);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const big = Math.abs(area2(P)) / 2 > 10000, stp = big ? 11 : 14, pr = big ? 0.78 : 0.6;   // ô công viên lớn: tán cây dày hơn
    for (let x = x0; x < x1; x += stp) for (let z = z0; z < z1; z += stp) { const px = x + R() * stp * 0.8, pz = z + R() * stp * 0.8; if (R() < pr && pip(px, pz, P) && !inWater(px, pz) && !inPlaza(px, pz, 4) && !inOtherCarriage(px, pz, -1, 4)) tree(px, pz, Y.grass, 0.9 + R() * 0.6); }
  }
  // ----- mặt hồ + viền kè đá (biên làm mượt) -----
  for (const P0 of water) {
    const P = smoothPoly(P0); if (P.length < 3) continue;
    const shp = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z))); const geo = new THREE.ShapeGeometry(shp); geo.rotateX(-Math.PI / 2);
    { const p = geo.attributes.position, uv = []; for (let i = 0; i < p.count; i++) uv.push(p.getX(i) / 40, p.getZ(i) / 40); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
    const m = new THREE.Mesh(geo, mats.water); m.position.y = Y.water; m.receiveShadow = true; L.water.add(m);
    const ccw = area2(P) > 0;
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; const nx = (ccw ? dz : -dz) / l, nz = (ccw ? -dx : dx) / l; // hướng ra ngoài hồ
      const a2 = [a[0] + nx * 1.8, a[1] + nz * 1.8], b2 = [b[0] + nx * 1.8, b[1] + nz * 1.8];
      hquad('bankTop', a, b, b2, a2, Y.bankHi);                                    // gờ kè đá rộng 1,8 m
      vwall('bank', a, b, Y.water - 0.02, Y.bankHi, -nx, -nz); }                   // mặt kè nhìn vào lòng hồ
  }

  // ----- tạo mesh -----
  const meshOf = (k, mat, layer, cast = false) => { const q = buf[k]; if (!q || !q.p.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3)); g.computeBoundingSphere(); g.computeBoundingBox(); freeOnUpload(g.attributes.position, g.attributes.normal);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = cast; layer.add(m); return m; };
  meshOf('asphalt', mats.asphalt, L.roads);
  // vạch kẻ theo ô 500 m → bật/tắt theo khoảng cách camera
  for (const k of Object.keys(buf)) { const [kind, cell] = k.split('|'); if (!cell) continue;
    const m = meshOf(k, mats[kind], L.marks); if (!m) continue; const [i, j] = cell.split(',').map(Number); m.userData.c = [(i + .5) * MCELL, (j + .5) * MCELL]; m.receiveShadow = true; marks.push(m); }
  meshOf('curb', mats.curb, L.roads); meshOf('curbTop', mats.curb, L.roads); meshOf('walk', mats.walk, L.roads); meshOf('guide', mats.guide, L.roads);
  meshOf('grass', mats.grass, L.greenery); meshOf('plazaEdge', mats.curb, L.plaza); meshOf('bank', mats.bank, L.water); meshOf('bankTop', mats.bank, L.water);
  const geos = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(1, 1, 1, 6), ico: new THREE.IcosahedronGeometry(0.5, 1), disc: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2) };
  const IM = { trunk: ['cyl', 'trunk', L.greenery, true], crownA: ['ico', 'leaf', L.greenery, true], crownB: ['ico', 'leaf', L.greenery, true],
    pole: ['cyl', 'pole', L.lights, true], arm: ['box', 'pole', L.lights, true], headBlvd: ['box', 'lampBlvd', L.lights, false], headLocal: ['box', 'lampLocal', L.lights, false], glow: ['disc', 'glow', L.lights, false],
    bed: ['box', 'mulch', L.plaza, false], shrub: ['box', 'leaf', L.plaza, true], step: ['box', 'curb', L.plaza, true], uplight: ['cyl', 'uplight', L.plaza, false] };
  for (const [k, q] of Object.entries(inst)) {
    const [gk2, mk, layer, cast] = IM[k]; const im = new THREE.InstancedMesh(geos[gk2], mats[mk], q.n);
    im.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(q.m), 16);
    if (q.hasC) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(q.c), 3);
    im.castShadow = cast; im.receiveShadow = k !== 'glow'; if (k === 'glow') im.renderOrder = 3;
    im.computeBoundingSphere(); freeOnUpload(im.instanceMatrix, im.instanceColor); layer.add(im);
  }
  // giải phóng bộ đệm tạm (closure trả về giữ cả scope này)
  for (const k in buf) delete buf[k]; for (const k in inst) delete inst[k]; grid.clear();

  let t = 0;
  return {
    group, roads, stats,
    setNightMode(isNight) {
      mats.lampBlvd.emissiveIntensity = isNight ? 2.2 : 0; mats.lampLocal.emissiveIntensity = isNight ? 2.0 : 0;
      mats.uplight.emissiveIntensity = isNight ? 2.0 : 0; mats.glow.opacity = isNight ? 0.55 : 0;
    },
    setVisible(layer, v) { if (L[layer]) L[layer].visible = !!v; },
    /** delta: giây · camera (tùy chọn): vạch kẻ chỉ hiện ở các ô cách camera < markDistance (mặc định 1.800 m) */
    update(delta = 0.016, camera = null, markDistance = 1800) { t += delta; const b = mats.water.bumpMap; b.offset.set(t * 0.012, t * 0.007);
      if (camera) { const e = group.matrixWorld.elements, cp = camera.position, d2 = markDistance * markDistance;
        for (const m of marks) { const x = m.userData.c[0] + e[12], z = m.userData.c[1] + e[14], dy = cp.y - e[13], dx = Math.max(0, Math.abs(cp.x - x) - MCELL / 2), dz = Math.max(0, Math.abs(cp.z - z) - MCELL / 2);
          m.visible = dx * dx + dz * dz + dy * dy < d2; } } },
    dispose() { group.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.geometry) o.geometry.dispose(); }); for (const g of Object.values(geos)) g.dispose(); for (const m of Object.values(mats)) { m.map?.dispose(); m.bumpMap?.dispose(); m.dispose(); } },
  };

  // ----- tiện ích -----
  function freeOnUpload(...attrs) { for (const a of attrs) if (a) a.onUpload(function () { this.array = null; }); }   // mảng CPU không cần sau khi đã nạp lên GPU
  function smoothPoly(P0, passes = 2) {   // bỏ điểm trùng/gần trùng rồi Chaikin (đa giác kín)
    let P = []; for (const p of P0) { const q = P[P.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.8) P.push(p); }
    if (P.length > 2 && Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 0.8) P.pop();
    for (let k = 0; k < passes && P.length >= 3; k++) { const Q = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length];
      Q.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } P = Q; }
    return P;
  }
  function densify(P, step) { const out = [P[0]]; for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i]; const l = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.round(l / step)); for (let j = 1; j <= k; j++) out.push([ax + (bx - ax) * j / k, az + (bz - az) * j / k]); } return out; }
  function pip(x, z, P) { let ins = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) ins = !ins; } return ins; }
  function area2(P) { let a = 0; for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length; a += P[i][0] * P[j][1] - P[j][0] * P[i][1]; } return a; }
  function worldUV(mat, k) { mat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = (modelMatrix * vec4(position, 1.0)).xz * ${k.toFixed(5)};\n#endif\n#ifdef USE_BUMPMAP\n vBumpMapUv = (modelMatrix * vec4(position, 1.0)).xz * ${k.toFixed(5)};\n#endif`); }; }
  function defaultRoads() { // bố cục mặc định quanh SVĐ
    const out = [{ width: 120, points: [[-1600, 520], [1600, -520]], hasMedian: true }];
    out.push({ width: 30, points: circle(300, 48), hasMedian: true });
    for (const z of [-700, -560, 560, 700]) out.push({ width: 21, points: [[-900, z], [900, z]], hasCrosswalk: true });
    for (let x = -750; x <= 750; x += 150) for (const s of [-1, 1]) out.push({ width: 15, points: [[x, s * 360], [x, s * 760]], hasCrosswalk: true });
    return out;
  }
  function circle(r, n) { const p = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; p.push([Math.cos(a) * r, Math.sin(a) * r]); } return p; }
  function defaultWater() { return [[[420, -120], [620, -140], [640, 120], [430, 140]]]; }
  function defaultGreen() { return [[[380, -200], [700, -220], [720, 200], [380, 220]]]; }
}

/* ---- Ví dụ ghép cả 3 module vào một scene ----
import { createTrongDongStadium } from './trong-dong-stadium.js';
import { createLowRiseZones } from './low-rise-zones.js';
import { createInfrastructure } from './infrastructure.js';
const stadium = createTrongDongStadium();
const lowRise = createLowRiseZones({ parcels });                                     // hoặc createLowRiseZones() – bố cục mặc định
const infra = createInfrastructure({ roads: [...roads, ...lowRise.streets], water, green, plaza: { center: [0, 0], rIn: 204, rOut: 265 } });
scene.add(stadium.group, lowRise.group, infra.group);
const setNight = n => { stadium.setNightMode(n); lowRise.setNightMode(n); infra.setNightMode(n); };
const timer = new THREE.Timer();
renderer.setAnimationLoop(() => { timer.update(); const dt = timer.getDelta(); stadium.update(dt); infra.update(dt); lowRise.update(camera); renderer.render(scene, camera); });
*/
