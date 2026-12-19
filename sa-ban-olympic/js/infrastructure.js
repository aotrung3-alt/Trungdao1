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
 * Cao độ phân lớp (m, so với gốc group): cỏ 0.00 · nước −0.35 (kè −0.6…+0.25) · nhựa +0.05 · vạch +0.08 ·
 * vỉa hè/bó vỉa +0.20 · dải phân cách +0.22 · quảng trường +0.18. Mặt đường dùng UV theo tọa độ thế giới nên
 * các đoạn nhựa chồng nhau ở nút giao trùng khít điểm ảnh, không nháy.
 */
import * as THREE from 'three';

const Y = { grass: 0.0, water: -0.35, bankLo: -0.6, bankHi: 0.25, asphalt: 0.05, mark: 0.08, walk: 0.20, median: 0.22, plaza: 0.18, glow: 0.09 };
const C = {
  asphalt: '#2C3037', white: '#F0F2F5', yellow: '#E5A91C', curb: '#A6ABB2', walk: '#C8C4BC', guideDark: '#8C9096', guideCream: '#DED9CE',
  plaza: '#D2CBC0', bronze: '#9C8464', blueGrey: '#7B828A', grass: '#3D6E37', grass2: '#4B7F42', mulch: '#4A3A2B', water: '#1C4E63',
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
  for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(75,127,66,${.2 + r() * .3})`; g.beginPath(); g.arc(r() * 256, r() * 256, 6 + r() * 20, 0, 7); g.fill(); }
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < .5 ? '25,55,22' : '110,160,80'},.3)`; g.fillRect(r() * 256, r() * 256, 1, 2); }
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
  roads = roads.filter(r => r.points?.length >= 2).map(r => ({ ...r, sec: section(r.width, r.hasMedian) }));

  const group = new THREE.Group(); group.name = 'Infrastructure';
  const L = { roads: new THREE.Group(), plaza: new THREE.Group(), greenery: new THREE.Group(), lights: new THREE.Group(), water: new THREE.Group() };
  for (const g of Object.values(L)) group.add(g);

  // ----- vật liệu -----
  const asphaltT = asphaltTex();
  const mats = {
    asphalt: new THREE.MeshStandardMaterial({ map: asphaltT, roughness: 0.88, metalness: 0.04 }),
    white: new THREE.MeshStandardMaterial({ color: C.white, roughness: 0.6 }),
    yellow: new THREE.MeshStandardMaterial({ color: C.yellow, roughness: 0.6 }),
    curb: new THREE.MeshStandardMaterial({ color: C.curb, roughness: 0.82, metalness: 0.05 }),
    walk: new THREE.MeshStandardMaterial({ map: pavingTex(C.walk, 'rgba(90,88,84,.45)'), roughness: 0.80, metalness: 0.05 }),
    guide: new THREE.MeshStandardMaterial({ map: pavingTex(C.guideCream, 'rgba(110,112,118,.8)', 1, 1), color: '#e8e4dc', roughness: 0.8 }),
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
  roads.forEach((r, ri) => { const hw = r.sec.carr; for (let k = 0; k < r.points.length - 1; k++) { const [ax, az] = r.points[k], [bx, bz] = r.points[k + 1];
    for (let i = Math.floor((Math.min(ax, bx) - hw) / CELL); i <= Math.floor((Math.max(ax, bx) + hw) / CELL); i++) for (let j = Math.floor((Math.min(az, bz) - hw) / CELL); j <= Math.floor((Math.max(az, bz) + hw) / CELL); j++) { const kk = gk(i, j); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push([ri, ax, az, bx, bz, hw]); } } });
  const inOtherCarriage = (x, z, self, pad = 0) => { const Lst = grid.get(gk(Math.floor(x / CELL), Math.floor(z / CELL))); if (!Lst) return false;
    for (const [ri, ax, az, bx, bz, hw] of Lst) { if (ri === self) continue; const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / l2; t = Math.max(0, Math.min(1, t)); if (Math.hypot(x - ax - t * dx, z - az - t * dz) < hw + pad) return true; } return false; };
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
  const inst = {}; const I = k => inst[k] || (inst[k] = []);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const addI = (k, x, y, z, sx, sy, sz, ang = 0, color = null) => { Q.setFromAxisAngle(UP, ang); M.compose(V.set(x, y, z), Q, S.set(sx, sy, sz)); I(k).push([M.clone(), color]); };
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
      addI('glow', x + ax * 1.9, Y.glow + 0.002 * (I('glow').length % 7), z + az * 1.9, h * 1.6, 1, h * 1.6);
    }
  };

  // ----- dựng từng tuyến đường -----
  const STEP = 6;
  roads.forEach((r, ri) => {
    const s = r.sec, pts = densify(r.points, STEP);
    const n = pts.length; if (n < 2) return;
    const nor = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l, dx / l, dz / l]; });
    const off = (i, o) => [pts[i][0] + nor[i][0] * o, pts[i][1] + nor[i][1] * o];
    const strip = (k, o0, o1, y, trim = true, curbSide = 0) => {
      for (let i = 0; i < n - 1; i++) {
        const mid = off(i, (o0 + o1) / 2), mid2 = off(i + 1, (o0 + o1) / 2), mx = (mid[0] + mid2[0]) / 2, mz = (mid[1] + mid2[1]) / 2;
        if (trim && (inOtherCarriage(mx, mz, ri, 0.5) || inPlaza(mx, mz))) continue;
        if (!trim && inPlaza(mx, mz, -2)) continue;
        const a = off(i, o0), b = off(i, o1), c = off(i + 1, o1), d = off(i + 1, o0);
        hquad(k, a, b, c, d, y);
        if (curbSide) { // mặt đứng bó vỉa phía lòng đường
          const e0 = curbSide < 0 ? a : b, e1 = curbSide < 0 ? d : c; const sg = curbSide < 0 ? -1 : 1; // pháp tuyến hướng về phía o nhỏ (lòng đường)
          const nx = nor[i][0] * (o0 >= 0 ? -1 : 1), nz = nor[i][1] * (o0 >= 0 ? -1 : 1);
          vwall('curb', e0, e1, Y.asphalt, y, nx, nz); void sg;
        }
      }
    };
    // lòng đường nhựa (không cắt – trùng khít ở nút giao)
    const carr = s.service ? s.service : s.carr;
    strip('asphalt', -carr, carr, Y.asphalt, false);
    // dải phân cách giữa
    if (s.median > 0) { strip('grass', -s.median + 0.25, s.median - 0.25, Y.median); strip('curbTop', -s.median, -s.median + 0.25, Y.median, true, 0); strip('curbTop', s.median - 0.25, s.median, Y.median, true, 0);
      sideCurb(-s.median, Y.median); sideCurb(s.median, Y.median); }
    // đại lộ: dải xanh ngăn đường gom
    if (s.sep) for (const sg of [-1, 1]) { const a = sg * s.carr, b = sg * s.sep; strip('grass', Math.min(a, b) + 0.25, Math.max(a, b) - 0.25, Y.median); sideCurb(a, Y.median); sideCurb(b, Y.median); }
    // vỉa hè + bó vỉa
    for (const sg of [-1, 1]) {
      const c0 = sg * carr, c1 = sg * (carr + 0.3), w1 = sg * s.walk;
      strip('curbTop', Math.min(c0, c1), Math.max(c0, c1), Y.walk); sideCurb(c0, Y.walk);
      if (s.guide) { const g0 = sg * (carr + 3.5), g1 = sg * (carr + 5); strip('walk', Math.min(c1, g0), Math.max(c1, g0), Y.walk); strip('guide', Math.min(g0, g1), Math.max(g0, g1), Y.walk); strip('walk', Math.min(g1, w1), Math.max(g1, w1), Y.walk); }
      else strip('walk', Math.min(c1, w1), Math.max(c1, w1), Y.walk);
    }
    function sideCurb(o, y) { for (let i = 0; i < n - 1; i++) { const a = off(i, o), d = off(i + 1, o), mx = (a[0] + d[0]) / 2, mz = (a[1] + d[1]) / 2; if (inOtherCarriage(mx, mz, ri, 0.5) || inPlaza(mx, mz)) continue; const sg = o > 0 ? -1 : 1; vwall('curb', a, d, Y.asphalt, y, nor[i][0] * sg, nor[i][1] * sg); } }

    // vạch kẻ đường (y = +0.08)
    const mark = (k, o, w, dash, gap) => { let acc = 0;
      for (let i = 0; i < n - 1; i++) { acc += STEP; const on = dash === 0 || (acc % (dash + gap)) < dash; if (!on) continue;
        const mid = off(i, o), mx = mid[0], mz = mid[1]; if (inOtherCarriage(mx, mz, ri, 2) || inPlaza(mx, mz)) continue;
        const a = off(i, o - w / 2), b = off(i, o + w / 2), len = dash ? Math.min(1, dash / STEP) : 1;
        const c = [b[0] + (off(i + 1, o + w / 2)[0] - b[0]) * len, b[1] + (off(i + 1, o + w / 2)[1] - b[1]) * len], d = [a[0] + (off(i + 1, o - w / 2)[0] - a[0]) * len, a[1] + (off(i + 1, o - w / 2)[1] - a[1]) * len];
        hquad(k, a, b, c, d, Y.mark); } };
    const laneW = (s.carr - s.median) / s.lanes;
    if (s.median === 0) { mark('yellow', -0.12, 0.12, 0, 0); mark('yellow', 0.12, 0.12, 0, 0); }
    for (const sg of [-1, 1]) { for (let l = 1; l < s.lanes; l++) mark('white', sg * (s.median + l * laneW), 0.15, 3, 6); mark('white', sg * (s.carr - 0.4), 0.15, 0, 0); }
    // vạch đi bộ qua đường ở hai đầu tuyến
    if (r.hasCrosswalk) for (const end of [0, n - 1]) {
      const i = end, dir = end === 0 ? 1 : -1; const base = [pts[i][0] + nor[i][2] * dir * 4, pts[i][1] + nor[i][3] * dir * 4];
      for (let o = -carr + 0.5; o < carr - 0.5; o += 1.0) {
        const p0 = [base[0] + nor[i][0] * o, base[1] + nor[i][1] * o], p1 = [p0[0] + nor[i][0] * 0.5, p0[1] + nor[i][1] * 0.5];
        const q0 = [p0[0] + nor[i][2] * dir * 4, p0[1] + nor[i][3] * dir * 4], q1 = [p1[0] + nor[i][2] * dir * 4, p1[1] + nor[i][3] * dir * 4];
        if (!inPlaza(p0[0], p0[1])) hquad('white', p0, p1, q1, q0, Y.mark);
      }
    }
    // cây bóng mát & đèn đường
    let acc = R() * 10;
    for (let i = 0; i < n; i++) {
      acc += STEP;
      const treeOff = carr + 1.6, lampOff = carr + 0.8;
      if (acc % s.treeEvery < STEP) for (const sg of [-1, 1]) { const p = off(i, sg * treeOff); if (!inOtherCarriage(p[0], p[1], ri, 6) && !inPlaza(p[0], p[1], 4)) tree(p[0], p[1], Y.walk, s.walk - carr > 4 ? 1.15 : 0.85); }
      if (s.median >= 3 && acc % 12 < STEP) { const p = off(i, 0); if (!inOtherCarriage(p[0], p[1], ri, 6) && !inPlaza(p[0], p[1], 4)) tree(p[0], p[1], Y.median, s.median2 ? 1.3 : 0.9); }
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

  // ----- cây xanh công viên -----
  for (const P of green) {
    const shp = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z))); const geo = new THREE.ShapeGeometry(shp); geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, mats.grass); m.position.y = Y.grass + 0.01; m.receiveShadow = true; L.greenery.add(m);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let x = x0; x < x1; x += 16) for (let z = z0; z < z1; z += 16) { const px = x + R() * 12, pz = z + R() * 12; if (R() < 0.55 && pip(px, pz, P) && !inPlaza(px, pz, 4) && !inOtherCarriage(px, pz, -1, 4)) tree(px, pz, Y.grass, 0.9 + R() * 0.5); }
  }
  // ----- mặt nước + kè -----
  for (const P of water) {
    const shp = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z))); const geo = new THREE.ShapeGeometry(shp); geo.rotateX(-Math.PI / 2);
    { const p = geo.attributes.position, uv = []; for (let i = 0; i < p.count; i++) uv.push(p.getX(i) / 40, p.getZ(i) / 40); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
    const m = new THREE.Mesh(geo, mats.water); m.position.y = Y.water; m.receiveShadow = true; L.water.add(m);
    const ccw = area2(P) > 0;
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; const nx = (ccw ? dz : -dz) / l, nz = (ccw ? -dx : dx) / l; // hướng ra ngoài hồ
      vwall('bank', a, b, Y.bankLo, Y.bankHi, -nx, -nz);                       // mặt kè nhìn vào lòng hồ
      const a2 = [a[0] + nx * 0.6, a[1] + nz * 0.6], b2 = [b[0] + nx * 0.6, b[1] + nz * 0.6]; hquad('bankTop', a, b, b2, a2, Y.bankHi); }
  }

  // ----- tạo mesh -----
  const meshOf = (k, mat, layer, cast = false) => { const q = buf[k]; if (!q || !q.p.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3)); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = cast; layer.add(m); return m; };
  meshOf('asphalt', mats.asphalt, L.roads); meshOf('white', mats.white, L.roads); meshOf('yellow', mats.yellow, L.roads);
  meshOf('curb', mats.curb, L.roads); meshOf('curbTop', mats.curb, L.roads); meshOf('walk', mats.walk, L.roads); meshOf('guide', mats.guide, L.roads);
  meshOf('grass', mats.grass, L.greenery); meshOf('plazaEdge', mats.curb, L.plaza); meshOf('bank', mats.bank, L.water); meshOf('bankTop', mats.bank, L.water);
  const geos = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(1, 1, 1, 6), ico: new THREE.IcosahedronGeometry(0.5, 1), disc: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2) };
  const IM = { trunk: ['cyl', 'trunk', L.greenery, true], crownA: ['ico', 'leaf', L.greenery, true], crownB: ['ico', 'leaf', L.greenery, true],
    pole: ['cyl', 'pole', L.lights, true], arm: ['box', 'pole', L.lights, true], headBlvd: ['box', 'lampBlvd', L.lights, false], headLocal: ['box', 'lampLocal', L.lights, false], glow: ['disc', 'glow', L.lights, false],
    bed: ['box', 'mulch', L.plaza, false], shrub: ['box', 'leaf', L.plaza, true], step: ['box', 'curb', L.plaza, true], uplight: ['cyl', 'uplight', L.plaza, false] };
  for (const [k, list] of Object.entries(inst)) {
    const [gk2, mk, layer, cast] = IM[k]; const im = new THREE.InstancedMesh(geos[gk2], mats[mk], list.length);
    list.forEach(([m, c], i) => { im.setMatrixAt(i, m); if (c) im.setColorAt(i, c); });
    if (k === 'crownA' || k === 'crownB' || k === 'shrub') { if (!im.instanceColor) list.forEach((_, i) => im.setColorAt(i, leafCol.set(C.leafA))); }
    im.castShadow = cast; im.receiveShadow = k !== 'glow'; if (k === 'glow') im.renderOrder = 3;
    im.computeBoundingSphere(); layer.add(im);
  }

  let t = 0;
  return {
    group, roads,
    setNightMode(isNight) {
      mats.lampBlvd.emissiveIntensity = isNight ? 2.2 : 0; mats.lampLocal.emissiveIntensity = isNight ? 2.0 : 0;
      mats.uplight.emissiveIntensity = isNight ? 2.0 : 0; mats.glow.opacity = isNight ? 0.55 : 0;
    },
    setVisible(layer, v) { if (L[layer]) L[layer].visible = !!v; },
    update(delta = 0.016) { t += delta; const b = mats.water.bumpMap; b.offset.set(t * 0.012, t * 0.007); },
    dispose() { group.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.geometry) o.geometry.dispose(); }); for (const g of Object.values(geos)) g.dispose(); for (const m of Object.values(mats)) { m.map?.dispose(); m.bumpMap?.dispose(); m.dispose(); } },
  };

  // ----- tiện ích -----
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
