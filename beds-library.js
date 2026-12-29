/*!
 * beds-library.js — 20 mẫu giường 3D thủ tục kèm chăn ga gối đệm cho Tour Nội Thất 3D (Three.js r128 trở lên, offline)
 *
 *   scene.add(BedsLibrary.createBed('bed_masteri_channel', { beddingPreset: 'teal_velvet', x: 1, z: 2, rotY: Math.PI / 2 }));
 *
 * Quy ước: 1 unit = 1 m.
 * GỐC (0,0,0) = CHÍNH GIỮA MÉP SAU ĐÁY ĐẦU GIƯỜNG (điểm chạm tường, trên sàn). Giường chiếm z = 0 → depth, chân giường quay về +Z.
 * userData.collider = { width, depth, height, center } theo hệ trục riêng của giường (chưa xoay); center là tâm hộp bao.
 * Hình học, texture và vật liệu được cache dùng chung: đừng dispose() trên từng giường; đóng cả tour thì gọi BedsLibrary.dispose().
 * Kim loại (đồng, nhôm) cần scene.environment để có phản xạ.
 */
(function (root) {
  'use strict';
  const T = root.THREE;
  if (!T) throw new Error('beds-library.js: cần nạp three.js trước (window.THREE).');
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
  /** Tọa độ 1 trục của hộp bo: k đoạn cho mỗi góc bo, n đoạn ở giữa. */
  function axis(L, r, n, k) {
    const a = [], i0 = L / 2 - r;
    for (let i = k; i > 0; i--) a.push(-i0 - r * Math.tan(i / k * PI / 4));
    for (let i = 0; i <= n; i++) a.push(lerp(-i0, i0, i / n));
    for (let i = 1; i <= k; i++) a.push(i0 + r * Math.tan(i / k * PI / 4));
    return a;
  }
  /**
   * Hộp bo tròn điêu khắc đỉnh, tâm tại gốc. r: bán kính bo · n: số đoạn phẳng [x,y,z] · k: số đoạn góc bo
   * f(p, m): biến dạng thêm (p: vị trí, m: vị trí gốc trước khi bo). UV theo mét, vân chạy dọc cạnh dài.
   */
  function rbox(w, h, d, r, o = {}) {
    r = min(r, w / 2.02, h / 2.02, d / 2.02);
    const k = o.k || 2, n = o.n || [1, 1, 1], L = [w, h, d], ax = L.map((l, i) => axis(l, r, n[i], k)), s = ax.map((a) => a.length - 1);
    const g = new T.BoxGeometry(w, h, d, s[0], s[1], s[2]), p = g.attributes.position, uv = g.attributes.uv, v = V(0, 0, 0), m = V(0, 0, 0), q = V(0, 0, 0);
    const cnt = [(s[2] + 1) * (s[1] + 1), (s[0] + 1) * (s[2] + 1), (s[0] + 1) * (s[1] + 1)], order = [0, 2, 1].sort((a, b) => L[b] - L[a]);
    for (let i = 0; i < p.count; i++) {
      const raw = [p.getX(i), p.getY(i), p.getZ(i)], c = raw.map((x, j) => ax[j][Math.round((x / L[j] + 0.5) * s[j])]);
      const face = i < 2 * cnt[0] ? 0 : i < 2 * (cnt[0] + cnt[1]) ? 1 : 2, two = order.filter((j) => j !== face); // two[0] = cạnh dài hơn
      uv.setXY(i, c[two[1]], c[two[0]]);
      m.fromArray(c); q.fromArray(c.map((x, j) => clamp(x, r - L[j] / 2, L[j] / 2 - r))); v.copy(m).sub(q);
      if (v.lengthSq() > 1e-12) v.setLength(r); v.add(q);
      if (o.f) o.f(v, m);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    return shade(g);
  }
  /** Hộp bo đặt theo tâm (x, y, z). */
  const box = (x, y, z, w, h, d, r = 0.006, o = {}) => move(rbox(w, h, d, r, o), x, y, z, o.rx || 0, o.ry || 0, o.rz || 0);
  /** Múi đệm phồng: hộp bo lớn, mặt trước phồng thêm. */
  const puffy = (x, y, z, w, h, d, o = {}) => box(x, y, z, w, h, d, o.r || min(w, h, d) * 0.42, Object.assign({ k: 3, n: [w > h ? 8 : 3, h > w ? 8 : 3, 1], f: (p, m) => { if (p.z > 0) p.z += (o.puff === undefined ? 0.012 : o.puff) * cos(m.x / w * PI) * cos(m.y / h * PI); } }, o));

  /** Tấm vải kín có bề dày t và mép bo tròn trên bề mặt D(u, v); us/vs là lưới tham số. */
  function slab(D, us, vs, t, uvf) {
    const nu = us.length, nv = vs.length, pos = [], uv = [], idx = [], N = [], C = [];
    const h = 1e-3;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const u = us[i], v = vs[j];
      C.push(D(u, v)); N.push(D(u + h, v).sub(D(u - h, v)).cross(D(u, v + h).sub(D(u, v - h))).normalize());
    }
    const put = (p, i, j) => { const q = uvf ? uvf(us[i], vs[j]) : [us[i], vs[j]]; pos.push(p.x, p.y, p.z); uv.push(q[0], q[1]); };
    for (const s of [1, -1]) for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) put(C[j * nu + i].clone().addScaledVector(N[j * nu + i], s * t / 2), i, j);
    const o2 = nu * nv;
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
      const a = j * nu + i, b = a + 1, c = a + nu, d = c + 1;
      idx.push(a, b, c, b, d, c, o2 + a, o2 + c, o2 + b, o2 + b, o2 + c, o2 + d);
    }
    const loop = [];
    for (let i = 0; i < nu - 1; i++) loop.push([i, 0, 0, 1]); for (let j = 0; j < nv - 1; j++) loop.push([nu - 1, j, -1, 0]);
    for (let i = nu - 1; i > 0; i--) loop.push([i, nv - 1, 0, -1]); for (let j = nv - 1; j > 0; j--) loop.push([0, j, 1, 0]);
    const base = pos.length / 3, A = [90, 40, 0, -40, -90];
    loop.push(loop[0]);
    for (const [i, j, di, dj] of loop) {
      const e = j * nu + i, p = C[e], n = N[e], out = p.clone().sub(C[(j + dj) * nu + i + di]); out.addScaledVector(n, -out.dot(n)).normalize();
      for (const a of A) put(p.clone().addScaledVector(n, t / 2 * sin(a * PI / 180)).addScaledVector(out, t / 2 * cos(a * PI / 180)), i, j);
    }
    for (let q = 0; q < loop.length - 1; q++) for (let a = 0; a < 4; a++) { const x = base + q * 5 + a, y = x + 5; idx.push(x, x + 1, y, y, x + 1, y + 1); }
    return shade(orient(makeGeo(pos, uv, idx)));
  }
  const steps = (a, b, n) => [...Array(n + 1)].map((_, i) => lerp(a, b, i / n));

  // ───────────────────────────── 3. Chăn ga gối đệm ─────────────────────────────
  const crown = (x, z, w, l) => 0.016 * max(0, cos(x / w * PI)) * max(0, cos(z / l * PI));

  /** Đệm lò xo: mặt trên phồng 16 mm ở tâm, bo mềm 4 cạnh 4 góc, 2 đường gân may. */
  function mattress(P, b) {
    const { w, l, h, x0, z0, yM } = b, zc = z0 + l / 2, r = 0.045;
    P.add(b.s + 'sheet', box(x0, yM + h / 2, zc, w, h, l, r, { k: 3, n: [20, 2, 22], f: (p, m) => { if (p.y > 0) p.y += crown(m.x, m.z, w, l) * p.y / (h / 2); } }));
    for (const [y, k] of [[h - 0.021, 0.0125], [0.021, 0.0125]]) {
      const pts = [], a = w / 2 - r, c = l / 2 - r, R = r - k + 0.003;
      for (const [sx, sz, f0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 4; i++) { const f = (f0 + i / 4) * PI / 2; pts.push(V(x0 + sx * a + cos(f) * R, yM + y, zc + sz * c + sin(f) * R)); }
      P.add(b.s + 'pillow', sweep(pts, { closed: true, up: UP, w: 0.012, radial: 6 }));
    }
  }

  /**
   * Bề mặt vải phủ giường. (a, c): tọa độ trải phẳng của tấm vải, a = ngang từ tâm, c = dọc từ mép đầu chăn về chân giường.
   * Vượt mép đệm thì uốn cong rồi rủ xuống; góc chân giường xoay đều quanh góc nên không xé, không chồng.
   */
  function drape(b, o) {
    const R = 0.055, cl = b.cl, hw = b.w / 2 + cl - R, z1 = b.z0 + o.head, foot = b.l - o.head + cl - R, yT = b.yM + b.h, s = b.seed || 0, amp = o.amp === undefined ? 1 : o.amp;
    const base = (a, c) => {
      const dx = max(0, abs(a) - hw), dz = max(0, c - foot), d = max(dx, dz), sg = a < 0 ? -1 : 1;
      const f = d === 0 ? 0 : dz <= dx ? PI / 4 * dz / dx : PI / 2 - PI / 4 * dx / dz;
      const bx = clamp(a, -hw, hw), bz = min(c, foot), t = min(d / R, PI / 2), hang = max(0, d - R * PI / 2);
      let out = R * sin(t), down = R * (1 - cos(t)) + hang;
      const px = bx + sg * cos(f) * out, pz = bz + sin(f) * out, k = smooth(hang / 0.1);
      out += amp * k * (0.0035 + 0.0045 * sin(11 * (pz + px) + s) + 0.003 * sin(23 * (pz - px) + 1.7 * s)); // nếp rủ
      // nếp gợn hữu cơ: 3 sóng tần số thấp + vài nếp gấp sắc hơn
      const e = smooth(min(hw - abs(bx), foot - bz + 0.02) / 0.22), crease = (q) => pow(1 - abs(sin(q)), 5);
      const n = 0.0055 * sin(5.1 * bx + 2.3 * bz + s) + 0.0045 * sin(3.7 * bz - 4.4 * bx + 2.1 * s) + 0.003 * cos(9.2 * bx + 7.1 * bz + s)
        + 0.007 * crease(2.6 * bz + 1.5 * bx + 0.5 * sin(3 * bx + s) + s) * smooth(abs(bx) / hw) + 0.005 * crease(3.4 * bx - 1.7 * bz + 0.6 * sin(4 * bz) + 2 * s);
      return V(b.x0 + bx + sg * cos(f) * out, yT + crown(bx, z1 + bz - b.z0 - b.l / 2, b.w, b.l) + o.lift + amp * (e * 0.012 + n * (0.45 + 0.55 * e)) - down, z1 + bz + sin(f) * out);
    };
    const at = (a, c, off) => {
      if (!off) return base(a, c);
      const h = 0.004; return base(a, c).addScaledVector(base(a, c + h).sub(base(a, c - h)).cross(base(a + h, c).sub(base(a - h, c))).normalize(), off);
    };
    return { at, hw, foot, arc: R * PI / 2 + max(0, o.drop - R) };
  }
  const across = (d, A, n = 20) => [...steps(-A, -d.hw, 7), ...steps(-d.hw, d.hw, n).slice(1, -1), ...steps(d.hw, A, 7)];

  /** Gối phồng tâm, mép mỏng, 4 góc nhọn hơi vểnh. Nằm trong mặt phẳng XZ. */
  function pillow(w, h, t, seed) {
    const g = new T.BoxGeometry(w, 1, h, 22, 2, 16), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / (w / 2), v = p.getZ(i) / (h / 2), s = p.getY(i) * 2;
      const body = pow(max(0, cos(u * PI / 2) * cos(v * PI / 2)), 0.42), edge = 1 - body;
      const fold = 0.006 * sin(9 * u + 4 * v + seed) * edge + 0.005 * sin(7 * v - 5 * u + 2 * seed) * body + 0.004 * pow(abs(sin(6 * u * v + seed)), 3);
      const x = w / 2 * u * (1 - 0.075 * (1 - v * v) * u * u), z = h / 2 * v * (1 - 0.085 * (1 - u * u) * v * v);
      p.setXYZ(i, x, s * (0.004 + body * (t / 2 + fold)) + 0.014 * pow(u * v, 4), z); uv.setXY(i, x, z);
    }
    return shade(g);
  }
  /** Dựng gối tựa về phía -Z, nghiêng `lean` độ so với phương đứng; đáy gối tại y. */
  function stand(g, h, t, x, y, z, lean, yaw = 0, roll = 0) {
    const r = lean * PI / 180;
    move(g, 0, 0, 0, 0, roll * PI / 180, 0); move(g, 0, 0, 0, PI / 2 - r);
    return move(g, x, y + h / 2 * cos(r) + t * 0.12, z, 0, yaw * PI / 180, 0);
  }

  /**
   * Bộ chăn ga gối hoàn chỉnh.
   * b: { w, l, z0, yM: đáy đệm, x0, h: dày đệm, drop: độ rủ, cl: khe hở hông, s: tiền tố slot, throw: khăn vắt chéo, topY: trần cho gối }
   */
  function bedding(P, opt) {
    const b = Object.assign({ x0: 0, h: 0.24, drop: 0.19, cl: 0.02, s: '', topY: 9, seed: 1 }, opt), { w, l, x0, z0, s } = b, yT = b.yM + b.h;
    mattress(P, b);
    const head = l * 0.3, D = drape(b, { head, drop: b.drop, lift: 0.032 }), A = D.hw + D.arc;
    const vs = [...steps(0, D.foot, 24), ...steps(D.foot, D.foot + D.arc, 7).slice(1)];
    P.add(s + 'duvet', slab((a, c) => D.at(a, c, -0.013), across(D, A, 22), vs, 0.026));
    // dải gấp lật dày 45 mm, lộ mặt trong; mép gấp hơi lượn như trải tay
    const wave = (a) => 0.012 * sin(3.1 * a + b.seed) + 0.006 * sin(8 * a);
    P.add(s + 'fold', slab((a, c) => D.at(a, c < 0.1 ? c : c + wave(a) * smooth((c - 0.1) / 0.15), 0.0235), across(D, A - 0.012, 18), [-0.012, 0.02, 0.07, 0.13, 0.19, 0.25, 0.3], 0.043));
    // khăn phủ chân giường
    if (b.throw) {
      const wd = 0.52, A1 = -D.hw * 0.42, A2 = A - 0.012;
      P.add(s + 'runner', slab((u, v) => { const a = lerp(A1, A2, u); return D.at(a, D.foot + D.arc - 0.03 - 0.5 * (a - A1) / (A2 - A1) - (1 - v) * wd + 0.014 * sin(9 * u + 3 * v), 0.0095); }, steps(0, 1, 30), steps(0, 1, 16), 0.015, (u, v) => [v * wd, u * (A2 - A1)]));
    } else {
      const c1 = D.foot - 0.06, c0 = c1 - min(0.46, l * 0.23);
      P.add(s + 'runner', slab((a, c) => D.at(a, c + 0.006 * sin(5 * a + c * 9), 0.0095), across(D, A - 0.014, 20), steps(c0, c1, 9), 0.015, (a, c) => [c, a]));
    }
    // gối: 2 gối ngủ + 2 gối tựa + 1 gối trang trí (đệm đơn: 1 + 1 + 1)
    const two = w >= 1.35, ph = min(0.44, (b.topY - yT) * 0.9), y = yT + 0.008, z = z0 + 0.155;
    const pw = two ? min(0.74, w * 0.43) : min(0.65, w * 0.62), q = two ? min(0.5, w * 0.29) : 0.42, qh = min(q, ph * 0.94);
    if (two) {
      both((k) => {
        P.add(s + 'pillow', stand(pillow(pw, ph, 0.17, k + 2 + b.seed), ph, 0.17, x0 + k * w * 0.235, y, z, 18 + k, k * -2, k * 1.2));
        P.add(s + 'cushion', stand(pillow(q, qh, 0.15, k * 2 + 5 + b.seed), qh, 0.15, x0 + k * w * 0.185, y, z + 0.145, 21, k * -4, k * 1.5));
      });
    } else {
      P.add(s + 'pillow', stand(pillow(pw, ph, 0.16, 2 + b.seed), ph, 0.16, x0 - w * 0.06, y, z, 18, 2, 1));
      P.add(s + 'cushion', stand(pillow(q, qh, 0.14, 5 + b.seed), qh, 0.14, x0 + w * 0.13, y, z + 0.14, 21, -5, -2));
    }
    const aw = two ? 0.52 : 0.38, ah = min(two ? 0.29 : 0.24, ph * 0.7);
    P.add(s + 'accent', stand(pillow(aw, ah, 0.13, 9 + b.seed), ah, 0.13, x0 + (two ? 0.03 : -w * 0.12), y, z + 0.275, 22, 5, 1.5));
  }

  /** Gom chi tiết theo slot vật liệu rồi trộn: mỗi slot 1 mesh. */
  class Parts {
    constructor(seed) { this.slots = {}; this.rand = rng(seed); this.lights = []; }
    add(slot, ...geos) {
      for (const g of geos) {
        const u = g.attributes.uv, du = this.rand(), dv = this.rand(); // lệch vân để các thanh không trùng vân
        for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) + du, u.getY(i) + dv);
        (this.slots[slot] = this.slots[slot] || []).push(g);
      }
      return this;
    }
    /** Khớp bao ngoài đúng W×D×H phủ bì; gốc = giữa mép sau, đáy y = 0. */
    merge(W, D, H) {
      const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9), p = V(0, 0, 0);
      for (const g of Object.values(this.slots).flat()) { const a = g.attributes.position; for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i); lo.min(p); hi.max(p); } }
      const s = V(W / (hi.x - lo.x), H / (hi.y - lo.y), D / (hi.z - lo.z)), cx = (hi.x + lo.x) / 2, slots = {};
      for (const k in this.slots) {
        let nv = 0, ni = 0; for (const g of this.slots[k]) { nv += g.attributes.position.count; ni += g.index.count; }
        const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
        let v = 0, q = 0;
        for (const g of this.slots[k]) {
          const a = g.attributes.position; nor.set(g.attributes.normal.array, v * 3); uv.set(g.attributes.uv.array, v * 2);
          for (let i = 0; i < a.count; i++) { const j = (v + i) * 3; pos[j] = (a.getX(i) - cx) * s.x; pos[j + 1] = (a.getY(i) - lo.y) * s.y; pos[j + 2] = (a.getZ(i) - lo.z) * s.z; }
          const ix = g.index.array; for (let i = 0; i < ix.length; i++) idx[q++] = ix[i] + v;
          v += a.count; g.dispose();
        }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2));
        g.setIndex(new T.BufferAttribute(idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); slots[k] = g;
      }
      return { slots, lights: this.lights, aoW: this.aoW || W, under: !!this.under, fit: s };
    }
  }

  // ───────────────────────────── 4. Vật liệu PBR ─────────────────────────────
  let pack = null;
  /** Sinh texture canvas một lần rồi dùng chung. Map là ảnh xám trung tính, nhân với màu của vật liệu. */
  function createMaterialPack() {
    if (pack) return pack;
    const textures = [], mats = new Map();
    const canvas = (w, h, bg) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = bg; g.fillRect(0, 0, w, h); return g; };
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

    /** Vải cotton: sợi mịn + nếp nhăn mềm trong bumpMap; stripe = sọc satin. */
    function fabricWrinkle(stripe) {
      const N = 1024, R = rng(31), m = canvas(N, N, grey(240)), b = canvas(N, N, grey(128));
      if (stripe) for (let i = 0; i < 24; i++) { m.fillStyle = grey(i % 2 ? 250 : 219); m.fillRect(i * N / 24, 0, N / 24 + 1, N); }
      b.lineCap = 'round';
      for (let i = 0; i < 46; i++) {
        const x = R() * N, y = R() * N, a = R() * 6.3, l = 90 + R() * 260, bend = (R() - 0.5) * 90, v = R() < 0.5 ? 255 : 0, w = 10 + R() * 26;
        wrapDraw(b, N, N, () => { for (let k = 6; k > 0; k--) { b.strokeStyle = grey(v, 0.035); b.lineWidth = w * k / 3; b.beginPath(); b.moveTo(x, y); b.quadraticCurveTo(x + cos(a) * l / 2 - sin(a) * bend, y + sin(a) * l / 2 + cos(a) * bend, x + cos(a) * l, y + sin(a) * l); b.stroke(); } });
      }
      for (let i = 0; i < 60000; i++) { const x = R() * N, y = R() * N, h = R() < 0.5, v = R() * 255; b.fillStyle = grey(v, 0.06); b.fillRect(x, y, h ? 5 : 1, h ? 1 : 5); m.fillStyle = grey(v, 0.05); m.fillRect(x, y, h ? 5 : 1, h ? 1 : 5); }
      return { map: tex(m, 0.75, 0.75, true), bumpMap: tex(b, 0.75, 0.75), k: gain(m) };
    }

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
      cotton: lazy(() => fabricWrinkle(0)),
      satin: lazy(() => fabricWrinkle(1)),
      pinstripe: lazy(() => { // ga kẻ sọc mảnh
        const N = 256, m = canvas(N, N, grey(246)), b = canvas(N, N, grey(128)), R = rng(41);
        for (let i = 0; i < 8; i++) { m.fillStyle = grey(196); m.fillRect(i * 32 + 14, 0, 4, N); }
        for (let i = 0; i < 9000; i++) { b.fillStyle = grey(R() * 255, 0.16); b.fillRect(R() * N, R() * N, 2, 2); }
        return { map: tex(m, 0.2, 0.2, true), bumpMap: tex(b, 0.2, 0.2), k: gain(m) };
      }),
      quilt: lazy(() => { // chần bông quả trám
        const N = 512, m = canvas(N, N, '#fff'), b = canvas(N, N, '#fff');
        for (const g of [m, b]) {
          const im = g.getImageData(0, 0, N, N), c = N / 2;
          for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
            const u = ((x + y) % c) / c, v = ((x - y + 2 * N) % c) / c, h = pow(sin(u * PI) * sin(v * PI), 0.35), st = min(abs(u - 0.5), abs(v - 0.5)) > 0.484 ? 1 : 0;
            const q = g === m ? 222 + 30 * h : 30 + 215 * h, k = (y * N + x) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = q - st * 8;
          }
          g.putImageData(im, 0, 0);
        }
        return { map: tex(m, 0.17, 0.17, true), bumpMap: tex(b, 0.17, 0.17), k: gain(m) };
      }),
      velvet: lazy(() => { // tuyết nhung / nỉ: hạt mịn + mảng vuốt lệch chiều
        const N = 512, R = rng(17), m = canvas(N, N, grey(214)), b = canvas(N, N, grey(128));
        for (let i = 0; i < 70; i++) { const x = R() * N, y = R() * N, r = 40 + R() * 90, v = R() < 0.5 ? 255 : 150; wrapDraw(m, N, N, () => { const q = m.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, grey(v, 0.16)); q.addColorStop(1, grey(v, 0)); m.fillStyle = q; m.fillRect(x - r, y - r, 2 * r, 2 * r); }); }
        for (let i = 0; i < 26000; i++) { const x = R() * N, y = R() * N, v = R() * 255; m.fillStyle = grey(v, 0.07); m.fillRect(x, y, 1, 3); b.fillStyle = grey(v, 0.3); b.fillRect(x, y, 1, 3); }
        return { map: tex(m, 0.5, 0.5, true), bumpMap: tex(b, 0.5, 0.5), k: gain(m) };
      }),
      knit: lazy(() => { // len đan to: các cột mũi chữ V
        const N = 512, C = 8, s = N / C, m = canvas(N, N, grey(120)), b = canvas(N, N, '#000'), R = rng(23);
        for (const g of [m, b]) for (let i = 0; i < C; i++) for (let j = -1; j <= 16; j++) for (const k of [-1, 1]) {
          const x = (i + 0.5 + k * 0.23) * s, y = j * 32 + 16;
          g.save(); g.translate(x, y); g.rotate(k * -0.5);
          const q = g.createRadialGradient(-3, -4, 1, 0, 0, 27), hi = g === m ? 250 : 255, lo = g === m ? 150 : 30;
          q.addColorStop(0, grey(hi)); q.addColorStop(0.55, grey(lerp(lo, hi, 0.75))); q.addColorStop(1, grey(lo)); g.fillStyle = q;
          g.beginPath(); g.ellipse(0, 0, 14, 27, 0, 0, 2 * PI); g.fill();
          g.strokeStyle = grey(g === m ? 120 : 60, 0.35); g.lineWidth = 1.5; for (let f = -8; f <= 8; f += 5) { g.beginPath(); g.moveTo(f, -22); g.quadraticCurveTo(f + 4, 0, f, 22); g.stroke(); }
          g.restore();
        }
        return { map: tex(m, 0.15, 0.15, true), bumpMap: tex(b, 0.15, 0.15), k: gain(m) };
      }),
      herring: lazy(() => { // dệt xương cá
        const N = 512, C = 8, s = N / C, m = canvas(N, N, grey(236)), b = canvas(N, N, grey(40));
        for (const g of [m, b]) for (let i = 0; i < C; i++) {
          g.save(); g.beginPath(); g.rect(i * s, 0, s, N); g.clip(); g.lineWidth = 7;
          for (let j = -6; j < 38; j++) { const y = j * 16; g.strokeStyle = g === m ? grey(j % 2 ? 250 : 176) : grey(j % 2 ? 235 : 90); g.beginPath(); if (i % 2) { g.moveTo(i * s, y); g.lineTo(i * s + s, y + s); } else { g.moveTo(i * s, y + s); g.lineTo(i * s + s, y); } g.stroke(); }
          g.restore();
        }
        return { map: tex(m, 0.2, 0.2, true), bumpMap: tex(b, 0.2, 0.2), k: gain(m) };
      }),
      stitch: lazy(() => { // đường chỉ may nổi: nét đứt theo chiều dài
        const al = canvas(32, 64, '#000'); al.fillStyle = '#fff'; al.fillRect(0, 8, 32, 44);
        return { alphaMap: tex(al, 0.02, 0.014), k: 1 };
      }),
      brushed: lazy(() => {
        const N = 256, R = rng(21), b = canvas(N, N, grey(150));
        for (let i = 0; i < 900; i++) { b.fillStyle = grey(R() * 255, 0.18); b.fillRect(0, R() * N, N, 0.6 + R()); }
        return { bumpMap: tex(b, 0.05, 0.05), k: 1 };
      }),
    };
    // loại → [bộ texture, thông số PBR]
    const cloth = (set, bump, r = 0.9) => [set, { roughness: r, metalness: 0, bumpScale: bump }];
    const kinds = {
      wood: cloth('wood', 0.004, 0.65), leather: ['leather', { roughness: 0.44, metalness: 0.04, bumpScale: 0.0011 }],
      lacquer: [null, { roughness: 0.6, metalness: 0 }], boucle: cloth('boucle', 0.002, 0.95), linen: cloth('linen', 0.002, 0.92), velvet: cloth('velvet', 0.0015, 0.9),
      quilt: cloth('quilt', 0.006, 0.88), pinstripe: cloth('pinstripe', 0.0008, 0.88), cotton: cloth('cotton', 0.012, 0.88), satin: cloth('satin', 0.009, 0.62),
      knit: cloth('knit', 0.006, 0.94), herring: cloth('herring', 0.004, 0.94),
      cane: ['cane', { roughness: 0.8, metalness: 0, bumpScale: 0.002, alphaTest: 0.3, side: T.DoubleSide }],
      stitch: ['stitch', { roughness: 0.7, metalness: 0, alphaTest: 0.4 }],
      brass: ['brushed', { roughness: 0.28, metalness: 0.86, bumpScale: 0.0004 }], steel: [null, { roughness: 0.48, metalness: 0.45 }], alu: [null, { roughness: 0.18, metalness: 0.9 }],
      glass: [null, { roughness: 0.05, metalness: 0, transparent: true, opacity: 0.24, depthWrite: false }], led: [null, { roughness: 0.5, metalness: 0 }],
    };
    function material(kind, hex) {
      const key = kind + hex; let m = mats.get(key);
      if (m) return m;
      if (!kinds[kind]) throw new Error('BedsLibrary: không có vật liệu "' + kind + '"');
      const [set, props] = kinds[kind], s = set ? sets[set]() : { k: 1 };
      m = new T.MeshStandardMaterial(props);
      m.color.set(hex); if (!NEW_COLOR) m.color.convertSRGBToLinear();
      m.color.multiplyScalar(s.k);
      if (s.map) m.map = s.map; if (s.bumpMap) m.bumpMap = s.bumpMap; if (s.alphaMap) m.alphaMap = s.alphaMap;
      m.name = 'bed:' + kind + ':' + hex;
      if (kind === 'led') { m.emissive.copy(m.color); m.color.multiplyScalar(0.4); }
      mats.set(key, m); return m;
    }
    pack = { material, kinds: Object.keys(kinds), textures, dispose() { textures.forEach((t) => t.dispose()); mats.forEach((m) => m.dispose()); mats.clear(); pack = null; } };
    return pack;
  }

  // ───────────────────────────── 5. Chi tiết khung dùng chung ─────────────────────────────
  /** 2 thành hông + thành chân. y0..y1: cao độ, t: bề dày; W: phủ bì hệ thành giường. */
  function rails(P, slot, r) {
    const x0 = r.x0 || 0, h = r.y1 - r.y0, y = (r.y0 + r.y1) / 2, R = r.r === undefined ? 0.02 : r.r, o = { k: r.k || 3, n: [1, 1, 6] };
    if (r.left !== false) P.add(slot, box(x0 - r.W / 2 + r.t / 2, y, (r.z0 + r.z1) / 2, r.t, h, r.z1 - r.z0, R, o));
    P.add(slot, box(x0 + r.W / 2 - r.t / 2, y, (r.z0 + r.z1) / 2, r.t, h, r.z1 - r.z0, R, o));
    P.add(slot, box(x0, y, r.z1 - r.t / 2 - 0.0007, r.W - 2 * r.t + R * 1.4, h - 0.0014, r.t - 0.0014, R, { k: r.k || 3, n: [6, 1, 1] }));
  }
  /** Giát đỡ dưới đệm, che gầm. */
  const deck = (P, b, y1) => P.add('dark', box(b.x0 || 0, y1 - 0.0205, b.z0 + b.l / 2, b.w - 0.03, 0.035, b.l - 0.03, 0.004, { k: 1 }));
  const plinth = (P, W, z0, z1, h, x0 = 0, inset = 0.09) => P.add('dark', box(x0, h / 2, (z0 + z1) / 2, W - 2 * inset, h, z1 - z0 - inset, 0.004, { k: 1 }));
  /** Dãy múi dọc hoặc ngang phồng. */
  function channels(P, slot, n, x0, x1, y0, y1, z, t, o = {}) {
    const v = o.dir !== 'h', L = v ? (x1 - x0) / n : (y1 - y0) / n;
    for (let i = 0; i < n; i++) {
      const g = v ? puffy(x0 + L * (i + 0.5), (y0 + y1) / 2, z + t / 2, L + 0.004, y1 - y0, t - 0.01, { r: min(L, t) * 0.4, puff: 0.01, n: [2, 6, 1] }) : puffy((x0 + x1) / 2, y0 + L * (i + 0.5), z + t / 2, x1 - x0, L + 0.004, t - 0.01, { r: min(L, t) * 0.4, puff: 0.01, n: [8, 2, 1] });
      P.add(slot, o.xf ? o.xf(g) : g);
    }
  }
  const drawer = (P, slot, x, y, z, w, h, side) => { // mặt ngăn kéo có vát tay nắm âm ở mép trên
    const t = 0.02, g = rbox(t, h, w, 0.003, { k: 1, n: [1, 3, 1], f: (p, m) => { if (p.x > 0 && m.y > h / 2 - 0.012) p.x -= 0.013; } });
    P.add(slot, move(g, x, y, z, 0, side === 'z' ? -PI / 2 : side < 0 ? PI : 0, 0));
  };
  const turned = (x, y0, y1, z, d, prof) => sweep(steps(0, 1, prof.length > 3 ? 22 : 8).map((t) => V(x, lerp(y0, y1, t), z)), { w: (t) => { const q = t * (prof.length - 1), i = min(prof.length - 2, Math.floor(q)); return d * lerp(prof[i], prof[i + 1], smooth(q - i)); }, radial: 14, cap: 0.35 });
  const glow = (P, x, y, z) => P.lights.push([x, y, z]);

  // ───────────────────────────── 6. Dựng 20 mẫu ─────────────────────────────
  // (P, m: {w, l} cỡ đệm, W, D, H phủ bì). z = 0 là mặt tường.
  const B = {
    bed_masteri_channel(P, m, W, D, H) {
      const z0 = 0.1, b = { ...m, z0, yM: 0.26, topY: H };
      both((s) => P.add('metal', box(s * (W / 2 - 0.006), H / 2, 0.05, 0.012, H - 0.004, 0.094, 0.002, { k: 1 })));
      P.add('uph', box(0, H / 2 - 0.02, 0.016, W - 0.026, H - 0.05, 0.03, 0.006, { k: 1 }));
      channels(P, 'uph', 11, -W / 2 + 0.014, W / 2 - 0.014, 0.012, H, 0.02, 0.075);
      rails(P, 'uph', { W, t: 0.078, y0: 0.045, y1: 0.3, z0: 0.09, z1: D, r: 0.028 });
      plinth(P, W, 0.05, D, 0.06); deck(P, b, 0.26); bedding(P, b);
    },
    bed_bb_charles(P, m, W, D, H) {
      const z0 = 0.12, b = { ...m, z0, yM: 0.235, topY: H, cl: 0.014 }, a = 6 * PI / 180, h = (H - 0.2) / cos(a), sh = 0.2;
      P.add('uph', move(rbox(W - 0.02, h, 0.062, 0.026, { k: 3, n: [8, 6, 1], f: (p, q) => { if (p.z > 0) p.z += 0.006 * cos(q.x / W * PI) * cos(q.y / h * PI); } }), 0, sh + h / 2 * cos(a), 0.034 + h / 2 * sin(a), -a));
      P.add('uph', sweep([V(-W / 2 + 0.05, sh + 0.42, 0.106), V(W / 2 - 0.05, sh + 0.42, 0.106)].map((p) => p.setZ(0.034 + 0.0325 + (h - 0.42) * sin(a))), { w: 0.006, radial: 6 }));
      rails(P, 'uph', { W, t: 0.045, y0: 0.165, y1: 0.268, z0: 0.06, z1: D, r: 0.014 });
      // chân chữ L ngược bằng nhôm đánh bóng
      corners((s, k) => { const x = s * (W / 2 - 0.05), z = k > 0 ? D - 0.16 : 0.24; P.add('metal', box(x, 0.0815, z, 0.014, 0.163, 0.085, 0.003, { k: 1 }), box(x - s * 0.085, 0.157, z, 0.17, 0.014, 0.085, 0.003, { k: 1 })); });
      deck(P, b, 0.235); bedding(P, b);
    },
    bed_bb_husk(P, m, W, D, H) {
      const z0 = 0.15, b = { ...m, z0, yM: 0.25, topY: H }, w = W, h = H - 0.05, X = w / 2, Y = h / 2;
      // mạng đường chần chia khối hình học: 5 cột lệch, 2 đường ngang gãy
      const L = [], c = [-X, -X * 0.58, -X * 0.2, X * 0.2, X * 0.58, X], y1 = [0.08, 0.17, 0.08, 0.17, 0.08, 0.17].map((v, i) => v - 0.02 + (i % 2 ? 0 : -0.05)), y2 = y1.map((v) => v - 0.36);
      for (let i = 0; i < 5; i++) { L.push([c[i], y1[i], c[i + 1], y1[i + 1]], [c[i], y2[i], c[i + 1], y2[i + 1]]); if (i) L.push([c[i], y1[i], c[i] * 1.06, Y], [c[i], y2[i], c[i], y1[i]], [c[i], y2[i], c[i], -Y]); }
      const dist = (x, y) => min(...L.map(([ax, ay, bx, by]) => { const ux = bx - ax, uy = by - ay, t = clamp(((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy), 0, 1); return Math.hypot(x - ax - ux * t, y - ay - uy * t); }));
      P.add('uph', move(rbox(w, h, 0.11, 0.05, { k: 3, n: [58, 30, 1], f: (p, q) => { if (p.z > 0) { const e = min(X - abs(p.x), Y - abs(p.y)); p.z += (0.04 * (1 - Math.exp(-dist(q.x, q.y) / 0.032)) - 0.022) * smooth(e / 0.05); } } }), 0, 0.05 + Y, 0.056));
      rails(P, 'uph', { W: W - 0.04, t: 0.095, y0: 0.05, y1: 0.292, z0: 0.1, z1: D, r: 0.038 });
      plinth(P, W, 0.05, D, 0.06); deck(P, b, 0.25); bedding(P, b);
    },
    bed_bb_alys(P, m, W, D, H) {
      const z0 = 0.14, b = { ...m, z0, yM: 0.23, topY: H }, h = H - 0.06, zf = (y) => 0.058 - 0.05 * smooth((y - 0.62) / 0.36) + 0.02 * smooth(1 - y / 0.6);
      P.add('uph', move(rbox(W, h, 0.075, 0.034, { k: 3, n: [10, 18, 1], f: (p, q) => { const y = 0.06 + h / 2 + q.y; p.z += zf(y) - 0.05 - 0.012 * pow(abs(q.x) / (W / 2), 4); if (y > 0.86) p.z -= (y - 0.86) * 0.12; } }), 0, 0.06 + h / 2, 0.06));
      const face = (x, y) => 0.06 + 0.0375 + zf(y) - 0.05 - 0.012 * pow(abs(x) / (W / 2), 4) - (y > 0.86 ? (y - 0.86) * 0.12 : 0) + 0.0008;
      const line = (pts) => P.add('stitch', sweep(pts.map(([x, y]) => V(x, y, face(x, y))), { w: 0.0032, radial: 5, cap: 0 }));
      const X = W / 2 - 0.055, Yt = H - 0.05;
      line(steps(-X, X, 14).map((x) => [x, Yt])); line(steps(-X, X, 14).map((x) => [x, Yt - 0.012]));
      both((s) => { line(steps(0.3, Yt, 14).map((y) => [s * X, y])); line(steps(0.3, Yt, 14).map((y) => [s * 0.004, y])); });
      rails(P, 'uph', { W: W - 0.01, t: 0.085, y0: 0.065, y1: 0.272, z0: 0.09, z1: D, r: 0.026 });
      both((s) => { for (const y of [0.243, 0.096]) P.add('stitch', sweep([V(s * (W / 2 - 0.0045), y, 0.14), V(s * (W / 2 - 0.0045), y, D - 0.04)], { w: 0.0032, radial: 5, cap: 0 })); });
      for (const y of [0.243, 0.096]) P.add('stitch', sweep([V(-W / 2 + 0.05, y, D), V(W / 2 - 0.05, y, D)].map((p) => p.setZ(D - 0.0008)), { w: 0.0032, radial: 5, cap: 0 }));
      corners((s, k) => P.add('metal', box(s * (W / 2 - 0.14), 0.034, k > 0 ? D - 0.14 : 0.2, 0.05, 0.068, 0.05, 0.004, { k: 1 })));
      deck(P, b, 0.23); bedding(P, b);
    },
    bed_flou_nathalie(P, m, W, D, H) {
      const z0 = 0.11, b = { ...m, z0, yM: 0.26, topY: H }, yf = 0.7;
      P.add('uph', box(0, H / 2, 0.04, W, H - 0.02, 0.066, 0.03, { k: 3, n: [8, 6, 1] }));
      // vỏ bọc gập ngang: vạt trên phủ xuống, mép hơi lượn
      const sag = (x) => 0.008 * sin(7 * x) + 0.005 * sin(15 * x + 1);
      P.add('uph', box(0, (yf + H) / 2, 0.047, W + 0.004, H - yf, 0.082, 0.022, { k: 3, n: [26, 4, 1], f: (p, q) => { if (q.y < 0) p.y += sag(q.x) * -q.y * 6; p.z += (p.z > 0 ? 1 : 0) * (0.004 * sin(11 * q.x) * (0.5 - q.y / (H - yf))); } }));
      both((s) => { // nơ buộc: 2 cánh + nút + 2 dải
        const x = s * (W / 2 - 0.125), y = H - 0.1, z = 0.1;
        for (const k of [-1, 1]) {
          P.add('uph', sweep([V(x, y, z), V(x + k * 0.045, y + 0.03, z + 0.022), V(x + k * 0.095, y + 0.028, z + 0.016), V(x + k * 0.1, y - 0.008, z + 0.004), V(x + k * 0.05, y - 0.012, z), V(x, y, z)].map((p) => p), { w: 0.036, h: 0.007, e: 3, up: V(0, 0.35, 1), radial: 8 }));
          P.add('uph', sweep(curve([V(x, y, z), V(x + k * 0.028, y - 0.07, z + 0.012), V(x + k * 0.05, y - 0.15, z + 0.002), V(x + k * 0.047, y - 0.225, z + 0.004)], 12), { w: (t) => 0.02 + 0.02 * t, h: 0.005, e: 3, up: V(0, 0, 1), radial: 8, cap: 0.1 }));
        }
        P.add('uph', box(x, y, z + 0.012, 0.034, 0.04, 0.03, 0.013, { k: 3 }));
      });
      // vỏ chân giường rủ sát sàn, gợn nhẹ
      const wav = (axis) => (p, q) => { const t = axis === 'z' ? q.z : q.x, k = smooth(0.5 - q.y / 0.3); const d = 0.0045 * k * (sin(17 * t) + 0.6 * sin(31 * t + 1)); axis === 'z' ? p.x += d * sign(p.x) : p.z += d * sign(p.z); };
      both((s) => P.add('uph', box(s * (W / 2 - 0.0335), 0.153, (0.06 + D - 0.005) / 2, 0.055, 0.294, D - 0.065, 0.022, { k: 3, n: [1, 4, 40], f: wav('z') })));
      P.add('uph', box(0, 0.152, D - 0.0325, W - 0.09, 0.292, 0.055, 0.022, { k: 3, n: [36, 4, 1], f: wav('x') }));
      plinth(P, W, 0.05, D, 0.05); deck(P, b, 0.26); bedding(P, b);
    },
    bed_lago_air_floating(P, m, W, D, H) {
      const z0 = 0.09, b = { ...m, z0, yM: 0.27, topY: H };
      P.add('uph', box(0, (0.2 + H) / 2, 0.036, W, H - 0.2, 0.07, 0.026, { k: 3, n: [8, 5, 1], f: (p, q) => { if (p.z > 0) p.z += 0.007 * cos(q.x / W * PI); } }));
      for (const x of [-W / 6, W / 6]) P.add('dark', box(x, (0.32 + H) / 2, 0.0755, 0.004, H - 0.36, 0.006, 0.001, { k: 1 }));
      rails(P, 'uph', { W, t: 0.066, y0: 0.2, y1: 0.305, z0: 0.05, z1: D, r: 0.02 });
      P.add('dark', box(0, 0.222, D / 2, W - 0.12, 0.03, D - 0.12, 0.004, { k: 1 }));
      // 4 tấm kính cường lực đặt thụt sâu
      both((s) => { for (const z of [0.42, D - 0.42]) P.add('glass', box(s * (W / 2 - 0.42), 0.1035, z, 0.015, 0.207, 0.46, 0.002, { k: 1 })); });
      // LED 2700K chạy vòng quanh gầm
      const x = W / 2 - 0.085, za = 0.12, zb = D - 0.085;
      P.add('led', sweep(bent([V(0, 0.203, za), V(x, 0.203, za), V(x, 0.203, zb), V(-x, 0.203, zb), V(-x, 0.203, za), V(-0.001, 0.203, za)], 0.04, 4), { w: 0.014, h: 0.006, e: 4, up: UP, radial: 8 }));
      P.under = true; both((s) => glow(P, s * (W / 2 - 0.02), 0.13, D * 0.55)); deck(P, b, 0.27); bedding(P, b);
    },
    bed_poliform_wing(P, m, W, D, H) {
      const z0 = 0.13, b = { ...m, z0, yM: 0.27, topY: H }, a = 18 * PI / 180, ww = 0.3, cw = W - 0.14, h = H - 0.13, y = 0.13 + h / 2;
      P.add('uph', box(0, y, 0.05, cw, h, 0.095, 0.036, { k: 3, n: [10, 8, 1], f: (p, q) => { if (p.z > 0) p.z += 0.012 * cos(q.x / cw * PI) * cos(q.y / h * PI); } }));
      for (const s of [-1, 1]) for (const q of [1 / 6]) P.add('uph', sweep([V(s * cw * q, 0.4, 0.107), V(s * cw * q, H - 0.05, 0.1)], { w: 0.007, radial: 6 }));
      // hai cánh tai gập ra trước, chếch 18° so với phương vuông góc
      both((s) => { const g = rbox(0.075, h - 0.02, ww, 0.034, { k: 3, n: [1, 8, 4], f: (p, q) => { if (q.z > 0) p.y -= 0.05 * smooth(q.z / (ww / 2)) * (q.y > 0 ? 1 : 0); } }); P.add('uph', move(g, s * (W / 2 - 0.085), y - 0.004, 0.05 + ww / 2 * cos(a), 0, s * a, 0)); });
      rails(P, 'uph', { W: W - 0.12, t: 0.075, y0: 0.13, y1: 0.306, z0: 0.08, z1: D, r: 0.026 });
      corners((s, k) => { const x = s * (W / 2 - 0.17), z = k > 0 ? D - 0.13 : 0.12; P.add('metal', rod(V(x + s * 0.02, 0, z + k * 0.02), V(x, 0.14, z), 0.018, 0.032, { radial: 12, cap: 0.2 })); });
      deck(P, b, 0.27); bedding(P, b);
    },

    bed_japandi_tatami(P, m, W, D, H) {
      const z0 = 0.075, b = { ...m, z0, yM: 0.18, topY: H, drop: 0.215, throw: true, seed: 3 };
      const n = 7; for (let i = 0; i < n; i++) { // bệ ghép ván, vát cạnh 45°
        const w = W / n, x = -W / 2 + w * (i + 0.5), e = i === 0 ? -1 : i === n - 1 ? 1 : 0;
        P.add('wood', box(x, 0.14, (0.036 + D) / 2, w - 0.0015, 0.08, D - 0.036, 0.004, { k: 1, n: [1, 1, 1], f: (p, q) => { if (q.y < 0) { if (e && sign(q.x) === e) p.x -= e * 0.055; if (q.z > 0) p.z -= 0.055; } } }));
      }
      P.add('wood', box(0, 0.05, D / 2 + 0.02, W - 0.36, 0.1, D - 0.4, 0.004, { k: 1 }));
      for (let i = 0; i < 4; i++) { const h = (H - 0.18) / 4; P.add('wood', box(0, 0.18 + h * (i + 0.5), 0.018, W - 0.14, h - 0.002, 0.034, 0.005, { k: 2 })); }
      P.add('dark', box(0, H / 2, 0.006, W - 0.2, H - 0.1, 0.01, 0.002, { k: 1 }));
      bedding(P, b);
    },
    bed_scandi_oak_slat(P, m, W, D, H) {
      const z0 = 0.07, b = { ...m, z0, yM: 0.265, topY: H, cl: 0.013, seed: 2 }, x = W / 2 - 0.03, zp = 0.03;
      both((s) => {
        P.add('wood', turned(s * (x - 0.006), 0.19, H - 0.05, zp, 0.042, [1, 1.05, 0.95, 0.8]));
        P.add('wood', rod(V(s * x, 0, zp + 0.0), V(s * (x - 0.03), 0.22, 0.1), 0.026, 0.046, { radial: 14, cap: 0.3 }));
        P.add('wood', rod(V(s * x, 0, D - 0.014), V(s * (x - 0.03), 0.22, D - 0.1), 0.026, 0.046, { radial: 14, cap: 0.3 }));
      });
      rails(P, 'wood', { W: W - 0.004, t: 0.032, y0: 0.195, y1: 0.3, z0: 0.03, z1: D - 0.012, r: 0.012 });
      // khung trên vòm nhẹ + nan tiện tròn
      const top = (u) => H - 0.022 - 0.035 * u * u;
      P.add('wood', sweep(steps(-1, 1, 24).map((u) => V(u * (W / 2 - 0.012), top(u), zp)), { w: 0.034, h: 0.044, e: 3, up: UP, radial: 14, cap: 0.8 }));
      P.add('wood', box(0, 0.36, zp, W - 0.08, 0.045, 0.03, 0.012, { k: 3 }));
      const n = 15; for (let i = 0; i < n; i++) { const u = (i + 1) / (n + 1) * 2 - 1; P.add('wood', turned(u * (x - 0.006), 0.36, top(u), zp, 0.018, [0.8, 1.15, 1, 0.75])); }
      deck(P, b, 0.265); bedding(P, b);
    },
    bed_indochine_cane(P, m, W, D, H) {
      const z0 = 0.085, b = { ...m, z0, yM: 0.27, topY: H, seed: 4, cl: 0.016 }, zp = 0.03, x = W / 2 - 0.032, y0 = 0.42, y1 = H - 0.075;
      const leg = [0.55, 0.8, 0.62, 1.05, 0.8, 1.1, 1];
      both((s) => {
        P.add('wood', turned(s * x, 0, 0.24, zp + 0.002, 0.058, leg), box(s * x, (0.22 + H - 0.05) / 2, zp, 0.058, H - 0.27, 0.052, 0.016, { k: 3 }));
        P.add('wood', turned(s * x, H - 0.055, H, zp, 0.05, [1, 0.55, 0.95, 0.35]));
        P.add('wood', turned(s * x, 0, 0.24, D - 0.036, 0.058, leg), box(s * x, 0.275, D - 0.034, 0.058, 0.11, 0.058, 0.016, { k: 3 }));
      });
      const w = 2 * x - 0.05, arch = (u) => 0.022 * (1 - u * u);
      P.add('wood', box(0, y1, zp, w + 0.02, 0.07, 0.042, 0.015, { k: 3, n: [18, 1, 1], f: (p, q) => { p.y += arch(q.x / (w / 2)); } }), box(0, y0, zp, w + 0.02, 0.065, 0.04, 0.014, { k: 3 }));
      for (const k of [-1, 1]) P.add('wood', box(k * w / 6, (y0 + y1) / 2 + 0.008, zp, 0.05, y1 - y0 - 0.04, 0.038, 0.013, { k: 3 }));
      for (let i = -1; i <= 1; i++) {
        const cx = i * w / 3, cw = w / 3 - 0.036, ya = y0 + 0.025, yb = y1 - 0.02;
        P.add('cane', pad((p, q) => V(cx + p * cw / 2, (ya + yb) / 2 - q * (yb - ya) / 2, zp), { n: 20, segs: 32, rings: 3 }));
        P.add('wood', rim((p, q) => V(cx + p * (cw / 2 - 0.012), (ya + yb) / 2 - q * ((yb - ya) / 2 - 0.013), zp + 0.004), { n: 14, segs: 64, w: 0.011, h: 0.011, radial: 6 }));
      }
      rails(P, 'wood', { W: W - 0.024, t: 0.036, y0: 0.2, y1: 0.305, z0: 0.05, z1: D - 0.014, r: 0.013 });
      deck(P, b, 0.27); bedding(P, b);
    },
    bed_bamboletto_cloud(P, m, W, D, H) {
      const z0 = 0.15, b = { ...m, z0, yM: 0.225, topY: H, throw: true, seed: 5 }, t = 0.152;
      const soft = (L, ax) => (p, q) => { const u = q[ax] / L, k = 0.006 * sin(9 * q[ax] + 1) + 0.012 * cos(u * PI); if (p.y > 0) p.y += k; if (ax === 'z') p.x += sign(p.x) * k * 0.4; else p.z += sign(p.z) * k * 0.4; };
      P.add('uph', box(0, (0.05 + H) / 2 - 0.004, 0.077, W - 0.03, H - 0.07, 0.14, 0.066, { k: 5, n: [18, 6, 1], f: (p, q) => { const c = cos(q.x / W * PI) * cos(q.y / H * PI); if (p.z > 0) p.z += 0.03 * c + 0.004 * sin(8 * q.x + 5 * q.y); if (p.y > 0) p.y += 0.01 * sin(5 * q.x + 1) * smooth(q.y / (H / 2)); } }));
      both((s) => P.add('uph', box(s * (W / 2 - t / 2), 0.152, (0.12 + D) / 2, t - 0.004, 0.218, D - 0.13, 0.082, { k: 5, n: [1, 1, 16], f: soft(D, 'z') })));
      P.add('uph', box(0, 0.152, D - t / 2, W - t * 1.1, 0.216, t - 0.006, 0.08, { k: 5, n: [14, 1, 1], f: soft(W, 'x') }));
      P.add('uph', box(0, 0.185, D / 2 + 0.04, m.w + 0.14, 0.104, D - 0.22, 0.02, { k: 2 })); // đệm lót kín khe giữa nệm và viền
      plinth(P, W, 0.05, D, 0.075, 0, 0.12); deck(P, b, 0.225); bedding(P, b);
    },
    bed_canopy_modern(P, m, W, D, H) {
      const z0 = 0.07, b = { ...m, z0, yM: 0.27, topY: 1.1, cl: 0.01, seed: 6 }, t = 0.035, x = W / 2 - t / 2, za = t / 2, zb = D - t / 2, o = { k: 1 };
      corners((s, k) => P.add('metal', box(s * x, H / 2, k > 0 ? zb : za, t, H, t, 0.003, o)));
      both((s) => P.add('metal', box(s * x, H - t / 2 - 0.0005, D / 2, t - 0.001, t, D - 2 * t, 0.003, o), box(s * x, 0.262, D / 2, t - 0.004, 0.075, D - 2 * t, 0.003, o)));
      for (const z of [za, zb]) P.add('metal', box(0, H - t / 2 - 0.0005, z, W - 2 * t, t, t - 0.001, 0.003, o), box(0, 0.262, z, W - 2 * t, 0.075, t - 0.004, 0.003, o));
      for (let i = 0; i < 2; i++) P.add('uph', puffy((i - 0.5) * (W - 0.09) / 2, 0.71, 0.034, (W - 0.09) / 2 - 0.004, 0.76, 0.055, { r: 0.022, puff: 0.012, n: [6, 6, 1] }));
      P.add('metal', box(0, 1.1, za, W - 2 * t, 0.022, 0.022, 0.003, o));
      deck(P, b, 0.27); bedding(P, b);
    },

    bed_storage_drawer(P, m, W, D, H) {
      const z0 = 0.085, b = { ...m, z0, yM: 0.32, topY: H, cl: 0.014, seed: 7 }, zb = D;
      const nx = 6, ny = 3, y0 = 0.36, w = (W - 0.006) / nx, h = (H - y0) / ny;
      P.add('uph', box(0, H / 2 - 0.01, 0.016, W - 0.02, H - 0.03, 0.03, 0.006, { k: 1 }));
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) P.add('uph', puffy(-W / 2 + 0.003 + w * (i + 0.5), y0 + h * (j + 0.5), 0.05, w + 0.002, h + 0.002, 0.056, { r: 0.022, puff: 0.012, n: [3, 3, 1] }));
      plinth(P, W, 0.04, D, 0.035, 0, 0.05);
      const t = 0.032; // thân hộp, thụt vào 20 mm để mặt ngăn kéo nằm phẳng với khung
      P.add('dark', box(0, 0.18, (0.05 + D) / 2, W - 0.05, 0.27, D - 0.1, 0.003, { k: 1 }));
      both((s) => {
        const xf = s * (W / 2 - t / 2);
        P.add('wood', box(xf, 0.342, (0.04 + zb) / 2, t, 0.036, zb - 0.04, 0.004, { k: 1 }), box(xf, 0.045, (0.04 + zb) / 2, t, 0.03, zb - 0.04, 0.004, { k: 1 }));
        for (const z of [0.065, (0.04 + zb) / 2, zb - 0.025]) P.add('wood', box(xf, 0.1935, z, t - 0.001, 0.267, 0.048, 0.003, { k: 1 }));
        const L = (zb - 0.04) / 2 - 0.06; for (const k of [-1, 1]) drawer(P, 'wood', s * (W / 2 - 0.012), 0.185, (0.04 + zb) / 2 + k * (L / 2 + 0.028), L - 0.004, 0.238, s);
      });
      P.add('wood', box(0, 0.195, zb - t / 2 - 0.0005, W - 2 * t, 0.328, t - 0.001, 0.004, { k: 1 }));
      deck(P, b, 0.32); bedding(P, b);
    },
    bed_corner_l_headboard(P, m, W, D, H) {
      const t = 0.075, x0 = (W / 2 - 0.034) - m.w / 2, b = { ...m, z0: 0.085, x0, yM: 0.25, topY: H, cl: 0.01, seed: 8 }, xl = -W / 2;
      P.add('uph', box(0, H / 2 + 0.012, 0.012, W - 0.01, H - 0.04, 0.022, 0.004, { k: 1 }), box(xl + 0.012, H / 2 + 0.012, D / 2, 0.022, H - 0.04, D - 0.01, 0.004, { k: 1 }));
      channels(P, 'uph', 11, xl + t * 0.86, W / 2, 0.02, H, 0.012, t - 0.012);
      channels(P, 'uph', 16, -D + t * 0.86, 0, 0.02, H, 0.012, t - 0.012, { xf: (g) => move(g, xl, 0, -0.0, 0, PI / 2, 0) }); // xoay 90° → ôm cạnh -X
      const xr = W / 2;
      P.add('uph', box(xr - 0.017, 0.165, (0.07 + D) / 2, 0.034, 0.25, D - 0.07, 0.013, { k: 3 }), box((xl + t + xr - 0.03) / 2, 0.165, D - 0.0175, xr - 0.03 - xl - t + 0.06, 0.248, 0.033, 0.013, { k: 3 }));
      plinth(P, W - t, 0.05, D, 0.05, t / 2, 0.05); deck(P, b, 0.25); bedding(P, b);
    },
    bed_integrated_nightstand(P, m, W, D, H) {
      const z0 = 0.105, b = { ...m, z0, yM: 0.26, topY: H, seed: 9 }, bw = m.w + 0.14, nw = (W - bw) / 2;
      P.aoW = bw; const n = 5; for (let i = 0; i < n; i++) P.add('wood', box(-W / 2 + W / n * (i + 0.5), H / 2 + 0.02, 0.018, W / n - 0.003, H - 0.04, 0.034, 0.003, { k: 1 }));
      P.add('dark', box(0, H / 2, 0.006, W - 0.04, H - 0.06, 0.01, 0.002, { k: 1 }));
      for (let i = 0; i < 2; i++) P.add('uph', puffy((i - 0.5) * m.w * 0.5, 0.74, 0.066, m.w * 0.5 - 0.012, 0.56, 0.062, { r: 0.027, puff: 0.016, n: [8, 6, 1] }));
      both((s) => { // tab treo + ngăn kéo + LED hắt gầm
        const x = s * (W / 2 - nw / 2 + 0.008), w = nw - 0.034, y = 0.42, d = 0.38;
        P.add('wood', box(x, y + 0.085, 0.035 + d / 2, w, 0.022, d, 0.003, { k: 1 }), box(x, y - 0.075, 0.035 + d / 2, w, 0.02, d, 0.003, { k: 1 }));
        for (const k of [-1, 1]) P.add('wood', box(x + k * (w / 2 - 0.011), y + 0.0045, 0.034 + d / 2, 0.02, 0.138, d - 0.004, 0.003, { k: 1 }));
        P.add('dark', box(x, y + 0.004, 0.03 + d / 2, w - 0.044, 0.136, d - 0.06, 0.003, { k: 1 }));
        drawer(P, 'wood', x, y + 0.003, 0.035 + d - 0.014, w - 0.048, 0.128, 'z');
        P.add('led', box(x, y - 0.0885, 0.06, w - 0.06, 0.006, 0.016, 0.002, { k: 1 })); glow(P, x, 0.27, 0.2);
      });
      P.add('led', box(0, 1.045, 0.043, m.w - 0.04, 0.008, 0.012, 0.002, { k: 1 }));
      rails(P, 'wood', { W: bw - 0.03, t: 0.05, y0: 0.07, y1: 0.3, z0: 0.036, z1: D, r: 0.006, k: 2 });
      plinth(P, bw, 0.04, D, 0.08); deck(P, b, 0.26); bedding(P, b);
    },
    bed_wall_panel_luxury(P, m, W, D, H) {
      const z0 = 0.105, b = { ...m, z0, yM: 0.26, topY: H, seed: 10 }, cw = m.w + 0.1, sw = (W - cw) / 2; P.aoW = m.w + 0.14;
      P.add('dark', box(0, H / 2, 0.008, W - 0.004, H - 0.004, 0.014, 0.002, { k: 1 }));
      channels(P, 'uph', 6, -cw / 2 + 0.012, cw / 2 - 0.012, 0.3, H - 0.012, 0.014, 0.078, { dir: 'h' });
      both((s) => {
        P.add('metal', box(s * (cw / 2), H / 2, 0.047, 0.012, H, 0.078, 0.002, { k: 1 }), box(s * (W / 2 - 0.004), H / 2, 0.024, 0.008, H, 0.046, 0.002, { k: 1 }));
        P.add('led', box(s * (cw / 2 + 0.013), H / 2, 0.021, 0.008, H - 0.06, 0.008, 0.002, { k: 1 })); glow(P, s * (cw / 2 + 0.12), 0.95, 0.3);
        const a = cw / 2 + 0.024, L = sw - 0.036, n = max(3, Math.round(L / 0.04)), q = L / n;
        for (let i = 0; i < n; i++) P.add('wood', box(s * (a + q * (i + 0.5)), H / 2, 0.029, q * 0.62, H - 0.008, 0.03, 0.004, { k: 2 }));
      });
      P.add('metal', box(0, H - 0.005, 0.05, cw - 0.014, 0.01, 0.074, 0.002, { k: 1 }));
      rails(P, 'uph', { W: m.w + 0.14, t: 0.066, y0: 0.05, y1: 0.3, z0: 0.09, z1: D, r: 0.024 });
      plinth(P, m.w + 0.14, 0.05, D, 0.06); deck(P, b, 0.26); bedding(P, b);
    },

    bed_kids_japandi_bunk(P, m, W, D, H) {
      const p = 0.055, z0 = 0.05, zf = z0 + m.l + 0.01, x = W / 2 - p / 2, o = { k: 3 }, yU = 1.1, h = 0.17;
      const b1 = { ...m, z0, yM: 0.2, h, topY: 0.86, drop: 0.13, s: '', cl: 0.012, seed: 11 }, b2 = { ...m, z0, yM: yU, h, topY: 1.62, drop: 0.13, s: 'up_', cl: 0.012, seed: 14 };
      corners((s, k) => P.add('wood', box(s * x, H / 2, k > 0 ? zf + p / 2 : p / 2, p, H, p, 0.018, o)));
      const L = zf - p + 0.02, zc = (p + zf) / 2, t = 0.026;
      const side = (s, y, hh) => P.add('wood', box(s * (x + 0.006), y, zc, t, hh, L, 0.01, { k: 2 })), end = (z, y, hh, w = 2 * x - p + 0.02, cx = 0) => P.add('wood', box(cx, y, z, w, hh, t, 0.01, { k: 2 }));
      both((s) => { side(s, 0.16, 0.14); side(s, yU - 0.01, 0.15); for (const y of [1.27, 1.42, 1.57, 1.7]) side(s, y, 0.115); });
      for (const y of [0.16, 0.4, 0.56, yU - 0.01, 1.27, 1.42, 1.57, 1.7]) end(p / 2, y, y === yU - 0.01 || y === 0.16 ? 0.148 : 0.113);
      end(zf + p / 2, 0.16, 0.138); end(zf + p / 2, yU - 0.01, 0.148);
      // phía chân tầng 2: lan can chừa lối lên ở bậc cao nhất (bên -X)
      const gap = 0.42, w2 = 2 * x - p - gap; for (const y of [1.27, 1.42, 1.57]) end(zf + p / 2, y, 0.113, w2, x - p / 2 - w2 / 2);
      P.add('wood', box(x - p / 2 - w2, 1.4, zf + p / 2, 0.045, 0.48, 0.045, 0.014, o));
      deck(P, b1, 0.2); deck(P, { ...b2, w: m.w + 0.08 }, yU);
      // cầu thang bậc hộp: 4 bậc dâng về -X, mặt ngăn kéo quay ra +Z
      const sd = D - zf - p, sw = W / 4, zs = zf + p + sd / 2;
      for (let i = 0; i < 4; i++) {
        const cx = W / 2 - sw * (i + 0.5), top = 0.27 * (i + 1);
        P.add('wood', box(cx, top - 0.014, zs, sw + (i < 3 ? 0 : 0), 0.028, sd, 0.008, { k: 2 }));
        P.add('wood', box(cx, (top - 0.028) / 2, zs - 0.01, sw - 0.002, top - 0.028, sd - 0.022, 0.004, { k: 1 }));
        for (let j = 0; j <= i; j++) { drawer(P, 'wood', cx, 0.27 * j + 0.128, D - 0.0145, sw - 0.024, 0.218, 'z'); P.add('hole', sweep(steps(-1, 1, 10).map((u) => V(cx + u * 0.035, 0.27 * j + 0.2 - 0.022 * (1 - u * u), D - 0.0055)), { w: 0.007, h: 0.004, radial: 6, up: V(0, 0, 1) })); }
      }
      bedding(P, b1); bedding(P, b2);
    },
    bed_kids_trundle(P, m, W, D, H) {
      const z0 = 0.07, b = { ...m, z0, yM: 0.33, topY: H, cl: 0.012, seed: 12, h: 0.2, drop: 0.16 };
      const s = new T.Shape(), X = W / 2, y1 = H - 0.3; // đầu giường vòm cong
      s.moveTo(-X, 0.02); s.lineTo(X, 0.02); s.lineTo(X, y1); s.bezierCurveTo(X, H - 0.06, X * 0.55, H, 0, H); s.bezierCurveTo(-X * 0.55, H, -X, H - 0.06, -X, y1); s.closePath();
      P.add('uph', move(extrude(s, 0.06, 0.02, { bs: 4, cs: 20 }), 0, 0, 0.032));
      P.add('uph', sweep(curve([V(-X + 0.07, 0.4, 0.063), V(-X + 0.07, y1, 0.063), V(-X * 0.5, H - 0.1, 0.063), V(0, H - 0.075, 0.063), V(X * 0.5, H - 0.1, 0.063), V(X - 0.07, y1, 0.063), V(X - 0.07, 0.4, 0.063)], 48), { w: 0.012, radial: 8 }));
      rails(P, 'wood', { W: W - 0.004, t: 0.028, y0: 0.27, y1: 0.366, z0: 0.05, z1: D - 0.001, r: 0.008, k: 2 });
      corners((q, k) => P.add('wood', box(q * (W / 2 - 0.03), 0.142, k > 0 ? D - 0.032 : 0.09, 0.054, 0.284, 0.054, 0.01, { k: 2 })));
      P.add('dark', box(0, 0.16, (0.1 + D) / 2, W - 0.09, 0.2, D - 0.2, 0.003, { k: 1 }));
      P.add('wood', box(0, 0.152, D - 0.03, W - 0.1, 0.24, 0.022, 0.005, { k: 2 }));
      both((q) => { // khay giường phụ kéo trượt, tay nắm khoét vòm
        const xf = q * (W / 2 - 0.014), L = D - 0.18, zc = (0.118 + D - 0.06) / 2;
        P.add('wood', box(xf, 0.148, zc, 0.024, 0.216, L, 0.007, { k: 2 }));
        for (const k of [-1, 1]) { const g = new T.Shape(); g.absellipse(0, 0, 0.065, 0.034, PI, 2 * PI, false); g.closePath(); P.add('hole', move(extrude(g, 0.004, 0.0008, { bs: 1, cs: 12 }), q * (W / 2 - 0.0008), 0.238, zc + k * L * 0.27, 0, q * PI / 2, 0)); }
        for (const z of [0.3, D - 0.28]) P.add('dark', sweep([V(xf - q * 0.045, 0.022, z), V(xf - q * 0.02, 0.022, z)], { w: 0.044, radial: 14, cap: 0.2 }));
      });
      deck(P, b, 0.33); bedding(P, b);
    },
    bed_kids_house_frame(P, m, W, D, H) {
      const t = 0.045, x = W / 2 - t / 2, za = t / 2, zb = D - t / 2, ye = 1.02, o = { k: 2 }, b = { w: m.w - 0.02, l: m.l - 0.03, z0: 0.055, yM: 0.12, topY: 0.86, h: 0.2, drop: 0.15, cl: 0.008, seed: 13 };
      corners((s, k) => P.add('wood', box(s * x, ye / 2 + 0.006, k > 0 ? zb : za, t, ye + 0.012, t, 0.006, o)));
      const ap = H - t * 0.72, dx = x, dy = ap - ye, L = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      for (const z of [za, zb]) both((s) => P.add('wood', move(rbox(L + 0.03, t, t - 0.0015, 0.006, o), s * dx / 2, (ye + ap) / 2, z, 0, 0, -s * a)));
      P.add('wood', box(0, ap - 0.004, D / 2, t, t, D - 2 * t + 0.01, 0.006, o));
      both((s) => { P.add('wood', box(s * x, ye - 0.005, D / 2, t - 0.002, t, D - 2 * t + 0.01, 0.006, o), box(s * (x + 0.006), 0.115, D / 2, 0.026, 0.1, D - 2 * t + 0.01, 0.006, o)); });
      for (const z of [za, zb]) P.add('wood', box(0, 0.115, z + (z < 1 ? -0.006 : 0.006), W - 2 * t + 0.01, 0.1, 0.026, 0.006, o));
      for (const y of [0.42, 0.62]) P.add('wood', box(0, y, za, W - 2 * t + 0.01, 0.07, 0.024, 0.006, o)); // thanh tựa đầu
      const n = 11; for (let i = 0; i < n; i++) P.add('wood', box(0, 0.108, 0.12 + (D - 0.24) * i / (n - 1), W - 0.07, 0.018, 0.075, 0.003, { k: 1 }));
      bedding(P, b);
    },
    bed_plus1_daybed(P, m, W, D, H) {
      // tựa lưng dài nằm dọc cạnh -X; mặt ngồi quay ra +X
      const bt = 0.045, w = m.w - 0.02, x0 = W / 2 - 0.006 - w / 2, b = { w, l: m.l, z0: 0.04, x0, yM: 0.24, h: 0.18, cl: 0.006, s: '', seed: 15 }, xl = -W / 2, yT = 0.42;
      P.add('wood', box(xl + bt / 2, 0.34, D / 2, bt, 0.64, D, 0.012, { k: 3 }));
      for (const z of [0.016, D - 0.016]) P.add('wood', box(xl + bt + (W - bt) / 2 - 0.003, 0.31, z, W - bt + 0.006, 0.52, 0.032, 0.012, { k: 3 }));
      P.add('wood', box((xl + bt + W / 2) / 2, 0.222, D / 2, W - bt - 0.004, 0.03, D - 0.062, 0.004, { k: 1 }), box(W / 2 - 0.014, 0.0555, D / 2, 0.026, 0.025, D - 0.062, 0.004, { k: 1 }));
      P.add('dark', box((xl + bt + W / 2) / 2 - 0.02, 0.134, D / 2, W - bt - 0.06, 0.17, D - 0.08, 0.003, { k: 1 }));
      P.add('wood', box(W / 2 - 0.014, 0.1375, D / 2, 0.025, 0.139, 0.03, 0.003, { k: 1 }));
      const L = D / 2 - 0.053; for (const k of [-1, 1]) drawer(P, 'wood', W / 2 - 0.011, 0.137, D / 2 + k * (L / 2 + 0.018), L - 0.004, 0.132, 1);
      corners((s, k) => P.add('dark', cyl(V(s * (W / 2 - 0.08), 0.021, k > 0 ? D - 0.09 : 0.09), 0.02, 0.016, 0.042, 12)));
      mattress(P, b);
      // 2 gối ống tròn hai đầu, có viền may ở mặt bịt
      for (const z of [0.04 + 0.098, D - 0.04 - 0.098]) {
        const xa = x0 - w / 2 + 0.05, xb = x0 + w / 2 - 0.06;
        P.add('cushion', sweep(steps(0, 1, 14).map((t) => V(lerp(xa, xb, t), yT + 0.098, z)), { w: (t) => 0.186 + 0.012 * sin(t * PI) + 0.002 * sin(t * 40), radial: 20, cap: 0.35 }));
        for (const x of [xa - 0.004, xb + 0.004]) P.add('accent', sweep(steps(0, 1, 20).slice(1).map((t) => V(x, yT + 0.098 + 0.089 * sin(t * 2 * PI), z + 0.089 * cos(t * 2 * PI))), { closed: true, up: V(1, 0, 0), w: 0.009, radial: 6 }));
      }
      // 3 gối tựa lưng vuông tựa vào lưng dài
      const q = 0.5, ph = 0.375; for (let i = -1; i <= 1; i++) { const g = stand(pillow(q, ph, 0.17, i * 3 + 7), ph, 0.17, 0, yT, 0, 17, i * 2, i); P.add('back', move(g, xl + bt + 0.15, 0, D / 2 + i * 0.52, 0, PI / 2, 0)); }
      { const g = stand(pillow(0.42, 0.26, 0.12, 21), 0.26, 0.12, 0, yT, 0, 22, 5, 2); P.add('accent', move(g, xl + bt + 0.31, 0, D / 2 - 0.33, 0, PI / 2, 0)); }
      // khăn vắt chéo hai màu
      const dr = drape(b, { head: 0, drop: 0.17, lift: 0.002, amp: 0.25 }), A2 = dr.hw + dr.arc, A1 = -dr.hw * 0.5;
      const strip = (c0, wd, slot, off) => P.add(slot, slab((u, v) => { const a = lerp(A1, A2, u); return dr.at(a, c0 - 0.3 * u + (v - 0.5) * wd + 0.012 * sin(8 * u + 3 * v), off); }, steps(0, 1, 30), steps(0, 1, wd > 0.2 ? 10 : 4), 0.015, (u, v) => [v * wd, u * (A2 - A1)]));
      strip(m.l * 0.8, 0.44, 'runner', 0.0105); strip(m.l * 0.8 + 0.05, 0.13, 'fold', 0.021);
    },
  };

  // ───────────────────────────── 7. Bộ phối màu & hoàn thiện khung ─────────────────────────────
  const K = (id, name, sheet, duvet, fold, cushion, runner, kinds = {}) => ({ id, name, colors: { sheet, duvet, fold, cushion, runner }, kinds: Object.assign({ sheet: 'quilt', duvet: 'cotton', fold: 'cotton', cushion: 'linen', runner: 'knit' }, kinds) });
  const BEDDING = [
    K('masteri_champagne', 'Masteri Champagne', '#F0ECE3', '#6E7378', '#E6E0D4', '#8F4F2E', '#4B362A', { cushion: 'leather' }),
    K('hotel_crisp_navy', 'Khách sạn trắng, xanh navy', '#F4F5F6', '#ECEEEF', '#223247', '#4A5D73', '#1E2D40', { duvet: 'satin', runner: 'herring' }),
    K('terracotta_oat', 'Đất nung, yến mạch', '#E5DEC9', '#EFEADF', '#C7B299', '#B5583B', '#9E482E'),
    K('sage_serenity', 'Xanh lá xô thơm', '#F2EFE9', '#8E9E8B', '#EAE6DC', '#546352', '#CFC3B0', { runner: 'linen' }),
    K('espresso_luxury', 'Nâu espresso', '#EAE3D7', '#4A3931', '#D4C3AE', '#A67852', '#DFD7C8', { cushion: 'velvet', runner: 'herring' }),
    K('nordic_olive', 'Olive Bắc Âu', '#F3F3F1', '#5E684E', '#D8D5CD', '#B88B38', '#3A3D40'),
    K('blush_cloud', 'Hồng đất nhạt', '#F4F0EC', '#C9A49B', '#F0E9E2', '#ECEAE4', '#9E736B', { cushion: 'boucle' }),
    K('teal_velvet', 'Xanh cổ vịt', '#E3E6E8', '#E6DFD1', '#9EA4A8', '#265359', '#1D4247', { cushion: 'velvet', runner: 'herring' }),
    K('kids_mint_butter', 'Bạc hà, vàng bơ', '#F3F5F4', '#9CC2B5', '#EFE2B8', '#DF9B78', '#EAE5D8', { sheet: 'pinstripe' }),
    K('kids_sky_peach', 'Xanh trời, hồng phấn', '#F5F5F5', '#9CB7CE', '#F0ECE4', '#DFB3B6', '#C6CCD1'),
  ];
  const FIN = { // hoàn thiện khung: loại bọc (uph) hoặc gỗ (wood)
    leather_champagne: ['uph', 'leather', '#DDD5C7', 'Da kem Champagne'], leather_cognac: ['uph', 'leather', '#8A4A28', 'Da Cognac'], leather_stone: ['uph', 'leather', '#7A7269', 'Da xám đá'], leather_black: ['uph', 'leather', '#1C1E21', 'Da đen'],
    boucle_cream: ['uph', 'boucle', '#E2DFD7', 'Bouclé xù kem'], felt_anthracite: ['uph', 'velvet', '#34383D', 'Nỉ Anthracite'], velvet_teal: ['uph', 'velvet', '#22484E', 'Nhung xanh cổ vịt'], linen_sand: ['uph', 'linen', '#D6CBB8', 'Linen cát'],
    oak: ['wood', 'wood', '#C8AE86', 'Sồi sáng'], walnut: ['wood', 'wood', '#4A3222', 'Óc chó trầm'], teak: ['wood', 'wood', '#7A4F2E', 'Gỗ tếch'], black: ['wood', 'wood', '#1D1F22', 'Gỗ sơn đen mờ'],
  };
  const PASTEL = { felt_pastel: ['uph', 'velvet', '#B9CBD6', 'Nỉ xanh pastel'], linen_grey: ['uph', 'linen', '#A9A59C', 'Linen xám'] };
  const FINISH = Object.assign({}, FIN, PASTEL);
  const UPH = Object.keys(FIN).filter((k) => FIN[k][0] === 'uph'), WOOD = Object.keys(FIN).filter((k) => FIN[k][0] === 'wood');
  const BRASS = ['brass', '#B59454'], STEEL = ['steel', '#1D2024'], ALU = ['alu', '#CFD5DA'];
  const SIZES = { king: 1.8, queen: 1.6, double: 1.4, single: 1.2 };

  // ───────────────────────────── 8. Catalog ─────────────────────────────
  const E = (id, name, group, mw, size, W, D, H, preset, finish, mats, x = {}) => Object.assign({ id, name, group, mattress: { width: mw, length: 2 }, defaultSize: size, sizes: ['king', 'queen', 'double', 'single'], size: { width: W, depth: D, height: H }, preset, finish, mats: mats || {} }, x);
  const CATALOG = [
    E('bed_masteri_channel', 'Masteri Channel-Tufted Luxury', 'master', 1.8, 'king', 1.96, 2.18, 1.18, 'masteri_champagne', 'leather_champagne', { metal: BRASS }),
    E('bed_bb_charles', 'B&B Italia Charles', 'master', 1.8, 'king', 1.92, 2.16, 0.96, 'hotel_crisp_navy', 'felt_anthracite', { metal: ALU }),
    E('bed_bb_husk', 'B&B Italia Husk Quilted', 'master', 1.8, 'king', 2.04, 2.24, 1.15, 'terracotta_oat', 'boucle_cream'),
    E('bed_bb_alys', 'B&B Italia Alys Saddle Leather', 'master', 1.8, 'king', 1.98, 2.22, 0.98, 'espresso_luxury', 'leather_stone', { metal: STEEL }),
    E('bed_flou_nathalie', 'Flou Nathalie Ribbon', 'master', 1.8, 'king', 1.94, 2.15, 1.02, 'sage_serenity', 'linen_sand'),
    E('bed_lago_air_floating', 'Lago Air Floating LED', 'master', 1.8, 'king', 1.94, 2.16, 1.00, 'hotel_crisp_navy', 'felt_anthracite'),
    E('bed_poliform_wing', 'Poliform Wingback Velvet', 'master', 1.8, 'king', 2.08, 2.20, 1.22, 'teal_velvet', 'velvet_teal', { metal: STEEL }),
    E('bed_japandi_tatami', 'Japandi Low Walnut Platform', 'wood_japandi', 1.8, 'king', 2.10, 2.26, 0.84, 'terracotta_oat', 'walnut'),
    E('bed_scandi_oak_slat', 'Scandinavian Solid Oak Spindle', 'wood_japandi', 1.6, 'queen', 1.72, 2.12, 1.02, 'nordic_olive', 'oak'),
    E('bed_indochine_cane', 'Indochine Rattan Cane & Teak', 'wood_japandi', 1.8, 'king', 1.92, 2.15, 1.14, 'sage_serenity', 'teak', { cane: ['cane', '#D5C09B'] }),
    E('bed_bamboletto_cloud', 'B&B Italia Bamboletto Cloud', 'wood_japandi', 1.8, 'king', 2.14, 2.32, 0.92, 'blush_cloud', 'boucle_cream'),
    E('bed_canopy_modern', 'Modern Slim Canopy Four-Poster', 'wood_japandi', 1.8, 'king', 1.90, 2.12, 2.15, 'espresso_luxury', 'linen_grey', { metal: STEEL }),
    E('bed_storage_drawer', '4-Drawer Storage Bed', 'smart_storage', 1.6, 'queen', 1.72, 2.14, 1.08, 'nordic_olive', 'felt_anthracite', { wood: ['wood', '#C8AE86'] }, { woodToo: true }),
    E('bed_corner_l_headboard', 'L-Shaped Corner Bedroom Bed', 'smart_storage', 1.4, 'double', 1.54, 2.12, 0.96, 'masteri_champagne', 'linen_sand'),
    E('bed_integrated_nightstand', 'Master Bed + Floating Nightstands', 'smart_storage', 1.8, 'king', 2.86, 2.18, 1.12, 'espresso_luxury', 'leather_champagne', { wood: ['wood', '#4A3222'] }, { woodToo: true }),
    E('bed_wall_panel_luxury', 'Wide Slat & Leather Panel Bed', 'smart_storage', 1.8, 'king', 2.76, 2.18, 1.35, 'teal_velvet', 'leather_stone', { wood: ['wood', '#C8AE86'], metal: BRASS }, { woodToo: true }),
    E('bed_kids_japandi_bunk', 'Japandi Solid Oak Bunk Bed', 'kids_plus1', 1.1, 'single', 1.28, 2.42, 1.76, 'kids_mint_butter', 'oak', { hole: ['lacquer', '#5A4A34'] }, { sizes: ['single'], preset2: 'kids_sky_peach' }),
    E('bed_kids_trundle', 'Pull-Out Trundle Kids Bed', 'kids_plus1', 1.2, 'single', 1.30, 2.10, 0.98, 'kids_sky_peach', 'felt_pastel', { wood: ['wood', '#C8AE86'], hole: ['lacquer', '#3A3126'] }, { woodToo: true }),
    E('bed_kids_house_frame', 'Montessori House-Frame Bed', 'kids_plus1', 1.2, 'single', 1.28, 2.08, 1.55, 'kids_mint_butter', 'oak'),
    E('bed_plus1_daybed', 'Multifunction +1 Sofa-Daybed', 'kids_plus1', 1.0, 'single', 1.06, 2.08, 0.78, 'terracotta_oat', 'walnut', { back: ['velvet', '#56646B'] }, { sizes: ['single'] }),
  ];
  for (const c of CATALOG) { const t = FINISH[c.finish][0]; c.finishes = [...new Set([c.finish, ...(t === 'uph' ? UPH : WOOD), ...(c.woodToo ? WOOD : [])])]; }
  const byId = new Map(CATALOG.map((c) => [c.id, c])), bedById = new Map(BEDDING.map((p) => [p.id, p]));
  const BED_CATALOG = CATALOG.map((c) => ({ id: c.id, name: c.name, group: c.group, mattress: { ...c.mattress }, size: { ...c.size }, defaultSize: c.defaultSize, sizes: c.sizes.slice(), beddingPreset: c.preset, upperBeddingPreset: c.preset2, frameFinish: c.finish, frameFinishes: c.finishes.slice(), hasLED: ['bed_lago_air_floating', 'bed_integrated_nightstand', 'bed_wall_panel_luxury'].includes(c.id) }));
  const BEDDING_PRESETS = BEDDING.map((p) => ({ id: p.id, name: p.name, colors: { ...p.colors } }));
  const FRAME_FINISHES = Object.keys(FINISH).map((id) => ({ id, name: FINISH[id][3], color: FINISH[id][2], part: FINISH[id][0] }));

  // ───────────────────────────── 9. API ─────────────────────────────
  const geoCache = new Map();
  let ao = null;
  /** Bóng tiếp xúc sàn: chữ nhật mờ viền. */
  function aoParts() {
    if (ao) return ao;
    const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const f = (q) => smooth(min(q, N - 1 - q) / (N * 0.2)); im.data[(y * N + x) * 4 + 3] = 178 * pow(f(x) * f(y), 0.85); }
    g.putImageData(im, 0, 0);
    const t = new T.CanvasTexture(c), geo = new T.PlaneGeometry(1, 1); geo.rotateX(-PI / 2);
    return ao = { t, geo, mat: new T.MeshBasicMaterial({ color: 0x000000, map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }) };
  }
  let halo = null;
  /** Quầng sáng 2700K hắt xuống sàn quanh giường bay: tấm cộng sáng, nhẹ hơn nhiều so với thêm đèn. */
  function haloParts() {
    if (halo) return halo;
    const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = min(x, y, N - 1 - x, N - 1 - y) / (N / 2), k = pow(smooth(q / 0.36), 1.6), i = (y * N + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255 * k; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0);
    return halo = new T.CanvasTexture(c);
  }
  const pick = (o, map, list, def, what, id) => { if (o === undefined || o === null) return def; if (map(o) && (!list || list.includes(o))) return o; console.warn('BedsLibrary: "' + id + '" không có ' + what + ' "' + o + '", dùng "' + def + '".' + (list ? ' Có: ' + list.join(', ') : '')); return def; };
  /**
   * @param {string} id  id trong BED_CATALOG
   * @param {{beddingPreset?: string, upperBeddingPreset?: string, frameFinish?: string, size?: 'king'|'queen'|'double'|'single',
   *          x?: number, y?: number, z?: number, rotY?: number, led?: boolean}} [options]
   *        (x, y, z): vị trí của giữa mép sau đáy đầu giường · rotY: radian · led: bật/tắt đèn (mặc định bật ở mẫu có LED)
   *        size đổi bề rộng đệm (1.8 / 1.6 / 1.4 / 1.2 m), phủ bì đổi theo; bỏ trống = cỡ gốc của mẫu
   * @returns {THREE.Group} userData: { collider, bed, setLED(on) }
   */
  function createBed(id, options) {
    const o = options || {}, c = byId.get(id);
    if (!c) throw new Error('BedsLibrary: không có mẫu giường "' + id + '". Các id hợp lệ: ' + CATALOG.map((k) => k.id).join(', '));
    const pid = pick(o.beddingPreset, (k) => bedById.has(k), null, c.preset, 'beddingPreset', id), p = bedById.get(pid);
    const p2 = bedById.get(pick(o.upperBeddingPreset, (k) => bedById.has(k), null, c.preset2 || pid, 'upperBeddingPreset', id));
    const fin = pick(o.frameFinish, (k) => FINISH[k], c.finishes, c.finish, 'frameFinish', id), size = pick(o.size, (k) => SIZES[k], c.sizes, c.defaultSize, 'size', id);
    const mw = size === c.defaultSize ? c.mattress.width : SIZES[size], W = Math.round((c.size.width + mw - c.mattress.width) * 1e4) / 1e4, D = c.size.depth, H = c.size.height, key = id + '|' + mw;
    let geo = geoCache.get(key);
    if (!geo) { const P = new Parts(id.length * 977 + id.charCodeAt(6)); B[id](P, { w: mw, l: c.mattress.length }, W, D, H); geoCache.set(key, geo = P.merge(W, D, H)); }
    const mats = Object.assign({ dark: ['lacquer', '#1B1A19'], glass: ['glass', '#DDE8EA'], stitch: ['stitch', '#E9DFCF'] }, c.mats);
    const main = FINISH[c.finish], f = FINISH[fin]; mats[main[0]] = main.slice(1, 3); mats[f[0]] = f.slice(1, 3);
    for (const [q, s] of [[p, ''], [p2, 'up_']]) { const C = q.colors, k = q.kinds; Object.assign(mats, { [s + 'sheet']: [k.sheet, C.sheet], [s + 'pillow']: ['cotton', C.sheet], [s + 'duvet']: [k.duvet, C.duvet], [s + 'fold']: [k.fold, C.fold], [s + 'cushion']: [k.cushion, C.cushion], [s + 'runner']: [k.runner, C.runner], [s + 'accent']: [k.runner, C.runner] }); }
    const mp = createMaterialPack(), g = new T.Group(); g.name = 'bed:' + id;
    let led = null;
    for (const slot in geo.slots) {
      const mat = slot === 'led' ? led = mp.material('led', '#FFCC88').clone() : mp.material(...mats[slot]);
      const m = new T.Mesh(geo.slots[slot], mat); m.name = slot; m.castShadow = m.receiveShadow = true;
      if (slot === 'led' || slot === 'glass') m.castShadow = false; // đèn và kính trong không đổ bóng đặc
      g.add(m);
    }
    const lights = geo.lights.map((q) => { const l = new T.PointLight(0xffffff, 0, 2.2, 2); l.color.set('#FFCC88'); if (!NEW_COLOR) l.color.convertSRGBToLinear(); l.position.fromArray(q); g.add(l); return l; });
    const A = aoParts(), s = new T.Mesh(A.geo, A.mat); s.name = 'contactAO'; s.scale.set(geo.aoW + 0.34, 1, D + 0.34); s.position.set(0, 0.002, D / 2); s.renderOrder = 1; g.add(s);
    let hm = null;
    if (geo.under) {
      hm = new T.MeshBasicMaterial({ map: haloParts(), transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); hm.color.set('#FFB566'); if (!NEW_COLOR) hm.color.convertSRGBToLinear();
      const q = new T.Mesh(A.geo, hm); q.name = 'floorGlow'; q.scale.set(W + 0.8, 1, D + 0.8); q.position.set(0, 0.004, D / 2); q.renderOrder = 2; g.add(q);
    }
    const setLED = (on) => { if (hm) { hm.opacity = on ? 0.32 : 0; g.getObjectByName('floorGlow').visible = !!on; } if (led) led.emissiveIntensity = on ? 1.5 : 0; lights.forEach((l) => { l.intensity = on ? 0.55 : 0; }); g.userData.bed.led = !!(on && led); };
    g.userData.collider = { width: W, depth: D, height: H, center: { x: 0, y: H / 2, z: D / 2 } };
    g.userData.bed = { id, name: c.name, group: c.group, beddingPreset: pid, frameFinish: fin, size, mattress: { width: mw, length: c.mattress.length } };
    g.userData.setLED = setLED; setLED(o.led !== false);
    g.position.set(o.x || 0, o.y || 0, o.z || 0); g.rotation.y = o.rotY || 0;
    return g;
  }
  /** Hình chữ nhật (AABB) giường chiếm trên sàn trong hệ tọa độ cảnh, đã tính vị trí và góc xoay. */
  function getFootprint(bed) {
    bed.updateWorldMatrix(true, false);
    const c = bed.userData.collider, b = new T.Box3(V(-c.width / 2, 0, 0), V(c.width / 2, c.height, c.depth)).applyMatrix4(bed.matrixWorld);
    return { x1: b.min.x, z1: b.min.z, x2: b.max.x, z2: b.max.z };
  }
  /** Giải phóng toàn bộ GPU cache (khi đóng tour). */
  function dispose() {
    geoCache.forEach((g) => { for (const k in g.slots) g.slots[k].dispose(); }); geoCache.clear();
    if (pack) pack.dispose(); if (ao) { ao.t.dispose(); ao.geo.dispose(); ao.mat.dispose(); ao = null; } if (halo) { halo.dispose(); halo = null; }
  }

  root.BedsLibrary = { VERSION: '1.0.0', BED_CATALOG, BEDDING_PRESETS, FRAME_FINISHES, createBed, createMaterialPack, getFootprint, dispose, _geoCache: geoCache };
})(typeof window !== 'undefined' ? window : globalThis);
