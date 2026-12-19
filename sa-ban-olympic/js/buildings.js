// Dựng khối nhà 3D từ file footprint nén (data/*.bin.gz)
// Định dạng: uint32 N; mỗi nhà: uint8 n, uint16 chiều cao (0.1 m), uint8 loại, n × (int16 x, int16 z) đơn vị 0.5 m quanh tâm SVĐ
import * as THREE from 'three';

// màu tường / mái theo loại
const STYLE = {
  0: { wall: ['#e9e1d2', '#ded3bf', '#f1ece2', '#d9cdb6'], roof: ['#a5563d', '#8f4a36', '#7c7f84', '#b7654a'] }, // nhà ở hiện trạng
  1: { wall: ['#e6dfd2', '#d8d0c0', '#efe9dd'], roof: ['#9b5640', '#7d8086', '#a8a39a'] },
  2: { wall: ['#f2d9a6', '#ecd29a'], roof: ['#b0503a'] },                           // trường học
  3: { wall: ['#f3f4f6'], roof: ['#9aa3ad'] },                                      // bệnh viện
  4: { wall: ['#b8c0c8', '#a9b3bd', '#c9ced3'], roof: ['#7f8b96', '#8d99a3', '#6f7b86'] }, // công nghiệp / kho
  10: { wall: ['#f4f1ea', '#ece7dc', '#e6edf2', '#f6efe4'], roof: ['#9fa6ad'] },      // quy hoạch: chung cư
  11: { wall: ['#f3e3c6', '#efd8b4', '#e9e1cf'], roof: ['#a65a43', '#8e4f3c'] },      // quy hoạch: nhà liền kề
  12: { wall: ['#8fb3cc', '#7ea6c2', '#a5c3d6'], roof: ['#5f7282'] },                // quy hoạch: thương mại – dịch vụ
  13: { wall: ['#c9cfe6', '#b9c1de', '#d8dcec'], roof: ['#7b8296'] },                // quy hoạch: hỗn hợp
  14: { wall: ['#f6d8cf', '#f1cdc2'], roof: ['#a7776c'] },                           // quy hoạch: công cộng
};

export const nightUniform = { value: 0 };

export function buildingMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.05 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uNight = nightUniform;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvWN = normalize(mat3(modelMatrix) * objectNormal);')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform float uNight;\nfloat gWin; float gRnd; float gFar; float gAvg;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float wall = 1.0 - step(0.5, abs(vWN.y));
          vec2 n2 = normalize(vWN.xz + 1e-5);
          float hc = dot(vWP.xz, vec2(-n2.y, n2.x));
          vec2 c = vec2(fract(hc / 3.2), fract(vWP.y / 3.4));
          gWin = wall * step(0.2, c.x) * step(c.x, 0.8) * step(0.32, c.y) * step(c.y, 0.8) * step(2.0, vWP.y);
          gFar = smoothstep(0.25, 0.6, max(fwidth(hc / 3.2), fwidth(vWP.y / 3.4))); // ở xa: thay ô cửa bằng giá trị trung bình để tránh răng cưa
          gAvg = wall * step(2.0, vWP.y) * 0.3;
          gRnd = fract(sin(dot(vec2(floor(hc / 3.2), floor(vWP.y / 3.4)), vec2(12.9898, 78.233))) * 43758.5453);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.21, 0.27), mix(gWin, gAvg, gFar) * 0.7);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += uNight * ((1.0 - gFar) * gWin * step(0.42, gRnd) * mix(vec3(1.0, 0.76, 0.42), vec3(0.85, 0.92, 1.0), step(0.85, gRnd)) * 1.1 + gFar * gAvg * vec3(1.0, 0.72, 0.38) * 0.35);`);
  };
  return m;
}

export async function loadBuildings(url, { chunk = 1500 } = {}) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + ' ' + res.status);
  const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const dv = new DataView(buf);
  const N = dv.getUint32(0, true);
  // lượt 1: gán khối (chunk) và đếm số đỉnh để cấp phát mảng kiểu cố định
  const keyOf = new Int32Array(N), offs = new Uint32Array(N), keys = new Map(), counts = [];
  let o = 4;
  for (let b = 0; b < N; b++) {
    const n = dv.getUint8(o); offs[b] = o; o += 4;
    let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += dv.getInt16(o, true); cz += dv.getInt16(o + 2, true); o += 4; }
    const k = Math.floor(cx / 2 / n / chunk) + ',' + Math.floor(cz / 2 / n / chunk);
    let id = keys.get(k); if (id === undefined) { id = counts.length; keys.set(k, id); counts.push(0); }
    keyOf[b] = id; counts[id] += 6 * n + 3 * Math.max(0, n - 2);
  }
  const C = counts.map(cnt => ({ pos: new Float32Array(cnt * 3), nor: new Int8Array(cnt * 3), col: new Uint8Array(cnt * 3), v: 0 }));
  const col = new THREE.Color(), roofC = new THREE.Color();
  let hash = 1;
  const xs = new Float32Array(256), zs = new Float32Array(256);
  for (let b = 0; b < N; b++) {
    o = offs[b];
    const n = dv.getUint8(o), h = dv.getUint16(o + 1, true) / 10, t = dv.getUint8(o + 3); o += 4;
    let area2 = 0;
    for (let i = 0; i < n; i++) { xs[i] = dv.getInt16(o, true) / 2; zs[i] = dv.getInt16(o + 2, true) / 2; o += 4; }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; area2 += xs[i] * zs[j] - xs[j] * zs[i]; }
    const c = C[keyOf[b]];
    const st = STYLE[t] || STYLE[1];
    hash = (hash * 1103515245 + 12345) >>> 0;
    col.set(st.wall[hash % st.wall.length]); roofC.set(st.roof[(hash >>> 8) % st.roof.length]);
    const put = (x, y, z, nx, ny, nz, cc) => {
      const k = c.v * 3; c.pos[k] = x; c.pos[k + 1] = y; c.pos[k + 2] = z;
      c.nor[k] = Math.round(nx * 127); c.nor[k + 1] = Math.round(ny * 127); c.nor[k + 2] = Math.round(nz * 127);
      c.col[k] = cc.r * 255; c.col[k + 1] = cc.g * 255; c.col[k + 2] = cc.b * 255; c.v++;
    };
    const sgn = area2 > 0 ? 1 : -1;
    // tường
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = xs[i], az = zs[i], bx = xs[j], bz = zs[j];
      const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
      const nx = sgn * dz / l, nz = -sgn * dx / l; // pháp tuyến hướng ra ngoài
      if (-dz * nx + dx * nz > 0) {
        put(ax, 0, az, nx, 0, nz, col); put(bx, 0, bz, nx, 0, nz, col); put(bx, h, bz, nx, 0, nz, col);
        put(ax, 0, az, nx, 0, nz, col); put(bx, h, bz, nx, 0, nz, col); put(ax, h, az, nx, 0, nz, col);
      } else {
        put(ax, 0, az, nx, 0, nz, col); put(bx, h, bz, nx, 0, nz, col); put(bx, 0, bz, nx, 0, nz, col);
        put(ax, 0, az, nx, 0, nz, col); put(ax, h, az, nx, 0, nz, col); put(bx, h, bz, nx, 0, nz, col);
      }
    }
    // mái
    let tris;
    if (n === 4) tris = [[0, 1, 2], [0, 2, 3]];
    else { const pts = []; for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(xs[i], zs[i])); tris = THREE.ShapeUtils.triangulateShape(pts, []); }
    let left = Math.max(0, n - 2);
    for (let [p, q, r] of tris) {
      if (!left--) break;
      if ((zs[q] - zs[p]) * (xs[r] - xs[p]) - (xs[q] - xs[p]) * (zs[r] - zs[p]) < 0) [q, r] = [r, q];
      put(xs[p], h, zs[p], 0, 1, 0, roofC); put(xs[q], h, zs[q], 0, 1, 0, roofC); put(xs[r], h, zs[r], 0, 1, 0, roofC);
    }
  }
  const mat = buildingMaterial();
  const group = new THREE.Group();
  for (const c of C) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(c.pos.subarray(0, c.v * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(c.nor.subarray(0, c.v * 3), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(c.col.subarray(0, c.v * 3), 3, true));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true;
    group.add(m);
  }
  group.userData.count = N;
  return group;
}
