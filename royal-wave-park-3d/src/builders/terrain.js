import * as THREE from 'three';
import { bbox, offsetPolygon, smoothClosed } from '../geometry/polygon.js';
import { POOL_LEVEL } from './water.js';

const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Cao độ nền (không gồm núi) tại toạ độ park-local */
export function baseHeight(field, x, z) {
  const L = field.lagoon(x, z), P = field.pool(x, z);
  if (L > 0) return -0.15 - Math.min(L * 0.22, 2.8);
  if (P > 0) { const a = field.poolNormAt(x, z); return POOL_LEVEL - 0.12 - 2.3 * (1 - sstep(0.55, 1.0, a)) * sstep(0, 3, P); }
  const hL = -0.15 + 1.05 * sstep(0, 14, -L);
  const hP = P > -30 ? POOL_LEVEL - 0.12 + 0.75 * sstep(0, 9, -P) : 9;
  return Math.min(hL, hP);
}

/** Vẽ bản đồ màu mặt đất (dùng chung 1 texture cho toàn bộ nền) */
function paintGround(layout, field, { pxPerM = 2.2, showSurround = true } = {}) {
  const W = Math.min(4096, Math.round(field.w * pxPerM)), H = Math.round(W * field.d / field.w);
  const k = W / field.w; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const P = (poly) => { g.beginPath(); poly.forEach(([x, z], i) => { const X = (x - field.x0) * k, Y = (z - field.z0) * k; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); };
  const poly = (p, fill) => { P(p); g.fillStyle = fill; g.fill(); };
  const stroke = (p, color, widthM, closed = true, dash) => { g.beginPath(); p.forEach(([x, z], i) => { const X = (x - field.x0) * k, Y = (z - field.z0) * k; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); if (closed) g.closePath(); g.strokeStyle = color; g.lineWidth = widthM * k; g.lineJoin = 'round'; g.lineCap = 'round'; g.setLineDash(dash ? dash.map((d) => d * k) : []); g.stroke(); };
  g.fillStyle = showSurround ? '#a9a99a' : '#c9c3b2'; g.fillRect(0, 0, W, H);
  const park = smoothClosed(layout.parkBoundary.polygon, 3);
  poly(park, '#ebe4d2');                                       // cát trắng
  stroke(park, '#6f9a45', 14);                                 // dải cây xanh ven ranh giới
  stroke(offsetPolygon(park, -10), '#e9e1cd', 4);
  const lagoonO = smoothClosed(layout.lagoonOuter.polygon, 4), island = smoothClosed(layout.island.polygon, 4);
  // đường đi bộ: vành ngoài & vòng đảo (MÔ PHỎNG theo dải đường trên bản đồ)
  stroke(offsetPolygon(lagoonO, 16), '#d7cfbf', 5); stroke(offsetPolygon(lagoonO, 16), '#cbc2b0', 0.4);
  stroke(offsetPolygon(island, -20), '#d7cfbf', 4.5);
  for (const p of Object.values(layout.pools)) stroke(offsetPolygon(smoothClosed(p.polygon, 4), 9), '#ddd5c6', 3.2);
  // Sandy Park
  if (layout.sandyPark) poly(smoothClosed(layout.sandyPark.polygon, 4), '#efd9a0');
  // chân núi
  poly(offsetPolygon(smoothClosed(layout.mountain.polygon, 3), 3), '#9b8a74');
  // quảng trường
  const pts = layout.points;
  for (const [key, r] of [['plazaTop', 18], ['plazaEast', 10], ['plazaSouthEast', 9], ['gateBottom', 14]]) {
    const [x, z] = pts[key]; const X = (x - field.x0) * k, Y = (z - field.z0) * k;
    for (let i = 4; i >= 0; i--) { g.beginPath(); g.arc(X, Y, r * k * (i + 1) / 5, 0, Math.PI * 2); g.fillStyle = i % 2 ? '#d9cbb4' : '#c6a98a'; g.fill(); }
  }
  // bãi đỗ xe (chỉ có ký hiệu P trên bản đồ → kích thước MÔ PHỎNG 40 x 18 m)
  for (const key of ['parkingTop', 'parkingEast', 'parkingBottomW', 'parkingBottomE']) {
    const [x, z] = pts[key]; const X = (x - field.x0) * k, Y = (z - field.z0) * k;
    const wM = key === 'parkingEast' ? 18 : 40, dM = key === 'parkingEast' ? 40 : 18;
    g.fillStyle = '#5b5e62'; g.fillRect(X - wM * k / 2, Y - dM * k / 2, wM * k, dM * k);
    g.strokeStyle = '#f2f2f2'; g.lineWidth = Math.max(1, 0.15 * k);
    if (wM > dM) for (let s = -wM / 2 + 2.5; s < wM / 2; s += 2.5) { g.beginPath(); g.moveTo(X + s * k, Y - dM * k / 2); g.lineTo(X + s * k, Y - dM * k / 2 + 5.5 * k); g.moveTo(X + s * k, Y + dM * k / 2); g.lineTo(X + s * k, Y + dM * k / 2 - 5.5 * k); g.stroke(); }
    else for (let s = -dM / 2 + 2.5; s < dM / 2; s += 2.5) { g.beginPath(); g.moveTo(X - wM * k / 2, Y + s * k); g.lineTo(X - wM * k / 2 + 5.5 * k, Y + s * k); g.moveTo(X + wM * k / 2, Y + s * k); g.lineTo(X + wM * k / 2 - 5.5 * k, Y + s * k); g.stroke(); }
  }
  // lòng hồ (dưới nước, hầu như không thấy)
  P(lagoonO); g.fillStyle = '#bfd9c8'; g.fill();
  P(island); g.fillStyle = '#ece5d3'; g.fill();
  stroke(offsetPolygon(island, -20), '#d7cfbf', 4.5);
  for (const p of Object.values(layout.pools)) stroke(offsetPolygon(smoothClosed(p.polygon, 4), 9), '#ddd5c6', 3.2);
  if (layout.sandyPark) poly(smoothClosed(layout.sandyPark.polygon, 4), '#efd9a0');
  poly(offsetPolygon(smoothClosed(layout.mountain.polygon, 3), 3), '#9b8a74');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.name = 'RWP_groundPlan';
  return tex;
}

export function buildTerrain({ layout, field, textures, quality = 'high', showSurround = true, surroundMarginM = 30 }) {
  const cell = quality === 'low' ? 5 : 2.5;
  const bb = { x0: field.x0, z0: field.z0, w: field.w, d: field.d };
  const nx = Math.round(bb.w / cell), nz = Math.round(bb.d / cell);
  const geo = new THREE.PlaneGeometry(bb.w, bb.d, nx, nz); geo.rotateX(-Math.PI / 2); geo.translate(bb.x0 + bb.w / 2, 0, bb.z0 + bb.d / 2);
  const pos = geo.attributes.position; const uv1 = new Float32Array(pos.count * 2); const keep = new Uint8Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, baseHeight(field, x, z));
    uv1[i * 2] = x / 7; uv1[i * 2 + 1] = z / 7;
    keep[i] = field.park(x, z) > (showSurround ? -surroundMarginM : 0) ? 1 : 0;
  }
  // UV chính → toàn bộ texture mặt bằng
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) { uv.setXY(i, (pos.getX(i) - bb.x0) / bb.w, 1 - (pos.getZ(i) - bb.z0) / bb.d); }
  geo.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
  const idx = geo.index.array; const out = [];
  for (let t = 0; t < idx.length; t += 3) if (keep[idx[t]] || keep[idx[t + 1]] || keep[idx[t + 2]]) out.push(idx[t], idx[t + 1], idx[t + 2]);
  geo.setIndex(out); geo.computeVertexNormals();

  const planTex = paintGround(layout, field, { showSurround }); planTex.flipY = true;
  const nrm = textures.get('sand_normal').clone(); nrm.channel = 1;
  const mat = new THREE.MeshStandardMaterial({ map: planTex, normalMap: nrm, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.92, metalness: 0 });
  const detail = textures.get('sand_albedo');
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDetail = { value: detail };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDetail;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= clamp(texture2D(uDetail, vNormalMapUv).rgb * 1.1, 0.75, 1.15);');
  };
  mat.customProgramCacheKey = () => 'rwp-ground'; mat.name = 'RWP_Ground';
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'Terrain'; mesh.receiveShadow = true; mesh.userData.featureId = 'ISLAND';
  return { mesh, planTexture: planTex };
}
