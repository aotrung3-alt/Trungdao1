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
  wall: ['#EDE9E2', '#D8DAD9', '#C5C8CC'], stoneDark: '#5C6066', stoneWarm: '#B5A894',
  alu: '#2B2F36', wood: '#7A5334', glass: '#1D3242', rail: '#BBD0DC', roof: '#8B9097', tile: '#3A3F47',
  lawn: '#4B7F42', fence: '#E3E0DA', litUp: '#FFD080', litShop: '#FFF2CC',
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
  const avoid = corridorIndex(options.avoidRoads || []);
  const excl = options.exclude || [{ center: [0, 0], radius: 280 }];
  const CHUNK = options.chunkSize ?? 600;
  const R = rng(seed);
  const group = new THREE.Group(); group.name = 'LowRiseZones';
  const layers = { LK: new THREE.Group(), BT: new THREE.Group() }; group.add(layers.LK, layers.BT);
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
  keep('roof', new THREE.MeshStandardMaterial({ color: PAL.roof, roughness: 0.90, metalness: 0.02 }));
  keep('tile', new THREE.MeshStandardMaterial({ color: PAL.tile, roughness: 0.65, metalness: 0.12, side: THREE.DoubleSide }));
  keep('lawn', new THREE.MeshStandardMaterial({ map: lawnTex(), roughness: 0.94 }));
  keep('fence', new THREE.MeshStandardMaterial({ color: PAL.fence, roughness: 0.8 }));
  // mỗi instance kính dịch tọa độ texture theo gl_InstanceID → các căn sáng đèn khác nhau
  for (const k of ['glassUp', 'glassShop']) mats[k].onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_INSTANCING\n vec2 iOff = fract(vec2(float(gl_InstanceID) * 0.6180339, float(gl_InstanceID) * 0.3819660));\n #ifdef USE_EMISSIVEMAP\n vEmissiveMapUv += floor(iOff * 8.0) / 8.0;\n #endif\n#endif');
  };

  const box = new THREE.BoxGeometry(1, 1, 1), prism = prismGeo();
  const PARTS = {
    body: { geo: box, mat: 'wall', shadow: true, lod: 0 }, base: { geo: box, mat: 'stone', shadow: true, lod: 0 }, cap: { geo: box, mat: 'roof', shadow: true, lod: 0 },
    pitched: { geo: prism, mat: 'tile', shadow: true, lod: 0 }, flatroof: { geo: box, mat: 'roof', shadow: true, lod: 0 },
    tum: { geo: box, mat: 'wall', shadow: true, lod: 1 }, glassUp: { geo: box, mat: 'glassUp', shadow: false, lod: 0 }, glassShop: { geo: box, mat: 'glassShop', shadow: false, lod: 0 },
    balcony: { geo: box, mat: 'roof', shadow: true, lod: 1 }, rail: { geo: box, mat: 'rail', shadow: false, lod: 1 }, louver: { geo: box, mat: 'alu', shadow: true, lod: 1 },
    wood: { geo: box, mat: 'wood', shadow: false, lod: 1 }, canopy: { geo: box, mat: 'alu', shadow: true, lod: 1 }, fence: { geo: box, mat: 'fence', shadow: false, lod: 1 }, lawn: { geo: box, mat: 'lawn', shadow: false, lod: 1 },
  };

  // ----- thu thập instance theo (loại, cụm, cấu kiện) -----
  const buckets = new Map(); // key type|chunk → { cx, cz, parts: { name: { m: [], c: [] } } }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  let cur = null, frame = null;
  const bucket = (type, x, z) => { const k = type + '|' + Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK); let b = buckets.get(k); if (!b) buckets.set(k, b = { type, cx: (Math.floor(x / CHUNK) + .5) * CHUNK, cz: (Math.floor(z / CHUNK) + .5) * CHUNK, parts: {} }); return b; };
  // đặt hộp theo khung lô: (u dọc mặt tiền, v vuông góc – hướng ra đường là −v), y đáy, kích thước
  const put = (part, u, v, y, su, sv, sy, color) => {
    const { ox, oz, ux, uz, vx, vz, ang } = frame;
    V.set(ox + ux * u + vx * v, y + sy / 2, oz + uz * u + vz * v);
    if (part === 'pitched') V.y = y;
    Q.setFromAxisAngle(Y, ang); Sc.set(su, sy, sv); M.compose(V, Q, Sc);
    const p = cur.parts[part] || (cur.parts[part] = { m: [], c: [] });
    p.m.push(M.clone()); p.c.push(color || null);
  };

  const stats = { LK: 0, BT: 0 };
  const okLot = (P, pts) => pts.every(([x, z]) => pointInPoly(x, z, P) && !avoid(x, z, 1.5) && !excl.some(e => Math.hypot(x - e.center[0], z - e.center[1]) < e.radius));

  for (const pc of parcels) {
    const type = pc.type === 'BT' ? 'BT' : 'LK';            // 'SH' (shophouse) dựng như liền kề
    const P = pc.polygon; if (!P || P.length < 3) continue;
    const ax = longAxis(P); if (!ax) continue;
    const { ux, uz } = ax, vx = -uz, vz = ux;
    const front = type === 'LK' ? [5, 7] : [9, 12], depthR = type === 'LK' ? [15, 20] : [16, 18];
    const streetW = type === 'LK' ? 13 : 15, crossEvery = type === 'LK' ? 140 : 110;
    const gap0 = ax.u0 + 2 + crossEvery, gapStep = crossEvery + streetW;
    // các dải lô đôi (quay lưng vào nhau) xen đường nội khu song song cạnh dài
    let v = ax.v0 + 2;
    while (v < ax.v1 - 10) {
      const D = depthR[0] + R() * (depthR[1] - depthR[0]);
      for (const facing of [-1, 1]) {                         // −1: mặt tiền nhìn về v nhỏ; +1: nhìn về v lớn
        const v0 = facing < 0 ? v : v + D;
        let u = ax.u0 + 2;
        while (u < ax.u1 - 4) {
          const F = front[0] + R() * (front[1] - front[0]);
          const k = Math.floor((u + F - gap0) / gapStep), gs = gap0 + k * gapStep;   // khe đường ngang thẳng hàng giữa các dãy
          if (k >= 0 && u + F > gs && u < gs + streetW) { u = gs + streetW; continue; }
          const vc = v0 + D / 2;
          const corners = [[u, v0], [u + F, v0], [u + F, v0 + D], [u, v0 + D]].map(([a, b]) => [a * ux + b * vx, a * uz + b * vz]);
          if (okLot(P, corners)) {
            const cx = (u + F / 2) * ux + vc * vx, cz = (u + F / 2) * uz + vc * vz;
            cur = bucket(type, cx, cz);
            // khung lô: gốc tại tâm mép mặt tiền, trục v hướng vào trong lô
            const fx = (u + F / 2) * ux + (facing < 0 ? v0 : v0 + D) * vx, fz = (u + F / 2) * uz + (facing < 0 ? v0 : v0 + D) * vz;
            const ivx = -facing * vx, ivz = -facing * vz;              // hướng từ mặt tiền vào sâu trong lô
            frame = { ox: fx, oz: fz, ux, uz, vx: ivx, vz: ivz, ang: Math.atan2(-uz, ux) };
            (type === 'LK' ? buildLK : buildBT)(F, D);
            stats[type]++;
          }
          u += F;
        }
      }
      v += 2 * D;
      // đường nội khu (tim đường) chạy dọc cạnh dài
      const sv = v + streetW / 2, seg = []; let run = [];
      for (let u = ax.u0; u <= ax.u1; u += 10) { const x = u * ux + sv * vx, z = u * uz + sv * vz; if (pointInPoly(x, z, P)) run.push([+x.toFixed(1), +z.toFixed(1)]); else { if (run.length > 3) seg.push(run); run = []; } }
      if (run.length > 3) seg.push(run);
      for (const s of seg) streets.push({ width: streetW, points: [s[0], s[s.length - 1]], hasMedian: false, hasCrosswalk: true, kind: type });
      v += streetW;
    }
    // đường ngang nội khu (theo bước crossEvery)
    for (let u = gap0 + streetW / 2; u < ax.u1 - 20; u += gapStep) {
      let run = [];
      for (let vv = ax.v0; vv <= ax.v1; vv += 8) { const x = u * ux + vv * vx, z = u * uz + vv * vz; if (pointInPoly(x, z, P)) run.push([+x.toFixed(1), +z.toFixed(1)]); else if (run.length) break; }
      if (run.length > 4) streets.push({ width: streetW, points: [run[0], run[run.length - 1]], hasMedian: false, hasCrosswalk: true, kind: type });
    }
  }

  // ----- nhà liền kề / shophouse 4–5 tầng -----
  function buildLK(F, D) {
    const floors = R() < 0.55 ? 4 : 5, H1 = 4.2, Hu = 3.4 + R() * 0.2, H = H1 + (floors - 1) * Hu;
    const setF = 2.5 + R() * 0.8, setB = 1.2 + R() * 0.6, BD = D - setF - setB;   // mật độ ~75–85 %
    const wall = col.set(PAL.wall[Math.floor(R() * 3)]).clone();
    const stone = col.set(R() < 0.5 ? PAL.stoneDark : PAL.stoneWarm).clone();
    const W = F - 0.04;                                                         // khe 4 cm giữa các căn
    put('base', 0, setF + 0.6 + (BD - 0.6) / 2, 0, W, BD - 0.6, H1, stone);       // khối đế lùi 0.6 m tạo hiên
    put('glassShop', 0, setF + 0.6 - 0.12, 0.25, W - 0.8, 0.06, H1 - 0.55);       // cửa kính kịch trần (cách mặt đá 9 cm)
    put('body', 0, setF + BD / 2, H1, W, BD, H - H1, wall);
    put('cap', 0, setF + BD / 2, H, W - 0.3, BD - 0.3, 0.25);
    put('glassUp', 0, setF - 0.12, H1 + 0.35, W * 0.62, 0.06, H - H1 - 0.9);
    const tumD = Math.min(6, BD * 0.4);
    put('tum', 0, setF + BD * 0.45 + tumD / 2, H, W - 1.2, tumD, 3.0, wall);
    // ban công giật cấp + lan can kính
    for (let f = 1; f < floors; f += 2) {
      const y = H1 + (f - 1) * Hu, dep = 1.1 + (f % 4 === 1 ? 0.3 : 0);
      put('balcony', 0, setF - dep / 2 - 0.1, y - 0.2, W * 0.86, dep, 0.2);
      put('rail', 0, setF - dep - 0.05, y, W * 0.86, 0.04, 1.1);
    }
    put('louver', (W / 2 - 0.25) * (R() < .5 ? 1 : -1), setF - 0.35, H1, 0.22, 0.6, H - H1 - 0.2);
    put('wood', -W * 0.36, setF - 0.1, H1 + 0.3, 0.9, 0.08, H - H1 - 1.2);
  }

  // ----- biệt thự 3–3.5 tầng -----
  function buildBT(F, D) {
    const half = R() < 0.4, floors = 3, H = 3.9 * floors + (half ? 1.8 : 0);
    const setF = 4 + R(), setB = 3, side = 1.6, BW = F - 2 * side, BD = D - setF - setB;
    const wall = col.set(PAL.wall[Math.floor(R() * 3)]).clone();
    put('lawn', 0, D / 2, 0, F - 0.3, D - 0.3, 0.05);
    put('base', 0, setF + BD / 2, 0, BW, BD, 3.9, col.set(PAL.stoneWarm).clone());
    put('body', 0, setF + BD / 2, 3.9, BW, BD, H - 3.9, wall);
    put('glassShop', -BW * 0.12, setF - 0.12, 0.3, BW * 0.6, 0.06, 3.2);                 // cửa kính khổ lớn mặt trước
    put('glassUp', 0, setF - 0.12, 4.3, BW * 0.7, 0.06, H - 5.2);
    put('canopy', BW * 0.3, setF - 1.1, 3.0, BW * 0.32, 2.2, 0.18);                     // mái hiên sảnh
    put('rail', 0, setF - 1.05, 3.9 + 0.2, BW * 0.7, 0.04, 1.1);
    put('balcony', 0, setF - 0.55, 3.9 - 0.2, BW * 0.72, 1.0, 0.2);
    if (R() < 0.5) put('pitched', 0, setF + BD / 2, H, BW + 1.2, BD + 1.2, 2.6);           // mái dốc nhẹ ngói xám than
    else put('flatroof', 0, setF + BD / 2, H, BW + 2.4, BD + 2.0, 0.35);                   // mái bằng đua rộng
    put('louver', BW / 2 - 0.2, setF - 0.3, 3.9, 0.2, 0.5, H - 4.2);
    // hàng rào thấp bao quanh lô
    put('fence', 0, 0.1, 0, F - 0.2, 0.15, 1.2); put('fence', 0, D - 0.1, 0, F - 0.2, 0.15, 1.2);
    put('fence', -F / 2 + 0.1, D / 2, 0, 0.15, D - 0.2, 1.2); put('fence', F / 2 - 0.1, D / 2, 0, 0.15, D - 0.2, 1.2);
  }

  // ----- tạo InstancedMesh cho từng cụm -----
  const chunks = [];
  for (const b of buckets.values()) {
    const g = new THREE.Group(); g.position.set(0, 0, 0); g.userData = { cx: b.cx, cz: b.cz, detail: [] };
    for (const [name, p] of Object.entries(b.parts)) {
      const def = PARTS[name];
      const im = new THREE.InstancedMesh(def.geo, mats[def.mat], p.m.length);
      p.m.forEach((m, i) => im.setMatrixAt(i, m));
      if (p.c.some(c => c)) p.c.forEach((c, i) => im.setColorAt(i, c || new THREE.Color(1, 1, 1)));
      im.castShadow = def.shadow; im.receiveShadow = def.shadow || name === 'lawn';
      im.computeBoundingSphere();
      g.add(im); if (def.lod) g.userData.detail.push(im);
    }
    layers[b.type].add(g); chunks.push(g);
  }

  return {
    group, streets, stats,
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
