// Bộ dựng hình học tối giản: gom tam giác theo vật liệu, UV theo mét (1 đơn vị UV = 1 m).
// Mọi mặt được tự kiểm tra chiều pháp tuyến (Newell) để không có mặt lật.
import * as THREE from 'three';

export class Builder {
  constructor() {
    this.parts = new Map(); // matKey -> {pos:[], nor:[], uv:[], idx:[]}
    this.matrix = null;     // ma trận biến đổi hiện hành (chỉ quay + tịnh tiến)
  }

  _bucket(mat) {
    if (!this.parts.has(mat)) this.parts.set(mat, { pos: [], nor: [], uv: [], idx: [] });
    return this.parts.get(mat);
  }

  withMatrix(m, fn) {
    const prev = this.matrix;
    this.matrix = prev ? prev.clone().multiply(m) : m;
    fn();
    this.matrix = prev;
  }

  // Đa giác lồi 3–4 đỉnh. pts: mảng [x,y,z]; n: pháp tuyến mong muốn (chung hoặc theo đỉnh).
  poly(mat, pts, n, vertexNormals = null) {
    const P = pts.map(p => new THREE.Vector3(...p));
    // Newell
    const f = new THREE.Vector3();
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      f.x += (a.y - b.y) * (a.z + b.z);
      f.y += (a.z - b.z) * (a.x + b.x);
      f.z += (a.x - b.x) * (a.y + b.y);
    }
    if (f.lengthSq() < 1e-12) return; // suy biến
    const want = new THREE.Vector3(...n);
    let order = P.map((_, i) => i);
    if (f.dot(want) < 0) order = order.reverse();
    let N = vertexNormals ? vertexNormals.map(v => new THREE.Vector3(...v)) : P.map(() => want.clone().normalize());
    // UV theo trục trội của pháp tuyến
    const ax = Math.abs(want.x), ay = Math.abs(want.y), az = Math.abs(want.z);
    const uvOf = p => (ay >= ax && ay >= az) ? [p.x, p.z] : (ax >= az ? [p.z, p.y] : [p.x, p.y]);
    const UV = P.map(uvOf);
    if (this.matrix) {
      const nm = new THREE.Matrix3().getNormalMatrix(this.matrix);
      P.forEach(p => p.applyMatrix4(this.matrix));
      N = N.map(v => v.applyMatrix3(nm).normalize());
    }
    const B = this._bucket(mat);
    const base = B.pos.length / 3;
    for (const i of order) {
      B.pos.push(P[i].x, P[i].y, P[i].z);
      B.nor.push(N[i].x, N[i].y, N[i].z);
      B.uv.push(UV[i][0], UV[i][1]);
    }
    for (let k = 1; k < order.length - 1; k++) B.idx.push(base, base + k, base + k + 1);
  }

  // Hộp thẳng trục. skip: tập mặt bỏ qua ('px','nx','py','ny','pz','nz') để giảm tam giác ẩn.
  box(mat, x0, x1, y0, y1, z0, z1, skip = '') {
    if (x1 - x0 <= 1e-6 || y1 - y0 <= 1e-6 || z1 - z0 <= 1e-6) return;
    const s = new Set(skip.split(',').filter(Boolean));
    if (!s.has('pz')) this.poly(mat, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]);
    if (!s.has('nz')) this.poly(mat, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1]);
    if (!s.has('px')) this.poly(mat, [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0]);
    if (!s.has('nx')) this.poly(mat, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
    if (!s.has('py')) this.poly(mat, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]);
    if (!s.has('ny')) this.poly(mat, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]);
  }

  // Khối vành khuyên cong. Tâm (cx,cz); góc θ: điểm = (cx + r·sinθ, cz + r·cosθ).
  // θ=0 hướng +Z, θ tăng quay về +X (chiều kim đồng hồ khi nhìn từ trên).
  sector(mat, cx, cz, r0, r1, a0, a1, y0, y1, n, opts = {}) {
    const { caps = true, top = true, bottom = true, inner = true, outer = true } = opts;
    const P = (r, a, y) => [cx + r * Math.sin(a), y, cz + r * Math.cos(a)];
    const R = a => [Math.sin(a), 0, Math.cos(a)];
    for (let i = 0; i < n; i++) {
      const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, m = (a + b) / 2;
      if (outer) this.poly(mat, [P(r1, a, y0), P(r1, b, y0), P(r1, b, y1), P(r1, a, y1)], R(m), [R(a), R(b), R(b), R(a)]);
      if (inner && r0 > 1e-6) {
        const ni = v => v.map(c => -c);
        this.poly(mat, [P(r0, a, y0), P(r0, b, y0), P(r0, b, y1), P(r0, a, y1)], ni(R(m)), [ni(R(a)), ni(R(b)), ni(R(b)), ni(R(a))]);
      }
      const ring = y => (r0 > 1e-6 ? [P(r0, a, y), P(r1, a, y), P(r1, b, y), P(r0, b, y)] : [P(0, a, y), P(r1, a, y), P(r1, b, y)]);
      if (top) this.poly(mat, ring(y1), [0, 1, 0]);
      if (bottom) this.poly(mat, ring(y0), [0, -1, 0]);
    }
    if (caps) {
      const T = a => [Math.cos(a), 0, -Math.sin(a)];
      this.poly(mat, [P(r0, a0, y0), P(r1, a0, y0), P(r1, a0, y1), P(r0, a0, y1)], T(a0).map(c => -c));
      this.poly(mat, [P(r0, a1, y0), P(r1, a1, y0), P(r1, a1, y1), P(r0, a1, y1)], T(a1));
    }
  }

  // Hộp đặt theo phương bán kính tại góc θ (dùng cho đố kính trên mặt cong).
  // Hệ cục bộ: x = tiếp tuyến, z = pháp tuyến hướng ra.
  radialBox(mat, cx, cz, theta, x0, x1, y0, y1, z0, z1, skip = '') {
    const m = new THREE.Matrix4().makeTranslation(cx, 0, cz).multiply(new THREE.Matrix4().makeRotationY(theta));
    this.withMatrix(m, () => this.box(mat, x0, x1, y0, y1, z0, z1, skip));
  }

  // Tấm mặt trước có rãnh gắn dải đèn: không có mặt nào nằm ngay sau dải đèn,
  // nên không bị z-fighting khi nhìn xa. holes: [{x0,x1,y0,y1}] trong mặt phẳng XY.
  inlay(matBase, matInlay, x0, x1, y0, y1, zBack, zFront, holes, depth = 0.02, proud = 0.006, skipBase = '') {
    this.box(matBase, x0, x1, y0, y1, zBack, zFront - depth, skipBase + (skipBase ? ',' : '') + 'pz');
    const xs = [...new Set([x0, x1, ...holes.flatMap(h => [h.x0, h.x1])])].filter(x => x >= x0 && x <= x1).sort((a, b) => a - b);
    const ys = [...new Set([y0, y1, ...holes.flatMap(h => [h.y0, h.y1])])].filter(y => y >= y0 && y <= y1).sort((a, b) => a - b);
    const inHole = (cx, cy) => holes.some(h => cx > h.x0 && cx < h.x1 && cy > h.y0 && cy < h.y1);
    for (let j = 0; j < ys.length - 1; j++) {
      let run = null;
      for (let i = 0; i <= xs.length - 1; i++) {
        const solid = i < xs.length - 1 && !inHole((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2);
        if (solid && run === null) run = xs[i];
        if (!solid && run !== null) { this.box(matBase, run, xs[i], ys[j], ys[j + 1], zFront - depth, zFront, 'nz'); run = null; }
      }
    }
    for (const h of holes) this.box(matInlay, h.x0, h.x1, h.y0, h.y1, zFront - depth, zFront + proud, 'nz');
  }

  // inlay() quay mặt xuống dưới (đèn ốp trần dưới bản sàn). Vùng: x[x0,x1] × z[z0,z1];
  // bản dày `thick`, đáy tại yBottom. holes: {x0,x1,y0,y1} với y = toạ độ Z thế giới. skipBase dùng trục cục bộ
  // (py = mặt +Z thế giới, ny = mặt −Z thế giới).
  inlayDown(matBase, matInlay, x0, x1, z0, z1, yBottom, thick, holes, skipBase = '') {
    const m = new THREE.Matrix4().makeRotationX(Math.PI / 2);   // cục bộ (x,y,z) → thế giới (x, −z, y)
    this.withMatrix(m, () => this.inlay(matBase, matInlay, x0, x1, z0, z1, -(yBottom + thick), -yBottom, holes, 0.02, 0.006, skipBase));
  }

  // Phiên bản cong của inlay(): khối vành khuyên có rãnh LED chạy theo cung.
  // bands: [[yA,yB], ...] các dải đèn theo cao độ.
  sectorInlay(matBase, matInlay, cx, cz, r0, rO, a0, a1, y0, y1, bands, n, depth = 0.02, proud = 0.006) {
    const rG = rO - depth;
    this.sector(matBase, cx, cz, r0, rG, a0, a1, y0, y1, n, { outer: false });
    const bs = [...bands].sort((p, q) => p[0] - q[0]);
    let y = y0;
    for (const [a, b] of bs) {
      if (a > y) this.sector(matBase, cx, cz, rG, rO, a0, a1, y, a, n, { inner: false });
      this.sector(matInlay, cx, cz, rG, rO + proud, a0, a1, a, b, n, { inner: false });
      y = b;
    }
    if (y1 > y) this.sector(matBase, cx, cz, rG, rO, a0, a1, y, y1, n, { inner: false });
  }

  toGroup(materials, name, meshUserData = {}) {
    const g = new THREE.Group();
    g.name = name;
    for (const [key, B] of this.parts) {
      if (!B.idx.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(B.nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
      const vcount = B.pos.length / 3;
      geo.setIndex(vcount > 65535 ? new THREE.Uint32BufferAttribute(B.idx, 1) : new THREE.Uint16BufferAttribute(B.idx, 1));
      geo.computeBoundingBox();
      const mesh = new THREE.Mesh(geo, materials[key]);
      mesh.name = `${name}__${materials[key].name}`;
      mesh.userData = { ...(meshUserData[key] || {}) };
      g.add(mesh);
    }
    return g;
  }

  triCount() {
    let t = 0;
    for (const B of this.parts.values()) t += B.idx.length / 3;
    return t;
  }
}
