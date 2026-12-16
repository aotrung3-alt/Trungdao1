// Kiểm tra kỹ thuật các GLB: đọc lại đúng file đã xuất (không dùng dữ liệu nội bộ của bộ sinh).
//  1. Tam giác suy biến
//  2. Mặt trùng / gần trùng cùng hướng chồng lên nhau (gây z-fighting) — khác vật liệu hoặc cùng vật liệu
//  3. Vật liệu cùng tên phải cùng thông số ở mọi file
//  4. Lắp ghép: cao độ gờ ngang liên tục qua các mối nối, mép nối trùng khít
// Chạy: node tools/audit.mjs
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import fs from 'node:fs';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
THREE.Mesh.prototype.raycast = acceleratedRaycast;
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'glb/manifest.json'), 'utf8'));
const loader = new GLTFLoader();
const load = f => new Promise((res, rej) => {
  const b = fs.readFileSync(path.join(ROOT, f));
  loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', g => res(g.scene), rej);
});

// ---- hình học 2D: diện tích giao của 2 tam giác lồi (Sutherland–Hodgman)
function clip(subject, clipPoly) {
  let out = subject;
  for (let i = 0; i < clipPoly.length; i++) {
    const A = clipPoly[i], B = clipPoly[(i + 1) % clipPoly.length];
    const inside = p => (B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0]) > 1e-9;
    const inter = (p, q) => {
      const a1 = B[1] - A[1], b1 = A[0] - B[0], c1 = a1 * A[0] + b1 * A[1];
      const a2 = q[1] - p[1], b2 = p[0] - q[0], c2 = a2 * p[0] + b2 * p[1];
      const det = a1 * b2 - a2 * b1;
      return [(b2 * c1 - b1 * c2) / det, (a1 * c2 - a2 * c1) / det];
    };
    const inp = out; out = [];
    for (let j = 0; j < inp.length; j++) {
      const P = inp[j], Q = inp[(j + 1) % inp.length];
      if (inside(Q)) { if (!inside(P)) out.push(inter(P, Q)); out.push(Q); }
      else if (inside(P)) out.push(inter(P, Q));
    }
    if (!out.length) break;
  }
  return out;
}
const area2 = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
const ccw = t => (area2(t) < 0 ? [t[0], t[2], t[1]] : t);

function triangles(scene, onlyVisible = true) {
  const T = [];
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isMesh) return;
    let vis = true; for (let p = o; p; p = p.parent) if (p.visible === false) vis = false;
    if (onlyVisible && !vis) return;
    const g = o.geometry, pos = g.attributes.position, idx = g.index;
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      const v = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(o.matrixWorld));
      let inst = o; while (inst.parent && !inst.userData.mgc_module) inst = inst.parent;
      T.push({ v, mat: o.material.name, mesh: o.name, inst: inst.uuid });
    }
  });
  return T;
}

function zfight(T, tolD = 0.004, minArea = 2e-4) {
  // nhóm theo pháp tuyến lượng tử hoá, rồi so các mặt phẳng cách nhau < tolD
  const groups = new Map(); let degenerate = 0;
  for (const t of T) {
    const n = new THREE.Vector3().subVectors(t.v[1], t.v[0]).cross(new THREE.Vector3().subVectors(t.v[2], t.v[0]));
    const a = n.length() / 2;
    if (a < 1e-7) { degenerate++; continue; }
    n.normalize();
    t.n = n; t.d = n.dot(t.v[0]); t.area = a;
    const key = [n.x, n.y, n.z].map(c => Math.round(c * 200)).join(',');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }
  const hits = [];
  for (const G of groups.values()) {
    if (G.length < 2) continue;
    G.sort((a, b) => a.d - b.d);
    const n = G[0].n, u = new THREE.Vector3(), w = new THREE.Vector3();
    u.copy(Math.abs(n.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).cross(n).normalize(); w.crossVectors(n, u);
    const p2 = t => t.p2 || (t.p2 = ccw(t.v.map(p => [p.dot(u), p.dot(w)])));
    const bb = t => t.bb || (t.bb = (() => { const P = p2(t); return [Math.min(...P.map(p => p[0])), Math.max(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[1]))]; })());
    for (let i = 0; i < G.length; i++) {
      for (let j = i + 1; j < G.length && G[j].d - G[i].d < tolD; j++) {
        const A = bb(G[i]), B = bb(G[j]);
        if (A[1] <= B[0] + 1e-6 || B[1] <= A[0] + 1e-6 || A[3] <= B[2] + 1e-6 || B[3] <= A[2] + 1e-6) continue;
        const I = clip(p2(G[i]), p2(G[j]));
        const ar = I.length >= 3 ? Math.abs(area2(I)) : 0;
        if (ar > minArea) hits.push({ a: G[i], b: G[j], area: ar, gap: G[j].d - G[i].d, inter: I, u: u.clone(), w: w.clone() });
      }
    }
  }
  return { hits, degenerate };
}

// Gộp toàn bộ tam giác thành một lưới BVH để bắn tia kiểm tra mặt trùng có lộ ra ngoài không.
function bvhOf(roots) {
  const geos = [];
  for (const r of roots) { r.updateMatrixWorld(true); r.traverse(o => {
    let vis = true; for (let p = o; p; p = p.parent) if (p.visible === false) vis = false;
    if (o.isMesh && vis) { const g = o.geometry.clone().applyMatrix4(o.matrixWorld); for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); geos.push(g.index ? g.toNonIndexed() : g); }
  }); }
  const g = mergeGeometries(geos); g.boundsTree = new MeshBVH(g);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
}
// Một cặp mặt trùng là "lộ" nếu từ tâm vùng chồng, đi theo pháp tuyến, có tia thoát ra xa (> 30 m) không bị che.
const DIRS = (() => { const d = []; for (let i = 0; i < 48; i++) { const z = 1 - (i + 0.5) / 48, r = Math.sqrt(1 - z * z), a = i * 2.39996; d.push(new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), z)); } return d; })();
function exposed(h, M) {
  const n = h.a.n, c = new THREE.Vector3();
  h.a.v.forEach(p => c.add(p)); c.multiplyScalar(1 / 3);
  // lấy tâm vùng giao thay vì tâm tam giác a
  const I = h.inter; if (I && I.length >= 3) { const u = h.u, w = h.w; let x = 0, y = 0; I.forEach(p => { x += p[0]; y += p[1]; }); x /= I.length; y /= I.length; c.copy(u).multiplyScalar(x).addScaledVector(w, y).addScaledVector(n, h.a.d); }
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  const rc = new THREE.Raycaster(); rc.firstHitOnly = true; rc.far = 30;
  const o = c.clone().addScaledVector(n, 0.003);
  if (o.y < -1e-4) return false;            // mặt đáy nằm trên mặt đất / mặt đỡ: không nhìn thấy
  for (const d of DIRS) { rc.set(o, d.clone().applyQuaternion(q)); if (!rc.intersectObject(M).length) return true; }
  return false;
}

function summarize(hits) {
  const by = new Map();
  for (const h of hits) {
    const k = [h.a.mat, h.b.mat].sort().join(' × ') + (h.gap < 1e-5 ? ' (trùng)' : ` (cách ${(h.gap * 1000).toFixed(1)} mm)`);
    const e = by.get(k) || { n: 0, area: 0, at: h.a.v[0] };
    e.n++; e.area += h.area; by.set(k, e);
    by.set(k, e);
  }
  return [...by.entries()].sort((a, b) => b[1].area - a[1].area);
}

let problems = 0;
const scenes = {};
console.log('== 1–2. Từng mô-đun: tam giác suy biến, mặt trùng cùng hướng (z-fighting)');
for (const m of man.modules) {
  const s = await load(m.file); scenes[m.id] = s;
  const T = triangles(s, false);
  const { hits, degenerate } = zfight(T);
  const cross = hits.filter(h => h.a.mat !== h.b.mat);
  const gnd = new THREE.Mesh(new THREE.BoxGeometry(200, 1, 200)); gnd.position.y = -0.5; gnd.updateMatrixWorld();
  const M = bvhOf([s, gnd]);
  const vis = cross.filter(h => exposed(h, M));
  console.log(`${m.id.padEnd(4)} tris=${T.length} suy biến=${degenerate} | mặt trùng: cùng vật liệu ${hits.length - cross.length} (không nhấp nháy), khác vật liệu ${cross.length}, trong đó LỘ RA NGOÀI ${vis.length}`);
  for (const [k, e] of summarize(vis).slice(0, 8)) console.log(`      ${k}: ${e.n} cặp, ${e.area.toFixed(3)} m², vd tại (${e.at.toArray().map(c => c.toFixed(2)).join(', ')})`);
  if (process.env.AUDIT_DEBUG) for (const h of vis.slice(0, 6)) console.log('        n=', h.a.n.toArray().map(c => c.toFixed(2)).join(','), 'a=', h.a.mat, h.a.v.map(p => p.toArray().map(c => c.toFixed(2)).join(',')).join(' | '), ' b=', h.b.mat, h.b.v.map(p => p.toArray().map(c => c.toFixed(2)).join(',')).join(' | '));
  problems += vis.length + degenerate;
}

console.log('\n== 3. Vật liệu cùng tên phải giống nhau ở mọi file');
const mats = new Map();
for (const [id, s] of Object.entries(scenes)) s.traverse(o => {
  if (!o.isMesh) return;
  const m = o.material;
  const sig = JSON.stringify([m.color.getHexString(), m.metalness, m.roughness, m.opacity, m.transparent, m.emissive.getHexString(), m.emissiveIntensity, m.side]);
  if (!mats.has(m.name)) mats.set(m.name, new Map());
  mats.get(m.name).set(sig, [...(mats.get(m.name).get(sig) || []), id]);
});
for (const [name, sigs] of mats) {
  const ok = sigs.size === 1;
  if (!ok) problems++;
  console.log(`${ok ? 'OK ' : 'LỆCH'} ${name}: ${[...new Set([...sigs.values()].flat())].join(', ')}`);
}

console.log('\n== 4. Lắp ghép nguyên khối (M3/M3C · 4×M1/M2 · M4/M4C) — mặt trùng tại mối nối');
const tower = new THREE.Group();
const clone = id => scenes[id].clone(true);
const J = (id, n) => scenes[id].getObjectByName(n);
function row(y, kS, kC, cap) {
  const a = clone(kS); a.position.y = y; if (cap) a.getObjectByName(cap).visible = false; tower.add(a);
  const jr = J(kS, 'JOIN_RIGHT').position;
  const c = clone(kC); c.position.set(jr.x, y, jr.z); tower.add(c);
  const je = J(kC, 'JOIN_END');
  const b = clone(kS); b.position.set(jr.x + je.position.x, y, jr.z + je.position.z); b.rotation.y = je.rotation.y; tower.add(b);
}
row(0, 'M3', 'M3C', 'M3_CAP_RIGHT');
let y = 5;
for (let i = 0; i < 4; i++) { row(y, 'M1', 'M2', 'M1_CAP_RIGHT'); y += 10.8; }
row(y, 'M4', 'M4C', null);
// khối lõi tòa giả lập (sa bàn) đóng phía sau các vỏ mặt đứng: sau lô gia (z < -1,9) và sau mặt xoay (x < 24,2)
const core = new THREE.Mesh(new THREE.BoxGeometry(24.2, y, 24.2), new THREE.MeshBasicMaterial({ name: 'CORE' }));
core.position.set(12.1, y / 2, -1.9 - 12.1);
const ground = new THREE.Mesh(new THREE.BoxGeometry(200, 1, 200), new THREE.MeshBasicMaterial({ name: 'GROUND' })); ground.position.y = -0.5;
tower.updateMatrixWorld(true);
const TT = triangles(tower, true);
const { hits: th } = zfight(TT);
const MT = bvhOf([tower, core, ground]);
const seamAll = th.filter(h => h.a.inst !== h.b.inst && h.a.mat !== h.b.mat);
const seam = seamAll.filter(h => exposed(h, MT));
const intra = th.filter(h => h.a.inst === h.b.inst && h.a.mat !== h.b.mat && exposed(h, MT));
console.log(`tổng tam giác hiển thị=${TT.length}; mặt trùng khác vật liệu ở mối nối=${seamAll.length}, LỘ RA NGOÀI=${seam.length}; trong mô-đun nhưng lộ khi đã lắp=${intra.length}`);
for (const [k, e] of summarize(intra).slice(0, 6)) console.log(`      [trong mô-đun] ${k}: ${e.n} cặp, ${e.area.toFixed(3)} m², vd tại (${e.at.toArray().map(c => c.toFixed(2)).join(', ')})`);
for (const [k, e] of summarize(seam).slice(0, 10)) console.log(`      ${k}: ${e.n} cặp, ${e.area.toFixed(3)} m², vd tại (${e.at.toArray().map(c => c.toFixed(2)).join(', ')})`);

console.log('\n== 5. Cao độ: đỉnh gờ ngang (mặt sàn) ở mặt thẳng và mặt cong phải trùng nhau');
const lv = id => { const ys = new Set(); triangles(scenes[id]).forEach(t => { if (t.mat === 'MGC_Wall_WarmGrey_Light' && t.v.every(p => Math.abs(p.y - t.v[0].y) < 1e-4)) ys.add(t.v[0].y.toFixed(3)); }); return [...ys].map(Number).sort((a, b) => a - b); };
const l1 = lv('M1'), l2 = lv('M2');
const tops = arr => arr.filter(v => arr.some(u => Math.abs(u - (v - 0.3)) < 1e-3));
console.log('M1 đỉnh gờ:', tops(l1).join(', '), '| M2 đỉnh gờ:', tops(l2).join(', '));
if (tops(l1).join() !== tops(l2).join()) problems++;

console.log(`\nKẾT LUẬN: ${problems === 0 && seam.length === 0 && intra.length === 0 ? 'KHÔNG phát hiện lỗi' : `cần xem lại (${problems} lỗi mô-đun đứng riêng, ${seam.length} cặp ở mối nối, ${intra.length} cặp lộ khi lắp)`}`);
