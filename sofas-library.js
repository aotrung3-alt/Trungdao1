/*!
 * sofas-library.js — 20 mẫu sofa 3D thủ tục cho Tour Nội Thất 3D (Three.js r128 trở lên, offline)
 *
 *   scene.add(SofasLibrary.createSofa('sofa_minotti_horizonte_l_325', { chaiseSide: 'right', x: 1, z: 2, rotY: Math.PI / 2 }));
 *
 * Quy ước: 1 unit = 1 m. GỐC (0,0,0) = GIỮA MÉP SAU LƯNG SOFA, TRÊN SÀN. Lưng áp tường tại z = 0, mặt ngồi quay về +Z.
 * chaiseSide: 'right' = vế dài nằm phía +X, tức bên PHẢI khi đứng đối diện nhìn vào sofa. 'left' = lật gương.
 * userData.collider  = { width, depth, height, center }: hộp bao cả sofa (chưa xoay)
 * userData.colliders = [ …cùng dạng ]: chữ L 2 hộp, chữ U 3 hộp, chừa trống khoảng đặt bàn trà; mẫu khác 1 hộp
 * Muốn hình chữ nhật trên sàn theo tọa độ cảnh (đã tính góc xoay): SofasLibrary.getFootprints(sofa) → [{ x1, z1, x2, z2 }]
 * Hình học, texture, vật liệu cache dùng chung: đừng dispose() từng sofa; đóng cả tour thì gọi SofasLibrary.dispose().
 * Kim loại (đồng, nhôm) cần scene.environment để có phản xạ.
 */
(function (root) {
  'use strict';
  const T = root.THREE;
  if (!T) throw new Error('sofas-library.js: cần nạp three.js trước (window.THREE).');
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
    const ring = (i, t, s, off, flat) => rings.push({ flat, p: pts[i].clone().addScaledVector(tan[i], off), n: nor[i], b: tan[i].clone().cross(nor[i]), t, s, v: len[i] + off });
    const caps = !closed && !o.sec, nc = o.capN || 3, capA = [...Array(nc)].map((_, i) => 90 - 90 * i / nc);
    const capR = (t) => (o.cap === undefined ? 0.5 : o.cap) * min(val(o.w, t), val(o.h === undefined ? o.w : o.h, t)) / 2;
    if (caps) for (const a of capA) ring(0, 0, cos(a * PI / 180), -capR(0) * sin(a * PI / 180), o.capN);
    if (caps && o.capN) ring(0, 0, 1, 0, 1); // mặt đầu trải vải phẳng, tách UV khỏi thân
    if (o.sec && !closed) ring(0, 0, 0, 0);
    for (let i = 0; i < N; i++) ring(i, L ? len[i] / L : 0, 1, 0);
    if (closed) { ring(0, 1, 1, 0); rings[rings.length - 1].v = L; }
    if (caps && o.capN) ring(N - 1, 1, 1, 0, 1);
    if (caps) for (const a of capA.slice().reverse()) ring(N - 1, 1, cos(a * PI / 180), capR(1) * sin(a * PI / 180), o.capN);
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
        if (r.flat) uv.push(q[0] * r.s, q[1] * r.s); else uv.push(u, r.v);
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
    const base = pos.length / 3, A = t > 0.04 ? [90, 65, 40, 20, 0, -20, -40, -65, -90] : [90, 40, 0, -40, -90], nA = A.length;
    loop.push(loop[0]);
    for (const [i, j, di, dj] of loop) {
      const e = j * nu + i, p = C[e], n = N[e], out = p.clone().sub(C[(j + dj) * nu + i + di]); out.addScaledVector(n, -out.dot(n)).normalize();
      for (const a of A) put(p.clone().addScaledVector(n, t / 2 * sin(a * PI / 180)).addScaledVector(out, t / 2 * cos(a * PI / 180)), i, j);
    }
    for (let q = 0; q < loop.length - 1; q++) for (let a = 0; a < nA - 1; a++) { const x = base + q * nA + a, y = x + nA; idx.push(x, x + 1, y, y, x + 1, y + 1); }
    return shade(orient(makeGeo(pos, uv, idx)));
  }
  const steps = (a, b, n) => [...Array(n + 1)].map((_, i) => lerp(a, b, i / n));

  /** Hộp bo theo 6 mặt phẳng giới hạn. */
  const bb = (x0, x1, y0, y1, z0, z1, r = 0.0015) => box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, abs(x1 - x0), abs(y1 - y0), abs(z1 - z0), r, { k: 1 });
  /** Hộp trơn 12 tam giác cho chi tiết rất nhỏ (phím, ruột sách). */
  const qb = (x, y, z, w, h, d) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
  function lathe(prof, x, y, z, segs = 28) {
    const g = new T.LatheGeometry(prof.map((p) => new T.Vector2(max(p[0], 1e-5), p[1])), segs).toNonIndexed();
    g.setIndex([...Array(g.attributes.position.count).keys()]); g.deleteAttribute('normal');
    shade(orient(g), 42); g.translate(x, y, z); return g;
  }
  const disc = (x, y, z, r, h, segs = 24) => lathe([[0, 0], [r, 0], [r, h], [0, h]], x, y, z, segs);
  /** Đa giác bo góc trên mặt phẳng XZ: pts = [[x, z, bán kính]…] → chuỗi điểm dày. */
  function rpoly(pts, k = 6) {
    const out = [], n = pts.length;
    pts.forEach((p, i) => {
      const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), r = p[2] || 0.003;
      const c = (u[0] * v[0] + u[1] * v[1]) / lu / lv, th = Math.acos(clamp(c, -1, 1)), d = min(r / Math.tan(th / 2), lu * 0.499, lv * 0.499), w = sin(th / 2);
      const A = [p[0] + u[0] / lu * d, p[1] + u[1] / lu * d], B1 = [p[0] + v[0] / lv * d, p[1] + v[1] / lv * d], K = r < 0.006 ? 2 : k;
      for (let j = 0; j <= K; j++) { const t = j / K, q0 = (1 - t) * (1 - t), q1 = 2 * t * (1 - t) * w, q2 = t * t, s = q0 + q1 + q2; out.push([(A[0] * q0 + p[0] * q1 + B1[0] * q2) / s, (A[1] * q0 + p[1] * q1 + B1[1] * q2) / s]); }
    });
    return out.filter((p, i) => { const q = out[(i + 1) % out.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-5; });
  }
  const rrect = (x0, x1, z0, z1, r) => rpoly([[x0, z0, r], [x1, z0, r], [x1, z1, r], [x0, z1, r]]);
  /** Biến đường bao thành mặt nan sọc (fluted): mỗi nan là một cung lồi. seg(p) = true thì mới tạo nan. */
  function flute(line, pitch, depth, keep, K = 5) {
    const c = [0], n = line.length; for (let i = 0; i < n; i++) c.push(c[i] + Math.hypot(line[(i + 1) % n][0] - line[i][0], line[(i + 1) % n][1] - line[i][1]));
    const L = c[n], N = Math.round(L / pitch), out = []; let j = 0;
    let ar = 0; for (let i = 0; i < n; i++) { const q = line[(i + 1) % n]; ar += line[i][0] * q[1] - q[0] * line[i][1]; }
    for (let i = 0; i < N * K; i++) {
      const s = i / (N * K) * L; while (c[j + 1] < s) j++;
      const a = line[j], b = line[(j + 1) % n], t = (s - c[j]) / (c[j + 1] - c[j]), l = c[j + 1] - c[j], h = depth * (sin((i % K) / K * PI) - 1) * sign(ar), p = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
      const o = keep && !keep(p) ? 0 : h; out.push([p[0] + (b[1] - a[1]) / l * o, p[1] - (b[0] - a[0]) / l * o]);
    }
    return out;
  }
  /**
   * Tấm ván theo đường bao XZ, tiết diện mép tùy ý.
   * prof: [[thụt vào, y]…] từ mặt dưới lên mặt trên · holes: lỗ tròn khoét ở mặt trên [{x, z, r, h}]
   * grain: 'x' | 'z' | 'y' = chiều thớ gỗ. UV luôn theo mét nên vân không bị kéo giãn.
   */
  function plate(line, prof, o = {}) {
    let ar = 0; const n = line.length;
    for (let i = 0; i < n; i++) { const q = line[(i + 1) % n]; ar += line[i][0] * q[1] - q[0] * line[i][1]; }
    if (ar < 0) line = line.slice().reverse();
    const nor = line.map((p, i) => {
      const a = line[(i + n - 1) % n], b = line[(i + 1) % n], e = [p[0] - a[0], p[1] - a[1]], f = [b[0] - p[0], b[1] - p[1]], le = Math.hypot(...e), lf = Math.hypot(...f);
      const u = [e[1] / le, -e[0] / le], v = [f[1] / lf, -f[0] / lf], m = [u[0] + v[0], u[1] + v[1]], k = 2 / max(0.9, m[0] * m[0] + m[1] * m[1]);
      return [m[0] * k, m[1] * k];
    });
    const per = [0]; for (let i = 0; i < n; i++) per.push(per[i] + Math.hypot(line[(i + 1) % n][0] - line[i][0], line[(i + 1) % n][1] - line[i][1]));
    const ring = (q) => line.map((p, i) => [p[0] - nor[i][0] * q[0], q[1], p[1] - nor[i][1] * q[0]]), R = prof.map(ring), pos = [], uv = [], gr = o.grain || 'x';
    const tri = (pts, side, us) => pts.forEach((p, i) => {
      pos.push(p[0], p[1], p[2]);
      if (side === 'cap') gr === 'x' || gr === 'y' ? uv.push(p[2], p[0]) : uv.push(p[0], p[2]);
      else if (gr === 'y') uv.push(us[i], p[1]); else side === 'x' ? uv.push(p[1], p[2]) : uv.push(p[1], p[0]);
    });
    for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = R[k][i], b = R[k][j], c = R[k + 1][i], d = R[k + 1][j], s = abs(b[2] - a[2]) > abs(b[0] - a[0]) ? 'x' : 'z';
      tri([a, c, b], s, [per[i], per[i], per[i + 1]]); tri([b, c, d], s, [per[i + 1], per[i], per[i + 1]]);
    }
    const holes = (o.holes || []).map((h) => [...Array(24)].map((_, i) => [h.x + h.r * cos(i / 12 * PI), h.z + h.r * sin(i / 12 * PI)]));
    const cap = (r, y, hs, up) => {
      const C = r.map((p) => new T.Vector2(p[0], p[2])), H = hs.map((h) => h.map((p) => new T.Vector2(p[0], p[1]))), all = C.concat(...H);
      for (const f of T.ShapeUtils.triangulateShape(C, H)) {
        let [a, b, c] = f.map((i) => all[i]); if (((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0) === up) [b, c] = [c, b];
        tri([a, b, c].map((q) => [q.x, y, q.y]), 'cap');
      }
    };
    cap(R[0], prof[0][1], [], false); const yT = prof[prof.length - 1][1]; cap(R[R.length - 1], yT, holes, true);
    holes.forEach((h, k) => { const y = yT - (o.holes[k].h || 0.014); h.forEach((p, i) => { const q = h[(i + 1) % 24]; tri([[p[0], y, p[1]], [q[0], y, q[1]], [p[0], yT, p[1]]], 'z'); tri([[q[0], y, q[1]], [q[0], yT, q[1]], [p[0], yT, p[1]]], 'z'); }); });
    return shade(makeGeo(pos, uv, [...Array(pos.length / 3).keys()]), o.crease || 40);
  }
  /** Tiết diện mép ván: 'soft' = vát nhỏ 2 cạnh, 'round' = bo nửa tròn, 'swiss' = vát 45° cạnh dưới. */
  function edge(kind, y0, y1, k) {
    const t = y1 - y0;
    if (kind === 'swiss') { const c = k || t * 0.62; return [[c, y0], [0.0005, y0 + c], [0, y0 + c + 0.0012], [0, y1 - 0.002], [0.0006, y1 - 0.0006], [0.002, y1]]; }
    if (kind === 'round') { const r = min(k || t / 2, t / 2 - 0.0002), a = [[r, y0]]; for (const d of [30, 60, 90]) a.push([r - r * sin(d * PI / 180), y0 + r - r * cos(d * PI / 180)]); for (const d of [0, 30, 60, 90]) a.push([r - r * cos(d * PI / 180), y1 - r + r * sin(d * PI / 180)]); return a; }
    const c = k || 0.0022; return [[c, y0], [c * 0.3, y0 + c * 0.3], [0, y0 + c], [0, y1 - c], [c * 0.3, y1 - c * 0.3], [c, y1]];
  }

  /** Gom chi tiết theo slot vật liệu rồi trộn: mỗi slot 1 mesh. */
  class Parts {
    constructor(seed) { this.slots = {}; this.rand = rng(seed); this.feet = []; this.warp = null; this.mx = null; }
    add(slot, ...geos) {
      const key = slot;
      for (const g of geos) {
        if (this.warp) { const p = g.attributes.position, v = V(0, 0, 0); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); this.warp(v); p.setXYZ(i, v.x, v.y, v.z); } shade(g); }
        if (this.mx) g.applyMatrix4(this.mx);
        const u = g.attributes.uv, du = this.rand(), dv = this.rand(); for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) + du, u.getY(i) + dv); // lệch vân để các tấm không trùng vân
        (this.slots[key] = this.slots[key] || []).push(g);
      }
      return this;
    }
    /** Chi tiết nhỏ tô màu theo đỉnh: gộp mọi màu vào 1 lần vẽ. */
    paint(hex, ...geos) { const c = new T.Color(hex); if (!NEW_COLOR) c.convertSRGBToLinear(); geos.forEach((g) => { g.tint = c; }); return this.add('paint', ...geos); }
    /** Dựng trong hệ trục cục bộ rồi đặt vào vị trí (x, z) xoay ry. */
    at(x, z, ry, fn) { this.mx = new T.Matrix4().makeRotationY(ry).setPosition(x, 0, z); fn(); this.mx = null; }
    /** Bóng gầm sofa: sát sàn thì ôm khít, chân cao thì lan rộng. */
    shadow(x0, x1, z0, z1, g) { const e = 0.16 + g * 0.5; this.feet.push([(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0 + e, z1 - z0 + e]); }
    foot(x, z, w, d) { this.feet.push([x, z, w, d]); }
    /** size = [W, D, H]: khớp phủ bì đúng số đo; bỏ trống = giữ nguyên (phụ kiện). flip = lật gương trái/phải. */
    merge(size, flip) {
      const s = V(1, 1, 1), slots = {}, fx = flip ? -1 : 1; let cx = 0, z0 = 0;
      if (size) {
        const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9), p = V(0, 0, 0);
        for (const g of Object.values(this.slots).flat()) { const a = g.attributes.position; for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i); lo.min(p); hi.max(p); } }
        s.set(size[0] / (hi.x - lo.x), size[2] / hi.y, size[1] / (hi.z - lo.z)); cx = (hi.x + lo.x) / 2; z0 = lo.z;
      }
      for (const k in this.slots) {
        let nv = 0, ni = 0; for (const g of this.slots[k]) { nv += g.attributes.position.count; ni += g.index.count; }
        const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), col = this.slots[k][0].tint ? new Float32Array(nv * 3) : null;
        let v = 0, q = 0;
        for (const g of this.slots[k]) {
          const a = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
          for (let i = 0; i < a.count; i++) {
            const j = (v + i) * 3; pos[j] = (a.getX(i) - cx) * s.x * fx; pos[j + 1] = a.getY(i) * s.y; pos[j + 2] = (a.getZ(i) - z0) * s.z;
            nor[j] = n.getX(i) * fx; nor[j + 1] = n.getY(i); nor[j + 2] = n.getZ(i); uv[(v + i) * 2] = u.getX(i); uv[(v + i) * 2 + 1] = u.getY(i);
            if (col) { col[j] = g.tint.r; col[j + 1] = g.tint.g; col[j + 2] = g.tint.b; }
          }
          const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { idx[q++] = ix[i] + v; idx[q++] = ix[i + (flip ? 2 : 1)] + v; idx[q++] = ix[i + (flip ? 1 : 2)] + v; }
          v += a.count; g.dispose();
        }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2));
        if (col) g.setAttribute('color', new T.BufferAttribute(col, 3));
        g.setIndex(new T.BufferAttribute(idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); slots[k] = g;
      }
      return { slots, feet: this.feet.map((f) => [f[0] * fx, ...f.slice(1)]), fit: [s.x, s.y, s.z, cx, z0] };
    }
  }

  // ───────────────────────────── 3. Vật liệu PBR ─────────────────────────────
  let pack = null;
  /** Sinh texture canvas một lần rồi dùng chung. Map là ảnh xám trung tính, nhân với màu của vật liệu. */
  function createMaterialPack() {
    if (pack) return pack;
    const textures = [], mats = new Map();
    const canvas = (w, h, bg) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = bg; g.fillRect(0, 0, w, h); return g; };
    const grey = (v, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
    const tex = (g, tu, tv, srgb) => {
      const t = new T.CanvasTexture(g.canvas);
      t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / tu, 1 / tv); t.anisotropy = 8;
      if (srgb) { if (NEW_COLOR) t.colorSpace = T.SRGBColorSpace; else t.encoding = T.sRGBEncoding; }
      textures.push(t); return t;
    };
    /** Hệ số bù để màu trung bình sau khi nhân map vẫn đúng mã hex yêu cầu. */
    const gain = (g) => { const d = g.getImageData(0, 0, g.canvas.width, g.canvas.height).data; let s = 0, n = 0; for (let i = 0; i < d.length; i += 64) { s += pow(d[i] / 255, 2.2); n++; } return n / s; };
    const lazy = (fn) => { let v; return () => v || (v = fn()); };
    const wrapDraw = (g, W, H, fn) => { for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) { g.save(); g.translate(ox, oy); fn(); g.restore(); } };
    const sets = {
      wood: lazy(() => { // gỗ xẻ tiếp tuyến: vân núi (cathedral) dài theo thớ + tia và lỗ mạch mảnh; 1 ô = 0,6 × 1,7 m
        const N = 1024, R = rng(11), m = canvas(N, N, '#fff'), b = canvas(N, N, '#fff'), A = m.getImageData(0, 0, N, N), Q = b.getImageData(0, 0, N, N), K = 2 * PI / N;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const u = x * K, v = y * K, wob = 0.05 * sin(2 * v + 3 * u) + 0.03 * sin(5 * v - 2 * u + 1) + 0.012 * sin(11 * v + 7 * u);
          const f = 7.5 * (cos(u + 0.35 * sin(v)) + 0.32 * sin(v + 0.6) + 0.16 * cos(2 * u + 1.3) + wob) + 40, r = f - Math.floor(f), ring = r < 0.82 ? r / 0.82 : (1 - r) / 0.18;
          const g = 236 - 46 * pow(ring, 2.2) + 7 * sin(3 * u + v) + (R() - 0.5) * 8, i = (y * N + x) * 4;
          A.data[i] = A.data[i + 1] = A.data[i + 2] = g; Q.data[i] = Q.data[i + 1] = Q.data[i + 2] = 200 - 60 * pow(ring, 3);
        }
        m.putImageData(A, 0, 0); b.putImageData(Q, 0, 0);
        for (let i = 0; i < 5200; i++) { const x = R() * N, y = R() * N, l = 8 + R() * R() * 90, d = R() < 0.78; m.fillStyle = d ? grey(70, 0.07 + R() * 0.16) : grey(255, 0.08 + R() * 0.12); m.fillRect(x, y, R() < 0.8 ? 1 : 2, l); if (d) { b.fillStyle = grey(40, 0.25); b.fillRect(x, y, 1, l); } }
        return { map: tex(m, 0.6, 1.7, true), bumpMap: tex(b, 0.6, 1.7), k: gain(m) };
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
      velvet: lazy(() => { // tuyết nhung / nỉ: hạt mịn + mảng vuốt lệch chiều
        const N = 512, R = rng(17), m = canvas(N, N, grey(214)), b = canvas(N, N, grey(128));
        for (let i = 0; i < 70; i++) { const x = R() * N, y = R() * N, r = 40 + R() * 90, v = R() < 0.5 ? 255 : 150; wrapDraw(m, N, N, () => { const q = m.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, grey(v, 0.16)); q.addColorStop(1, grey(v, 0)); m.fillStyle = q; m.fillRect(x - r, y - r, 2 * r, 2 * r); }); }
        for (let i = 0; i < 26000; i++) { const x = R() * N, y = R() * N, v = R() * 255; m.fillStyle = grey(v, 0.07); m.fillRect(x, y, 1, 3); b.fillStyle = grey(v, 0.3); b.fillRect(x, y, 1, 3); }
        return { map: tex(m, 0.5, 0.5, true), bumpMap: tex(b, 0.5, 0.5), k: gain(m) };
      }),
      knit: lazy(() => { // len đan to: các cột mũi chữ V
        const N = 512, C = 8, s = N / C, m = canvas(N, N, grey(168)), b = canvas(N, N, grey(30)), R = rng(23);
        for (const g of [m, b]) for (let i = 0; i < C; i++) for (let j = -1; j <= 16; j++) for (const k of [-1, 1]) {
          const x = (i + 0.5 + k * 0.23) * s, y = j * 32 + 16;
          g.save(); g.translate(x, y); g.rotate(k * -0.5);
          const q = g.createRadialGradient(-3, -4, 1, 0, 0, 27), hi = g === m ? 250 : 255, lo = g === m ? 196 : 60;
          q.addColorStop(0, grey(hi)); q.addColorStop(0.55, grey(lerp(lo, hi, 0.75))); q.addColorStop(1, grey(lo)); g.fillStyle = q;
          g.beginPath(); g.ellipse(0, 0, 14, 27, 0, 0, 2 * PI); g.fill();
          g.strokeStyle = grey(g === m ? 120 : 60, 0.35); g.lineWidth = 1.5; for (let f = -8; f <= 8; f += 5) { g.beginPath(); g.moveTo(f, -22); g.quadraticCurveTo(f + 4, 0, f, 22); g.stroke(); }
          g.restore();
        }
        return { map: tex(m, 0.085, 0.085, true), bumpMap: tex(b, 0.085, 0.085), k: gain(m) };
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
      stone: lazy(() => { // ceramic trắng vân mây
        const N = 1024, R = rng(77), m = canvas(N, N, grey(244)); m.lineCap = 'round';
        for (let i = 0; i < 60; i++) { const x = R() * N, y = R() * N, r = 90 + R() * 200; for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { const q = m.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); q.addColorStop(0, grey(i % 3 ? 205 : 255, 0.13)); q.addColorStop(1, grey(220, 0)); m.fillStyle = q; m.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r); } }
        for (let i = 0; i < 16; i++) {
          let x = R() * N, y = R() * N, a = 0.7 + R() * 0.5; const p = [[x, y]]; for (let k = 0; k < 50; k++) { a += (R() - 0.5) * 0.5; a = lerp(a, 0.9, 0.08); x += cos(a) * 16; y += sin(a) * 16; p.push([x, y]); }
          for (const [w, al] of [[14, 0.035], [5, 0.07], [1.3, 0.3]]) for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { m.strokeStyle = grey(125, al * (0.4 + 0.6 * (i % 4 ? 0.5 : 1))); m.lineWidth = w; m.beginPath(); p.forEach((q, k) => (k ? m.lineTo(q[0] + ox, q[1] + oy) : m.moveTo(q[0] + ox, q[1] + oy))); m.stroke(); }
        }
        return { map: tex(m, 0.95, 0.95, true), k: gain(m) };
      }),
    };
    // loại → [bộ texture, thông số PBR]
    const cloth = (set, bump, r) => [set, { roughness: r, metalness: 0, bumpScale: bump }];
    const kinds = {
      fabric: cloth('linen', 0.0011, 0.88), rawlinen: cloth('linen', 0.0024, 0.9), linen: cloth('linen', 0.0016, 0.9), boucle: cloth('boucle', 0.0024, 0.94), velvet: cloth('velvet', 0.0012, 0.78), nubuck: cloth('velvet', 0.0009, 0.62), knit: cloth('knit', 0.0022, 0.95),
      leather: ['leather', { roughness: 0.41, metalness: 0.03, bumpScale: 0.0009 }], stitch: ['stitch', { roughness: 0.7, metalness: 0, alphaTest: 0.4 }],
      wood: ['wood', { roughness: 0.62, metalness: 0, bumpScale: 0.0016 }], lacquer: [null, { roughness: 0.7, metalness: 0 }], stone: ['stone', { roughness: 0.28, metalness: 0 }],
      steel: [null, { roughness: 0.48, metalness: 0.45 }], metal: ['brushed', { roughness: 0.3, metalness: 0.82, bumpScale: 0.0002 }], brass: ['brushed', { roughness: 0.28, metalness: 0.86, bumpScale: 0.0003 }], chrome: [null, { roughness: 0.16, metalness: 0.92 }],
      paint: [null, { roughness: 0.6, metalness: 0.02, vertexColors: true }],
    };
    function material(kind, hex) {
      const key = kind + hex; let m = mats.get(key);
      if (m) return m;
      if (!kinds[kind]) throw new Error('SofasLibrary: không có vật liệu "' + kind + '"');
      const [set, props] = kinds[kind], s = set ? sets[set]() : { k: 1 };
      m = new T.MeshStandardMaterial(props);
      m.color.set(hex); if (!NEW_COLOR) m.color.convertSRGBToLinear();
      m.color.multiplyScalar(s.k);
      for (const k of ['map', 'bumpMap', 'alphaMap']) if (s[k]) m[k] = s[k];
      m.name = 'sofa:' + kind + ':' + hex;
      mats.set(key, m); return m;
    }
    pack = { material, kinds: Object.keys(kinds), textures, dispose() { textures.forEach((t) => t.dispose()); mats.forEach((m) => m.dispose()); mats.clear(); pack = null; } };
    return pack;
  }

  // ───────────────────────────── 4. Đệm, viền may, rút múi ─────────────────────────────
  const RAD = PI / 180, gauss = (d, s) => Math.exp(-d * d / (s * s));
  /** Nếp nhăn tần số thấp + vài nếp gấp sắc của da / vải bọc, biên độ chuẩn hóa quanh ±1. */
  const crease = (a, b, s) => 0.42 * sin(6.1 * a + 2.7 * b + s) + 0.3 * sin(9.3 * b - 4.1 * a + 2.3 * s) - 0.75 * pow(1 - abs(sin(3.3 * a + 1.9 * b + 0.5 * sin(5 * b + s) + s)), 7) - 0.55 * pow(1 - abs(sin(2.3 * b - 2.9 * a + 0.6 * sin(4 * a) + 1.7 * s)), 8);
  /** Chia đều một đường khép kín / hở theo bước. */
  function resample(p, step, closed) {
    const q = closed ? p.concat([p[0]]) : p, L = [0]; for (let i = 1; i < q.length; i++) L.push(L[i - 1] + q[i].distanceTo(q[i - 1]));
    const n = max(2, Math.round(L[L.length - 1] / step)), out = []; let j = 0;
    for (let i = 0; i < (closed ? n : n + 1); i++) { const s = i / n * L[L.length - 1]; while (j < q.length - 2 && L[j + 1] < s) j++; out.push(q[j].clone().lerp(q[j + 1], (s - L[j]) / (L[j + 1] - L[j] || 1))); }
    return out;
  }
  /** Chia nhỏ các cạnh dài của đường khép kín, giữ nguyên góc bo. */
  const densify = (p, step) => p.flatMap((a, i) => { const b = p[(i + 1) % p.length], n = max(1, Math.round(a.distanceTo(b) / step)); return steps(0, 1, n).slice(0, -1).map((t) => a.clone().lerp(b, t)); });
  /**
   * Đệm điêu khắc: hộp bo mềm 12 cạnh, phồng tâm, nhăn nhẹ, có viền may.
   * o: { x0,x1,y0,y1,z0,z1 } · r: bán kính bo · c: độ phồng · a: biên độ nhăn · m: mặt chính 'y' (ngồi) | 'z' (tựa)
   * pipe: 'cord' viền gân tròn | 'raw' mép may lộn ra ngoài | null · tufts: [[u, v]…] điểm rút múi theo mét từ tâm mặt chính
   */
  function cush(P, o) {
    const w = o.x1 - o.x0, h = o.y1 - o.y0, d = o.z1 - o.z0, r = min(o.r || 0.055, w / 2.05, h / 2.05, d / 2.05), c = o.c === undefined ? 0.02 : o.c, a = o.a === undefined ? 0.005 : o.a, s = o.seed || (o.x0 * 7.3 + o.z0 * 3.1 + 5), Z = o.m === 'z', st = o.step || 0.075, tf = o.tufts, td = o.td || 0.035;
    const def = (p) => {
      const u = clamp(p.x / w * 2, -1, 1), v = clamp(p.y / h * 2, -1, 1), q = clamp(p.z / d * 2, -1, 1), cu = cos(u * PI / 2), cv = cos(v * PI / 2), cq = cos(q * PI / 2), x = p.x, y = p.y, z = p.z;
      if (Z) {
        const f = smooth(abs(q)) * sign(q), b = pow(max(0, cu * cv), 0.7);
        let k = c * b + a * crease(x, y, s) * pow(max(0, cu * cv), 0.3);
        if (tf) k -= tuft(tf, x, y, td); p.z += f * (q > 0 ? k : 0.4 * c * b); p.y += (v > 0 ? 0.35 * c * cu : 0) * abs(v) + 0.5 * a * sin(8 * x + s) * max(0, v); p.x += sign(u) * 0.3 * c * cv * u * u;
      } else {
        const f = v > 0 ? 1 : -0.25, b = pow(max(0, cu * cq), 0.7);
        let k = c * b + a * crease(x, z, s) * pow(max(0, cu * cq), 0.3);
        if (tf) k -= tuft(tf, x, z, td); p.y += f * smooth(abs(v)) * k; p.z += sign(q) * q * q * cv * (0.4 * c + 0.4 * a * sin(9 * x + 2 * s)); p.x += sign(u) * u * u * cv * 0.3 * c;
      }
      return p;
    };
    const cell = (l) => clamp(Math.round(l / st), 1, 24), g = [rbox(w, h, d, r, { k: o.k || 3, n: [cell(w - 2 * r), Z ? cell(h - 2 * r) : max(1, Math.round((h - 2 * r) / 0.1)), Z ? 1 : cell(d - 2 * r)], f: def })];
    if (o.pipe) {
      const e = r * 0.293, R = r * 0.72, H1 = Z ? h : d, t = (Z ? d : h) / 2 - e;
      for (const sg of o.pipes || [1, -1]) {
        const L = densify(rpoly([[-w / 2 + e, -H1 / 2 + e, R], [w / 2 - e, -H1 / 2 + e, R], [w / 2 - e, H1 / 2 - e, R], [-w / 2 + e, H1 / 2 - e, R]], 5).map((p) => (Z ? V(p[0], p[1], sg * t) : V(p[0], sg * t, p[1]))), 0.09);
        const n = L.map((p) => { const i = V(clamp(p.x, r - w / 2, w / 2 - r), clamp(p.y, r - h / 2, h / 2 - r), clamp(p.z, r - d / 2, d / 2 - r)); return p.clone().sub(i).normalize(); });
        L.forEach(def);
        if (o.pipe === 'raw') { L.forEach((p, i) => p.addScaledVector(n[i], 0.004)); g.push(sweep(L, { closed: true, up: n, w: 0.0036, h: 0.015, e: 5, radial: 6 })); } else g.push(sweep(L, { closed: true, up: n, w: 0.0105, radial: 6 }));
      }
    }
    const M = [(o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, (o.z0 + o.z1) / 2, o.rx || 0, o.ry || 0, o.rz || 0];
    if (tf) for (const [u, v] of tf) { const p = Z ? V(u, v, d / 2) : V(u, h / 2, v); def(p); g.push(button(p, Z ? V(0, 0, 1) : UP)); }
    g.forEach((q) => move(q, ...M)); P.add(o.slot || 'body', ...g);
  }
  /** Hố rút múi: lõm sâu tại cúc + rãnh gấp nối các cúc với nhau và ra mép. */
  function tuft(T0, x, y, depth) {
    let k = 0; for (const [u, v] of T0) { const dx = x - u, dy = y - v, d = Math.hypot(dx, dy); k = max(k, depth * gauss(d, 0.075) + 0.014 * max(gauss(dx, 0.02), gauss(dy, 0.02)) * gauss(d, 0.3)); }
    return k;
  }
  /** Cúc bọc. */
  function button(p, n, r = 0.013) { const g = new T.SphereGeometry(r, 10, 5, 0, 2 * PI, 0, PI / 2); g.scale(1, 0.55, 1); g.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(UP, n))); g.translate(p.x + n.x * 0.001, p.y + n.y * 0.001, p.z + n.z * 0.001); return g; }
  /** Khối đệm theo đường bao tự do (bầu tròn mép), đường bao phải là hình sao quanh tâm. */
  function blob(line, y0, y1, r, o = {}) {
    const M = line.length, cx = line.reduce((a, p) => a + p[0], 0) / M, cz = line.reduce((a, p) => a + p[1], 0) / M, c = o.c || 0, a = o.a || 0, s = o.seed || 1, pos = [], uv = [], idx = [], lay = [], K = o.rings || 7;
    r = min(r, (y1 - y0) / 2.02);
    const rad = line.map((p) => Math.hypot(p[0] - cx, p[1] - cz)), rm = min(...rad);
    for (let i = 0; i <= K; i++) lay.push([1 - pow(i / K, 0.85), y1, 1, r]); lay.reverse(); lay.length = 0;
    for (let i = 0; i <= K; i++) lay.push([(1 - r / rm) * i / K, y1, 1]);
    for (const d of [30, 60, 90]) lay.push([1 - (r - r * sin(d * RAD)) / rm, y1 - r + r * cos(d * RAD), 0.5]);
    for (const d of [90, 60, 30, 0]) lay.push([1 - (r - r * sin(d * RAD)) / rm, y0 + r - r * cos(d * RAD), 0]); lay.push([0, y0, 0]);
    for (const [k, y, top] of lay) for (let j = 0; j <= M; j++) {
      const q = line[j % M], x = cx + (q[0] - cx) * k, z = cz + (q[1] - cz) * k;
      pos.push(x, y + (top ? top * (c * pow(cos(min(1, k) * PI / 2), 0.8) + a * crease(x, z, s) * (1 - k * k * k)) : 0), z); const dn = y1 - y, nl = rad[j % M] || 1; uv.push(x + (q[0] - cx) / nl * dn, z + (q[1] - cz) / nl * dn);
    }
    for (let i = 0; i < lay.length - 1; i++) for (let j = 0; j < M; j++) { const A = i * (M + 1) + j, B1 = A + M + 1; if (i) idx.push(A, A + 1, B1); if (i < lay.length - 2) idx.push(A + 1, B1 + 1, B1); }
    return shade(orient(makeGeo(pos, uv, idx)));
  }
  const smoothLine = (pts, n) => curve(pts.map((p) => V(p[0], 0, p[1])), n, true).map((p) => [p.x, p.z]);

  // ───────────────────────────── 5. Khung sofa văng, chữ L, chữ U ─────────────────────────────
  const post = (P, slot, x, z, h, w, d = w) => { P.add(slot, bb(x - w / 2, x + w / 2, 0, h, z - d / 2, z + d / 2, 0.002)); };
  /** Chân đúc chữ L ngược: thanh ngang đỡ khung + bản đứng. */
  function legL(P, slot, x, z, h, sx, sz) {
    P.add(slot, bb(x - 0.007, x + 0.007, 0, h, z - 0.035, z + 0.035, 0.002), bb(x + sx * 0.007, x + sx * 0.13, h - 0.012, h, z - 0.035, z + 0.035, 0.002)); void sz;
  }
  /** W, D, H phủ bì; các thông số còn lại xem từng mẫu. */
  function sofa(P, c) {
    const { W, H, S } = c, D = c.D, dm = c.dm || D, L = c.L, cw = c.cw || 0, g = c.g, X = W / 2, aL = c.aL, aR = c.aR === undefined ? aL : c.aR, xa = -X + (aL ? aL.w : 0), xb = X - (aR ? aR.w : 0), st = c.st, bt = c.bt, yb = S - st + 0.02, cr = c.c === undefined ? 0.02 : c.c, am = c.a === undefined ? 0.005 : c.a, left = c.x0 === undefined ? -X : c.x0;
    const xL = max(left, xa), base = { r: c.br || 0.02, c: 0, a: am * 0.3, step: 0.16, k: 2 };
    // khung đáy: dừng trong lòng tay vịn để không lộ dưới mép bo
    const b0 = aL ? -X + aL.w * 0.45 : left + 0.006, b1 = aR ? X - aR.w * 0.45 : X - 0.006;
    P.add('body', box((b0 + b1) / 2, (g + yb) / 2, dm / 2, b1 - b0, yb - g, dm - 0.03, base.r, { k: 2, n: [8, 1, 3] }));
    const wings = L === 'both' ? [1, -1] : L ? [1] : [];
    for (const s of wings) P.add('body', box(s * (X - cw / 2), (g + yb) / 2, (dm - 0.1 + D) / 2 - 0.008, cw - 0.012, yb - g, D - dm + 0.1 - 0.016, base.r, { k: 2, n: [4, 1, 4] }));
    // lưng khung + tay vịn
    P.add('body', box((xL + xb) / 2, (g + c.bh) / 2, bt / 2, xb - xL + 0.01, c.bh - g, bt, c.bkr || min(0.045, bt / 2.1), { k: 3, n: [8, 2, 1] }));
    for (const [s, q] of [[-1, aL], [1, aR]]) if (q) { const x0 = s < 0 ? -X : X - q.w; cush(P, { x0, x1: x0 + q.w, y0: g, y1: q.h, z0: 0, z1: q.d || dm, r: q.r, c: q.c === undefined ? 0.008 : q.c, a: am * 0.6, pipe: q.pipe, pipes: [1], k: 3, step: 0.1, seed: s + 4 }); }
    // đệm ngồi
    const sx0 = L === 'both' ? -X + cw : xL, sx1 = L ? X - cw : xb, gp = 0.003, seat = (x0, x1, z1, i) => cush(P, { x0: x0 + gp, x1: x1 - gp, y0: S - st, y1: S - cr * 0.8, z0: bt - 0.01, z1, r: c.r || 0.05, c: cr, a: am, pipe: c.pipe, seed: i * 2.7 + 1, k: 3 });
    for (let i = 0; i < c.n; i++) seat(lerp(sx0, sx1, i / c.n), lerp(sx0, sx1, (i + 1) / c.n), dm, i);
    for (const s of wings) { const x1 = s > 0 ? xb : -xa; seat(min(s * (X - cw), s * x1), max(s * (X - cw), s * x1), D, 7 + s); }
    // đệm lưng
    const le = (c.lean || 10) * RAD, back = (x0, x1, y0, y1, t, z, i, r) => { const h = y1 - y0; cush(P, { x0: x0 + gp, x1: x1 - gp, y0, y1, z0: z + h / 2 * sin(le), z1: z + h / 2 * sin(le) + t, r: r || c.r2 || 0.065, c: cr * 1.3, a: am * 1.2, m: 'z', pipe: c.pipe, rx: -le, seed: i * 3.1 + 2, k: 3 }); };
    const cols = []; for (let i = 0; i < c.nb; i++) cols.push([lerp(sx0, sx1, i / c.nb), lerp(sx0, sx1, (i + 1) / c.nb)]);
    for (const s of wings) { const x1 = s > 0 ? xb : -xa; cols.push([min(s * (X - cw), s * x1), max(s * (X - cw), s * x1)]); }
    cols.forEach(([p, q], i) => { back(p, q, S - 0.035, c.ht || H - 0.012, c.bct, bt - 0.012, i); if (c.b2) back(p + 0.02, q - 0.02, S - 0.02, c.b2.h, c.b2.t, bt + c.bct * 0.8, i + 9, 0.06); });
    // vị trí chân
    const zs = [0.1, dm - 0.1], xs = [left + 0.14, X - 0.14]; if (X - left > 2) xs.splice(1, 0, (left + (L ? X - cw : X)) / 2);
    const legs = []; xs.forEach((x, i) => zs.forEach((z, j) => { if (!(L && i === xs.length - 1 && j)) legs.push([x, z, i === xs.length - 1 ? -1 : 1, j ? -1 : 1]); })); for (const s of wings) legs.push([s * (X - 0.14), D - 0.12, -s, -1], [s * (X - cw + 0.14), D - 0.12, s, -1]);
    if (c.leg) legs.forEach((q) => { c.leg(...q); P.foot(q[0], q[1], 0.17, 0.17); });
    P.shadow(left, X, 0, dm, g); for (const s of wings) P.shadow(s * (X - cw / 2) - cw / 2, s * (X - cw / 2) + cw / 2, dm - 0.05, D, g);
    return { xa, xb, sx0, sx1, X, dm };
  }
  /** Bệ đế thụt vào theo mặt bằng chữ I / L / U. */
  function plinth(P, slot, c, y0, y1, ins, r = 0.004) {
    const X = c.W / 2, dm = c.dm || c.D, D = c.D, w = c.cw, q = ins, l = c.L === 'both' ? [[-X + q, q], [X - q, q], [X - q, D - q], [X - w + q, D - q], [X - w + q, dm - q], [-X + w - q, dm - q], [-X + w - q, D - q], [-X + q, D - q]] : c.L ? [[-X + q, q], [X - q, q], [X - q, D - q], [X - w + q, D - q], [X - w + q, dm - q], [-X + q, dm - q]] : [[-X + q, q], [X - q, q], [X - q, D - q], [-X + q, D - q]];
    P.add(slot, plate(rpoly(l.map((p) => [...p, 0.02])), edge('soft', y0, y1, min(r, (y1 - y0) / 3))));
  }
  /** Đường chỉ nổi chạy theo chuỗi điểm. */
  const stitch = (P, pts, up, slot = 'stitch') => P.add(slot, sweep(pts, { up, w: 0.003, h: 0.0016, radial: 5 }));

  // ───────────────────────────── 6. Gối ôm và chăn vắt, tự bám theo bề mặt ghế ─────────────────────────────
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

  const BOOKS = ['#7A3B2E', '#2E3F4F', '#C7B79C', '#59604A', '#A0774A', '#D8D2C6', '#3A3634', '#8C8F93'];
  /** 3–5 cuốn sách bìa cứng đứng, cuốn cuối nghiêng tựa vào. */
  function books(P, x, y, z0, n, seed, hMax = 0.26) {
    const R = rng(seed);
    for (let i = 0; i < n; i++) {
      const t = 0.018 + R() * 0.02, h = min(hMax, 0.19 + R() * 0.07), d = min(0.17, h * 0.72), lean = i === n - 1 ? 0.2 : 0, w = t * cos(lean) + h * sin(lean), c = BOOKS[(seed + i * 3) % 8];
      const cover = [box(-t / 2 + 0.0013, 0, 0, 0.0026, h, d, 0.0008, { k: 1 }), box(t / 2 - 0.0013, 0, 0, 0.0026, h, d, 0.0008, { k: 1 }), box(0, 0, d / 2 - 0.0013, t, h, 0.0026, 0.001, { k: 1 })], page = qb(0, 0, -0.003, t - 0.005, h - 0.008, d - 0.008);
      const label = qb(0, h * 0.2, d / 2 + 0.0002, t * 0.62, h * 0.24, 0.0006);
      for (const g of [...cover, page, label]) { move(g, 0, 0, 0, 0, 0, lean); g.translate(x + w / 2, y + (h * cos(lean) + t * sin(lean)) / 2 + 0.0002, z0 + d / 2); }
      P.paint(c, ...cover); P.paint('#EDE6D6', page); P.paint('#CDB98E', label); x += w + 0.0012;
    }
    return x;
  }
  /** Bản đồ bề mặt của sofa đã dựng: top(x,z) = cao nhất, front(x,y) = nhô ra trước nhất, side(z,y) = nhô ra hông nhất. */
  function field(slots, s) {
    const q = 0.02, top = new Map(), front = new Map(), side = new Map(), key = (a, b) => (Math.round(a / q) + 500) * 1000 + Math.round(b / q), put = (m, a, b, v) => { const k = key(a, b), o = m.get(k); if (o === undefined || v > o) m.set(k, v); };
    let X = 0; const A = V(0, 0, 0), E = V(0, 0, 0), G = V(0, 0, 0);
    for (const n in slots) { const p = slots[n].attributes.position, ix = slots[n].index; for (let i = 0; i < ix.count; i += 3) {
      A.fromBufferAttribute(p, ix.getX(i)); E.fromBufferAttribute(p, ix.getX(i + 1)).sub(A); G.fromBufferAttribute(p, ix.getX(i + 2)).sub(A);
      const N = min(120, max(1, Math.ceil(max(E.length(), G.length(), E.distanceTo(G)) / 0.017)));
      for (let a = 0; a <= N; a++) for (let b = 0; b <= N - a; b++) { const u = a / N, v = b / N, x = A.x + E.x * u + G.x * v, y = A.y + E.y * u + G.y * v, z = A.z + E.z * u + G.z * v; put(top, x, z, y); put(front, x, y, z); put(side, z, y, s * x); X = max(X, s * x); }
    } }
    const get = (m, d) => (a, b) => { let v = -1e3; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) { const o = m.get(key(a + i * q, b + j * q)); if (o !== undefined && o > v) v = o; } return v < -1e2 ? d : v; };
    return { top: get(top, 0), front: get(front, 0), side: get(side, -1e3), X };
  }
  /**
   * Gối ôm: tự tìm mặt ngồi và mặt tựa tại x rồi dựa vào đúng độ nghiêng của lưng ghế.
   * list: [loại 'sq' 0,45 × 0,45 | 'rec' 0,50 × 0,32, x, slot 'p1' | 'p2', xoay (độ), nhô ra trước (m)]
   */
  function pillows(P, F, S, list, k) {
    list.forEach(([kind, x0, slot, yaw, dz], i) => {
      const x = x0 * k, sq = kind === 'sq', w = sq ? 0.46 : 0.51, h = sq ? 0.46 : 0.33, t = sq ? 0.15 : 0.13, at = (y) => { let z = 0; for (const e of [-0.15, -0.07, 0, 0.07, 0.15]) z = max(z, F.front(x + e, S + y)); return z; };
      const zl = at(0.13), zh = at(min(0.3, h * 0.72)), lean = clamp(Math.atan2(zl - zh, min(0.3, h * 0.72) - 0.13) / RAD + 7, 12, 34), z = max(zl + 0.13 * Math.tan(lean * RAD), zh + min(0.3, h * 0.72) * Math.tan(lean * RAD)) - h / 2 * sin(lean * RAD) + t * 0.42 + (dz || 0);
      const y = max(F.top(x, z + 0.1), F.top(x - 0.12, z + 0.06), F.top(x + 0.12, z + 0.06));
      const g = stand(pillow(w, h, t, i * 2.3 + x * 5 + 3), h, t, x, min(y, S + 0.05) - 0.006, z, lean, yaw * k, (i % 2 ? 2.5 : -2) * k), p = g.attributes.position;
      // thả gối xuống tới khi mép dưới lún nhẹ vào nệm ngồi
      g.computeBoundingBox(); const y0 = g.boundingBox.min.y; let gap = 1, zm = 0, nm = 0; for (let n = 0; n < p.count; n++) if (p.getY(n) < y0 + 0.05) { zm += p.getZ(n); nm++; }
      for (let n = 0; n < p.count; n++) if (p.getY(n) < y0 + 0.09 && p.getZ(n) > zm / nm) { const f = F.top(p.getX(n), p.getZ(n)); if (f < S + 0.07) gap = min(gap, p.getY(n) - f); }
      if (gap < 1) g.translate(0, clamp(-gap - 0.016, -0.06, 0.03), 0);
      P.add(slot, g);
    });
  }
  /** Chăn dệt vắt ngang mép ghế. s: phía vắt (±1) · zc: tâm theo chiều sâu · inL: phần nằm trên ghế · drop: phần buông. */
  function throwOver(P, F, s, zc, o = {}) {
    const wd = o.w || 0.5, inL = o.inL || 0.62, drop = o.drop || 0.34, dl = 0.016, NJ = 14, NI = 40, rows = [];
    for (let j = 0; j <= NJ; j++) {
      const z = zc + (j / NJ - 0.5) * wd, st = 0.02, top = (x) => max(F.top(s * x, z), F.top(s * x, z + 0.02), F.top(s * x, z - 0.02));
      let xo = F.X; while (xo > 0 && top(xo) < 0.3) xo -= st;
      const xs = []; for (let x = xo - inL; x <= xo + 1e-6; x += st) xs.push(x);
      let y = xs.map((x) => top(x) + dl); y = y.map((_, i) => { let v = 0; y.forEach((q, n) => { v = max(v, q - 2.6 * abs(n - i) * st); }); return v; });
      let pts = xs.map((x, i) => V(x, y[i], z)), run = xo; const yt = y[y.length - 1], low = max(0.05, yt - dl - drop - 0.05);
      for (let q = yt - 0.03; q > low; q -= 0.02) { const e = F.side(z, q); if (e > -1e2) run = max(run, e); pts.push(V(run + dl, q, z)); }
      for (let n = 0; n < 3; n++) { const c = pts.map((p) => p.clone()); for (let i = 1; i < pts.length - 1; i++) pts[i].copy(c[i - 1]).add(c[i + 1]).multiplyScalar(0.25).addScaledVector(c[i], 0.5); }
      pts.forEach((p) => { if (p.x <= xo - 0.01) p.y = max(p.y, top(p.x) + dl * 0.7); else { const e = F.side(z, p.y); if (e > -1e2) p.x = max(p.x, e + dl * 0.7); } });
      const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1]));
      const a0 = 0.02 + 0.007 * sin(j * 0.45), a1 = L[L.length - 1] - 0.02 - 0.008 * sin(j * 0.5 + 1), row = []; let m = 0;
      for (let i = 0; i <= NI; i++) { const q = lerp(a0, a1, i / NI); while (m < pts.length - 2 && L[m + 1] < q) m++; row.push(pts[m].clone().lerp(pts[m + 1], (q - L[m]) / (L[m + 1] - L[m] || 1))); }
      rows.push(row);
    }
    const G = rows.map((r, j) => r.map((p, i) => { const a = rows[max(0, j - 1)][i], b = rows[min(NJ, j + 1)][i], q = p.clone(); q.x = max(p.x, (a.x + b.x + 2 * p.x) / 4); q.y = max(p.y, (a.y + b.y + 2 * p.y) / 4); const hang = smooth((i / NI - 0.6) / 0.4), f = 0.5 + 0.5 * sin(j * 1.35 + i * 0.05); q.x += hang * 0.011 * f; q.y += (1 - hang) * 0.004 * f; q.z += 0.012 * sin(i * 0.16) - (j / NJ - 0.5) * 0.05 * hang; return V(q.x * s, q.y, q.z); }));
    const at = (u, v) => { const a = clamp(u, 0, 1) * NI, b = clamp(v, 0, 1) * NJ, i = min(NI - 1, Math.floor(a)), j = min(NJ - 1, Math.floor(b)); return G[j][i].clone().lerp(G[j][i + 1], a - i).lerp(G[j + 1][i].clone().lerp(G[j + 1][i + 1], a - i), b - j); };
    const len = G[7].reduce((a, p, i) => (i ? a + p.distanceTo(G[7][i - 1]) : 0), 0);
    P.add('throw', slab(at, steps(0, 1, NI), steps(0, 1, NJ), 0.012, (u, v) => [v * wd, u * len]));
    const fr = []; for (let i = 0; i < 30; i++) { const v = (i + 0.5) / 30, p = at(1, v), q = at(0, v), b = at(0.025, v); fr.push(rod(p.clone().setY(p.y + 0.004), V(p.x, p.y - 0.045, p.z + 0.004 * sin(i * 9)), 0.0065, 0.004, { radial: 4 })); const d = q.clone().sub(b).setY(0).normalize().multiplyScalar(0.042); fr.push(rod(q.clone().add(V(0, 0.001, 0)), V(q.x + d.x, max(F.top(q.x + d.x, q.z) + 0.004, q.y - 0.02), q.z + 0.005 * sin(i * 7)), 0.0065, 0.004, { radial: 4 })); }
    P.add('throw', ...fr);
  }

  // ───────────────────────────── 7. Hai mươi mẫu sofa ─────────────────────────────
  /** Uốn cong theo cung tròn bán kính R, hai đầu vươn ra trước. */
  const bend = (R) => (p) => { const f = p.x / R, q = R - p.z; p.x = q * sin(f); p.z = R - q * cos(f); return p; };
  /** Thành lưng + tay vịn liền khối chạy theo đường mặt bằng; h(t): cao đỉnh, w(t): dày. */
  function wall(P, pts, y0, h, w, o = {}) {
    const L = [0]; pts.forEach((p, i) => { if (i) L.push(L[i - 1] + p.distanceTo(pts[i - 1])); }); const N = L[L.length - 1];
    const q = pts.map((p, i) => V(p.x, (y0 + val(h, L[i] / N)) / 2, p.z)); P.add('body', sweep(q, { up: UP, w, h: (t) => val(h, t) - y0, e: o.e || 4.5, radial: o.radial || 24, cap: o.cap === undefined ? 0.7 : o.cap, capN: 6 }));
    return q;
  }
  /** Đường sống trên đỉnh thành lưng: lệch theo pháp tuyến để không chìm ở đoạn dốc. */
  const crest = (q, y0, e) => q.map((p, i) => { const t = q[min(q.length - 1, i + 1)].clone().sub(q[max(0, i - 1)]).normalize(); return p.clone().addScaledVector(UP.clone().addScaledVector(t, -t.y).normalize(), p.y - y0 + e); });
  const B = {
    sofa_archibald_armchair(P, W, D, H) {
      const path = resample(bent([V(-0.345, 0, 0.83), V(-0.345, 0, 0.17), V(0.345, 0, 0.17), V(0.345, 0, 0.83)], 0.24, 10), 0.02), n = path.length - 1;
      const at = (u) => { const a = clamp(u, 0, 1) * n, i = min(n - 1, Math.floor(a)); return path[i].clone().lerp(path[i + 1], a - i); };
      const S0 = (u, v) => { // cổ áo sơ mi: mở dần ra ngoài, lưng cao, tay thấp dần
        const p = at(u), t = at(u + 0.012).sub(at(u - 0.012)).normalize(), o = V(t.z, 0, -t.x), k = abs(2 * u - 1), ht = lerp(0.775, 0.575, smooth((k - 0.22) / 0.5)), y = lerp(0.17, ht, v), c = gauss(k - 0.43, 0.16);
        const fold = (0.004 * sin(u * 95 + 3 * v) * c + 0.004 * sin(u * 41 + 5 * v) - 0.0065 * pow(1 - abs(sin(u * 31 + 2.2 * v + 0.6 * sin(7 * v))), 4) * (0.35 + c)) * sin(clamp(v, 0, 1) * PI);
        p.y = y; return p.addScaledVector(o, 0.012 + 0.085 * pow(clamp(v, 0, 1.05), 2.3) + fold);
      };
      P.add('body', slab(S0, steps(0, 1, 110), [0, 0.1, 0.22, 0.34, 0.46, 0.57, 0.68, 0.78, 0.87, 0.94, 1], 0.075));
      const rimP = steps(0, 1, 60).map((u) => S0(u, 1).add(V(0, 0.037, 0))); P.add('body', sweep(rimP, { up: UP, w: 0.009, radial: 6 }));
      P.add('body', box(0, 0.23, 0.57, 0.66, 0.13, 0.56, 0.04, { k: 2, n: [3, 1, 3] }), box(0, 0.23, 0.26, 0.36, 0.128, 0.2, 0.03, { k: 1 }));
      cush(P, { x0: -0.305, x1: 0.305, y0: 0.27, y1: 0.402, z0: 0.29, z1: 0.88, r: 0.055, c: 0.022, a: 0.007, pipe: 'cord' });
      cush(P, { x0: -0.27, x1: 0.27, y0: 0.4, y1: 0.7, z0: 0.215, z1: 0.335, r: 0.055, c: 0.026, a: 0.008, m: 'z', rx: -14 * RAD, pipe: 'cord' });
      corners((sx, sz) => { const x = sx * (sz > 0 ? 0.33 : 0.25), z = sz > 0 ? 0.8 : 0.25; P.add('frame', rod(V(x * 0.94, 0.2, z > 0.5 ? z - 0.02 : z + 0.02), V(x, 0.0026, z), 0.022, 0.013, { radial: 12 })); P.foot(x, z, 0.12, 0.12); });
      P.add('frame', bb(-0.24, 0.24, 0.16, 0.172, 0.26, 0.28), bb(-0.32, 0.32, 0.16, 0.172, 0.77, 0.79)); P.shadow(-W / 2, W / 2, 0, D, 0.17);
    },
    sofa_togo_loveseat_175(P, W, D, H) {
      const L = curve([[0.16, 0.0], [0.05, 0.1], [0.015, 0.36], [0.03, 0.58], [0.12, 0.69], [0.235, 0.655], [0.33, 0.52], [0.42, 0.415], [0.56, 0.375], [0.76, 0.385], [0.93, 0.355], [1.01, 0.22], [0.985, 0.07], [0.9, 0.0], [0.5, 0.0]].map((p) => V(p[0], 0, p[1])), 260, true).map((p) => [p.x, max(0, p.z)]);
      const F = flute(L, 0.168, 0.034, (p) => p[1] > 0.012, 9), X = W / 2, prof = [], R = 0.055;
      for (const d of [0, 25, 50, 75]) prof.push([R - R * sin(d * RAD), -X + R - R * cos(d * RAD)]); for (let i = 0; i <= 24; i++) prof.push([0, lerp(-X + R, X - R, i / 24)]); for (const d of [75, 50, 25, 0]) prof.push([R - R * sin(d * RAD), X - R + R * cos(d * RAD)]);
      const g = plate(F, prof, { crease: 180 }); g.applyMatrix4(new T.Matrix4().makeBasis(V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)));
      const p = g.attributes.position; for (let i = 0; i < p.count; i++) { // nhún nhẹ dọc bề ngang + chỗ trũng giữa 2 chỗ ngồi
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = smooth(y / 0.2); p.setY(i, max(0, y + k * (0.008 * sin(7 * x + 9 * z) + 0.005 * sin(17 * x - 11 * z) - 0.016 * gauss(x, 0.05)))); p.setZ(i, z + k * 0.006 * sin(11 * x + 8 * y));
      }
      P.add('body', shade(g, 70)); P.shadow(-X, X, 0, D, 0);
    },
    sofa_minotti_seymour_185(P, W, D, H) {
      const X = W / 2, path = resample(bent([V(-X + 0.095, 0, D - 0.07), V(-X + 0.105, 0, 0.1), V(X - 0.105, 0, 0.1), V(X - 0.095, 0, D - 0.07)], 0.27, 10), 0.05), top = (t) => lerp(0.735, 0.575, smooth((abs(2 * t - 1) - 0.32) / 0.42));
      const q = wall(P, path, 0.14, top, 0.17, { e: 4 }); P.add('body', sweep(crest(q, 0.14, 0.0015), { up: UP, w: 0.0105, radial: 6 }));
      P.add('body', box(0, 0.215, 0.53, W - 0.24, 0.15, D - 0.16, 0.035, { k: 2, n: [4, 1, 3] }));
      cush(P, { x0: -X + 0.185, x1: X - 0.185, y0: 0.255, y1: 0.4, z0: 0.19, z1: D, r: 0.06, c: 0.024, a: 0.005, pipe: 'cord' });
      both((s) => cush(P, { x0: s > 0 ? 0.004 : -X + 0.2, x1: s > 0 ? X - 0.2 : -0.004, y0: 0.39, y1: 0.745, z0: 0.23, z1: 0.385, r: 0.07, c: 0.028, a: 0.007, m: 'z', rx: -13 * RAD, pipe: 'cord' }));
      corners((sx, sz) => { const x = sx * (X - 0.2), z = sz > 0 ? D - 0.16 : 0.15; P.add('frame', sweep([V(x, 0.145, z), V(x + sx * 0.035, 0.0064, z + sz * 0.02)], { w: 0.05, h: 0.014, e: 6, up: V(0, 0, 1), radial: 12, cap: 0 })); P.foot(x + sx * 0.03, z, 0.14, 0.14); });
      P.shadow(-X, X, 0, D, 0.14);
    },
    sofa_bambole_loveseat_170(P, W, D, H) {
      const X = W / 2;
      cush(P, { x0: -X + 0.16, x1: X - 0.16, y0: 0.02, y1: 0.26, z0: 0.1, z1: D - 0.06, r: 0.09, c: 0.01, a: 0.003, k: 3 });
      both((s) => {
        cush(P, { x0: s > 0 ? 0.002 : -X + 0.235, x1: s > 0 ? X - 0.235 : -0.002, y0: 0.13, y1: 0.395, z0: 0.24, z1: D - 0.005, r: 0.125, c: 0.034, a: 0.009, k: 4, pipe: 'cord' });
        cush(P, { x0: s > 0 ? 0.002 : -X + 0.17, x1: s > 0 ? X - 0.17 : -0.002, y0: 0.24, y1: 0.725, z0: 0.045, z1: 0.31, r: 0.128, c: 0.045, a: 0.01, m: 'z', rx: -11 * RAD, k: 4, pipe: 'cord' });
        const x0 = s > 0 ? X - 0.3 : -X + 0.02; cush(P, { x0, x1: x0 + 0.28, y0: 0.0074, y1: 0.575, z0: 0.08, z1: D - 0.02, r: 0.138, c: 0.035, a: 0.009, k: 4, rz: s * -4 * RAD, pipe: 'cord', pipes: [1] });
      });
      P.shadow(-X, X, 0, D, 0);
    },
    sofa_masteri_straight_230(P, W, D, H) {
      sofa(P, { W, D, H, S: 0.42, g: 0.13, st: 0.17, aL: { w: 0.17, h: 0.585, r: 0.05, pipe: 'cord' }, bt: 0.14, bh: 0.64, bct: 0.17, n: 3, nb: 3, pipe: 'cord', c: 0.02, a: 0.005, lean: 11, leg: (x, z) => post(P, 'frame', x, z, 0.131, 0.032) });
      P.add('frame', bb(-W / 2 + 0.12, W / 2 - 0.12, 0.112, 0.131, 0.084, 0.116), bb(-W / 2 + 0.12, W / 2 - 0.12, 0.112, 0.131, D - 0.116, D - 0.084));
    },
    sofa_minotti_freeman_245(P, W, D, H) {
      const X = W / 2, c = { W, D, H, S: 0.41, g: 0.14, st: 0.18, aL: { w: 0.2, h: 0.56, r: 0.06 }, bt: 0.15, bh: 0.62, bct: 0.21, n: 2, nb: 2, c: 0.032, a: 0.009, r: 0.07, r2: 0.085, lean: 12, pipe: 'cord' };
      sofa(P, Object.assign(c, { leg: (x, z, sx, sz) => legL(P, 'frame', x, z, 0.112, sx, sz) }));
      plinth(P, 'frame', c, 0.112, 0.142, 0.004, 0.003);
      both((s) => { for (const e of [0.055, 0.145]) stitch(P, steps(0.1, D - 0.1, 12).map((z) => V(s * (X - e), 0.5655, z)), UP); });
      stitch(P, steps(-X + 0.22, X - 0.22, 20).map((x) => V(x, 0.2, D - 0.0145)), V(0, 0, 1));
    },
    sofa_minotti_andersen_250(P, W, D, H) {
      sofa(P, { W, D, H, S: 0.43, g: 0.15, st: 0.16, aL: { w: 0.09, h: 0.63, r: 0.018, c: 0.002, pipe: 'cord' }, bt: 0.1, bh: 0.66, bkr: 0.02, bct: 0.16, n: 3, nb: 3, c: 0.018, a: 0.004, r: 0.04, r2: 0.055, lean: 12, pipe: 'cord', leg: (x, z, sx, sz) => legL(P, 'frame', x, z, 0.151, sx, sz) });
    },
    sofa_poliform_bristol_255(P, W, D, H) {
      const c = { W, D, H, S: 0.4, g: 0.05, st: 0.18, aL: { w: 0.23, h: 0.515, r: 0.085, c: 0.014, pipe: 'cord' }, bt: 0.13, bh: 0.6, bct: 0.17, b2: { h: 0.655, t: 0.14 }, n: 3, nb: 3, c: 0.024, a: 0.006, lean: 11, pipe: 'cord' };
      sofa(P, c); plinth(P, 'dark', c, 0, 0.052, 0.06);
    },
    sofa_baxter_budapest_240(P, W, D, H) {
      const c = { W, D, H, S: 0.41, g: 0.07, st: 0.21, aL: { w: 0.27, h: 0.545, r: 0.085, c: 0.02, pipe: 'raw' }, bt: 0.15, bh: 0.58, bct: 0.21, n: 2, nb: 2, c: 0.03, a: 0.0095, r: 0.07, r2: 0.08, lean: 13, pipe: 'raw' };
      sofa(P, Object.assign(c, { leg: (x, z) => post(P, 'frame', x, z, 0.071, 0.014, 0.05) })); plinth(P, 'frame', c, 0.058, 0.072, 0.09, 0.002);
    },
    sofa_baxter_chester_255(P, W, D, H) {
      const X = W / 2, t = 0.27, R0 = 0.17, path = resample(bent([V(-X + t, 0, D - 0.035), V(-X + t, 0, t), V(X - t, 0, t), V(X - t, 0, D - 0.035)], R0, 10), 0.0205), n = path.length - 1;
      const out = path.map((_, i) => { const a = path[max(0, i - 1)], b = path[min(n, i + 1)], d = b.clone().sub(a).normalize(); return V(d.z, 0, -d.x); });
      // tiết diện: mặt trong dốc nhẹ → cuộn tròn trên đỉnh → mặt ngoài phẳng
      const sec = resample(curve([V(0.0, 0.33, 0), V(0.018, 0.45, 0), V(0.045, 0.56, 0), V(0.095, 0.635, 0), V(0.165, 0.645, 0), V(0.228, 0.605, 0), V(0.25, 0.54, 0), V(0.232, 0.48, 0)], 60).concat([V(0.226, 0.36, 0), V(0.228, 0.2, 0), V(0.23, 0.05, 0)]), 0.0205);
      const m = sec.length - 1, sl = [0]; for (let i = 1; i <= m; i++) sl.push(sl[i - 1] + sec[i].distanceTo(sec[i - 1]));
      const ul = [0]; for (let i = 1; i <= n; i++) ul.push(ul[i - 1] + path[i].distanceTo(path[i - 1]));
      const nU = 2 * Math.round(ul[n] / 0.165 / 2), pu = ul[n] / nU, pv = 0.15, v0 = 0.07, vEnd = 0.47, pos = [], uv = [], idx = [], BT = [];
      const tn = (i) => { const a = sec[max(0, i - 1)], b = sec[min(m, i + 1)], d = b.clone().sub(a).normalize(); return [-d.y, d.x]; };
      const pt = (i, j, k) => { const [a, b] = tn(j); return path[i].clone().addScaledVector(out[i], sec[j].x + a * k).setY(sec[j].y + b * k); };
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
        const a = (ul[i] / pu + (sl[j] - v0) / pv) / 2, b = (ul[i] / pu - (sl[j] - v0) / pv) / 2, fade = smooth((vEnd - sl[j]) / 0.07) * smooth((sl[j] + 0.02) / 0.05) * smooth(min(ul[i], ul[n] - ul[i]) / 0.07);
        const puff = pow(abs(sin(PI * a) * sin(PI * b)), 0.42), d = Math.hypot((a - Math.round(a)) * pu * 1.4, (b - Math.round(b)) * pv * 1.4);
        const p = pt(i, j, fade * (0.016 * puff - 0.008 - 0.027 * gauss(d, 0.026))); pos.push(p.x, p.y, p.z); uv.push(ul[i], sl[j]);
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      let g = makeGeo(pos, uv, idx); g.computeVertexNormals(); { const k = Math.floor(n / 2) * (m + 1) + 3, z = g.attributes.normal.getZ(k); if (z < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const q = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = q; } } } P.add('body', shade(g));
      for (let r = 0; v0 + r * pv < vEnd - 0.03; r++) for (let q = 1; q < nU; q++) if ((q + r) % 2 === 0) { // cúc tại các đỉnh quả trám
        const i = Math.round(q * pu / ul[n] * n), s = v0 + r * pv; let j = 0; while (sl[j] < s) j++; const [a, b] = tn(j), N = out[i].clone().multiplyScalar(a).setY(b).normalize(); BT.push(button(pt(i, j, -0.031), N, 0.0125));
      }
      P.add('body', ...BT);
      for (const i of [0, n]) { // mặt trước tay vịn: tấm phồng viền gân
        const L = sec.map((q) => path[i].clone().addScaledVector(out[i], q.x).setY(q.y)); L.push(path[i].clone().addScaledVector(out[i], 0).setY(0.05));
        const c = path[i].clone().addScaledVector(out[i], 0.125).setY(0.4), K = L.length, q = [], w = [], ix = []; for (const [k, z] of [[0, 0.02], [0.55, 0.017], [0.85, 0.01], [1, 0]]) for (let j = 0; j <= K; j++) { const a = c.clone().lerp(L[j % K], k); q.push(a.x, a.y, a.z + z); w.push(a.x, a.y); }
        for (let k = 0; k < 3; k++) for (let j = 0; j < K; j++) { const a = k * (K + 1) + j, b = a + K + 1; if (k) ix.push(a, a + 1, b); ix.push(a + 1, b + 1, b); }
        const f = makeGeo(q, w, ix); f.computeVertexNormals(); if (f.attributes.normal.getZ(K + 5) < 0) for (let k = 0; k < ix.length; k += 3) { const e = f.index.array[k + 1]; f.index.array[k + 1] = f.index.array[k + 2]; f.index.array[k + 2] = e; } P.add('body', shade(f), sweep(L, { closed: true, up: V(0, 0, 1), w: 0.011, radial: 6 }));
      }
      P.add('body', box(0, 0.16, D / 2 + 0.06, W - 2 * t + 0.1, 0.22, D - 0.18, 0.03, { k: 2, n: [8, 1, 2] }));
      const xi = X - t + 0.004; for (let i = 0; i < 2; i++) cush(P, { x0: i ? 0.003 : -xi, x1: i ? xi : -0.003, y0: 0.235, y1: 0.388, z0: t - 0.02, z1: D - 0.005, r: 0.06, c: 0.024, a: 0.006, pipe: 'cord' });
      corners((sx, sz) => { const x = sx * (X - (sz > 0 ? 0.16 : 0.25)), z = sz > 0 ? D - 0.14 : 0.25; P.add('leg', lathe([[0, 0], [0.024, 0], [0.034, 0.02], [0.036, 0.04], [0.03, 0.055], [0, 0.055]], x, 0, z, 18)); });
      P.shadow(-X, X, 0, D, 0.04);
    },
    sofa_bb_charles_l_290(P, W, D, H) {
      sofa(P, { W, D, H, L: true, dm: 0.98, cw: 1.0, S: 0.42, g: 0.15, st: 0.15, br: 0.03, aL: { w: 0.12, h: 0.55, r: 0.04 }, aR: null, bt: 0.12, bh: 0.55, bct: 0.18, n: 1, nb: 2, c: 0.016, a: 0.005, r: 0.05, r2: 0.075, lean: 13, pipe: 'cord', leg: (x, z, sx, sz) => legL(P, 'frame', x, z, 0.151, sx, sz) });
    },
    sofa_tufty_time_l_310(P, W, D, H) {
      const X = W / 2, bt = 0.28, cz = (D - bt) / 5, cx = 0.31, dm = bt + 3 * cz, cell = (x0, x1, y0, y1, z0, z1, i, m) => cush(P, { x0: x0 + 0.001, x1: x1 - 0.001, y0, y1, z0: z0 + 0.001, z1: z1 - 0.001, r: 0.07, c: 0.02, a: 0.004, k: 2, step: 0.09, seed: i, m });
      let k = 0; const bs = (x0, x1, z0, z1) => P.add('body', box((x0 + x1) / 2, 0.14, (z0 + z1) / 2, x1 - x0, 0.2, z1 - z0, 0.03, { k: 1 })); bs(-X + 0.03, X - 0.03, 0.03, dm - 0.03); bs(X - 3 * cx + 0.03, X - 0.03, dm - 0.1, D - 0.03);
      for (let j = 0; j < 5; j++) for (let i = j < 3 ? 1 : 7; i < 10; i++) { cell(-X + i * cx, -X + (i + 1) * cx, 0.05, 0.362, bt + j * cz, bt + (j + 1) * cz, k++); }
      for (let i = 0; i < 10; i++) cell(-X + i * cx, -X + (i + 1) * cx, 0.34, H - 0.012, 0, bt, k++, 'z');
      P.add('body', box(0, 0.22, bt / 2, W - 0.03, 0.34, bt - 0.03, 0.05, { k: 2, n: [6, 1, 1] }), box(-X + cx / 2, 0.2, (bt + dm) / 2, cx - 0.03, 0.3, dm - bt, 0.05, { k: 2 }));
      for (let j = 0; j < 3; j++) cell(-X, -X + cx, 0.32, 0.6, bt + j * cz, bt + (j + 1) * cz, k++);
      const bt2 = []; for (let j = 1; j < 5; j++) for (let i = j <= 3 ? 2 : 8; i < 10; i++) if (!(j === 3 && i < 8)) bt2.push(button(V(-X + i * cx, 0.322, bt + j * cz), UP, 0.017)); P.add('body', ...bt2);
      P.add('dark', bb(-X + 0.08, X - 0.08, 0, 0.055, 0.08, dm - 0.08), bb(X - 3 * cx + 0.08, X - 0.08, 0, 0.055, dm - 0.1, D - 0.08)); P.shadow(-X, X, 0, dm, 0.03); P.shadow(X - 3 * cx, X, dm - 0.05, D, 0.03);
    },
    sofa_flexform_groundpiece_300(P, W, D, H) {
      const X = W / 2, bw = 0.34, dm = 1.0, h = 0.53, g = 0.07, c = { W, D, H, L: true, dm, cw: 1.02, x0: -X + bw + 0.004, S: 0.4, g, st: 0.18, aL: null, aR: null, bt: 0.16, bh: 0.55, bct: 0.2, n: 2, nb: 2, c: 0.03, a: 0.008, r: 0.065, r2: 0.08, lean: 13, pipe: 'cord' };
      sofa(P, Object.assign(c, { leg: (x, z) => post(P, 'frame', x, z, 0.071, 0.045) }));
      const x0 = -X, x1 = -X + bw, t = 0.024, q = (...a) => P.add('box', bb(...a, 0.004)); // hộc da hở mặt trước và mặt hông ngoài
      q(x0, x1, h - t, h, 0, dm); q(x0, x1, g, g + t, 0, dm); q(x1 - t, x1, g + t, h - t, 0, dm); q(x0, x1 - t, g + t, h - t, 0, t); q(x0, x1 - t, g + t, h - t, dm * 0.52 - t / 2, dm * 0.52 + t / 2); q(x0 + 0.02, x1 - t, 0.3 - t / 2, 0.3 + t / 2, dm * 0.52, dm - 0.004);
      for (const z of [0.012, dm - 0.012]) stitch(P, steps(x0 + 0.012, x1 - 0.012, 6).map((x) => V(x, h + 0.0004, z)), UP); for (const x of [x0 + 0.012, x1 - 0.012]) stitch(P, steps(0.012, dm - 0.012, 16).map((z) => V(x, h + 0.0004, z)), UP);
      for (const z of [0.1, dm - 0.1]) post(P, 'frame', x0 + bw / 2, z, g, 0.045); P.shadow(x0, x1, 0, dm, g);
      P.at(x0 + 0.02, 0.05, -PI / 2, () => { books(P, 0.02, g + t, -0.27, 5, 3, 0.28); books(P, 0.24, g + t, -0.27, 4, 6, 0.26); });
      const col = ['#C7B79C', '#3A3634', '#8C8F93']; for (let i = 0; i < 3; i++) { P.paint(col[i], bb(x0 + 0.05, x1 - 0.05 - i * 0.02, 0.3125 + i * 0.026, 0.337 + i * 0.026, dm - 0.36, dm - 0.08 - i * 0.02, 0.002)); P.paint(col[2 - i], bb(x0 + 0.04, x1 - 0.06, g + t + 0.0004 + i * 0.022, g + t + 0.021 + i * 0.022, dm - 0.38 + i * 0.01, dm - 0.07, 0.002)); }
    },
    sofa_rh_cloud_l_280(P, W, D, H) {
      const X = W / 2, y1 = 0.62, aw = 0.25, dm = 0.98, c = { W, D, H, L: true, dm, cw: 0.98, S: 0.44, g: 0.012, st: 0.24, aL: { w: aw, h: y1, r: 0.06, c: 0.018, pipe: null }, aR: { w: aw * 0.001, h: 0.2, r: 0.01, d: 0.3 }, bt: 0.24, bh: y1, bkr: 0.06, bct: 0.23, n: 2, nb: 2, c: 0.042, a: 0.012, r: 0.095, r2: 0.105, lean: 12, pipe: 'cord' };
      c.aR = null; sofa(P, c);
      for (const x of [-X + aw + (W - aw - 0.98) / 2, X - 0.98]) P.add('dark', bb(x - 0.0014, x + 0.0014, 0.02, 0.19, dm - 0.017, dm - 0.0135, 0.0005)); // khe ghép module
      P.add('dark', bb(X - 0.9, X - 0.08, 0, 0.02, 0.08, D - 0.08), bb(-X + 0.08, X - 0.08, 0, 0.02, 0.08, dm - 0.08));
    },
    sofa_minotti_horizonte_l_325(P, W, D, H) {
      const X = W / 2, tw = 0.44, dm = 1.0, g = 0.075, c = { W, D, H, L: true, dm, cw: 1.05, x0: -X + tw, S: 0.41, g, st: 0.18, br: 0.035, aL: null, aR: { w: 0.19, h: 0.545, r: 0.055, pipe: 'cord' }, bt: 0.15, bh: 0.6, bct: 0.19, n: 2, nb: 2, c: 0.024, a: 0.006, r: 0.055, r2: 0.07, lean: 12, pipe: 'cord' };
      sofa(P, c); plinth(P, 'wood', c, 0, 0.0755, 0.07);
      P.add('wood', bb(-X + 0.05, -X + tw + 0.01, 0.0745, 0.295, 0.05, dm - 0.05, 0.004), bb(-X + 0.02, -X + tw - 0.004, 0.294, 0.3185, 0.02, dm - 0.02, 0.003)); // hộp gỗ đỡ mặt đá
      P.add('stone', plate(rrect(-X, -X + tw - 0.004, 0.002, dm, 0.012), edge('soft', 0.318, 0.35, 0.003))); P.shadow(-X, -X + tw, 0, dm, 0.03);
      const y = 0.3504; P.paint('#C7B79C', bb(-X + 0.1, -X + 0.33, y, y + 0.024, 0.52, 0.82, 0.002)); P.paint('#2E3F4F', bb(-X + 0.12, -X + 0.32, y + 0.0243, y + 0.044, 0.54, 0.8, 0.002));
    },
    sofa_saint_germain_265(P, W, D, H) {
      P.warp = bend(1.3 / sin(11 * RAD)); const X = 1.3, dp = 1.0;
      const line = smoothLine([[-1.05, 0.17], [-0.6, 0.11], [0, 0.1], [0.6, 0.11], [1.05, 0.17], [1.22, 0.42], [1.26, 0.8], [1.0, 0.975], [0.5, 1.0], [0, 1.0], [-0.5, 1.0], [-1.0, 0.975], [-1.26, 0.8], [-1.22, 0.42]], 90);
      P.add('body', blob(line.map(([x, z]) => [x * 0.97, 0.03 + z * 0.955]), 0.035, 0.235, 0.075, { c: 0 }), blob(line, 0.19, 0.392, 0.095, { c: 0.02, a: 0.006, rings: 11 }));
      const path = curve([V(-1.19, 0, 0.72), V(-1.2, 0, 0.42), V(-1.02, 0, 0.19), V(-0.55, 0, 0.145), V(0, 0, 0.14), V(0.55, 0, 0.145), V(1.02, 0, 0.19), V(1.2, 0, 0.42), V(1.19, 0, 0.72)], 56);
      const top = (t) => lerp(0.715, 0.5, smooth((abs(2 * t - 1) - 0.42) / 0.55)), q = wall(P, path, 0.12, top, (t) => 0.27 - 0.07 * smooth((abs(2 * t - 1) - 0.5) / 0.5), { e: 3, radial: 28, cap: 0.95 }); void q;
      P.add('body', sweep(resample(line.map((p) => V(p[0] * 0.976, 0.213, 0.53 + (p[1] - 0.53) * 0.94)), 0.05, true), { closed: true, up: UP, w: 0.0105, radial: 6 }));
      P.add('dark', blob(line.map(([x, z]) => [x * 0.9, 0.08 + z * 0.84]), 0, 0.04, 0.004)); P.warp = null; P.shadow(-1.3, 1.3, 0.02, 1.1, 0);
    },
    sofa_bb_bend_280(P, W, D, H) {
      const line = smoothLine([[-1.3, 0.16], [-0.8, 0.04], [-0.2, 0.09], [0.4, 0.05], [1.0, 0.07], [1.36, 0.27], [1.4, 0.62], [1.2, 0.97], [0.72, 1.04], [0.25, 0.93], [-0.3, 1.0], [-0.75, 1.17], [-1.18, 1.12], [-1.39, 0.7]], 96);
      const wave = (g) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i); p.setY(i, y + smooth((y - 0.2) / 0.15) * (0.022 * sin(2.6 * x + 0.8) + 0.014 * sin(4.1 * x - 3 * z))); } return shade(g); };
      P.add('body', wave(blob(line, 0.025, 0.372, 0.135, { c: 0.012, a: 0.006, rings: 12 })));
      const path = curve([V(-1.24, 0, 0.86), V(-1.22, 0, 0.5), V(-1.0, 0, 0.24), V(-0.5, 0, 0.165), V(0, 0, 0.215), V(0.5, 0, 0.175), V(0.95, 0, 0.2), V(1.2, 0, 0.42)], 58);
      const top = (t) => 0.60 + 0.135 * sin(PI * clamp((t - 0.08) / 0.62, 0, 1)) - 0.045 * sin(9 * t + 0.6) - 0.09 * smooth((t - 0.8) / 0.2) - 0.05 * smooth((0.14 - t) / 0.14), th = (t) => 0.255 + 0.045 * sin(8 * t + 1);
      const q = wall(P, path, 0.16, top, th, { e: 2.7, radial: 28, cap: 1 });
      P.add('seam', sweep(crest(q, 0.16, 0.0025).slice(1, -1), { up: UP, w: 0.008, radial: 6 }));
      const ls = resample(line.map((p) => V(p[0], 0.205, p[1])), 0.05, true); P.add('seam', sweep(ls, { closed: true, up: UP, w: 0.009, radial: 6 }));
      P.add('dark', blob(line.map(([x, z]) => [x * 0.88, 0.07 + z * 0.86]), 0, 0.05, 0.004)); P.shadow(-W / 2, W / 2, 0.02, D, 0);
    },
    sofa_bb_camaleonda_290(P, W, D, H) {
      const X = W / 2, m = W / 3, tf = [[-0.2, -0.13], [0.2, -0.13], [-0.2, 0.25], [0.2, 0.25]], t4 = [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]];
      const seat = (cx, cz, t, i) => cush(P, { x0: cx - m / 2 + 0.004, x1: cx + m / 2 - 0.004, y0: 0.045, y1: 0.366, z0: cz - 0.476, z1: cz + 0.476, r: 0.115, c: 0.036, a: 0.006, tufts: t, td: 0.042, k: 3, step: 0.055, seed: i });
      for (let i = 0; i < 3; i++) { const cx = -X + m * (i + 0.5); seat(cx, 0.48, tf, i + 1); cush(P, { x0: cx - m / 2 + 0.006, x1: cx + m / 2 - 0.006, y0: 0.35, y1: 0.655, z0: 0.0, z1: 0.265, r: 0.115, c: 0.034, a: 0.006, m: 'z', tufts: [[-0.2, 0], [0.2, 0]], td: 0.04, rx: -4 * RAD, k: 3, step: 0.055, seed: i + 5 }); }
      seat(X - m / 2, 1.44, t4, 9);
      cush(P, { x0: -X + 0.006, x1: -X + 0.246, y0: 0.35, y1: 0.58, z0: 0.27, z1: 0.94, r: 0.105, c: 0.024, a: 0.005, k: 3, step: 0.055, tufts: [[0, -0.15], [0, 0.15]], td: 0.032 });
      const ring = (x, y, z, ax) => { const L = []; for (let i = 0; i < 20; i++) { const a = i / 10 * PI; L.push(ax === 'x' ? V(x, y + 0.026 * cos(a), z + 0.026 * sin(a)) : V(x + 0.026 * sin(a), y + 0.026 * cos(a), z)); } P.add('frame', sweep(L, { closed: true, w: 0.0065, radial: 8, up: ax === 'x' ? V(1, 0, 0) : V(0, 0, 1) })); };
      for (const x of [-X + m, X - m]) { ring(x, 0.2, 0.972, 'z'); P.add('frame', rod(V(x - 0.07, 0.2, 0.953), V(x + 0.07, 0.2, 0.953), 0.006, 0.006, { radial: 8 })); }
      for (const z of [0.3, 0.7, 1.44]) for (const s of z < 1 ? [-1, 1] : [1]) { P.add('frame', disc(0, 0, 0, 0.017, 0.006, 16)); const g = P.slots.frame[P.slots.frame.length - 1]; move(g, s * (X - 0.003), 0.23, z, 0, 0, -s * PI / 2); ring(s * (X - 0.001), 0.205, z, 'x'); }
      for (const [cx, cz] of [[-X + m / 2, 0.48], [0, 0.48], [X - m / 2, 0.48], [X - m / 2, 1.44]]) corners((a, b) => P.add('dark', rod(V(cx + a * 0.33, 0.0, cz + b * 0.33), V(cx + a * 0.33, 0.08, cz + b * 0.33), 0.05, 0.05, { radial: 12, cap: 0 })));
      P.shadow(-X, X, 0, 0.96, 0.02); P.shadow(X - m, X, 0.93, D, 0.02);
    },
    sofa_edra_ontherocks_340(P, W, D, H) {
      const R = [[[-1.7, 0.27], [-0.96, 0.03], [-0.73, 0.94], [-1.08, 1.5], [-1.62, 1.22]], [[-0.93, 0.0], [0.1, 0.05], [0.25, 0.79], [-0.7, 0.92]], [[-0.7, 0.95], [0.26, 0.82], [0.41, 1.5], [-0.25, 1.55], [-1.04, 1.52]], [[0.13, 0.05], [1.02, 0.0], [1.7, 0.42], [1.56, 1.32], [0.44, 1.52], [0.28, 0.8]]];
      R.forEach((p, i) => { const L = resample(rpoly(p.map((q) => [...q, 0.17]), 6).map((q) => V(q[0], 0, q[1])), 0.075, true).map((q) => [q.x, q.z]); P.add('body', blob(L, 0.03, 0.382, 0.095, { c: 0.024, a: 0.009, seed: i * 2 + 1, rings: 9 }), sweep(L.map((q) => V(q[0], 0.13, q[1])), { closed: true, up: UP, w: 0.0095, radial: 6 })); P.add('dark', blob(L.map((q) => { const c = p.reduce((a, b) => [a[0] + b[0] / p.length, a[1] + b[1] / p.length], [0, 0]); return [c[0] + (q[0] - c[0]) * 0.82, c[1] + (q[1] - c[1]) * 0.82]; }), 0, 0.04, 0.004)); });
      for (const [x, z, a, w] of [[-0.42, 0.24, -4, 1.0], [0.82, 1.14, 188, 1.05]]) { P.at(x, z, a * RAD, () => cush(P, { x0: -w / 2, x1: w / 2, y0: 0.385, y1: 0.755, z0: -0.15, z1: 0.17, r: 0.13, c: 0.035, a: 0.012, m: 'z', rx: -9 * RAD, k: 4, seed: a, pipe: 'cord', pipes: [1] })); }
      P.shadow(-1.65, 1.65, 0.04, 1.52, 0);
    },
    sofa_duplex_ushape_360(P, W, D, H) {
      const c = { W, D, H, L: 'both', dm: 1.0, cw: 1.02, S: 0.42, g: 0.105, st: 0.18, br: 0.035, aL: { w: 0.18, h: 0.56, r: 0.055, pipe: 'cord' }, bt: 0.15, bh: 0.61, bct: 0.19, n: 2, nb: 2, c: 0.024, a: 0.007, r: 0.055, r2: 0.07, lean: 12, pipe: 'cord' };
      sofa(P, c); plinth(P, 'wood', c, 0, 0.088, 0.05); plinth(P, 'trim', c, 0.0875, 0.0955, 0.042, 0.001); plinth(P, 'dark', c, 0.095, 0.108, 0.06, 0.001);
    },
  };

  // ───────────────────────────── 8. Vật liệu bọc ─────────────────────────────
  const uph = (id, name, body, p1, p2, thr, note) => ({ id, name, note, body, p1, p2, throw: ['knit', thr], swatch: [body[1], p1[1], p2[1], thr] });
  const UPHOLSTERY_PRESETS = [
    uph('masteri_slate_fabric', 'Nỉ xám xanh Masteri', ['fabric', '#56646B'], ['linen', '#E2DDD4'], ['leather', '#8A4A28'], '#CFC5B4', 'Vải nỉ dệt Ý'),
    uph('cognac_leather', 'Da bò Ý Cognac', ['leather', '#8B4B2A'], ['linen', '#E4DED2'], ['velvet', '#3F2D24'], '#D8CCB8', 'Da bò hạt'),
    uph('ivory_boucle', 'Bouclé kem ngà', ['boucle', '#E5E1D8'], ['linen', '#B5583B'], ['velvet', '#7D7166'], '#A98E74', 'Vải xù'),
    uph('taupe_nubuck', 'Nubuck Taupe', ['nubuck', '#7D746A'], ['linen', '#EDE8DE'], ['leather', '#4A3528'], '#C9BBA6', 'Da lộn'),
    uph('anthracite_linen', 'Linen xám than', ['rawlinen', '#363A3F'], ['velvet', '#B7B8B8'], ['velvet', '#A8823F'], '#8D8F90', 'Linen dệt thô'),
    uph('espresso_leather', 'Da bò Espresso', ['leather', '#3F2D24'], ['leather', '#A67852'], ['linen', '#E3DACA'], '#BFA98C', 'Da bò bóng mờ'),
    uph('olive_velvet', 'Nhung xanh Olive', ['velvet', '#525C44'], ['linen', '#E4DDCD'], ['velvet', '#6B4A33'], '#D3C6AC', 'Nhung mịn'),
    uph('pearl_greige', 'Dệt Ý Greige', ['fabric', '#BEB8AE'], ['velvet', '#265359'], ['linen', '#ECE7DC'], '#7F776C', 'Vải dệt Ý'),
  ];
  const upById = new Map(UPHOLSTERY_PRESETS.map((p) => [p.id, p]));
  const BRONZE = ['metal', '#6A5442'], GUN = ['metal', '#4B4F55'], PEWTER = ['metal', '#8E8F8D'], ALU = ['chrome', '#D6DADD'], BLACK = ['steel', '#1D2024'];
  const FIXED = { dark: ['lacquer', '#191919'], frame: BLACK, wood: ['wood', '#4A3222'], leg: ['wood', '#33221A'], trim: ['brass', '#B59454'], stone: ['stone', '#EFEDE8'], paint: ['paint', '#FFFFFF'], stitch: ['stitch', '#D8CBB4'], box: ['leather', '#8A4A28'], seam: ['lacquer', '#D9CDB8'] };

  // ───────────────────────────── 9. Danh mục ─────────────────────────────
  // pil: [loại, x, màu, xoay, nhô trước]; thr: [phía ±1, tâm z, {w, inL, drop}]; parts: các hộp va chạm [x0, x1, z0, z1]
  const D = (id, name, group, W, dp, H, S, preset, o) => Object.assign({ id, name, group, size: { width: W, depth: dp, height: H }, seat: S, preset }, o);
  const CATALOG = [
    D('sofa_archibald_armchair', 'Poltrona Frau Archibald Armchair', 'compact', 0.95, 0.9, 0.8, 0.42, 'cognac_leather', { mats: { frame: GUN }, pil: [['rec', 0.03, 'p1', 7]], thr: [-1, 0.6, { w: 0.34, inL: 0.4, drop: 0.3 }] }),
    D('sofa_togo_loveseat_175', 'Ligne Roset Togo 2-Seater', 'compact', 1.75, 1.02, 0.7, 0.38, 'olive_velvet', { pil: [['sq', -0.5, 'p1', 9], ['rec', 0.48, 'p2', -8]], thr: [1, 0.72, { inL: 0.5 }] }),
    D('sofa_minotti_seymour_185', 'Minotti Seymour 2-Seater', 'compact', 1.85, 0.96, 0.76, 0.42, 'pearl_greige', { mats: { frame: BRONZE }, pil: [['sq', -0.46, 'p1', 11], ['sq', 0.47, 'p2', -8]], thr: [1, 0.66, { w: 0.44 }] }),
    D('sofa_bambole_loveseat_170', 'B&B Italia Le Bambole 2-Seater', 'compact', 1.7, 0.98, 0.75, 0.42, 'ivory_boucle', { pil: [['sq', -0.33, 'p1', 10], ['rec', 0.3, 'p2', -9]], thr: [1, 0.66, { w: 0.44 }] }),
    D('sofa_masteri_straight_230', 'Masteri Modern Luxury 3-Seater', 'straight', 2.3, 0.96, 0.76, 0.42, 'masteri_slate_fabric', { pil: [['sq', -0.74, 'p1', 10], ['rec', -0.52, 'p2', 6, 0.13], ['sq', 0.74, 'p2', -12]], thr: [1, 0.69, { w: 0.46 }] }),
    D('sofa_minotti_freeman_245', 'Minotti Freeman Duvet 3.5-Seater', 'straight', 2.45, 1.02, 0.78, 0.41, 'taupe_nubuck', { mats: { frame: BRONZE }, pil: [['sq', -0.76, 'p1', 11], ['rec', -0.54, 'p2', 7, 0.13], ['sq', 0.76, 'p2', -9]], thr: [1, 0.745, { w: 0.46 }] }),
    D('sofa_minotti_andersen_250', 'Minotti Andersen Slim', 'straight', 2.5, 1.0, 0.8, 0.43, 'anthracite_linen', { mats: { frame: PEWTER }, pil: [['sq', -0.9, 'p1', 12], ['sq', 0.92, 'p1', -8], ['rec', 0.68, 'p2', -14, 0.12]], thr: [-1, 0.72, { w: 0.46 }] }),
    D('sofa_poliform_bristol_255', 'Poliform Bristol Double-Cushion', 'straight', 2.55, 1.04, 0.76, 0.4, 'pearl_greige', { pil: [['rec', -0.72, 'p1', 9], ['rec', 0.72, 'p2', -7]], thr: [1, 0.8, { w: 0.44 }] }),
    D('sofa_baxter_budapest_240', 'Baxter Budapest Soft Leather', 'straight', 2.4, 1.06, 0.75, 0.41, 'cognac_leather', { pil: [['sq', -0.62, 'p1', 13], ['rec', 0.6, 'p2', -8]], thr: [1, 0.78, { w: 0.46 }] }),
    D('sofa_baxter_chester_255', 'Baxter Chester Moon', 'straight', 2.55, 1.07, 0.67, 0.41, 'espresso_leather', { pil: [['sq', -0.68, 'p1', 10], ['rec', 0.68, 'p2', -9]], thr: [1, 0.76, { w: 0.46 }] }),
    D('sofa_bb_charles_l_290', 'B&B Italia Charles L-Shape', 'l_shape', 2.9, 1.75, 0.73, 0.42, 'anthracite_linen', { L: [0.98, 1.0], mats: { frame: ALU }, pil: [['sq', -1.02, 'p1', 11], ['rec', -0.78, 'p2', 7, 0.12], ['sq', 0.98, 'p1', -10]], thr: [-1, 0.72, { w: 0.44 }] }),
    D('sofa_tufty_time_l_310', 'B&B Italia Tufty-Time 20 L-Shape', 'l_shape', 3.1, 1.8, 0.68, 0.38, 'ivory_boucle', { L: [1.192, 0.93], pil: [['sq', -0.94, 'p1', 12], ['rec', -0.7, 'p2', 7, 0.12], ['sq', 1.1, 'p2', -10]], thr: [-1, 0.84, {}] }),
    D('sofa_flexform_groundpiece_300', 'Flexform Groundpiece L-Shape', 'l_shape', 3.0, 1.75, 0.72, 0.4, 'pearl_greige', { L: [1.0, 1.02], pil: [['sq', -0.85, 'p1', 10], ['rec', -0.6, 'p2', 8, 0.12], ['sq', 1.05, 'p1', -12]], thr: [1, 1.38, { inL: 0.55 }] }),
    D('sofa_rh_cloud_l_280', 'RH Cloud Modular L-Shape', 'l_shape', 2.8, 1.7, 0.82, 0.44, 'ivory_boucle', { L: [0.98, 0.98], pil: [['sq', -0.86, 'p1', 11], ['rec', -0.62, 'p2', 7, 0.13], ['sq', 0.95, 'p2', -10]], thr: [-1, 0.735, { w: 0.42 }] }),
    D('sofa_minotti_horizonte_l_325', 'Minotti Horizonte Plinth L-Shape', 'l_shape', 3.25, 1.85, 0.76, 0.41, 'masteri_slate_fabric', { L: [1.0, 1.05], pil: [['sq', -0.88, 'p1', 9], ['rec', -0.64, 'p2', 7, 0.12], ['sq', 1.05, 'p1', -12], ['rec', 0.82, 'p2', -6, 0.13]], thr: [1, 0.75, { w: 0.44 }] }),
    D('sofa_saint_germain_265', 'Poliform Saint-Germain Curved', 'curved_duplex', 2.65, 1.15, 0.72, 0.41, 'ivory_boucle', { pil: [['sq', -0.7, 'p1', 14], ['rec', -0.46, 'p2', 9, 0.12], ['sq', 0.72, 'p2', -14]], thr: [1, 0.6, { w: 0.42 }] }),
    D('sofa_bb_bend_280', 'B&B Italia Bend-Sofa Sculptural', 'curved_duplex', 2.8, 1.18, 0.74, 0.39, 'taupe_nubuck', { pil: [['sq', -0.7, 'p1', 12], ['rec', 0.35, 'p2', -7]], thr: [1, 0.56, { w: 0.42, inL: 0.55 }] }),
    D('sofa_bb_camaleonda_290', 'B&B Italia Camaleonda Modular', 'curved_duplex', 2.9, 1.92, 0.67, 0.4, 'cognac_leather', { L: [0.96, 0.9667], noFlip: false, mats: { frame: ALU }, pil: [['sq', -0.86, 'p1', 10], ['rec', 0.95, 'p2', -8]], thr: [1, 1.44, { inL: 0.55, w: 0.46 }] }),
    D('sofa_edra_ontherocks_340', 'Edra On The Rocks Double-Sided Island', 'curved_duplex', 3.4, 1.55, 0.78, 0.4, 'olive_velvet', { pil: [['sq', -0.62, 'p1', 10], ['rec', -0.2, 'p2', -7]], thr: [-1, 0.8, { w: 0.46, inL: 0.5 }] }),
    D('sofa_duplex_ushape_360', 'Penthouse U-Shape Grand Lounge', 'curved_duplex', 3.6, 1.85, 0.76, 0.42, 'espresso_leather', { U: [1.0, 1.02], pil: [['sq', -1.3, 'p1', 13], ['rec', -1.06, 'p2', 8, 0.12], ['sq', 1.3, 'p2', -11], ['rec', 0.0, 'p1', 6]], thr: [1, 0.75, { w: 0.44 }] }),
  ];
  const byId = new Map(CATALOG.map((c) => [c.id, c])), RANGE = { compact: '0.95–1.85', straight: '2.30–2.55', l_shape: '2.80–3.25', curved_duplex: '2.65–3.60' };
  const SOFA_CATALOG = CATALOG.map((c) => ({ id: c.id, name: c.name, group: c.group, range: RANGE[c.group], size: Object.assign({}, c.size), seatHeight: c.seat, upholsteryPreset: c.preset, chaise: !!c.L, uShape: !!c.U }));

  // ───────────────────────────── 10. API ─────────────────────────────
  const geoCache = new Map();
  let ao = null;
  /** Bóng tiếp xúc sàn: mép mờ dần. */
  function aoMat() {
    if (ao) return ao;
    // hai ô: trái = bóng gầm (chữ nhật bo góc mềm), phải = bóng tròn dưới chân
    const N = 64, c = document.createElement('canvas'); c.width = 2 * N; c.height = N; const g = c.getContext('2d'), im = g.createImageData(2 * N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const e = (q) => max(0, 1 - min(q, N - 1 - q) / (N * 0.26)), h = (N - 1) / 2;
      im.data[(y * 2 * N + x) * 4 + 3] = 165 * pow(smooth(1 - min(1, Math.hypot(e(x), e(y)))), 0.85);
      im.data[(y * 2 * N + x + N) * 4 + 3] = 150 * smooth(1 - min(1, Math.hypot(x - h, y - h) / (h - 1)));
    }
    g.putImageData(im, 0, 0); const t = new T.CanvasTexture(c);
    return ao = { t, m: new T.MeshBasicMaterial({ color: 0x000000, map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }) };
  }
  function aoGeo(feet) {
    const pos = [], uv = [], idx = [];
    feet.forEach(([x, z, w, d], i) => { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { pos.push(x + a * w / 2, 0.002, z + b * d / 2); uv.push((w < 0.3 ? 0.508 : 0.008) + (a + 1) * 0.242, (b + 1) / 2); } idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3); });
    const g = makeGeo(pos, uv, idx); g.computeVertexNormals(); return g;
  }
  const round4 = (v) => Math.round(v * 1e4) / 1e4;
  /**
   * @param {string} id  id trong SOFA_CATALOG
   * @param {{upholsteryPreset?: string, chaiseSide?: 'left'|'right', withPillows?: boolean, withThrow?: boolean,
   *          x?: number, y?: number, z?: number, rotY?: number}} [options]
   *        (x, y, z): vị trí giữa mép sau lưng sofa trên sàn · rotY: radian · withPillows, withThrow: mặc định có
   *        chaiseSide: mặc định 'right' (vế dài ở +X, bên phải khi nhìn từ phía trước). Áp dụng cho các mẫu có vế: 5 mẫu chữ L và Camaleonda
   * @returns {THREE.Group} userData: { collider, colliders, sofa }
   */
  function createSofa(id, options) {
    const o = options || {}, c = byId.get(id);
    if (!c) throw new Error('SofasLibrary: không có mẫu sofa "' + id + '". Các id hợp lệ: ' + CATALOG.map((k) => k.id).join(', '));
    let pid = c.preset;
    if (o.upholsteryPreset !== undefined && o.upholsteryPreset !== null) { if (upById.has(o.upholsteryPreset)) pid = o.upholsteryPreset; else console.warn('SofasLibrary: không có upholsteryPreset "' + o.upholsteryPreset + '", dùng "' + pid + '". Có: ' + UPHOLSTERY_PRESETS.map((p) => p.id).join(', ')); }
    let side = 'right';
    if (o.chaiseSide !== undefined && o.chaiseSide !== null) { if (!c.L) { if (o.chaiseSide !== 'right' && o.chaiseSide !== 'left') console.warn('SofasLibrary: chaiseSide phải là "left" hoặc "right".'); } else if (o.chaiseSide === 'left' || o.chaiseSide === 'right') side = o.chaiseSide; else console.warn('SofasLibrary: chaiseSide "' + o.chaiseSide + '" không hợp lệ, dùng "right".'); }
    const flip = side === 'left', k = flip ? -1 : 1, { width: W, depth: dp, height: H } = c.size, key = id + (flip ? '|left' : '');
    let geo = geoCache.get(key);
    if (!geo) { const P = new Parts(id.length * 977 + id.charCodeAt(6)); B[id](P, W, dp, H); geo = P.merge([W, dp, H], flip); geo.ao = aoGeo(geo.feet); geoCache.set(key, geo); }
    const s = c.thr[0] * k, F = () => geo.field || (geo.field = field(geo.slots, s)), pil = o.withPillows !== false, thr = o.withThrow !== false;
    if (pil && !geo.pil) { const Q = new Parts(id.length * 31 + 7); pillows(Q, F(), c.seat, c.pil, k); geo.pil = Q.merge(); }
    if (thr && !geo.thr) { const Q = new Parts(id.length * 17 + 3); throwOver(Q, F(), s, c.thr[1], c.thr[2]); geo.thr = Q.merge(); }
    if (geo.pil && geo.thr) geo.field = null; // xong việc, trả bộ nhớ
    const p = upById.get(pid), mats = Object.assign({}, FIXED, c.mats, { body: p.body, p1: p.p1, p2: p.p2, throw: p.throw });
    if (p.body[1] === '#8B4B2A' || p.body[1] === '#3F2D24') mats.box = ['leather', '#3A2B22']; // thân đã là da nâu: hộc kệ chuyển Espresso để vẫn tách khối
    const mp = createMaterialPack(), g = new T.Group(); g.name = 'sofa:' + id;
    for (const [part, pre] of [[geo, ''], [pil && geo.pil, 'pillow:'], [thr && geo.thr, '']]) if (part) for (const slot in part.slots) { const m = new T.Mesh(part.slots[slot], mp.material(...mats[slot])); m.name = pre + slot; m.castShadow = slot !== 'stitch'; m.receiveShadow = true; g.add(m); }
    const a = new T.Mesh(geo.ao, aoMat().m); a.name = 'contactAO'; a.renderOrder = 1; g.add(a);
    const boxOf = (x0, x1, z0, z1) => ({ width: round4(x1 - x0), depth: round4(z1 - z0), height: H, center: { x: round4(k * (x0 + x1) / 2), y: H / 2, z: round4((z0 + z1) / 2) } }), U = g.userData, X = W / 2;
    U.collider = boxOf(-X, X, 0, dp);
    U.colliders = c.L ? [boxOf(-X, X, 0, c.L[0]), boxOf(X - c.L[1], X, c.L[0], dp)] : c.U ? [boxOf(-X, X, 0, c.U[0]), boxOf(-X, -X + c.U[1], c.U[0], dp), boxOf(X - c.U[1], X, c.U[0], dp)] : [boxOf(-X, X, 0, dp)];
    U.sofa = { id, name: c.name, group: c.group, upholsteryPreset: pid, seatHeight: c.seat, chaiseSide: c.L ? side : null, withPillows: pil, withThrow: thr };
    g.position.set(o.x || 0, o.y || 0, o.z || 0); g.rotation.y = o.rotY || 0;
    return g;
  }
  const rect = (q, c) => { const b = new T.Box3(V(c.center.x - c.width / 2, 0, c.center.z - c.depth / 2), V(c.center.x + c.width / 2, c.height, c.center.z + c.depth / 2)).applyMatrix4(q.matrixWorld); return { x1: b.min.x, z1: b.min.z, x2: b.max.x, z2: b.max.z }; };
  /** Các hình chữ nhật (AABB) sofa chiếm trên sàn trong tọa độ cảnh, đã tính vị trí và góc xoay. Chữ L: 2, chữ U: 3. */
  function getFootprints(q) { q.updateWorldMatrix(true, false); return q.userData.colliders.map((c) => rect(q, c)); }
  /** Một hình chữ nhật bao cả sofa. */
  function getFootprint(q) { q.updateWorldMatrix(true, false); return rect(q, q.userData.collider); }
  /** Giải phóng toàn bộ GPU cache (khi đóng tour). */
  function dispose() {
    geoCache.forEach((g) => { for (const p of [g, g.pil, g.thr]) if (p) for (const k in p.slots) p.slots[k].dispose(); g.ao.dispose(); }); geoCache.clear();
    if (pack) pack.dispose(); if (ao) { ao.t.dispose(); ao.m.dispose(); ao = null; }
  }

  root.SofasLibrary = { VERSION: '1.0.0', SOFA_CATALOG, UPHOLSTERY_PRESETS, createSofa, createMaterialPack, getFootprint, getFootprints, dispose, _geoCache: geoCache };
})(typeof window !== 'undefined' ? window : globalThis);
