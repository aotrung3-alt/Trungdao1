// Tiện ích polygon 2D trên mặt phẳng XZ (mảng [x, z])
export function polygonArea(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; a += x1 * y2 - x2 * y1; }
  return a / 2; // có dấu
}
export const absArea = (p) => Math.abs(polygonArea(p));
export function centroid(p) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; const c = x1 * y2 - x2 * y1; a += c; cx += (x1 + x2) * c; cy += (y1 + y2) * c; }
  a /= 2; return [cx / (6 * a), cy / (6 * a)];
}
export function bbox(p) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of p) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  return { x0, z0, x1, z1, w: x1 - x0, d: z1 - z0 };
}
export function pointInPolygon(x, z, p) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
export function distToPolygonEdge(x, z, p) {
  let best = Infinity;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, az] = p[j], [bx, bz] = p[i];
    const dx = bx - ax, dz = bz - az; const L = dx * dx + dz * dz;
    let t = L > 0 ? ((x - ax) * dx + (z - az) * dz) / L : 0; t = Math.max(0, Math.min(1, t));
    const ex = ax + t * dx - x, ez = az + t * dz - z; const d = ex * ex + ez * ez;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
/** khoảng cách có dấu: dương bên trong */
export const signedDist = (x, z, p) => (pointInPolygon(x, z, p) ? 1 : -1) * distToPolygonEdge(x, z, p);

/** Làm mượt polygon kín bằng Catmull-Rom, trả về polygon dày điểm */
export function smoothClosed(p, segPerEdge = 6) {
  const out = []; const n = p.length;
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
/** Polyline mở → Catmull-Rom */
export function smoothOpen(p, segPerEdge = 8) {
  const out = []; const n = p.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(n - 1, i + 2)];
    for (let s = 0; s < segPerEdge; s++) {
      const t = s / segPerEdge, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(p[n - 1]); return out;
}
export function polylineLength(p) { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L; }
/** Lấy mẫu đều theo chiều dài; closed = polygon kín. Trả {x,z,tx,tz} (tx,tz = tiếp tuyến) */
export function sampleAlong(p, spacing, closed = true) {
  const pts = closed ? [...p, p[0]] : p; const out = [];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i]; const L = Math.hypot(bx - ax, bz - az); if (L === 0) continue;
    const tx = (bx - ax) / L, tz = (bz - az) / L;
    let d = carry;
    while (d < L) { out.push({ x: ax + tx * d, z: az + tz * d, tx, tz }); d += spacing; }
    carry = d - L;
  }
  return out;
}
/** Offset polygon theo pháp tuyến đỉnh (đủ dùng cho đường bao trơn). d>0 = nở ra ngoài, d<0 = co vào trong (không phụ thuộc chiều polygon) */
export function offsetPolygon(p, d) {
  const n = p.length; const sgn = polygonArea(p) > 0 ? 1 : -1; const out = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
    let n1x = b[1] - a[1], n1z = -(b[0] - a[0]); let l = Math.hypot(n1x, n1z) || 1; n1x /= l; n1z /= l;
    let n2x = c[1] - b[1], n2z = -(c[0] - b[0]); l = Math.hypot(n2x, n2z) || 1; n2x /= l; n2z /= l;
    let nx = n1x + n2x, nz = n1z + n2z; l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    out.push([b[0] + sgn * nx * d, b[1] + sgn * nz * d]);
  }
  return out;
}
export function transformPoint([x, z], { dx = 0, dz = 0, rotY = 0, scale = 1 } = {}, pivot = [0, 0]) {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const lx = (x - pivot[0]) * scale, lz = (z - pivot[1]) * scale;
  return [pivot[0] + lx * c + lz * s + dx, pivot[1] - lx * s + lz * c + dz];
}
/** PRNG có seed (mulberry32) – để mô hình tái lập giống hệt giữa các lần tải */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
