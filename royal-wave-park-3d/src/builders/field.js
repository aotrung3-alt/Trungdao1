import * as THREE from 'three';
import { bbox } from '../geometry/polygon.js';

// "Trường khoảng cách" (signed distance field) phủ toàn công viên, dựng 1 lần, dùng chung cho:
//  - shader nước (màu theo độ sâu, bọt bờ, pha sóng bể tạo sóng)
//  - địa hình (dốc bãi cát), rải cây/ô dù, truy vấn cao độ cho camera đi bộ
// Kênh texture RGBA (HalfFloat): R = SD Laguna (m, dương = trong nước), G = SD bể sóng,
//                               B = khoảng cách tới máy tạo sóng (m), A = vị trí chuẩn hoá trong bể 0 (sâu) → 1 (bãi)

function fillPolygon(mask, value, poly, grid) {
  const { nx, nz, x0, z0, cell } = grid; const n = poly.length;
  for (let j = 0; j < nz; j++) {
    const z = z0 + (j + 0.5) * cell; const xs = [];
    for (let i = 0, k = n - 1; i < n; k = i++) {
      const [xi, zi] = poly[i], [xk, zk] = poly[k];
      if ((zi > z) !== (zk > z)) xs.push(xi + ((z - zi) * (xk - xi)) / (zk - zi));
    }
    xs.sort((a, b) => a - b);
    for (let t = 0; t + 1 < xs.length; t += 2) {
      const a = Math.max(0, Math.ceil((xs[t] - x0) / cell - 0.5)), b = Math.min(nx - 1, Math.floor((xs[t + 1] - x0) / cell - 0.5));
      for (let i = a; i <= b; i++) mask[j * nx + i] = value;
    }
  }
}

// Biến đổi khoảng cách Euclid chính xác (Felzenszwalb & Huttenlocher)
function edt1d(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
}
function edt(featureMask, nx, nz) { // trả về khoảng cách (ô) tới ô feature gần nhất
  const INF = 1e20; const g = new Float64Array(nx * nz);
  for (let i = 0; i < nx * nz; i++) g[i] = featureMask[i] ? 0 : INF;
  const N = Math.max(nx, nz); const f = new Float64Array(N), d = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1);
  for (let x = 0; x < nx; x++) { for (let y = 0; y < nz; y++) f[y] = g[y * nx + x]; edt1d(f, nz, d, v, z); for (let y = 0; y < nz; y++) g[y * nx + x] = d[y]; }
  for (let y = 0; y < nz; y++) { for (let x = 0; x < nx; x++) f[x] = g[y * nx + x]; edt1d(f, nx, d, v, z); for (let x = 0; x < nx; x++) g[y * nx + x] = Math.sqrt(d[x]); }
  return g;
}
function signedField(inside, nx, nz, cell) {
  const n = nx * nz; const outMask = new Uint8Array(n); for (let i = 0; i < n; i++) outMask[i] = inside[i] ? 0 : 1;
  const dOut = edt(outMask, nx, nz), dIn = edt(inside, nx, nz); const sd = new Float32Array(n);
  for (let i = 0; i < n; i++) sd[i] = inside[i] ? (dOut[i] - 0.5) * cell : -(dIn[i] - 0.5) * cell;
  return sd;
}

export class ParkField {
  constructor(layout, { cell = 1.0, margin = 60 } = {}) {
    const bb = bbox(layout.parkBoundary.polygon);
    this.cell = cell; this.x0 = bb.x0 - margin; this.z0 = bb.z0 - margin;
    this.nx = Math.ceil((bb.w + 2 * margin) / cell); this.nz = Math.ceil((bb.d + 2 * margin) / cell);
    this.w = this.nx * cell; this.d = this.nz * cell;
    const grid = this; const n = this.nx * this.nz;
    // Laguna = trong đường bao hồ, ngoài đảo (+ lòng vịnh Stormy Bay)
    const lag = new Uint8Array(n);
    fillPolygon(lag, 1, layout.lagoonOuter.polygon, grid); fillPolygon(lag, 0, layout.island.polygon, grid);
    if (layout.stormyBayBasin) fillPolygon(lag, 1, layout.stormyBayBasin.polygon, grid);
    this.lagoonSD = signedField(lag, this.nx, this.nz, cell);
    // Bể sóng
    const poolId = new Uint8Array(n); this.poolKeys = Object.keys(layout.pools);
    this.poolKeys.forEach((k, i) => fillPolygon(poolId, i + 1, layout.pools[k].polygon, grid));
    const poolMask = new Uint8Array(n); for (let i = 0; i < n; i++) poolMask[i] = poolId[i] ? 1 : 0;
    this.poolSD = signedField(poolMask, this.nx, this.nz, cell); this.poolId = poolId;
    // Núi
    const mt = new Uint8Array(n); fillPolygon(mt, 1, layout.mountain.polygon, grid);
    this.mountainSD = signedField(mt, this.nx, this.nz, cell);
    // Ranh giới công viên
    const pk = new Uint8Array(n); fillPolygon(pk, 1, layout.parkBoundary.polygon, grid);
    this.parkSD = signedField(pk, this.nx, this.nz, cell);
    // Pha sóng: khoảng cách tới máy tạo sóng của bể chứa điểm (hoặc bể gần nhất)
    const origins = this.poolKeys.map((k) => layout.pools[k].waveOrigin);
    // trục bể: từ máy tạo sóng → điểm xa nhất (bãi thoải). Sóng lan theo mặt sóng THẲNG vuông góc trục này
    const axes = this.poolKeys.map((k, q) => { const o = origins[q]; let far = o, best = 0; for (const [x, z] of layout.pools[k].polygon) { const d = Math.hypot(x - o[0], z - o[1]); if (d > best) { best = d; far = [x, z]; } } return [(far[0] - o[0]) / best, (far[1] - o[1]) / best]; });
    const maxD = this.poolKeys.map((k, q) => Math.max(...layout.pools[k].polygon.map(([x, z]) => (x - origins[q][0]) * axes[q][0] + (z - origins[q][1]) * axes[q][1])));
    this.poolAxes = axes;
    this.poolPhase = new Float32Array(n); this.poolNorm = new Float32Array(n);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const idx = j * this.nx + i; let id = poolId[idx];
      const x = this.x0 + (i + 0.5) * cell, z = this.z0 + (j + 0.5) * cell;
      if (!id) { if (this.poolSD[idx] < -12) { this.poolPhase[idx] = 0; this.poolNorm[idx] = 1; continue; }
        let best = 1e9; this.poolKeys.forEach((k, q) => { const c = layout.pools[k].polygon; let dmin = 1e9; for (const [px, pz] of c) dmin = Math.min(dmin, (x - px) ** 2 + (z - pz) ** 2); if (dmin < best) { best = dmin; id = q + 1; } }); }
      const o = origins[id - 1]; const ax = axes[id - 1]; const dd = Math.max(0, (x - o[0]) * ax[0] + (z - o[1]) * ax[1]);
      this.poolPhase[idx] = dd; this.poolNorm[idx] = Math.min(1, dd / maxD[id - 1]);
    }
  }
  _bilinear(arr, x, z) {
    const fx = (x - this.x0) / this.cell - 0.5, fz = (z - this.z0) / this.cell - 0.5;
    const i = Math.max(0, Math.min(this.nx - 2, Math.floor(fx))), j = Math.max(0, Math.min(this.nz - 2, Math.floor(fz)));
    const tx = Math.max(0, Math.min(1, fx - i)), tz = Math.max(0, Math.min(1, fz - j)); const k = j * this.nx + i;
    return (arr[k] * (1 - tx) + arr[k + 1] * tx) * (1 - tz) + (arr[k + this.nx] * (1 - tx) + arr[k + this.nx + 1] * tx) * tz;
  }
  lagoon(x, z) { return this._bilinear(this.lagoonSD, x, z); }
  pool(x, z) { return this._bilinear(this.poolSD, x, z); }
  mountain(x, z) { return this._bilinear(this.mountainSD, x, z); }
  park(x, z) { return this._bilinear(this.parkSD, x, z); }
  poolNormAt(x, z) { return this._bilinear(this.poolNorm, x, z); }
  /** Texture dùng cho shader (tạo lười) */
  get texture() {
    if (this._tex) return this._tex;
    const n = this.nx * this.nz; const data = new Uint16Array(n * 4); const h = THREE.DataUtils.toHalfFloat;
    for (let i = 0; i < n; i++) {
      data[i * 4] = h(Math.max(-60, Math.min(60, this.lagoonSD[i]))); data[i * 4 + 1] = h(Math.max(-60, Math.min(60, this.poolSD[i])));
      data[i * 4 + 2] = h(this.poolPhase[i]); data[i * 4 + 3] = h(this.poolNorm[i]);
    }
    const t = new THREE.DataTexture(data, this.nx, this.nz, THREE.RGBAFormat, THREE.HalfFloatType);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
    this._tex = t; return t;
  }
  /** vec4 (x0, z0, w, d) để đổi toạ độ park-local → uv */
  get bounds() { return new THREE.Vector4(this.x0, this.z0, this.w, this.d); }
  dispose() { this._tex?.dispose(); }
}
