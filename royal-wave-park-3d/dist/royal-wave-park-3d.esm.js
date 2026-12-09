/* RoyalWavePark3D – bundle ESM. Peer dependency: three@^0.170 (import map: "three", "three/addons/") */

// src/RoyalWavePark3D.js
import * as THREE11 from "three";

// src/textures.js
import * as THREE from "three";
var TEXTURE_FILES = {
  rock_albedo: "rock_albedo.jpg",
  rock_normal: "rock_normal.jpg",
  rock_roughness: "rock_roughness.jpg",
  thatch_albedo: "thatch_albedo.jpg",
  thatch_normal: "thatch_normal.jpg",
  sand_albedo: "sand_albedo.jpg",
  sand_normal: "sand_normal.jpg",
  water_normal: "water_normal.jpg",
  paving_albedo: "paving_albedo.jpg",
  bridge_panel: "bridge_panel.png",
  wood_albedo: "wood_albedo.jpg"
};
var COLOR_TEX = /* @__PURE__ */ new Set(["rock_albedo", "thatch_albedo", "sand_albedo", "paving_albedo", "bridge_panel", "wood_albedo"]);
var TextureLibrary = class {
  /**
   * @param {object} opt
   * @param {string} [opt.baseUrl] thư mục chứa texture (vd. './textures/')
   * @param {Object<string,string>} [opt.urls] ghi đè url từng texture (vd. data URI khi đóng gói 1 file HTML)
   * @param {number} [opt.anisotropy]
   */
  constructor({ baseUrl = "./textures/", urls = {}, anisotropy = 4, manager } = {}) {
    this.baseUrl = baseUrl;
    this.urls = urls;
    this.anisotropy = anisotropy;
    this.loader = new THREE.TextureLoader(manager);
    this.cache = /* @__PURE__ */ new Map();
  }
  url(name) {
    return this.urls[name] || this.baseUrl + TEXTURE_FILES[name];
  }
  get(name) {
    if (this.cache.has(name)) return this.cache.get(name);
    const tex = this.loader.load(this.url(name), void 0, void 0, () => {
      const fallback = name.includes("normal") ? [128, 128, 255, 255] : [200, 200, 200, 255];
      tex.image = { data: new Uint8Array(fallback), width: 1, height: 1 };
      tex.isDataTexture = true;
      tex.needsUpdate = true;
      console.warn("[RoyalWavePark3D] kh\xF4ng t\u1EA3i \u0111\u01B0\u1EE3c texture", name);
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = this.anisotropy;
    if (COLOR_TEX.has(name)) tex.colorSpace = THREE.SRGBColorSpace;
    tex.name = name;
    this.cache.set(name, tex);
    return tex;
  }
  /** Bản sao chia sẻ cùng ảnh nhưng khác repeat (Texture.clone dùng chung Source → không tải lại) */
  variant(name, repeatX, repeatY = repeatX) {
    const key = `${name}@${repeatX}x${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const t = this.get(name).clone();
    t.repeat.set(repeatX, repeatY);
    this.cache.set(key, t);
    return t;
  }
  dispose() {
    this.cache.forEach((t) => t.dispose());
    this.cache.clear();
  }
};

// src/geo.js
var R_EARTH = 6378137;
var F = 1 / 298.257223563;
var E2 = F * (2 - F);
var D2R = Math.PI / 180;
var GeoReference = class _GeoReference {
  constructor(cfg = {}) {
    this.set(cfg);
  }
  /**
   * @param {object} cfg
   * originLat, originLon: WGS84 của điểm local (0,0,0)
   * originAltM: cao độ (m) của mặt nước Laguna y=0
   * rotationDeg: góc (độ, theo chiều kim đồng hồ nhìn từ trên) từ hướng BẮC THẬT tới trục -Z local ("lên" bản đồ)
   * scale: hệ số tỷ lệ local→thực (mặc định 1; ≠1 chỉ khi hiệu chỉnh theo điểm khống chế)
   */
  set({ originLat = null, originLon = null, originAltM = null, rotationDeg = null, scale = 1 } = {}) {
    Object.assign(this, { originLat, originLon, originAltM, rotationDeg, scale });
    if (this.isSet) {
      const s = Math.sin(originLat * D2R);
      const N = R_EARTH / Math.sqrt(1 - E2 * s * s);
      const M = R_EARTH * (1 - E2) / Math.pow(1 - E2 * s * s, 1.5);
      this._mPerDegLat = M * D2R;
      this._mPerDegLon = N * Math.cos(originLat * D2R) * D2R;
    }
    return this;
  }
  get isSet() {
    return this.originLat != null && this.originLon != null && this.rotationDeg != null;
  }
  _req() {
    if (!this.isSet) throw new Error("RoyalWavePark3D: ch\u01B0a c\xF3 geoReference (originLat/originLon/rotationDeg). Kh\xF4ng t\u1EF1 suy di\u1EC5n to\u1EA1 \u0111\u1ED9 \u2013 h\xE3y g\u1ECDi setGeoReference() ho\u1EB7c calibrateFromControlPoints().");
  }
  /** local [x, z] → {east, north} (m) */
  localToEN(x, z) {
    this._req();
    const th = this.rotationDeg * D2R, c = Math.cos(th), s = Math.sin(th);
    const ux = x * this.scale, uz = -z * this.scale;
    return { east: ux * c + uz * s, north: -ux * s + uz * c };
  }
  ENToLocal(east, north) {
    this._req();
    const th = this.rotationDeg * D2R, c = Math.cos(th), s = Math.sin(th);
    const ux = east * c - north * s, uz = east * s + north * c;
    return [ux / this.scale, -uz / this.scale];
  }
  localToLonLat(x, z, y = 0) {
    const { east, north } = this.localToEN(x, z);
    return { lon: this.originLon + east / this._mPerDegLon, lat: this.originLat + north / this._mPerDegLat, alt: this.originAltM != null ? this.originAltM + y : null };
  }
  lonLatToLocal(lon, lat, alt = null) {
    this._req();
    const [x, z] = this.ENToLocal((lon - this.originLon) * this._mPerDegLon, (lat - this.originLat) * this._mPerDegLat);
    return { x, z, y: alt != null && this.originAltM != null ? alt - this.originAltM : 0 };
  }
  toJSON() {
    return { originLat: this.originLat, originLon: this.originLon, originAltM: this.originAltM, rotationDeg: this.rotationDeg, scale: this.scale };
  }
  /**
   * Hiệu chỉnh từ ≥2 điểm khống chế (vd. góc cầu, mép hồ đo trên ảnh vệ tinh).
   * pairs: [{ local:[x,z], lonLat:[lon,lat] }]
   * allowScale=false: chỉ xoay + tịnh tiến (giữ kích thước mô hình) – khuyến nghị khi kích thước đã chốt
   * Trả về { geo, residualsM, rmsM }
   */
  static fromControlPoints(pairs, { allowScale = false, originAltM = null } = {}) {
    if (!pairs || pairs.length < 2) throw new Error("C\u1EA7n t\u1ED1i thi\u1EC3u 2 \u0111i\u1EC3m kh\u1ED1ng ch\u1EBF");
    const lat0 = pairs.reduce((s2, p) => s2 + p.lonLat[1], 0) / pairs.length, lon0 = pairs.reduce((s2, p) => s2 + p.lonLat[0], 0) / pairs.length;
    const tmp = new _GeoReference({ originLat: lat0, originLon: lon0, rotationDeg: 0 });
    const src = pairs.map((p) => [p.local[0], -p.local[1]]);
    const dst = pairs.map((p) => [(p.lonLat[0] - lon0) * tmp._mPerDegLon, (p.lonLat[1] - lat0) * tmp._mPerDegLat]);
    const n = src.length;
    const ms = [0, 0], md = [0, 0];
    src.forEach((s2, i) => {
      ms[0] += s2[0] / n;
      ms[1] += s2[1] / n;
      md[0] += dst[i][0] / n;
      md[1] += dst[i][1] / n;
    });
    let a = 0, b = 0, ss = 0;
    src.forEach((s2, i) => {
      const sx = s2[0] - ms[0], sy = s2[1] - ms[1], dx = dst[i][0] - md[0], dy = dst[i][1] - md[1];
      a += sx * dx + sy * dy;
      b += sx * dy - sy * dx;
      ss += sx * sx + sy * sy;
    });
    const ang = Math.atan2(b, a);
    const k = allowScale ? Math.hypot(a, b) / ss : 1;
    const c = Math.cos(ang), s = Math.sin(ang);
    const oE = md[0] + k * (c * -ms[0] - s * -ms[1]), oN = md[1] + k * (s * -ms[0] + c * -ms[1]);
    const rotationDeg = -ang / D2R;
    const geo = new _GeoReference({ originLat: lat0 + oN / tmp._mPerDegLat, originLon: lon0 + oE / tmp._mPerDegLon, originAltM, rotationDeg: (rotationDeg % 360 + 360) % 360, scale: k });
    const residualsM = pairs.map((p) => {
      const q = geo.localToLonLat(p.local[0], p.local[1]);
      return Math.hypot((q.lon - p.lonLat[0]) * geo._mPerDegLon, (q.lat - p.lonLat[1]) * geo._mPerDegLat);
    });
    return { geo, residualsM, rmsM: Math.sqrt(residualsM.reduce((t, r) => t + r * r, 0) / residualsM.length) };
  }
};

// src/builders/field.js
import * as THREE2 from "three";

// src/geometry/polygon.js
function polygonArea(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}
function centroid(p) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length];
    const c = x1 * y2 - x2 * y1;
    a += c;
    cx += (x1 + x2) * c;
    cy += (y1 + y2) * c;
  }
  a /= 2;
  return [cx / (6 * a), cy / (6 * a)];
}
function bbox(p) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of p) {
    x0 = Math.min(x0, x);
    z0 = Math.min(z0, z);
    x1 = Math.max(x1, x);
    z1 = Math.max(z1, z);
  }
  return { x0, z0, x1, z1, w: x1 - x0, d: z1 - z0 };
}
function smoothClosed(p, segPerEdge = 6) {
  const out = [];
  const n = p.length;
  for (let i = 0; i < n; i++) {
    const p0 = p[(i - 1 + n) % n], p1 = p[i], p2 = p[(i + 1) % n], p3 = p[(i + 2) % n];
    for (let s = 0; s < segPerEdge; s++) {
      const t = s / segPerEdge, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
}
function smoothOpen(p, segPerEdge = 8) {
  const out = [];
  const n = p.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(n - 1, i + 2)];
    for (let s = 0; s < segPerEdge; s++) {
      const t = s / segPerEdge, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(p[n - 1]);
  return out;
}
function polylineLength(p) {
  let L = 0;
  for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return L;
}
function sampleAlong(p, spacing, closed = true) {
  const pts = closed ? [...p, p[0]] : p;
  const out = [];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const L = Math.hypot(bx - ax, bz - az);
    if (L === 0) continue;
    const tx = (bx - ax) / L, tz = (bz - az) / L;
    let d = carry;
    while (d < L) {
      out.push({ x: ax + tx * d, z: az + tz * d, tx, tz });
      d += spacing;
    }
    carry = d - L;
  }
  return out;
}
function offsetPolygon(p, d) {
  const n = p.length;
  const sgn = polygonArea(p) > 0 ? 1 : -1;
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
    let n1x = b[1] - a[1], n1z = -(b[0] - a[0]);
    let l = Math.hypot(n1x, n1z) || 1;
    n1x /= l;
    n1z /= l;
    let n2x = c[1] - b[1], n2z = -(c[0] - b[0]);
    l = Math.hypot(n2x, n2z) || 1;
    n2x /= l;
    n2z /= l;
    let nx = n1x + n2x, nz = n1z + n2z;
    l = Math.hypot(nx, nz) || 1;
    nx /= l;
    nz /= l;
    out.push([b[0] + sgn * nx * d, b[1] + sgn * nz * d]);
  }
  return out;
}
function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// src/builders/field.js
function fillPolygon(mask, value, poly, grid) {
  const { nx, nz, x0, z0, cell } = grid;
  const n = poly.length;
  for (let j = 0; j < nz; j++) {
    const z = z0 + (j + 0.5) * cell;
    const xs = [];
    for (let i = 0, k = n - 1; i < n; k = i++) {
      const [xi, zi] = poly[i], [xk, zk] = poly[k];
      if (zi > z !== zk > z) xs.push(xi + (z - zi) * (xk - xi) / (zk - zi));
    }
    xs.sort((a, b) => a - b);
    for (let t = 0; t + 1 < xs.length; t += 2) {
      const a = Math.max(0, Math.ceil((xs[t] - x0) / cell - 0.5)), b = Math.min(nx - 1, Math.floor((xs[t + 1] - x0) / cell - 0.5));
      for (let i = a; i <= b; i++) mask[j * nx + i] = value;
    }
  }
}
function edt1d(f, n, d, v, z) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}
function edt(featureMask, nx, nz) {
  const INF = 1e20;
  const g = new Float64Array(nx * nz);
  for (let i = 0; i < nx * nz; i++) g[i] = featureMask[i] ? 0 : INF;
  const N = Math.max(nx, nz);
  const f = new Float64Array(N), d = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1);
  for (let x = 0; x < nx; x++) {
    for (let y = 0; y < nz; y++) f[y] = g[y * nx + x];
    edt1d(f, nz, d, v, z);
    for (let y = 0; y < nz; y++) g[y * nx + x] = d[y];
  }
  for (let y = 0; y < nz; y++) {
    for (let x = 0; x < nx; x++) f[x] = g[y * nx + x];
    edt1d(f, nx, d, v, z);
    for (let x = 0; x < nx; x++) g[y * nx + x] = Math.sqrt(d[x]);
  }
  return g;
}
function signedField(inside, nx, nz, cell) {
  const n = nx * nz;
  const outMask = new Uint8Array(n);
  for (let i = 0; i < n; i++) outMask[i] = inside[i] ? 0 : 1;
  const dOut = edt(outMask, nx, nz), dIn = edt(inside, nx, nz);
  const sd = new Float32Array(n);
  for (let i = 0; i < n; i++) sd[i] = inside[i] ? (dOut[i] - 0.5) * cell : -(dIn[i] - 0.5) * cell;
  return sd;
}
var ParkField = class {
  constructor(layout, { cell = 1, margin = 60 } = {}) {
    const bb = bbox(layout.parkBoundary.polygon);
    this.cell = cell;
    this.x0 = bb.x0 - margin;
    this.z0 = bb.z0 - margin;
    this.nx = Math.ceil((bb.w + 2 * margin) / cell);
    this.nz = Math.ceil((bb.d + 2 * margin) / cell);
    this.w = this.nx * cell;
    this.d = this.nz * cell;
    const grid = this;
    const n = this.nx * this.nz;
    const lag = new Uint8Array(n);
    fillPolygon(lag, 1, layout.lagoonOuter.polygon, grid);
    fillPolygon(lag, 0, layout.island.polygon, grid);
    if (layout.stormyBayBasin) fillPolygon(lag, 1, layout.stormyBayBasin.polygon, grid);
    this.lagoonSD = signedField(lag, this.nx, this.nz, cell);
    const poolId = new Uint8Array(n);
    this.poolKeys = Object.keys(layout.pools);
    this.poolKeys.forEach((k, i) => fillPolygon(poolId, i + 1, layout.pools[k].polygon, grid));
    const poolMask = new Uint8Array(n);
    for (let i = 0; i < n; i++) poolMask[i] = poolId[i] ? 1 : 0;
    this.poolSD = signedField(poolMask, this.nx, this.nz, cell);
    this.poolId = poolId;
    const mt = new Uint8Array(n);
    fillPolygon(mt, 1, layout.mountain.polygon, grid);
    this.mountainSD = signedField(mt, this.nx, this.nz, cell);
    const pk = new Uint8Array(n);
    fillPolygon(pk, 1, layout.parkBoundary.polygon, grid);
    this.parkSD = signedField(pk, this.nx, this.nz, cell);
    const origins = this.poolKeys.map((k) => layout.pools[k].waveOrigin);
    const axes = this.poolKeys.map((k, q) => {
      const o = origins[q];
      let far = o, best = 0;
      for (const [x, z] of layout.pools[k].polygon) {
        const d = Math.hypot(x - o[0], z - o[1]);
        if (d > best) {
          best = d;
          far = [x, z];
        }
      }
      return [(far[0] - o[0]) / best, (far[1] - o[1]) / best];
    });
    const maxD = this.poolKeys.map((k, q) => Math.max(...layout.pools[k].polygon.map(([x, z]) => (x - origins[q][0]) * axes[q][0] + (z - origins[q][1]) * axes[q][1])));
    this.poolAxes = axes;
    this.poolPhase = new Float32Array(n);
    this.poolNorm = new Float32Array(n);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const idx = j * this.nx + i;
      let id = poolId[idx];
      const x = this.x0 + (i + 0.5) * cell, z = this.z0 + (j + 0.5) * cell;
      if (!id) {
        if (this.poolSD[idx] < -12) {
          this.poolPhase[idx] = 0;
          this.poolNorm[idx] = 1;
          continue;
        }
        let best = 1e9;
        this.poolKeys.forEach((k, q) => {
          const c = layout.pools[k].polygon;
          let dmin = 1e9;
          for (const [px, pz] of c) dmin = Math.min(dmin, (x - px) ** 2 + (z - pz) ** 2);
          if (dmin < best) {
            best = dmin;
            id = q + 1;
          }
        });
      }
      const o = origins[id - 1];
      const ax = axes[id - 1];
      const dd = Math.max(0, (x - o[0]) * ax[0] + (z - o[1]) * ax[1]);
      this.poolPhase[idx] = dd;
      this.poolNorm[idx] = Math.min(1, dd / maxD[id - 1]);
    }
  }
  _bilinear(arr, x, z) {
    const fx = (x - this.x0) / this.cell - 0.5, fz = (z - this.z0) / this.cell - 0.5;
    const i = Math.max(0, Math.min(this.nx - 2, Math.floor(fx))), j = Math.max(0, Math.min(this.nz - 2, Math.floor(fz)));
    const tx = Math.max(0, Math.min(1, fx - i)), tz = Math.max(0, Math.min(1, fz - j));
    const k = j * this.nx + i;
    return (arr[k] * (1 - tx) + arr[k + 1] * tx) * (1 - tz) + (arr[k + this.nx] * (1 - tx) + arr[k + this.nx + 1] * tx) * tz;
  }
  lagoon(x, z) {
    return this._bilinear(this.lagoonSD, x, z);
  }
  pool(x, z) {
    return this._bilinear(this.poolSD, x, z);
  }
  mountain(x, z) {
    return this._bilinear(this.mountainSD, x, z);
  }
  park(x, z) {
    return this._bilinear(this.parkSD, x, z);
  }
  poolNormAt(x, z) {
    return this._bilinear(this.poolNorm, x, z);
  }
  /** Texture dùng cho shader (tạo lười) */
  get texture() {
    if (this._tex) return this._tex;
    const n = this.nx * this.nz;
    const data = new Uint16Array(n * 4);
    const h = THREE2.DataUtils.toHalfFloat;
    for (let i = 0; i < n; i++) {
      data[i * 4] = h(Math.max(-60, Math.min(60, this.lagoonSD[i])));
      data[i * 4 + 1] = h(Math.max(-60, Math.min(60, this.poolSD[i])));
      data[i * 4 + 2] = h(this.poolPhase[i]);
      data[i * 4 + 3] = h(this.poolNorm[i]);
    }
    const t = new THREE2.DataTexture(data, this.nx, this.nz, THREE2.RGBAFormat, THREE2.HalfFloatType);
    t.magFilter = THREE2.LinearFilter;
    t.minFilter = THREE2.LinearFilter;
    t.wrapS = t.wrapT = THREE2.ClampToEdgeWrapping;
    t.needsUpdate = true;
    this._tex = t;
    return t;
  }
  /** vec4 (x0, z0, w, d) để đổi toạ độ park-local → uv */
  get bounds() {
    return new THREE2.Vector4(this.x0, this.z0, this.w, this.d);
  }
  dispose() {
    this._tex?.dispose();
  }
};

// src/builders/terrain.js
import * as THREE4 from "three";

// src/builders/water.js
import * as THREE3 from "three";
var POOL_LEVEL = 0.35;
var COMMON_HEAD = (
  /* glsl */
  `
uniform sampler2D uField; uniform vec4 uFieldBounds; uniform float uTime; uniform sampler2D uWaterNormal;
uniform float uNight; uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uShallow; uniform vec3 uSandWet;
uniform float uWaveAmp; uniform float uWaveLen; uniform float uWaveSpeed;
varying vec3 vParkPos; varying vec3 vViewT; varying vec3 vViewB; varying vec3 vViewN;
vec4 sampleField(vec2 p){ return texture2D(uField, (p - uFieldBounds.xy) / uFieldBounds.zw); }
// s\xF3ng b\u1EC3: tr\u1EA3 v\u1EC1 (\u0111\u1ED9 cao, \u0111\u1ED9 d\u1ED1c theo pha, h\u1EC7 s\u1ED1 b\u1ECDt)
vec3 poolWave(float phase, float a, float t){
  float k = 6.2831853 / uWaveLen;
  float ph = phase * k - t * uWaveSpeed * k;
  float setEnv = 0.55 + 0.45 * sin(t * 0.21 + phase * 0.01);            // nh\u1ECBp t\u1EEBng \u0111\u1EE3t s\xF3ng
  float shoal = mix(0.55, 1.35, smoothstep(0.15, 0.62, a));             // s\xF3ng d\xE2ng khi v\xE0o v\xF9ng n\xF4ng
  float breakF = 1.0 - smoothstep(0.66, 0.97, a);                       // t\u1EAFt d\u1EA7n sau \u0111i\u1EC3m v\u1EE1
  float c = 0.5 + 0.5 * cos(ph);
  float crest = pow(c, 2.6);
  float h = uWaveAmp * setEnv * shoal * breakF * (crest - 0.28);
  float dh = uWaveAmp * setEnv * shoal * breakF * (-2.6 * pow(c, 1.6) * 0.5 * sin(ph)) * k;
  float foam = smoothstep(0.62, 0.92, crest) * smoothstep(0.5, 0.7, a) * setEnv + smoothstep(0.86, 0.99, a) * (0.45 + 0.35 * c);
  return vec3(h, dh, foam);
}`
);
function patchShader(mat, mode, uniforms) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
${COMMON_HEAD}
uniform mat4 uReflMatrix; varying vec4 vReflCoord;`).replace("#include <begin_vertex>", `#include <begin_vertex>
        vec4 fv = sampleField(transformed.xz);
        ${mode === "pool" ? `float inside = smoothstep(0.0, 2.5, fv.g);
        vec3 w = poolWave(fv.b, fv.a, uTime); transformed.y += w.x * inside;` : ""}
        vParkPos = transformed;
        vViewT = normalize(normalMatrix * vec3(1.0,0.0,0.0)); vViewB = normalize(normalMatrix * vec3(0.0,0.0,1.0)); vViewN = normalize(normalMatrix * vec3(0.0,1.0,0.0));
        vReflCoord = uReflMatrix * modelMatrix * vec4(transformed, 1.0);`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
${COMMON_HEAD}
uniform sampler2D uReflTex; uniform float uReflStrength; varying vec4 vReflCoord;`).replace("#include <color_fragment>", `#include <color_fragment>
        vec4 F = sampleField(vParkPos.xz);
        float foam = 0.0; vec3 wcol;
        ${mode === "lagoon" ? `
        if (F.r < -1.0) discard;
        float dep = max(F.r, 0.0);
        wcol = mix(uShallow, uMid, smoothstep(0.0, 6.0, dep));
        wcol = mix(wcol, uDeep, smoothstep(5.0, 34.0, dep));
        wcol = mix(uSandWet, wcol, smoothstep(-0.6, 1.6, F.r));
        float lap = sin(uTime * 1.1 + vParkPos.x * 0.13 + vParkPos.z * 0.09) * 0.6;
        float nfo = texture2D(uWaterNormal, vParkPos.xz * 0.11 + uTime * 0.01).r;
        foam = (1.0 - smoothstep(0.0, 1.6 + lap, F.r)) * smoothstep(0.35, 0.7, nfo + 0.25);` : `
        if (F.g < -0.6) discard;
        float a = F.a;
        wcol = mix(uDeep, uMid, smoothstep(0.25, 0.62, a));
        wcol = mix(wcol, uShallow, smoothstep(0.6, 0.85, a));
        wcol = mix(wcol, uSandWet, smoothstep(0.9, 1.0, a));
        wcol = mix(wcol * 1.12, wcol, smoothstep(0.0, 2.0, F.g));
        vec3 W = poolWave(F.b, F.a, uTime);
        float nfo = texture2D(uWaterNormal, vParkPos.xz * 0.15 + vec2(uTime * 0.03, 0.0)).r;
        foam = clamp(W.z * (0.55 + 0.9 * nfo), 0.0, 1.0);
        foam = max(foam, (1.0 - smoothstep(0.0, 1.2, F.g)) * 0.5);`}
        wcol *= mix(1.0, 0.55, uNight);
        diffuseColor.rgb = mix(wcol, vec3(0.95, 0.97, 0.98), foam);`).replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.55, foam);`).replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec2 uvA = vParkPos.xz / 31.0 + vec2(uTime * 0.011, uTime * 0.007);
        vec2 uvB = vParkPos.xz / 11.0 + vec2(-uTime * 0.017, uTime * 0.013);
        vec3 nA = texture2D(uWaterNormal, uvA).xyz * 2.0 - 1.0; vec3 nB = texture2D(uWaterNormal, uvB).xyz * 2.0 - 1.0;
        vec3 nL = normalize(vec3(nA.x + nB.x, 2.6, nA.y + nB.y));
        ${mode === "pool" ? `
        float e = 1.0;
        float pa = F.b; float px = sampleField(vParkPos.xz + vec2(e, 0.0)).b; float pz = sampleField(vParkPos.xz + vec2(0.0, e)).b;
        vec2 gradPhase = vec2(px - pa, pz - pa) / e;
        vec3 Wn = poolWave(F.b, F.a, uTime);
        float insideN = smoothstep(0.0, 2.5, F.g);
        nL = normalize(nL + vec3(-Wn.y * gradPhase.x, 0.0, -Wn.y * gradPhase.y) * 1.3 * insideN);` : ""}
        normal = normalize(vViewT * nL.x + vViewN * nL.y + vViewB * nL.z);`).replace("#include <tonemapping_fragment>", `
        ${mode === "lagoon" ? `
        if (uReflStrength > 0.0) {
          vec2 ruv = vReflCoord.xy / vReflCoord.w + nL.xz * 0.035;
          vec3 refl = texture2D(uReflTex, ruv).rgb;
          float fres = clamp(0.25 + 0.75 * pow(1.0 - abs(dot(normalize(-vViewPosition), normal)), 4.0), 0.0, 1.0);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, refl, fres * uReflStrength * (1.0 - foam));
        }` : ""}
        #include <tonemapping_fragment>`);
  };
  mat.customProgramCacheKey = () => "rwp-water-" + mode;
}
function gridGeometry(bb, cell, y) {
  const g = new THREE3.PlaneGeometry(bb.w, bb.d, Math.max(1, Math.round(bb.w / cell)), Math.max(1, Math.round(bb.d / cell)));
  g.rotateX(-Math.PI / 2);
  g.translate(bb.x0 + bb.w / 2, y, bb.z0 + bb.d / 2);
  return g;
}
function buildWater({ layout, field, textures, quality = "high" }) {
  const shared = { uField: { value: field.texture }, uFieldBounds: { value: field.bounds }, uTime: { value: 0 }, uWaterNormal: { value: textures.get("water_normal") }, uNight: { value: 0 } };
  const reflection = { uReflTex: { value: null }, uReflStrength: { value: 0 }, uReflMatrix: { value: new THREE3.Matrix4() } };
  const lagoonU = {
    ...shared,
    ...reflection,
    uDeep: { value: new THREE3.Color("#0c7f86") },
    uMid: { value: new THREE3.Color("#1fb3ad") },
    uShallow: { value: new THREE3.Color("#8fdcc8") },
    uSandWet: { value: new THREE3.Color("#cfe3cf") },
    uWaveAmp: { value: 0 },
    uWaveLen: { value: 10 },
    uWaveSpeed: { value: 1 }
  };
  const lagoonMat = new THREE3.MeshStandardMaterial({ color: 16777215, roughness: 0.06, metalness: 0, envMapIntensity: 1 });
  patchShader(lagoonMat, "lagoon", lagoonU);
  lagoonMat.name = "RWP_LagoonWater";
  const lb = bbox(layout.lagoonOuter.polygon);
  lb.x0 -= 4;
  lb.z0 -= 4;
  lb.w += 8;
  lb.d += 8;
  const lagoon = new THREE3.Mesh(gridGeometry(lb, 50, 0), lagoonMat);
  lagoon.name = "LAGOON_water";
  lagoon.receiveShadow = true;
  lagoon.userData.featureId = "LAGOON";
  const poolU = {
    ...shared,
    ...reflection,
    uDeep: { value: new THREE3.Color("#1d47b3") },
    uMid: { value: new THREE3.Color("#2aa6d8") },
    uShallow: { value: new THREE3.Color("#8fd6b5") },
    uSandWet: { value: new THREE3.Color("#e6d7a6") },
    uWaveAmp: { value: 0.75 },
    uWaveLen: { value: 22 },
    uWaveSpeed: { value: 3.6 }
  };
  const poolMat = new THREE3.MeshStandardMaterial({ color: 16777215, roughness: 0.05, metalness: 0 });
  patchShader(poolMat, "pool", poolU);
  poolMat.name = "RWP_WavePoolWater";
  const group = new THREE3.Group();
  group.name = "Water";
  group.add(lagoon);
  const cell = quality === "low" ? 2.5 : 1.25;
  for (const [k, p] of Object.entries(layout.pools)) {
    const b = bbox(p.polygon);
    b.x0 -= 2;
    b.z0 -= 2;
    b.w += 4;
    b.d += 4;
    const m = new THREE3.Mesh(gridGeometry(b, cell, POOL_LEVEL), poolMat);
    m.name = `WAVE_POOL_${k.slice(1)}_water`;
    m.userData.featureId = `WAVE_POOL_${k.slice(1)}`;
    m.receiveShadow = true;
    group.add(m);
  }
  return { group, lagoon, lagoonMat, poolMat, uniforms: { shared, lagoon: lagoonU, pool: poolU, reflection } };
}
var PlanarReflection = class {
  constructor({ resolution = 0.5 } = {}) {
    this.rt = new THREE3.WebGLRenderTarget(512, 512, { type: THREE3.HalfFloatType });
    this.res = resolution;
    this.cam = new THREE3.PerspectiveCamera();
    this.textureMatrix = new THREE3.Matrix4();
    this._plane = new THREE3.Plane();
    this._n = new THREE3.Vector3();
    this._p = new THREE3.Vector3();
    this._v = new THREE3.Vector3();
    this._lookAt = new THREE3.Vector3();
    this._target = new THREE3.Vector3();
    this._q = new THREE3.Vector4();
    this._clip = new THREE3.Vector4();
  }
  update(renderer, scene, camera, waterMesh, hideList = []) {
    const size = renderer.getDrawingBufferSize(new THREE3.Vector2());
    const w = Math.max(64, Math.round(size.x * this.res)), h = Math.max(64, Math.round(size.y * this.res));
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const n = this._n.set(0, 1, 0).transformDirection(waterMesh.matrixWorld), p = this._p.setFromMatrixPosition(waterMesh.matrixWorld);
    const cpos = this._v.setFromMatrixPosition(camera.matrixWorld);
    if (cpos.clone().sub(p).dot(n) < 0) return false;
    const mirror = (src, out) => out.copy(src).sub(p).reflect(n).negate().add(p);
    const view = mirror(cpos, new THREE3.Vector3());
    const rot = new THREE3.Matrix4().extractRotation(camera.matrixWorld);
    this._lookAt.set(0, 0, -1).applyMatrix4(rot).add(cpos);
    const target = mirror(this._lookAt, this._target);
    const up = new THREE3.Vector3(0, 1, 0).applyMatrix4(rot).reflect(n);
    const c = this.cam;
    c.position.copy(view);
    c.up.copy(up);
    c.lookAt(target);
    c.far = camera.far;
    c.near = camera.near;
    c.updateMatrixWorld();
    c.projectionMatrix.copy(camera.projectionMatrix);
    this.textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    this._plane.setFromNormalAndCoplanarPoint(n, p);
    this._plane.applyMatrix4(c.matrixWorldInverse);
    const cp = this._clip.set(this._plane.normal.x, this._plane.normal.y, this._plane.normal.z, this._plane.constant);
    const pm = c.projectionMatrix;
    const q = this._q;
    q.x = (Math.sign(cp.x) + pm.elements[8]) / pm.elements[0];
    q.y = (Math.sign(cp.y) + pm.elements[9]) / pm.elements[5];
    q.z = -1;
    q.w = (1 + pm.elements[10]) / pm.elements[14];
    cp.multiplyScalar(2 / cp.dot(q));
    pm.elements[2] = cp.x;
    pm.elements[6] = cp.y;
    pm.elements[10] = cp.z + 1;
    pm.elements[14] = cp.w;
    const vis = [waterMesh, ...hideList].map((o) => [o, o.visible]);
    vis.forEach(([o]) => o.visible = false);
    const prevRT = renderer.getRenderTarget(), prevXR = renderer.xr.enabled, prevShadow = renderer.shadowMap.autoUpdate;
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(scene, c);
    renderer.setRenderTarget(prevRT);
    renderer.xr.enabled = prevXR;
    renderer.shadowMap.autoUpdate = prevShadow;
    vis.forEach(([o, v]) => o.visible = v);
    return true;
  }
  dispose() {
    this.rt.dispose();
  }
};

// src/builders/terrain.js
var sstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function baseHeight(field, x, z) {
  const L = field.lagoon(x, z), P = field.pool(x, z);
  if (L > 0) return -0.15 - Math.min(L * 0.22, 2.8);
  if (P > 0) {
    const a = field.poolNormAt(x, z);
    return POOL_LEVEL - 0.12 - 2.3 * (1 - sstep(0.55, 1, a)) * sstep(0, 3, P);
  }
  const hL = -0.15 + 1.05 * sstep(0, 14, -L);
  const hP = P > -30 ? POOL_LEVEL - 0.12 + 0.75 * sstep(0, 9, -P) : 9;
  return Math.min(hL, hP);
}
function paintGround(layout, field, { pxPerM = 2.2, showSurround = true } = {}) {
  const W = Math.min(4096, Math.round(field.w * pxPerM)), H = Math.round(W * field.d / field.w);
  const k = W / field.w;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const g = cv.getContext("2d");
  const P = (poly2) => {
    g.beginPath();
    poly2.forEach(([x, z], i) => {
      const X = (x - field.x0) * k, Y = (z - field.z0) * k;
      i ? g.lineTo(X, Y) : g.moveTo(X, Y);
    });
    g.closePath();
  };
  const poly = (p, fill) => {
    P(p);
    g.fillStyle = fill;
    g.fill();
  };
  const stroke = (p, color, widthM, closed = true, dash) => {
    g.beginPath();
    p.forEach(([x, z], i) => {
      const X = (x - field.x0) * k, Y = (z - field.z0) * k;
      i ? g.lineTo(X, Y) : g.moveTo(X, Y);
    });
    if (closed) g.closePath();
    g.strokeStyle = color;
    g.lineWidth = widthM * k;
    g.lineJoin = "round";
    g.lineCap = "round";
    g.setLineDash(dash ? dash.map((d) => d * k) : []);
    g.stroke();
  };
  g.fillStyle = showSurround ? "#a9a99a" : "#c9c3b2";
  g.fillRect(0, 0, W, H);
  const park = smoothClosed(layout.parkBoundary.polygon, 3);
  poly(park, "#ebe4d2");
  stroke(park, "#6f9a45", 14);
  stroke(offsetPolygon(park, -10), "#e9e1cd", 4);
  const lagoonO = smoothClosed(layout.lagoonOuter.polygon, 4), island = smoothClosed(layout.island.polygon, 4);
  stroke(offsetPolygon(lagoonO, 16), "#d7cfbf", 5);
  stroke(offsetPolygon(lagoonO, 16), "#cbc2b0", 0.4);
  stroke(offsetPolygon(island, -20), "#d7cfbf", 4.5);
  for (const p of Object.values(layout.pools)) stroke(offsetPolygon(smoothClosed(p.polygon, 4), 9), "#ddd5c6", 3.2);
  if (layout.sandyPark) poly(smoothClosed(layout.sandyPark.polygon, 4), "#efd9a0");
  poly(offsetPolygon(smoothClosed(layout.mountain.polygon, 3), 3), "#9b8a74");
  const pts = layout.points;
  for (const [key, r] of [["plazaTop", 18], ["plazaEast", 10], ["plazaSouthEast", 9], ["gateBottom", 14]]) {
    const [x, z] = pts[key];
    const X = (x - field.x0) * k, Y = (z - field.z0) * k;
    for (let i = 4; i >= 0; i--) {
      g.beginPath();
      g.arc(X, Y, r * k * (i + 1) / 5, 0, Math.PI * 2);
      g.fillStyle = i % 2 ? "#d9cbb4" : "#c6a98a";
      g.fill();
    }
  }
  for (const key of ["parkingTop", "parkingEast", "parkingBottomW", "parkingBottomE"]) {
    const [x, z] = pts[key];
    const X = (x - field.x0) * k, Y = (z - field.z0) * k;
    const wM = key === "parkingEast" ? 18 : 40, dM = key === "parkingEast" ? 40 : 18;
    g.fillStyle = "#5b5e62";
    g.fillRect(X - wM * k / 2, Y - dM * k / 2, wM * k, dM * k);
    g.strokeStyle = "#f2f2f2";
    g.lineWidth = Math.max(1, 0.15 * k);
    if (wM > dM) for (let s = -wM / 2 + 2.5; s < wM / 2; s += 2.5) {
      g.beginPath();
      g.moveTo(X + s * k, Y - dM * k / 2);
      g.lineTo(X + s * k, Y - dM * k / 2 + 5.5 * k);
      g.moveTo(X + s * k, Y + dM * k / 2);
      g.lineTo(X + s * k, Y + dM * k / 2 - 5.5 * k);
      g.stroke();
    }
    else for (let s = -dM / 2 + 2.5; s < dM / 2; s += 2.5) {
      g.beginPath();
      g.moveTo(X - wM * k / 2, Y + s * k);
      g.lineTo(X - wM * k / 2 + 5.5 * k, Y + s * k);
      g.moveTo(X + wM * k / 2, Y + s * k);
      g.lineTo(X + wM * k / 2 - 5.5 * k, Y + s * k);
      g.stroke();
    }
  }
  P(lagoonO);
  g.fillStyle = "#bfd9c8";
  g.fill();
  P(island);
  g.fillStyle = "#ece5d3";
  g.fill();
  stroke(offsetPolygon(island, -20), "#d7cfbf", 4.5);
  for (const p of Object.values(layout.pools)) stroke(offsetPolygon(smoothClosed(p.polygon, 4), 9), "#ddd5c6", 3.2);
  if (layout.sandyPark) poly(smoothClosed(layout.sandyPark.polygon, 4), "#efd9a0");
  poly(offsetPolygon(smoothClosed(layout.mountain.polygon, 3), 3), "#9b8a74");
  const tex = new THREE4.CanvasTexture(cv);
  tex.colorSpace = THREE4.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.name = "RWP_groundPlan";
  return tex;
}
function buildTerrain({ layout, field, textures, quality = "high", showSurround = true, surroundMarginM = 30 }) {
  const cell = quality === "low" ? 5 : 2.5;
  const bb = { x0: field.x0, z0: field.z0, w: field.w, d: field.d };
  const nx = Math.round(bb.w / cell), nz = Math.round(bb.d / cell);
  const geo = new THREE4.PlaneGeometry(bb.w, bb.d, nx, nz);
  geo.rotateX(-Math.PI / 2);
  geo.translate(bb.x0 + bb.w / 2, 0, bb.z0 + bb.d / 2);
  const pos = geo.attributes.position;
  const uv1 = new Float32Array(pos.count * 2);
  const keep = new Uint8Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, baseHeight(field, x, z));
    uv1[i * 2] = x / 7;
    uv1[i * 2 + 1] = z / 7;
    keep[i] = field.park(x, z) > (showSurround ? -surroundMarginM : 0) ? 1 : 0;
  }
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (pos.getX(i) - bb.x0) / bb.w, 1 - (pos.getZ(i) - bb.z0) / bb.d);
  }
  geo.setAttribute("uv1", new THREE4.BufferAttribute(uv1, 2));
  const idx = geo.index.array;
  const out = [];
  for (let t = 0; t < idx.length; t += 3) if (keep[idx[t]] || keep[idx[t + 1]] || keep[idx[t + 2]]) out.push(idx[t], idx[t + 1], idx[t + 2]);
  geo.setIndex(out);
  geo.computeVertexNormals();
  const planTex = paintGround(layout, field, { showSurround });
  planTex.flipY = true;
  const nrm = textures.get("sand_normal").clone();
  nrm.channel = 1;
  const mat = new THREE4.MeshStandardMaterial({ map: planTex, normalMap: nrm, normalScale: new THREE4.Vector2(0.35, 0.35), roughness: 0.92, metalness: 0 });
  const detail = textures.get("sand_albedo");
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDetail = { value: detail };
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uDetail;").replace("#include <map_fragment>", "#include <map_fragment>\n diffuseColor.rgb *= clamp(texture2D(uDetail, vNormalMapUv).rgb * 1.1, 0.75, 1.15);");
  };
  mat.customProgramCacheKey = () => "rwp-ground";
  mat.name = "RWP_Ground";
  const mesh2 = new THREE4.Mesh(geo, mat);
  mesh2.name = "Terrain";
  mesh2.receiveShadow = true;
  mesh2.userData.featureId = "ISLAND";
  return { mesh: mesh2, planTexture: planTex };
}

// src/builders/mountain.js
import * as THREE5 from "three";

// src/geometry/noise.js
function makeNoise2D(seed = 1337) {
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let s = seed >>> 0;
  for (let i = 255; i > 0; i--) {
    s = s * 1664525 + 1013904223 >>> 0;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const grad = (h, x, y) => {
    const g = h & 7;
    const u = g < 4 ? x : y, v = g < 4 ? y : x;
    return (g & 1 ? -u : u) + (g & 2 ? -2 * v : 2 * v);
  };
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  function noise(x, y) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    const u = fade(x), v = fade(y);
    const A = perm[X] + Y, B = perm[X + 1] + Y;
    const l = (a, b, t) => a + t * (b - a);
    return l(l(grad(perm[A], x, y), grad(perm[B], x - 1, y), u), l(grad(perm[A + 1], x, y - 1), grad(perm[B + 1], x - 1, y - 1), u), v) * 0.35;
  }
  function fbm(x, y, oct = 5, lac = 2, gain = 0.5) {
    let a = 1, f = 1, s2 = 0, n = 0;
    for (let i = 0; i < oct; i++) {
      s2 += a * noise(x * f, y * f);
      n += a;
      a *= gain;
      f *= lac;
    }
    return s2 / n;
  }
  function ridged(x, y, oct = 5) {
    let a = 1, f = 1, s2 = 0, n = 0;
    for (let i = 0; i < oct; i++) {
      let v = 1 - Math.abs(noise(x * f, y * f) * 2.2);
      v *= v;
      s2 += a * v;
      n += a;
      a *= 0.5;
      f *= 2.03;
    }
    return s2 / n;
  }
  return { noise, fbm, ridged };
}

// src/builders/mountain.js
var sstep2 = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function computeMountainField(layout, field, spec) {
  const N = makeNoise2D(30);
  const mt = layout.mountain;
  const bb = bbox(mt.polygon);
  const pad = 8;
  bb.x0 -= pad;
  bb.z0 -= pad;
  bb.w += 2 * pad;
  bb.d += 2 * pad;
  const cell = 1;
  const nx = Math.ceil(bb.w / cell) + 1, nz = Math.ceil(bb.d / cell) + 1;
  const H = new Float32Array(nx * nz);
  const M = new Float32Array(nx * nz);
  const [px, pz] = mt.peak;
  const base = layout.points.waterfallBase;
  let lip = [...base];
  const dir = [px - base[0], pz - base[1]];
  const L = Math.hypot(...dir);
  dir[0] /= L;
  dir[1] /= L;
  for (let s = 0; s < L; s += 0.5) {
    const x = base[0] + dir[0] * s, z = base[1] + dir[1] * s;
    if (field.pool(x, z) < -4.5) {
      lip = [x, z];
      break;
    }
  }
  const fallTop = spec.waterfallHeightM;
  let maxH = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = bb.x0 + i * cell, z = bb.z0 + j * cell;
    const k = j * nx + i;
    const sdM = field.mountain(x, z), sdP = field.pool(x, z);
    const mask = sstep2(-3, 14, sdM) * sstep2(-0.5, 5, -sdP);
    const dPeak = Math.hypot(x - px, z - pz);
    const rid = N.ridged(x / 36, z / 36, 5), crag = N.fbm(x / 8, z / 8, 4);
    const arms = 0.5 + 0.5 * N.ridged(x / 22 + 3, z / 22, 3);
    let h = mask * (0.05 + 0.3 * arms * Math.exp(-((dPeak / 90) ** 2)) + 0.65 * Math.exp(-((dPeak / 34) ** 2))) * (0.55 + 0.6 * rid) + mask * crag * 0.07;
    M[k] = mask;
    H[k] = h;
    if (dPeak < 60) maxH = Math.max(maxH, h);
  }
  const scale = spec.mountainHeightM / Math.max(maxH, 1e-6);
  let peakH = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = bb.x0 + i * cell, z = bb.z0 + j * cell;
    const k = j * nx + i;
    let h = H[k] * scale;
    const dLip = Math.hypot(x - lip[0], z - lip[1]);
    h = Math.max(h, M[k] * (fallTop + 0.8) * Math.exp(-((dLip / 15) ** 4)));
    H[k] = Math.min(h, spec.mountainHeightM);
    peakH = Math.max(peakH, H[k]);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = bb.x0 + i * cell, z = bb.z0 + j * cell;
    const d = Math.hypot(x - px, z - pz);
    if (d < 13) {
      const k = j * nx + i;
      H[k] = H[k] + (spec.mountainHeightM - H[k]) * sstep2(13, 7, d);
    }
  }
  const sample = (x, z) => {
    const fx = (x - bb.x0) / cell, fz = (z - bb.z0) / cell;
    if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return 0;
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, k = j * nx + i;
    return (H[k] * (1 - tx) + H[k + 1] * tx) * (1 - tz) + (H[k + nx] * (1 - tx) + H[k + nx + 1] * tx) * tz;
  };
  return { bb, cell, nx, nz, H, M, sample, lip, lipDir: [-dir[0], -dir[1]], peakTopY: spec.mountainHeightM };
}
function buildMountainMesh(mf, field, textures, step, jitter) {
  const N = makeNoise2D(77);
  const { bb } = mf;
  const nx = Math.ceil(bb.w / step) + 1, nz = Math.ceil(bb.d / step) + 1;
  const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), col = new Float32Array(nx * nz * 3);
  const mask = new Float32Array(nx * nz);
  const cA = new THREE5.Color("#d2c1ab"), cB = new THREE5.Color("#f4e6cf"), cC = new THREE5.Color("#9a8a78"), tmp = new THREE5.Color();
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    let x = bb.x0 + i * step, z = bb.z0 + j * step;
    const k = j * nx + i;
    const h = mf.sample(x, z);
    const m = h > 0.05 ? 1 : 0;
    mask[k] = m;
    if (jitter && h > 1.5) {
      x += N.noise(x * 0.3, z * 0.3) * jitter;
      z += N.noise(z * 0.3 + 9, x * 0.3) * jitter;
    }
    const y = baseHeight(field, x, z) + (m ? Math.min(h + N.fbm(x / 2.5, z / 2.5, 3) * Math.min(1.2, h * 0.15), mf.peakTopY) : -0.6);
    pos.set([x, y, z], k * 3);
    uv.set([(x + y * 0.55) / 9, (z + y * 0.45) / 9], k * 2);
    const t = Math.min(1, h / 30);
    const crev = N.ridged(x / 5, z / 5, 3);
    tmp.copy(cA).lerp(cB, t * 0.8 + 0.2 * crev).lerp(cC, Math.max(0, 0.35 - crev) * 0.9);
    col.set([tmp.r, tmp.g, tmp.b], k * 3);
  }
  const idx = [];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    if (mask[a] + mask[b] + mask[c] + mask[d] === 0) continue;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE5.BufferGeometry();
  g.setAttribute("position", new THREE5.BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE5.BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE5.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function boulderGeometry(seed) {
  const N = makeNoise2D(seed);
  const g = new THREE5.IcosahedronGeometry(1, 2);
  const p = g.attributes.position;
  const v = new THREE5.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const r = 1 + 0.28 * N.noise(v.x * 1.7 + seed, v.y * 1.7 + v.z) + 0.1 * N.noise(v.x * 4, v.z * 4);
    v.multiplyScalar(r);
    v.y *= 0.72;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
function buildColumns(mf, layout, mats) {
  const grp = new THREE5.Group();
  grp.name = "ROYAL_COLUMNS";
  grp.userData.featureId = "ROYAL_COLUMNS";
  const [px, pz] = layout.mountain.peak;
  const y0 = mf.sample(px, pz) + baseHeight(mf._field, px, pz) - 0.2;
  grp.position.set(px, y0, pz);
  const colH = 9, r = 0.65;
  const shaft = new THREE5.CylinderGeometry(r * 0.9, r, colH, 20, 1);
  shaft.translate(0, colH / 2 + 0.6, 0);
  const plinth = new THREE5.BoxGeometry(1.9, 0.6, 1.9);
  plinth.translate(0, 0.3, 0);
  const capital = new THREE5.CylinderGeometry(1, r * 0.9, 0.7, 20);
  capital.translate(0, colH + 0.95, 0);
  const abacus = new THREE5.BoxGeometry(2.1, 0.35, 2.1);
  abacus.translate(0, colH + 1.45, 0);
  const pieces = [shaft, plinth, capital, abacus];
  const positions = [];
  for (const row of [-3.2, 3.2]) for (const c of [-6.9, -2.3, 2.3, 6.9]) positions.push([c, row]);
  for (const g of pieces) {
    const im = new THREE5.InstancedMesh(g, mats.column, positions.length);
    const m = new THREE5.Matrix4();
    positions.forEach(([x, z], i) => im.setMatrixAt(i, m.makeTranslation(x, 0, z)));
    im.castShadow = true;
    im.receiveShadow = true;
    grp.add(im);
  }
  for (const row of [-3.2, 3.2]) {
    const beam = new THREE5.Mesh(new THREE5.BoxGeometry(16.6, 1.3, 2.3), mats.column);
    beam.position.set(0, colH + 2.27, row);
    beam.castShadow = true;
    grp.add(beam);
  }
  const roofBeam = new THREE5.Mesh(new THREE5.BoxGeometry(16.6, 0.5, 8.8), mats.column);
  roofBeam.position.set(0, colH + 3.15, 0);
  grp.add(roofBeam);
  const arch = new THREE5.Mesh(new THREE5.TorusGeometry(2.3, 0.45, 10, 24, Math.PI), mats.column);
  arch.position.set(0, colH + 3.4, 0);
  grp.add(arch);
  grp.userData.topY = y0 + colH + 3.4 + 2.75;
  return grp;
}
function buildWaterfall(mf, field, spec, uniforms) {
  const grp = new THREE5.Group();
  grp.name = "WATERFALL";
  grp.userData.featureId = "WATERFALL";
  const [lx, lz] = mf.lip;
  const [dx, dz] = mf.lipDir;
  const topY = spec.waterfallHeightM, botY = POOL_LEVEL;
  const width = 18, drop = topY - botY;
  const segU = 24, segV = 30;
  const pos = [], uvs = [], idx = [];
  const px = -dz, pz = dx;
  for (let v = 0; v <= segV; v++) for (let u = 0; u <= segU; u++) {
    const s = u / segU - 0.5, t = v / segV;
    const out = 0.8 + 2.8 * Math.sqrt(t) + 0.25 * Math.sin(s * 9);
    const curve = 1 - 0.12 * Math.cos(s * Math.PI);
    pos.push(lx + px * s * width * curve + dx * out, topY - drop * t, lz + pz * s * width * curve + dz * out);
    uvs.push(u / segU, t);
  }
  for (let v = 0; v < segV; v++) for (let u = 0; u < segU; u++) {
    const a = v * (segU + 1) + u, b = a + 1, c = a + segU + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE5.BufferGeometry();
  g.setAttribute("position", new THREE5.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE5.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const sheetMat = new THREE5.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE5.DoubleSide,
    uniforms: { uTime: uniforms.uTime, uNight: uniforms.uNight },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime; uniform float uNight; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec2 p = vec2(vUv.x * 46.0, vUv.y * 5.0 - uTime * 2.6);
        float s = n(p) * 0.6 + n(p * vec2(2.3, 2.0) + 7.0) * 0.4;
        float streak = smoothstep(0.35, 0.85, s);
        float edge = smoothstep(0.0, 0.07, vUv.x) * smoothstep(1.0, 0.93, vUv.x);
        float a = (0.45 + 0.5 * streak) * edge * (0.75 + 0.25 * vUv.y);
        vec3 c = mix(vec3(0.55, 0.78, 0.86), vec3(0.97, 0.99, 1.0), streak * 0.8 + vUv.y * 0.3);
        c *= mix(1.0, 0.35, uNight);
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`
  });
  const sheet = new THREE5.Mesh(g, sheetMat);
  sheet.name = "WATERFALL_sheet";
  sheet.renderOrder = 2;
  grp.add(sheet);
  const count = 900;
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) seeds.set([Math.random() - 0.5, Math.random(), Math.random(), Math.random()], i * 4);
  const pg = new THREE5.BufferGeometry();
  pg.setAttribute("position", new THREE5.BufferAttribute(new Float32Array(count * 3), 3));
  pg.setAttribute("aSeed", new THREE5.BufferAttribute(seeds, 4));
  pg.boundingSphere = new THREE5.Sphere(new THREE5.Vector3(lx + dx * 5, botY + 3, lz + dz * 5), 25);
  const baseX = lx + dx * 3.8, baseZ = lz + dz * 3.8;
  const pMat = new THREE5.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: uniforms.uTime, uNight: uniforms.uNight, uBase: { value: new THREE5.Vector3(baseX, botY, baseZ) }, uAcross: { value: new THREE5.Vector3(px, 0, pz) }, uOut: { value: new THREE5.Vector3(dx, 0, dz) }, uWidth: { value: width }, uPx: { value: 1 } },
    vertexShader: `attribute vec4 aSeed; uniform float uTime; uniform vec3 uBase; uniform vec3 uAcross; uniform vec3 uOut; uniform float uWidth; uniform float uPx; varying float vA;
      void main(){
        float life = fract(uTime * (0.25 + aSeed.z * 0.35) + aSeed.y);
        vec3 p = uBase + uAcross * aSeed.x * uWidth * 1.05 + uOut * (life * (3.0 + aSeed.w * 7.0));
        p.y += sin(life * 3.14159) * (1.0 + aSeed.w * 4.5);
        vA = (1.0 - life) * smoothstep(0.0, 0.1, life);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uPx * (90.0 + 160.0 * aSeed.w) * (0.6 + life) / -mv.z;
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uNight; varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard;
      float a = smoothstep(0.5, 0.1, d) * vA * 0.55; gl_FragColor = vec4(vec3(1.0) * mix(1.0, 0.4, uNight), a); }`
  });
  const foam = new THREE5.Points(pg, pMat);
  foam.name = "WATERFALL_foam";
  foam.renderOrder = 3;
  foam.frustumCulled = true;
  grp.add(foam);
  grp.userData.pointMaterial = pMat;
  return grp;
}
function buildMountain({ layout, field, textures, spec, uniforms }) {
  const mf = computeMountainField(layout, field, spec);
  mf._field = field;
  const rockMat = new THREE5.MeshStandardMaterial({
    map: textures.get("rock_albedo"),
    normalMap: textures.get("rock_normal"),
    roughnessMap: textures.get("rock_roughness"),
    normalScale: new THREE5.Vector2(1.4, 1.4),
    vertexColors: true,
    roughness: 1,
    metalness: 0
  });
  rockMat.name = "RWP_Rock";
  const boulderMat = new THREE5.MeshStandardMaterial({ map: rockMat.map, normalMap: rockMat.normalMap, roughnessMap: rockMat.roughnessMap, normalScale: new THREE5.Vector2(1.2, 1.2), color: "#d9cbb8", roughness: 1, name: "RWP_Boulder" });
  const columnMat = new THREE5.MeshStandardMaterial({ color: "#d8b878", roughness: 0.55, metalness: 0.15, emissive: "#000000" });
  columnMat.name = "RWP_RoyalColumn";
  const grp = new THREE5.Group();
  grp.name = "ROYAL_MOUNTAIN";
  grp.userData.featureId = "ROYAL_MOUNTAIN";
  const lod = new THREE5.LOD();
  lod.name = "ROYAL_MOUNTAIN_LOD";
  const hi = new THREE5.Mesh(buildMountainMesh(mf, field, textures, 1, 0.45), rockMat);
  hi.castShadow = hi.receiveShadow = true;
  hi.name = "mountain_LOD0";
  const lo = new THREE5.Mesh(buildMountainMesh(mf, field, textures, 3, 0), rockMat);
  lo.castShadow = lo.receiveShadow = true;
  lo.name = "mountain_LOD1";
  lod.addLevel(hi, 0);
  lod.addLevel(lo, 700);
  grp.add(lod);
  const rnd = mulberry(5);
  const geos = [boulderGeometry(3), boulderGeometry(11), boulderGeometry(19)];
  const spots = [];
  for (let t = 0; t < 4e3 && spots.length < 210; t++) {
    const x = mf.bb.x0 + rnd() * mf.bb.w, z = mf.bb.z0 + rnd() * mf.bb.d;
    const sdM = field.mountain(x, z), sdP = field.pool(x, z);
    if (sdM > -6 && sdM < 10 && sdP < -0.5 && sdP > -14) spots.push([x, z]);
  }
  geos.forEach((g, gi) => {
    const mine = spots.filter((_, i) => i % 3 === gi);
    const im = new THREE5.InstancedMesh(g, boulderMat, mine.length);
    const m = new THREE5.Matrix4(), q = new THREE5.Quaternion(), e = new THREE5.Euler();
    const white = new THREE5.Color(1, 1, 1);
    mine.forEach(([x, z], i) => {
      const s = 1.2 + rnd() * 3.2;
      q.setFromEuler(e.set(rnd() * 0.5, rnd() * 6.28, rnd() * 0.5));
      m.compose(new THREE5.Vector3(x, baseHeight(field, x, z) + mf.sample(x, z) * 0.8 + s * 0.25, z), q, new THREE5.Vector3(s * (0.8 + rnd() * 0.6), s, s * (0.8 + rnd() * 0.6)));
      im.setMatrixAt(i, m);
      im.setColorAt(i, white.clone().multiplyScalar(0.75 + rnd() * 0.3));
    });
    im.castShadow = im.receiveShadow = true;
    im.name = "boulders_" + gi;
    grp.add(im);
  });
  const columns = buildColumns(mf, layout, { column: columnMat });
  const waterfall = buildWaterfall(mf, field, spec, uniforms);
  return { group: grp, columns, waterfall, field: mf, rockMat, columnMat };
}
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// src/builders/bridges.js
import * as THREE6 from "three";
var PALETTE = ["#e63b2e", "#1d8fe0", "#f6c21c", "#2fb565", "#f27a1d", "#8b4fd8", "#16c1c8", "#ff5fa2"];
var _stripeTex = null;
function stripeTexture() {
  if (_stripeTex) return _stripeTex;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "#1f86d6";
  g.fillRect(0, 0, 512, 64);
  const band = (color, y0, amp, ph) => {
    g.beginPath();
    g.moveTo(0, 64);
    for (let x = 0; x <= 512; x += 8) g.lineTo(x, y0 + amp * Math.sin(x / 512 * Math.PI * 4 + ph));
    g.lineTo(512, 64);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  };
  band("#2fb565", 20, 6, 0);
  band("#f6c21c", 30, 6, 1);
  band("#e63b2e", 40, 5, 2);
  band("#1d8fe0", 52, 4, 3);
  _stripeTex = new THREE6.CanvasTexture(c);
  _stripeTex.wrapS = THREE6.RepeatWrapping;
  _stripeTex.colorSpace = THREE6.SRGBColorSpace;
  return _stripeTex;
}
function makeMaterials(textures) {
  return {
    deck: new THREE6.MeshStandardMaterial({ map: textures.variant("paving_albedo", 1, 1), color: "#e4e2dc", roughness: 0.8, name: "RWP_BridgeDeck" }),
    fascia: new THREE6.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.45, metalness: 0.2, name: "RWP_BridgeFascia" }),
    steelWhite: new THREE6.MeshStandardMaterial({ color: "#f4f6f8", roughness: 0.35, metalness: 0.55, name: "RWP_SteelWhite" }),
    steelColor: new THREE6.MeshStandardMaterial({ color: "#ffffff", roughness: 0.4, metalness: 0.45, name: "RWP_SteelPainted" }),
    glass: new THREE6.MeshStandardMaterial({ color: "#cfe9f2", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false, side: THREE6.DoubleSide, name: "RWP_RailGlass" }),
    panel: new THREE6.MeshStandardMaterial({ map: textures.get("bridge_panel"), roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.88, side: THREE6.DoubleSide, emissive: "#000000", emissiveMap: textures.get("bridge_panel"), emissiveIntensity: 0, name: "RWP_BridgeMosaic" }),
    pier: new THREE6.MeshStandardMaterial({ color: "#d8dde0", roughness: 0.7, name: "RWP_Concrete" }),
    plaza: new THREE6.MeshStandardMaterial({ color: "#e8e4da", roughness: 0.85, name: "RWP_Plaza" })
  };
}
function frames(samples) {
  return samples.map((s) => ({ ...s, nx: -s.tz, nz: s.tx }));
}
function deckGeometry(S, w, thick) {
  const pos = [], uv = [], idx = [], groups = [];
  const L = S.length;
  let acc = 0;
  const ring = (s, i) => {
    const hl = w / 2;
    return [[s.x + s.nx * hl, s.y, s.z + s.nz * hl], [s.x - s.nx * hl, s.y, s.z - s.nz * hl], [s.x - s.nx * hl, s.y - thick, s.z - s.nz * hl], [s.x + s.nx * hl, s.y - thick, s.z + s.nz * hl]];
  };
  const faces = [[0, 1, "top"], [3, 0, "side"], [1, 2, "side"], [2, 3, "bottom"]];
  const byGroup = { top: [], side: [], bottom: [] };
  for (const [a, b, gname] of faces) {
    acc = 0;
    const start = pos.length / 3;
    for (let i = 0; i < L; i++) {
      if (i) acc += Math.hypot(S[i].x - S[i - 1].x, S[i].z - S[i - 1].z);
      const r = ring(S[i], i);
      pos.push(...r[a], ...r[b]);
      uv.push(acc / (gname === "side" ? 24 : 6), 0, acc / (gname === "side" ? 24 : 6), 1);
    }
    for (let i = 0; i < L - 1; i++) {
      const p = start + i * 2;
      byGroup[gname].push(p, p + 2, p + 1, p + 1, p + 2, p + 3);
    }
  }
  let off = 0;
  for (const [gname, mi] of [["top", 0], ["side", 1], ["bottom", 2]]) {
    idx.push(...byGroup[gname]);
    groups.push([off, byGroup[gname].length, mi]);
    off += byGroup[gname].length;
  }
  const g = new THREE6.BufferGeometry();
  g.setAttribute("position", new THREE6.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE6.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  groups.forEach(([s, c, m]) => g.addGroup(s, c, m));
  g.computeVertexNormals();
  return g;
}
function railGlassGeometry(S, w, h) {
  const pos = [], idx = [];
  for (const side of [1, -1]) {
    const start = pos.length / 3;
    S.forEach((s) => {
      const x = s.x + side * s.nx * (w / 2 - 0.05), z = s.z + side * s.nz * (w / 2 - 0.05);
      pos.push(x, s.y, z, x, s.y + h, z);
    });
    for (let i = 0; i < S.length - 1; i++) {
      const p = start + i * 2;
      idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3);
    }
  }
  const g = new THREE6.BufferGeometry();
  g.setAttribute("position", new THREE6.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function railTubeGeometry(S, w, h, side) {
  const pts = S.map((s) => new THREE6.Vector3(s.x + side * s.nx * (w / 2 - 0.05), s.y + h, s.z + side * s.nz * (w / 2 - 0.05)));
  return new THREE6.TubeGeometry(new THREE6.CatmullRomCurve3(pts), Math.max(8, pts.length), 0.05, 6, false);
}
function tunnelSkin(S, w, i0, i1, rise) {
  const pos = [], uv = [], idx = [];
  const segA = 14;
  const R = w / 2 + 0.4;
  let acc = 0;
  for (let i = i0; i <= i1; i++) {
    const s = S[i];
    if (i > i0) acc += Math.hypot(s.x - S[i - 1].x, s.z - S[i - 1].z);
    for (let a = 0; a <= segA; a++) {
      const th = Math.PI * a / segA;
      const cx = Math.cos(th) * R, cy = Math.sin(th) * rise;
      pos.push(s.x + s.nx * cx, s.y + cy + 1, s.z + s.nz * cx);
      uv.push(acc / 4.5, a / segA * 2.5);
    }
  }
  const n = i1 - i0;
  for (let i = 0; i < n; i++) for (let a = 0; a < segA; a++) {
    const p = i * (segA + 1) + a;
    idx.push(p, p + segA + 1, p + 1, p + 1, p + segA + 1, p + segA + 2);
  }
  const g = new THREE6.BufferGeometry();
  g.setAttribute("position", new THREE6.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE6.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function buildBridges({ layout, field, features, textures }) {
  const mats = makeMaterials(textures);
  const root = new THREE6.Group();
  root.name = "Bridges";
  const decks = [];
  const postGeo = new THREE6.CylinderGeometry(0.16, 0.2, 1, 10);
  postGeo.translate(0, 0.5, 0);
  const ringGeo = new THREE6.TorusGeometry(1, 0.06, 6, 48);
  const bladeGeo = new THREE6.BoxGeometry(0.06, 1, 0.42);
  bladeGeo.translate(0, 0.5, 0);
  const strutGeo = new THREE6.CylinderGeometry(0.07, 0.07, 1, 6);
  strutGeo.translate(0, 0.5, 0);
  const archGeo = new THREE6.TorusGeometry(1, 0.12, 8, 28, Math.PI);
  const pierGeo = new THREE6.CylinderGeometry(0.55, 0.65, 1, 14);
  pierGeo.translate(0, 0.5, 0);
  for (const f of features.filter((q) => q.type === "bridge")) {
    const path = smoothOpen(f.path, 10);
    const w = f.deckWidthM.value;
    const clr = f.clearanceM.value;
    const L = polylineLength(path);
    let S = frames(sampleAlong(path, 1, false));
    S.push({ ...S[S.length - 1], x: path[path.length - 1][0], z: path[path.length - 1][1] });
    const yA = baseHeight(field, S[0].x, S[0].z) + 0.15, yB = baseHeight(field, S[S.length - 1].x, S[S.length - 1].z) + 0.15;
    let acc = 0;
    S = S.map((s, i) => {
      if (i) acc += Math.hypot(s.x - S[i - 1].x, s.z - S[i - 1].z);
      const t = acc / L;
      const arch = Math.pow(Math.sin(Math.PI * Math.min(1, t)), 0.7);
      return { ...s, t, s: acc, y: yA + (yB - yA) * t + Math.max(0, clr + 0.5 - (yA + (yB - yA) * t)) * arch };
    });
    decks.push({ S, w });
    const grp = new THREE6.Group();
    grp.name = f.id;
    grp.userData.featureId = f.id;
    const lod = new THREE6.LOD();
    lod.name = f.id + "_LOD";
    grp.add(lod);
    const hi = new THREE6.Group(), lo = new THREE6.Group();
    const dg = deckGeometry(S, w, 0.55);
    const deckMats = [mats.deck, mats.fascia, mats.pier];
    const deck = new THREE6.Mesh(dg, deckMats);
    deck.castShadow = deck.receiveShadow = true;
    deck.name = f.id + "_deck";
    hi.add(deck);
    const deckLo = new THREE6.Mesh(dg, deckMats);
    deckLo.name = f.id + "_deck_lo";
    lo.add(deckLo);
    const piers = S.filter((s, i) => i > 3 && i < S.length - 4 && i % 14 === 7 && field.lagoon(s.x, s.z) > 0);
    const pim = new THREE6.InstancedMesh(pierGeo, mats.pier, piers.length * 2);
    const m = new THREE6.Matrix4();
    piers.forEach((s, i) => {
      for (const sd of [-1, 1]) {
        const x = s.x + s.nx * sd * (w * 0.3), z = s.z + s.nz * sd * (w * 0.3);
        m.makeScale(1, s.y + 3, 1).setPosition(x, -3, z);
        pim.setMatrixAt(i * 2 + (sd > 0 ? 1 : 0), m);
      }
    });
    pim.name = f.id + "_piers";
    hi.add(pim);
    lo.add(pim.clone());
    const glass = new THREE6.Mesh(railGlassGeometry(S, w, 1.1), mats.glass);
    glass.renderOrder = 1;
    hi.add(glass);
    for (const side of [1, -1]) hi.add(new THREE6.Mesh(railTubeGeometry(S, w, 1.12, side), mats.steelWhite));
    const col = new THREE6.Color();
    if (f.style.startsWith("hoop")) {
      const st = S.filter((s, i) => i % 6 === 3 && i < S.length - 3);
      const posts = new THREE6.InstancedMesh(postGeo, mats.steelColor, st.length * 2);
      const rings = new THREE6.InstancedMesh(ringGeo, mats.steelWhite, st.length);
      const blades = new THREE6.InstancedMesh(bladeGeo, mats.steelColor, st.length * 10);
      const struts = new THREE6.InstancedMesh(strutGeo, mats.steelColor, st.length * 2);
      const q = new THREE6.Quaternion(), v = new THREE6.Vector3(), sc = new THREE6.Vector3(), e = new THREE6.Euler();
      st.forEach((s, i) => {
        const R = w / 2 + 1.3;
        const hpost = 5.2 + 1.6 * (i % 3 / 2);
        const yaw = Math.atan2(s.tx, s.tz);
        const tilt = (i % 2 ? 1 : -1) * 0.95;
        for (const sd of [0, 1]) {
          const sign = sd ? 1 : -1;
          const x = s.x + s.nx * sign * (w / 2 + 0.15), z = s.z + s.nz * sign * (w / 2 + 0.15);
          m.compose(v.set(x, s.y - 0.4, z), q.identity(), sc.set(1, hpost + 0.4, 1));
          posts.setMatrixAt(i * 2 + sd, m);
          posts.setColorAt(i * 2 + sd, col.set(PALETTE[(i * 2 + sd) % 4]));
          const dir = new THREE6.Vector3(-s.nx * sign * 1.2 + s.tx * 2.2, 3.2, -s.nz * sign * 1.2 + s.tz * 2.2);
          const len = dir.length();
          dir.normalize();
          q.setFromUnitVectors(new THREE6.Vector3(0, 1, 0), dir);
          m.compose(v.set(x, s.y + 1.2, z), q, sc.set(1, len, 1));
          struts.setMatrixAt(i * 2 + sd, m);
          struts.setColorAt(i * 2 + sd, col.set("#1d8fe0"));
        }
        const cy = s.y + 4.2;
        e.set(0, yaw, 0, "YXZ");
        q.setFromEuler(e);
        const qt = new THREE6.Quaternion().setFromAxisAngle(new THREE6.Vector3(1, 0, 0), tilt);
        const qRing = q.clone().multiply(qt);
        m.compose(v.set(s.x, cy, s.z), qRing, sc.set(R, R, R));
        rings.setMatrixAt(i, m);
        for (let b = 0; b < 10; b++) {
          const qb = qRing.clone().multiply(new THREE6.Quaternion().setFromAxisAngle(new THREE6.Vector3(0, 0, 1), b / 10 * Math.PI * 2));
          m.compose(v.set(s.x, cy, s.z), qb, sc.set(1, R * 0.97, 1));
          blades.setMatrixAt(i * 10 + b, m);
          blades.setColorAt(i * 10 + b, col.set(PALETTE[(b + i) % PALETTE.length]));
        }
      });
      for (const im of [posts, rings, blades, struts]) {
        im.castShadow = true;
        hi.add(im);
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }
      lo.add(posts.clone());
    } else {
      const n = S.length;
      const segs = [[Math.round(n * 0.06), Math.round(n * 0.44)], [Math.round(n * 0.56), Math.round(n * 0.94)]];
      const rise = 5.2;
      for (const [a, b] of segs) {
        const skin = new THREE6.Mesh(tunnelSkin(S, w, a, b, rise), mats.panel);
        skin.name = f.id + "_mosaic";
        skin.renderOrder = 1;
        hi.add(skin);
        lo.add(new THREE6.Mesh(skin.geometry, mats.panel));
      }
      const archSt = S.filter((s, i) => segs.some(([a, b]) => i >= a && i <= b && (i - a) % 3 === 0));
      const arches = new THREE6.InstancedMesh(archGeo, mats.steelColor, archSt.length);
      const q = new THREE6.Quaternion(), v = new THREE6.Vector3(), sc = new THREE6.Vector3();
      archSt.forEach((s, i) => {
        q.setFromAxisAngle(new THREE6.Vector3(0, 1, 0), Math.atan2(s.tx, s.tz));
        m.compose(v.set(s.x, s.y + 1, s.z), q, sc.set(w / 2 + 0.45, rise, 1));
        arches.setMatrixAt(i, m);
        arches.setColorAt(i, col.set(PALETTE[i % 5]));
      });
      arches.instanceColor.needsUpdate = true;
      arches.castShadow = true;
      hi.add(arches);
    }
    if (f.style === "hoop-plaza") {
      const end = field.lagoon(S[0].x, S[0].z) < field.lagoon(S[S.length - 1].x, S[S.length - 1].z) ? S[0] : S[S.length - 1];
      const cv = document.createElement("canvas");
      cv.width = cv.height = 256;
      const g = cv.getContext("2d");
      g.fillStyle = "#e8e4da";
      g.fillRect(0, 0, 256, 256);
      g.strokeStyle = "#b9b2a2";
      g.lineWidth = 6;
      g.beginPath();
      for (let t = 0; t < 6 * Math.PI; t += 0.05) {
        const r = 4 + t * 6.3;
        const X = 128 + r * Math.cos(t), Y = 128 + r * Math.sin(t);
        t ? g.lineTo(X, Y) : g.moveTo(X, Y);
      }
      g.stroke();
      ["#e63b2e", "#f6c21c", "#1d8fe0", "#2fb565"].forEach((c, i) => {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(128, 128);
        g.arc(128, 128, 22, i * Math.PI / 2, (i + 1) * Math.PI / 2);
        g.fill();
      });
      const tex = new THREE6.CanvasTexture(cv);
      tex.colorSpace = THREE6.SRGBColorSpace;
      const disc = new THREE6.Mesh(new THREE6.CylinderGeometry(9, 9.3, 0.5, 48), [new THREE6.MeshStandardMaterial({ color: "#d9d5cb", roughness: 0.8 }), new THREE6.MeshStandardMaterial({ map: tex, roughness: 0.8 }), mats.pier]);
      disc.position.set(end.x - end.tx * 6, baseHeight(field, end.x, end.z) + 0.1, end.z - end.tz * 6);
      disc.receiveShadow = true;
      disc.name = f.id + "_spiralPlaza";
      hi.add(disc);
    }
    lod.addLevel(hi, 0);
    lod.addLevel(lo, 650);
    grp.userData.lodRef = lod;
    root.add(grp);
  }
  const heightAt = (x, z) => {
    let best = null;
    for (const { S, w } of decks) for (const s of S) {
      const dx = x - s.x, dz = z - s.z;
      if (dx * dx + dz * dz < w / 2 * (w / 2)) {
        if (best == null || s.y > best) best = s.y;
      }
    }
    return best;
  };
  return { group: root, heightAt, materials: mats };
}

// src/builders/vegetation.js
import * as THREE7 from "three";
function pushTri(arr, col, a, b, c, ca, cb = ca, cc = ca) {
  arr.push(...a, ...b, ...c);
  col.push(...ca, ...cb, ...cc);
}
function trunk(pos, col, { H, lean, r0, rings, seg, scar }) {
  const pts = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    pts.push([lean * t * t, H * t, lean * 0.15 * Math.sin(t * 3)]);
  }
  const ringV = pts.map(([x, y, z], i) => {
    const t = i / rings;
    const r = r0 * (1 - 0.38 * t) * (1 + (scar ? 0.08 * Math.sin(i * 2.7) : 0));
    return Array.from({ length: seg }, (_, k) => {
      const a = k / seg * Math.PI * 2;
      return [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
    });
  });
  for (let i = 0; i < rings; i++) for (let k = 0; k < seg; k++) {
    const a = ringV[i][k], b = ringV[i][(k + 1) % seg], c = ringV[i + 1][k], d = ringV[i + 1][(k + 1) % seg];
    const s = 0.82 + 0.18 * (i % 2 ? 1 : 0.7);
    const cl = [0.48 * s, 0.4 * s, 0.31 * s];
    pushTri(pos, col, a, c, b, cl);
    pushTri(pos, col, b, c, d, cl);
  }
  return pts[pts.length - 1];
}
function coconutFrond(pos, col, top, { len, ang, lift, droop, leaflets, detail, rnd }) {
  const dir = [Math.cos(ang), 0, Math.sin(ang)];
  const side = [-dir[2], 0, dir[0]];
  const P = (u) => [top[0] + dir[0] * len * u, top[1] + len * (lift * u - droop * u * u), top[2] + dir[2] * len * u];
  const N = detail ? leaflets : 3;
  const g0 = [0.12, 0.3, 0.07], g1 = [0.2, 0.42, 0.1], g2 = [0.42, 0.47, 0.17];
  for (let i = 0; i < N; i++) {
    const u0 = 0.08 + i / N * 0.9, u1 = 0.08 + (i + 1) / N * 0.9;
    const a = P(u0), b = P(u1);
    const lw = (detail ? 1.2 : 1.35) * Math.sin(Math.PI * Math.min(1, u0 * 1.15)) + 0.12;
    const dropL = detail ? 0.45 : 0.3;
    const cA = i / N > 0.75 ? g2 : rnd() > 0.5 ? g0 : g1;
    for (const sd of [1, -1]) {
      const tip = [a[0] + side[0] * sd * lw + dir[0] * 0.7, a[1] - dropL * lw, a[2] + side[2] * sd * lw + dir[2] * 0.7];
      if (detail) pushTri(pos, col, a, b, tip, cA, cA, [cA[0] * 1.15, cA[1] * 1.1, cA[2]]);
      else {
        const tip2 = [b[0] + side[0] * sd * lw * 0.8, b[1] - dropL * lw, b[2] + side[2] * sd * lw * 0.8];
        pushTri(pos, col, a, b, tip, cA);
        pushTri(pos, col, b, tip2, tip, cA);
      }
    }
  }
  if (detail) {
    const r = 0.04;
    for (let i = 0; i < N; i++) {
      const a = P(0.08 + i / N * 0.9), b = P(0.08 + (i + 1) / N * 0.9);
      pushTri(pos, col, [a[0], a[1] + r, a[2]], [b[0], b[1] + r, b[2]], [a[0], a[1] - r, a[2]], [0.5, 0.5, 0.25]);
    }
  }
}
function fanFrond(pos, col, top, { len, ang, lift, rnd }) {
  const dir = [Math.cos(ang), 0, Math.sin(ang)];
  const side = [-dir[2], 0, dir[0]];
  const stalkEnd = [top[0] + dir[0] * len * 0.45, top[1] + len * lift * 0.45, top[2] + dir[2] * len * 0.45];
  const c = rnd() > 0.5 ? [0.22, 0.48, 0.16] : [0.3, 0.56, 0.2];
  const rays = 9;
  const R = len * 0.55;
  for (let i = 0; i < rays; i++) {
    const a0 = -1.2 + i / rays * 2.4, a1 = -1.2 + (i + 1) / rays * 2.4;
    const p = (a) => [stalkEnd[0] + (dir[0] * Math.cos(a) + side[0] * Math.sin(a)) * R, stalkEnd[1] + R * 0.35 + (i % 2 ? 0.12 : 0), stalkEnd[2] + (dir[2] * Math.cos(a) + side[2] * Math.sin(a)) * R];
    pushTri(pos, col, stalkEnd, p(a0), p(a1), c, [c[0] * 1.2, c[1] * 1.15, c[2]], [c[0] * 1.2, c[1] * 1.15, c[2]]);
  }
}
function palmGeometry({ H = 9, lean = 1, fronds = 11, detail = true, seed = 1, fan = false }) {
  const rnd = rng(seed);
  const pos = [], col = [];
  const top = trunk(pos, col, { H, lean, r0: fan ? 0.32 : 0.26, rings: detail ? 16 : 3, seg: detail ? 8 : 4, scar: detail });
  for (let i = 0; i < fronds; i++) {
    const ang = i / fronds * Math.PI * 2 + rnd() * 0.4;
    if (fan) fanFrond(pos, col, top, { len: 2.6 + rnd() * 0.6, ang, lift: 0.5 + rnd() * 0.5, rnd });
    else coconutFrond(pos, col, top, { len: 4.2 + rnd() * 1.4, ang, lift: 0.55 + rnd() * 0.5, droop: 0.9 + rnd() * 0.5, leaflets: 16, detail, rnd });
  }
  if (detail && !fan) {
    const nut = new THREE7.IcosahedronGeometry(0.2, 0);
    const np = nut.attributes.position;
    for (let c = 0; c < 5; c++) {
      const a = c / 5 * Math.PI * 2;
      for (let i = 0; i < np.count; i++) {
        pos.push(top[0] + Math.cos(a) * 0.32 + np.getX(i), top[1] - 0.35 + np.getY(i), top[2] + Math.sin(a) * 0.32 + np.getZ(i));
        col.push(0.42, 0.5, 0.12);
      }
    }
  }
  const g = new THREE7.BufferGeometry();
  g.setAttribute("position", new THREE7.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE7.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
var PALM_VARIANTS = [
  { name: "coconut_tall_lean", H: 11.5, lean: 1.8, fronds: 12, seed: 3 },
  { name: "coconut_mid", H: 9, lean: 0.9, fronds: 11, seed: 7 },
  { name: "coconut_short", H: 6.8, lean: 0.5, fronds: 10, seed: 11 },
  { name: "coconut_curved", H: 10.2, lean: 2.4, fronds: 13, seed: 17 },
  { name: "fan_palm", H: 3.6, lean: 0.15, fronds: 14, seed: 23, fan: true }
];
function placePalms({ layout, field, exclusions = [], bridgeHeightAt }) {
  const rnd = rng(2026);
  const out = [];
  const ok = (x, z) => field.park(x, z) > 2 && field.lagoon(x, z) < -2.5 && field.pool(x, z) < -2.8 && field.mountain(x, z) < -2.5 && !exclusions.some((e) => (x - e.x) ** 2 + (z - e.z) ** 2 < e.r * e.r) && bridgeHeightAt(x, z) == null;
  const row = (poly, spacing, kind, jitter = 1.5) => {
    for (const s of sampleAlong(poly, spacing)) {
      const x = s.x + (rnd() - 0.5) * jitter * 2, z = s.z + (rnd() - 0.5) * jitter * 2;
      if (!ok(x, z)) continue;
      out.push({ x, z, y: baseHeight(field, x, z), rot: rnd() * Math.PI * 2, scale: 0.85 + rnd() * 0.3, variant: kind === "fan" ? 4 : Math.floor(rnd() * 4) });
    }
  };
  const park = smoothClosed(layout.parkBoundary.polygon, 3), lagoon = smoothClosed(layout.lagoonOuter.polygon, 4), island = smoothClosed(layout.island.polygon, 4);
  row(offsetPolygon(park, -4), 7.5, "fan", 1);
  row(offsetPolygon(park, -9.5), 10, "coconut");
  row(offsetPolygon(lagoon, 6.5), 11, "coconut", 2);
  row(offsetPolygon(island, -6.5), 10, "coconut", 2);
  row(offsetPolygon(island, -13), 16, "coconut", 3);
  for (const p of Object.values(layout.pools)) {
    const sp = smoothClosed(p.polygon, 4);
    row(offsetPolygon(sp, 5), 9, "coconut", 1.5);
    row(offsetPolygon(sp, 15), 13, "coconut", 3);
  }
  return out;
}
var PalmSystem = class {
  constructor({ instances, lodDistance = 160 }) {
    this.instances = instances;
    this.lodDistance = lodDistance;
    this.group = new THREE7.Group();
    this.group.name = "PALMS";
    this.group.userData.featureId = "PALMS";
    const mat = new THREE7.MeshStandardMaterial({ vertexColors: true, side: THREE7.DoubleSide, roughness: 0.85, metalness: 0, name: "RWP_Palm" });
    this.material = mat;
    this.hi = [];
    this.lo = [];
    PALM_VARIANTS.forEach((v, i) => {
      const n = instances.filter((q) => q.variant === i).length || 1;
      const hi = new THREE7.InstancedMesh(palmGeometry({ ...v, detail: true }), mat, n);
      hi.name = `palm_${v.name}_LOD0`;
      const lo = new THREE7.InstancedMesh(palmGeometry({ ...v, detail: false, fronds: Math.max(6, Math.round(v.fronds * 0.6)) }), mat, n);
      lo.name = `palm_${v.name}_LOD1`;
      for (const m of [hi, lo]) {
        m.castShadow = true;
        m.receiveShadow = false;
        m.count = 0;
        m.frustumCulled = false;
        this.group.add(m);
      }
      this.hi.push(hi);
      this.lo.push(lo);
    });
    this._m = new THREE7.Matrix4();
    this._q = new THREE7.Quaternion();
    this._last = new THREE7.Vector3(1e9, 0, 0);
    this.update(new THREE7.Vector3(1e9, 1e9, 1e9), true);
  }
  /** camLocal: vị trí camera trong hệ park-local */
  update(camLocal, force = false) {
    if (!force && camLocal.distanceToSquared(this._last) < 16) return;
    this._last.copy(camLocal);
    const counts = this.hi.map(() => [0, 0]);
    const d2 = this.lodDistance * this.lodDistance;
    const up = new THREE7.Vector3(0, 1, 0);
    for (const p of this.instances) {
      const near = (p.x - camLocal.x) ** 2 + (p.y - camLocal.y) ** 2 + (p.z - camLocal.z) ** 2 < d2;
      const target = near ? this.hi[p.variant] : this.lo[p.variant];
      const c = counts[p.variant];
      this._q.setFromAxisAngle(up, p.rot);
      this._m.compose(new THREE7.Vector3(p.x, p.y, p.z), this._q, new THREE7.Vector3(p.scale, p.scale, p.scale));
      target.setMatrixAt(near ? c[0]++ : c[1]++, this._m);
    }
    this.hi.forEach((m, i) => {
      m.count = counts[i][0];
      m.instanceMatrix.needsUpdate = true;
    });
    this.lo.forEach((m, i) => {
      m.count = counts[i][1];
      m.instanceMatrix.needsUpdate = true;
    });
  }
};

// src/builders/structures.js
import * as THREE8 from "three";
var BRIGHT = ["#e63b2e", "#1d8fe0", "#f6c21c", "#2fb565", "#f27a1d", "#8b4fd8", "#16c1c8", "#ff5fa2", "#ffffff"];
function makeStructureMaterials(textures) {
  const thatchMap = textures.get("thatch_albedo"), thatchN = textures.get("thatch_normal");
  return {
    thatch: new THREE8.MeshStandardMaterial({ map: thatchMap, normalMap: thatchN, normalScale: new THREE8.Vector2(1.2, 1.2), roughness: 0.95, side: THREE8.DoubleSide, name: "RWP_Thatch" }),
    wood: new THREE8.MeshStandardMaterial({ map: textures.get("wood_albedo"), roughness: 0.8, name: "RWP_Wood" }),
    wall: new THREE8.MeshStandardMaterial({ color: "#f1ebdf", roughness: 0.85, emissive: "#000000", name: "RWP_Wall" }),
    windowWarm: new THREE8.MeshStandardMaterial({ color: "#3a4a52", roughness: 0.15, metalness: 0.3, emissive: "#ffb45c", emissiveIntensity: 0, name: "RWP_WindowWarm" }),
    fabric: new THREE8.MeshStandardMaterial({ color: "#fbfbf7", roughness: 0.7, side: THREE8.DoubleSide, emissive: "#fff1d6", emissiveIntensity: 0, name: "RWP_TentFabric" }),
    glass: new THREE8.MeshStandardMaterial({ color: "#9fc9d8", roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.5, emissive: "#ffcf8a", emissiveIntensity: 0, name: "RWP_Glass" }),
    orange: new THREE8.MeshStandardMaterial({ color: "#f28a1e", roughness: 0.6, name: "RWP_GateOrange" }),
    steel: new THREE8.MeshStandardMaterial({ color: "#dfe4e8", roughness: 0.35, metalness: 0.6, name: "RWP_Steel" }),
    paint: new THREE8.MeshStandardMaterial({ color: "#ffffff", roughness: 0.45, metalness: 0.1, name: "RWP_Painted" }),
    plastic: new THREE8.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35, metalness: 0, side: THREE8.DoubleSide, name: "RWP_Fiberglass" }),
    red: new THREE8.MeshStandardMaterial({ color: "#d9302b", roughness: 0.45, metalness: 0.3, name: "RWP_CoasterRed" }),
    concrete: new THREE8.MeshStandardMaterial({ color: "#d6d2c8", roughness: 0.9, name: "RWP_Concrete2" }),
    cable: new THREE8.LineBasicMaterial({ color: "#333333", name: "RWP_Cable" })
  };
}
var at = (field, [x, z], lift = 0) => new THREE8.Vector3(x, baseHeight(field, x, z) + lift, z);
function mesh(geo, mat, name, cast = true) {
  const m = new THREE8.Mesh(geo, mat);
  m.name = name;
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}
function thatchDome(r, h, M) {
  const g = new THREE8.Group();
  const wallH = Math.max(2.6, h * 0.22);
  const prof = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const rr = r * 1.08 * Math.pow(Math.cos(t * Math.PI / 2), 0.75) * (1 + 0.06 * Math.sin(t * Math.PI));
    prof.push(new THREE8.Vector2(Math.max(0.05, rr), wallH + (h - wallH) * Math.pow(t, 0.9)));
  }
  const roofG = new THREE8.LatheGeometry(prof, 36);
  const uv = roofG.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * r * 0.9, uv.getY(i) * (h - wallH) / 1.4);
  g.add(mesh(roofG, M.thatch, "roof"));
  const wall = new THREE8.CylinderGeometry(r * 0.82, r * 0.82, wallH, 32, 1, true);
  wall.translate(0, wallH / 2, 0);
  g.add(mesh(wall, M.windowWarm, "glazing"));
  const posts = new THREE8.InstancedMesh(new THREE8.CylinderGeometry(0.18, 0.2, wallH, 8).translate(0, wallH / 2, 0), M.wood, 14);
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2;
    posts.setMatrixAt(i, new THREE8.Matrix4().makeTranslation(Math.cos(a) * r * 0.86, 0, Math.sin(a) * r * 0.86));
  }
  g.add(posts);
  const fin = new THREE8.ConeGeometry(0.4, 1.6, 8);
  fin.translate(0, h + 0.7, 0);
  g.add(mesh(fin, M.wood, "finial"));
  return g;
}
function hipRoofGeometry(w, d, h, overhang = 1.2) {
  const W = w / 2 + overhang, D = d / 2 + overhang, r = Math.max(0, (w - d) / 2);
  const v = [[-W, 0, -D], [W, 0, -D], [W, 0, D], [-W, 0, D], [-r, h, 0], [r, h, 0]];
  const faces = [[0, 1, 5, 4], [2, 3, 4, 5], [1, 2, 5], [3, 0, 4]];
  const pos = [], uv = [];
  for (const f of faces) {
    const tri = f.length === 4 ? [[f[0], f[1], f[2]], [f[0], f[2], f[3]]] : [f];
    for (const t of tri) for (const k of t) {
      pos.push(...v[k]);
      uv.push((v[k][0] + v[k][2]) / 3, -v[k][1] / 1.2 + (Math.abs(v[k][2]) + Math.abs(v[k][0])) * 0);
    }
  }
  const g = new THREE8.BufferGeometry();
  g.setAttribute("position", new THREE8.Float32BufferAttribute(pos, 3));
  const p = g.attributes.position;
  const uvs = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    uvs.push((x + z * 0.3) / 3, (Math.max(Math.abs(x) - r, 0) + Math.abs(z)) / 1.6 + y * 0.2);
  }
  g.setAttribute("uv", new THREE8.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}
function thatchHall(w, d, h, M) {
  const g = new THREE8.Group();
  const wallH = 4;
  const body = new THREE8.BoxGeometry(w * 0.9, wallH, d * 0.9);
  body.translate(0, wallH / 2, 0);
  g.add(mesh(body, M.windowWarm, "glazing"));
  const deck = new THREE8.BoxGeometry(w + 3, 0.5, d + 3);
  deck.translate(0, 0.25, 0);
  g.add(mesh(deck, M.wood, "deck"));
  const roof = hipRoofGeometry(w, d, h - wallH, 1.6);
  roof.translate(0, wallH, 0);
  g.add(mesh(roof, M.thatch, "roof"));
  return g;
}
function serviceHub(fp, h, M) {
  const g = new THREE8.Group();
  const [W, D] = fp;
  const a = thatchHall(W * 0.62, D * 0.62, h, M);
  g.add(a);
  const b = thatchHall(W * 0.34, D * 0.4, h * 0.75, M);
  b.position.set(-W * 0.38, 0, D * 0.25);
  b.rotation.y = 0.2;
  g.add(b);
  const c = thatchHall(W * 0.3, D * 0.36, h * 0.7, M);
  c.position.set(W * 0.4, 0, -D * 0.2);
  c.rotation.y = -0.15;
  g.add(c);
  return g;
}
function smallBuilding(M, { w = 6, d = 4, wallH = 3, color } = {}) {
  const g = new THREE8.Group();
  const body = new THREE8.BoxGeometry(w, wallH, d);
  body.translate(0, wallH / 2, 0);
  g.add(mesh(body, color ? new THREE8.MeshStandardMaterial({ color, roughness: 0.7 }) : M.wall, "body"));
  const roof = hipRoofGeometry(w, d, 2.2, 0.8);
  roof.translate(0, wallH, 0);
  g.add(mesh(roof, M.thatch, "roof"));
  return g;
}
function thatchUmbrellaHut(M, r = 3, h = 4) {
  const g = new THREE8.Group();
  const post = new THREE8.CylinderGeometry(0.15, 0.18, h, 8);
  post.translate(0, h / 2, 0);
  g.add(mesh(post, M.wood, "post"));
  const cone = new THREE8.ConeGeometry(r, h * 0.45, 16, 1, true);
  cone.translate(0, h + h * 0.1, 0);
  g.add(mesh(cone, M.thatch, "roof"));
  const table = new THREE8.CylinderGeometry(1, 1, 0.1, 16);
  table.translate(0, 0.8, 0);
  g.add(mesh(table, M.wood, "table"));
  return g;
}
function tentRestaurant(h, M) {
  const g = new THREE8.Group();
  const box = new THREE8.BoxGeometry(34, 5, 18);
  box.translate(0, 2.5, 0);
  g.add(mesh(box, M.glass, "glassHall"));
  const plinth = new THREE8.BoxGeometry(38, 0.6, 22);
  plinth.translate(0, 0.3, 0);
  g.add(mesh(plinth, M.concrete, "plinth"));
  [[-13, 0, 1], [-5, -2, 1.25], [4, 1, 1.1], [12, -1, 0.95], [-1, 6, 0.8]].forEach(([x, z, s], i) => {
    const c = new THREE8.ConeGeometry(6.5 * s, h * s * 0.75, 6, 1, true);
    c.translate(0, 5 + h * s * 0.375, 0);
    const m = mesh(c, M.fabric, "tentSpire" + i);
    m.position.set(x, 0, z);
    m.rotation.y = i;
    g.add(m);
  });
  return g;
}
function gate(M) {
  const g = new THREE8.Group();
  for (const x of [-7, 7]) {
    const p = new THREE8.BoxGeometry(2.6, 8.5, 2.6);
    p.translate(x, 4.25, 0);
    g.add(mesh(p, M.orange, "pylon"));
  }
  const beam = new THREE8.BoxGeometry(17, 1.8, 3.2);
  beam.translate(0, 9.1, 0);
  g.add(mesh(beam, M.orange, "beam"));
  const roof = hipRoofGeometry(17, 3.2, 2.2, 1);
  roof.translate(0, 10, 0);
  g.add(mesh(roof, M.thatch, "roof"));
  return g;
}
function helixTube(from, height, turns, radius, color, M, tubeR = 0.6) {
  const pts = [];
  const n = 80;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = t * turns * Math.PI * 2;
    pts.push(new THREE8.Vector3(from.x + Math.cos(a) * radius * (0.4 + 0.6 * t), from.y + height * (1 - t), from.z + Math.sin(a) * radius * (0.4 + 0.6 * t)));
  }
  const mat = M.plastic.clone();
  mat.color.set(color);
  mat.name = "RWP_Slide_" + color;
  return mesh(new THREE8.TubeGeometry(new THREE8.CatmullRomCurve3(pts), 160, tubeR, 12, false), mat, "slideTube");
}
function towerFrame(w, h, M, levels = 3) {
  const g = new THREE8.Group();
  const post = new THREE8.CylinderGeometry(0.2, 0.2, h, 8);
  post.translate(0, h / 2, 0);
  const posts = new THREE8.InstancedMesh(post, M.steel, 4);
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], i) => posts.setMatrixAt(i, new THREE8.Matrix4().makeTranslation(a * w / 2, 0, b * w / 2)));
  posts.castShadow = true;
  g.add(posts);
  for (let l = 1; l <= levels; l++) {
    const p = new THREE8.BoxGeometry(w + 0.6, 0.25, w + 0.6);
    p.translate(0, h * l / levels, 0);
    g.add(mesh(p, M.wood, "platform" + l));
  }
  const roof = new THREE8.ConeGeometry(w * 0.85, 2.4, 4);
  roof.rotateY(Math.PI / 4);
  roof.translate(0, h + 1.2, 0);
  const rm = mesh(roof, M.paint.clone(), "towerRoof");
  rm.material.color.set("#1d8fe0");
  g.add(rm);
  return g;
}
function stripeTex(c1, c2) {
  const cv = document.createElement("canvas");
  cv.width = 8;
  cv.height = 64;
  const g = cv.getContext("2d");
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? c1 : c2;
    g.fillRect(0, i * 8, 8, 8);
  }
  const t = new THREE8.CanvasTexture(cv);
  t.colorSpace = THREE8.SRGBColorSpace;
  t.magFilter = THREE8.NearestFilter;
  return t;
}
function slideTornado(f, field, layout, M) {
  const g = new THREE8.Group();
  const H = f.towerHeightM.value;
  g.add(towerFrame(5, H, M, 3));
  const c = centroid(layout.pools.P01.polygon);
  const dir = new THREE8.Vector2(c[0] - f.position[0], c[1] - f.position[1]).normalize();
  const cols = ["#f6c21c", "#2fb565", "#e63b2e", "#1d8fe0"];
  cols.forEach((col, i) => {
    const a = i / cols.length * Math.PI * 2;
    g.add(helixTube(new THREE8.Vector3(Math.cos(a) * 3.2, 0.6, Math.sin(a) * 3.2), H - 1.5 - i * 1.5, 1.4 + i * 0.25, 5 + i * 1.6, col, M));
  });
  const funnel = new THREE8.ConeGeometry(7.5, 11, 32, 1, true);
  funnel.rotateZ(Math.PI / 2 - 0.35);
  const fm = M.plastic.clone();
  fm.color.set("#f27a1d");
  const fu = mesh(funnel, fm, "tornadoFunnel");
  fu.position.set(dir.x * 13, 6.2, dir.y * 13);
  fu.rotation.y = -Math.atan2(dir.y, dir.x);
  g.add(fu);
  return g;
}
function slideStormy(f, M) {
  const g = new THREE8.Group();
  const H = f.towerHeightM.value;
  const striped = new THREE8.MeshStandardMaterial({ map: stripeTex("#e63b2e", "#ffffff"), roughness: 0.4, name: "RWP_StripeRedWhite" });
  const blue = new THREE8.MeshStandardMaterial({ map: stripeTex("#1d8fe0", "#ffffff"), roughness: 0.4, name: "RWP_StripeBlueWhite" });
  [[-30, 0, blue], [-12, 2, striped], [-2, -1, striped], [14, 1, blue], [28, 0, striped]].forEach(([x, z, mat], i) => {
    const h = H * (0.75 + 0.25 * (i * 7 % 3) / 2);
    const t = new THREE8.CylinderGeometry(2.1, 2.3, h, 20);
    t.translate(0, h / 2, 0);
    const tm = mesh(t, mat, "stormyTower" + i);
    tm.position.set(x, 0, z - 6);
    g.add(tm);
    const capG = new THREE8.ConeGeometry(2.6, 2.2, 20);
    capG.translate(0, h + 1.1, 0);
    const cm = mesh(capG, M.paint, "cap" + i);
    cm.position.copy(tm.position);
    g.add(cm);
    const len = Math.hypot(h, 16);
    const slide = new THREE8.CylinderGeometry(0.9, 0.9, len, 12, 1, true, 0, Math.PI);
    const sm = M.plastic.clone();
    sm.color.set(BRIGHT[i % 6]);
    const s = mesh(slide, sm, "stormySlide" + i);
    s.rotation.x = Math.atan2(16, h);
    s.position.set(x, h / 2, z - 6 + 8);
    g.add(s);
  });
  return g;
}
function playStructure(M, size = 12, h = 6, rnd = rng(9)) {
  const g = new THREE8.Group();
  const post = new THREE8.CylinderGeometry(0.18, 0.18, h, 8).translate(0, h / 2, 0);
  const n = 9;
  const im = new THREE8.InstancedMesh(post, M.paint, n);
  const col = new THREE8.Color();
  for (let i = 0; i < n; i++) {
    const x = (i % 3 - 1) * size / 2.4, z = (Math.floor(i / 3) - 1) * size / 2.4;
    im.setMatrixAt(i, new THREE8.Matrix4().makeTranslation(x, 0, z));
    im.setColorAt(i, col.set(BRIGHT[i % 6]));
  }
  im.castShadow = true;
  g.add(im);
  for (const [y, s] of [[h * 0.45, 0.85], [h * 0.8, 0.6]]) {
    const p = new THREE8.BoxGeometry(size * s, 0.3, size * s);
    p.translate(0, y, 0);
    const m = mesh(p, M.paint.clone(), "deck");
    m.material.color.set("#1d8fe0");
    g.add(m);
  }
  const bucket = new THREE8.CylinderGeometry(1.4, 1, 1.6, 16, 1, true);
  bucket.translate(0, h + 1.2, 0);
  const bm = mesh(bucket, M.plastic.clone(), "tippingBucket");
  bm.material.color.set("#f6c21c");
  g.add(bm);
  for (let i = 0; i < 3; i++) {
    const sl = new THREE8.CylinderGeometry(0.7, 0.7, 7, 10, 1, true, 0, Math.PI);
    const m = mesh(sl, M.plastic.clone(), "miniSlide");
    m.material.color.set(BRIGHT[(i + 2) % 6]);
    m.rotation.x = 1;
    m.rotation.y = i * 2.1;
    m.position.set(Math.sin(i * 2.1) * size * 0.55, h * 0.3, Math.cos(i * 2.1) * size * 0.55);
    g.add(m);
  }
  return g;
}
function kayakGeometry() {
  const g = new THREE8.SphereGeometry(1, 12, 6);
  g.scale(0.35, 0.18, 2.1);
  return g;
}
function kayakDock(f, field, M) {
  const g = new THREE8.Group();
  const [x, z] = f.position;
  const e = 2;
  const gx = field.lagoon(x + e, z) - field.lagoon(x - e, z), gz = field.lagoon(x, z + e) - field.lagoon(x, z - e);
  const a = Math.atan2(gx, gz);
  const pier = new THREE8.BoxGeometry(3.2, 0.35, 18);
  pier.translate(0, 0.6, 9);
  const pm = mesh(pier, M.wood, "pier");
  pm.rotation.y = a;
  g.add(pm);
  const kg = kayakGeometry();
  const im = new THREE8.InstancedMesh(kg, M.plastic, 14);
  const col = new THREE8.Color();
  const m = new THREE8.Matrix4();
  const q = new THREE8.Quaternion();
  for (let i = 0; i < 14; i++) {
    let p;
    if (i < 8) {
      p = new THREE8.Vector3(-5 + i % 4 * 1.2, 0.9 + Math.floor(i / 4) * 0.7, -2);
      q.setFromAxisAngle(new THREE8.Vector3(0, 1, 0), 0);
    } else {
      const k = i - 8;
      p = new THREE8.Vector3(Math.sin(a) * (10 + k * 4) + Math.cos(a) * (k % 2 ? 4 : -4), -baseHeight(field, x, z) + 0.05, Math.cos(a) * (10 + k * 4) - Math.sin(a) * (k % 2 ? 4 : -4));
      q.setFromAxisAngle(new THREE8.Vector3(0, 1, 0), a + k);
    }
    m.compose(p, q, new THREE8.Vector3(1, 1, 1));
    im.setMatrixAt(i, m);
    im.setColorAt(i, col.set(BRIGHT[i % 8]));
  }
  im.name = "kayaks";
  g.add(im);
  return g;
}
function magicBike(f, M) {
  const g = new THREE8.Group();
  const H = f.railHeightM.value;
  const pts = [];
  for (let i = 0; i < 64; i++) {
    const a = i / 64 * Math.PI * 2;
    pts.push(new THREE8.Vector3(Math.cos(a) * 17, H + Math.sin(a * 2) * 0.8, Math.sin(a) * 8));
  }
  const curve = new THREE8.CatmullRomCurve3(pts, true);
  const rail = mesh(new THREE8.TubeGeometry(curve, 160, 0.25, 8, true), M.paint.clone(), "skyRail");
  rail.material.color.set("#8b4fd8");
  g.add(rail);
  const post = new THREE8.CylinderGeometry(0.22, 0.28, H, 8).translate(0, H / 2, 0);
  const posts = new THREE8.InstancedMesh(post, M.steel, 12);
  for (let i = 0; i < 12; i++) {
    const p = curve.getPointAt(i / 12);
    posts.setMatrixAt(i, new THREE8.Matrix4().makeTranslation(p.x, 0, p.z));
  }
  g.add(posts);
  const pods = new THREE8.InstancedMesh(new THREE8.SphereGeometry(0.7, 10, 8), M.plastic, 4);
  const col = new THREE8.Color();
  for (let i = 0; i < 4; i++) pods.setColorAt(i, col.set(BRIGHT[i]));
  g.add(pods);
  g.userData.animate = (t) => {
    for (let i = 0; i < 4; i++) {
      const p = curve.getPointAt((t * 0.02 + i / 4) % 1);
      pods.setMatrixAt(i, new THREE8.Matrix4().makeTranslation(p.x, p.y - 1, p.z));
    }
    pods.instanceMatrix.needsUpdate = true;
  };
  return g;
}
function zipline(f, M) {
  const g = new THREE8.Group();
  const H = f.towerHeightM.value;
  const tA = towerFrame(3.5, H, M, 2);
  g.add(tA);
  const tB = towerFrame(2.5, 4, M, 1);
  tB.position.set(-62, 0, 18);
  g.add(tB);
  const cg = new THREE8.BufferGeometry().setFromPoints([new THREE8.Vector3(0, H, 0), new THREE8.Vector3(-31, H * 0.45, 9), new THREE8.Vector3(-62, 4.5, 18)]);
  const cable = new THREE8.Line(cg, M.cable);
  cable.name = "zipCable";
  g.add(cable);
  const sw = new THREE8.Group();
  sw.position.set(-14, 0, -12);
  for (const x of [-5, 5]) for (const s of [-1, 1]) {
    const leg = new THREE8.CylinderGeometry(0.15, 0.15, 5.6, 8);
    leg.translate(0, 2.8, 0);
    const m = mesh(leg, M.steel, "swingLeg");
    m.position.set(x, 0, s * 1);
    m.rotation.x = s * 0.25;
    sw.add(m);
  }
  const top = new THREE8.CylinderGeometry(0.15, 0.15, 10.4, 8);
  top.rotateZ(Math.PI / 2);
  top.translate(0, 5.4, 0);
  sw.add(mesh(top, M.steel, "swingBeam"));
  for (let i = 0; i < 4; i++) {
    const seat = new THREE8.BoxGeometry(0.8, 0.1, 0.4);
    seat.translate(-3.6 + i * 2.4, 1, 0);
    sw.add(mesh(seat, M.paint, "seat"));
  }
  g.add(sw);
  return g;
}
function coaster(f, field, M) {
  const g = new THREE8.Group();
  const Hm = f.maxHeightM.value;
  const pts = [];
  for (let i = 0; i < 48; i++) {
    const a = i / 48 * Math.PI * 2;
    pts.push(new THREE8.Vector3(Math.sin(a) * 34, 2.2 + (Hm - 2.2) * (0.5 + 0.5 * Math.sin(a * 2 + 0.6)) * (0.6 + 0.4 * Math.cos(a)), Math.sin(a) * Math.cos(a) * 34));
  }
  const curve = new THREE8.CatmullRomCurve3(pts, true, "centripetal");
  const frames2 = curve.computeFrenetFrames(400, true);
  for (const off of [-0.55, 0.55]) {
    const rp = [];
    for (let i = 0; i < 400; i++) {
      const p = curve.getPointAt(i / 400);
      rp.push(p.clone().addScaledVector(frames2.binormals[i], off * 0 + 0).addScaledVector(new THREE8.Vector3(-frames2.tangents[i].z, 0, frames2.tangents[i].x).normalize(), off));
    }
    g.add(mesh(new THREE8.TubeGeometry(new THREE8.CatmullRomCurve3(rp, true), 400, 0.1, 6, true), M.red, "rail"));
  }
  const spine = mesh(new THREE8.TubeGeometry(curve, 300, 0.22, 8, true), M.red, "spine");
  g.add(spine);
  const sup = new THREE8.CylinderGeometry(0.18, 0.24, 1, 8).translate(0, 0.5, 0);
  const N = 36;
  const supports = new THREE8.InstancedMesh(sup, M.red, N);
  for (let i = 0; i < N; i++) {
    const p = curve.getPointAt(i / N);
    supports.setMatrixAt(i, new THREE8.Matrix4().makeScale(1, Math.max(0.1, p.y - 0.2), 1).setPosition(p.x, 0, p.z));
  }
  supports.castShadow = true;
  g.add(supports);
  const car = new THREE8.BoxGeometry(1.5, 0.9, 2.2);
  car.translate(0, 0.6, 0);
  const cars = new THREE8.InstancedMesh(car, M.plastic, 4);
  const col = new THREE8.Color();
  for (let i = 0; i < 4; i++) cars.setColorAt(i, col.set(["#f6c21c", "#1d8fe0", "#2fb565", "#e63b2e"][i]));
  g.add(cars);
  const m4 = new THREE8.Matrix4(), q = new THREE8.Quaternion(), up = new THREE8.Vector3(0, 1, 0);
  g.userData.animate = (t) => {
    const u0 = t * 0.045 % 1;
    for (let i = 0; i < 4; i++) {
      const u = (u0 + i * 0.012) % 1;
      const p = curve.getPointAt(u), tg = curve.getTangentAt(u);
      q.setFromUnitVectors(new THREE8.Vector3(0, 0, 1), tg);
      m4.compose(p, q, new THREE8.Vector3(1, 1, 1));
      cars.setMatrixAt(i, m4);
    }
    cars.instanceMatrix.needsUpdate = true;
  };
  return g;
}
function balloonTower(f, M) {
  const g = new THREE8.Group();
  const H = f.heightM.value;
  const mast = new THREE8.CylinderGeometry(0.6, 0.9, H, 16);
  mast.translate(0, H / 2, 0);
  const mm = mesh(mast, M.paint.clone(), "mast");
  mm.material.color.set("#f6c21c");
  g.add(mm);
  const hub = new THREE8.Group();
  hub.position.y = H;
  g.add(hub);
  const topCap = new THREE8.ConeGeometry(2.2, 2.4, 16);
  topCap.translate(0, 1.2, 0);
  const tc = mesh(topCap, M.paint.clone(), "cap");
  tc.material.color.set("#e63b2e");
  hub.add(tc);
  const balloon = new THREE8.SphereGeometry(1.6, 16, 12);
  balloon.scale(1, 1.2, 1);
  const basket = new THREE8.CylinderGeometry(0.7, 0.6, 0.9, 10);
  basket.translate(0, -2.4, 0);
  const balloons = new THREE8.InstancedMesh(balloon, M.plastic, 8), baskets = new THREE8.InstancedMesh(basket, M.wood, 8);
  const col = new THREE8.Color();
  for (let i = 0; i < 8; i++) balloons.setColorAt(i, col.set(BRIGHT[i]));
  g.add(balloons, baskets);
  const arm = new THREE8.CylinderGeometry(0.1, 0.1, 5.5, 6);
  arm.rotateZ(Math.PI / 2);
  arm.translate(2.75, 0, 0);
  const arms = new THREE8.InstancedMesh(arm, M.steel, 8);
  hub.add(arms);
  for (let i = 0; i < 8; i++) arms.setMatrixAt(i, new THREE8.Matrix4().makeRotationY(i / 8 * Math.PI * 2));
  const m4 = new THREE8.Matrix4();
  g.userData.animate = (t) => {
    hub.rotation.y = t * 0.35;
    const lift = (Math.sin(t * 0.25) * 0.5 + 0.5) * (H - 6);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + t * 0.35;
      m4.makeTranslation(Math.cos(a) * 5.6, 4 + lift, -Math.sin(a) * 5.6);
      balloons.setMatrixAt(i, m4);
      baskets.setMatrixAt(i, m4);
    }
    balloons.instanceMatrix.needsUpdate = baskets.instanceMatrix.needsUpdate = true;
  };
  g.userData.animate(0);
  return g;
}
function tentPavilion(M) {
  const g = new THREE8.Group();
  [[0, 0, "#ff5fa2"], [8, 3, "#8b4fd8"], [-7, 4, "#16c1c8"]].forEach(([x, z, c], i) => {
    const t = new THREE8.ConeGeometry(4.5, 4, 4, 1, true);
    t.rotateY(Math.PI / 4);
    t.translate(0, 5, 0);
    const m = mesh(t, M.fabric.clone(), "tent" + i);
    m.material.color.set(c);
    m.position.set(x, 0, z);
    g.add(m);
    const b = new THREE8.BoxGeometry(5.5, 3, 5.5);
    b.translate(0, 1.5, 0);
    const bm = mesh(b, M.wall, "booth" + i);
    bm.position.set(x, 0, z);
    g.add(bm);
  });
  return g;
}
function splashPad(M, r = 9, color = "#1d8fe0") {
  const g = new THREE8.Group();
  const pad = new THREE8.CylinderGeometry(r, r, 0.12, 40);
  pad.translate(0, 0.06, 0);
  const pm = mesh(pad, M.paint.clone(), "pad", false);
  pm.material.color.set("#7fd0e8");
  g.add(pm);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    const arch = new THREE8.TorusGeometry(2.2, 0.15, 8, 20, Math.PI);
    const m = mesh(arch, M.paint.clone(), "sprayArch");
    m.material.color.set(i % 2 ? color : "#f6c21c");
    m.position.set(Math.cos(a) * r * 0.55, 0, Math.sin(a) * r * 0.55);
    m.rotation.y = a;
    g.add(m);
  }
  return g;
}
function buildFeatureObject(f, ctx) {
  const { field, layout, M } = ctx;
  if (!f.position && !["sandyPark"].includes(f.type)) return null;
  let o = null;
  switch (f.type) {
    case "thatchDome":
      o = thatchDome(f.radiusM.value, f.heightM.value, M);
      break;
    case "thatchHall":
      o = serviceHub(f.footprintM.value, f.heightM.value, M);
      break;
    case "tentRestaurant":
      o = tentRestaurant(f.heightM.value, M);
      break;
    case "serviceKiosk":
      o = f.serviceType === "ticket" ? smallBuilding(M, { w: 5, d: 3.5, color: "#f7e6c4" }) : smallBuilding(M, { w: f.serviceType === "medical" ? 8 : 7, d: 5, color: f.serviceType === "medical" ? "#ffffff" : null });
      break;
    case "kiosk":
      o = thatchUmbrellaHut(M, 3.4, 3.4);
      break;
    case "restHut":
      o = thatchUmbrellaHut(M, 3, 3.8);
      break;
    case "gate":
      o = gate(M);
      break;
    case "slideTornado":
      o = slideTornado(f, field, layout, M);
      break;
    case "slideStormy":
      o = slideStormy(f, M);
      break;
    case "waterPlayground":
      o = playStructure(M, 14, 7);
      break;
    case "splashPlay":
      o = splashPad(M, 9);
      o.add(playStructure(M, 7, 4.5));
      break;
    case "kayakDock":
      o = kayakDock(f, field, M);
      break;
    case "tentPavilion":
      o = tentPavilion(M);
      break;
    case "magicBike":
      o = magicBike(f, M);
      break;
    case "zipline":
      o = zipline(f, M);
      break;
    case "coaster":
      o = coaster(f, field, M);
      break;
    case "balloonTower":
      o = balloonTower(f, M);
      break;
    default:
      return null;
  }
  o.position.copy(at(field, f.position, f.type === "kayakDock" ? 0 : 0.02));
  if (f.type === "slideStormy") o.position.z -= 2;
  o.name = f.id;
  o.userData.featureId = f.id;
  o.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = c.castShadow ?? true;
      c.receiveShadow = true;
    }
  });
  return o;
}
function buildBeachFurniture({ layout, field, M, exclusions = [] }) {
  const rnd = rng(77);
  const grp = new THREE8.Group();
  grp.name = "BeachFurniture";
  const spots = [];
  const ok = (x, z) => field.park(x, z) > 3 && field.lagoon(x, z) < -3 && field.pool(x, z) < -2.5 && field.mountain(x, z) < -2 && !exclusions.some((e) => (x - e.x) ** 2 + (z - e.z) ** 2 < e.r * e.r);
  const ring = (poly, off, spacing) => {
    for (const s of sampleAlong(offsetPolygon(smoothClosed(poly, 4), off), spacing)) if (ok(s.x, s.z) && rnd() > 0.12) spots.push({ x: s.x, z: s.z, a: Math.atan2(s.tx, s.tz) });
  };
  for (const p of Object.values(layout.pools)) ring(p.polygon, 7.5, 6.5);
  ring(layout.island.polygon, -4.5, 9);
  ring(layout.lagoonOuter.polygon, 4.5, 10);
  const umbGeo = new THREE8.ConeGeometry(1.5, 0.7, 10, 1, true);
  umbGeo.translate(0, 2.5, 0);
  const poleGeo = new THREE8.CylinderGeometry(0.04, 0.04, 2.6, 6);
  poleGeo.translate(0, 1.3, 0);
  const loungerGeo = new THREE8.BoxGeometry(0.7, 0.35, 1.9);
  loungerGeo.translate(0, 0.3, 0);
  const umb = new THREE8.InstancedMesh(umbGeo, M.fabric.clone(), spots.length);
  umb.material.emissiveIntensity = 0;
  umb.material.side = THREE8.DoubleSide;
  const pole = new THREE8.InstancedMesh(poleGeo, M.steel, spots.length);
  const lounger = new THREE8.InstancedMesh(loungerGeo, M.paint, spots.length * 2);
  const col = new THREE8.Color();
  const m = new THREE8.Matrix4(), q = new THREE8.Quaternion(), v = new THREE8.Vector3(), one = new THREE8.Vector3(1, 1, 1);
  const umbColors = ["#f27a1d", "#e63b2e", "#1d8fe0", "#ffffff", "#f6c21c", "#2fb565", "#16c1c8"];
  spots.forEach((s, i) => {
    const y = baseHeight(field, s.x, s.z);
    q.setFromAxisAngle(new THREE8.Vector3(0, 1, 0), s.a);
    m.compose(v.set(s.x, y, s.z), q, one);
    umb.setMatrixAt(i, m);
    pole.setMatrixAt(i, m);
    umb.setColorAt(i, col.set(umbColors[Math.floor(rnd() * umbColors.length)]));
    for (const k of [0, 1]) {
      const ox = k ? 0.6 : -0.6;
      m.compose(v.set(s.x + Math.cos(s.a) * ox, y, s.z - Math.sin(s.a) * ox), q, one);
      lounger.setMatrixAt(i * 2 + k, m);
    }
  });
  umb.name = "UMBRELLAS";
  umb.userData.featureId = "UMBRELLAS";
  pole.name = "UMBRELLA_poles";
  lounger.name = "LOUNGERS";
  lounger.userData.featureId = "LOUNGERS";
  [umb, pole, lounger].forEach((x) => {
    x.castShadow = true;
    grp.add(x);
  });
  const towers = [];
  for (const p of Object.values(layout.pools)) {
    let best = null;
    for (const [x, z] of p.polygon) {
      const d = Math.hypot(x - p.waveOrigin[0], z - p.waveOrigin[1]);
      if (!best || d > best.d) best = { x, z, d };
    }
    const c = centroid(p.polygon);
    const dx = best.x - c[0], dz = best.z - c[1], L = Math.hypot(dx, dz);
    for (const s of [-1, 1]) {
      const x = best.x + dx / L * 4 + -dz / L * s * 12, z = best.z + dz / L * 4 + dx / L * s * 12;
      if (field.pool(x, z) < -1) towers.push([x, z]);
    }
  }
  for (const s of sampleAlong(offsetPolygon(smoothClosed(layout.island.polygon, 4), -3), 140)) if (ok(s.x, s.z)) towers.push([s.x, s.z]);
  const tg = new THREE8.Group();
  tg.name = "LIFEGUARD_TOWERS";
  tg.userData.featureId = "LIFEGUARD_TOWERS";
  const leg = new THREE8.BoxGeometry(0.12, 2.2, 0.12);
  leg.translate(0, 1.1, 0);
  const seat = new THREE8.BoxGeometry(1.4, 0.9, 1.2);
  seat.translate(0, 2.6, 0);
  const roof = new THREE8.ConeGeometry(1.2, 0.6, 4, 1, true);
  roof.rotateY(Math.PI / 4);
  roof.translate(0, 3.6, 0);
  const legs = new THREE8.InstancedMesh(leg, M.paint, towers.length * 4), seats = new THREE8.InstancedMesh(seat, M.red, towers.length), roofs = new THREE8.InstancedMesh(roof, M.fabric, towers.length);
  towers.forEach(([x, z], i) => {
    const y = baseHeight(field, x, z);
    m.makeTranslation(x, y, z);
    seats.setMatrixAt(i, m);
    roofs.setMatrixAt(i, m);
    [[-0.6, -0.5], [0.6, -0.5], [0.6, 0.5], [-0.6, 0.5]].forEach(([a, b], k) => legs.setMatrixAt(i * 4 + k, new THREE8.Matrix4().makeTranslation(x + a, y, z + b)));
  });
  tg.add(legs, seats, roofs);
  grp.add(tg);
  return { group: grp, counts: { umbrellas: spots.length, loungers: spots.length * 2, lifeguardTowers: towers.length } };
}

// src/CameraRig.js
import * as THREE9 from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
var CameraRig = class {
  constructor({ camera, domElement, park, eyeHeight = 1.65 }) {
    this.camera = camera;
    this.dom = domElement;
    this.park = park;
    this.eyeHeight = eyeHeight;
    this.mode = "flycam";
    this.orbit = new OrbitControls(camera, domElement);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.08;
    this.orbit.maxPolarAngle = THREE9.MathUtils.degToRad(88);
    this.orbit.minDistance = 8;
    this.orbit.maxDistance = 4e3;
    this.orbit.screenSpacePanning = false;
    this.keys = /* @__PURE__ */ new Set();
    this.yaw = 0;
    this.pitch = 0;
    this._drag = null;
    this._tween = null;
    this._onKey = (e) => {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      e.type === "keydown" ? this.keys.add(e.code) : this.keys.delete(e.code);
    };
    addEventListener("keydown", this._onKey);
    addEventListener("keyup", this._onKey);
    this._pd = (e) => {
      if (this.mode !== "eye") return;
      this._drag = { x: e.clientX, y: e.clientY };
      this.dom.setPointerCapture?.(e.pointerId);
    };
    this._pm = (e) => {
      if (this.mode !== "eye" || !this._drag) return;
      this.yaw -= (e.clientX - this._drag.x) * 35e-4;
      this.pitch = THREE9.MathUtils.clamp(this.pitch - (e.clientY - this._drag.y) * 35e-4, -1.3, 1.3);
      this._drag = { x: e.clientX, y: e.clientY };
    };
    this._pu = () => {
      this._drag = null;
    };
    this.dom.addEventListener("pointerdown", this._pd);
    this.dom.addEventListener("pointermove", this._pm);
    addEventListener("pointerup", this._pu);
  }
  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    if (mode === "eye") {
      this.orbit.enabled = false;
      const dir = new THREE9.Vector3();
      this.camera.getWorldDirection(dir);
      this.yaw = Math.atan2(-dir.x, -dir.z);
      this.pitch = 0;
      const p = this.camera.position;
      p.y = this.park.getHeightAtWorld(p) + this.eyeHeight;
    } else {
      this.orbit.enabled = true;
      const dir = new THREE9.Vector3();
      this.camera.getWorldDirection(dir);
      this.orbit.target.copy(this.camera.position).addScaledVector(dir, 60);
      this.orbit.target.y = 0;
    }
  }
  /** Bay tới điểm nhìn: pos & target theo toạ độ world. Trả về Promise */
  flyTo(pos, target, duration = 2.2) {
    const p0 = this.camera.position.clone(), t0 = this.mode === "flycam" ? this.orbit.target.clone() : this.camera.position.clone().add(this.camera.getWorldDirection(new THREE9.Vector3()).multiplyScalar(50));
    return new Promise((res) => {
      this._tween = { p0, t0, p1: pos.clone(), t1: target.clone(), t: 0, d: duration, res };
    });
  }
  update(dt) {
    if (this._tween) {
      const tw = this._tween;
      tw.t += dt / tw.d;
      const k = tw.t >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * tw.t);
      const arc = Math.sin(Math.PI * k) * tw.p0.distanceTo(tw.p1) * 0.18;
      this.camera.position.lerpVectors(tw.p0, tw.p1, k).y += arc;
      const tg = new THREE9.Vector3().lerpVectors(tw.t0, tw.t1, k);
      if (this.mode === "flycam") {
        this.orbit.target.copy(tg);
        this.camera.lookAt(tg);
      } else {
        this.camera.lookAt(tg);
        const d = tg.clone().sub(this.camera.position);
        this.yaw = Math.atan2(-d.x, -d.z);
        this.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
      }
      if (tw.t >= 1) {
        this._tween = null;
        tw.res();
      }
      return;
    }
    const K = this.keys;
    const run = K.has("ShiftLeft") || K.has("ShiftRight");
    const f = (K.has("KeyW") || K.has("ArrowUp") ? 1 : 0) - (K.has("KeyS") || K.has("ArrowDown") ? 1 : 0);
    const r = (K.has("KeyD") || K.has("ArrowRight") ? 1 : 0) - (K.has("KeyA") || K.has("ArrowLeft") ? 1 : 0);
    if (this.mode === "eye") {
      const sp = (run ? 9 : 3.2) * dt;
      const fw = new THREE9.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), rt = new THREE9.Vector3(-fw.z, 0, fw.x);
      const p = this.camera.position;
      p.addScaledVector(fw, f * sp).addScaledVector(rt, r * sp);
      const gy = this.park.getHeightAtWorld(p) + this.eyeHeight;
      p.y += (gy - p.y) * Math.min(1, dt * 10);
      this.camera.quaternion.setFromEuler(new THREE9.Euler(this.pitch, this.yaw, 0, "YXZ"));
    } else {
      const dist = this.camera.position.distanceTo(this.orbit.target);
      const sp = Math.max(10, dist * 0.6) * dt * (run ? 3 : 1);
      const fw = new THREE9.Vector3();
      this.camera.getWorldDirection(fw);
      fw.y = 0;
      fw.normalize();
      const rt = new THREE9.Vector3(-fw.z, 0, fw.x);
      const up = (K.has("KeyE") ? 1 : 0) - (K.has("KeyQ") ? 1 : 0);
      const move = new THREE9.Vector3().addScaledVector(fw, f * sp).addScaledVector(rt, r * sp).add(new THREE9.Vector3(0, up * sp, 0));
      if (move.lengthSq()) {
        this.camera.position.add(move);
        this.orbit.target.add(move);
      }
      this.orbit.update();
    }
  }
  dispose() {
    removeEventListener("keydown", this._onKey);
    removeEventListener("keyup", this._onKey);
    this.dom.removeEventListener("pointerdown", this._pd);
    this.dom.removeEventListener("pointermove", this._pm);
    removeEventListener("pointerup", this._pu);
    this.orbit.dispose();
  }
};

// src/environment.js
import * as THREE10 from "three";
import { Sky } from "three/addons/objects/Sky.js";
var PRESETS = {
  day: { elev: 58, azim: 135, turbidity: 2.6, rayleigh: 2.4, mie: 3e-3, mieG: 0.78, sun: "#fff1de", sunI: 2.7, hemiSky: "#bfe0ff", hemiGround: "#bcae90", hemiI: 0.45, exposure: 0.42, fog: "#bcd6e6", fogD: 9e-5, night: 0 },
  sunset: { elev: 3.2, azim: 255, turbidity: 9, rayleigh: 2.8, mie: 6e-3, mieG: 0.92, sun: "#ffab66", sunI: 2.1, hemiSky: "#ffc59c", hemiGround: "#6e5a4e", hemiI: 0.42, exposure: 0.55, fog: "#e9b79a", fogD: 16e-5, night: 0.25 },
  night: { elev: -12, azim: 255, turbidity: 2, rayleigh: 0.4, mie: 2e-3, mieG: 0.7, sun: "#9fb7ff", sunI: 0.28, hemiSky: "#3a5285", hemiGround: "#1c2230", hemiI: 0.4, exposure: 0.75, fog: "#0d1626", fogD: 18e-5, night: 1 }
};
function createEnvironment({ renderer, scene, shadowSize = 340, shadowMapSize = 4096 }) {
  renderer.toneMapping = THREE10.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE10.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE10.PCFSoftShadowMap;
  const sky = new Sky();
  sky.scale.setScalar(18e3);
  sky.name = "RWP_Sky";
  scene.add(sky);
  const sun = new THREE10.DirectionalLight("#ffffff", 3);
  sun.name = "RWP_Sun";
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -shadowSize / 2;
  sc.right = sc.top = shadowSize / 2;
  sc.near = 1;
  sc.far = 2500;
  sun.shadow.bias = -4e-4;
  sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);
  const hemi = new THREE10.HemisphereLight("#cfe8ff", "#d8cdb0", 0.7);
  scene.add(hemi);
  scene.fog = new THREE10.FogExp2("#cfe2ee", 1e-4);
  const pmrem = new THREE10.PMREMGenerator(renderer);
  let envRT = null;
  const skyScene = new THREE10.Scene();
  const skyClone = new Sky();
  skyClone.scale.setScalar(1e3);
  skyScene.add(skyClone);
  const sunDir = new THREE10.Vector3(), lightVec = new THREE10.Vector3(0, 1, 0);
  let preset = "day";
  const nightStars = makeStars();
  nightStars.visible = false;
  scene.add(nightStars);
  function apply(name, park) {
    const p = PRESETS[name];
    if (!p) throw new Error("preset kh\xF4ng h\u1EE3p l\u1EC7: " + name);
    preset = name;
    const phi = THREE10.MathUtils.degToRad(90 - Math.max(p.elev, -4)), th = THREE10.MathUtils.degToRad(p.azim);
    sunDir.setFromSphericalCoords(1, phi, th);
    for (const s of [sky, skyClone]) {
      const u = s.material.uniforms;
      u.turbidity.value = p.turbidity;
      u.rayleigh.value = p.rayleigh;
      u.mieCoefficient.value = p.mie;
      u.mieDirectionalG.value = p.mieG;
      u.sunPosition.value.copy(sunDir);
    }
    const lightDir = p.elev < 0 ? new THREE10.Vector3().setFromSphericalCoords(1, THREE10.MathUtils.degToRad(40), th + Math.PI) : sunDir;
    lightVec.copy(lightDir);
    sun.position.copy(lightDir).multiplyScalar(900);
    sun.color.set(p.sun);
    sun.intensity = p.sunI;
    hemi.color.set(p.hemiSky);
    hemi.groundColor.set(p.hemiGround);
    hemi.intensity = p.hemiI;
    renderer.toneMappingExposure = p.exposure;
    scene.fog.color.set(p.fog);
    scene.fog.density = p.fogD;
    envRT?.dispose();
    envRT = pmrem.fromScene(skyScene, 0, 1, 5e3);
    scene.environment = envRT.texture;
    scene.environmentIntensity = name === "night" ? 0.35 : 0.7;
    sky.visible = true;
    nightStars.visible = name === "night";
    if (park) park.setTimeOfDay(name);
  }
  const _t = new THREE10.Vector3();
  function update(focus) {
    _t.copy(focus);
    sun.target.position.copy(_t);
    sun.position.copy(_t).addScaledVector(lightVec, 900);
    sun.target.updateMatrixWorld();
  }
  return { sky, sun, hemi, apply, update, get preset() {
    return preset;
  }, dispose() {
    envRT?.dispose();
    pmrem.dispose();
  } };
}
function makeStars() {
  const n = 1500, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = new THREE10.Vector3().randomDirection();
    v.y = Math.abs(v.y) + 0.05;
    v.normalize().multiplyScalar(16e3);
    p.set([v.x, v.y, v.z], i * 3);
  }
  const g = new THREE10.BufferGeometry();
  g.setAttribute("position", new THREE10.BufferAttribute(p, 3));
  const s = new THREE10.Points(g, new THREE10.PointsMaterial({ color: "#ffffff", size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 }));
  s.name = "RWP_Stars";
  return s;
}

// src/RoyalWavePark3D.js
var RoyalWavePark3D = class extends THREE11.EventDispatcher {
  /**
   * @param {object} o
   * @param {object} o.catalog                 nội dung data/catalog.json
   * @param {string} [o.textureBaseUrl]        thư mục texture
   * @param {Object<string,string>} [o.textureUrls] ghi đè url texture (data URI…)
   * @param {'high'|'low'} [o.quality]
   * @param {'apartment'|'visit'|'auto'} [o.viewMode] apartment = chỉ lớp xa; visit = tải chi tiết; auto = theo khoảng cách
   * @param {number} [o.detailLoadDistance]   (auto) khoảng cách (m) từ camera tới mép công viên để tải chi tiết
   * @param {boolean} [o.showSurround]          vẽ dải nền 30 m quanh ranh giới (bãi xe nằm ngoài ranh giới)
   * @param {string} [o.detailGlbUrl]           (tuỳ chọn) GLB chi tiết thay thế cho bộ dựng thủ tục
   */
  constructor(o = {}) {
    super();
    if (!o.catalog) throw new Error("RoyalWavePark3D: thi\u1EBFu catalog");
    this.catalog = structuredClone(o.catalog);
    this.opts = { quality: "high", viewMode: "auto", detailLoadDistance: 450, showSurround: true, ...o };
    this.layout = this.catalog.layout;
    this.spec = this.catalog.spec;
    this.root = new THREE11.Group();
    this.root.name = "RoyalWavePark3D";
    this.root.userData = { module: "RoyalWavePark3D", version: this.catalog.version, units: "m", upAxis: "Y" };
    this.farGroup = new THREE11.Group();
    this.farGroup.name = "LOD_far";
    this.detailGroup = new THREE11.Group();
    this.detailGroup.name = "LOD_detail_lazy";
    this.root.add(this.farGroup, this.detailGroup);
    this.textures = new TextureLibrary({ baseUrl: o.textureBaseUrl ?? "./textures/", urls: o.textureUrls ?? {} });
    this.geo = new GeoReference(this.catalog.geoReference);
    this.features = new Map(this.catalog.features.map((f) => [f.id, f]));
    this.objects = /* @__PURE__ */ new Map();
    this.animators = [];
    this.time = 0;
    this.detailState = "none";
    this._camLocal = new THREE11.Vector3();
    this._inv = new THREE11.Matrix4();
    this._v = new THREE11.Vector3();
    this.reflection = null;
    this.timeOfDay = "day";
  }
  // ------------------------------------------------------------------ dựng
  async init() {
    const t0 = performance.now();
    this._applyFeatureOverridesToLayout();
    this.field = new ParkField(this.layout, { cell: this.opts.quality === "low" ? 1.6 : 1 });
    const terrain = buildTerrain({ layout: this.layout, field: this.field, textures: this.textures, quality: this.opts.quality, showSurround: this.opts.showSurround });
    this.terrain = terrain.mesh;
    this.farGroup.add(this.terrain);
    this.water = buildWater({ layout: this.layout, field: this.field, textures: this.textures, quality: this.opts.quality });
    this.farGroup.add(this.water.group);
    this.mountain = buildMountain({ layout: this.layout, field: this.field, textures: this.textures, spec: this.spec, uniforms: this.water.uniforms.shared });
    this._register("ROYAL_MOUNTAIN", this.mountain.group);
    this._register("ROYAL_COLUMNS", this.mountain.columns);
    this._register("WATERFALL", this.mountain.waterfall);
    this.farGroup.add(this.mountain.group, this.mountain.columns, this.mountain.waterfall);
    this.bridges = buildBridges({ layout: this.layout, field: this.field, features: this.catalog.features, textures: this.textures });
    this.bridges.group.children.forEach((g) => this._register(g.userData.featureId, g));
    this.farGroup.add(this.bridges.group);
    this.M = makeStructureMaterials(this.textures);
    for (const f of this.catalog.features) {
      if (f.lodGroup !== "far") continue;
      const o = buildFeatureObject(f, { field: this.field, layout: this.layout, M: this.M });
      if (o) {
        this._register(f.id, o);
        this.farGroup.add(o);
        if (o.userData.animate) this.animators.push(o.userData.animate);
      }
    }
    const excl = this._exclusions();
    this.palms = new PalmSystem({ instances: placePalms({ layout: this.layout, field: this.field, exclusions: excl, bridgeHeightAt: this.bridges.heightAt }), lodDistance: this.opts.quality === "low" ? 90 : 170 });
    this.farGroup.add(this.palms.group);
    this._register("PALMS", this.palms.group);
    this._applyCalibration();
    this.stats = { buildMs: Math.round(performance.now() - t0), palms: this.palms.instances.length };
    this.dispatchEvent({ type: "ready", stats: this.stats });
    if (this.opts.viewMode === "visit") await this.loadDetail();
    return this;
  }
  /** Lớp chi tiết (tải lười): kiosk, chòi nghỉ, sân chơi, bến kayak, ô dù, ghế nằm, chòi cứu hộ… */
  async loadDetail() {
    if (this.detailState !== "none") return this._detailPromise;
    this.detailState = "loading";
    this.dispatchEvent({ type: "detail-loading" });
    this._detailPromise = (async () => {
      if (this.opts.detailGlbUrl) {
        const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
        const gltf = await new GLTFLoader().loadAsync(this.opts.detailGlbUrl);
        this.detailGroup.add(gltf.scene);
      } else {
        const list = this.catalog.features.filter((f) => f.lodGroup === "near");
        for (let i = 0; i < list.length; i++) {
          const f = list[i];
          const o = buildFeatureObject(f, { field: this.field, layout: this.layout, M: this.M });
          if (o) {
            this._register(f.id, o);
            this.detailGroup.add(o);
            if (o.userData.animate) this.animators.push(o.userData.animate);
          }
          if (i % 6 === 5) await idle();
        }
        const fur = buildBeachFurniture({ layout: this.layout, field: this.field, M: this.M, exclusions: this._exclusions() });
        this.detailGroup.add(fur.group);
        fur.group.children.forEach((c) => c.userData.featureId && this._register(c.userData.featureId, c));
        this.stats.furniture = fur.counts;
      }
      this._applyCalibration();
      this.detailState = "loaded";
      this.dispatchEvent({ type: "detail-loaded", stats: this.stats });
    })();
    return this._detailPromise;
  }
  unloadDetail() {
    this.detailGroup.traverse((o) => {
      if (o.isMesh || o.isInstancedMesh) o.geometry.dispose();
    });
    this.detailGroup.clear();
    this.animators = this.animators.filter((a) => !a._detail);
    for (const f of this.catalog.features) if (f.lodGroup === "near") this.objects.delete(f.id);
    this.detailState = "none";
    this.dispatchEvent({ type: "detail-unloaded" });
  }
  setViewMode(mode) {
    this.opts.viewMode = mode;
    if (mode === "visit") this.loadDetail();
    this.detailGroup.visible = mode !== "apartment";
  }
  // ------------------------------------------------------------------ vòng lặp
  /** Gọi mỗi khung hình. renderer/scene chỉ cần khi bật phản xạ phẳng */
  update(dt, camera, renderer, scene) {
    this.time += dt;
    const u = this.water.uniforms.shared;
    u.uTime.value = this.time;
    for (const a of this.animators) a(this.time);
    if (camera) {
      this.root.updateMatrixWorld();
      this._inv.copy(this.root.matrixWorld).invert();
      this._camLocal.copy(camera.position).applyMatrix4(this._inv);
      this.palms.update(this._camLocal);
      const px = this.mountain.waterfall.userData.pointMaterial;
      if (px && renderer) px.uniforms.uPx.value = renderer.getPixelRatio() * renderer.domElement.height / 900;
      if (this.opts.viewMode === "auto") {
        const d = -this.field.park(this._camLocal.x, this._camLocal.z) * 1 + Math.max(0, this._camLocal.y - 150);
        if (d < this.opts.detailLoadDistance && this.detailState === "none") this.loadDetail();
        this.detailGroup.visible = d < this.opts.detailLoadDistance * 1.25;
      }
      if (this.reflection && renderer && scene) {
        const ok = this.reflection.update(renderer, scene, camera, this.water.lagoon, [this.water.group, this.mountain.waterfall]);
        this.water.uniforms.lagoon.uReflStrength.value = ok ? this._reflStrength : 0;
        this.water.uniforms.lagoon.uReflTex.value = this.reflection.rt.texture;
        this.water.uniforms.lagoon.uReflMatrix.value.copy(this.reflection.textureMatrix);
      }
    }
  }
  /** Phản xạ mặt hồ thời gian thực (render thêm 1 lượt ở độ phân giải thấp). Tắt: enablePlanarReflection(false) */
  enablePlanarReflection(on = true, { resolution = 0.5, strength = 0.85 } = {}) {
    if (!on) {
      this.reflection?.dispose();
      this.reflection = null;
      this.water.uniforms.lagoon.uReflStrength.value = 0;
      return;
    }
    this.reflection = new PlanarReflection({ resolution });
    this._reflStrength = strength;
  }
  /** 'day' | 'sunset' | 'night' – điều chỉnh vật liệu phát sáng & nước (ánh sáng/bầu trời do sa bàn hoặc createEnvironment) */
  setTimeOfDay(name) {
    this.timeOfDay = name;
    const night = name === "night" ? 1 : name === "sunset" ? 0.25 : 0;
    this.water.uniforms.shared.uNight.value = night;
    const M = this.M;
    M.windowWarm.emissiveIntensity = night ? 2.2 * night : 0;
    M.glass.emissiveIntensity = night * 1.6;
    M.fabric.emissiveIntensity = night * 0.35;
    this.water.poolMat.emissive.set(night >= 1 ? "#0b4a6e" : "#000000");
    this.water.poolMat.emissiveIntensity = night >= 1 ? 0.9 : 0;
    const bm = this.bridges.materials;
    bm.steelWhite.emissive.set(night >= 1 ? "#bfe6ff" : "#000000");
    bm.steelWhite.emissiveIntensity = night >= 1 ? 0.6 : 0;
    bm.panel.emissiveIntensity = night >= 1 ? 0.9 : 0;
    bm.fascia.emissive?.set(night >= 1 ? "#113355" : "#000000");
    this.mountain.columnMat.emissive.set(night >= 1 ? "#5a3a10" : "#000000");
    this.dispatchEvent({ type: "timeofday", value: name });
  }
  // ------------------------------------------------------------------ truy vấn
  /** Cao độ mặt đất / sàn cầu / núi tại park-local (m) */
  getHeightAt(x, z) {
    const b = this.bridges?.heightAt(x, z);
    if (b != null) return b;
    const m = this.mountain ? this.mountain.field.sample(x, z) : 0;
    if (m > 0.3) return baseHeight(this.field, x, z) + m;
    const L = this.field.lagoon(x, z), P = this.field.pool(x, z);
    if (L > 0) return 0;
    if (P > 0) return 0.35;
    return baseHeight(this.field, x, z);
  }
  getHeightAtWorld(p) {
    this._inv.copy(this.root.matrixWorld).invert();
    const l = this._v.copy(p).applyMatrix4(this._inv);
    const y = this.getHeightAt(l.x, l.z);
    return this._v.set(l.x, y, l.z).applyMatrix4(this.root.matrixWorld).y;
  }
  getFeature(id) {
    return this.features.get(id);
  }
  listFeatures(filter = {}) {
    return [...this.features.values()].filter((f) => Object.entries(filter).every(([k, v]) => f[k] === v));
  }
  getObject(id) {
    return this.objects.get(id);
  }
  /** Raycast → metadata tiện ích */
  pick(raycaster) {
    const hits = raycaster.intersectObject(this.root, true);
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.featureId) o = o.parent;
      if (o) return { feature: this.getFeature(o.userData.featureId), point: h.point, object: o, distance: h.distance };
    }
    return null;
  }
  /** Tâm tiện ích theo park-local [x, y, z] */
  getFeatureCenter(id) {
    const f = this.getFeature(id);
    if (!f) return null;
    if (f.position) return [f.position[0], this.getHeightAt(f.position[0], f.position[1]), f.position[1]];
    const o = this.objects.get(id);
    if (o) {
      const b = new THREE11.Box3().setFromObject(o);
      const c = b.getCenter(new THREE11.Vector3()).applyMatrix4(this._inv.copy(this.root.matrixWorld).invert());
      return c.toArray();
    }
    return null;
  }
  // ------------------------------------------------------------------ GIS
  setGeoReference(cfg) {
    this.geo.set(cfg);
    this.catalog.geoReference = { ...this.catalog.geoReference, ...this.geo.toJSON(), status: "SET" };
    this.dispatchEvent({ type: "georeference", value: this.geo.toJSON() });
    return this.geo;
  }
  /** Hiệu chỉnh bằng điểm khống chế: [{ local:[x,z], lonLat:[lon,lat] }] */
  calibrateFromControlPoints(pairs, opts) {
    const r = GeoReference.fromControlPoints(pairs, opts);
    this.geo = r.geo;
    this.catalog.geoReference = { ...this.catalog.geoReference, ...r.geo.toJSON(), status: "CALIBRATED", controlPoints: pairs, rmsM: r.rmsM };
    return r;
  }
  localToLonLat(x, z, y = 0) {
    return this.geo.localToLonLat(x, z, y);
  }
  lonLatToLocal(lon, lat, alt) {
    return this.geo.lonLatToLocal(lon, lat, alt);
  }
  /**
   * Ma trận đặt module vào sa bàn: hệ sa bàn ENU (X = Đông, Y = lên, Z = Nam) có gốc tại sceneOriginLonLat.
   * Áp: park.root.matrix = park.getPlacementMatrix(...)  (matrixAutoUpdate = false)
   */
  getPlacementMatrix({ sceneOriginLon, sceneOriginLat, sceneOriginAltM = 0 } = {}) {
    const g = this.geo;
    g._req?.();
    const tmp = new GeoReference({ originLat: sceneOriginLat, originLon: sceneOriginLon, rotationDeg: 0 });
    const o = tmp.lonLatToLocal(g.originLon, g.originLat);
    const yaw = -THREE11.MathUtils.degToRad(g.rotationDeg);
    const m = new THREE11.Matrix4().compose(new THREE11.Vector3(o.x, (g.originAltM ?? 0) - sceneOriginAltM, o.z), new THREE11.Quaternion().setFromAxisAngle(new THREE11.Vector3(0, 1, 0), yaw), new THREE11.Vector3(g.scale, g.scale, g.scale));
    return m;
  }
  /** Xuất GeoJSON (WGS84) các tiện ích & đường bao – cần geoReference */
  toGeoJSON() {
    const ll = ([x, z]) => {
      const q = this.geo.localToLonLat(x, z);
      return [q.lon, q.lat];
    };
    const poly = (p) => [[...p.map(ll), ll(p[0])]];
    const feats = [];
    for (const [k, v] of Object.entries({ parkBoundary: this.layout.parkBoundary, lagoonOuter: this.layout.lagoonOuter, island: this.layout.island, mountain: this.layout.mountain, sandyPark: this.layout.sandyPark })) feats.push({ type: "Feature", properties: { id: k, status: v.status }, geometry: { type: "Polygon", coordinates: poly(v.polygon) } });
    for (const [k, v] of Object.entries(this.layout.pools)) feats.push({ type: "Feature", properties: { id: "WAVE_POOL_" + k.slice(1), areaM2: v.areaM2 }, geometry: { type: "Polygon", coordinates: poly(v.polygon) } });
    for (const f of this.features.values()) {
      if (f.position) feats.push({ type: "Feature", properties: { id: f.id, name: f.name, type: f.type, status: f.status }, geometry: { type: "Point", coordinates: ll(f.position) } });
      if (f.path) feats.push({ type: "Feature", properties: { id: f.id, name: f.name, type: f.type, status: f.status }, geometry: { type: "LineString", coordinates: f.path.map(ll) } });
    }
    return { type: "FeatureCollection", features: feats };
  }
  // ------------------------------------------------------------------ hiệu chỉnh
  /** Dời/xoay/tỷ lệ 1 công trình theo ảnh vệ tinh (park-local, m / radian). Áp dụng ngay. */
  setFeatureTransform(id, { dx = 0, dz = 0, dy = 0, rotY = 0, scale = 1 } = {}) {
    this.catalog.calibration.overrides[id] = { dx, dz, dy, rotY, scale };
    this._applyCalibration([id]);
    this.dispatchEvent({ type: "calibration", id });
  }
  setFeatureMeta(id, patch) {
    const f = this.features.get(id);
    if (!f) throw new Error("kh\xF4ng c\xF3 " + id);
    Object.assign(f, patch);
    this.dispatchEvent({ type: "meta", id });
    return f;
  }
  /** Thay đường bao (parkBoundary | lagoonOuter | island | mountain | sandyPark | pool:P01…) rồi dựng lại toàn bộ */
  async setLayoutPolygon(key, polygon) {
    const entry = key.startsWith("pool:") ? this.layout.pools[key.slice(5)] : this.layout[key];
    if (!entry) throw new Error("RoyalWavePark3D: kh\xF4ng c\xF3 \u0111\u01B0\u1EDDng bao " + key);
    entry.polygon = polygon.map(([x, z]) => [x, z]);
    entry.status = "calibrated";
    if (key.startsWith("pool:")) {
      const a = Math.abs(polygon.reduce((s, [x1, z1], i) => {
        const [x2, z2] = polygon[(i + 1) % polygon.length];
        return s + x1 * z2 - x2 * z1;
      }, 0)) / 2;
      entry.areaM2 = Math.round(a);
    }
    this.dispatchEvent({ type: "layout", key });
    return this.rebuild();
  }
  async rebuild() {
    const detail = this.detailState === "loaded";
    this.disposeGeometry();
    this.farGroup.clear();
    this.detailGroup.clear();
    this.objects.clear();
    this.animators = [];
    this.detailState = "none";
    await this.init();
    if (detail) await this.loadDetail();
    this.setTimeOfDay(this.timeOfDay);
  }
  exportCalibration() {
    return { geoReference: this.catalog.geoReference, overrides: this.catalog.calibration.overrides, layout: { parkBoundary: this.layout.parkBoundary, lagoonOuter: this.layout.lagoonOuter, island: this.layout.island, mountain: this.layout.mountain, pools: this.layout.pools, sandyPark: this.layout.sandyPark } };
  }
  importCalibration(c) {
    if (c.geoReference?.originLat != null) this.setGeoReference(c.geoReference);
    if (c.layout) Object.assign(this.layout, c.layout);
    this.catalog.calibration.overrides = c.overrides ?? {};
    return this.rebuild();
  }
  // ------------------------------------------------------------------ xuất GLB
  /** Xuất GLB (binary). lod: 'far' (lớp xa) | 'detail' (chỉ lớp chi tiết, dùng cho detailGlbUrl) | 'all'.
   *  Nước shader → vật liệu PBR tĩnh; hạt bọt/màn thác (shader) bị bỏ; LOD giữ mức cao nhất. */
  async exportGLB({ lod = "far", maxTextureSize = 2048 } = {}) {
    const { GLTFExporter } = await import("three/addons/exporters/GLTFExporter.js");
    if (lod !== "far") await this.loadDetail();
    const src = new THREE11.Group();
    src.name = "RoyalWavePark3D";
    const clone = this.root.clone(true);
    clone.matrix.identity();
    clone.position.set(0, 0, 0);
    clone.quaternion.identity();
    clone.scale.setScalar(1);
    if (lod === "far") clone.children.filter((c) => c.name === "LOD_detail_lazy").forEach((c) => clone.remove(c));
    if (lod === "detail") clone.children.filter((c) => c.name === "LOD_far").forEach((c) => clone.remove(c));
    clone.traverse((o) => {
      o.visible = true;
    });
    const lagoonStatic = new THREE11.MeshStandardMaterial({ color: "#1aa6a2", roughness: 0.08, name: "RWP_LagoonWater_static" });
    const poolStatic = new THREE11.MeshStandardMaterial({ color: "#2a8fd0", roughness: 0.08, name: "RWP_WavePoolWater_static" });
    const remove = [];
    clone.traverse((o) => {
      if (o.isLOD) {
        const keep = o.levels[0].object;
        o.levels.slice(1).forEach((l) => remove.push(l.object));
      }
      if (o.isPoints || o.material && o.material.isShaderMaterial) remove.push(o);
      if (o.material === this.water.lagoonMat) {
        o.material = lagoonStatic;
        o.geometry = this._clipWaterGeometry(o.geometry, "lagoon");
      }
      if (o.material === this.water.poolMat) {
        o.material = poolStatic;
        o.geometry = this._clipWaterGeometry(o.geometry, "pool");
      }
      if (o.isInstancedMesh && o.count === 0) remove.push(o);
    });
    remove.forEach((o) => o.parent?.remove(o));
    src.add(clone);
    clone.userData = { ...clone.userData, catalogVersion: this.catalog.version, geoReference: this.catalog.geoReference, note: "K\xEDch th\u01B0\u1EDBc M\xD4 PH\u1ECENG xem catalog.json" };
    return new Promise((res, rej) => new GLTFExporter().parse(src, res, rej, { binary: true, onlyVisible: false, maxTextureSize }));
  }
  _clipWaterGeometry(g, mode) {
    const p = g.attributes.position;
    const idx = g.index.array;
    const out = [];
    const inside = (i) => mode === "lagoon" ? this.field.lagoon(p.getX(i), p.getZ(i)) > -1 : this.field.pool(p.getX(i), p.getZ(i)) > -0.5;
    for (let t = 0; t < idx.length; t += 3) if (inside(idx[t]) || inside(idx[t + 1]) || inside(idx[t + 2])) out.push(idx[t], idx[t + 1], idx[t + 2]);
    const c = g.clone();
    c.setIndex(out);
    return c;
  }
  // ------------------------------------------------------------------ nội bộ
  _register(id, obj) {
    if (!id || !obj) return;
    obj.userData.featureId = id;
    this.objects.set(id, obj);
    if (!obj.userData.basePosition) obj.userData.basePosition = obj.position.clone();
  }
  _exclusions() {
    const r = { thatchDome: 22, thatchHall: 34, tentRestaurant: 30, gate: 12, slideTornado: 24, slideStormy: 36, coaster: 40, balloonTower: 10, zipline: 12, magicBike: 20, waterPlayground: 12, splashPlay: 12, kayakDock: 10, tentPavilion: 12, serviceKiosk: 6, kiosk: 5, restHut: 5, plaza: 12 };
    return this.catalog.features.filter((f) => f.position && r[f.type]).map((f) => ({ x: f.position[0], z: f.position[1], r: f.type === "thatchDome" ? f.radiusM.value + 5 : r[f.type] }));
  }
  _applyFeatureOverridesToLayout() {
  }
  _applyCalibration(ids) {
    const ov = this.catalog.calibration.overrides;
    for (const id of ids ?? Object.keys(ov)) {
      const o = this.objects.get(id), c = ov[id];
      if (!o || !c) continue;
      const b = o.userData.basePosition ?? new THREE11.Vector3();
      o.position.set(b.x + (c.dx ?? 0), b.y + (c.dy ?? 0), b.z + (c.dz ?? 0));
      o.rotation.y = c.rotY ?? 0;
      o.scale.setScalar(c.scale ?? 1);
    }
  }
  disposeGeometry() {
    this.root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    this.field?.dispose();
  }
  dispose() {
    this.disposeGeometry();
    this.reflection?.dispose();
    this.textures.dispose();
    this.root.removeFromParent();
  }
};
var idle = () => new Promise((r) => typeof requestIdleCallback === "function" ? requestIdleCallback(() => r(), { timeout: 50 }) : setTimeout(r, 0));
export {
  CameraRig,
  GeoReference,
  PRESETS,
  RoyalWavePark3D,
  createEnvironment
};
