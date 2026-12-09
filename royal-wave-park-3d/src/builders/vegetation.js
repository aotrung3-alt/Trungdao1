import * as THREE from 'three';
import { offsetPolygon, sampleAlong, smoothClosed, rng } from '../geometry/polygon.js';
import { baseHeight } from './terrain.js';

// Cây dừa (4 biến thể) + cây cọ quạt (1 biến thể). Mỗi biến thể có 2 mức LOD.
// Toàn bộ cây là InstancedMesh; mỗi lần camera di chuyển, instance được phân lại vào bộ HI/LO theo khoảng cách
// → tổng cộng chỉ 10 draw call cho ~1.000 cây.

function pushTri(arr, col, a, b, c, ca, cb = ca, cc = ca) { arr.push(...a, ...b, ...c); col.push(...ca, ...cb, ...cc); }

function trunk(pos, col, { H, lean, r0, rings, seg, scar }) {
  const pts = []; for (let i = 0; i <= rings; i++) { const t = i / rings; pts.push([lean * t * t, H * t, lean * 0.15 * Math.sin(t * 3)]); }
  const ringV = pts.map(([x, y, z], i) => {
    const t = i / rings; const r = r0 * (1 - 0.38 * t) * (1 + (scar ? 0.08 * Math.sin(i * 2.7) : 0));
    return Array.from({ length: seg }, (_, k) => { const a = (k / seg) * Math.PI * 2; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; });
  });
  for (let i = 0; i < rings; i++) for (let k = 0; k < seg; k++) {
    const a = ringV[i][k], b = ringV[i][(k + 1) % seg], c = ringV[i + 1][k], d = ringV[i + 1][(k + 1) % seg];
    const s = 0.82 + 0.18 * ((i % 2) ? 1 : 0.7); const cl = [0.48 * s, 0.4 * s, 0.31 * s];
    pushTri(pos, col, a, c, b, cl); pushTri(pos, col, b, c, d, cl);
  }
  return pts[pts.length - 1];
}

function coconutFrond(pos, col, top, { len, ang, lift, droop, leaflets, detail, rnd }) {
  const dir = [Math.cos(ang), 0, Math.sin(ang)]; const side = [-dir[2], 0, dir[0]];
  const P = (u) => [top[0] + dir[0] * len * u, top[1] + len * (lift * u - droop * u * u), top[2] + dir[2] * len * u];
  const N = detail ? leaflets : 3;
  const g0 = [0.12, 0.3, 0.07], g1 = [0.2, 0.42, 0.1], g2 = [0.42, 0.47, 0.17];
  for (let i = 0; i < N; i++) {
    const u0 = 0.08 + (i / N) * 0.9, u1 = 0.08 + ((i + 1) / N) * 0.9; const a = P(u0), b = P(u1);
    const lw = (detail ? 1.2 : 1.35) * Math.sin(Math.PI * Math.min(1, u0 * 1.15)) + 0.12; const dropL = detail ? 0.45 : 0.3;
    const cA = i / N > 0.75 ? g2 : (rnd() > 0.5 ? g0 : g1);
    for (const sd of [1, -1]) {
      const tip = [a[0] + side[0] * sd * lw + dir[0] * 0.7, a[1] - dropL * lw, a[2] + side[2] * sd * lw + dir[2] * 0.7];
      if (detail) pushTri(pos, col, a, b, tip, cA, cA, [cA[0] * 1.15, cA[1] * 1.1, cA[2]]);
      else { const tip2 = [b[0] + side[0] * sd * lw * 0.8, b[1] - dropL * lw, b[2] + side[2] * sd * lw * 0.8]; pushTri(pos, col, a, b, tip, cA); pushTri(pos, col, b, tip2, tip, cA); }
    }
  }
  if (detail) { // gân lá
    const r = 0.04; for (let i = 0; i < N; i++) { const a = P(0.08 + (i / N) * 0.9), b = P(0.08 + ((i + 1) / N) * 0.9); pushTri(pos, col, [a[0], a[1] + r, a[2]], [b[0], b[1] + r, b[2]], [a[0], a[1] - r, a[2]], [0.5, 0.5, 0.25]); }
  }
}

function fanFrond(pos, col, top, { len, ang, lift, rnd }) {
  const dir = [Math.cos(ang), 0, Math.sin(ang)]; const side = [-dir[2], 0, dir[0]];
  const stalkEnd = [top[0] + dir[0] * len * 0.45, top[1] + len * lift * 0.45, top[2] + dir[2] * len * 0.45];
  const c = rnd() > 0.5 ? [0.22, 0.48, 0.16] : [0.3, 0.56, 0.2];
  const rays = 9; const R = len * 0.55;
  for (let i = 0; i < rays; i++) {
    const a0 = -1.2 + (i / rays) * 2.4, a1 = -1.2 + ((i + 1) / rays) * 2.4;
    const p = (a) => [stalkEnd[0] + (dir[0] * Math.cos(a) + side[0] * Math.sin(a)) * R, stalkEnd[1] + R * 0.35 + (i % 2 ? 0.12 : 0), stalkEnd[2] + (dir[2] * Math.cos(a) + side[2] * Math.sin(a)) * R];
    pushTri(pos, col, stalkEnd, p(a0), p(a1), c, [c[0] * 1.2, c[1] * 1.15, c[2]], [c[0] * 1.2, c[1] * 1.15, c[2]]);
  }
}

export function palmGeometry({ H = 9, lean = 1, fronds = 11, detail = true, seed = 1, fan = false }) {
  const rnd = rng(seed); const pos = [], col = [];
  const top = trunk(pos, col, { H, lean, r0: fan ? 0.32 : 0.26, rings: detail ? 16 : 3, seg: detail ? 8 : 4, scar: detail });
  for (let i = 0; i < fronds; i++) {
    const ang = (i / fronds) * Math.PI * 2 + rnd() * 0.4;
    if (fan) fanFrond(pos, col, top, { len: 2.6 + rnd() * 0.6, ang, lift: 0.5 + rnd() * 0.5, rnd });
    else coconutFrond(pos, col, top, { len: 4.2 + rnd() * 1.4, ang, lift: 0.55 + rnd() * 0.5, droop: 0.9 + rnd() * 0.5, leaflets: 16, detail, rnd });
  }
  if (detail && !fan) { // trái dừa
    const nut = new THREE.IcosahedronGeometry(0.2, 0); const np = nut.attributes.position;
    for (let c = 0; c < 5; c++) { const a = (c / 5) * Math.PI * 2; for (let i = 0; i < np.count; i++) { pos.push(top[0] + Math.cos(a) * 0.32 + np.getX(i), top[1] - 0.35 + np.getY(i), top[2] + Math.sin(a) * 0.32 + np.getZ(i)); col.push(0.42, 0.5, 0.12); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}

export const PALM_VARIANTS = [
  { name: 'coconut_tall_lean', H: 11.5, lean: 1.8, fronds: 12, seed: 3 },
  { name: 'coconut_mid', H: 9, lean: 0.9, fronds: 11, seed: 7 },
  { name: 'coconut_short', H: 6.8, lean: 0.5, fronds: 10, seed: 11 },
  { name: 'coconut_curved', H: 10.2, lean: 2.4, fronds: 13, seed: 17 },
  { name: 'fan_palm', H: 3.6, lean: 0.15, fronds: 14, seed: 23, fan: true },
];

/** Sinh vị trí cây từ đường bao (theo mật độ hàng cây trên bản đồ – MÔ PHỎNG, không đếm từng cây) */
export function placePalms({ layout, field, exclusions = [], bridgeHeightAt }) {
  const rnd = rng(2026); const out = [];
  const ok = (x, z) => field.park(x, z) > 2 && field.lagoon(x, z) < -2.5 && field.pool(x, z) < -2.8 && field.mountain(x, z) < -2.5
    && !exclusions.some((e) => (x - e.x) ** 2 + (z - e.z) ** 2 < e.r * e.r) && bridgeHeightAt(x, z) == null;
  const row = (poly, spacing, kind, jitter = 1.5) => {
    for (const s of sampleAlong(poly, spacing)) {
      const x = s.x + (rnd() - 0.5) * jitter * 2, z = s.z + (rnd() - 0.5) * jitter * 2; if (!ok(x, z)) continue;
      out.push({ x, z, y: baseHeight(field, x, z), rot: rnd() * Math.PI * 2, scale: 0.85 + rnd() * 0.3, variant: kind === 'fan' ? 4 : Math.floor(rnd() * 4) });
    }
  };
  const park = smoothClosed(layout.parkBoundary.polygon, 3), lagoon = smoothClosed(layout.lagoonOuter.polygon, 4), island = smoothClosed(layout.island.polygon, 4);
  row(offsetPolygon(park, -4), 7.5, 'fan', 1);
  row(offsetPolygon(park, -9.5), 10, 'coconut');
  row(offsetPolygon(lagoon, 6.5), 11, 'coconut', 2);
  row(offsetPolygon(island, -6.5), 10, 'coconut', 2);
  row(offsetPolygon(island, -13), 16, 'coconut', 3);
  for (const p of Object.values(layout.pools)) { const sp = smoothClosed(p.polygon, 4); row(offsetPolygon(sp, 5), 9, 'coconut', 1.5); row(offsetPolygon(sp, 15), 13, 'coconut', 3); }
  return out;
}

export class PalmSystem {
  constructor({ instances, lodDistance = 160 }) {
    this.instances = instances; this.lodDistance = lodDistance; this.group = new THREE.Group(); this.group.name = 'PALMS'; this.group.userData.featureId = 'PALMS';
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, metalness: 0, name: 'RWP_Palm' });
    this.material = mat; this.hi = []; this.lo = [];
    PALM_VARIANTS.forEach((v, i) => {
      const n = instances.filter((q) => q.variant === i).length || 1;
      const hi = new THREE.InstancedMesh(palmGeometry({ ...v, detail: true }), mat, n); hi.name = `palm_${v.name}_LOD0`;
      const lo = new THREE.InstancedMesh(palmGeometry({ ...v, detail: false, fronds: Math.max(6, Math.round(v.fronds * 0.6)) }), mat, n); lo.name = `palm_${v.name}_LOD1`;
      for (const m of [hi, lo]) { m.castShadow = true; m.receiveShadow = false; m.count = 0; m.frustumCulled = false; this.group.add(m); }
      this.hi.push(hi); this.lo.push(lo);
    });
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._last = new THREE.Vector3(1e9, 0, 0); this.update(new THREE.Vector3(1e9, 1e9, 1e9), true);
  }
  /** camLocal: vị trí camera trong hệ park-local */
  update(camLocal, force = false) {
    if (!force && camLocal.distanceToSquared(this._last) < 16) return; this._last.copy(camLocal);
    const counts = this.hi.map(() => [0, 0]); const d2 = this.lodDistance * this.lodDistance; const up = new THREE.Vector3(0, 1, 0);
    for (const p of this.instances) {
      const near = (p.x - camLocal.x) ** 2 + (p.y - camLocal.y) ** 2 + (p.z - camLocal.z) ** 2 < d2;
      const target = near ? this.hi[p.variant] : this.lo[p.variant]; const c = counts[p.variant];
      this._q.setFromAxisAngle(up, p.rot); this._m.compose(new THREE.Vector3(p.x, p.y, p.z), this._q, new THREE.Vector3(p.scale, p.scale, p.scale));
      target.setMatrixAt(near ? c[0]++ : c[1]++, this._m);
    }
    this.hi.forEach((m, i) => { m.count = counts[i][0]; m.instanceMatrix.needsUpdate = true; });
    this.lo.forEach((m, i) => { m.count = counts[i][1]; m.instanceMatrix.needsUpdate = true; });
  }
}
