/*!
 * chairs-library.js — 20 mẫu ghế 3D thủ tục cho Tour Nội Thất 3D (Three.js r128 trở lên, chạy offline)
 *
 *   scene.add(ChairsLibrary.createChair('dining_wishbone_ch24', { colorPreset: 'walnut', x: 1, z: 2, rotY: Math.PI }));
 *
 * Quy ước: 1 unit = 1 m · gốc (0,0,0) ở tâm đáy ghế, chân chạm y = 0 · người ngồi nhìn về +Z.
 * Hình học và vật liệu được cache dùng chung giữa các ghế: đừng gọi geometry.dispose()/material.dispose()
 * trên từng ghế; khi đóng cả tour thì gọi ChairsLibrary.dispose().
 * Kim loại (chrome, đồng) cần scene.environment để có phản xạ.
 */
(function (root) {
  'use strict';
  const T = root.THREE;
  if (!T) throw new Error('chairs-library.js: cần nạp three.js trước (window.THREE).');
  const NEW_COLOR = parseInt(T.REVISION, 10) >= 152; // từ r152 Three.js tự quản lý không gian màu

  // ───────────────────────────── 1. Tiện ích toán ─────────────────────────────
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const { PI, sin, cos, abs, min, max, sqrt, pow, sign } = Math;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (x, a, b) => min(b, max(a, x));
  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const val = (f, t) => (typeof f === 'function' ? f(t) : f);
  const UP = V(0, 1, 0);
  const both = (fn) => { fn(1); fn(-1); };
  const corners = (fn) => { fn(1, 1); fn(-1, 1); fn(1, -1); fn(-1, -1); };
  /** Điểm trên đoạn p→q tại cao độ y (để thanh giằng bám đúng chân ghế). */
  const atY = (p, q, y) => p.clone().lerp(q, (y - p.y) / (q.y - p.y));
  function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // ───────────────────────────── 2. Bộ dựng hình ─────────────────────────────
  /** Đường cong mượt đi qua các điểm. */
  const curve = (pts, n = 24, closed = false) => {
    const p = new T.CatmullRomCurve3(pts, closed, 'centripetal').getSpacedPoints(n);
    if (closed) p.pop();
    return p;
  };
  /** Đường gấp khúc bo góc bán kính r: ống thép uốn. */
  function bent(pts, r, k = 6) {
    const out = [pts[0].clone()];
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i], a = pts[i - 1].clone().sub(p), b = pts[i + 1].clone().sub(p);
      const d = min(r, a.length() * 0.49, b.length() * 0.49);
      const A = p.clone().addScaledVector(a.normalize(), d), B = p.clone().addScaledVector(b.normalize(), d);
      const w = cos(a.angleTo(b) / 2 > 0 ? (PI - a.angleTo(b)) / 2 : 0); // trọng số conic → cung tròn thật
      for (let j = 0; j <= k; j++) {
        const t = j / k, c0 = (1 - t) * (1 - t), c1 = 2 * t * (1 - t) * w, c2 = t * t, s = c0 + c1 + c2;
        out.push(V(0, 0, 0).addScaledVector(A, c0 / s).addScaledVector(p, c1 / s).addScaledVector(B, c2 / s));
      }
    }
    out.push(pts[pts.length - 1].clone());
    return out;
  }

  function makeGeo(pos, uv, idx) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }
  /** Khối kín phải có mặt quay ra ngoài: kiểm tra thể tích có dấu, lật nếu âm. */
  function orient(g) {
    const p = g.attributes.position.array, ix = g.index.array;
    let v = 0;
    for (let i = 0; i < ix.length; i += 3) {
      const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
      v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
    }
    if (v < 0) for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
    return g;
  }
  /** Pháp tuyến mượt, hàn các đỉnh trùng vị trí; góc gấp lớn hơn `crease` độ được giữ sắc. */
  function shade(g, crease = 180) {
    g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal, map = new Map(), lim = cos(crease * PI / 180) - 1e-6;
    for (let i = 0; i < p.count; i++) {
      const k = Math.round(p.getX(i) * 2e4) + ',' + Math.round(p.getY(i) * 2e4) + ',' + Math.round(p.getZ(i) * 2e4);
      const l = map.get(k); l ? l.push(i) : map.set(k, [i]);
    }
    const src = n.array.slice();
    map.forEach((l) => {
      if (l.length < 2) return;
      for (const i of l) {
        let x = 0, y = 0, z = 0;
        for (const j of l) {
          const d = src[i * 3] * src[j * 3] + src[i * 3 + 1] * src[j * 3 + 1] + src[i * 3 + 2] * src[j * 3 + 2];
          if (crease >= 180 || d >= lim) { x += src[j * 3]; y += src[j * 3 + 1]; z += src[j * 3 + 2]; }
        }
        const q = Math.hypot(x, y, z) || 1;
        n.setXYZ(i, x / q, y / q, z / q);
      }
    });
    // tam giác suy biến (diện tích 0): bỏ khỏi index, đặt pháp tuyến hợp lệ
    const ix = g.index.array, keep = [], A = V(0, 0, 0), B1 = V(0, 0, 0), C1 = V(0, 0, 0);
    for (let i = 0; i < ix.length; i += 3) {
      A.fromBufferAttribute(p, ix[i]); B1.fromBufferAttribute(p, ix[i + 1]).sub(A); C1.fromBufferAttribute(p, ix[i + 2]).sub(A);
      if (B1.cross(C1).lengthSq() > 1e-20) keep.push(ix[i], ix[i + 1], ix[i + 2]);
    }
    if (keep.length < ix.length) g.setIndex(keep);
    for (let i = 0; i < n.count; i++) if (Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) < 0.5) n.setXYZ(i, 0, 1, 0);
    return g;
  }

  /**
   * Quét tiết diện siêu-ellipse dọc theo chuỗi điểm. Tổng quát hơn TubeGeometry: thuôn đầu, dẹt, xoắn theo hướng `up`.
   * w/h: bề rộng/chiều cao tiết diện (số hoặc hàm của t 0..1) · e: 2 = tròn, 4+ = vuông bo góc
   * sec: tiết diện đa giác tùy ý (hàm t → [[x,y]…]) · cap: độ tròn đầu mút.
   */
  function sweep(pts, o) {
    const N = pts.length, closed = !!o.closed, R = o.radial || 10, e = 2 / (o.e || 2);
    const len = [0];
    for (let i = 1; i < N; i++) len.push(len[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const L = len[N - 1] + (closed ? pts[0].distanceTo(pts[N - 1]) : 0);
    const tan = pts.map((p, i) => {
      const a = closed ? pts[(i + N - 1) % N] : pts[max(0, i - 1)], b = closed ? pts[(i + 1) % N] : pts[min(N - 1, i + 1)];
      return b.clone().sub(a).normalize();
    });
    // khung tọa độ dọc đường quét
    const nor = [];
    if (o.up) for (let i = 0; i < N; i++) {
      const u = Array.isArray(o.up) ? o.up[i] : o.up;
      nor.push(u.clone().addScaledVector(tan[i], -u.dot(tan[i])).normalize());
    } else {
      let n0 = abs(tan[0].y) < 0.9 ? V(0, 1, 0) : V(0, 0, 1);
      for (let i = 0; i < N; i++) { n0 = n0.clone().addScaledVector(tan[i], -n0.dot(tan[i])).normalize(); nor.push(n0); }
    }
    const rings = [];
    const ring = (i, t, s, off) => rings.push({ p: pts[i].clone().addScaledVector(tan[i], off), n: nor[i], b: tan[i].clone().cross(nor[i]), t, s, v: len[i] + off });
    const caps = !closed && !o.sec;
    const capR = (t) => (o.cap === undefined ? 0.5 : o.cap) * min(val(o.w, t), val(o.h === undefined ? o.w : o.h, t)) / 2;
    if (caps) for (const a of [90, 60, 30]) ring(0, 0, cos(a * PI / 180), -capR(0) * sin(a * PI / 180));
    if (o.sec && !closed) ring(0, 0, 0, 0);
    for (let i = 0; i < N; i++) ring(i, L ? len[i] / L : 0, 1, 0);
    if (closed) { ring(0, 1, 1, 0); rings[rings.length - 1].v = L; }
    if (caps) for (const a of [30, 60, 90]) ring(N - 1, 1, cos(a * PI / 180), capR(1) * sin(a * PI / 180));
    if (o.sec && !closed) ring(N - 1, 1, 0, 0);
    const pos = [], uv = [], idx = [];
    let M = R;
    rings.forEach((r) => {
      const w = val(o.w, r.t), h = val(o.h === undefined ? o.w : o.h, r.t);
      let sec;
      if (o.sec) sec = o.sec(r.t);
      else {
        sec = [];
        for (let j = 0; j < R; j++) { const a = j / R * 2 * PI + (o.e > 2 ? PI / R : 0), c = cos(a), s = sin(a); sec.push([sign(c) * pow(abs(c), e) * w / 2, sign(s) * pow(abs(s), e) * h / 2]); }
      }
      M = sec.length;
      let u = 0;
      for (let j = 0; j <= M; j++) {
        const q = sec[j % M];
        if (j) u += Math.hypot(q[0] - sec[j - 1][0], q[1] - sec[j - 1][1]);
        pos.push(r.p.x + (r.b.x * q[0] + r.n.x * q[1]) * r.s, r.p.y + (r.b.y * q[0] + r.n.y * q[1]) * r.s, r.p.z + (r.b.z * q[0] + r.n.z * q[1]) * r.s);
        uv.push(u, r.v);
      }
    });
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < M; j++) {
      const a = i * (M + 1) + j, b = a + M + 1;
      if (rings[i].s > 1e-6) idx.push(a, b, a + 1);
      if (rings[i + 1].s > 1e-6) idx.push(a + 1, b, b + 1);
    }
    let g = makeGeo(pos, uv, idx);
    if (o.sec) { g = g.toNonIndexed(); g.setIndex([...Array(g.attributes.position.count).keys()]); return shade(orient(g), 40); }
    return shade(orient(g));
  }
  const rod = (a, b, d1, d2, o = {}) => sweep([a, b], Object.assign({ w: (t) => lerp(d1, d2 === undefined ? d1 : d2, t), radial: 10, cap: 0.4 }, o));

  /** Hàm bề mặt D(a,b) từ biên dạng dọc: rows = [z, y, nửa rộng, độ ôm] đi từ mép trước mặt ngồi lên đỉnh lưng. b=+1 là mép trước. */
  function profile(rows, p = 2.4) {
    const raw = (v) => {
      const x = clamp(v, 0, 1) * (rows.length - 1), i = min(rows.length - 2, Math.floor(x)), t = x - i;
      const A = rows[max(0, i - 1)], B = rows[i], C = rows[i + 1], E = rows[min(rows.length - 1, i + 2)];
      return B.map((_, k) => 0.5 * (2 * B[k] + (C[k] - A[k]) * t + (2 * A[k] - 5 * B[k] + 4 * C[k] - E[k]) * t * t + (3 * B[k] - A[k] - 3 * C[k] + E[k]) * t * t * t));
    };
    const K = 64, cum = [0];
    for (let i = 1, q = raw(0); i <= K; i++) { const r = raw(i / K); cum.push(cum[i - 1] + Math.hypot(r[0] - q[0], r[1] - q[1])); q = r; }
    const arc = (v) => { const s = clamp(v, 0, 1) * cum[K]; let i = 1; while (i < K && cum[i] < s) i++; return (i - 1 + (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)) / K; };
    return (a, b) => {
      const v = arc((1 - b) / 2), r = raw(v), q0 = raw(v - 0.17), q1 = raw(v + 0.17); // cửa sổ rộng: thành bên không bị gập khi biên dạng uốn gắt
      const tz = q1[0] - q0[0], ty = q1[1] - q0[1], l = Math.hypot(tz, ty) || 1, k = r[3] * pow(abs(a), p);
      return V(a * r[2], r[1] - tz / l * k, r[0] + ty / l * k);
    };
  }
  const flat = (hx, hz, y, dish = 0) => (a, b) => V(a * hx, y - dish * (1 - a * a) * (1 - b * b), b * hz);
  function normalAt(D, a, b) {
    const h = 0.01, da = D(a + h, b).sub(D(a - h, b)), db = D(a, b + h).sub(D(a, b - h));
    return db.cross(da).normalize();
  }
  const outR = (f, n) => pow(pow(abs(cos(f)), n) + pow(abs(sin(f)), n), -1 / n);

  /**
   * Tấm cong bo tròn (vỏ ghế, nệm, lưới) trên bề mặt D(a,b), viền siêu-ellipse bậc n.
   * t: độ dày · puff 0..1: độ phồng nệm · t = 0 → màng một lớp (dùng với vật liệu hai mặt).
   */
  function pad(D, o) {
    const n = o.n || 4, M = o.segs || 40, K = o.rings || 8, t = o.t || 0, puff = o.puff || 0;
    const W = D(1, 0).distanceTo(D(-1, 0)) / 2;
    let H = 0; for (let i = 0; i < 12; i++) H += D(0, -1 + i / 6).distanceTo(D(0, -1 + (i + 1) / 6)) / 2;
    const pos = [], uv = [], idx = [];
    const put = (P, a, b) => { pos.push(P.x, P.y, P.z); o.unit ? uv.push((a + 1) / 2, (b + 1) / 2) : o.swap ? uv.push(b * H, a * W) : uv.push(a * W, b * H); };
    const half = (s) => t / 2 * (1 - puff + puff * sqrt(max(0, 1 - pow(s, 3.2))));
    const layers = []; // [s, phía, góc viền]
    for (let i = 0; i <= K; i++) layers.push([pow(i / K, 0.8), 1]);
    if (t) {
      for (const a of [45, 0, -45]) layers.push([1, 0, a]);
      for (let i = K; i >= 0; i--) layers.push([pow(i / K, 0.8), -1]);
    }
    const cache = [];
    for (const [s, side, ang] of layers) for (let j = 0; j <= M; j++) {
      const f = j / M * 2 * PI, r = outR(f, n), a = cos(f) * r * s, b = sin(f) * r * s;
      const P = D(a, b);
      if (t) {
        const N = normalAt(D, a, b);
        if (side) P.addScaledVector(N, side * half(s));
        else {
          const k = cache[j] || (cache[j] = (() => { const u = D(a, b).sub(D(a * 0.98, b * 0.98)); return u.addScaledVector(N, -u.dot(N)).normalize(); })());
          P.addScaledVector(N, half(1) * sin(ang * PI / 180)).addScaledVector(k, half(1) * cos(ang * PI / 180));
        }
      }
      put(P, a, b);
    }
    for (let i = 0; i < layers.length - 1; i++) for (let j = 0; j < M; j++) {
      const a = i * (M + 1) + j, b = a + M + 1;
      if (i > 0) idx.push(a, a + 1, b);
      if (i < layers.length - 2 || !t) idx.push(a + 1, b + 1, b);
    }
    const g = makeGeo(pos, uv, idx);
    return shade(t ? orient(g) : g);
  }
  /** Khung viền chạy đúng theo mép của tấm D. */
  function rim(D, o) {
    const n = o.n || 4, M = o.segs || 56, k = o.k || 1, P = [], U = [];
    for (let j = 0; j < M; j++) { const f = j / M * 2 * PI, r = outR(f, n) * k; P.push(D(cos(f) * r, sin(f) * r)); U.push(normalAt(D, cos(f) * r, sin(f) * r)); }
    return sweep(P, Object.assign({ closed: true, up: U, radial: 8 }, o));
  }
  /** Khối bo tròn (cụm cơ khí, đế, bản đỡ). */
  const block = (x, y, z, w, h, d, o = {}) => pad((a, b) => V(x + a * (w - h * 0.3) / 2, y, z + b * (d - h * 0.3) / 2), Object.assign({ n: 6, segs: 24, rings: 2, t: h, puff: 0.3 }, o));
  /** Dải ôm hình chữ C (tay vịn → lưng → tay vịn). half: [x,z] từ đầu tay vịn vòng ra giữa lưng; top/w/h là hàm của c (0 = đầu tay, 1 = giữa lưng). */
  function cBand(half, o) {
    const pl = half.map(([x, z]) => V(x, 0, z)).concat(half.slice(0, -1).reverse().map(([x, z]) => V(-x, 0, z)));
    const c = (t) => 1 - abs(2 * t - 1), pts = curve(pl, o.seg || 44);
    pts.forEach((p, i) => { const k = c(i / (pts.length - 1)); p.y = o.top(k) - o.h(k) / 2; p.z -= (o.lean || 0) * k; });
    return sweep(pts, { w: (t) => o.w(c(t)), h: (t) => o.h(c(t)), e: o.e || 2.6, up: UP, radial: o.radial || 14, cap: 0.8 });
  }
  function lathe(prof, segs = 40) {
    const g = new T.LatheGeometry(prof.map(([r, y]) => new T.Vector2(max(r, 1e-5), y)), segs), u = g.attributes.uv;
    const rm = max(...prof.map((p) => p[0])), l = prof.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1]) : 0), 0);
    for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 2 * PI * rm, u.getY(i) * l);
    return shade(orient(g), 60);
  }
  /** Biên dạng tiện mượt qua các điểm. */
  const latheCurve = (pts, n = 28) => new T.SplineCurve(pts.map(([r, y]) => new T.Vector2(r, y))).getSpacedPoints(n).map((p) => [max(0, p.x), p.y]);
  function cyl(p, r1, r2, h, segs = 16, axis) {
    const g = new T.CylinderGeometry(r1, r2, h, segs, 1);
    if (axis) g.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(UP, axis)));
    g.translate(p.x, p.y, p.z);
    return g;
  }
  function extrude(shape, depth, bevel, o = {}) {
    let g = new T.ExtrudeGeometry(shape, { depth: depth - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: o.bs || 2, curveSegments: o.cs || 8, steps: 1 });
    g.translate(0, 0, -(depth - 2 * bevel) / 2);
    if (g.index) g = g.toNonIndexed();
    g.setIndex([...Array(g.attributes.position.count).keys()]);
    return shade(g, o.crease || 38);
  }
  const move = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z));
  function roundRect(w, h, r) {
    const s = new T.Shape(), x = w / 2, y = h / 2;
    s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, PI / 2);
    s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, PI / 2, PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, PI, 1.5 * PI);
    return s;
  }

  /** Gom chi tiết theo "slot" vật liệu rồi trộn thành 1 geometry mỗi slot → mỗi ghế chỉ còn 1–8 draw call. */
  class Parts {
    constructor(seed) { this.slots = {}; this.rand = rng(seed); }
    add(slot, ...geos) {
      for (const g of geos) {
        const u = g.attributes.uv; // lệch vân ngẫu nhiên để các thanh gỗ không trùng vân
        if (slot !== 'cord') { const du = this.rand(), dv = this.rand(); for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) + du, u.getY(i) + dv); }
        (this.slots[slot] = this.slots[slot] || []).push(g);
      }
      return this;
    }
    /** Ép bao ngoài đúng W×D×H danh nghĩa, đáy chạm y = 0, tâm bao trùng gốc tọa độ. */
    merge(W, D, H, S) {
      const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9), p = V(0, 0, 0), all = Object.values(this.slots).flat();
      for (const g of all) { const a = g.attributes.position; for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i); lo.min(p); hi.max(p); } }
      const sx = W / (hi.x - lo.x), sz = D / (hi.z - lo.z), cx = (hi.x + lo.x) / 2, cz = (hi.z + lo.z) / 2;
      const stool = H - S < 0.02, ky = (stool ? H : S) / ((stool ? hi.y : S) - lo.y), kt = stool ? 1 : (H - S) / (hi.y - S);
      const out = {};
      for (const k in this.slots) {
        const pos = [], nor = [], uv = [], idx = []; let base = 0;
        for (const g of this.slots[k]) {
          const a = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
          for (let i = 0; i < a.count; i++) {
            const y = a.getY(i);
            pos.push((a.getX(i) - cx) * sx, stool || y <= S ? (y - lo.y) * ky : S + (y - S) * kt, (a.getZ(i) - cz) * sz);
            nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u.getX(i), u.getY(i));
          }
          const ix = g.index.array; for (let i = 0; i < ix.length; i++) idx.push(ix[i] + base);
          base += a.count; g.dispose();
        }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
        g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        g.setIndex(idx); g.computeBoundingBox(); g.computeBoundingSphere();
        out[k] = g;
      }
      out.__fit = { sx, sz, ky, kt };
      return out;
    }
  }

  // ───────────────────────────── 3. Vật liệu PBR ─────────────────────────────
  let pack = null;
  /** Sinh texture canvas một lần rồi dùng chung. Map là ảnh xám trung tính, nhân với màu của vật liệu. */
  function createMaterialPack() {
    if (pack) return pack;
    const textures = [], mats = new Map();
    const canvas = (w, h, bg) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); return g; };
    const grey = (v, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
    const tex = (g, tu, tv, srgb) => {
      const t = new T.CanvasTexture(g.canvas);
      t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / tu, 1 / tv); t.anisotropy = 4;
      if (srgb) { if (NEW_COLOR) t.colorSpace = T.SRGBColorSpace; else t.encoding = T.sRGBEncoding; }
      textures.push(t); return t;
    };
    /** Hệ số bù để màu trung bình sau khi nhân map vẫn đúng mã hex yêu cầu. */
    const gain = (g) => {
      const d = g.getImageData(0, 0, g.canvas.width, g.canvas.height).data; let s = 0, n = 0;
      for (let i = 0; i < d.length; i += 64) { s += pow(d[i] / 255, 2.2); n++; }
      return n / s;
    };
    const lazy = (fn) => { let v; return () => v || (v = fn()); };
    const wrapDraw = (g, W, H, fn) => { for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) { g.save(); g.translate(ox, oy); fn(); g.restore(); } };

    const sets = {
      wood: lazy(() => {
        const W = 512, H = 1024, R = rng(11), m = canvas(W, H, grey(232)), b = canvas(W, H, grey(170));
        for (let i = 0; i < 300; i++) {
          const x0 = R() * W, a1 = 3 + R() * 9, a2 = R() * 4, p1 = R() * 6.3, p2 = R() * 6.3, dark = R() < 0.75, wd = 0.5 + R() * R() * 5, al = 0.05 + R() * 0.16;
          for (const g of [m, b]) {
            g.lineWidth = wd; g.strokeStyle = dark ? grey(g === m ? 118 : 90, al) : grey(255, al);
            for (const ox of [-W, 0, W]) {
              g.beginPath();
              for (let y = 0; y <= H; y += 32) { const x = x0 + ox + a1 * sin(y / H * 2 * PI + p1) + a2 * sin(y / H * 6 * PI + p2); y ? g.lineTo(x, y) : g.moveTo(x, y); }
              g.stroke();
            }
          }
        }
        for (let i = 0; i < 1500; i++) { // lỗ mạch gỗ ngắn
          const x = R() * W, y = R() * H, l = 6 + R() * 26;
          m.fillStyle = grey(95, 0.14 + R() * 0.16); m.fillRect(x, y, 1, l); b.fillStyle = grey(60, 0.35); b.fillRect(x, y, 1, l);
        }
        return { map: tex(m, 0.22, 0.75, true), bumpMap: tex(b, 0.22, 0.75), k: gain(m) };
      }),
      leather: lazy(() => {
        const N = 256, C = 22, R = rng(5), P = [], b = canvas(N, N, '#fff'), im = b.getImageData(0, 0, N, N);
        for (let i = 0; i < C * C; i++) P.push([R(), R()]);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const u = x / N * C, v = y / N * C, i = u | 0, j = v | 0; let f1 = 9, f2 = 9;
          for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) {
            const q = P[((j + dj + C) % C) * C + (i + di + C) % C], d = Math.hypot(i + di + q[0] - u, j + dj + q[1] - v);
            if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
          }
          const h = 120 + 125 * smooth((f2 - f1) * 3.2), k = (y * N + x) * 4;
          im.data[k] = im.data[k + 1] = im.data[k + 2] = h;
        }
        b.putImageData(im, 0, 0);
        return { bumpMap: tex(b, 0.045, 0.045), k: 1 };
      }),
      boucle: lazy(() => {
        const N = 512, R = rng(7), m = canvas(N, N, grey(196)), b = canvas(N, N, grey(70));
        for (let i = 0; i < 2600; i++) {
          const x = R() * N, y = R() * N, r = 5 + R() * 8, a = R() * 6.3, s = 3 + R() * 2.6, v = 150 + i / 2600 * 100, near = x < 20 || y < 20 || x > N - 20 || y > N - 20;
          for (const g of [m, b]) {
            const d = () => { g.lineCap = 'round'; g.strokeStyle = grey(g === m ? 90 : 20, 0.35); g.lineWidth = s + 2; g.beginPath(); g.arc(x, y, r, a, a + 4); g.stroke(); g.strokeStyle = grey(g === m ? lerp(v, 235, 0.5) : v); g.lineWidth = s; g.beginPath(); g.arc(x, y, r, a, a + 4); g.stroke(); };
            near ? wrapDraw(g, N, N, d) : d();
          }
        }
        return { map: tex(m, 0.13, 0.13, true), bumpMap: tex(b, 0.13, 0.13), k: gain(m) };
      }),
      linen: lazy(() => {
        const N = 256, C = 32, s = N / C, R = rng(9), m = canvas(N, N, grey(150)), b = canvas(N, N, grey(30));
        const wx = [], wy = []; for (let i = 0; i < C; i++) { wx.push(R() * 26); wy.push(R() * 26); }
        for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
          const h = (i + j) % 2, v = 238 - (h ? wy[j] : wx[i]) - R() * 14;
          for (const g of [m, b]) { const q = g === m ? v : 215; const gr = h ? g.createLinearGradient(i * s, 0, i * s + s, 0) : g.createLinearGradient(0, j * s, 0, j * s + s); gr.addColorStop(0, grey(q * 0.7)); gr.addColorStop(0.5, grey(q)); gr.addColorStop(1, grey(q * 0.7)); g.fillStyle = gr; h ? g.fillRect(i * s, j * s + 0.8, s, s - 1.6) : g.fillRect(i * s + 0.8, j * s, s - 1.6, s); }
        }
        return { map: tex(m, 0.04, 0.04, true), bumpMap: tex(b, 0.04, 0.04), k: gain(m) };
      }),
      cane: lazy(() => { // mắt cáo: cặp sợi ngang + dọc + 2 đường chéo → lỗ bát giác
        const N = 512, c = N / 4, m = canvas(N, N, grey(205)), b = canvas(N, N, '#000'), al = canvas(N, N, '#000');
        const line = (g, x1, y1, x2, y2, w, v, edge) => { if (edge) { g.strokeStyle = edge; g.lineWidth = w + 3; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); } g.strokeStyle = v; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
        for (let i = -5; i < 10; i++) {
          for (const g of [m, b, al]) { const e = g === m ? grey(120, 0.8) : null, v = g === m ? grey(222) : g === b ? grey(120) : '#fff'; line(g, i * c - N, -N, i * c + 2 * N, 2 * N, 13, v, e); line(g, i * c + 2 * N, -N, i * c - N, 2 * N, 13, v, e); }
        }
        for (let i = -1; i <= 4; i++) for (const o of [-11, 11]) for (const g of [m, b, al]) {
          const e = g === m ? grey(120, 0.8) : null, v = g === m ? grey(248) : g === b ? grey(215) : '#fff';
          line(g, i * c + o, 0, i * c + o, N, 15, v, e); line(g, 0, i * c + o, N, i * c + o, 15, g === b ? '#fff' : v, e);
        }
        const S = 0.056;
        return { map: tex(m, S, S, true), bumpMap: tex(b, S, S), alphaMap: tex(al, S, S), k: 1.1 };
      }),
      cord: lazy(() => { // dây giấy đan 4 múi: sợi vuông góc với thanh khung, gặp nhau ở 2 đường chéo
        const N = 1024, C = 116, s = N / C, m = canvas(N, N, grey(150)), b = canvas(N, N, '#000'), R = rng(3);
        for (let q = 0; q < 4; q++) for (const g of [m, b]) {
          g.save(); g.translate(N / 2, N / 2); g.rotate(q * PI / 2);
          g.beginPath(); g.moveTo(0, 0); g.lineTo(-N / 2, -N / 2); g.lineTo(N / 2, -N / 2); g.closePath(); g.clip();
          for (let i = 0; i < C; i++) {
            const x = -N / 2 + i * s, v = g === m ? 226 + R() * 26 : 235, gr = g.createLinearGradient(x, 0, x + s, 0);
            gr.addColorStop(0, grey(v * (g === m ? 0.5 : 0.1))); gr.addColorStop(0.3, grey(v * 0.95)); gr.addColorStop(0.6, grey(v)); gr.addColorStop(1, grey(v * (g === m ? 0.5 : 0.1)));
            g.fillStyle = gr; g.fillRect(x, -N / 2, s + 0.5, N / 2);
            g.strokeStyle = grey(g === m ? 130 : 90, 0.4); g.lineWidth = 1.2; g.beginPath();
            for (let y = -N / 2 - 8; y < 0; y += 9) { g.moveTo(x + 1, y); g.lineTo(x + s - 1, y + 6); }
            g.stroke();
          }
          g.strokeStyle = grey(g === m ? 70 : 0, 0.55); g.lineWidth = 5; g.beginPath(); g.moveTo(-N / 2, -N / 2); g.lineTo(0, 0); g.lineTo(N / 2, -N / 2); g.stroke();
          g.restore();
        }
        return { map: tex(m, 1, 1, true), bumpMap: tex(b, 1, 1), k: gain(m) };
      }),
      mesh: lazy(() => { // lưới lỗ lục giác
        const W = 256, H = 256, c = 32, al = canvas(W, H, '#fff'), b = canvas(W, H, '#fff'), m = canvas(W, H, grey(235));
        for (let j = -1; j <= 8; j++) for (let i = -1; i <= 8; i++) for (const g of [al, b, m]) {
          const x = (i + (j % 2 ? 0.5 : 0)) * c, y = j * c;
          g.fillStyle = g === m ? grey(150) : '#000'; g.beginPath();
          for (let k = 0; k < 6; k++) g.lineTo(x + cos(k * PI / 3 + PI / 6) * 11.5, y + sin(k * PI / 3 + PI / 6) * 12.5);
          g.fill();
        }
        return { map: tex(m, 0.034, 0.034, true), bumpMap: tex(b, 0.034, 0.034), alphaMap: tex(al, 0.034, 0.034), k: 1.15 };
      }),
      net: lazy(() => { // màng TPE của Sayl: ô thoi lớn dần nét dày
        const N = 256, c = 64, al = canvas(N, N, '#000'), m = canvas(N, N, grey(225)), b = canvas(N, N, '#000');
        for (let i = -5; i < 10; i++) for (const g of [al, b]) for (const d of [1, -1]) {
          g.strokeStyle = g === al ? '#fff' : grey(170); g.lineWidth = 19; g.beginPath();
          for (let y = -8; y <= N + 8; y += 4) g.lineTo(i * c + d * (y / 2 + 7 * sin(y / 64 * PI)), y);
          g.stroke();
        }
        return { map: tex(m, 0.075, 0.1, true), bumpMap: tex(b, 0.075, 0.1), alphaMap: tex(al, 0.075, 0.1), k: 1.2 };
      }),
      brushed: lazy(() => {
        const N = 256, R = rng(21), b = canvas(N, N, grey(150));
        for (let i = 0; i < 900; i++) { b.fillStyle = grey(R() * 255, 0.18); b.fillRect(0, R() * N, N, 0.6 + R()); }
        return { bumpMap: tex(b, 0.05, 0.05), k: 1 };
      }),
    };
    // loại → [bộ texture, thông số PBR]
    const kinds = {
      wood: ['wood', { roughness: 0.66, metalness: 0, bumpScale: 0.004 }],
      lacquer: [null, { roughness: 0.6, metalness: 0 }],
      leather: ['leather', { roughness: 0.45, metalness: 0.04, bumpScale: 0.0011 }],
      boucle: ['boucle', { roughness: 0.9, metalness: 0, bumpScale: 0.006 }],
      linen: ['linen', { roughness: 0.9, metalness: 0, bumpScale: 0.002 }],
      cane: ['cane', { roughness: 0.8, metalness: 0, bumpScale: 0.002, alphaTest: 0.3, side: T.DoubleSide }],
      cord: ['cord', { roughness: 0.8, metalness: 0, bumpScale: 0.0012 }],
      mesh: ['mesh', { roughness: 0.65, metalness: 0, bumpScale: 0.001, transparent: true, opacity: 0.86, alphaTest: 0.12, side: T.DoubleSide }],
      net: ['net', { roughness: 0.55, metalness: 0, bumpScale: 0.002, alphaTest: 0.4, side: T.DoubleSide }],
      chrome: [null, { roughness: 0.14, metalness: 0.92 }],
      steel: [null, { roughness: 0.48, metalness: 0.45 }],
      rawsteel: ['brushed', { roughness: 0.4, metalness: 0.8, bumpScale: 0.0004 }],
      brass: ['brushed', { roughness: 0.28, metalness: 0.85, bumpScale: 0.0004 }],
      plastic: [null, { roughness: 0.42, metalness: 0 }],
      gloss: [null, { roughness: 0.2, metalness: 0 }],
      metallic: [null, { roughness: 0.3, metalness: 0.7 }],
      rubber: [null, { roughness: 0.85, metalness: 0 }],
    };
    function material(kind, hex) {
      const key = kind + hex; let m = mats.get(key);
      if (m) return m;
      if (!kinds[kind]) throw new Error('ChairsLibrary: không có vật liệu "' + kind + '"');
      const [set, props] = kinds[kind], s = set ? sets[set]() : { k: 1 };
      m = new T.MeshStandardMaterial(props);
      m.color.set(hex); if (!NEW_COLOR) m.color.convertSRGBToLinear();
      m.color.multiplyScalar(s.k);
      if (s.map) m.map = s.map; if (s.bumpMap) m.bumpMap = s.bumpMap; if (s.alphaMap) m.alphaMap = s.alphaMap;
      m.name = 'chair:' + kind + ':' + hex;
      mats.set(key, m); return m;
    }
    pack = { material, kinds: Object.keys(kinds), textures, dispose() { textures.forEach((t) => t.dispose()); mats.forEach((m) => m.dispose()); mats.clear(); pack = null; } };
    return pack;
  }

  // ───────────────────────────── 4. Cụm chi tiết dùng chung ─────────────────────────────
  /** Chân sao 5 cánh + 5 bánh xe đôi + piston. */
  function starBase(P, S, o) {
    const R = o.R, arm = o.arm || 'base', yH = 0.115;
    for (let i = 0; i < 5; i++) {
      const f = PI / 2 + i * 2 * PI / 5, d = V(cos(f), 0, sin(f)), q = V(-d.z, 0, d.x), at = (r, y) => d.clone().multiplyScalar(r).setY(y);
      P.add(arm, sweep(curve([at(0.012, yH), at(R * 0.45, yH - 0.008), at(R, 0.079)], 8), { w: (t) => lerp(o.w || 0.05, 0.026, t), h: (t) => lerp(0.036, 0.019, t), e: 3, up: UP, radial: 12 }));
      P.add('caster', cyl(at(R, 0.062), 0.0055, 0.0055, 0.03, 8));
      const c = at(R + 0.006, 0.028);
      for (const s of [-1, 1]) P.add('caster', sweep([-1, 1].map((k) => c.clone().addScaledVector(q, s * 0.0155 + k * 0.004)), { w: 0.056, radial: 16, cap: 0.18 }));
      P.add('caster', block(c.x, 0.048, c.z, 0.034, 0.018, 0.034, { segs: 14, n: 2.4 }));
    }
    P.add(arm, lathe([[0, 0.088], [0.034, 0.088], [0.04, 0.096], [0.04, 0.128], [0.031, 0.142], [0, 0.142]], 20));
    P.add('column', lathe([[0, 0.13], [0.025, 0.13], [0.025, S - 0.17], [0.014, S - 0.168], [0.014, S - 0.075], [0, S - 0.075]], 16));
  }
  /** Tay vịn chữ T: trụ vươn từ gầm ra ngoài + đệm mềm. */
  function armT(P, x, S, top, o = {}) {
    both((s) => {
      const z = o.z || -0.03;
      P.add('frame', sweep(bent([V(s * 0.09, S - 0.085, z), V(s * (x + 0.005), S - 0.07, z), V(s * x, top - 0.025, z + 0.01)], 0.05), { w: 0.045, h: 0.018, e: 3, up: V(0, 0, 1).cross(V(0, 1, 0)).add(V(0, 0.5, 0)), radial: 10 }));
      P.add('frame', cyl(V(s * x, (S + top) / 2 - 0.005, z + 0.008), 0.017, 0.02, top - S - 0.07, 12));
      P.add('arm', sweep(curve([V(s * (x + 0.004), top - 0.017, z - 0.115), V(s * x, top - 0.012, z), V(s * (x - 0.012), top - 0.017, z + 0.135)], 10), { w: (t) => 0.07 + 0.022 * sin(t * PI), h: 0.024, e: 2.8, up: UP, radial: 12, cap: 1 }));
    });
  }
  const mech = (P, S, w = 0.2, d = 0.24) => P.add('frame', block(0, S - 0.085, -0.02, w, 0.05, d), cyl(V(w / 2 + 0.035, S - 0.09, 0.03), 0.005, 0.005, 0.09, 8, V(1, 0, 0)));
  /** Bốn chân + thanh giằng theo vòng (dùng cho ghế bar). */
  const legsRing = (P, slot, y, tops, feet, mk) => { const q = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => atY(tops(a, b), feet(a, b), y)); q.forEach((p, i) => P.add(slot, mk(p, q[(i + 1) % 4], i))); };

  // ───────────────────────────── 5. Dựng 20 mẫu ─────────────────────────────
  // Mỗi hàm nhận (P: Parts, S: cao mặt ngồi). H = cao tổng danh nghĩa tại S.
  const B = {
    dining_wishbone_ch24(P, S) {
      const u = S - 0.45, F = (s) => [V(s * 0.232, 0, 0.222), V(s * 0.226, S + 0.012, 0.205)];
      const rear = (s) => curve([V(s * 0.2, 0, -0.235), V(s * 0.196, 0.24 + u * 0.5, -0.2), V(s * 0.197, S, -0.182), V(s * 0.222, S + 0.12, -0.145), V(s * 0.256, S + 0.24, -0.06)], 22);
      both((s) => {
        const [a, b] = F(s);
        P.add('frame', sweep(curve([a, a.clone().lerp(b, 0.55), b], 10), { w: (t) => 0.024 + 0.014 * smooth(t * 1.5), radial: 12, cap: 0.5 }));
        P.add('frame', sweep(rear(s), { w: (t) => 0.024 + 0.013 * smooth(t * 2) - 0.012 * smooth(t * 2 - 1), radial: 12 }));
        P.add('frame', rod(V(s * 0.215, S - 0.022, 0.2), V(s * 0.187, S - 0.022, -0.18), 0.024));
        P.add('frame', rod(atY(...F(s), 0.23), V(s * 0.196, 0.225, -0.2), 0.019, 0.019, { radial: 10 }));
      });
      P.add('frame', rod(V(-0.215, S - 0.022, 0.2), V(0.215, S - 0.022, 0.2), 0.024), rod(V(-0.187, S - 0.022, -0.18), V(0.187, S - 0.022, -0.18), 0.024));
      P.add('frame', rod(V(-0.23, 0.28, 0.21), V(0.23, 0.28, 0.21), 0.019), rod(V(-0.196, 0.28, -0.2), V(0.196, 0.28, -0.2), 0.019));
      P.add('frame', cBand([[0.262, 0.085], [0.27, 0.0], [0.235, -0.13], [0.13, -0.215], [0, -0.238]], { top: (c) => S + 0.253 + 0.057 * smooth(c * 1.25), w: (c) => lerp(0.034, 0.025, smooth(c * 1.6)), h: (c) => lerp(0.022, 0.031, smooth(c * 1.4)), e: 2.3 }));
      // thanh tựa chữ Y
      const y = new T.Shape(), h = 0.3;
      y.moveTo(-0.021, 0); y.lineTo(0.021, 0); y.bezierCurveTo(0.02, 0.09, 0.022, 0.12, 0.034, 0.155); y.bezierCurveTo(0.052, 0.205, 0.088, 0.225, 0.104, h); y.lineTo(0.062, h);
      y.bezierCurveTo(0.05, 0.245, 0.02, 0.225, 0, 0.175); y.bezierCurveTo(-0.02, 0.225, -0.05, 0.245, -0.062, h); y.lineTo(-0.104, h);
      y.bezierCurveTo(-0.088, 0.225, -0.052, 0.205, -0.034, 0.155); y.bezierCurveTo(-0.022, 0.12, -0.02, 0.09, -0.021, 0);
      P.add('frame', move(extrude(y, 0.013, 0.003), 0, S - 0.02, -0.182, -0.155));
      P.add('cord', pad((a, b) => V(a * lerp(0.186, 0.214, (b + 1) / 2), S - 0.02 - 0.012 * (1 - a * a) * (1 - b * b), 0.01 + b * 0.192), { n: 12, segs: 48, rings: 6, t: 0.04, puff: 0.12, unit: true }));
    },

    dining_thonet_14(P, S) {
      const zc = 0.035, R = 0.187;
      const ring = (r, y, w, h, m = 48) => sweep([...Array(m)].map((_, i) => V(cos(i / m * 2 * PI) * r, y, zc + sin(i / m * 2 * PI) * r)), { closed: true, up: UP, w, h, e: 2.6, radial: 10 });
      P.add('frame', ring(R, S - 0.014, 0.036, 0.03));
      P.add('cane', pad((a, b) => V(a * 0.176, S - 0.006 - 0.004 * (1 - a * a - b * b), zc + b * 0.176), { n: 2, segs: 36, rings: 3 }));
      const hoop = (pts, d, n) => sweep(curve([...pts, ...pts.slice(0, -1).reverse().map((p) => V(-p.x, p.y, p.z))], n), { w: d, radial: 10 });
      P.add('frame', hoop([V(0.17, 0, -0.232), V(0.157, 0.21, -0.172), V(0.16, S - 0.02, -0.12), V(0.172, S + 0.12, -0.135), V(0.166, S + 0.26, -0.168), V(0.115, S + 0.345, -0.19), V(0, S + 0.368, -0.197)], 0.026, 66));
      P.add('frame', hoop([V(0.108, S - 0.02, -0.128), V(0.112, S + 0.1, -0.138), V(0.104, S + 0.19, -0.156), V(0.066, S + 0.25, -0.17), V(0, S + 0.268, -0.175)], 0.022, 40));
      both((s) => P.add('frame', sweep(curve([V(s * 0.136, 0, 0.228), V(s * 0.124, 0.22, 0.202), V(s * 0.102, S - 0.02, 0.172)], 12), { w: (t) => 0.024 + 0.008 * t, radial: 10 })));
      // vòng giằng đi sát mặt trong 4 chân
      P.add('frame', rim((a, b) => V(a * 0.188, S * 0.5, 0.0 + b * 0.216), { n: 2.6, segs: 48, w: 0.019, h: 0.019, radial: 10 }));
    },

    dining_cesca_b32(P, S) {
      const r = 0.0125, x = 0.198, yS = S - 0.038, zb = -0.19, tp = S + 0.34;
      const h = [V(x, tp, -0.243), V(x, yS, zb - 0.0), V(x, yS, 0.225), V(x, r, 0.245), V(x, r, -0.245)];
      const all = [...h, ...h.slice().reverse().map((p) => V(-p.x, p.y, p.z))];
      P.add('tube', sweep(bent(all, 0.072, 7), { w: 2 * r, radial: 12 }));
      const seat = (a, b) => V(a * 0.207, S - 0.013 - 0.004 * (1 - a * a), 0.02 + b * 0.205);
      const back = (a, b) => V(a * 0.207, S + 0.235 - b * 0.105, lerp(-0.236, -0.206, (b + 1) / 2) + 0.026 - 0.016 * (1 - a * a));
      for (const [D, n] of [[seat, 9], [back, 7]]) {
        P.add('frame', rim(D, { n, segs: 72, w: 0.046, h: 0.026, e: 3.4, radial: 12 }));
        P.add('cane', pad(D, { n, segs: 40, rings: 4 }));
      }
    },

    dining_eames_dsw(P, S) {
      const D = profile([[0.244, S - 0.03, 0.205, 0.0], [0.21, S - 0.004, 0.218, 0.012], [0.12, S - 0.004, 0.226, 0.04], [0.02, S - 0.016, 0.231, 0.075], [-0.08, S - 0.014, 0.232, 0.1], [-0.155, S + 0.03, 0.23, 0.115], [-0.198, S + 0.12, 0.232, 0.1], [-0.226, S + 0.23, 0.232, 0.075], [-0.25, S + 0.36, 0.225, 0.04]], 2.6);
      P.add('shell', pad(D, { n: 4.2, segs: 60, rings: 14, t: 0.007 }));
      const top = (a, b) => V(a * 0.105, S - 0.052, b * 0.1 + 0.015), foot = (a, b) => V(a * 0.212, 0, b * 0.218), y0 = S - 0.075;
      corners((a, b) => {
        const t = top(a, b), f = foot(a, b), j = atY(t, f, y0);
        P.add('wood', rod(f, atY(t, f, y0 - 0.02), 0.019, 0.026, { radial: 12, cap: 0.3 }));
        P.add('steel', rod(atY(t, f, y0 - 0.05), t, 0.011), cyl(V(t.x, S - 0.036, t.z), 0.017, 0.017, 0.03, 12), rod(t, V(0, S - 0.07, 0.015), 0.009));
        // mạng dây tháp Eiffel: mỗi mặt bên một chữ X
        P.add('steel', rod(j, atY(top(-a, b), foot(-a, b), 0.17), 0.007, 0.007, { radial: 6 }), rod(j, atY(top(a, -b), foot(a, -b), 0.17), 0.007, 0.007, { radial: 6 }));
      });
      legsRing(P, 'steel', y0 - 0.03, top, foot, (p, q) => rod(p, q, 0.009, 0.009, { radial: 6 }));
    },

    dining_grace_luxury(P, S) {
      P.add('seat', pad((a, b) => V(a * lerp(0.212, 0.228, (b + 1) / 2), S - 0.037 + 0.004 * (1 - a * a), 0.018 + b * 0.222), { n: 3.6, segs: 48, rings: 9, t: 0.076, puff: 0.5 }));
      P.add('wood', rim((a, b) => V(a * lerp(0.196, 0.215, (b + 1) / 2), S - 0.08, 0.006 + b * 0.207), { n: 4.5, w: 0.024, h: 0.046, e: 5 }));
      P.add('seat', cBand([[0.25, 0.165], [0.256, 0.05], [0.236, -0.09], [0.15, -0.205], [0, -0.238]], { seg: 56, radial: 18, top: (c) => S + 0.2 + 0.11 * smooth(c * 1.55 - 0.25), w: (c) => lerp(0.04, 0.052, smooth(c * 2)), h: (c) => lerp(0.046, 0.235, smooth(c * 1.45 - 0.12)), e: 2.7 }));
      both((s) => {
        P.add('wood', sweep([V(s * 0.24, 0, 0.225), V(s * 0.236, S - 0.09, 0.198), V(s * 0.247, S + 0.17, 0.145)], { w: (t) => 0.02 + 0.016 * smooth(t * 1.6) - 0.012 * smooth(t * 2 - 1), radial: 14, cap: 0.4 }));
        P.add('wood', sweep([V(s * 0.205, 0, -0.245), V(s * 0.182, S - 0.09, -0.198), V(s * 0.166, S + 0.12, -0.2)], { w: (t) => 0.02 + 0.016 * smooth(t * 1.6), radial: 14, cap: 0.4 }));
      });
    },

    dining_tulip(P, S) {
      P.add('shell', lathe([[0, 0.0], ...latheCurve([[0.232, 0], [0.238, 0.006], [0.19, 0.016], [0.1, 0.036], [0.047, 0.085], [0.03, 0.17], [0.03, 0.25], [0.045, S - 0.14], [0.085, S - 0.075], [0.105, S - 0.058]], 34), [0, S - 0.058]], 48));
      const y = S - 0.04;
      const D = profile([[0.258, y - 0.004, 0.2, 0], [0.2, y + 0.0, 0.212, 0.012], [0.1, y - 0.006, 0.236, 0.035], [-0.01, y - 0.01, 0.244, 0.06], [-0.105, y - 0.002, 0.242, 0.09], [-0.175, y + 0.055, 0.236, 0.11], [-0.208, y + 0.15, 0.234, 0.1], [-0.232, y + 0.26, 0.226, 0.07], [-0.258, y + 0.385, 0.205, 0.03]], 2.4);
      P.add('shell', pad(D, { n: 3, segs: 60, rings: 15, t: 0.009 }));
      P.add('seat', pad((a, b) => V(a * 0.19, S - 0.019 + 0.012 * a * a, 0.05 + b * 0.18), { n: 2.5, segs: 44, rings: 8, t: 0.038, puff: 0.45 }));
    },

    dining_hiroshima(P, S, o) {
      P.add('frame', cBand([[0.236, 0.215], [0.25, 0.09], [0.24, -0.06], [0.165, -0.19], [0, -0.232]], { seg: 60, radial: 18, top: (c) => S + 0.215 + 0.095 * smooth(c * 1.7 - 0.5), w: (c) => lerp(0.066, 0.027, smooth(c * 1.7 - 0.35)), h: (c) => lerp(0.027, 0.125, smooth(c * 1.7 - 0.45)), e: 3.2, lean: 0.012 }));
      both((s) => {
        P.add('frame', sweep([V(s * 0.24, 0, 0.225), V(s * 0.238, S - 0.05, 0.202), V(s * 0.238, S + 0.2, 0.175)], { w: (t) => 0.026 + 0.01 * smooth(t * 1.6), radial: 14, cap: 0.4 }));
        P.add('frame', sweep(curve([V(s * 0.215, 0, -0.235), V(s * 0.21, S - 0.05, -0.175), V(s * 0.222, S + 0.205, -0.115)], 10), { w: (t) => 0.026 + 0.01 * smooth(t * 1.6), radial: 14, cap: 0.4 }));
        P.add('frame', rod(V(s * 0.234, S - 0.055, 0.2), V(s * 0.207, S - 0.055, -0.172), 0.024, 0.024, { h: 0.045, e: 4, up: UP }));
      });
      P.add('frame', rod(V(-0.234, S - 0.055, 0.2), V(0.234, S - 0.055, 0.2), 0.024, 0.024, { h: 0.045, e: 4, up: UP }), rod(V(-0.207, S - 0.055, -0.172), V(0.207, S - 0.055, -0.172), 0.024, 0.024, { h: 0.045, e: 4, up: UP }));
      const cu = o.cushion ? 0.022 : 0;
      P.add('frame', pad((a, b) => V(a * lerp(0.2, 0.222, (b + 1) / 2), S - cu - 0.012 - 0.013 * (1 - a * a) * (1 - pow(abs(b), 3)), 0.02 + b * 0.212), { n: 7, segs: 44, rings: 8, t: 0.024, puff: 0.25 }));
      if (cu) P.add('seat', pad((a, b) => V(a * lerp(0.18, 0.2, (b + 1) / 2), S - 0.017 - 0.008 * (1 - a * a), 0.022 + b * 0.192), { n: 5, segs: 40, rings: 8, t: 0.034, puff: 0.6 }));
    },

    office_aeron(P, S) {
      starBase(P, S, { R: 0.292 });
      mech(P, S, 0.24, 0.28);
      const seat = profile([[0.245, S - 0.045, 0.215, 0.012], [0.205, S - 0.008, 0.238, 0.018], [0.1, S - 0.003, 0.246, 0.026], [-0.02, S - 0.014, 0.24, 0.03], [-0.14, S - 0.006, 0.222, 0.03], [-0.215, S + 0.022, 0.195, 0.02]]);
      const back = profile([[-0.17, S + 0.075, 0.185, 0.03], [-0.162, S + 0.17, 0.2, 0.05], [-0.172, S + 0.28, 0.226, 0.066], [-0.205, S + 0.4, 0.245, 0.066], [-0.25, S + 0.495, 0.235, 0.05], [-0.28, S + 0.548, 0.2, 0.03]]);
      for (const D of [seat, back]) P.add('mesh', pad(D, { n: 4, segs: 44, rings: 8 })), P.add('frame', rim(D, { n: 4, segs: 64, w: 0.032, h: 0.02, e: 2.6 }));
      // khung lưng + cụm đỡ thắt lưng chữ Y
      both((s) => {
        P.add('frame', sweep(curve([V(s * 0.07, S - 0.075, -0.1), V(s * 0.12, S - 0.05, -0.235), V(s * 0.165, S + 0.09, -0.205), V(s * 0.2, S + 0.26, -0.135)], 14), { w: 0.032, h: 0.018, e: 2.6 }));
        P.add('frame', sweep(curve([V(0, S + 0.12, -0.215), V(s * 0.045, S + 0.19, -0.212), V(s * 0.115, S + 0.265, -0.2)], 8), { w: 0.026, h: 0.012, e: 2.6 }));
        P.add('arm', pad((a, b) => V(s * 0.1 + a * 0.052, S + 0.22 - b * 0.045, -0.185 + 0.1 * abs(s * 0.1 + a * 0.05) * abs(s * 0.1 + a * 0.05) * 6), { n: 3, segs: 20, rings: 4, t: 0.014, puff: 0.5 }));
      });
      P.add('frame', sweep(curve([V(0, S - 0.07, -0.12), V(0, S - 0.03, -0.235), V(0, S + 0.125, -0.216)], 10), { w: 0.036, h: 0.016, e: 2.6 }));
      armT(P, 0.284, S, S + 0.225);
    },

    office_leap_v2(P, S) {
      starBase(P, S, { R: 0.28 });
      mech(P, S, 0.22, 0.26);
      const seat = profile([[0.262, S - 0.092, 0.225, 0], [0.235, S - 0.046, 0.236, 0], [0.13, S - 0.034, 0.24, 0.006], [0, S - 0.036, 0.24, 0.01], [-0.12, S - 0.034, 0.232, 0.01], [-0.21, S - 0.032, 0.215, 0.006]]);
      P.add('seat', pad(seat, { n: 5, segs: 48, rings: 10, t: 0.066, puff: 0.45 }));
      P.add('frame', pad((a, b) => V(a * 0.212, S - 0.073, b * 0.19 - 0.02), { n: 5, segs: 28, rings: 2, t: 0.02 }));
      const rows = [[-0.182, S + 0.05, 0.198, 0.02], [-0.168, S + 0.14, 0.212, 0.036], [-0.172, S + 0.25, 0.215, 0.044], [-0.2, S + 0.36, 0.208, 0.04], [-0.225, S + 0.45, 0.196, 0.032], [-0.238, S + 0.512, 0.178, 0.02]];
      P.add('seat', pad(profile(rows), { n: 4.5, segs: 48, rings: 10, t: 0.052, puff: 0.5 }));
      // vỏ nẹp lưng ngoài + các gân uốn theo cột sống
      const sh = profile(rows.map(([z, y, w, l]) => [z - 0.034, y, w - 0.012, l]));
      P.add('frame', rim(sh, { n: 4.5, segs: 56, w: 0.024, h: 0.014, e: 3 }));
      for (let i = 0; i < 5; i++) { const b = 0.62 - i * 0.3; P.add('frame', sweep([...Array(11)].map((_, k) => sh((k / 5 - 1) * 0.97, b)), { w: 0.03, h: 0.008, e: 3, up: [...Array(11)].map((_, k) => normalAt(sh, (k / 5 - 1) * 0.97, b)), radial: 8 })); }
      both((s) => P.add('frame', sweep(curve([V(s * 0.07, S - 0.085, -0.1), V(s * 0.075, S - 0.06, -0.225), V(s * 0.072, S + 0.08, -0.236), V(s * 0.06, S + 0.3, -0.228)], 14), { w: 0.03, h: 0.016, e: 3 })));
      armT(P, 0.274, S, S + 0.22);
    },

    office_sayl(P, S) {
      starBase(P, S, { R: 0.272 });
      mech(P, S, 0.19, 0.22);
      P.add('seat', pad(profile([[0.245, S - 0.062, 0.2, 0], [0.2, S - 0.034, 0.228, 0.004], [0.08, S - 0.03, 0.236, 0.008], [-0.05, S - 0.032, 0.23, 0.01], [-0.19, S - 0.03, 0.205, 0.008]]), { n: 3.6, segs: 44, rings: 9, t: 0.058, puff: 0.5 }));
      P.add('frame', pad((a, b) => V(a * 0.2, S - 0.07, b * 0.185), { n: 3.6, segs: 28, rings: 2, t: 0.016 }));
      const D = profile([[-0.17, S + 0.035, 0.2, 0.05], [-0.166, S + 0.12, 0.222, 0.075], [-0.176, S + 0.22, 0.214, 0.075], [-0.2, S + 0.33, 0.18, 0.055], [-0.222, S + 0.42, 0.135, 0.03], [-0.234, S + 0.48, 0.09, 0.012]], 2.2);
      P.add('net', pad(D, { n: 3.2, segs: 48, rings: 10 }));
      P.add('sail', rim(D, { n: 3.2, segs: 64, w: 0.009, h: 0.008, radial: 6 }));
      // cột buồm chữ Y sau lưng
      P.add('sail', sweep(curve([V(0, S - 0.08, -0.08), V(0, S - 0.05, -0.215), V(0, S + 0.1, -0.262), V(0, S + 0.28, -0.268), V(0, S + 0.465, -0.238)], 18), { w: (t) => lerp(0.05, 0.022, t), h: 0.018, e: 2.8, up: V(0, 0, 1).add(V(0, 0.01, 0)) }));
      both((s) => {
        P.add('sail', sweep(curve([V(0, S + 0.06, -0.255), V(s * 0.09, S + 0.03, -0.225), V(s * 0.185, S + 0.075, -0.125)], 12), { w: 0.026, h: 0.014, e: 2.8 }));
        P.add('sail', sweep(curve([V(0, S + 0.25, -0.268), V(s * 0.05, S + 0.33, -0.25), V(s * 0.085, S + 0.425, -0.216)], 10), { w: 0.016, h: 0.011, e: 2.8 }));
      });
      armT(P, 0.262, S, S + 0.21);
    },

    office_diffrient_world(P, S) {
      starBase(P, S, { R: 0.276, w: 0.04 });
      P.add('frame', lathe([[0, S - 0.085], [0.03, S - 0.085], [0.036, S - 0.07], [0.02, S - 0.052], [0, S - 0.052]], 18));
      const seat = profile([[0.238, S - 0.045, 0.2, 0.0], [0.19, S - 0.012, 0.226, 0.008], [0.08, S - 0.006, 0.232, 0.014], [-0.05, S - 0.012, 0.226, 0.018], [-0.18, S - 0.002, 0.205, 0.016]]);
      P.add('mesh', pad(seat, { n: 4.2, segs: 44, rings: 7 }));
      P.add('frame', rim(seat, { n: 4.2, segs: 60, w: 0.02, h: 0.014, e: 2.6 }));
      both((s) => P.add('frame', sweep(curve([V(0, S - 0.068, 0), V(s * 0.12, S - 0.06, 0.03), V(s * 0.222, S - 0.008, 0.08)], 8), { w: 0.034, h: 0.012, e: 3, up: UP }), sweep(curve([V(0, S - 0.068, -0.01), V(s * 0.1, S - 0.055, -0.1), V(s * 0.19, S + 0.0, -0.165)], 8), { w: 0.034, h: 0.012, e: 3, up: UP })));
      const D = profile([[-0.185, S + 0.045, 0.19, 0.03], [-0.17, S + 0.14, 0.205, 0.05], [-0.18, S + 0.25, 0.214, 0.056], [-0.208, S + 0.37, 0.21, 0.052], [-0.24, S + 0.47, 0.192, 0.036], [-0.256, S + 0.522, 0.17, 0.02]]);
      const n = 4.4, lim = (a) => pow(max(0, 1 - pow(abs(a), n)), 1 / n);
      for (const [a0, a1] of [[-0.985, -0.37], [-0.35, 0.35], [0.37, 0.985]]) P.add('mesh', pad((a, b) => { const q = lerp(a0, a1, (a + 1) / 2); return D(q, b * lim(clamp(q, -0.99, 0.99)) * 0.99); }, { n: 14, segs: 40, rings: 6 }));
      P.add('frame', rim(D, { n, segs: 64, w: 0.018, h: 0.014, e: 2.6 }));
      both((s) => {
        P.add('frame', sweep([...Array(13)].map((_, i) => D(s * 0.36, 0.985 - i / 12 * 1.97)), { w: 0.007, radial: 6 }));
        P.add('frame', sweep(curve([V(s * 0.19, S - 0.0, -0.165), V(s * 0.205, S + 0.03, -0.18), V(s * 0.21, S + 0.14, -0.13)], 8), { w: 0.022, h: 0.014, e: 2.6 }));
        // tay vịn vươn thẳng từ khung lưng
        P.add('frame', sweep(curve([V(s * 0.205, S + 0.19, -0.125), V(s * 0.262, S + 0.175, -0.13), V(s * 0.272, S + 0.19, -0.03), V(s * 0.27, S + 0.192, 0.08)], 14), { w: 0.02, h: 0.014, e: 2.6 }));
        P.add('arm', sweep([V(s * 0.272, S + 0.207, -0.095), V(s * 0.272, S + 0.21, 0.02), V(s * 0.264, S + 0.206, 0.135)], { w: 0.072, h: 0.02, e: 2.8, up: UP, radial: 12, cap: 1 }));
      });
    },

    office_eames_ea117(P, S) {
      starBase(P, S, { R: 0.262, w: 0.044 });
      P.add('base', block(0, S - 0.075, -0.01, 0.13, 0.03, 0.17));
      const line = curve([V(0, S - 0.062, 0.258), V(0, S - 0.022, 0.232), V(0, S - 0.012, 0.13), V(0, S - 0.02, 0.0), V(0, S - 0.012, -0.115), V(0, S + 0.042, -0.172), V(0, S + 0.15, -0.19), V(0, S + 0.28, -0.214), V(0, S + 0.385, -0.25), V(0, S + 0.404, -0.268)], 150);
      const ups = line.map((p, i) => { const a = line[max(0, i - 1)], b = line[min(line.length - 1, i + 1)], t = b.clone().sub(a).normalize(); return V(0, -t.z, t.y); });
      const ribs = 19; // múi ngang ~4,5 cm, đường may lõm sắc
      P.add('seat', sweep(line, { w: 0.425, h: (t) => 0.011 + 0.019 * pow(abs(sin(t * ribs * PI)), 0.45), e: 9, up: ups, radial: 20, cap: 0.6 }));
      both((s) => {
        const rail = line.filter((_, i) => i % 5 === 0), ru = ups.filter((_, i) => i % 5 === 0);
        P.add('base', sweep(rail.map((p, i) => p.clone().setX(s * 0.219).addScaledVector(ru[i], -0.006)), { w: 0.011, h: 0.034, e: 3, up: ru, radial: 8 }));
        P.add('base', sweep(bent([V(s * 0.219, S - 0.03, 0.1), V(s * 0.28, S - 0.02, 0.112), V(s * 0.276, S + 0.205, 0.085), V(s * 0.272, S + 0.2, -0.165), V(s * 0.222, S + 0.195, -0.196)], 0.055, 7), { w: 0.024, h: 0.011, e: 2.8 }));
      });
      for (const [y, z] of [[S - 0.05, 0.075], [S - 0.05, -0.09], [S + 0.31, -0.247]]) P.add('base', sweep(curve([V(-0.217, y, z), V(0, y - (z > -0.2 ? 0.02 : 0), z - (z > -0.2 ? 0 : 0.012)), V(0.217, y, z)], 12), { w: 0.03, h: 0.014, e: 2.8, up: z > -0.2 ? UP : V(0, 0.25, 1) }));
    },

    study_stokke_tripp(P, S) {
      const x = 0.207, H = S + 0.31, zf = 0.24, zt = -0.155; // khung L: gót trước → đỉnh sau
      const zAt = (y) => lerp(zf - 0.045, zt + 0.02, y / H);
      const sh = new T.Shape(), wd = 0.074, sl = (zt - zf + 0.0) / H; // biên dạng trong mặt phẳng (z, y)
      sh.moveTo(-0.235, 0); sh.lineTo(zf - 0.012, 0); sh.quadraticCurveTo(zf + 0.004, 0.002, zf - 0.002, 0.022);
      sh.lineTo(zt + 0.004 - sl * 0.02, H - 0.02); sh.quadraticCurveTo(zt - 0.002, H, zt - 0.022, H); sh.lineTo(zt - wd * 0.72, H); sh.quadraticCurveTo(zt - wd * 1.06, H, zt - wd * 0.96, H - 0.022);
      const yJ = 0.075, xJ = zf - wd * 1.05 + sl * yJ;
      sh.lineTo(xJ - 0.012, yJ + 0.03); sh.quadraticCurveTo(xJ, yJ - 0.02, xJ - 0.05, yJ - 0.024); sh.lineTo(-0.22, 0.042); sh.quadraticCurveTo(-0.245, 0.04, -0.245, 0.02); sh.quadraticCurveTo(-0.245, 0, -0.235, 0);
      both((s) => {
        P.add('frame', move(extrude(sh, 0.027, 0.004), s * x, 0, 0, 0, -PI / 2));
        for (let i = 0; i < 11; i++) { const y = 0.14 + i * (S - 0.08) / 10, z = zAt(y); P.add('groove', rod(V(s * (x - 0.0128), y, z - 0.026), V(s * (x - 0.0128), y, z + 0.03), 0.006, 0.006, { w: 0.0022, h: 0.006, radial: 6, up: UP })); }
      });
      const plate = (y, d, z) => P.add('frame', pad((a, b) => V(a * (x - 0.018), y - 0.009, z + b * d / 2 + (b > 0 ? -0.018 * a * a * b : 0)), { n: 9, segs: 40, rings: 4, t: 0.018, puff: 0.12, swap: true }));
      plate(S, 0.25, zAt(S) + 0.075); plate(0.22, 0.27, zAt(0.22) - 0.0);
      for (const [y, h] of [[S + 0.155, 0.062], [S + 0.262, 0.066]]) P.add('frame', sweep(curve([V(-x + 0.004, y, zAt(y) - 0.012), V(-0.1, y, zAt(y) - 0.04), V(0, y, zAt(y) - 0.048), V(0.1, y, zAt(y) - 0.04), V(x - 0.004, y, zAt(y) - 0.012)], 18), { w: 0.014, h, e: 4.5, up: V(0, 1, -0.45), radial: 12 }));
      P.add('steel', rod(V(-x, S - 0.045, zAt(S - 0.045)), V(x, S - 0.045, zAt(S - 0.045)), 0.009), rod(V(-x, 0.165, zAt(0.165)), V(x, 0.165, zAt(0.165)), 0.009));
      P.add('frame', rod(V(-x, 0.032, -0.19), V(x, 0.032, -0.19), 0.02, 0.02, { h: 0.045, e: 4, up: UP }));
    },

    study_bentwood_swivel(P, S) {
      starBase(P, S, { R: 0.252, w: 0.04 });
      P.add('base', block(0, S - 0.085, 0, 0.17, 0.028, 0.17));
      // vỏ ôm nửa lưng: quấn quanh trụ, mép trên hạ dần thành tay vịn thấp
      const wrap = (off) => (a, b) => {
        const f = a * 1.92, k = smooth(1.12 - abs(a) * 1.05), top = S + lerp(0.165, 0.348, k), bot = S - 0.045 + 0.05 * pow(abs(a), 3), y = lerp(top, bot, (b + 1) / 2);
        const r = 0.262 - off - 0.03 * pow((b + 1) / 2, 2), w = 0.03 * (1 - b) / 2;
        return V(sin(f) * r, y, 0.005 - cos(f) * (r + w * k));
      };
      P.add('wood', pad(wrap(0), { n: 5, segs: 72, rings: 12, t: 0.012, swap: true }));
      P.add('seat', pad((a, b) => wrap(0.021)(a * 0.95, b * 0.93 - 0.01), { n: 5, segs: 64, rings: 11, t: 0.032, puff: 0.62 }));
      P.add('wood', pad((a, b) => V(a * 0.232, S - 0.062, 0.022 + b * 0.225), { n: 2.7, segs: 40, rings: 3, t: 0.014 }));
      P.add('seat', pad((a, b) => V(a * 0.2, S - 0.03 + 0.004 * (1 - a * a), 0.036 + b * 0.203), { n: 2.8, segs: 44, rings: 9, t: 0.06, puff: 0.45 }));
    },

    bar_hay_aas32(P, S) {
      const D = profile([[0.19, S - 0.028, 0.165, 0], [0.165, S - 0.003, 0.2, 0.008], [0.08, S - 0.003, 0.224, 0.03], [-0.01, S - 0.014, 0.232, 0.062], [-0.09, S - 0.008, 0.233, 0.09], [-0.146, S + 0.028, 0.228, 0.098], [-0.172, S + 0.078, 0.216, 0.085], [-0.186, S + 0.118, 0.198, 0.055]], 2.6);
      P.add('shell', pad(D, { n: 3.4, segs: 56, rings: 13, t: 0.008 }));
      const top = (a, b) => V(a * 0.118, S - 0.042, b * 0.098 - 0.004), foot = (a, b) => V(a * 0.236, 0, b * 0.196);
      corners((a, b) => P.add('wood', rod(foot(a, b), top(a, b), 0.02, 0.032, { e: 5, radial: 12, up: V(0, 0, 1), cap: 0.2 })));
      P.add('steel', block(0, S - 0.04, -0.004, 0.25, 0.022, 0.21));
      legsRing(P, 'steel', S - 0.3, top, foot, (p, q) => rod(p, q, 0.013, 0.013, { h: 0.018, e: 4, up: UP, radial: 8 }));
    },

    bar_tolix_marais(P, S) {
      const tw = 0.147, bw = 0.202, half = (y) => lerp(bw, tw, y / (S - 0.012));
      // mặt ngồi dập: vuông bo góc, lỗ cầm bầu dục
      const sq = roundRect(0.31, 0.31, 0.052), hole = new T.Path(); hole.absellipse(0, 0, 0.045, 0.017, 0, 2 * PI, true); sq.holes.push(hole);
      P.add('steel', move(extrude(sq, 0.008, 0.0035, { cs: 10, bs: 3, crease: 22 }), 0, S - 0.004, 0, -PI / 2));
      P.add('steel', rim((a, b) => V(a * 0.149, S - 0.014, b * 0.149), { n: 6, segs: 48, w: 0.012, h: 0.022, e: 3 }));
      P.add('steel', move(sweep([...Array(24)].map((_, i) => V(cos(i / 24 * 2 * PI) * 0.047, 0, sin(i / 24 * 2 * PI) * 0.019)), { closed: true, up: UP, w: 0.005, h: 0.007, radial: 8 }), 0, S - 0.003, 0));
      corners((a, b) => { // chân thép tấm gấp chữ L thuôn dần
        const t0 = V(a * tw, S - 0.018, b * tw), f0 = V(a * bw, 0.012, b * bw), th = 0.0035;
        const up = V(0, 0, -b), T1 = t0.clone().sub(f0).normalize(), sd = T1.clone().cross(up.clone().addScaledVector(T1, -up.dot(T1)).normalize()), m = sd.x * -a > 0 ? 1 : -1;
        P.add('steel', sweep([f0, f0.clone().lerp(t0, 0.5), t0], { w: 1, up, sec: (t) => { const L = lerp(0.034, 0.078, t * t * 0.7 + t * 0.3); const q = [[0, 0], [L, 0], [L, th], [th * 2.2, th], [th, th * 2.2], [th, L], [0, L]]; return q.map(([x, y]) => [x * m, y]); } }));
        P.add('foot', block(a * (bw - 0.012), 0.009, b * (bw - 0.012), 0.036, 0.018, 0.036, { segs: 16, n: 5 }));
      });
      const tilt = Math.atan((bw - tw) / S), y1 = S - 0.02, hh = 0.105;
      for (let i = 0; i < 4; i++) { // diềm thép vát vòm giữa hai chân
        const w1 = tw - 0.004, w2 = half(y1 - hh) - 0.004, s = new T.Shape();
        s.moveTo(-w1, 0); s.lineTo(w1, 0); s.lineTo(w2, -hh); s.lineTo(w2 - 0.055, -hh); s.quadraticCurveTo(w2 - 0.085, -0.042, 0, -0.04); s.quadraticCurveTo(-w2 + 0.085, -0.042, -w2 + 0.055, -hh); s.lineTo(-w2, -hh); s.closePath();
        const g = move(extrude(s, 0.003, 0.0008, { bs: 1, cs: 10 }), 0, y1, tw - 0.0035, -tilt);
        P.add('steel', move(g, 0, 0, 0, 0, i * PI / 2));
        const y = S * 0.3 + (i % 2) * 0.026, k = half(y) - 0.0055, r = rod(V(-k, y, k), V(k, y, k), 0.006, 0.006, { h: 0.024, e: 4, up: UP, radial: 8, w: 0.006 });
        P.add('steel', move(r, 0, 0, 0, 0, i * PI / 2));
      }
    },

    bar_bertoia_wire(P, S) {
      const D = profile([[0.245, S - 0.062, 0.19, 0.0], [0.2, S - 0.036, 0.226, 0.016], [0.1, S - 0.036, 0.248, 0.04], [-0.01, S - 0.044, 0.254, 0.07], [-0.105, S - 0.03, 0.252, 0.095], [-0.172, S + 0.032, 0.242, 0.105], [-0.21, S + 0.13, 0.218, 0.09], [-0.238, S + 0.21, 0.184, 0.062], [-0.258, S + 0.285, 0.14, 0.026]], 2.2);
      const n = 3.2, lim = (a) => pow(1 - pow(abs(a), n), 1 / n), wire = (f, k) => sweep([...Array(k + 1)].map((_, i) => f(i / k * 2 - 1)), { w: 0.0045, radial: 5, cap: 0 });
      for (let i = -8; i <= 8; i++) { const a = i / 8.7; P.add('wire', wire((t) => D(a, t * lim(a)), 20)); }
      for (let i = -12; i <= 12; i++) { const b = i / 12.8; P.add('wire', wire((t) => D(t * lim(b), b), 14)); }
      P.add('wire', rim(D, { n, segs: 64, w: 0.009, radial: 7 }));
      P.add('seat', pad((a, b) => V(a * 0.19, S - 0.014 + 0.012 * a * a, 0.055 + b * 0.172), { n: 3, segs: 40, rings: 8, t: 0.03, puff: 0.5 }));
      const d = 0.013, y = S - 0.075;
      const ft = V(0.115, y, 0.115), fb = V(0.225, d / 2, 0.235), rb = V(0.225, d / 2, -0.225), rt = V(0.115, y, -0.105), mx = (p, s) => V(s * p.x, p.y, p.z);
      both((s) => {
        P.add('wire', sweep(bent([ft, fb, rb, rt].map((p) => mx(p, s)), 0.03, 5), { w: d, radial: 10 }));
        P.add('wire', rod(mx(ft, s), mx(rt, s), d), cyl(V(s * 0.115, S - 0.054, 0.07), 0.009, 0.009, 0.034, 10), cyl(V(s * 0.115, S - 0.05, -0.06), 0.009, 0.009, 0.044, 10));
      });
      for (const q of [ft, rt]) P.add('wire', rod(mx(q, -1), q, d));
      const f = atY(ft, fb, S - 0.4), r = atY(rt, rb, S - 0.4);
      P.add('wire', rod(mx(f, -1), f, d), rod(mx(r, -1), r, 0.01));
    },

    bar_bombo_swivel(P, S) {
      P.add('metal', lathe([[0, 0], [0.18, 0], [0.183, 0.004], [0.178, 0.01], [0.12, 0.018], [0.05, 0.026], [0.036, 0.034], [0.034, 0.05], [0, 0.05]], 48));
      P.add('metal', lathe([[0, 0.04], [0.027, 0.04], [0.027, S - 0.27], [0.024, S - 0.265], [0, S - 0.265]], 24), lathe([[0, S - 0.28], [0.0175, S - 0.28], [0.0175, S - 0.05], [0, S - 0.05]], 18));
      P.add('metal', lathe([[0, S - 0.075], [0.03, S - 0.075], [0.075, S - 0.052], [0.085, S - 0.04], [0, S - 0.04]], 24));
      // gác chân bán nguyệt liền trục
      const y = S - 0.36, arc = [...Array(19)].map((_, i) => { const f = PI * (i / 18); return V(cos(f) * 0.135, y, 0.035 + sin(f) * 0.13); });
      P.add('metal', sweep(curve([V(0.02, y, 0), V(0.085, y, 0.0), ...arc.filter((_, i) => i % 3 === 0), V(-0.085, y, 0.0), V(-0.02, y, 0)], 40), { w: 0.017, radial: 10 }), lathe([[0, y - 0.022], [0.031, y - 0.022], [0.031, y + 0.022], [0, y + 0.022]], 20));
      P.add('metal', sweep(curve([V(0.01, S - 0.062, 0), V(0.12, S - 0.066, 0.01), V(0.185, S - 0.078, 0.018)], 8), { w: 0.008, radial: 8 }));
      const D = profile([[0.176, S - 0.02, 0.165, 0.0], [0.155, S + 0.0, 0.192, 0.004], [0.08, S - 0.006, 0.212, 0.022], [0.0, S - 0.022, 0.219, 0.048], [-0.075, S - 0.018, 0.221, 0.068], [-0.13, S + 0.028, 0.221, 0.08], [-0.158, S + 0.1, 0.212, 0.075], [-0.176, S + 0.2, 0.165, 0.04]], 2.5);
      P.add('shell', pad(D, { n: 3, segs: 56, rings: 14, t: 0.011 }));
    },

    bar_bentwood_luxury(P, S) {
      const top = (a, b) => V(a * 0.115, S - 0.075, b * 0.11), foot = (a, b) => V(a * 0.215, 0, b * 0.215), yr = S - 0.38;
      corners((a, b) => P.add('wood', rod(foot(a, b), top(a, b), 0.02, 0.034, { radial: 14, cap: 0.3 })));
      const q = atY(top(1, 1), foot(1, 1), yr), R = Math.hypot(q.x, q.z) - 0.006;
      P.add('metal', sweep([...Array(48)].map((_, i) => V(cos(i / 24 * PI) * R, yr, sin(i / 24 * PI) * R)), { closed: true, up: UP, w: 0.013, radial: 10 }));
      P.add('wood', block(0, S - 0.085, 0, 0.27, 0.03, 0.26, { n: 4 }));
      P.add('metal', cyl(V(0, S - 0.064, 0), 0.08, 0.08, 0.016, 28));
      const seat = (dy, k) => profile([[0.225 * k, S - 0.045 + dy, 0.205 * k, 0.0], [0.15 * k, S - 0.028 + dy, 0.232 * k, 0.016], [0.03, S - 0.034 + dy, 0.24 * k, 0.036], [-0.09 * k, S - 0.03 + dy, 0.232 * k, 0.046], [-0.18 * k, S - 0.0 + dy, 0.2 * k, 0.036]]);
      P.add('wood', pad(seat(-0.014, 1), { n: 3.6, segs: 48, rings: 8, t: 0.011 }));
      P.add('seat', pad(seat(0.012, 0.93), { n: 3.6, segs: 44, rings: 9, t: 0.044, puff: 0.6 }));
      const back = (dz, k) => profile([[-0.2 + dz, S + 0.075 + (1 - k) * 0.11, 0.205 * k, 0.07], [-0.206 + dz, S + 0.14, 0.24 * k, 0.092], [-0.222 + dz, S + 0.215, 0.248 * k, 0.092], [-0.242 + dz, S + 0.298 - (1 - k) * 0.11, 0.215 * k, 0.064]], 2.1);
      P.add('wood', pad(back(0, 1), { n: 3.4, segs: 52, rings: 9, t: 0.011, swap: true }));
      P.add('seat', pad(back(0.021, 0.93), { n: 3.4, segs: 48, rings: 9, t: 0.036, puff: 0.6 }));
      both((s) => P.add('metal', sweep(curve([V(s * 0.055, S - 0.068, -0.06), V(s * 0.06, S - 0.058, -0.2), V(s * 0.06, S + 0.03, -0.226), V(s * 0.06, S + 0.165, -0.222)], 14), { w: 0.026, h: 0.007, e: 4, up: V(0, 1, 1) })));
    },

    bar_japandi_woven(P, S) {
      const ft = (s) => V(s * 0.2, S + 0.008, 0.182), ff = (s) => V(s * 0.222, 0, 0.215), rf = (s) => V(s * 0.215, 0, -0.215), rm = (s) => V(s * 0.196, S - 0.02, -0.168);
      both((s) => {
        P.add('wood', sweep([ff(s), ff(s).lerp(ft(s), 0.55), ft(s)], { w: (t) => 0.022 + 0.014 * smooth(t * 1.4), radial: 14, cap: 0.5 }));
        P.add('wood', sweep(curve([rf(s), rf(s).lerp(rm(s), 0.5), rm(s), V(s * 0.2, S + 0.185, -0.196)], 20), { w: (t) => 0.022 + 0.014 * smooth(t * 1.9) - 0.01 * smooth(t * 3 - 2), radial: 14, cap: 0.6 }));
        P.add('wood', rod(V(s * 0.2, S - 0.022, 0.18), V(s * 0.196, S - 0.022, -0.165), 0.024), rod(atY(ff(s), ft(s), S - 0.36), atY(rf(s), rm(s), S - 0.36), 0.02));
      });
      P.add('wood', rod(V(-0.2, S - 0.022, 0.18), V(0.2, S - 0.022, 0.18), 0.024), rod(V(-0.196, S - 0.022, -0.165), V(0.196, S - 0.022, -0.165), 0.024));
      // lưng vòm thấp
      P.add('wood', sweep(curve([V(-0.226, S + 0.176, -0.135), V(-0.195, S + 0.19, -0.19), V(-0.1, S + 0.2, -0.224), V(0, S + 0.203, -0.234), V(0.1, S + 0.2, -0.224), V(0.195, S + 0.19, -0.19), V(0.226, S + 0.176, -0.135)], 30), { w: (t) => 0.02 + 0.008 * sin(t * PI), h: (t) => 0.034 + 0.028 * sin(t * PI), e: 3, up: UP, radial: 14, cap: 1 }));
      const y = S - 0.42, a = atY(ff(1), ft(1), y), b = atY(rf(1), rm(1), y), m = (p) => V(-p.x, p.y, p.z);
      P.add('wood', rod(m(a), a, 0.026, 0.026, { h: 0.03, e: 4, up: UP, radial: 12 }), rod(m(b), b, 0.02));
      // nẹp đồng ốp mặt trên + mặt trước thanh gác chân, dày hơn gỗ 1 mm nên không trùng mặt
      P.add('brass', sweep([V(-a.x + 0.028, y + 0.0055, a.z + 0.0015), V(a.x - 0.028, y + 0.0055, a.z + 0.0015)], { w: 0.027, h: 0.0215, e: 5, up: UP, radial: 12, cap: 0.2 }));
      P.add('cord', pad((p, q) => V(p * lerp(0.193, 0.198, (q + 1) / 2), S - 0.02 - 0.012 * (1 - p * p) * (1 - q * q), 0.0075 + q * 0.1735), { n: 12, segs: 48, rings: 6, t: 0.04, puff: 0.12, unit: true }));
    },
  };

  // ───────────────────────────── 6. Catalog ─────────────────────────────
  const OAK = '#C8AE86', WALNUT = '#4A3222', EBONY = '#1D1F22', CORD = '#D6C29F', BLACK = '#1D2024';
  const CHAMPAGNE = '#DDD5C7', COGNAC = '#8A4A28', INK = '#1C1E21', BOUCLE = '#E0DDD5', SLATE = '#56646B', MILK = '#E6E4DF', ABS = '#222428';
  const CHROME = ['chrome', '#D6DCE0'], STEEL = ['steel', BLACK], CAST = ['plastic', ABS];
  /** preset: id, tên hiển thị, slot → [loại vật liệu, màu]; swatch lấy từ 2 slot đầu. */
  const pr = (id, name, mats, extra) => Object.assign({ id, name, mats, swatch: [...new Set(Object.values(mats).slice(0, 2).map((m) => m[1]))] }, extra);
  const office = (frame, seat, extra) => Object.assign({}, seat, { frame, arm: ['rubber', '#26282B'], base: frame, caster: CAST, column: STEEL }, extra);
  const D = (id, name, group, w, d, h, seatHeight, range, presets) => ({ id, name, group, size: { width: w, depth: d, height: h }, seatHeight, seatRange: range, presets });
  const wc = (id, n, c, cord = CORD) => pr(id, n, { frame: ['wood', c], cord: ['cord', cord] });
  const din = [0.42, 0.5], off = [0.42, 0.54], bar = [0.6, 0.8];

  const CATALOG = [
    D('dining_wishbone_ch24', 'Wishbone CH24', 'dining', 0.55, 0.51, 0.76, 0.45, din, [wc('oak', 'Sồi sáng, dây be', OAK), wc('walnut', 'Óc chó, dây be', WALNUT), wc('black', 'Đen mờ, dây be', EBONY)]),
    D('dining_thonet_14', 'Thonet No. 14', 'dining', 0.41, 0.48, 0.84, 0.46, din, [['mahogany', 'Nâu cánh gián', '#633520'], ['black', 'Đen', '#222222'], ['oak', 'Sồi mộc', OAK]].map(([i, n, c]) => pr(i, n, { frame: ['wood', c], cane: ['cane', CORD] }))),
    D('dining_cesca_b32', 'Cesca B32', 'dining', 0.46, 0.52, 0.82, 0.46, din, [pr('honey', 'Chrome, viền sồi mật ong', { frame: ['wood', '#BD915A'], tube: CHROME, cane: ['cane', CORD] }), pr('black', 'Chrome, viền đen', { frame: ['wood', EBONY], tube: CHROME, cane: ['cane', CORD] })]),
    D('dining_eames_dsw', 'Eames DSW', 'dining', 0.46, 0.52, 0.81, 0.45, din, [['white', 'Trắng sữa', MILK], ['olive', 'Olive', '#5A634A'], ['black', 'Đen', ABS]].map(([i, n, c]) => pr(i, n + ', chân gỗ sáng', { shell: ['plastic', c], wood: ['wood', OAK], steel: STEEL }))),
    D('dining_grace_luxury', 'Grace / Kennedy Modern Luxury', 'dining', 0.56, 0.53, 0.77, 0.46, din, [pr('champagne', 'Da kem Champagne, chân óc chó', { seat: ['leather', CHAMPAGNE], wood: ['wood', WALNUT] }), pr('cognac', 'Da Cognac, chân óc chó', { seat: ['leather', COGNAC], wood: ['wood', WALNUT] }), pr('boucle', 'Vải Bouclé kem, chân óc chó', { seat: ['boucle', BOUCLE], wood: ['wood', WALNUT] })]),
    D('dining_tulip', 'Tulip Dining Chair', 'dining', 0.49, 0.53, 0.81, 0.47, din, [['burgundy', 'đệm đỏ Burgundy', '#6E222B'], ['grey', 'đệm xám', SLATE], ['navy', 'đệm xanh navy', '#263447']].map(([i, n, c]) => pr(i, 'Trắng bóng, ' + n, { shell: ['gloss', '#F0F0EE'], seat: ['linen', c] }))),
    D('dining_hiroshima', 'Hiroshima Armchair', 'dining', 0.56, 0.53, 0.76, 0.45, din, [pr('white_oak', 'Sồi trắng mờ', { frame: ['wood', '#D4BE9E'] }), pr('walnut', 'Óc chó trầm', { frame: ['wood', WALNUT] }), pr('white_oak_linen', 'Sồi trắng mờ, đệm vải lanh', { frame: ['wood', '#D4BE9E'], seat: ['linen', BOUCLE] }, { cushion: true }), pr('walnut_linen', 'Óc chó trầm, đệm vải lanh', { frame: ['wood', WALNUT], seat: ['linen', BOUCLE] }, { cushion: true })]),

    D('office_aeron', 'Herman Miller Aeron', 'office', 0.66, 0.62, 1.02, 0.46, off, [['graphite', 'Graphite', '#2C2F33', '#2C2F33'], ['mineral', 'Xám khoáng Mineral', '#9EA4AA', '#8B9197'], ['onyx', 'Onyx', '#151618', '#151618']].map(([i, n, c, f]) => pr(i, n, office(['plastic', f], { mesh: ['mesh', c] })))),
    D('office_leap_v2', 'Steelcase Leap V2', 'office', 0.64, 0.60, 1.00, 0.46, off, [['charcoal', 'Vải đen than', '#26292E'], ['blue', 'Vải xanh dương đậm', '#253D5B'], ['grey', 'Vải xám ghi', SLATE]].map(([i, n, c]) => pr(i, n, office(CAST, { seat: ['linen', c] })))),
    D('office_sayl', 'Herman Miller Sayl', 'office', 0.62, 0.58, 0.96, 0.46, off, [['pearl', 'Trắng ngọc trai, đệm xám', MILK, SLATE, MILK], ['coral', 'Đỏ san hô', '#B84B3E', '#B84B3E', ABS], ['black', 'Đen mờ', ABS, '#26292E', ABS]].map(([i, n, c, s, f]) => pr(i, n, office(['plastic', f], { net: ['net', c], seat: ['linen', s], sail: ['plastic', c] })))),
    D('office_diffrient_world', 'Humanscale Diffrient World', 'office', 0.62, 0.58, 0.98, 0.45, off, [pr('black', 'Đen toàn phần', office(['plastic', '#1F2123'], { mesh: ['mesh', '#1F2123'] })), pr('white', 'Khung trắng, lưới xám bạc', office(['plastic', MILK], { mesh: ['mesh', '#A9AEB3'] }, { arm: ['rubber', '#8E9398'] }))]),
    D('office_eames_ea117', 'Eames Aluminum Group EA 117', 'office', 0.58, 0.56, 0.88, 0.47, off, [['black', 'Da đen', INK], ['cognac', 'Da Cognac', COGNAC], ['cream', 'Da kem', CHAMPAGNE]].map(([i, n, c]) => pr(i, n + ', chrome', { seat: ['leather', c], base: CHROME, caster: CAST, column: STEEL }))),
    D('study_stokke_tripp', 'Stokke Tripp Trapp', 'office', 0.46, 0.49, 0.79, 0.48, [0.42, 0.54], [pr('oak', 'Sồi tự nhiên', { frame: ['wood', OAK], groove: ['lacquer', '#6E5A3E'], steel: STEEL }), pr('white', 'Trắng mờ', { frame: ['lacquer', '#EAEBE8'], groove: ['lacquer', '#9C9D9A'], steel: STEEL }), pr('pastel', 'Xanh pastel', { frame: ['lacquer', '#7E9A91'], groove: ['lacquer', '#4B5F59'], steel: STEEL })].map((p) => (p.swatch.length = 1, p))),
    D('study_bentwood_swivel', 'Bentwood Study Swivel', 'office', 0.55, 0.55, 0.82, 0.47, off, [pr('walnut', 'Veneer óc chó, da đen', { wood: ['wood', WALNUT], seat: ['leather', INK], base: STEEL, caster: CAST, column: STEEL }), pr('oak', 'Sồi sáng, vải Bouclé kem', { wood: ['wood', OAK], seat: ['boucle', BOUCLE], base: STEEL, caster: CAST, column: STEEL })]),

    D('bar_hay_aas32', 'HAY About A Stool AAS 32', 'bar', 0.50, 0.43, 0.76, 0.65, bar, [['terracotta', 'Đất nung', '#A6523A'], ['white', 'Trắng', MILK], ['black', 'Đen', ABS]].map(([i, n, c]) => pr(i, n + ', chân sồi', { shell: ['plastic', c], wood: ['wood', OAK], steel: STEEL }))),
    D('bar_tolix_marais', 'Tolix Marais H-Stool', 'bar', 0.42, 0.42, 0.65, 0.65, bar, [pr('black', 'Thép đen nhám', { steel: STEEL, foot: ['rubber', ABS] }), pr('brushed', 'Thép xước', { steel: ['rawsteel', '#787E85'], foot: ['rubber', ABS] }), pr('brick', 'Đỏ gạch', { steel: ['steel', '#A84230'], foot: ['rubber', ABS] })].map((p) => (p.swatch.length = 1, p))),
    D('bar_bertoia_wire', 'Bertoia Bar Stool', 'bar', 0.54, 0.52, 0.96, 0.68, bar, [pr('chrome', 'Chrome, đệm đen', { wire: CHROME, seat: ['leather', INK] }), pr('brass', 'Vàng đồng PVD, đệm đen', { wire: ['brass', '#B59454'], seat: ['leather', INK] }), pr('black', 'Đen mờ, đệm kem', { wire: STEEL, seat: ['leather', CHAMPAGNE] })]),
    D('bar_bombo_swivel', 'Bombo Stool', 'bar', 0.44, 0.37, 0.85, 0.65, bar, [['white', 'Trắng bóng', ['gloss', '#F0F0EE']], ['silver', 'Bạc ánh kim', ['metallic', '#C2C8CC']], ['red', 'Đỏ', ['gloss', '#B82929']]].map(([i, n, m]) => pr(i, n + ', chrome', { shell: m, metal: CHROME }))),
    D('bar_bentwood_luxury', 'Mid-Century Bentwood Swivel Bar', 'bar', 0.52, 0.50, 0.95, 0.65, bar, [pr('cognac', 'Óc chó, da Cognac', { wood: ['wood', WALNUT], seat: ['leather', COGNAC], metal: STEEL }), pr('cream', 'Óc chó, da kem', { wood: ['wood', WALNUT], seat: ['leather', CHAMPAGNE], metal: STEEL })]),
    D('bar_japandi_woven', 'Japandi Solid Wood & Woven Bar', 'bar', 0.48, 0.46, 0.88, 0.65, bar, [['oak', 'Sồi vàng ấm, dây be', OAK], ['carbon', 'Đen carbon, dây be', EBONY]].map(([i, n, c]) => pr(i, n, { wood: ['wood', c], cord: ['cord', CORD], brass: ['brass', '#B59454'] }))),
  ];
  const byId = new Map(CATALOG.map((c) => [c.id, c]));
  /** Metadata công khai: chỉ dữ liệu, không lộ cấu hình vật liệu nội bộ. */
  const CHAIR_CATALOG = CATALOG.map((c) => ({ id: c.id, name: c.name, group: c.group, size: Object.assign({}, c.size), seatHeight: c.seatHeight, seatRange: c.seatRange.slice(), presets: c.presets.map((p) => ({ id: p.id, name: p.name, swatch: p.swatch.slice() })) }));

  // ───────────────────────────── 7. API ─────────────────────────────
  const geoCache = new Map();
  /**
   * @param {string} id  id trong CHAIR_CATALOG
   * @param {{colorPreset?: string|number, seatHeight?: number, x?: number, y?: number, z?: number, rotY?: number}} [options]
   *        colorPreset: id hoặc số thứ tự preset · seatHeight (m) được giới hạn trong seatRange · rotY: radian
   * @returns {THREE.Group} userData.collider = { width, depth, height } theo hệ trục riêng của ghế (chưa xoay)
   */
  function createChair(id, options) {
    const o = options || {}, c = byId.get(id);
    if (!c) throw new Error('ChairsLibrary: không có mẫu ghế "' + id + '". Các id hợp lệ: ' + CATALOG.map((k) => k.id).join(', '));
    let p = c.presets[0];
    if (o.colorPreset !== undefined && o.colorPreset !== null) {
      const f = typeof o.colorPreset === 'number' ? c.presets[o.colorPreset] : c.presets.find((q) => q.id === o.colorPreset || q.name === o.colorPreset);
      if (f) p = f; else console.warn('ChairsLibrary: "' + id + '" không có preset "' + o.colorPreset + '", dùng "' + p.id + '". Có: ' + c.presets.map((q) => q.id).join(', '));
    }
    let S = c.seatHeight;
    if (o.seatHeight !== undefined && isFinite(o.seatHeight)) {
      S = Math.round(clamp(+o.seatHeight, c.seatRange[0], c.seatRange[1]) * 1000) / 1000;
      if (abs(S - o.seatHeight) > 0.0011) console.warn('ChairsLibrary: seatHeight ' + o.seatHeight + ' ngoài khoảng ' + c.seatRange.join('–') + ' m của "' + id + '", dùng ' + S);
    }
    const H = c.size.height + S - c.seatHeight, key = id + '|' + S + '|' + (p.cushion ? 1 : 0);
    let geo = geoCache.get(key);
    if (!geo) {
      const P = new Parts(id.length * 977 + id.charCodeAt(id.length - 1));
      B[id](P, S, p);
      geoCache.set(key, geo = P.merge(c.size.width, c.size.depth, H, S));
    }
    const mp = createMaterialPack(), g = new T.Group();
    g.name = 'chair:' + id;
    const box = new T.Box3();
    for (const slot in geo) {
      if (slot === '__fit') continue;
      const m = new T.Mesh(geo[slot], mp.material(...p.mats[slot]));
      m.name = slot; m.castShadow = true; m.receiveShadow = true;
      g.add(m); box.union(geo[slot].boundingBox);
    }
    const r = (v) => Math.round(v * 1e4) / 1e4;
    g.userData.collider = { width: r(box.max.x - box.min.x), depth: r(box.max.z - box.min.z), height: r(box.max.y - box.min.y) };
    g.userData.chair = { id, name: c.name, group: c.group, colorPreset: p.id, seatHeight: S };
    g.position.set(o.x || 0, o.y || 0, o.z || 0);
    g.rotation.y = o.rotY || 0;
    return g;
  }
  /** Hình chiếu bao trục (AABB) của ghế trên sàn, đã tính vị trí và góc xoay: cho hệ va chạm dạng chữ nhật. */
  function getFootprint(chair) {
    chair.updateWorldMatrix(true, false);
    const c = chair.userData.collider, b = new T.Box3(V(-c.width / 2, 0, -c.depth / 2), V(c.width / 2, c.height, c.depth / 2)).applyMatrix4(chair.matrixWorld);
    return { x1: b.min.x, z1: b.min.z, x2: b.max.x, z2: b.max.z };
  }
  /** Giải phóng toàn bộ GPU cache (khi đóng tour). */
  function dispose() {
    geoCache.forEach((g) => { for (const k in g) if (g[k].dispose) g[k].dispose(); });
    geoCache.clear(); if (pack) pack.dispose();
  }

  root.ChairsLibrary = { VERSION: '1.0.0', CHAIR_CATALOG, createChair, createMaterialPack, getFootprint, dispose, _geoCache: geoCache };
})(typeof window !== 'undefined' ? window : globalThis);
