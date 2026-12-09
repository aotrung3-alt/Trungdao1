import * as THREE from 'three';
import { bbox } from '../geometry/polygon.js';
import { makeNoise2D } from '../geometry/noise.js';
import { baseHeight } from './terrain.js';
import { POOL_LEVEL } from './water.js';

const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Núi Royal Mountain: heightfield gồ ghề, chiều cao chuẩn hoá ĐÚNG 30 m (thông số) tại đỉnh,
 * khoét chỗ cho bể sóng, vách thác 15 m. Trả về hàm cao độ để camera đi bộ/raycast nhẹ.
 */
export function computeMountainField(layout, field, spec) {
  const N = makeNoise2D(30);
  const mt = layout.mountain; const bb = bbox(mt.polygon); const pad = 8;
  bb.x0 -= pad; bb.z0 -= pad; bb.w += 2 * pad; bb.d += 2 * pad;
  const cell = 1.0; const nx = Math.ceil(bb.w / cell) + 1, nz = Math.ceil(bb.d / cell) + 1;
  const H = new Float32Array(nx * nz); const M = new Float32Array(nx * nz);
  const [px, pz] = mt.peak;
  // mép thác: đi từ chân thác về phía đỉnh cho tới khi ra khỏi bể ≥ 4 m
  const base = layout.points.waterfallBase; let lip = [...base];
  const dir = [px - base[0], pz - base[1]]; const L = Math.hypot(...dir); dir[0] /= L; dir[1] /= L;
  for (let s = 0; s < L; s += 0.5) { const x = base[0] + dir[0] * s, z = base[1] + dir[1] * s; if (field.pool(x, z) < -4.5) { lip = [x, z]; break; } }
  const fallTop = spec.waterfallHeightM; // 15 m
  let maxH = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = bb.x0 + i * cell, z = bb.z0 + j * cell; const k = j * nx + i;
    const sdM = field.mountain(x, z), sdP = field.pool(x, z);
    const mask = sstep(-3, 14, sdM) * sstep(-0.5, 5, -sdP);
    const dPeak = Math.hypot(x - px, z - pz);
    const rid = N.ridged(x / 36, z / 36, 5), crag = N.fbm(x / 8, z / 8, 4);
    const arms = 0.5 + 0.5 * N.ridged(x / 22 + 3, z / 22, 3);
    let h = mask * (0.05 + 0.3 * arms * Math.exp(-((dPeak / 90) ** 2)) + 0.65 * Math.exp(-((dPeak / 34) ** 2))) * (0.55 + 0.6 * rid) + mask * crag * 0.07;
    M[k] = mask; H[k] = h; if (dPeak < 60) maxH = Math.max(maxH, h);
  }
  // chuẩn hoá: đỉnh = 30 m
  const scale = spec.mountainHeightM / Math.max(maxH, 1e-6);
  let peakH = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = bb.x0 + i * cell, z = bb.z0 + j * cell; const k = j * nx + i;
    let h = H[k] * scale;
    const dLip = Math.hypot(x - lip[0], z - lip[1]);
    h = Math.max(h, M[k] * (fallTop + 0.8) * Math.exp(-((dLip / 15) ** 4)));          // vách thác
    H[k] = Math.min(h, spec.mountainHeightM); peakH = Math.max(peakH, H[k]);
  }
  // mặt bằng nhỏ trên đỉnh cho cụm cột Hoàng Gia
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = bb.x0 + i * cell, z = bb.z0 + j * cell; const d = Math.hypot(x - px, z - pz);
    if (d < 13) { const k = j * nx + i; H[k] = H[k] + (spec.mountainHeightM - H[k]) * sstep(13, 7, d); }
  }
  const sample = (x, z) => {
    const fx = (x - bb.x0) / cell, fz = (z - bb.z0) / cell; if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return 0;
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, k = j * nx + i;
    return (H[k] * (1 - tx) + H[k + 1] * tx) * (1 - tz) + (H[k + nx] * (1 - tx) + H[k + nx + 1] * tx) * tz;
  };
  return { bb, cell, nx, nz, H, M, sample, lip, lipDir: [-dir[0], -dir[1]], peakTopY: spec.mountainHeightM };
}

function buildMountainMesh(mf, field, textures, step, jitter) {
  const N = makeNoise2D(77);
  const { bb } = mf; const nx = Math.ceil(bb.w / step) + 1, nz = Math.ceil(bb.d / step) + 1;
  const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), col = new Float32Array(nx * nz * 3); const mask = new Float32Array(nx * nz);
  const cA = new THREE.Color('#d2c1ab'), cB = new THREE.Color('#f4e6cf'), cC = new THREE.Color('#9a8a78'), tmp = new THREE.Color();
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    let x = bb.x0 + i * step, z = bb.z0 + j * step; const k = j * nx + i;
    const h = mf.sample(x, z); const m = h > 0.05 ? 1 : 0; mask[k] = m;
    if (jitter && h > 1.5) { x += N.noise(x * 0.3, z * 0.3) * jitter; z += N.noise(z * 0.3 + 9, x * 0.3) * jitter; }
    const y = baseHeight(field, x, z) + (m ? Math.min(h + N.fbm(x / 2.5, z / 2.5, 3) * Math.min(1.2, h * 0.15), mf.peakTopY) : -0.6); // không vượt 30 m so với nền
    pos.set([x, y, z], k * 3);
    uv.set([(x + y * 0.55) / 9, (z + y * 0.45) / 9], k * 2);           // UV pha chiếu xiên → giảm kéo giãn trên vách
    const t = Math.min(1, h / 30); const crev = N.ridged(x / 5, z / 5, 3);
    tmp.copy(cA).lerp(cB, t * 0.8 + 0.2 * crev).lerp(cC, Math.max(0, 0.35 - crev) * 0.9);
    col.set([tmp.r, tmp.g, tmp.b], k * 3);
  }
  const idx = [];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    if (mask[a] + mask[b] + mask[c] + mask[d] === 0) continue;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

function boulderGeometry(seed) {
  const N = makeNoise2D(seed); const g = new THREE.IcosahedronGeometry(1, 2); const p = g.attributes.position; const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const r = 1 + 0.28 * N.noise(v.x * 1.7 + seed, v.y * 1.7 + v.z) + 0.1 * N.noise(v.x * 4, v.z * 4); v.multiplyScalar(r); v.y *= 0.72; p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}

/** Cụm cột Hoàng Gia – số cột, kích thước MÔ PHỎNG theo ảnh */
function buildColumns(mf, layout, mats) {
  const grp = new THREE.Group(); grp.name = 'ROYAL_COLUMNS'; grp.userData.featureId = 'ROYAL_COLUMNS';
  const [px, pz] = layout.mountain.peak; const y0 = mf.sample(px, pz) + baseHeight(mf._field, px, pz) - 0.2;
  grp.position.set(px, y0, pz);
  const colH = 9, r = 0.65;
  const shaft = new THREE.CylinderGeometry(r * 0.9, r, colH, 20, 1); shaft.translate(0, colH / 2 + 0.6, 0);
  const plinth = new THREE.BoxGeometry(1.9, 0.6, 1.9); plinth.translate(0, 0.3, 0);
  const capital = new THREE.CylinderGeometry(1.0, r * 0.9, 0.7, 20); capital.translate(0, colH + 0.95, 0);
  const abacus = new THREE.BoxGeometry(2.1, 0.35, 2.1); abacus.translate(0, colH + 1.45, 0);
  const pieces = [shaft, plinth, capital, abacus];
  const positions = []; for (const row of [-3.2, 3.2]) for (const c of [-6.9, -2.3, 2.3, 6.9]) positions.push([c, row]);
  for (const g of pieces) {
    const im = new THREE.InstancedMesh(g, mats.column, positions.length); const m = new THREE.Matrix4();
    positions.forEach(([x, z], i) => im.setMatrixAt(i, m.makeTranslation(x, 0, z)));
    im.castShadow = true; im.receiveShadow = true; grp.add(im);
  }
  for (const row of [-3.2, 3.2]) { const beam = new THREE.Mesh(new THREE.BoxGeometry(16.6, 1.3, 2.3), mats.column); beam.position.set(0, colH + 2.27, row); beam.castShadow = true; grp.add(beam); }
  const roofBeam = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.5, 8.8), mats.column); roofBeam.position.set(0, colH + 3.15, 0); grp.add(roofBeam);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.45, 10, 24, Math.PI), mats.column); arch.position.set(0, colH + 3.4, 0); grp.add(arch);
  grp.userData.topY = y0 + colH + 3.4 + 2.75;
  return grp;
}

/** Thác nước: màn nước cuộn liên tục + bọt chân thác + hơi nước (GPU, không tốn CPU) */
function buildWaterfall(mf, field, spec, uniforms) {
  const grp = new THREE.Group(); grp.name = 'WATERFALL'; grp.userData.featureId = 'WATERFALL';
  const [lx, lz] = mf.lip; const [dx, dz] = mf.lipDir; // hướng chảy (về phía bể)
  const topY = spec.waterfallHeightM, botY = POOL_LEVEL; const width = 18, drop = topY - botY;
  const segU = 24, segV = 30; const pos = [], uvs = [], idx = [];
  const px = -dz, pz = dx; // vuông góc
  for (let v = 0; v <= segV; v++) for (let u = 0; u <= segU; u++) {
    const s = u / segU - 0.5, t = v / segV;
    const out = 0.8 + 2.8 * Math.sqrt(t) + 0.25 * Math.sin(s * 9.0);           // quỹ đạo phóng ra khỏi mép
    const curve = 1 - 0.12 * Math.cos(s * Math.PI);                             // mép hơi cong
    pos.push(lx + px * s * width * curve + dx * out, topY - drop * t, lz + pz * s * width * curve + dz * out);
    uvs.push(u / segU, t);
  }
  for (let v = 0; v < segV; v++) for (let u = 0; u < segU; u++) { const a = v * (segU + 1) + u, b = a + 1, c = a + segU + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
  const sheetMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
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
      }`,
  });
  const sheet = new THREE.Mesh(g, sheetMat); sheet.name = 'WATERFALL_sheet'; sheet.renderOrder = 2; grp.add(sheet);

  // bọt + hơi nước chân thác: hạt hoạt hoạ hoàn toàn trên GPU
  const count = 900; const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) seeds.set([Math.random() - 0.5, Math.random(), Math.random(), Math.random()], i * 4);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); pg.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(lx + dx * 5, botY + 3, lz + dz * 5), 25);
  const baseX = lx + dx * 3.8, baseZ = lz + dz * 3.8;
  const pMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: uniforms.uTime, uNight: uniforms.uNight, uBase: { value: new THREE.Vector3(baseX, botY, baseZ) }, uAcross: { value: new THREE.Vector3(px, 0, pz) }, uOut: { value: new THREE.Vector3(dx, 0, dz) }, uWidth: { value: width }, uPx: { value: 1 } },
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
      float a = smoothstep(0.5, 0.1, d) * vA * 0.55; gl_FragColor = vec4(vec3(1.0) * mix(1.0, 0.4, uNight), a); }`,
  });
  const foam = new THREE.Points(pg, pMat); foam.name = 'WATERFALL_foam'; foam.renderOrder = 3; foam.frustumCulled = true; grp.add(foam);
  grp.userData.pointMaterial = pMat;
  return grp;
}

export function buildMountain({ layout, field, textures, spec, uniforms }) {
  const mf = computeMountainField(layout, field, spec); mf._field = field;
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.get('rock_albedo'), normalMap: textures.get('rock_normal'), roughnessMap: textures.get('rock_roughness'),
    normalScale: new THREE.Vector2(1.4, 1.4), vertexColors: true, roughness: 1.0, metalness: 0,
  });
  rockMat.name = 'RWP_Rock';
  const boulderMat = new THREE.MeshStandardMaterial({ map: rockMat.map, normalMap: rockMat.normalMap, roughnessMap: rockMat.roughnessMap, normalScale: new THREE.Vector2(1.2, 1.2), color: '#d9cbb8', roughness: 1, name: 'RWP_Boulder' });
  const columnMat = new THREE.MeshStandardMaterial({ color: '#d8b878', roughness: 0.55, metalness: 0.15, emissive: '#000000' }); columnMat.name = 'RWP_RoyalColumn';
  const grp = new THREE.Group(); grp.name = 'ROYAL_MOUNTAIN'; grp.userData.featureId = 'ROYAL_MOUNTAIN';
  const lod = new THREE.LOD(); lod.name = 'ROYAL_MOUNTAIN_LOD';
  const hi = new THREE.Mesh(buildMountainMesh(mf, field, textures, 1.0, 0.45), rockMat); hi.castShadow = hi.receiveShadow = true; hi.name = 'mountain_LOD0';
  const lo = new THREE.Mesh(buildMountainMesh(mf, field, textures, 3.0, 0), rockMat); lo.castShadow = lo.receiveShadow = true; lo.name = 'mountain_LOD1';
  lod.addLevel(hi, 0); lod.addLevel(lo, 700); grp.add(lod);
  // đá tảng rải chân núi (InstancedMesh, 3 biến thể dùng chung material)
  const rnd = mulberry(5); const geos = [boulderGeometry(3), boulderGeometry(11), boulderGeometry(19)];
  const spots = [];
  for (let t = 0; t < 4000 && spots.length < 210; t++) {
    const x = mf.bb.x0 + rnd() * mf.bb.w, z = mf.bb.z0 + rnd() * mf.bb.d; const sdM = field.mountain(x, z), sdP = field.pool(x, z);
    if (sdM > -6 && sdM < 10 && sdP < -0.5 && sdP > -14) spots.push([x, z]);
  }
  geos.forEach((g, gi) => {
    const mine = spots.filter((_, i) => i % 3 === gi); const im = new THREE.InstancedMesh(g, boulderMat, mine.length); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const white = new THREE.Color(1, 1, 1);
    mine.forEach(([x, z], i) => { const s = 1.2 + rnd() * 3.2; q.setFromEuler(e.set(rnd() * 0.5, rnd() * 6.28, rnd() * 0.5)); m.compose(new THREE.Vector3(x, baseHeight(field, x, z) + mf.sample(x, z) * 0.8 + s * 0.25, z), q, new THREE.Vector3(s * (0.8 + rnd() * 0.6), s, s * (0.8 + rnd() * 0.6))); im.setMatrixAt(i, m); im.setColorAt(i, white.clone().multiplyScalar(0.75 + rnd() * 0.3)); });
    im.castShadow = im.receiveShadow = true; im.name = 'boulders_' + gi; grp.add(im);
  });
  const columns = buildColumns(mf, layout, { column: columnMat });
  const waterfall = buildWaterfall(mf, field, spec, uniforms);
  return { group: grp, columns, waterfall, field: mf, rockMat, columnMat };
}

function mulberry(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
