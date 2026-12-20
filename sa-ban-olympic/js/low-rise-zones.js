/**
 * Nhà Liền kề (LK) & Biệt thự (BT) – Phân khu B · module Three.js độc lập
 *
 *   import { createLowRiseZones } from './low-rise-zones.js';
 *   const lowRise = createLowRiseZones({ parcels });   // parcels: [{ type:'LK'|'BT'|'SH', polygon:[[x,z],...] }]
 *   scene.add(lowRise.group);
 *   // vòng lặp: lowRise.update(camera)  (ẩn chi tiết nhỏ ở các cụm xa – tùy chọn)
 *   // UI: lowRise.setNightMode(true) · lowRise.setVisible('LK', false)
 *   // lowRise.streets: các trục đường nội khu sinh ra khi rải lô → truyền cho createInfrastructure({ roads })
 *
 * 1 unit = 1 m, mặt đáy y = 0. Mọi cấu kiện lặp lại dùng THREE.InstancedMesh, chia theo cụm (chunk) để frustum culling
 * và LOD. Vật liệu 100% CanvasTexture vẽ thủ tục.
 */
import * as THREE from 'three';

const PAL = {
  wall: ['#E8E2D8', '#DCD6CC', '#E2DCD2'], roofLK: ['#8F8A82', '#7D7870', '#9C9386'], roofBT: ['#3A4048', '#5A4638'], sky: '#2E3A44', stoneDark: '#5C6066', stoneWarm: '#B5A894',
  alu: '#2B2F36', wood: '#7A5334', glass: '#1D3242', rail: '#BBD0DC', roof: '#8B9097', tile: '#3A3F47',
  lawn: '#4B7F42', yard: '#B9B2A6', yardBT: '#A8A094', civic: ['#EFE9DF', '#E6E0D4', '#F1ECE4'], civicRoof: '#8E9399', field: '#3F7F3A', track: '#A5553F', fence: '#E3E0DA', litUp: '#FFD080', litShop: '#FFF2CC',
};

// ---------- texture thủ tục ----------
const cnv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const tex = (c, rep = [1, 1], srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 4; return t; };
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function stuccoTex() { // trắng – tint bằng instanceColor
  const [c, g] = cnv(256, 256); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256); const r = rng(3);
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,255,255'},${.03 + r() * .04})`; g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2); }
  g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, 0, 256, 3);
  return tex(c);
}
function stoneTex() { // đá ốp ron ngang so le
  const [c, g] = cnv(256, 256); g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, 256, 256); const r = rng(5);
  for (let y = 0; y < 256; y += 32) { const off = (y / 32) % 2 ? 40 : 0; for (let x = -80; x < 256; x += 80) { g.fillStyle = `rgba(0,0,0,${r() * .08})`; g.fillRect(x + off, y, 80, 32); } }
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2;
  for (let y = 0; y <= 256; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); const off = (y / 32) % 2 ? 40 : 0; for (let x = off; x < 256; x += 80) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); } }
  return tex(c, [2, 4]);
}
function woodTex() {
  const [c, g] = cnv(128, 256); g.fillStyle = PAL.wood; g.fillRect(0, 0, 128, 256); const r = rng(9);
  for (let x = 0; x < 128; x += 16) { g.fillStyle = 'rgba(30,15,5,.45)'; g.fillRect(x, 0, 2, 256); }
  for (let i = 0; i < 300; i++) { g.strokeStyle = `rgba(${r() < .5 ? '40,20,8' : '160,110,70'},.25)`; g.beginPath(); const x = r() * 128; g.moveTo(x, 0); g.bezierCurveTo(x + 3, 80, x - 3, 160, x + 2, 256); g.stroke(); }
  return tex(c);
}
function windowTex(rows, cols, litCol, frac, seed) { // lưới ô cửa sáng ngẫu nhiên (dùng cho emissiveMap)
  const [c, g] = cnv(cols * 32, rows * 32); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); const r = rng(seed);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (r() < frac) { g.fillStyle = litCol; g.globalAlpha = .65 + r() * .35; g.fillRect(x * 32 + 3, y * 32 + 4, 26, 24); }
  g.globalAlpha = 1; return tex(c);
}
function glassTex() { // khung chia ô kính
  const [c, g] = cnv(64, 64); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#3a3f46'; g.fillRect(0, 0, 64, 3); g.fillRect(0, 0, 3, 64); g.fillRect(30, 0, 3, 64);
  return tex(c);
}
function lawnTex() {
  const [c, g] = cnv(128, 128); g.fillStyle = PAL.lawn; g.fillRect(0, 0, 128, 128); const r = rng(13);
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${r() < .5 ? '30,70,25' : '110,160,80'},.25)`; g.fillRect(r() * 128, r() * 128, 1, 2); }
  return tex(c, [3, 3]);
}

// ---------- hình học ----------
function polyArea(P) { let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return a / 2; }
function wedgeGeo(sx, sz) {   // lăng trụ tam giác (góc vát lô góc), đáy trong ô [-.5,.5]², cao [-.5,.5]
  const P = [[-.5, -.5], [-.5, .5], [.5, .5]].map(([U, V]) => [sx * U, sz * V]);
  const sh = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, -0.5, 0); return g;
}
function prismGeo() { // mái dốc 2 mái, đáy [-.5,.5]², đỉnh y=1 dọc trục x
  const p = [-.5, 0, -.5, .5, 0, -.5, .5, 1, 0, -.5, 1, 0, -.5, 0, .5, .5, 0, .5];
  const idx = [0, 3, 1, 1, 3, 2, 4, 5, 3, 5, 2, 3, 0, 4, 3, 1, 2, 5];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx);
  const n = g.toNonIndexed(); n.computeVertexNormals(); return n;
}
const pointInPoly = (x, z, P) => { let ins = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) ins = !ins; } return ins; };

function longAxis(P) { // hướng cạnh dài của hình chữ nhật bao nhỏ nhất
  let best = null;
  for (let i = 0; i < P.length; i++) {
    const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length]; const l = Math.hypot(bx - ax, bz - az); if (l < 1) continue;
    const ux = (bx - ax) / l, uz = (bz - az) / l;
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const [x, z] of P) { const u = x * ux + z * uz, v = -x * uz + z * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const a = (u1 - u0) * (v1 - v0);
    if (!best || a < best.a) best = (u1 - u0 >= v1 - v0) ? { a, ux, uz, u0, u1, v0, v1 } : { a, ux: -uz, uz: ux, u0: v0, u1: v1, v0: -u1, v1: -u0 };
  }
  return best;
}

// lưới tra cứu nhanh hành lang đường cần tránh
function corridorIndex(roads, cell = 60) {
  const grid = new Map(), key = (i, j) => i + ',' + j;
  roads.forEach(r => { const hw = r.width / 2; for (let k = 0; k < r.points.length - 1; k++) {
    const [ax, az] = r.points[k], [bx, bz] = r.points[k + 1];
    for (let i = Math.floor((Math.min(ax, bx) - hw) / cell); i <= Math.floor((Math.max(ax, bx) + hw) / cell); i++)
      for (let j = Math.floor((Math.min(az, bz) - hw) / cell); j <= Math.floor((Math.max(az, bz) + hw) / cell); j++) { const kk = key(i, j); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push([ax, az, bx, bz, hw]); }
  } });
  return (x, z, pad = 0) => { const L = grid.get(key(Math.floor(x / cell), Math.floor(z / cell))); if (!L) return false;
    for (const [ax, az, bx, bz, hw] of L) { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / l2; t = Math.max(0, Math.min(1, t)); if (Math.hypot(x - ax - t * dx, z - az - t * dz) < hw + pad) return true; }
    return false; };
}

// ---------- nối đường nội khu: kéo dài đầu cụt theo hướng tuyến tới tuyến đường gần nhất ----------
// trả về các đoạn nối dài (để không đặt nhà đè lên)
function connectStreets(streets, mainRoads, excl, reach = 320) {
  const segs = [];   // [ax, az, bx, bz, owner]
  mainRoads.forEach(r => { for (let k = 0; k < r.points.length - 1; k++) segs.push([...r.points[k], ...r.points[k + 1], -1]); });
  for (const e of excl || []) { const n = 72, r = e.radius - 20; for (let k = 0; k < n; k++) { const a0 = k / n * 2 * Math.PI, a1 = (k + 1) / n * 2 * Math.PI;
    segs.push([e.center[0] + r * Math.cos(a0), e.center[1] + r * Math.sin(a0), e.center[0] + r * Math.cos(a1), e.center[1] + r * Math.sin(a1), -1]); } }
  const own = streets.map((s, i) => { const sg = [...s.points[0], ...s.points[1], i]; segs.push(sg); return sg; });
  const orig = streets.map(s => s.points.map(p => p.slice()));
  // lưới tra cứu theo ô 100 m
  const CELL = 100, grid = new Map(), key = (i, j) => i * 100003 + j;
  const addSeg = sg => { for (let i = Math.floor(Math.min(sg[0], sg[2]) / CELL); i <= Math.floor(Math.max(sg[0], sg[2]) / CELL); i++) for (let j = Math.floor(Math.min(sg[1], sg[3]) / CELL); j <= Math.floor(Math.max(sg[1], sg[3]) / CELL); j++) { const k = key(i, j); let L = grid.get(k); if (!L) grid.set(k, L = []); L.push(sg); } };
  segs.forEach(addSeg);
  const near = (x0, z0, x1, z1) => { const out = new Set(); for (let i = Math.floor(Math.min(x0, x1) / CELL); i <= Math.floor(Math.max(x0, x1) / CELL); i++) for (let j = Math.floor(Math.min(z0, z1) / CELL); j <= Math.floor(Math.max(z0, z1) / CELL); j++) for (const s of grid.get(key(i, j)) || []) out.add(s); return out; };
  const rayHit = (px, pz, dx, dz, s) => { const ex = s[2] - s[0], ez = s[3] - s[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) return Infinity;
    const wx = s[0] - px, wz = s[1] - pz, t = (wx * ez - wz * ex) / den, u = (wx * dz - wz * dx) / den; return (u >= -0.01 && u <= 1.01 && t > 0.3) ? t : Infinity; };
  const distSeg = (x, z, s) => { const ex = s[2] - s[0], ez = s[3] - s[1], l2 = ex * ex + ez * ez || 1; let t = ((x - s[0]) * ex + (z - s[1]) * ez) / l2; t = Math.max(0, Math.min(1, t)); return Math.hypot(x - s[0] - t * ex, z - s[1] - t * ez); };
  const dangling = new Array(streets.length).fill(0);
  for (let pass = 0; pass < 3; pass++) {
    streets.forEach((st, i) => {
      dangling[i] = 0;
      for (const end of [0, 1]) {
        const p = st.points[end], q = st.points[1 - end]; let dx = p[0] - q[0], dz = p[1] - q[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
        const cand = near(p[0] - 3, p[1] - 3, p[0] + 3, p[1] + 3);
        let joined = false; for (const s of cand) if (s[4] !== i && distSeg(p[0], p[1], s) < 1.5) { joined = true; break; }
        if (joined) continue;
        let best = Infinity;
        for (const s of near(p[0], p[1], p[0] + dx * reach, p[1] + dz * reach)) if (s[4] !== i) { const t = rayHit(p[0], p[1], dx, dz, s); if (t < best) best = t; }
        if (best > reach) {   // không gặp tuyến nào phía trước → lùi về điểm cắt gần nhất phía sau (cắt mẩu thừa ≤ 70 m)
          const back = Math.min(70, L * 0.45); let bb = Infinity;
          for (const s of near(p[0], p[1], p[0] - dx * back, p[1] - dz * back)) if (s[4] !== i) { const t = rayHit(p[0], p[1], -dx, -dz, s); if (t < bb) bb = t; }
          if (bb <= back) best = -bb;
        }
        if (Math.abs(best) <= reach) { st.points[end] = [+(p[0] + dx * best).toFixed(1), +(p[1] + dz * best).toFixed(1)]; const sg = own[i]; sg[0] = st.points[0][0]; sg[1] = st.points[0][1]; sg[2] = st.points[1][0]; sg[3] = st.points[1][1]; addSeg(sg); }
        else dangling[i]++;
      }
    });
  }
  const ext = [];
  streets.forEach((st, i) => { for (const e of [0, 1]) { const a = orig[i][e], b = st.points[e], o = orig[i][1 - e]; if (Math.hypot(b[0] - o[0], b[1] - o[1]) > Math.hypot(a[0] - o[0], a[1] - o[1]) + 1) ext.push({ width: st.width, points: [a, b] }); } });
  for (let i = streets.length - 1; i >= 0; i--) { const s = streets[i]; if (dangling[i] === 2 && Math.hypot(s.points[1][0] - s.points[0][0], s.points[1][1] - s.points[0][1]) < 80) streets.splice(i, 1); }
  return ext;
}

// ---------- bố cục mặc định quanh SVĐ (khi chưa có parcels) ----------
function defaultParcels(seed) {
  const r = rng(seed), out = [];
  const block = (cx, cz, w, d, ang, type) => { const c = Math.cos(ang), s = Math.sin(ang); out.push({ type, polygon: [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, z]) => [cx + x * c - z * s, cz + x * s + z * c]) }); };
  // 2 cụm liền kề Bắc / Nam: lưới bàn cờ, ô phố 130 × 45 m, đường 13–30 m
  for (const side of [-1, 1]) for (let i = -3; i <= 3; i++) for (let j = 0; j < 6; j++) {
    const x = i * 150, z = side * (300 + j * 60);
    if (Math.hypot(x, z) < 290 || Math.hypot(x, z) > 700) continue;
    block(x, z, 130, 44, 0, (Math.abs(i) === 3 && j % 2) ? 'BT' : 'LK');
  }
  // cụm biệt thự Đông / Tây cạnh mặt nước – cây xanh
  for (const side of [-1, 1]) for (let j = -2; j <= 2; j++) block(side * (480 + r() * 20), j * 75, 150, 50, 0, 'BT');
  return out;
}

// ============================================================
export function createLowRiseZones(options = {}) {
  const seed = options.seed ?? 2026;
  const parcels = options.parcels?.length ? options.parcels : defaultParcels(seed);
  let avoid = corridorIndex(options.avoidRoads || []);
  const excl = options.exclude || [{ center: [0, 0], radius: 280 }];
  const CHUNK = options.chunkSize ?? 600;
  const R = rng(seed);
  const group = new THREE.Group(); group.name = 'LowRiseZones';
  const layers = { LK: new THREE.Group(), BT: new THREE.Group(), CV: new THREE.Group() }; group.add(layers.LK, layers.BT, layers.CV);
  const trees = [];   // cây lấp khoảng trống trong ô phố → createInfrastructure({ trees })
  const streets = [];

  // ----- vật liệu -----
  const mats = {};
  const keep = (k, m) => (mats[k] = m);
  keep('wall', new THREE.MeshStandardMaterial({ map: stuccoTex(), roughness: 0.85, metalness: 0.04 }));
  keep('stone', new THREE.MeshStandardMaterial({ map: stoneTex(), roughness: 0.55, metalness: 0.08 }));
  keep('alu', new THREE.MeshStandardMaterial({ color: PAL.alu, metalness: 0.72, roughness: 0.32 }));
  keep('wood', new THREE.MeshStandardMaterial({ map: woodTex(), roughness: 0.70, metalness: 0.05 }));
  const gT = glassTex();
  const winUp = windowTex(8, 8, PAL.litUp, 0.45, seed + 1), winShop = windowTex(2, 8, PAL.litShop, 0.8, seed + 2);
  keep('glassUp', new THREE.MeshStandardMaterial({ color: PAL.glass, map: gT, metalness: 0.88, roughness: 0.08, emissive: 0xffffff, emissiveMap: winUp, emissiveIntensity: 0 }));
  keep('glassShop', new THREE.MeshStandardMaterial({ color: PAL.glass, map: gT, metalness: 0.88, roughness: 0.08, emissive: 0xffffff, emissiveMap: winShop, emissiveIntensity: 0 }));
  keep('rail', new THREE.MeshStandardMaterial({ color: PAL.rail, transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0.2, depthWrite: false }));
  keep('roof', new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.90, metalness: 0.02 }));   // màu mái theo instance
  keep('tile', new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, metalness: 0.12, side: THREE.DoubleSide }));
  keep('slab', new THREE.MeshStandardMaterial({ color: PAL.roof, roughness: 0.85, metalness: 0.03 }));
  keep('sky', new THREE.MeshStandardMaterial({ color: PAL.sky, roughness: 0.12, metalness: 0.7 }));   // giếng trời / mái kính
  keep('lawn', new THREE.MeshStandardMaterial({ map: lawnTex(), roughness: 0.94 }));
  keep('yard', new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.02 }));
  keep('field', new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }));
  keep('fence', new THREE.MeshStandardMaterial({ color: PAL.fence, roughness: 0.8 }));
  // mỗi instance kính dịch tọa độ texture theo gl_InstanceID → các căn sáng đèn khác nhau
  for (const k of ['glassUp', 'glassShop']) mats[k].onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_INSTANCING\n vec2 iOff = fract(vec2(float(gl_InstanceID) * 0.6180339, float(gl_InstanceID) * 0.3819660));\n #ifdef USE_EMISSIVEMAP\n vEmissiveMapUv += floor(iOff * 8.0) / 8.0;\n #endif\n#endif');
  };

  const box = new THREE.BoxGeometry(1, 1, 1), prism = prismGeo();
  const PARTS = {
    body: { geo: box, mat: 'wall', shadow: true, lod: 0 }, base: { geo: box, mat: 'stone', shadow: true, lod: 0 }, cap: { geo: box, mat: 'roof', shadow: true, lod: 0 },
    pitched: { geo: prism, mat: 'tile', shadow: true, lod: 0 }, flatroof: { geo: box, mat: 'roof', shadow: true, lod: 0 },
    tum: { geo: box, mat: 'wall', shadow: true, lod: 1 }, glassUp: { geo: box, mat: 'glassUp', shadow: false, lod: 1 }, glassShop: { geo: box, mat: 'glassShop', shadow: false, lod: 1 }, sky: { geo: box, mat: 'sky', shadow: false, lod: 1 },
    balcony: { geo: box, mat: 'slab', shadow: true, lod: 1 }, rail: { geo: box, mat: 'rail', shadow: false, lod: 1 }, louver: { geo: box, mat: 'alu', shadow: true, lod: 1 },
    wood: { geo: box, mat: 'wood', shadow: false, lod: 1 }, canopy: { geo: box, mat: 'alu', shadow: true, lod: 1 }, fence: { geo: box, mat: 'fence', shadow: false, lod: 1 }, lawn: { geo: box, mat: 'lawn', shadow: false, lod: 1 },
    yard: { geo: box, mat: 'yard', shadow: false, lod: 0 }, field: { geo: box, mat: 'field', shadow: false, lod: 0 },
  };

  for (const sx of [1, -1]) for (const sz of [1, -1]) { const g = wedgeGeo(sx, sz);
    PARTS[`w_base_${sx}_${sz}`] = { geo: g, mat: 'stone', shadow: true, lod: 0 }; PARTS[`w_body_${sx}_${sz}`] = { geo: g, mat: 'wall', shadow: true, lod: 0 }; PARTS[`w_cap_${sx}_${sz}`] = { geo: g, mat: 'roof', shadow: true, lod: 0 }; }

  // ----- thu thập instance theo (loại, cụm, cấu kiện) -----
  const buckets = new Map(); // key type|chunk → { cx, cz, parts: { name: { m: [], c: [] } } }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  let cur = null, frame = null;
  const bucket = (type, x, z) => { const k = type + '|' + Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK); let b = buckets.get(k); if (!b) buckets.set(k, b = { type, cx: (Math.floor(x / CHUNK) + .5) * CHUNK, cz: (Math.floor(z / CHUNK) + .5) * CHUNK, parts: {} }); return b; };
  // đặt hộp theo khung lô: (u dọc mặt tiền, v vuông góc – hướng ra đường là −v), y đáy, kích thước
  const put = (part, u, v, y, su, sv, sy, color, rot = 0) => {
    const { ox, oz, ux, uz, vx, vz, ang } = frame;
    V.set(ox + ux * u + vx * v, y + sy / 2, oz + uz * u + vz * v);
    if (part === 'pitched') V.y = y;
    Q.setFromAxisAngle(Y, ang + rot); Sc.set(su, sy, sv); M.compose(V, Q, Sc);
    const p = cur.parts[part] || (cur.parts[part] = { m: [], c: [], hasC: false });
    for (let k = 0; k < 16; k++) p.m.push(M.elements[k]);   // mảng số phẳng – nhẹ hơn nhiều so với clone Matrix4
    if (color) { p.c.push(color.r, color.g, color.b); p.hasC = true; } else p.c.push(1, 1, 1);
  };

  const stats = { LK: 0, BT: 0, CV: 0 };
  const okLot = (P, pts, H) => pts.every(([x, z]) => pointInPoly(x, z, P) && !(H && H.some(h => pointInPoly(x, z, h))) && !avoid(x, z, 0.2) && !excl.some(e => Math.hypot(x - e.center[0], z - e.center[1]) < e.radius));

  // ----- 1) bố cục từng ô đất: các dải lô đôi + đường nội khu chạy dọc cạnh dài, đường ngang theo bước crossEvery -----
  const layouts = [];
  for (const pc of parcels) {
    const type = pc.type === 'BT' ? 'BT' : 'LK';            // 'SH' (shophouse) dựng như liền kề
    const P = pc.polygon; if (!P || P.length < 3) continue;
    const ax = longAxis(P); if (!ax) continue;
    const { ux, uz } = ax, vx = -uz, vz = ux;
    const front = type === 'LK' ? [5, 7] : [9, 12], depthR = type === 'LK' ? [15, 21] : [16, 20];
    const streetW = type === 'LK' ? 13 : 15, Lu = ax.u1 - ax.u0;
    // ô phố khép kín: các dãy nhà quay mặt ra đường bao, lưng tựa lưng; chỉ mở đường nội bộ khi ô phố quá sâu / quá dài
    const crossEvery = Lu > 300 ? (Lu - 4) / Math.ceil((Lu - 4) / 200) - streetW : 1e9;
    const gap0 = ax.u0 + 2 + crossEvery, gapStep = crossEvery + streetW;
    const strips = [], Wv = ax.v1 - ax.v0 - 0.8, Dm = (depthR[0] + depthR[1]) / 2;
    let n = Math.max(1, Math.round((Wv + streetW) / (2 * Dm + streetW))), D = 0;
    for (let it = 0; it < 6; it++) { D = (Wv - (n - 1) * streetW) / (2 * n); if (D > depthR[1] + 6) n++; else if (D < depthR[0] - 3 && n > 1) n--; else break; }
    D = (Wv - (n - 1) * streetW) / (2 * n);
    if (D < 11) {                                                   // ô phố mỏng: một dãy quay ra cạnh dài
      if (Wv >= 12) strips.push({ v: ax.v0 + 0.4, D: Math.min(Wv, depthR[1]), g: 0, single: true });
    } else {
      const Dd = Math.min(D, depthR[1] + 1), g = 2 * (D - Dd);         // phần dư thành vườn sau nhà giữa 2 dãy
      let v = ax.v0 + 0.4;
      for (let i = 0; i < n; i++) {
        strips.push({ v, D: Dd, g });
        v += 2 * Dd + g;
        if (i < n - 1) {                                            // đường nội bộ giữa các dãy đôi
          const sv = v + streetW / 2, seg = []; let run = [];
          for (let u = ax.u0; u <= ax.u1; u += 10) { const x = u * ux + sv * vx, z = u * uz + sv * vz; if (pointInPoly(x, z, P)) run.push([+x.toFixed(1), +z.toFixed(1)]); else { if (run.length > 3) seg.push(run); run = []; } }
          if (run.length > 3) seg.push(run);
          for (const sg of seg) streets.push({ width: streetW, points: [sg[0], sg[sg.length - 1]], hasMedian: false, hasCrosswalk: true, kind: type });
          v += streetW;
        }
      }
    }
    // đường ngang nội khu (theo bước crossEvery) – mọi đoạn nằm trong ô đất
    for (let u = gap0 + streetW / 2; u < ax.u1 - 20; u += gapStep) {
      let run = [];
      const flush = () => { if (run.length > 4) streets.push({ width: streetW, points: [run[0], run[run.length - 1]], hasMedian: false, hasCrosswalk: true, kind: type }); run = []; };
      for (let vv = ax.v0; vv <= ax.v1; vv += 8) { const x = u * ux + vv * vx, z = u * uz + vv * vz; if (pointInPoly(x, z, P)) run.push([+x.toFixed(1), +z.toFixed(1)]); else flush(); }
      flush();
    }
    layouts.push({ id: layouts.length, type, P, H: pc.holes, ax, ux, uz, vx, vz, front, gap0, gapStep, streetW, strips });
  }

  // ----- 2) nối đầu cụt của đường nội khu vào mạng đường chính / đường nội khu lân cận -----
  // bỏ đường nội bộ trùng / chồng hành lang với đường quy hoạch hoặc với đường nội bộ khác (≥ 40 % chiều dài)
  const dedupe = () => {
    const mainIdx = corridorIndex(options.avoidRoads || []), kept = [];
    for (const st of streets) {
      const [a, b] = st.points, L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(3, Math.round(L / 8)); let bad = 0;
      const keptIdx = kept.length ? corridorIndex(kept, 60) : null;
      for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; if (mainIdx(x, z, st.width / 2 - 2) || (keptIdx && keptIdx(x, z, st.width / 2 - 2))) bad++; }
      if (bad / n < 0.4) kept.push(st);
    }
    streets.length = 0; streets.push(...kept);
  };
  dedupe();
  const ext = connectStreets(streets, options.avoidRoads || [], excl, 130);
  dedupe();   // sau khi kéo dài có thể chồng lên tuyến khác
  // đường gom dọc mép ô phố: nối các đầu cụt liền kề (đường nội bộ song song) thành vòng khép kín
  {
    const allNow = corridorIndex([...(options.avoidRoads || []), ...streets], 60);
    const selfIdx = streets.map(st => corridorIndex([st], 60));
    const dead = [];
    streets.forEach((st, i) => { for (const e of [0, 1]) { const p = st.points[e], q = st.points[1 - e];
      // điểm cuối chỉ "nối" nếu cách hành lang tuyến khác ≤ 3 m: kiểm tra 4 điểm quanh đầu mút, loại chính nó
      const L = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, dx = (p[0] - q[0]) / L, dz = (p[1] - q[1]) / L;
      const probe = [[p[0] + dx * 3, p[1] + dz * 3], [p[0] - dz * (st.width / 2 + 3), p[1] + dx * (st.width / 2 + 3)], [p[0] + dz * (st.width / 2 + 3), p[1] - dx * (st.width / 2 + 3)]];
      if (!probe.some(([x, z]) => allNow(x, z, 0) && !selfIdx[i](x, z, 0))) dead.push({ i, e, p, dx, dz, w: st.width }); } });
    const used = new Set(), add = [];
    for (const a of dead) { if (used.has(a)) continue; let best = null, bd = 1e9;
      for (const b of dead) { if (b === a || b.i === a.i || used.has(b)) continue;
        const dot = a.dx * b.dx + a.dz * b.dz, vx = b.p[0] - a.p[0], vz = b.p[1] - a.p[1];
        if (dot < -0.95 && Math.abs(vx * a.dz - vz * a.dx) < 4 && vx * a.dx + vz * a.dz > 0 && Math.hypot(vx, vz) < 120) { bd = -1; best = b; break; }   // 2 đoạn thẳng hàng đối đầu → nối thẳng
        if (dot < 0.95) continue;
        const d = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]), along = Math.abs((b.p[0] - a.p[0]) * a.dx + (b.p[1] - a.p[1]) * a.dz);
        if (d < 80 && along < 0.6 * d && d < bd) { bd = d; best = b; } }
      if (best) { used.add(a); used.add(best); add.push({ width: Math.min(a.w, best.w), points: [a.p.slice(), best.p.slice()], hasMedian: false, hasCrosswalk: false, kind: 'gom' }); } }
    // đầu cụt còn lại: nối nhánh ngắn tới tuyến gần nhất theo hướng bất kỳ (≤ 60 m)
    for (const a of dead) { if (used.has(a)) continue; let best = null;
      for (let k = 0; k < 24; k++) { const ang = k / 24 * Math.PI * 2, cx = Math.cos(ang), cz = Math.sin(ang);
        if (cx * a.dx + cz * a.dz < -0.2) continue;                     // không quay ngược vào chính tuyến
        for (let t = 4; t <= 60; t += 2) { const x = a.p[0] + cx * t, z = a.p[1] + cz * t; if (allNow(x, z, -1) && !selfIdx[a.i](x, z, 0)) { if (!best || t < best.t) best = { t, x, z }; break; } } }
      if (best) add.push({ width: a.w, points: [a.p.slice(), [+best.x.toFixed(1), +best.z.toFixed(1)]], hasMedian: false, hasCrosswalk: false, kind: 'gom' }); }
    streets.push(...add); stats.gom = add.length;
  }
  avoid = corridorIndex([...(options.avoidRoads || []), ...ext]);   // đoạn nối dài cắt qua ô đất khác → không đặt nhà lên
  // kiểm tra cuối: lô không được lấn vào bất kỳ mặt đường / vỉa hè nào (kể cả đường nội bộ)
  const allIdx = corridorIndex([...(options.avoidRoads || []), ...streets], 60);
  const clearOfRoads = cs => { const [a, b, c, d] = cs; const pts = [a, b, c, d, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2], [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2], [(d[0] + a[0]) / 2, (d[1] + a[1]) / 2], [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]];
    return pts.every(([x, z]) => !allIdx(x, z, -0.35)); };
  const FRONT = new Set(), fk = (x, z) => Math.floor(x / 8) + ',' + Math.floor(z / 8);

  // ----- 3) rải lô dọc các dải -----
  const OCC = new Set(), OC = 4, ok4 = (x, z) => Math.floor(x / OC) + ',' + Math.floor(z / OC);
  const occupy = (cs) => { const [a, b, c, d] = cs; for (let i = 0; i <= 1.0001; i += 0.25) for (let j = 0; j <= 1.0001; j += 0.25) { const x = a[0] + (b[0] - a[0]) * i + (d[0] - a[0]) * j, z = a[1] + (b[1] - a[1]) * i + (d[1] - a[1]) * j; OCC.add(ok4(x, z)); } };
  const fill = [], DBG = options.debug ? [] : null;
  for (const { id, type, P, H, ax, ux, uz, vx, vz, front, gap0, gapStep, streetW, strips } of layouts) {
    let placed = 0, tried = 0;
    for (const { v, D, g, single } of strips) {
      for (const facing of single ? [-1] : [-1, 1]) {                         // −1: mặt tiền nhìn về v nhỏ; +1: nhìn về v lớn
        const v0 = facing < 0 ? v : v + D + g;
        let u = ax.u0 + 2;
        while (u < ax.u1 - 4) {
          let F = front[0] + R() * (front[1] - front[0]);
          const k = Math.floor((u + F - gap0) / gapStep), gs = gap0 + k * gapStep;   // khe đường ngang thẳng hàng giữa các dãy
          if (k >= 0 && u + F > gs && u < gs + streetW) {
            const mu = gs + streetW / 2, mv = (facing < 0 ? v0 : v0 + D) - facing * D / 2;   // khe chỉ giữ nếu đường ngang thật sự còn ở đó
            if (allIdx(mu * ux + mv * vx, mu * uz + mv * vz, 0)) { u = gs + streetW; continue; }
          }
          // phần dư cuối dãy (trước khe đường ngang / cuối ô) không đủ 1 lô → nới lô này ra lấp kín, tránh hụt
          { const end = Math.min(ax.u1 - 2, k + 1 >= 0 && gap0 + (k + 1) * gapStep > u ? gap0 + (k + 1) * gapStep : 1e9), rest = end - u - F;
            if (rest > 0 && rest < front[0] * 0.8 && (end > ax.u1 - 3 || allIdx((end + streetW / 2) * ux + (v0 + D / 2) * vx, (end + streetW / 2) * uz + (v0 + D / 2) * vz, 0))) F += rest; }
          const fv = facing < 0 ? v0 : v0 + D;                        // mép mặt tiền (cố định); thử lô nông dần / hẹp dần nếu chạm mép ô
          let got = null;
          for (const [fF, fD] of [[F, D], [F, D * 0.82], [front[0] * 0.9, D], [front[0] * 0.9, D * 0.72]]) {
            const vb = facing < 0 ? fv + fD : fv - fD, va = Math.min(fv, vb), vbb = Math.max(fv, vb);
            const corners = [[u, va], [u + fF, va], [u + fF, vbb], [u, vbb]].map(([a, b]) => [a * ux + b * vx, a * uz + b * vz]);
            tried++;
            const fu = u + fF / 2, ox = facing * vx, oz = facing * vz;   // tâm mép mặt tiền, hướng ra đường
            const fpx = fu * ux + fv * vx, fpz = fu * uz + fv * vz, faces = [2, 4.5, 7].some(t => allIdx(fpx + ox * t, fpz + oz * t, 0.3));     // mặt tiền phải giáp một tuyến đường
            if (!faces) break;                                         // mặt tiền không ra đường → thu nhỏ cũng vô ích
            if (okLot(P, [...corners, [(corners[0][0] + corners[2][0]) / 2, (corners[0][1] + corners[2][1]) / 2]], H) && clearOfRoads(corners)) { got = { F: fF, D: fD, corners }; break; }
          }
          if (got) { const { F: gF, D: gD, corners } = got; placed += gF * gD; occupy(corners);
            const cx = (u + gF / 2) * ux + (fv - facing * gD / 2) * vx, cz = (u + gF / 2) * uz + (fv - facing * gD / 2) * vz;
            cur = bucket(type, cx, cz);
            // khung lô: gốc tại tâm mép mặt tiền, trục v hướng vào trong lô
            const fx = (u + gF / 2) * ux + fv * vx, fz = (u + gF / 2) * uz + fv * vz;
            const ivx = -facing * vx, ivz = -facing * vz;              // hướng từ mặt tiền vào sâu trong lô
            frame = { ox: fx, oz: fz, ux, uz, vx: ivx, vz: ivz, ang: Math.atan2(-uz, ux) };
            FRONT.add(fk(fx, fz));
            if (DBG) DBG.push([type === 'LK' ? 0 : 1, ...corners.flat().map(q => +q.toFixed(1)), +fx.toFixed(1), +fz.toFixed(1), +ivx.toFixed(3), +ivz.toFixed(3), id]);
            let cs = 0;   // lô góc: một cạnh bên giáp đường → vát góc phía đó
            const pr = type === 'LK' ? [0, 2.5, 5, 7.5] : [0, 3, 6, 9];
            for (const sd of [1, -1]) { const pu = sd > 0 ? u + gF + 1.5 : u - 1.5, pv = fv - facing * 2.5;
              if (pr.some(e => { const qu = pu + sd * e; return allIdx(qu * ux + pv * vx, qu * uz + pv * vz, 0.3); })) { cs = sd; break; } }
            if (cs) { stats.corner = (stats.corner || 0) + 1; if (DBG) DBG[DBG.length - 1].push(cs); }
            (type === 'LK' ? buildLK : buildBT)(gF, gD, cs, facing < 0 ? 1 : -1);
            stats[type]++;
            if (gF < F || gD < D) stats.trim = (stats.trim || 0) + 1;
            u += gF;
          } else u += 1.5;                                              // trượt từng 1,5 m thay vì bỏ trống cả lô
        }
      }
    }
    fill.push({ id, type, area: Math.abs(polyArea(P)), placed, tried, c: P[0] });
  }
  // bỏ đường nội bộ không có nhà nào quay mặt ra (đường thừa giữa bãi cỏ)
  for (let i = streets.length - 1; i >= 0; i--) {
    const st = streets[i], [a, b] = st.points, L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(L / 10)); let hit = 0;
    for (let q = 0; q < n; q++) { const t = (q + .5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, r = st.width / 2 + 5;
      let f = false; for (let dx = -r; dx <= r && !f; dx += 4) for (let dz = -r; dz <= r; dz += 4) if (FRONT.has(fk(x + dx, z + dz))) { f = true; break; } if (f) hit++; }
    if (hit / n < 0.15) streets.splice(i, 1);
  }
  FRONT.clear();
  stats.fill = fill; if (DBG) { stats.dbg = DBG; stats.ext = ext; stats.streets = streets; }

  // ----- 4) công trình công cộng (trường học / nhà văn hoá) trên các ô đất trống được bao bởi đường -----
  for (const cv of options.civic || []) {
    const P = cv.polygon; if (!P || P.length < 3) continue;
    const ax = longAxis(P); if (!ax) continue;
    const { ux, uz } = ax, vx = -uz, vz = ux, L = ax.u1 - ax.u0, Wd = ax.v1 - ax.v0;
    const at = (u, v) => [u * ux + v * vx, u * uz + v * vz];
    const inside = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].every(([a, b]) => { const [x, z] = at(a, b); return pointInPoly(x, z, P) && !avoid(x, z, 2) && !allIdx(x, z, 1); });
    { const [cx, cz] = at((ax.u0 + ax.u1) / 2, (ax.v0 + ax.v1) / 2); cur = bucket('CV', cx, cz); }
    const setFrame = (u, v) => { const [x, z] = at(u, v); frame = { ox: x, oz: z, ux, uz, vx, vz, ang: Math.atan2(-uz, ux) }; };
    // sân lát toàn khuôn viên (hình chữ nhật lớn nhất co dần cho lọt ô đất)
    let best = null;   // hình chữ nhật lớn nhất (dò tâm + tỉ lệ) lọt trong ô đất
    for (let a = 0.25; a <= 0.75001; a += 0.125) for (let b = 0.25; b <= 0.75001; b += 0.125) for (let ku = 0.9; ku > 0.3; ku -= 0.1) for (let kv = 0.9; kv > 0.3; kv -= 0.1) {
      const lu = L * ku, lv = Wd * kv, cu = ax.u0 + L * a, cvv = ax.v0 + Wd * b;
      if ((best && lu * lv <= best.A) || lu < 45 || lv < 35) continue;
      if (inside(cu - lu / 2, cvv - lv / 2, cu + lu / 2, cvv + lv / 2) && inside(cu - lu / 4, cvv - lv / 4, cu + lu / 4, cvv + lv / 4)) best = { A: lu * lv, bu0: cu - lu / 2, bu1: cu + lu / 2, bv0: cvv - lv / 2, bv1: cvv + lv / 2 };
    }
    if (!best) continue;
    const { bu0, bu1, bv0, bv1 } = best, BL = bu1 - bu0, BW = bv1 - bv0, uc = (bu0 + bu1) / 2;
    setFrame(uc, bv0); put('yard', 0, BW / 2, 0.02, BL, BW, 0.12, col.set(PAL.yard).clone());
    const wall = col.set(PAL.civic[Math.floor(R() * 3)]).clone(), roofC = col.set(PAL.civicRoof).clone();
    const floors = 3 + (R() < 0.5 ? 1 : 0), H = 4.2 * floors, dep = Math.min(16, BW * 0.3);
    const bar = (u, v, lu, lv) => {   // khối nhà: tâm (u, v) theo khung ô đất, lu dọc u, lv dọc v
      for (let a = -0.5; a <= 0.5001; a += 0.125) for (let b = -0.5; b <= 0.5001; b += 0.25) { const [x, z] = at(u + a * lu, v + b * lv); if (allIdx(x, z, 0.5)) return; }   // không đặt khối nhà đè lên đường
      if (DBG) DBG.push([2, ...[[u - lu / 2, v - lv / 2], [u + lu / 2, v - lv / 2], [u + lu / 2, v + lv / 2], [u - lu / 2, v + lv / 2]].flatMap(([a, b]) => at(a, b)).map(q => +q.toFixed(1)), 0, 0, 0, 0, -1]);
      setFrame(u, v - lv / 2);
      put('base', 0, lv / 2, 0.14, lu, lv, 4.2, col.set(PAL.stoneWarm).clone());
      put('body', 0, lv / 2, 4.34, lu, lv, H - 4.2, wall);
      put('cap', 0, lv / 2, H + 0.14, lu - 0.3, lv - 0.3, 0.3, roofC);
      put('glassShop', 0, -0.06, 0.5, lu * 0.8, 0.06, 3.2); put('glassUp', 0, -0.06, 4.8, lu * 0.86, 0.06, H - 5.4);
      setFrame(u, v + lv / 2); frame.vx = -vx; frame.vz = -vz; put('glassUp', 0, -0.06, 4.8, lu * 0.86, 0.06, H - 5.4);
    };
    const mainL = Math.min(BL - 16, 140);
    bar(uc, bv0 + 6 + dep / 2, mainL, dep);                                    // khối chính dọc cạnh dài
    const wingL = Math.min(BW * 0.55, 60);
    if (BW > 60) { bar(uc - mainL / 2 + dep / 2, bv0 + 6 + dep + wingL / 2, dep, wingL); if (BL > 120) bar(uc + mainL / 2 - dep / 2, bv0 + 6 + dep + wingL / 2, dep, wingL); }
    // sân thể thao: cỏ + đường chạy
    const fu = Math.min(BL - 50, 90), fv = Math.min(BW - dep - 30, 50);
    if (fu > 30 && fv > 20) { setFrame(uc + (BL > 120 ? 0 : dep), bv1 - 8 - fv); put('field', 0, fv / 2, 0.15, fu + 6, fv + 6, 0.06, col.set(PAL.track).clone()); put('field', 0, fv / 2, 0.2, fu, fv, 0.06, col.set(PAL.field).clone()); }
    // hàng cây quanh khuôn viên
    for (let u = bu0 + 4; u < bu1 - 2; u += 9) for (const v of [bv0 + 2.5, bv1 - 2.5]) { const [x, z] = at(u, v); trees.push([+x.toFixed(1), +z.toFixed(1)]); }
    for (let v = bv0 + 10; v < bv1 - 6; v += 9) for (const u of [bu0 + 2.5, bu1 - 2.5]) { const [x, z] = at(u, v); trees.push([+x.toFixed(1), +z.toFixed(1)]); }
    stats.CV++;
  }

  // ----- 5) cây xanh lấp phần đất còn trống trong ô phố (không đè lô, không đè đường) -----
  {
    const stIdx = corridorIndex(streets);
    for (const { P, H, ax, ux, uz, vx, vz } of layouts) {
      for (let u = ax.u0 + 4; u < ax.u1 - 2; u += 10) for (let v = ax.v0 + 4; v < ax.v1 - 2; v += 10) {
        const uu = u + (R() - .5) * 5, vv = v + (R() - .5) * 5, x = uu * ux + vv * vx, z = uu * uz + vv * vz;
        if (!pointInPoly(x, z, P) || (H && H.some(h => pointInPoly(x, z, h))) || avoid(x, z, 3) || stIdx(x, z, 2.5) || excl.some(e => Math.hypot(x - e.center[0], z - e.center[1]) < e.radius)) continue;
        let free = true; for (let i = -1; i <= 1 && free; i++) for (let j = -1; j <= 1; j++) if (OCC.has(ok4(x + i * OC, z + j * OC))) { free = false; break; }
        if (free && R() < 0.62) trees.push([+x.toFixed(1), +z.toFixed(1)]);
      }
    }
  }

  // ----- nhà liền kề / shophouse 4–5 tầng -----
  function buildLK(F, D, cs = 0, fz = 1) {
    const floors = R() < 0.55 ? 4 : 5, H1 = 4.2, Hu = 3.4 + R() * 0.2, H = H1 + (floors - 1) * Hu;
    const setF = 2.5 + R() * 0.8, setB = 1.2 + R() * 0.6, BD = D - setF - setB;   // mật độ ~75–85 %
    const wall = col.set(PAL.wall[Math.floor(R() * 3)]).clone();
    const stone = col.set(R() < 0.5 ? PAL.stoneDark : PAL.stoneWarm).clone();
    const roofC = col.set(PAL.roofLK[Math.floor(R() * 3)]).clone();
    const W = F - 0.04;                                                         // khe 4 cm giữa các căn
    put('yard', 0, D / 2, 0.02, F, D, 0.12, col.set(PAL.yard).offsetHSL(0, 0, (R() - .5) * .03).clone());   // sân trước / sau lát đá
    const c = cs ? Math.min(3.5, W * 0.45, BD * 0.3) : 0;                       // lô góc: vát góc nhà phía giáp đường
    const box3 = chamfered(c, cs, fz);
    const gW = W - c, gU = -cs * c / 2;                                          // mặt kính / ban công lùi khỏi góc vát
    box3('base', setF + 0.6, BD - 0.6, 0, H1, W, stone);       // khối đế lùi 0.6 m tạo hiên
    put('glassShop', gU, setF + 0.6 - 0.12, 0.25, gW - 0.8, 0.06, H1 - 0.55);       // cửa kính kịch trần (cách mặt đá 9 cm)
    box3('body', setF, BD, H1, H - H1, W, wall);
    box3('cap', setF + 0.15, BD - 0.3, H, 0.25, W - 0.3, roofC);                 // sàn mái tông đá/bê tông ấm
    put('glassUp', gU, setF - 0.12, H1 + 0.35, gW * 0.62, 0.06, H - H1 - 0.9);
    // tum thang nhỏ, lệch về một bên + giếng trời kính → nhịp khối mái
    const tumD = Math.min(5, BD * 0.32), tumW = Math.max(2.4, W * 0.55), tumU = (W - tumW) / 2 * (R() < 0.5 ? 1 : -1) * 0.8;
    put('tum', tumU, setF + BD * 0.42 + tumD / 2, H + 0.25, tumW, tumD, 2.7, wall);
    put('cap', tumU, setF + BD * 0.42 + tumD / 2, H + 2.95, tumW + 0.3, tumD + 0.3, 0.18, roofC);
    put('sky', -tumU * 0.9, setF + BD * 0.72, H + 0.25, Math.min(2.2, W * 0.4), Math.min(3, BD * 0.18), 0.35);
    // ban công giật cấp + lan can kính
    for (let f = 1; f < floors; f += 2) {
      const y = H1 + (f - 1) * Hu, dep = 1.1 + (f % 4 === 1 ? 0.3 : 0);
      put('balcony', gU, setF - dep / 2 - 0.1, y - 0.2, gW * 0.86, dep, 0.2);
      put('rail', gU, setF - dep - 0.05, y, gW * 0.86, 0.04, 1.1);
    }
    put('louver', cs ? -cs * (W / 2 - 0.25) : (W / 2 - 0.25) * (R() < .5 ? 1 : -1), setF - 0.35, H1, 0.22, 0.6, H - H1 - 0.2);
    put('wood', -W * 0.36, setF - 0.1, H1 + 0.3, 0.9, 0.08, H - H1 - 1.2);
  }

  // khối hộp (tâm u0, từ v0 sâu dep) có thể vát góc trước phía cs với cạnh vát c; chỉ dùng cho part có bản w_ (base/body/cap)
  function chamfered(c, cs, fz) {
    return (part, v0, dep, y, h, wd, color, u0 = 0) => {
      if (!c) { put(part, u0, v0 + dep / 2, y, wd, dep, h, color); return; }
      const cc = Math.min(c, dep * 0.6, wd * 0.6);
      put(part, u0, v0 + cc + (dep - cc) / 2, y, wd, dep - cc, h, color);
      put(part, u0 - cs * cc / 2, v0 + cc / 2, y, wd - cc, cc, h, color);
      put(`w_${part}_${cs}_${fz}`, u0 + cs * (wd / 2 - cc / 2), v0 + cc / 2, y, cc, cc, h, color);
    };
  }

  // ----- biệt thự 3–3.5 tầng -----
  function buildBT(F, D, cs = 0, fz = 1) {
    const half = R() < 0.4, floors = 3, H = 3.9 * floors + (half ? 1.8 : 0);
    const setF = 4 + R(), setB = 3, side = 1.6, BW = F - 2 * side, BD = D - setF - setB;
    const wall = col.set(PAL.wall[Math.floor(R() * 3)]).clone();
    const c = cs ? Math.min(4.5, BW * 0.4, BD * 0.3) : 0;                     // lô góc: vát góc nhà phía giáp đường
    const box3 = chamfered(c, cs, fz), gW = BW - c, gU = -cs * c / 2;
    put('yard', 0, D / 2, 0.02, F, D, 0.1, col.set(PAL.yardBT).clone());
    put('lawn', 0, D / 2, 0.12, F - 0.3, D - 0.3, 0.05);
    box3('base', setF, BD, 0, 3.9, BW, col.set(PAL.stoneWarm).clone());
    box3('body', setF, BD, 3.9, H - 3.9, BW, wall);
    put('glassShop', gU - gW * 0.12, setF - 0.12, 0.3, gW * 0.6, 0.06, 3.2);                 // cửa kính khổ lớn mặt trước
    put('glassUp', gU, setF - 0.12, 4.3, gW * 0.7, 0.06, H - 5.2);
    const cu = cs ? -cs * BW * 0.3 : BW * 0.3;                                           // sảnh về phía không vát
    put('canopy', cu, setF - 1.1, 3.0, BW * 0.32, 2.2, 0.18);                           // mái hiên sảnh
    put('rail', gU, setF - 1.05, 3.9 + 0.2, gW * 0.7, 0.04, 1.1);
    put('balcony', gU, setF - 0.55, 3.9 - 0.2, gW * 0.72, 1.0, 0.2);
    const roofC = col.set(PAL.roofBT[R() < 0.6 ? 0 : 1]).clone();                            // ngói xám than / nâu trầm
    if (!cs && R() < 0.5) put('pitched', 0, setF + BD / 2, H, BW + 1.2, BD + 1.2, 2.6, roofC);    // mái dốc nhẹ
    else box3('cap', setF - 1.0, BD + 2.0, H, 0.35, BW + 2.4, roofC);                      // mái bằng đua rộng (lô góc: vát theo thân nhà)
    put('louver', cs ? -cs * (BW / 2 - 0.2) : BW / 2 - 0.2, setF - 0.3, 3.9, 0.2, 0.5, H - 4.2);
    // hàng rào thấp bao quanh lô; lô góc: rào cắt vát theo góc đường
    const fc = cs ? Math.min(5, F * 0.35, D * 0.3) : 0, f0 = cs > 0 ? -F / 2 + 0.1 : -F / 2 + 0.1 + fc, f1 = cs > 0 ? F / 2 - 0.1 - fc : F / 2 - 0.1;
    put('fence', (f0 + f1) / 2, 0.1, 0, f1 - f0, 0.15, 1.2); put('fence', 0, D - 0.1, 0, F - 0.2, 0.15, 1.2);
    put('fence', -F / 2 + 0.1, cs < 0 ? (fc + D) / 2 : D / 2, 0, 0.15, cs < 0 ? D - 0.2 - fc : D - 0.2, 1.2);
    put('fence', F / 2 - 0.1, cs > 0 ? (fc + D) / 2 : D / 2, 0, 0.15, cs > 0 ? D - 0.2 - fc : D - 0.2, 1.2);
    if (cs) put('fence', cs * (F / 2 - 0.1 - fc / 2), 0.1 + fc / 2, 0, 0.15, fc * Math.SQRT2, 1.2, null, cs * fz * Math.PI / 4);
  }

  // ----- tạo InstancedMesh cho từng cụm -----
  const chunks = [];
  for (const b of buckets.values()) {
    const g = new THREE.Group(); g.position.set(0, 0, 0); g.userData = { cx: b.cx, cz: b.cz, detail: [] };
    for (const [name, p] of Object.entries(b.parts)) {
      const def = PARTS[name];
      const n = p.m.length / 16;
      const im = new THREE.InstancedMesh(def.geo, mats[def.mat], n);
      im.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(p.m), 16);
      if (p.hasC) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(p.c), 3);
      p.m = p.c = null;
      for (const a of [im.instanceMatrix, im.instanceColor]) if (a) a.onUpload(function () { this.array = null; });
      im.castShadow = def.shadow; im.receiveShadow = def.shadow || name === 'lawn';
      im.computeBoundingSphere();
      g.add(im); if (def.lod) g.userData.detail.push(im);
    }
    layers[b.type].add(g); chunks.push(g);
  }
  buckets.clear(); layouts.length = 0; OCC.clear();   // giải phóng bộ đệm tạm

  return {
    group, streets, stats, trees,
    setNightMode(isNight) {
      mats.glassUp.emissiveIntensity = isNight ? 1.25 : 0;
      mats.glassShop.emissiveIntensity = isNight ? 1.1 : 0;
    },
    setVisible(type, v) { if (layers[type]) layers[type].visible = !!v; },
    /** LOD: ẩn cấu kiện nhỏ (ban công, lan can, lam, tum, hàng rào…) ở các cụm xa hơn detailDistance */
    update(camera, detailDistance = 1400) {
      const p = camera.position; group.updateWorldMatrix(true, false);
      const s = group.matrixWorld.getMaxScaleOnAxis(), e = group.matrixWorld.elements;
      for (const c of chunks) { const dx = c.userData.cx * s + e[12] - p.x, dz = c.userData.cz * s + e[14] - p.z; const near = Math.hypot(dx, dz, p.y) < detailDistance; for (const m of c.userData.detail) m.visible = near; }
    },
    dispose() { group.traverse(o => o.isInstancedMesh && o.dispose()); box.dispose(); prism.dispose(); for (const m of Object.values(mats)) { m.map?.dispose(); m.emissiveMap?.dispose(); m.dispose(); } },
  };
}

/* ---- Ví dụ ghép vào sa bàn ----
import { createTrongDongStadium } from './trong-dong-stadium.js';
import { createLowRiseZones } from './low-rise-zones.js';
const parcels = await (await fetch('data/khu-b-parcels.json')).json();   // [{ type:'LK'|'BT', polygon:[[x,z],...] }] – tọa độ m quanh tâm SVĐ
const lowRise = createLowRiseZones({ parcels, exclude: [{ center: [0, 0], radius: 280 }] }); // bỏ trống quảng trường SVĐ
scene.add(lowRise.group);                                  // không truyền parcels → bố cục mặc định 2 cụm LK Bắc/Nam + cụm BT
const stadium = createTrongDongStadium(); scene.add(stadium.group);
renderer.setAnimationLoop(() => { lowRise.update(camera); stadium.update(1 / 60); renderer.render(scene, camera); });
// đêm: stadium.setNightMode(true); lowRise.setNightMode(true);
*/
