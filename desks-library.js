/*!
 * desks-library.js — 20 mẫu bàn làm việc 3D thủ tục cho khu +1, dùng trong Tour Nội Thất 3D (Three.js r128 trở lên, offline)
 *
 *   const ban = DesksLibrary.createDesk('desk_masteri_luxury_140', { x: 1, z: 2, rotY: Math.PI / 2 });
 *   scene.add(ban);
 *   ban.add(ChairsLibrary.createChair('office_aeron', ban.userData.seatSlot)); // ghế vào đúng chỗ ngồi
 *
 * Quy ước: 1 unit = 1 m. GỐC (0,0,0) = GIỮA MÉP SAU BÀN, TRÊN SÀN. Lưng bàn áp tường tại z = 0, người ngồi ở phía +Z.
 * userData.collider  = { width, depth, height, center }: hộp bao cả bàn (chưa xoay, không tính phụ kiện để trên mặt bàn)
 * userData.colliders = [ …cùng dạng ]: bàn chữ L có 2 hộp, chừa trống góc ngồi; mẫu khác có 1 hộp
 * userData.seatSlot  = { x, z, rotY } theo hệ trục của bàn; seatSlots là mảng (bàn đôi có 2). Tọa độ cảnh: DesksLibrary.getSeat(ban)
 * Hình học, texture, vật liệu cache dùng chung: đừng dispose() từng bàn; đóng cả tour thì gọi DesksLibrary.dispose().
 * Kim loại (đồng, chrome) cần scene.environment để có phản xạ.
 */
(function (root) {
  'use strict';
  const T = root.THREE;
  if (!T) throw new Error('desks-library.js: cần nạp three.js trước (window.THREE).');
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
  /** Hộp bo theo 6 mặt phẳng giới hạn. */
  const bb = (x0, x1, y0, y1, z0, z1, r = 0.0015) => box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, abs(x1 - x0), abs(y1 - y0), abs(z1 - z0), r, { k: 1 });
  /** Cắt phẳng đầu chân xiên tại mặt sàn. */
  const ground = (g) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, 0); return g; };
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
  function flute(line, pitch, depth, keep) {
    const c = [0], n = line.length; for (let i = 0; i < n; i++) c.push(c[i] + Math.hypot(line[(i + 1) % n][0] - line[i][0], line[(i + 1) % n][1] - line[i][1]));
    const L = c[n], N = Math.round(L / pitch), K = 5, out = []; let j = 0;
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

  /** Gom chi tiết theo slot vật liệu rồi trộn: mỗi slot 1 mesh. lv = tầng chuyển động của chân nâng hạ (0 đứng yên, 1 đốt giữa, 2 mặt bàn). */
  class Parts {
    constructor(seed) { this.slots = {}; this.rand = rng(seed); this.lights = []; this.feet = []; this.setups = []; this.lv = 0; this.free = false; this.mx = null; }
    add(slot, ...geos) {
      const key = slot + (this.lv ? '@' + this.lv : ''), fixed = slot === 'screen' || slot === 'digits';
      for (const g of geos) {
        if (this.mx) g.applyMatrix4(this.mx);
        const u = g.attributes.uv; if (!fixed) { const du = this.rand(), dv = this.rand(); for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) + du, u.getY(i) + dv); } // lệch vân để các tấm không trùng vân
        g.free = this.free; (this.slots[key] = this.slots[key] || []).push(g);
      }
      return this;
    }
    /** Chi tiết nhỏ tô màu theo đỉnh: gộp mọi màu vào 1 lần vẽ. */
    paint(hex, ...geos) { const c = new T.Color(hex); if (!NEW_COLOR) c.convertSRGBToLinear(); geos.forEach((g) => { g.tint = c; }); return this.add('paint', ...geos); }
    /** Dựng trong hệ trục cục bộ rồi đặt vào vị trí (x, z) xoay ry. */
    at(x, z, ry, fn) { this.mx = new T.Matrix4().makeRotationY(ry).setPosition(x, 0, z); fn(); this.mx = null; }
    foot(x, z, w, d) { this.feet.push([x, z, w, d]); }
    light(x, y, z, k = 1) { this.lights.push([x, y, z, k, this.lv]); }
    /** size = [W, D, H]: khớp phủ bì đúng số đo; bỏ trống = giữ nguyên (phụ kiện). flip = lật gương trái/phải. */
    merge(size, flip) {
      const s = V(1, 1, 1), slots = {}, fx = flip ? -1 : 1; let cx = 0, z0 = 0;
      if (size) {
        const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9), p = V(0, 0, 0);
        for (const g of Object.values(this.slots).flat()) { if (g.free) continue; const a = g.attributes.position; for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i); lo.min(p); hi.max(p); } }
        s.set(size[0] / (hi.x - lo.x), size[2] / hi.y, size[1] / (hi.z - lo.z)); cx = (hi.x + lo.x) / 2; z0 = lo.z;
      }
      for (const k in this.slots) {
        let nv = 0, ni = 0; for (const g of this.slots[k]) { nv += g.attributes.position.count; ni += g.index.count; }
        const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), col = this.slots[k][0].tint ? new Float32Array(nv * 3) : null, img = /screen|digits/.test(k);
        let v = 0, q = 0;
        for (const g of this.slots[k]) {
          const a = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
          for (let i = 0; i < a.count; i++) {
            const j = (v + i) * 3; pos[j] = (a.getX(i) - cx) * s.x * fx; pos[j + 1] = a.getY(i) * s.y; pos[j + 2] = (a.getZ(i) - z0) * s.z;
            nor[j] = n.getX(i) * fx; nor[j + 1] = n.getY(i); nor[j + 2] = n.getZ(i); uv[(v + i) * 2] = img && flip ? 1 - u.getX(i) : u.getX(i); uv[(v + i) * 2 + 1] = u.getY(i);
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
      return { slots, lights: this.lights.map((l) => [l[0] * fx, ...l.slice(1)]), feet: this.feet.map((f) => [f[0] * fx, ...f.slice(1)]), setups: this.setups, fit: [s.x, s.y, s.z, cx, z0] };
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
      mesh: lazy(() => { const a = canvas(32, 32, '#000'); a.fillStyle = '#fff'; a.fillRect(0, 0, 32, 8); a.fillRect(0, 0, 8, 32); return { alphaMap: tex(a, 0.014, 0.014), k: 1 }; }),
      screen: lazy(() => { // hình nền hoàng hôn dịu, không chữ
        const w = 512, h = 288, g = canvas(w, h, '#000'), s = g.createLinearGradient(0, 0, 0, h); [[0, '#27364d'], [0.45, '#6d6f86'], [0.68, '#c99c83'], [1, '#e2bd97']].forEach((c) => s.addColorStop(...c)); g.fillStyle = s; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(255,232,200,.85)'; g.beginPath(); g.arc(345, 158, 17, 0, 7); g.fill();
        ['#8d7078', '#5d5364', '#393e50', '#1f2735'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, 172 + i * 25 + 20 * sin(x / (95 - i * 13) + i * 2.1) + 8 * sin(x / 31 + i)); g.lineTo(w, h); g.fill(); });
        g.fillStyle = 'rgba(16,20,28,.5)'; g.fillRect(176, 266, 160, 15); for (let i = 0; i < 8; i++) { g.fillStyle = ['#c9d4e0', '#d9a36c', '#8fb0a8', '#cfc6b8'][i % 4]; g.fillRect(183 + i * 19, 269, 9, 9); }
        const t = tex(g, 1, 1, true); t.wrapS = t.wrapT = T.ClampToEdgeWrapping; return { emissiveMap: t, k: 1 };
      }),
    };
    // loại → [bộ texture, thông số PBR]
    const kinds = {
      wood: ['wood', { roughness: 0.62, metalness: 0, bumpScale: 0.0016 }], lacquer: [null, { roughness: 0.6, metalness: 0 }], stone: ['stone', { roughness: 0.32, metalness: 0 }],
      leather: ['leather', { roughness: 0.45, metalness: 0.03, bumpScale: 0.0008 }], stitch: ['stitch', { roughness: 0.7, metalness: 0, alphaTest: 0.4 }],
      steel: [null, { roughness: 0.48, metalness: 0.45 }], brass: ['brushed', { roughness: 0.28, metalness: 0.86, bumpScale: 0.0003 }], chrome: [null, { roughness: 0.14, metalness: 0.92 }], alu: ['brushed', { roughness: 0.36, metalness: 0.8, bumpScale: 0.0003 }],
      glass: [null, { roughness: 0.08, metalness: 0, transparent: true, opacity: 0.34, depthWrite: false }], led: [null, { roughness: 0.5, metalness: 0 }],
      mesh: ['mesh', { roughness: 0.5, metalness: 0.45, alphaTest: 0.4, side: T.DoubleSide }], paint: [null, { roughness: 0.55, metalness: 0.02, vertexColors: true }],
      screen: ['screen', { roughness: 0.55, metalness: 0, emissiveIntensity: 0.62 }],
    };
    function material(kind, hex) {
      const key = kind + hex; let m = mats.get(key);
      if (m) return m;
      if (!kinds[kind]) throw new Error('DesksLibrary: không có vật liệu "' + kind + '"');
      const [set, props] = kinds[kind], s = set ? sets[set]() : { k: 1 };
      m = new T.MeshStandardMaterial(props);
      m.color.set(hex); if (!NEW_COLOR) m.color.convertSRGBToLinear();
      m.color.multiplyScalar(s.k);
      for (const k of ['map', 'bumpMap', 'alphaMap', 'emissiveMap']) if (s[k]) m[k] = s[k];
      if (s.emissiveMap) m.emissive.setRGB(1, 1, 1);
      m.name = 'desk:' + kind + ':' + hex;
      if (kind === 'led') { m.emissive.copy(m.color); m.color.multiplyScalar(0.4); }
      mats.set(key, m); return m;
    }
    /** Màn hình LED của bảng điều khiển: chỉ có 47 giá trị (72…118 cm) nên cache theo số. */
    function digits(cm) {
      const key = 'digits' + cm; let m = mats.get(key); if (m) return m;
      const g = canvas(64, 32, '#070809'); g.fillStyle = '#ffd9a0'; g.font = 'bold 26px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(cm), 32, 17);
      m = new T.MeshStandardMaterial({ color: 0x050505, roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0.9, emissiveMap: tex(g, 1, 1, true) }); mats.set(key, m); return m;
    }
    pack = { material, digits, kinds: Object.keys(kinds), textures, dispose() { textures.forEach((t) => t.dispose()); mats.forEach((m) => m.dispose()); mats.clear(); pack = null; } };
    return pack;
  }

  // ───────────────────────────── 4. Chi tiết bàn dùng chung ─────────────────────────────
  /** Mặt bàn chữ nhật bo góc, có thể kèm lỗ luồn dây. */
  function top(P, x0, x1, z0, z1, y1, t, o = {}) {
    const gs = o.gr || []; P.add(o.slot || 'top', plate(o.line || rrect(x0, x1, z0, z1, o.r || 0.008), edge(o.edge || 'soft', y1 - t, y1, o.k), { holes: gs.map(([x, z]) => ({ x, z, r: 0.03, h: min(0.014, t - 0.002) })), grain: o.grain }));
    gs.forEach(([x, z]) => grommet(P, x, y1, z, min(0.014, t - 0.002)));
  }
  /** Nắp luồn dây: vành nhôm phay lọt lòng lỗ khoét, nắp hé để lộ khe đi dây. */
  function grommet(P, x, y, z, h) {
    const f0 = P.free; P.free = true; // vành nhô 1 mm, không tính vào cao độ mặt bàn
    P.add('metal', lathe([[0.0245, -h + 0.001], [0.0298, -h + 0.001], [0.0298, 0], [0.0325, 0.0002], [0.032, 0.0011], [0.0255, 0.0011], [0.0245, 0]], x, y, z, 32));
    P.add('dark', disc(x, y - h + 0.0008, z, 0.0245, 0.001));
    const c = []; for (let i = 0; i <= 18; i++) { const a = (-25 + 230 * i / 18) * PI / 180; c.push([x + 0.0243 * cos(a), z + 0.0243 * sin(a)]); } P.add('metal', plate(c, edge('soft', y - 0.003, y - 0.0004, 0.0004))); P.free = f0;
  }
  /** Mặt ngăn kéo quét theo chiều ngang: 'gola' = vát 45° mép trên, 'slant' = mặt nghiêng, 'none' = phẳng nhấn mở. */
  function front(P, slot, x0, x1, y0, y1, z, pull) {
    const t = 0.018, h = y1 - y0, c = 0.0012;
    const s = pull === 'gola' ? [[0, 0], [t - c, 0], [t, c], [t, h - 0.013], [t - 0.012, h - 0.001], [0, h]] : pull === 'slant' ? [[0, 0], [t + 0.006, 0], [t + 0.0075, c], [0.004, h - c], [0.003, h], [0, h]] : [[0, 0], [t - c, 0], [t, c], [t, h - c], [t - c, h], [0, h]];
    P.add(slot, sweep([V(x0, y0, z - t), V(x1, y0, z - t)], { up: UP, w: 1, sec: () => s }));
  }
  /**
   * Hộc tủ: thùng + lõi tối + các mặt trước tách nhau bằng khe bóng 4 mm.
   * rows: tỉ lệ chiều cao từ dưới lên · cols: tỉ lệ bề ngang · pull: 'gola' | 'slant' | 'none' · door: cánh mở (thớ đứng)
   */
  function chest(P, o) {
    const { x0, x1, y0, y1, z0, z1 } = o, s = o.slot || 'body', f = o.front || s, t = 0.016, zc = z1 - 0.022, g = 0.004, rows = o.rows || [1], cols = o.cols || [1], pull = o.pull || 'gola';
    P.add(s, bb(x0, x0 + t, y0, y1, z0, zc), bb(x1 - t, x1, y0, y1, z0, zc), bb(x0 + t, x1 - t, y0, y0 + t, z0, zc), bb(x0 + t, x1 - t, y0 + t, y1, z0, z0 + 0.008));
    if (o.top) P.add(s, bb(x0 + t, x1 - t, y1 - t, y1, z0, zc));
    P.add('dark', bb(x0 + 0.004, x1 - 0.004, y0 + 0.004, y1 - (o.top ? 0.004 : 0.0005), zc - 0.004, z1 - 0.0185, 0.0005));
    const sr = rows.reduce((a, b) => a + b), sc = cols.reduce((a, b) => a + b); let y = y0;
    rows.forEach((r) => {
      const h = (y1 - y0) * r / sr, ch = pull === 'gola' ? 0.02 : g; let x = x0;
      cols.forEach((c, i) => {
        const w = (x1 - x0) * c / sc, a = x + (i ? g / 2 : 0), b = x + w - (i < cols.length - 1 ? g / 2 : 0);
        if (o.door) P.add(f, bb(a, b, y + (r === rows[0] ? 0 : g / 2), y + h - g / 2, z1 - 0.018, z1, 0.0014)); else front(P, f, a, b, y + 0.0005, y + h - ch, z1, pull);
        x += w;
      });
      y += h;
    });
  }
  /** Khay đi dây thép lưới treo gầm bàn. */
  function tray(P, x0, x1, y, z) {
    const w = 0.11, h = 0.07, q = (a, b, c, d) => { const g = makeGeo([...a, ...b, ...c, ...d], [0, 0, x1 - x0, 0, 0, w, x1 - x0, w], [0, 1, 2, 2, 1, 3]); return shade(g); };
    P.add('mesh', q([x0, y - h, z], [x1, y - h, z], [x0, y - h, z + w], [x1, y - h, z + w]), q([x0, y - h, z], [x1, y - h, z], [x0, y - 0.01, z], [x1, y - 0.01, z]), q([x0, y - h, z + w], [x1, y - h, z + w], [x0, y - 0.03, z + w], [x1, y - 0.03, z + w]));
    P.add('frame', rod(V(x0, y - 0.03, z + w), V(x1, y - 0.03, z + w), 0.005, 0.005, { radial: 6 }));
    for (const x of [x0 + 0.01, x1 - 0.01]) P.add('frame', bb(x - 0.008, x + 0.008, y - h - 0.002, y, z - 0.003, z, 0.0005), bb(x - 0.008, x + 0.008, y - h - 0.003, y - h - 0.0005, z, z + w, 0.0005));
  }
  /** Khung chân chữ U / chữ nhật bằng thép hộp ở vị trí x. */
  function uleg(P, x, z0, z1, y1, w = 0.03, t = 0.03, o = {}) {
    const s = o.slot || 'frame'; P.add(s, bb(x - w / 2, x + w / 2, 0, y1, z0, z0 + t), bb(x - w / 2, x + w / 2, 0, y1, z1 - t, z1), bb(x - w / 2 + 0.0004, x + w / 2 - 0.0004, 0.0004, t, z0 + t - 0.002, z1 - t + 0.002));
    if (o.head) P.add(s, bb(x - w / 2 + 0.0004, x + w / 2 - 0.0004, y1 - t, y1 - 0.0004, z0 + t - 0.002, z1 - t + 0.002));
    P.foot(x, (z0 + z1) / 2, w + 0.05, z1 - z0 + 0.05);
  }
  const post = (P, slot, x, z, y0, y1, w) => { P.add(slot, bb(x - w / 2, x + w / 2, y0, y1, z - w / 2, z + w / 2)); if (!y0) P.foot(x, z, w + 0.07, w + 0.07); };
  /** Dải LED âm rãnh: máng tối + thanh phát sáng. */
  function strip(P, x0, x1, y, z, up) { P.add('dark', bb(x0 - 0.004, x1 + 0.004, y, y + 0.006, z - 0.009, z + 0.009, 0.0005)); P.add('led', bb(x0, x1, up ? y + 0.005 : y - 0.0015, up ? y + 0.0075 : y + 0.001, z - 0.0055, z + 0.0055, 0.0005)); }

  /** Chân nâng hạ 3 đốt lồng nhau. dir: hướng đế ('z' | 'x'). Dựng ở cao độ thấp nhất Y (mặt dưới bàn). */
  function lift(P, x, z, Y, o = {}) {
    const L = o.len || 0.6, a = o.w || 0.085, b = o.d || 0.058, k = o.dir === 'x', q = (w, d, y0, y1, r) => (k ? bb(x - d / 2, x + d / 2, y0, y1, z - w / 2, z + w / 2, r) : bb(x - w / 2, x + w / 2, y0, y1, z - d / 2, z + d / 2, r));
    const fx = x + (k ? o.shift || 0 : 0), fz = z + (k ? 0 : o.shift || 0);
    // đế chữ T bẹt, thuôn hai đầu
    const line = k ? rrect(fx - L / 2, fx + L / 2, fz - 0.036, fz + 0.036, 0.012) : rrect(fx - 0.036, fx + 0.036, fz - L / 2, fz + L / 2, 0.012);
    P.lv = 0; P.add('frame', plate(line, [[0.002, 0.004], [0, 0.007], [0, 0.015], [0.006, 0.026]]), q(a, b, 0.024, Y - 0.05, 0.003));
    for (const s of [-1, 1]) { const u = L / 2 - 0.03; P.add('dark', disc(k ? fx + s * u : fx, 0, k ? fz : fz + s * u, 0.018, 0.006, 12)); }
    P.foot(fx, fz, k ? L + 0.08 : 0.15, k ? 0.15 : L + 0.08);
    P.lv = 1; P.add('frame', q(a - 0.013, b - 0.013, 0.05, Y - 0.032, 0.002));
    P.lv = 2; P.add('frame', q(a - 0.026, b - 0.026, 0.07, Y - 0.01, 0.002), q(a + 0.05, b + 0.05, Y - 0.014, Y - 0.0005, 0.002));
  }
  /** Bảng điều khiển nhớ vị trí, gắn dưới mép trước. */
  function keypad(P, x, Y, z) {
    P.add('dark', bb(x - 0.062, x + 0.062, Y - 0.03, Y - 0.0005, z - 0.05, z - 0.002, 0.003));
    const g = new T.PlaneGeometry(0.036, 0.018); g.translate(x - 0.036, Y - 0.0155, z - 0.0014); P.add('digits', g);
    for (let i = 0; i < 5; i++) P.add('metal', move(disc(0, 0, 0, 0.0045, 0.0014, 12), x - 0.006 + i * 0.0135, Y - 0.0155, z - 0.0024, PI / 2));
  }

  // ───────────────────────────── 5. Phụ kiện (không có cây, hoa) ─────────────────────────────
  const INK = '#1C1E21', SILVER = '#B9BCC0';
  function monitor(P, x, y, z, o = {}) { // 27 inch: 0,614 × 0,362 m; y = mặt đặt chân đế
    const w = 0.614, h = 0.362, yc = y + (o.lift || 0.115) + h / 2, r = o.yaw || 0, geo = [];
    const put = (slot, g) => { move(g, 0, 0, 0, 0, r); g.translate(x, 0, z); slot === 'paint' ? P.paint(INK, g) : P.add(slot, g); };
    put('paint', box(0, yc, 0, w, h, 0.011, 0.003, { k: 1 })); put('paint', box(0, yc - 0.03, -0.015, 0.34, 0.2, 0.024, 0.01, { k: 2 }));
    const s = new T.PlaneGeometry(w - 0.01, h - 0.014); s.translate(0, yc + 0.002, 0.0062); put('screen', s);
    if (!o.arm) { put('paint', box(0, (y + yc) / 2, -0.034, 0.05, yc - y, 0.014, 0.003, { k: 1 })); put('paint', box(0, y + 0.0045, -0.02, 0.23, 0.008, 0.14, 0.003, { k: 1 })); }
    return geo;
  }
  function laptop(P, x, y, z) { // z = mép bản lề; mở 108°
    const w = 0.315, d = 0.218, a = 18 * PI / 180;
    P.paint(SILVER, box(x, y + 0.0075, z + d / 2, w, 0.012, d, 0.004, { k: 1 })); P.paint(INK, qb(x, y + 0.0138, z + 0.075, w - 0.034, 0.0012, 0.098)); P.paint('#A6A9AD', qb(x, y + 0.0138, z + 0.172, 0.11, 0.0008, 0.07));
    const lid = box(0, d / 2, 0, w, d, 0.006, 0.0028, { k: 1 }), s = new T.PlaneGeometry(w - 0.012, d - 0.016); s.translate(0, d / 2 + 0.002, 0.0036);
    for (const g of [lid, s]) { move(g, 0, 0, 0, -a); g.translate(x, y + 0.012, z + 0.002); } P.paint(SILVER, lid); P.add('screen', s);
  }
  function keyboard(P, x, y, z) {
    P.paint('#C9CBCE', box(x, y + 0.005, z, 0.33, 0.008, 0.118, 0.003, { k: 1 }));
    const keys = []; for (let r = 0; r < 5; r++) { const n = r === 4 ? [2, 2, 8, 2, 2] : Array(15).fill(1), u = 0.316 / n.reduce((a, b) => a + b); let q = x - 0.158; for (const k of n) { keys.push(qb(q + k * u / 2, y + 0.0102, z - 0.044 + r * 0.022, k * u - 0.0028, 0.003, 0.0188)); q += k * u; } }
    P.paint('#F1F0EC', ...keys);
  }
  const mouse = (P, x, y, z) => P.paint('#2A2C30', box(x, y + 0.017, z, 0.064, 0.034, 0.106, 0.016, { k: 3, n: [2, 2, 4], f: (p, m) => { if (p.y > 0) p.y *= 0.72 + 0.32 * cos((m.z + 0.008) * 24); p.x += 0.004 * sin((m.z + 0.05) * 30); } }));
  function mat(P, x, y, z0, z1, w) {
    const r = 0.012, i = 0.009; P.add('leather', plate(rrect(x - w / 2, x + w / 2, z0, z1, r), edge('soft', y + 0.0002, y + 0.0032, 0.001)));
    P.add('stitch', sweep(rrect(x - w / 2 + i, x + w / 2 - i, z0 + i, z1 - i, r).map((p) => V(p[0], y + 0.0033, p[1])), { closed: true, up: UP, w: 0.0022, h: 0.0012, radial: 5 }));
  }
  function lamp(P, x, y, z, s) { // đèn kiến trúc 2 khớp; s = phía đặt đèn, chóa đèn vươn vào trong và ra trước
    const A = V(x, y + 0.012, z), B1 = V(x + s * 0.02, y + 0.27, z - 0.035), C = V(x - s * 0.07, y + 0.44, z + 0.17), S = 'lampMetal';
    P.add(S, lathe([[0, 0], [0.072, 0], [0.074, 0.003], [0.072, 0.011], [0.01, 0.014], [0, 0.014]], x, y + 0.0004, z, 32), rod(A, B1, 0.0095, 0.0095, { radial: 8 }), rod(B1, C, 0.0085, 0.0085, { radial: 8 }));
    for (const p of [B1, C]) P.add(S, rod(V(p.x - 0.012, p.y, p.z), V(p.x + 0.012, p.y, p.z), 0.02, 0.02, { radial: 12 }));
    P.add(S, lathe([[0, 0], [0.018, 0], [0.024, -0.022], [0.056, -0.074], [0.054, -0.0745], [0.022, -0.024], [0, -0.02]], C.x, C.y - 0.006, C.z, 28));
    P.add('led', disc(C.x, C.y - 0.064, C.z, 0.043, 0.003)); P.light(C.x, C.y - 0.11, C.z, 0.8);
  }
  const mug = (P, x, y, z, hex = '#D9D2C6') => P.paint(hex, lathe([[0, 0.0004], [0.034, 0.0004], [0.039, 0.006], [0.0405, 0.088], [0.0385, 0.09], [0.0365, 0.088], [0.035, 0.01], [0, 0.008]], x, y, z, 24), sweep(curve([V(x + 0.038, y + 0.072, z), V(x + 0.062, y + 0.066, z), V(x + 0.062, y + 0.034, z), V(x + 0.037, y + 0.022, z)], 10), { w: 0.009, h: 0.012, radial: 8 }));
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
  /** Hộp đựng tài liệu màu trung tính cho kệ. */
  const crate = (P, x, y, z, w, h, d, hex = '#B5AA99') => P.paint(hex, box(x, y + h / 2 + 0.0003, z, w, h, d, 0.006, { k: 2 }), box(x, y + h + 0.0055, z, w + 0.005, 0.012, d + 0.005, 0.003, { k: 1 }));
  /**
   * Bộ bàn làm việc, tự canh theo bề rộng.
   * s: { x: tâm chỗ ngồi, y: mặt bàn, zb: giới hạn sau, zf: mép trước, w: bề rộng dùng được, kind: 'monitor'|'laptop'|'arm', lamp: ±1|0, mug, my: mặt đặt màn hình }
   */
  function workset(P, s) {
    const { x, y, zf, w } = s, zb = s.zb || 0, mw = min(0.75, w - 0.12), md = min(0.32, zf - zb - 0.13), z1 = zf - 0.022, z0 = z1 - md, sd = s.lamp === undefined ? -1 : s.lamp, e = w / 2;
    if (s.mat !== false) mat(P, x, y, z0, z1, mw);
    const Y = y + (s.mat === false ? 0.0002 : 0.0033), zc = (z0 + z1) / 2;
    if (s.kind === 'laptop') { laptop(P, x, Y, zc - 0.115); mouse(P, x + 0.225, Y, zc + 0.03); }
    else { if (s.kind !== 'arm') monitor(P, x, s.my || y, zb + 0.105, { lift: s.lift }); keyboard(P, x - 0.05, Y, zc + 0.045); mouse(P, x + 0.175, Y, zc + 0.045); }
    if (sd) lamp(P, x + sd * (e - 0.085), y, zb + 0.1, sd);
    if (s.mug !== false) mug(P, x - (sd || -1) * (e - 0.075), y, max(zb + 0.09, min(z0 - 0.05, zb + 0.13)), s.mugHex);
  }

  // ───────────────────────────── 6. Hai mươi mẫu bàn ─────────────────────────────
  // Mỗi hàm nhận P (gom chi tiết), W, D, H phủ bì. P.setups: danh sách hàm dựng phụ kiện (chỉ chạy khi withProps).
  const RAD = PI / 180;
  const B = {
    desk_floating_walnut_100(P, W, D, H) {
      top(P, -W / 2, W / 2, 0, D, H, 0.022, { r: 0.008, gr: [[0.3, 0.06]] });
      chest(P, { x0: -W / 2 + 0.002, x1: W / 2 - 0.002, y0: H - 0.13, y1: H - 0.0225, z0: 0.03, z1: D - 0.002, cols: [1, 1] });
      P.add('body', bb(-0.42, 0.42, H - 0.105, H - 0.03, 0.0005, 0.032)); // thanh treo tường
      strip(P, -0.46, 0.46, H - 0.129, 0.018); P.light(0, H - 0.2, 0.09);
      P.setups.push((Q) => workset(Q, { x: 0, y: H, zf: D, w: W }));
    },
    desk_compact_scandi_90(P, W, D, H) {
      top(P, -W / 2, W / 2, 0, D, H, 0.025, { r: 0.04, edge: 'round', k: 0.006, gr: [[0.2, 0.06]] });
      chest(P, { x0: 0.0, x1: 0.3, y0: H - 0.115, y1: H - 0.0255, z0: 0.06, z1: D - 0.05 });
      corners((sx, sz) => { const z = sz > 0 ? 1 : 0; P.add('leg', rod(V(sx * 0.365, H - 0.026, z ? D - 0.09 : 0.09), V(sx * 0.42, 0.003, z ? D - 0.032 : 0.032), 0.04, 0.024, { radial: 16, cap: 0.15 })); P.foot(sx * 0.42, z ? D - 0.032 : 0.032, 0.1, 0.1); });
      both((s) => P.add('leg', bb(s * 0.36 - 0.02, s * 0.36 + 0.02, H - 0.05, H - 0.0255, 0.06, D - 0.06, 0.003)));
      P.add('leg', bb(-0.34, 0.34, H - 0.06, H - 0.0255, 0.035, 0.055, 0.002));
      P.setups.push((Q) => workset(Q, { x: -0.02, y: H, zf: D, w: W - 0.06, kind: 'laptop' }));
    },
    desk_wall_ladder_100(P, W, D, H) {
      const y = 0.75, zt = (h) => 0.42 - 0.4075 * h / H, x = W / 2 - 0.0125;
      both((s) => { P.add('frame', ground(sweep([V(s * x, 0, zt(0)), V(s * x, H, zt(H))], { w: 0.025, h: 0.025, sec: () => [[-0.0125, -0.0125], [0.0125, -0.0125], [0.0125, 0.0125], [-0.0125, 0.0125]], up: V(0, 0, 1) }))); P.foot(s * x, zt(0), 0.1, 0.1); });
      const xi = W / 2 - 0.0255;
      for (const [h, d, t] of [[y, D, 0.024], [1.28, 0.26, 0.02], [1.62, 0.26, 0.02]]) {
        top(P, -xi, xi, 0, d, h, t, { r: 0.006, gr: h === y ? [[0.3, 0.06]] : [] });
        both((s) => P.add('frame', bb(s * (xi - 0.012) - 0.012, s * (xi - 0.012) + 0.012, h - t - 0.016, h - t - 0.0003, 0.012, d - 0.03)));
        P.add('frame', bb(-xi + 0.024, xi - 0.024, h - t - 0.016, h - t - 0.0003, 0.012, 0.028));
      }
      for (const h of [0.22, 1.84]) P.add('frame', rod(V(-x, h, zt(h)), V(x, h, zt(h)), 0.016, 0.016, { radial: 10 }));
      chest(P, { x0: -0.22, x1: 0.22, y0: y - 0.095, y1: y - 0.0245, z0: 0.08, z1: D - 0.02 });
      P.setups.push((Q) => { workset(Q, { x: 0, y, zf: D, w: W - 0.05, lift: 0.09 }); books(Q, -0.4, 1.28, 0.05, 5, 3); crate(Q, 0.27, 1.28, 0.13, 0.24, 0.13, 0.18); books(Q, 0.12, 1.62, 0.05, 4, 6, 0.22); crate(Q, -0.25, 1.62, 0.13, 0.2, 0.1, 0.16, '#8E8A84'); });
    },
    desk_vanity_hybrid_100(P, W, D, H) {
      top(P, -W / 2, W / 2, 0, D, H, 0.02, { r: 0.2, edge: 'round', k: 0.005 });
      P.add('body', plate(flute(rpoly([[-W / 2 + 0.008, 0.008, 0.19], [W / 2 - 0.008, 0.008, 0.19], [W / 2 - 0.008, D - 0.008, 0.19], [-W / 2 + 0.008, D - 0.008, 0.19]], 14), 0.02, 0.007), edge('soft', H - 0.145, H - 0.0205, 0.001), { grain: 'y', crease: 50 }));
      P.add('metal', bb(-0.06, 0.06, H - 0.152, H - 0.144, D - 0.05, D - 0.012, 0.002)); // lưỡi kéo ngăn ẩn
      const X = 0.35, za = 0.09, zb = D - 0.09, y1 = H - 0.146;
      both((s) => { P.add('frame', sweep(bent([V(s * X, y1, za), V(s * X, 0.009, za), V(s * X, 0.009, zb), V(s * X, y1, zb)], 0.05), { w: 0.018, radial: 12, cap: 0 })); P.foot(s * X, D / 2, 0.08, zb - za + 0.08); });
      P.add('frame', rod(V(-X, 0.2, za), V(X, 0.2, za), 0.014, 0.014, { radial: 10 }), rod(V(-X, y1 - 0.02, za), V(X, y1 - 0.02, za), 0.014, 0.014, { radial: 10 }));
      P.setups.push((Q) => workset(Q, { x: 0, y: H, zf: D, w: W - 0.12 }));
    },
    desk_micro_alcove_85(P, W, D, H) {
      const y = 0.75, x = W / 2, z = 0.15, t = 0.016;
      top(P, -x, x, 0, D, y, 0.025, { r: 0.008 });
      top(P, -x, x, 0, z, H, t, { r: 0.006 });
      P.add('body', bb(-x + 0.001, x - 0.001, y + 0.0003, H - t - 0.0003, 0.001, 0.011));
      for (const q of [-x + 0.001 + t / 2, -0.11, 0.11, x - 0.001 - t / 2]) P.add('body', bb(q - t / 2, q + t / 2, y + 0.0003, H - t - 0.0003, 0.011, z - 0.003));
      P.add('dark', bb(-0.103, 0.103, y + 0.001, H - t - 0.001, z - 0.04, z - 0.024, 0.0005));
      front(P, 'body', -0.099, 0.099, y + 0.003, H - t - 0.02, z - 0.004, 'gola'); // nắp bật cất ổ cắm
      P.add('dark', bb(-0.08, 0.08, y - 0.02, y - 0.0252 - 0.03, 0.02, 0.09, 0.002));
      corners((sx, sz) => post(P, 'frame', sx * (x - 0.016), sz > 0 ? D - 0.02 : 0.016, 0, y - 0.0255, 0.025));
      both((s) => P.add('frame', bb(s * (x - 0.016) - 0.0123, s * (x - 0.016) + 0.0123, y - 0.05, y - 0.0258, 0.028, D - 0.032)));
      P.add('frame', bb(-x + 0.028, x - 0.028, y - 0.05, y - 0.0258, 0.004, 0.028));
      P.setups.push((Q) => { workset(Q, { x: 0, y, zb: 0.1, zf: D, w: W - 0.02, kind: 'laptop', lamp: 0, mug: false }); lamp(Q, -0.33, H, 0.075, -1); mug(Q, 0.37, y, 0.23); for (const [q, c] of [[0.2, '#2E3F4F'], [0.235, '#C7B79C'], [0.272, '#7A3B2E']]) Q.paint(c, bb(q, q + 0.03, y + 0.0005, y + 0.128, 0.02, 0.12)); });
    },
    desk_masteri_luxury_140(P, W, D, H) {
      const t = 0.03, y = H - t;
      top(P, -W / 2, W / 2, 0, D, H - 0.0006, t, { r: 0.012, edge: 'swiss', k: 0.014, gr: [[-0.36, 0.07], [0.36, 0.07]] });
      const a = [-0.44, 0.44, 0.235, D - 0.028], T0 = H - 0.0006;
      const ln = (q) => rrect(a[0] - q, a[1] + q, a[2] - q, a[3] + q, 0.008 + q); // da Taupe lồng mặt bàn, viền đồng
      P.add('trim', sweep(ln(0.0025).map((p) => V(p[0], T0 - 0.0008, p[1])), { closed: true, up: UP, w: 0.005, h: 0.0028, e: 6, radial: 8 }));
      P.add('leather', plate(ln(0), edge('soft', T0 - 0.002, T0 + 0.0006, 0.0005)));
      P.add('stitch', sweep(rrect(a[0] + 0.01, a[1] - 0.01, a[2] + 0.01, a[3] - 0.01, 0.006).map((p) => V(p[0], T0 + 0.0006, p[1])), { closed: true, up: UP, w: 0.0022, h: 0.0012, radial: 5 }));
      chest(P, { x0: -0.5, x1: 0.5, y0: y - 0.1, y1: y - 0.0005, z0: 0.12, z1: D - 0.035, cols: [1, 1] });
      both((s) => {
        const x = s * (W / 2 - 0.09); uleg(P, x, 0.05, D - 0.05, y - 0.0005, 0.055, 0.022, { head: true });
        for (const z of [0.0495, D - 0.0495]) { P.add('trim', bb(x - 0.003, x + 0.003, 0.012, y - 0.006, z - 0.0012, z + 0.0012, 0.0004)); }
        P.add('trim', bb(x + s * 0.0272, x + s * 0.0286, 0.004, y - 0.004, 0.057, 0.065, 0.0004), bb(x + s * 0.0272, x + s * 0.0286, 0.004, y - 0.004, D - 0.065, D - 0.057, 0.0004), bb(x + s * 0.0272, x + s * 0.0286, 0.008, 0.014, 0.065, D - 0.065, 0.0004));
      });
      P.add('frame', bb(-W / 2 + 0.12, W / 2 - 0.12, y - 0.045, y - 0.0008, 0.06, 0.08)); tray(P, -0.42, 0.42, y - 0.002, 0.082);
      P.setups.push((Q) => workset(Q, { x: 0, y: H, zf: D - 0.012, w: W - 0.08, mat: false }));
    },
    desk_sit_stand_120(P, W, D, H) {
      const t = 0.025, Y = H - t; P.lv = 2;
      top(P, 0, 0, 0, 0, H, t, { line: ergo(W, D, 0.03, 0.035), edge: 'swiss', k: 0.015, gr: [[-0.3, 0.07], [0.3, 0.07]] });
      both((s) => { lift(P, s * 0.42, 0.33, Y, { len: 0.6, shift: 0 }); P.add('frame', bb(s * 0.42 - 0.03, s * 0.42 + 0.03, Y - 0.022, Y - 0.0004, 0.06, D - 0.06)); });
      P.add('frame', bb(-0.4, 0.4, Y - 0.036, Y - 0.0006, 0.31, 0.35)); P.add('dark', bb(-0.13, 0.13, Y - 0.036, Y - 0.0004, 0.38, 0.47, 0.004));
      keypad(P, 0.38, Y, D - 0.012); tray(P, -0.34, 0.34, Y, 0.09);
      P.setups.push((Q) => { Q.lv = 2; workset(Q, { x: 0, y: H, zf: D - 0.03, w: W - 0.04 }); });
    },
    desk_sit_stand_140_pro(P, W, D, H) {
      const t = 0.028, Y = H - t; P.lv = 2;
      top(P, 0, 0, 0, 0, H, t, { line: ergo(W, D, 0.02, 0.03), edge: 'swiss', k: 0.016, gr: [[-0.3, 0.1], [0.3, 0.1]] });
      both((s) => { lift(P, s * 0.5, 0.34, Y, { len: 0.64, w: 0.1, d: 0.07 }); P.add('frame', bb(s * 0.5 - 0.035, s * 0.5 + 0.035, Y - 0.026, Y - 0.0004, 0.05, D - 0.06)); });
      both((s) => P.add('frame', bb(-0.47, 0.47, Y - 0.032, Y - 0.0006, 0.34 + s * 0.05 - 0.014, 0.34 + s * 0.05 + 0.014)));
      P.add('dark', bb(-0.15, 0.15, Y - 0.04, Y - 0.0004, 0.42, 0.52, 0.004)); keypad(P, 0.45, Y, D - 0.012); tray(P, -0.42, 0.42, Y, 0.09);
      P.free = true; // kệ màn hình và tay đỡ nằm trên mặt bàn, không tính vào chiều cao mặt bàn
      top(P, -0.45, 0.45, 0.06, 0.28, H + 0.11, 0.018, { r: 0.012, edge: 'round', k: 0.004 });
      both((s) => P.add('frame', bb(s * 0.4 - 0.004, s * 0.4 + 0.004, H + 0.0005, H + 0.0918, 0.075, 0.265), bb(s * 0.4 - 0.025, s * 0.4 + 0.025, H + 0.0005, H + 0.005, 0.075, 0.265)));
      P.add('frame', bb(-0.035, 0.035, H + 0.0005, H + 0.012, 0.004, 0.056, 0.002), bb(-0.035, 0.035, H - 0.05, H + 0.01, -0.0002, 0.006, 0.001), rod(V(0, H + 0.01, 0.03), V(0, H + 0.33, 0.03), 0.032, 0.032, { radial: 14 }));
      P.add('frame', rod(V(0, H + 0.29, 0.03), V(0.13, H + 0.29, 0.07), 0.034, 0.028, { radial: 12 }), rod(V(0.13, H + 0.31, 0.07), V(0, H + 0.345, 0.105), 0.03, 0.026, { radial: 12 }), rod(V(0.13, H + 0.27, 0.07), V(0.13, H + 0.33, 0.07), 0.036, 0.036, { radial: 14 }), bb(-0.05, 0.05, H + 0.295, H + 0.395, 0.105, 0.112, 0.002));
      P.add('metal', lathe([[0.04, 0], [0.0435, 0], [0.0435, 0.0009], [0.04, 0.0009]], 0.52, H, 0.36, 36)); P.add('dark', disc(0.52, H - 0.002, 0.36, 0.0398, 0.0026, 32)); // đế sạc chìm
      P.free = false;
      P.setups.push((Q) => { Q.lv = 2; workset(Q, { x: 0, y: H, zf: D - 0.02, w: W - 0.06, kind: 'arm', zb: 0.02, mugHex: '#33363A' }); monitor(Q, 0, H, 0.142, { lift: 0.165, arm: true }); books(Q, -0.4, H + 0.11, 0.08, 3, 5, 0.2); });
    },
    desk_midcentury_taper_130(P, W, D, H) {
      const t = 0.026, y = H - t;
      top(P, -W / 2, W / 2, 0, D, H, t, { r: 0.03, edge: 'round', k: 0.012, gr: [[0.45, 0.07]] });
      chest(P, { x0: -0.57, x1: 0.57, y0: y - 0.105, y1: y - 0.0005, z0: 0.05, z1: D - 0.04, cols: [1, 1, 1], pull: 'slant' });
      corners((sx, sz) => {
        const a = V(sx * 0.5, y - 0.104, sz > 0 ? D - 0.1 : 0.12), b = V(sx * 0.585, 0, sz > 0 ? D - 0.035 : 0.05), m = a.clone().lerp(b, 0.86);
        P.add('leg', rod(a, m, 0.044, 0.0275, { radial: 18, cap: 0 })); P.add('trim', rod(m, b.setY(0.002), 0.029, 0.02, { radial: 18, cap: 0.1 })); P.foot(b.x, b.z, 0.1, 0.1);
      });
      P.add('leg', bb(-0.5, 0.5, y - 0.125, y - 0.1045, 0.09, 0.13, 0.003), bb(-0.5, 0.5, y - 0.125, y - 0.1045, D - 0.13, D - 0.09, 0.003));
      P.setups.push((Q) => workset(Q, { x: 0, y: H, zf: D - 0.01, w: W - 0.06 }));
    },
    desk_glass_chrome_120(P, W, D, H) {
      const t = 0.012, y = H - t, X = W / 2 - 0.035, za = 0.035, zb = D - 0.035;
      top(P, -W / 2, W / 2, 0, D, H, t, { slot: 'glass', r: 0.014, edge: 'soft', k: 0.0015 });
      const d = 0.022, o = { radial: 14, cap: 0 };
      both((s) => { P.add('chrome', sweep(bent([V(s * X, 0.011, za), V(s * X, y - 0.02, za), V(s * X, y - 0.02, zb), V(s * X, 0.011, zb)], 0.04), Object.assign({ w: d }, o)), rod(V(s * X, 0.011, za), V(s * X, 0.011, zb), d, d, o)); P.foot(s * X, D / 2, 0.09, zb - za + 0.09); for (const z of [za + 0.06, zb - 0.06]) P.add('chrome', disc(s * X, y - 0.0095, z, 0.018, 0.0092)); });
      P.add('chrome', rod(V(-X, y - 0.02, za + 0.04), V(X, y - 0.02, za + 0.04), d, d, o), rod(V(-X, 0.13, za), V(X, 0.13, za), 0.016, 0.016, o), rod(V(-X, y - 0.02, zb - 0.04), V(X, y - 0.02, zb - 0.04), d, d, o));
      chest(P, { x0: 0.13, x1: 0.53, y0: 0.045, y1: 0.6, z0: 0.07, z1: D - 0.05, rows: [1.7, 1.15, 1.15], top: true });
      P.add('dark', bb(0.15, 0.51, 0.02, 0.046, 0.09, D - 0.1)); P.foot(0.33, 0.31, 0.5, 0.58);
      for (const x of [0.17, 0.49]) for (const z of [0.11, D - 0.12]) P.add('dark', rod(V(x - 0.012, 0.018, z), V(x + 0.012, 0.018, z), 0.036, 0.036, { radial: 14, cap: 0.1 }));
      P.setups.push((Q) => workset(Q, { x: -0.1, y: H, zf: D, w: W - 0.24, mugHex: '#E4E0D8' }));
    },
    desk_japandi_trestle_140(P, W, D, H) {
      const t = 0.036, y = H - t;
      top(P, -W / 2, W / 2, 0, D, H, t, { r: 0.01, edge: 'soft', k: 0.004, gr: [[0.48, 0.07]] });
      both((s) => {
        const x = s * 0.5, za = 0.045, zb = D - 0.045, w = 0.046;
        P.add('leg', bb(x - 0.032, x + 0.032, y - 0.05, y - 0.0004, 0.07, D - 0.07, 0.004));
        for (const k of [0, 1]) P.add('leg', ground(sweep([V(x, 0, k ? zb : za), V(x, y - 0.045, k ? 0.4 : 0.25)], { up: V(1, 0, 0), w, sec: () => [[-w / 2, -0.019], [w / 2, -0.019], [w / 2, 0.019], [-w / 2, 0.019]] })));
        const h = 0.29, f = h / (y - 0.045), a = lerp(za, 0.25, f), b = lerp(zb, 0.4, f);
        P.add('leg', bb(x - 0.013, x + 0.013, h - 0.024, h + 0.024, a - 0.045, b + 0.045, 0.002)); // thanh ngang xuyên mộng
        for (const z of [a - 0.032, b + 0.032]) P.add('leg', bb(x - 0.024, x + 0.024, h - 0.009, h + 0.009, z - 0.006, z + 0.006, 0.002));
        for (const z of [za, zb]) P.foot(x, z, 0.13, 0.13);
      });
      const f = 0.29 / (y - 0.045), z = lerp(0.045, 0.25, f) + 0.055; P.add('leg', bb(-0.56, 0.56, 0.314, 0.352, z - 0.011, z + 0.011, 0.002)); // giằng thấp phía sau
      P.setups.push((Q) => workset(Q, { x: 0, y: H, zf: D, w: W - 0.1, mugHex: '#5C5A55' }));
    },
    desk_plus1_alcove_unit_180(P, W, D, H) {
      const y = 0.75, x = W / 2, c0 = 1.42, cd = 0.35, bw = W / 4, t = 0.018;
      top(P, -x, x, 0, D, y, 0.03, { r: 0.006, gr: [[-0.4, 0.06], [0.4, 0.06]] });
      chest(P, { x0: -x + 0.002, x1: x - 0.002, y0: y - 0.14, y1: y - 0.0305, z0: 0.012, z1: D - 0.003, cols: [1, 1, 1] });
      // tủ treo: 3 cánh phẳng + 1 khoang mở ốp lam (bên phải)
      chest(P, { x0: -x, x1: x - bw, y0: c0, y1: H, z0: 0.0005, z1: cd, slot: 'cab', cols: [1, 1, 1], pull: 'none', door: true, top: true });
      const a = x - bw; P.add('cab', bb(a, a + t, c0, H, 0.0005, cd), bb(x - t, x, c0, H, 0.0005, cd), bb(a + t, x - t, c0, c0 + t, 0.0005, cd), bb(a + t, x - t, H - t, H, 0.0005, cd), bb(a + t, x - t, c0 + t, H - t, 0.0005, 0.008));
      slats(P, a + t, x - t, c0 + t, H - t, 0.008, 0.012, 0.03);
      const m = (c0 + H) / 2; P.add('cab', bb(a + t, x - t, m - 0.01, m + 0.01, 0.02, cd - 0.015));
      for (const h of [m - 0.0165, H - t - 0.0065]) strip(P, a + 0.03, x - 0.03, h, 0.05);
      strip(P, -x + 0.05, x - 0.05, c0 - 0.0062, 0.06); P.light(0, c0 - 0.12, 0.3, 1.5);
      P.setups.push((Q) => { workset(Q, { x: 0, y, zf: D, w: 1.3 }); books(Q, a + 0.03, c0 + t, 0.05, 5, 4); mug(Q, x - 0.09, c0 + t, 0.18, '#8E8A84'); crate(Q, a + 0.15, m + 0.01, 0.17, 0.2, 0.12, 0.2); books(Q, a + 0.27, m + 0.01, 0.05, 3, 9, 0.24); });
    },
    desk_dual_workstation_200(P, W, D, H) {
      const t = 0.028, y = H - t;
      top(P, -W / 2, W / 2, 0, D, H, t, { r: 0.012, gr: [[-0.4, 0.07], [0.4, 0.07]] });
      chest(P, { x0: -0.2, x1: 0.2, y0: 0.05, y1: y - 0.0005, z0: 0.04, z1: D - 0.03, rows: [1.6, 1.1, 1.1] });
      P.add('dark', bb(-0.18, 0.18, 0, 0.0505, 0.06, D - 0.08)); P.foot(0, D / 2, 0.5, D + 0.02);
      both((s) => { uleg(P, s * (W / 2 - 0.02), 0.03, D - 0.03, y - 0.0005, 0.025, 0.035, { head: true }); P.add('frame', bb(s > 0 ? 0.2 : -W / 2 + 0.03, s > 0 ? W / 2 - 0.03 : -0.2, y - 0.04, y - 0.0006, 0.032, 0.052)); tray(P, s * 0.6 - 0.26, s * 0.6 + 0.26, y, 0.075); });
      P.setups.push((Q) => both((s) => workset(Q, { x: s * 0.59, y: H, zf: D, w: 0.8, lamp: s, mugHex: s > 0 ? '#5C6B73' : '#D9D2C6' })));
    },
    desk_fluted_executive_160(P, W, D, H) {
      const t = 0.036, y = H - t, r = 0.25, zc = D / 2;
      top(P, 0, 0, 0, 0, H, t, { line: rpoly([[-W / 2, 0, D / 2 - 0.004], [W / 2, 0, D / 2 - 0.004], [W / 2, D, D / 2 - 0.004], [-W / 2, D, D / 2 - 0.004]], 20), edge: 'round', k: 0.014, gr: [[0.3, 0.07]] });
      both((s) => {
        const x = s * 0.4, L = []; for (let i = 0; i <= 40; i++) { const a = (-90 + 180 * i / 40) * RAD; L.push([x + s * r * cos(a), zc + r * sin(a)]); }
        P.add('body', plate(flute(L, 0.026, 0.01, (p) => abs(p[0] - x) > 0.002), edge('soft', 0.035, y - 0.0005, 0.001), { grain: 'y', crease: 50 }));
        P.add('trim', plate(L.map((p) => [x + (p[0] - x) * 0.965 + s * 0.004, zc + (p[1] - zc) * 0.965]), edge('soft', 0, 0.0355, 0.001)));
        P.foot(x + s * 0.12, zc, 0.36, 0.62);
      });
      P.add('body', bb(-0.402, 0.402, y - 0.16, y - 0.0006, zc - 0.17, zc - 0.15));
      P.setups.push((Q) => workset(Q, { x: 0, y: H, zf: D - 0.005, zb: 0.03, w: 1.2, mugHex: '#2F3134' }));
    },
    desk_floating_fluted_wall_160(P, W, D, H) {
      const x = W / 2, y = 0.75, xs = x - 0.022, xd = x - 0.03;
      P.add('slat', box(0, H / 2, 0.006, 2 * xs, H, 0.011, 0.001, { k: 1 })); slats(P, -xs, xs, 0, H, 0.0115, 0.02, 0.04);
      both((s) => { P.add('dark', bb(s * (x - 0.011) - 0.011, s * (x - 0.011) + 0.011, 0, H, 0.0005, 0.007, 0.0005)); P.add('led', bb(s * (x - 0.011) - 0.005, s * (x - 0.011) + 0.005, 0.02, H - 0.02, 0.006, 0.0095, 0.0005)); });
      top(P, -xd, xd, 0.031, D, y, 0.025, { r: 0.008, gr: [[0.35, 0.1]] });
      chest(P, { x0: -xd + 0.002, x1: xd - 0.002, y0: y - 0.13, y1: y - 0.0255, z0: 0.0315, z1: D - 0.003, cols: [1, 1] });
      for (const [a, b, h] of [[-0.68, 0.32, 1.36], [-0.32, 0.68, 1.7]]) { P.add('body', bb(a, b, h - 0.022, h, 0.0315, 0.24, 0.002)); strip(P, a + 0.03, b - 0.03, h - 0.0282, 0.07); }
      P.light(0, 1.2, 0.3, 1.2);
      P.setups.push((Q) => { workset(Q, { x: 0, y, zb: 0.03, zf: D, w: 1.3 }); books(Q, -0.6, 1.36, 0.05, 5, 2); crate(Q, 0.12, 1.36, 0.14, 0.22, 0.09, 0.16, '#6A625A'); books(Q, 0.3, 1.7, 0.05, 4, 7); mug(Q, -0.12, 1.7, 0.14, '#C9BFAF'); });
    },
    desk_bookcase_wing_160(P, W, D, H) {
      const x = W / 2, a = x - 0.35, y = 0.75, t = 0.02, td = 0.36, yT = y - 0.028;
      top(P, -x, a + 0.002, 0, D, y, 0.028, { r: 0.008, gr: [[-0.42, 0.07], [0.1, 0.07]] });
      P.add('body', bb(a, a + t, 0, H, 0.0005, td), bb(x - t, x, 0, H, 0.0005, td), bb(a + t, x - t, 0.05, H, 0.0005, 0.009));
      const ys = [0.05, 0.42, 0.75, 1.1, 1.46]; ys.forEach((h) => P.add('body', bb(a + t, x - t, h, h + t, 0.009, td - 0.004))); P.add('body', bb(a + t, x - t, H - t, H, 0.009, td));
      P.add('dark', bb(a + t, x - t, 0, 0.05, 0.02, td - 0.04), bb(a + t + 0.001, x - t - 0.001, 0.071, 0.419, td - 0.03, td - 0.0215, 0.0005)); P.add('cab', bb(a + t + 0.004, x - t - 0.004, 0.054, 0.436, td - 0.0175, td + 0.0005, 0.0014)); // cánh nhấn mở tầng dưới
      P.foot((a + x) / 2, td / 2, 0.45, td + 0.09);
      uleg(P, -x + 0.045, 0.03, D - 0.03, yT - 0.0005, 0.03, 0.035, { head: true });
      P.add('frame', bb(-x + 0.06, a - 0.0005, yT - 0.045, yT - 0.0005, 0.032, 0.052), bb(a - 0.035, a - 0.0005, yT - 0.035, yT - 0.0005, 0.06, D - 0.04)); post(P, 'frame', a - 0.0178, D - 0.05, 0, yT - 0.0005, 0.03);
      tray(P, -0.55, 0.15, yT, 0.08);
      P.setups.push((Q) => { workset(Q, { x: (-x + a) / 2 - 0.01, y, zf: D, w: 1.18 }); books(Q, a + 0.03, 0.44, 0.06, 5, 8, 0.25); books(Q, a + 0.03, 0.77, 0.06, 4, 1); crate(Q, a + 0.16, 1.12, 0.18, 0.22, 0.13, 0.22); books(Q, a + 0.03, 1.48, 0.06, 5, 5); });
    },
    desk_l_shape_modern_150(P, W, D, H) {
      const x = W / 2, a = x - 0.48, t = 0.026, y = H - t, d = 0.62;
      top(P, 0, 0, 0, 0, H, t, { line: rpoly([[-x, 0, 0.02], [x, 0, 0.02], [x, D, 0.05], [a, D, 0.05], [a, d, 0.14], [-x, d, 0.05]], 8), edge: 'soft', k: 0.0035, gr: [[-0.55, 0.07], [0.6, 0.07]] });
      // hộc dưới cánh phụ, mặt trước quay về phía người ngồi
      P.at(x - 0.025, D - 0.27, -PI / 2, () => {
        const w = 0.23, z1 = 0.43, y1 = y - 0.0005, m = 0.47;
        chest(P, { x0: -w, x1: w, y0: 0.05, y1: m, z0: 0.001, z1, rows: [1.35, 1] });
        P.add('body', bb(-w, -w + 0.016, m, y1, 0.001, z1 - 0.022), bb(w - 0.016, w, m, y1, 0.001, z1 - 0.022), bb(-w + 0.016, w - 0.016, m, y1, 0.001, 0.009), bb(-w + 0.016, w - 0.016, m, m + 0.016, 0.009, z1 - 0.022));
        P.add('dark', bb(-w + 0.02, w - 0.02, 0, 0.0505, 0.02, z1 - 0.06));
      });
      P.foot(x - 0.24, D - 0.27, 0.52, 0.54);
      for (const [px, pz] of [[-x + 0.035, 0.035], [-x + 0.035, d - 0.035], [x - 0.035, 0.035], [a + 0.035, 0.52]]) { post(P, 'frame', px, pz, 0, y - 0.0005, 0.025); }
      P.add('frame', bb(-x + 0.0475, x - 0.0475, y - 0.03, y - 0.0006, 0.024, 0.046), bb(-x + 0.0236, -x + 0.0464, y - 0.03, y - 0.0006, 0.0475, d - 0.0475), bb(x - 0.0464, x - 0.0236, y - 0.03, y - 0.0006, 0.0475, D - 0.51), bb(-x + 0.0475, a + 0.0225, y - 0.03, y - 0.0006, 0.5086, 0.5314));
      tray(P, -0.5, 0.2, y, 0.06);
      P.setups.push((Q) => { workset(Q, { x: -0.24, y: H, zf: d, w: 0.98 }); Q.at(x - 0.03, D - 0.33, -PI / 2, () => books(Q, -0.16, 0.487, 0.05, 5, 3, 0.2)); Q.paint('#EFEBE2', bb(x - 0.36, x - 0.12, H + 0.0004, H + 0.006, 0.78, 1.1)); Q.paint('#2E3F4F', bb(x - 0.35, x - 0.19, H + 0.0064, H + 0.018, 0.84, 1.05, 0.002)); });
    },
    desk_l_shape_sit_stand_160(P, W, D, H) {
      const x = W / 2, w = 0.6, a = x - w, d = 0.68, t = 0.026, Y = H - t; P.lv = 2;
      top(P, 0, 0, 0, 0, H, t, { line: rpoly([[-x, 0, 0.03], [x, 0, 0.03], [x, D, 0.05], [a, D, 0.05], [a, d, 0.16], [-x, d, 0.05]], 8), edge: 'swiss', k: 0.014, gr: [[-0.45, 0.08], [0.68, 0.08], [0.72, 1.2]] });
      lift(P, -0.6, 0.34, Y, { len: 0.62 }); lift(P, 0.5, 0.34, Y, { len: 0.62 }); lift(P, 0.5, D - 0.2, Y, { len: 0.54, dir: 'x' });
      P.add('frame', bb(-0.63, -0.57, Y - 0.022, Y - 0.0004, 0.06, d - 0.06), bb(-0.57, 0.47, Y - 0.034, Y - 0.0006, 0.32, 0.36), bb(0.47, 0.53, Y - 0.0342, Y - 0.0007, 0.08, D - 0.08), bb(0.26, 0.74, Y - 0.022, Y - 0.0004, D - 0.225, D - 0.175));
      P.add('dark', bb(-0.16, 0.12, Y - 0.04, Y - 0.0004, 0.39, 0.48, 0.004)); keypad(P, 0.02, Y, d - 0.004);
      tray(P, -0.5, 0.4, Y, 0.08); P.at(x - 0.07, 0.72, -PI / 2, () => tray(P, -0.28, 0.3, Y, 0));
      P.setups.push((Q) => { Q.lv = 2; workset(Q, { x: -0.22, y: H, zf: d, w: 1.0 }); monitor(Q, 0.5, H, 0.27, { yaw: -48 * RAD }); Q.paint('#EFEBE2', bb(0.42, 0.63, H + 0.0004, H + 0.007, 0.86, 1.157)); Q.paint('#3A3634', rod(V(0.38, H + 0.005, 0.9), V(0.385, H + 0.005, 1.04), 0.009, 0.007, { radial: 8 })); });
    },
    desk_curved_organic_145(P, W, D, H) {
      const t = 0.034, y = H - t, k = W / 1.45;
      const raw = curve([[-0.42, 0], [0, 0.0], [0.42, 0.0], [0.67, 0.1], [0.725, 0.33], [0.62, 0.57], [0.36, 0.655], [0.08, 0.585], [-0.2, 0.6], [-0.46, 0.68], [-0.68, 0.55], [-0.725, 0.3], [-0.64, 0.08]].map((p) => V(p[0] * k, 0, p[1])), 110, true).map((p) => [p.x, max(0, p.z)]);
      top(P, 0, 0, 0, 0, H, t, { line: raw, edge: 'round', k: 0.015, gr: [[0.32, 0.07]] });
      const E = []; for (let i = 0; i < 44; i++) { const f = i / 44 * 2 * PI; E.push([-0.44 + 0.115 * cos(f), 0.34 + 0.21 * sin(f)]); }
      P.add('leg', plate(E, [[0.004, 0], [0, 0.004], [0.012, 0.36], [0, y - 0.004], [0, y - 0.0005]], { grain: 'y' })); P.foot(-0.44, 0.34, 0.34, 0.54);
      const q = V(0.44, 0, 0.34); both((s) => P.add('leg', ground(sweep([q.clone().add(V(0, 0, s * 0.012)), V(0.44, y - 0.0005, 0.34 + s * 0.2)], { w: 0.042, h: 0.03, e: 3.4, radial: 14, up: V(1, 0, 0), cap: 0 }))));
      P.add('leg', plate(rrect(0.415, 0.465, 0.18, 0.5, 0.02), edge('soft', 0, 0.022, 0.004), { grain: 'z' })); P.foot(0.44, 0.34, 0.14, 0.42);
      P.add('leg', bb(-0.36, 0.43, y - 0.055, y - 0.0006, 0.17, 0.195, 0.003));
      P.setups.push((Q) => workset(Q, { x: 0, y: H, zf: 0.6, zb: 0.02, w: 1.1, mugHex: '#A9785A' }));
    },
    desk_credenza_combo_150(P, W, D, H) {
      const x = W / 2, t = 0.04, y = H - t, a = -x + 0.012, b = a + 1.1, h = 0.62;
      top(P, -x, x, 0, D, H, t, { r: 0.008, edge: 'soft', k: 0.003, gr: [[0.5, 0.07]] });
      chest(P, { x0: a, x1: b, y0: 0.06, y1: h, z0: 0.012, z1: 0.432, slot: 'cab', cols: [1, 1, 1], pull: 'none', door: true, top: true });
      P.add('dark', bb(a + 0.03, b - 0.03, 0, 0.0605, 0.03, 0.39)); P.foot((a + b) / 2, 0.22, 1.18, 0.52);
      for (const q of [a + 0.12, b - 0.12]) P.add('frame', bb(q - 0.03, q + 0.03, h + 0.0003, y - 0.0004, 0.05, 0.4, 0.002)); // gối kê tạo khe hở giữa tủ và mặt bàn
      P.add('top', box(x - 0.022, y / 2, D / 2, 0.036, y - 0.001, D - 0.06, 0.002, { k: 1 })); P.foot(x - 0.022, D / 2, 0.12, D);
      P.setups.push((Q) => { workset(Q, { x: 0.26, y: H, zf: D, w: 0.96, lamp: 1 }); crate(Q, -0.6, H, 0.17, 0.2, 0.08, 0.24, '#C9BFAF'); });
    },
  };
  /** Mặt bàn có mép trước lõm nhẹ ôm người ngồi. */
  function ergo(W, D, r, dip) {
    const x = W / 2, L = rpoly([[-x, D - 0.0, r], [-x, 0, r], [x, 0, r], [x, D, r]]), n = 16; // từ góc trước trái vòng qua mép sau tới góc trước phải
    for (let i = 1; i < n; i++) { const u = lerp(x - r, -x + r, i / n); L.push([u, D - dip * pow(cos(clamp(u / (x * 0.82), -1, 1) * PI / 2), 1.5)]); }
    return L;
  }
  /** Lam gỗ đứng trên mặt phẳng z. */
  function slats(P, x0, x1, y0, y1, z, t, pitch) { const n = Math.round((x1 - x0) / pitch), p = (x1 - x0) / n; for (let i = 0; i < n; i++) { const c = x0 + p * (i + 0.5); P.add('slat', bb(c - p * 0.31, c + p * 0.31, y0 + 0.0004, y1 - 0.0004, z - 0.0005, z + t, 0.002)); } }

  // ───────────────────────────── 7. Bộ phối vật liệu ─────────────────────────────
  const WALNUT = ['wood', '#4A3222'], OAK = ['wood', '#C8AE86'], ESPRESSO = ['wood', '#33221A'], GREIGE = ['lacquer', '#8E8A84'], CREAM = ['lacquer', '#E6E2DA'], BLACK = ['steel', '#1D2024'], BRASS = ['brass', '#B59454'], CHROME = ['chrome', '#D6DCE0'], ALU = ['alu', '#B4B7BA'];
  const leather = (c) => ['leather', c], TAUPE = leather('#766E65'), COGNAC = leather('#8A4A28'), INKL = leather('#1E2023');
  // top: mặt bàn · body: hộc kéo, thùng · cab: tủ, cánh · slat: lam gỗ · leg: chân gỗ · frame: khung thép · trim: nẹp · metal: nắp luồn dây
  const finish = (id, name, m) => ({ id, name, materials: m, swatch: [m.top, m.cab, m.frame, m.trim, m.leather].map((q) => q[1]) });
  const FINISH_PRESETS = [
    finish('masteri_walnut', 'Óc chó Masteri', { top: WALNUT, body: WALNUT, cab: CREAM, slat: WALNUT, leg: WALNUT, frame: BLACK, trim: BRASS, metal: ALU, leather: TAUPE }),
    finish('nordic_oak', 'Sồi Bắc Âu', { top: OAK, body: CREAM, cab: CREAM, slat: OAK, leg: OAK, frame: BLACK, trim: ALU, metal: ALU, leather: COGNAC }),
    finish('matte_graphite', 'Graphite mờ', { top: ['lacquer', '#34373B'], body: ['lacquer', '#3E4145'], cab: ['lacquer', '#4A4D51'], slat: WALNUT, leg: ['wood', '#2B2623'], frame: BLACK, trim: ['steel', '#55595E'], metal: BLACK, leather: INKL }),
    finish('warm_greige', 'Greige ấm', { top: GREIGE, body: GREIGE, cab: CREAM, slat: OAK, leg: OAK, frame: BLACK, trim: BRASS, metal: ALU, leather: TAUPE }),
    finish('espresso_brass', 'Espresso, đồng', { top: ESPRESSO, body: ESPRESSO, cab: ['lacquer', '#5A4C41'], slat: ESPRESSO, leg: ESPRESSO, frame: BRASS, trim: BRASS, metal: BRASS, leather: COGNAC }),
    finish('pure_minimal', 'Trắng tối giản', { top: CREAM, body: CREAM, cab: CREAM, slat: OAK, leg: OAK, frame: ['steel', '#D9D6CF'], trim: CHROME, metal: ALU, leather: TAUPE }),
  ];
  const finById = new Map(FINISH_PRESETS.map((f) => [f.id, f]));
  const FIXED = { dark: ['lacquer', '#191919'], chrome: CHROME, glass: ['glass', '#4A443F'], mesh: ['mesh', '#1D2024'], stitch: ['stitch', '#D9CDB9'], paint: ['paint', '#FFFFFF'], screen: ['screen', '#060708'] };

  // ───────────────────────────── 8. Danh mục ─────────────────────────────
  // seats: [x, z] tâm ghế; ghế office_aeron (0,66 × 0,62) đặt vào không chạm bàn. mats: vật liệu riêng khi dùng bộ phối gốc. keep: vật liệu luôn giữ nguyên.
  const LIFT = [0.72, 1.18];
  const D = (id, name, group, W, dp, H, finishPreset, use, seats, o = {}) => Object.assign({ id, name, group, size: { width: W, depth: dp, height: H }, finishPreset, use, seats }, o);
  const CATALOG = [
    D('desk_floating_walnut_100', 'Bàn treo tường gỗ óc chó', 'compact', 1.0, 0.52, 0.75, 'masteri_walnut', 'Hốc +1 hẹp, cần trống sàn; treo thẳng lên tường', [[0, 0.66]], { led: true }),
    D('desk_compact_scandi_90', 'Bàn Bắc Âu gọn sồi sáng', 'compact', 0.9, 0.5, 0.75, 'nordic_oak', 'Góc học nhỏ, phòng ngủ phụ', [[-0.02, 0.6]]),
    D('desk_wall_ladder_100', 'Bàn khung thang kèm 2 kệ sách', 'compact', 1.0, 0.5, 1.9, 'nordic_oak', 'Tường trống hẹp, cần thêm chỗ để sách', [[0, 0.6]]),
    D('desk_vanity_hybrid_100', 'Bàn làm việc lai trang điểm fluted', 'compact', 1.0, 0.5, 0.75, 'pure_minimal', 'Phòng ngủ: làm việc và trang điểm', [[0, 0.6]], { mats: { top: ['stone', '#EFEDE8'], body: ['lacquer', '#DDD2C0'], frame: BRASS, trim: BRASS, metal: BRASS } }),
    D('desk_micro_alcove_85', 'Bàn hốc siêu nhỏ có khoang ẩn', 'compact', 0.85, 0.48, 0.92, 'nordic_oak', 'Khe tường 0,90 m', [[0, 0.6]], { mats: { body: OAK } }),
    D('desk_masteri_luxury_140', 'Masteri Modern Luxury Walnut & Leather', 'standard', 1.4, 0.65, 0.75, 'masteri_walnut', 'Khu +1 căn hộ Masteri, một người làm việc', [[0, 0.76]]),
    D('desk_sit_stand_120', 'Bàn nâng hạ điện 2 motor 1.2m', 'standard', 1.2, 0.65, 0.75, 'nordic_oak', 'Khu +1 vừa, đổi tư thế ngồi và đứng', [[0, 0.7]], { heightRange: LIFT }),
    D('desk_sit_stand_140_pro', 'Bàn nâng hạ Tech Setup + kệ màn hình', 'standard', 1.4, 0.68, 0.75, 'masteri_walnut', 'Góc công nghệ, làm việc cả ngày', [[0, 0.7]], { heightRange: LIFT }),
    D('desk_midcentury_taper_130', 'Mid-Century Walnut Tapered', 'standard', 1.3, 0.6, 0.75, 'masteri_walnut', 'Khu +1 mở liền phòng khách', [[0, 0.7]]),
    D('desk_glass_chrome_120', 'Bàn kính trà khói & hộc tủ rời', 'standard', 1.2, 0.6, 0.75, 'matte_graphite', 'Góc +1 không cửa sổ, cần cảm giác thoáng', [[-0.22, 0.65]], { mats: { body: ['lacquer', '#8A8D90'] } }),
    D('desk_japandi_trestle_140', 'Japandi Solid Oak Trestle', 'standard', 1.4, 0.65, 0.75, 'nordic_oak', 'Phòng +1 phong cách Japandi', [[0, 0.65]]),
    D('desk_plus1_alcove_unit_180', 'Hệ bàn + tủ kệ kịch trần khu +1', 'wide_alcove', 1.8, 0.62, 2.35, 'masteri_walnut', 'Hốc +1 căn 2PN+1, 3PN+1 rộng 1,80 m', [[0, 0.76]], { led: true, mats: { slat: OAK } }),
    D('desk_dual_workstation_200', 'Bàn đôi 2 người ngồi song song', 'wide_alcove', 2.0, 0.65, 0.75, 'warm_greige', 'Hai vợ chồng, hoặc bố mẹ kèm con học', [[-0.59, 0.7], [0.59, 0.7]]),
    D('desk_fluted_executive_160', 'Bàn trụ nan gỗ Fluted Luxury', 'wide_alcove', 1.6, 0.7, 0.75, 'espresso_brass', 'Khu +1 mở liền phòng khách', [[0, 0.7]]),
    D('desk_floating_fluted_wall_160', 'Bàn treo kèm vách lam gỗ & kệ nổi', 'wide_alcove', 1.6, 0.6, 2.2, 'warm_greige', 'Mảng tường chính của khu +1', [[0, 0.76]], { led: true }),
    D('desk_bookcase_wing_160', 'Bàn liền giá sách đứng 5 tầng', 'wide_alcove', 1.6, 0.62, 1.85, 'masteri_walnut', 'Phòng +1 nhiều sách, tài liệu', [[-0.2, 0.7]]),
    D('desk_l_shape_modern_150', 'Bàn góc chữ L khu +1', 'l_shape', 1.5, 1.25, 0.75, 'nordic_oak', 'Góc phòng +1, cần thêm mặt để tài liệu', [[-0.27, 0.7]], { L: [0.62, 0.48] }),
    D('desk_l_shape_sit_stand_160', 'Bàn góc chữ L nâng hạ điện 3 chân', 'l_shape', 1.6, 1.4, 0.75, 'matte_graphite', 'Phòng +1 làm việc chuyên sâu 2–3 màn hình', [[-0.22, 0.81]], { heightRange: LIFT, L: [0.68, 0.6] }),
    D('desk_curved_organic_145', 'Bàn bo cong hữu cơ', 'l_shape', 1.45, 0.68, 0.75, 'nordic_oak', 'Khu +1 sát lối đi hẹp, không góc nhọn', [[0, 0.7]]),
    D('desk_credenza_combo_150', 'Bàn kiến trúc sư gác tủ Credenza', 'l_shape', 1.5, 0.65, 0.75, 'masteri_walnut', 'Phòng +1 cần nhiều chỗ cất đồ', [[0.36, 0.85]], { mats: { cab: GREIGE } }),
  ];
  const byId = new Map(CATALOG.map((c) => [c.id, c])), RANGE = { compact: '0.85–1.00', standard: '1.20–1.40', wide_alcove: '1.60–2.00', l_shape: 'L' };
  const DESK_CATALOG = CATALOG.map((c) => ({ id: c.id, name: c.name, group: c.group, range: RANGE[c.group], size: Object.assign({}, c.size), use: c.use, finishPreset: c.finishPreset, heightRange: c.heightRange ? c.heightRange.slice() : null, hasLed: !!c.led, lShape: !!c.L, seats: c.seats.length }));

  // ───────────────────────────── 9. API ─────────────────────────────
  const geoCache = new Map(), REF = 0.72; // bàn nâng hạ dựng ở cao độ thấp nhất rồi tịnh tiến từng đốt
  let ao = null;
  /** Bóng tiếp xúc sàn: đốm tròn mờ dần. */
  function aoMat() {
    if (ao) return ao;
    const N = 64, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const f = (q) => smooth(min(q, N - 1 - q) / (N * 0.42)); im.data[(y * N + x) * 4 + 3] = 170 * pow(f(x) * f(y), 0.8); }
    g.putImageData(im, 0, 0); const t = new T.CanvasTexture(c);
    return ao = { t, m: new T.MeshBasicMaterial({ color: 0x000000, map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }) };
  }
  function aoGeo(feet) {
    const pos = [], uv = [], idx = [];
    feet.forEach(([x, z, w, d], i) => { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { pos.push(x + a * w / 2, 0.002, z + b * d / 2); uv.push((a + 1) / 2, (b + 1) / 2); } idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3); });
    const g = makeGeo(pos, uv, idx); g.computeVertexNormals(); return g;
  }
  const round4 = (v) => Math.round(v * 1e4) / 1e4;
  /**
   * @param {string} id  id trong DESK_CATALOG
   * @param {{finishPreset?: string, deskHeight?: number, withProps?: boolean, withLed?: boolean, mirror?: boolean, lights?: boolean,
   *          x?: number, y?: number, z?: number, rotY?: number}} [options]
   *        (x, y, z): vị trí giữa mép sau bàn trên sàn · rotY: radian · deskHeight: 0.72–1.18, chỉ cho bàn nâng hạ
   *        withProps: phụ kiện (mặc định có) · withLed: LED và đèn bàn sáng (mặc định bật) · mirror: lật trái/phải (bàn chữ L, giá sách…)
   *        lights: false = bỏ nguồn sáng thật, chỉ giữ dải phát sáng (nhẹ nhất cho điện thoại)
   * @returns {THREE.Group} userData: { collider, colliders, seatSlot, seatSlots, desk, setLED(on), setHeight(m) }
   */
  function createDesk(id, options) {
    const o = options || {}, c = byId.get(id);
    if (!c) throw new Error('DesksLibrary: không có mẫu bàn "' + id + '". Các id hợp lệ: ' + CATALOG.map((k) => k.id).join(', '));
    let fid = c.finishPreset;
    if (o.finishPreset !== undefined && o.finishPreset !== null) { if (finById.has(o.finishPreset)) fid = o.finishPreset; else console.warn('DesksLibrary: không có finishPreset "' + o.finishPreset + '", dùng "' + fid + '". Có: ' + FINISH_PRESETS.map((f) => f.id).join(', ')); }
    const flip = !!o.mirror, k = flip ? -1 : 1, { width: W, depth: dp } = c.size, H0 = c.heightRange ? REF : c.size.height, key = id + (flip ? '|m' : '');
    let geo = geoCache.get(key);
    if (!geo) {
      const P = new Parts(id.length * 977 + id.charCodeAt(6)); B[id](P, W, dp, H0); geo = P.merge([W, dp, H0], flip);
      geo.ao = geo.feet.length ? aoGeo(geo.feet) : null; geoCache.set(key, geo);
    }
    const props = o.withProps !== false;
    if (props && !geo.props) { const Q = new Parts(id.length * 31 + 7); geo.setups.forEach((f) => f(Q)); geo.props = Q.merge(null, flip); }
    const mats = Object.assign({}, FIXED, finById.get(fid).materials, fid === c.finishPreset ? c.mats : null); mats.lampMetal = mats.trim[0] === 'brass' ? BRASS : BLACK;
    const mp = createMaterialPack(), g = new T.Group(), lv = [[], [], []], lights = []; g.name = 'desk:' + id;
    let led = null, dig = null;
    for (const part of props ? [geo, geo.props] : [geo]) {
      for (const s in part.slots) {
        const [slot, l] = s.split('@'), mat = slot === 'led' ? led || (led = mp.material('led', '#FFCC88').clone()) : slot === 'digits' ? mp.digits(75) : mp.material(...mats[slot]);
        const m = new T.Mesh(part.slots[s], mat); m.name = (part === geo ? '' : 'prop:') + slot; m.castShadow = m.receiveShadow = true;
        if (/^(led|glass|screen|digits|stitch)$/.test(slot)) m.castShadow = false; // đèn, kính trong, màn hình không đổ bóng đặc
        if (slot === 'glass') m.renderOrder = 3; if (slot === 'digits') dig = m;
        g.add(m); lv[l || 0].push(m);
      }
      if (o.lights !== false) for (const [x, y, z, w, l] of part.lights.slice(0, part === geo ? 1 : 2)) { const q = new T.PointLight(0xffffff, 0, 2.2, 2); q.color.set('#FFCC88'); if (!NEW_COLOR) q.color.convertSRGBToLinear(); q.position.set(x, y, z); q.userData.y = y; q.userData.k = 0.42 * w; g.add(q); lv[l].push(q); lights.push(q); }
    }
    if (geo.ao) { const m = new T.Mesh(geo.ao, aoMat().m); m.name = 'contactAO'; m.renderOrder = 1; g.add(m); }

    const boxOf = (x0, x1, z0, z1, h) => ({ width: round4(x1 - x0), depth: round4(z1 - z0), height: h, center: { x: round4(k * (x0 + x1) / 2), y: h / 2, z: round4((z0 + z1) / 2) } }), U = g.userData;
    function setHeight(h) {
      let v = c.size.height;
      if (c.heightRange) { v = clamp(isFinite(h) ? +h : v, ...c.heightRange); v = Math.round(v * 1000) / 1000; if (isFinite(h) && abs(v - h) > 0.0011) console.warn('DesksLibrary: deskHeight ' + h + ' ngoài khoảng 0.72–1.18 m, dùng ' + v); } else if (h !== undefined && h !== null && abs(h - v) > 1e-4) console.warn('DesksLibrary: "' + id + '" không phải bàn nâng hạ, bỏ qua deskHeight.');
      const up = c.heightRange ? v - REF : 0; [0, up / 2, up].forEach((d, i) => lv[i].forEach((m) => { m.position.y = (m.userData.y || 0) + d; }));
      if (dig) dig.material = mp.digits(Math.round(v * 100));
      U.collider = boxOf(-W / 2, W / 2, 0, dp, v);
      U.colliders = c.L ? [boxOf(-W / 2, W / 2, 0, c.L[0], v), boxOf(W / 2 - c.L[1], W / 2, c.L[0], dp, v)] : [boxOf(-W / 2, W / 2, 0, dp, v)];
      if (U.desk) U.desk.deskHeight = v; return v;
    }
    U.seatSlots = c.seats.map(([x, z]) => ({ x: round4(k * x), z, rotY: PI })); U.seatSlot = U.seatSlots[0];
    const v0 = setHeight(o.deskHeight === null ? undefined : o.deskHeight);
    U.desk = { id, name: c.name, group: c.group, finishPreset: fid, deskHeight: v0, withProps: props, mirror: flip, led: false };
    U.setHeight = setHeight;
    U.setLED = (on) => { if (led) led.emissiveIntensity = on ? 1.4 : 0; lights.forEach((l) => { l.intensity = on ? l.userData.k : 0; }); U.desk.led = !!(on && led); };
    U.setLED(o.withLed !== false);
    g.position.set(o.x || 0, o.y || 0, o.z || 0); g.rotation.y = o.rotY || 0;
    return g;
  }
  const rect = (desk, c) => { const b = new T.Box3(V(c.center.x - c.width / 2, 0, c.center.z - c.depth / 2), V(c.center.x + c.width / 2, c.height, c.center.z + c.depth / 2)).applyMatrix4(desk.matrixWorld); return { x1: b.min.x, z1: b.min.z, x2: b.max.x, z2: b.max.z }; };
  /** Các hình chữ nhật (AABB) bàn chiếm trên sàn trong tọa độ cảnh, đã tính vị trí và góc xoay. Bàn chữ L trả về 2 hình. */
  function getFootprints(desk) { desk.updateWorldMatrix(true, false); return desk.userData.colliders.map((c) => rect(desk, c)); }
  /** Một hình chữ nhật bao cả bàn. */
  function getFootprint(desk) { desk.updateWorldMatrix(true, false); return rect(desk, desk.userData.collider); }
  /** Chỗ ngồi thứ i trong tọa độ cảnh: { x, y, z, rotY }, truyền thẳng vào ChairsLibrary.createChair(). */
  function getSeat(desk, i = 0) {
    desk.updateWorldMatrix(true, false); const s = desk.userData.seatSlots[i], p = V(s.x, 0, s.z).applyMatrix4(desk.matrixWorld), d = V(sin(s.rotY), 0, cos(s.rotY)).transformDirection(desk.matrixWorld);
    return { x: p.x, y: p.y, z: p.z, rotY: Math.atan2(d.x, d.z) };
  }
  /** Giải phóng toàn bộ GPU cache (khi đóng tour). */
  function dispose() {
    geoCache.forEach((g) => { for (const p of [g, g.props]) if (p) for (const k in p.slots) p.slots[k].dispose(); if (g.ao) g.ao.dispose(); }); geoCache.clear();
    if (pack) pack.dispose(); if (ao) { ao.t.dispose(); ao.m.dispose(); ao = null; }
  }

  root.DesksLibrary = { VERSION: '1.0.0', DESK_CATALOG, FINISH_PRESETS, createDesk, createMaterialPack, getFootprint, getFootprints, getSeat, dispose, _geoCache: geoCache };
})(typeof window !== 'undefined' ? window : globalThis);
