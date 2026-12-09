import * as THREE from 'three';
import { centroid, offsetPolygon, sampleAlong, smoothClosed, rng } from '../geometry/polygon.js';
import { baseHeight } from './terrain.js';
import { POOL_LEVEL } from './water.js';

// Công trình, trò chơi, tiện ích. TẤT CẢ kích thước ở đây là MÔ PHỎNG (không có bản vẽ) trừ khi catalog ghi 'spec'.
// Hình khối chỉ dựng cho hạng mục CÓ trong tài liệu; không thêm công trình mới.
const BRIGHT = ['#e63b2e', '#1d8fe0', '#f6c21c', '#2fb565', '#f27a1d', '#8b4fd8', '#16c1c8', '#ff5fa2', '#ffffff'];

export function makeStructureMaterials(textures) {
  const thatchMap = textures.get('thatch_albedo'), thatchN = textures.get('thatch_normal');
  return {
    thatch: new THREE.MeshStandardMaterial({ map: thatchMap, normalMap: thatchN, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.95, side: THREE.DoubleSide, name: 'RWP_Thatch' }),
    wood: new THREE.MeshStandardMaterial({ map: textures.get('wood_albedo'), roughness: 0.8, name: 'RWP_Wood' }),
    wall: new THREE.MeshStandardMaterial({ color: '#f1ebdf', roughness: 0.85, emissive: '#000000', name: 'RWP_Wall' }),
    windowWarm: new THREE.MeshStandardMaterial({ color: '#3a4a52', roughness: 0.15, metalness: 0.3, emissive: '#ffb45c', emissiveIntensity: 0, name: 'RWP_WindowWarm' }),
    fabric: new THREE.MeshStandardMaterial({ color: '#fbfbf7', roughness: 0.7, side: THREE.DoubleSide, emissive: '#fff1d6', emissiveIntensity: 0, name: 'RWP_TentFabric' }),
    glass: new THREE.MeshStandardMaterial({ color: '#9fc9d8', roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.5, emissive: '#ffcf8a', emissiveIntensity: 0, name: 'RWP_Glass' }),
    orange: new THREE.MeshStandardMaterial({ color: '#f28a1e', roughness: 0.6, name: 'RWP_GateOrange' }),
    steel: new THREE.MeshStandardMaterial({ color: '#dfe4e8', roughness: 0.35, metalness: 0.6, name: 'RWP_Steel' }),
    paint: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, metalness: 0.1, name: 'RWP_Painted' }),
    plastic: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.0, side: THREE.DoubleSide, name: 'RWP_Fiberglass' }),
    red: new THREE.MeshStandardMaterial({ color: '#d9302b', roughness: 0.45, metalness: 0.3, name: 'RWP_CoasterRed' }),
    concrete: new THREE.MeshStandardMaterial({ color: '#d6d2c8', roughness: 0.9, name: 'RWP_Concrete2' }),
    cable: new THREE.LineBasicMaterial({ color: '#333333', name: 'RWP_Cable' }),
  };
}

const at = (field, [x, z], lift = 0) => new THREE.Vector3(x, baseHeight(field, x, z) + lift, z);
function mesh(geo, mat, name, cast = true) { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = cast; m.receiveShadow = true; return m; }

/** Mái lá vòm dạng củ hành thấp (ảnh: nhà mái lá tròn) */
function thatchDome(r, h, M) {
  const g = new THREE.Group(); const wallH = Math.max(2.6, h * 0.22);
  const prof = []; for (let i = 0; i <= 14; i++) { const t = i / 14; const rr = r * 1.08 * Math.pow(Math.cos(t * Math.PI / 2), 0.75) * (1 + 0.06 * Math.sin(t * Math.PI)); prof.push(new THREE.Vector2(Math.max(0.05, rr), wallH + (h - wallH) * Math.pow(t, 0.9))); }
  const roofG = new THREE.LatheGeometry(prof, 36); const uv = roofG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * r * 0.9, uv.getY(i) * (h - wallH) / 1.4);
  g.add(mesh(roofG, M.thatch, 'roof'));
  const wall = new THREE.CylinderGeometry(r * 0.82, r * 0.82, wallH, 32, 1, true); wall.translate(0, wallH / 2, 0); g.add(mesh(wall, M.windowWarm, 'glazing'));
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.2, wallH, 8).translate(0, wallH / 2, 0), M.wood, 14);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; posts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(Math.cos(a) * r * 0.86, 0, Math.sin(a) * r * 0.86)); } g.add(posts);
  const fin = new THREE.ConeGeometry(0.4, 1.6, 8); fin.translate(0, h + 0.7, 0); g.add(mesh(fin, M.wood, 'finial'));
  return g;
}

/** Mái hông (hip roof) phủ lá */
function hipRoofGeometry(w, d, h, overhang = 1.2) {
  const W = w / 2 + overhang, D = d / 2 + overhang, r = Math.max(0, (w - d) / 2);
  const v = [[-W, 0, -D], [W, 0, -D], [W, 0, D], [-W, 0, D], [-r, h, 0], [r, h, 0]];
  const faces = [[0, 1, 5, 4], [2, 3, 4, 5], [1, 2, 5], [3, 0, 4]];
  const pos = [], uv = [];
  for (const f of faces) {
    const tri = f.length === 4 ? [[f[0], f[1], f[2]], [f[0], f[2], f[3]]] : [f];
    for (const t of tri) for (const k of t) { pos.push(...v[k]); uv.push((v[k][0] + v[k][2]) / 3, -v[k][1] / 1.2 + (Math.abs(v[k][2]) + Math.abs(v[k][0])) * 0.0); }
  }
  // uv theo hướng dốc
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const p = g.attributes.position; const uvs = [];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); uvs.push((x + z * 0.3) / 3, (Math.max(Math.abs(x) - r, 0) + Math.abs(z)) / 1.6 + y * 0.2); }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.computeVertexNormals(); return g;
}
function thatchHall(w, d, h, M) {
  const g = new THREE.Group(); const wallH = 4;
  const body = new THREE.BoxGeometry(w * 0.9, wallH, d * 0.9); body.translate(0, wallH / 2, 0); g.add(mesh(body, M.windowWarm, 'glazing'));
  const deck = new THREE.BoxGeometry(w + 3, 0.5, d + 3); deck.translate(0, 0.25, 0); g.add(mesh(deck, M.wood, 'deck'));
  const roof = hipRoofGeometry(w, d, h - wallH, 1.6); roof.translate(0, wallH, 0); g.add(mesh(roof, M.thatch, 'roof'));
  return g;
}
/** Khu dịch vụ trung tâm: 1 mái lớn + 2 cánh (bố cục theo cụm mái trên bản đồ, kích thước MÔ PHỎNG) */
function serviceHub(fp, h, M) {
  const g = new THREE.Group(); const [W, D] = fp;
  const a = thatchHall(W * 0.62, D * 0.62, h, M); g.add(a);
  const b = thatchHall(W * 0.34, D * 0.4, h * 0.75, M); b.position.set(-W * 0.38, 0, D * 0.25); b.rotation.y = 0.2; g.add(b);
  const c = thatchHall(W * 0.3, D * 0.36, h * 0.7, M); c.position.set(W * 0.4, 0, -D * 0.2); c.rotation.y = -0.15; g.add(c);
  return g;
}
function smallBuilding(M, { w = 6, d = 4, wallH = 3, color } = {}) {
  const g = new THREE.Group(); const body = new THREE.BoxGeometry(w, wallH, d); body.translate(0, wallH / 2, 0);
  g.add(mesh(body, color ? new THREE.MeshStandardMaterial({ color, roughness: 0.7 }) : M.wall, 'body'));
  const roof = hipRoofGeometry(w, d, 2.2, 0.8); roof.translate(0, wallH, 0); g.add(mesh(roof, M.thatch, 'roof')); return g;
}
function thatchUmbrellaHut(M, r = 3, h = 4) {
  const g = new THREE.Group(); const post = new THREE.CylinderGeometry(0.15, 0.18, h, 8); post.translate(0, h / 2, 0); g.add(mesh(post, M.wood, 'post'));
  const cone = new THREE.ConeGeometry(r, h * 0.45, 16, 1, true); cone.translate(0, h + h * 0.1, 0); g.add(mesh(cone, M.thatch, 'roof'));
  const table = new THREE.CylinderGeometry(1, 1, 0.1, 16); table.translate(0, 0.8, 0); g.add(mesh(table, M.wood, 'table')); return g;
}
function tentRestaurant(h, M) {
  const g = new THREE.Group();
  const box = new THREE.BoxGeometry(34, 5, 18); box.translate(0, 2.5, 0); g.add(mesh(box, M.glass, 'glassHall'));
  const plinth = new THREE.BoxGeometry(38, 0.6, 22); plinth.translate(0, 0.3, 0); g.add(mesh(plinth, M.concrete, 'plinth'));
  [[-13, 0, 1], [-5, -2, 1.25], [4, 1, 1.1], [12, -1, 0.95], [-1, 6, 0.8]].forEach(([x, z, s], i) => {
    const c = new THREE.ConeGeometry(6.5 * s, h * s * 0.75, 6, 1, true); c.translate(0, 5 + h * s * 0.375, 0); const m = mesh(c, M.fabric, 'tentSpire' + i); m.position.set(x, 0, z); m.rotation.y = i; g.add(m);
  });
  return g;
}
function gate(M) {
  const g = new THREE.Group();
  for (const x of [-7, 7]) { const p = new THREE.BoxGeometry(2.6, 8.5, 2.6); p.translate(x, 4.25, 0); g.add(mesh(p, M.orange, 'pylon')); }
  const beam = new THREE.BoxGeometry(17, 1.8, 3.2); beam.translate(0, 9.1, 0); g.add(mesh(beam, M.orange, 'beam'));
  const roof = hipRoofGeometry(17, 3.2, 2.2, 1); roof.translate(0, 10, 0); g.add(mesh(roof, M.thatch, 'roof'));
  return g;
}

/** Ống trượt dạng xoắn */
function helixTube(from, height, turns, radius, color, M, tubeR = 0.6) {
  const pts = []; const n = 80;
  for (let i = 0; i <= n; i++) { const t = i / n; const a = t * turns * Math.PI * 2; pts.push(new THREE.Vector3(from.x + Math.cos(a) * radius * (0.4 + 0.6 * t), from.y + height * (1 - t), from.z + Math.sin(a) * radius * (0.4 + 0.6 * t))); }
  const mat = M.plastic.clone(); mat.color.set(color); mat.name = 'RWP_Slide_' + color;
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, tubeR, 12, false), mat, 'slideTube');
}
function towerFrame(w, h, M, levels = 3) {
  const g = new THREE.Group(); const post = new THREE.CylinderGeometry(0.2, 0.2, h, 8); post.translate(0, h / 2, 0);
  const posts = new THREE.InstancedMesh(post, M.steel, 4); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], i) => posts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(a * w / 2, 0, b * w / 2))); posts.castShadow = true; g.add(posts);
  for (let l = 1; l <= levels; l++) { const p = new THREE.BoxGeometry(w + 0.6, 0.25, w + 0.6); p.translate(0, (h * l) / levels, 0); g.add(mesh(p, M.wood, 'platform' + l)); }
  const roof = new THREE.ConeGeometry(w * 0.85, 2.4, 4); roof.rotateY(Math.PI / 4); roof.translate(0, h + 1.2, 0); const rm = mesh(roof, M.paint.clone(), 'towerRoof'); rm.material.color.set('#1d8fe0'); g.add(rm);
  return g;
}
function stripeTex(c1, c2) { const cv = document.createElement('canvas'); cv.width = 8; cv.height = 64; const g = cv.getContext('2d'); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c1 : c2; g.fillRect(0, i * 8, 8, 8); } const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; return t; }

function slideTornado(f, field, layout, M) {
  const g = new THREE.Group(); const H = f.towerHeightM.value; g.add(towerFrame(5, H, M, 3));
  const c = centroid(layout.pools.P01.polygon); const dir = new THREE.Vector2(c[0] - f.position[0], c[1] - f.position[1]).normalize();
  const cols = ['#f6c21c', '#2fb565', '#e63b2e', '#1d8fe0'];
  cols.forEach((col, i) => { const a = (i / cols.length) * Math.PI * 2; g.add(helixTube(new THREE.Vector3(Math.cos(a) * 3.2, 0.6, Math.sin(a) * 3.2), H - 1.5 - i * 1.5, 1.4 + i * 0.25, 5 + i * 1.6, col, M)); });
  // phễu Tornado (biểu trưng; hình dạng chính xác cần bản vẽ nhà cung cấp)
  const funnel = new THREE.ConeGeometry(7.5, 11, 32, 1, true); funnel.rotateZ(Math.PI / 2 - 0.35); const fm = M.plastic.clone(); fm.color.set('#f27a1d');
  const fu = mesh(funnel, fm, 'tornadoFunnel'); fu.position.set(dir.x * 13, 6.2, dir.y * 13); fu.rotation.y = -Math.atan2(dir.y, dir.x); g.add(fu);
  return g;
}
function slideStormy(f, M) {
  const g = new THREE.Group(); const H = f.towerHeightM.value;
  const striped = new THREE.MeshStandardMaterial({ map: stripeTex('#e63b2e', '#ffffff'), roughness: 0.4, name: 'RWP_StripeRedWhite' });
  const blue = new THREE.MeshStandardMaterial({ map: stripeTex('#1d8fe0', '#ffffff'), roughness: 0.4, name: 'RWP_StripeBlueWhite' });
  [[-30, 0, blue], [-12, 2, striped], [-2, -1, striped], [14, 1, blue], [28, 0, striped]].forEach(([x, z, mat], i) => {
    const h = H * (0.75 + 0.25 * ((i * 7) % 3) / 2);
    const t = new THREE.CylinderGeometry(2.1, 2.3, h, 20); t.translate(0, h / 2, 0); const tm = mesh(t, mat, 'stormyTower' + i); tm.position.set(x, 0, z - 6); g.add(tm);
    const capG = new THREE.ConeGeometry(2.6, 2.2, 20); capG.translate(0, h + 1.1, 0); const cm = mesh(capG, M.paint, 'cap' + i); cm.position.copy(tm.position); g.add(cm);
    // máng trượt dốc xuống vịnh
    const len = Math.hypot(h, 16); const slide = new THREE.CylinderGeometry(0.9, 0.9, len, 12, 1, true, 0, Math.PI); const sm = M.plastic.clone(); sm.color.set(BRIGHT[i % 6]);
    const s = mesh(slide, sm, 'stormySlide' + i); s.rotation.x = Math.atan2(16, h); s.position.set(x, h / 2, z - 6 + 8); g.add(s);
  });
  return g;
}
function playStructure(M, size = 12, h = 6, rnd = rng(9)) {
  const g = new THREE.Group(); const post = new THREE.CylinderGeometry(0.18, 0.18, h, 8).translate(0, h / 2, 0); const n = 9;
  const im = new THREE.InstancedMesh(post, M.paint, n); const col = new THREE.Color();
  for (let i = 0; i < n; i++) { const x = ((i % 3) - 1) * size / 2.4, z = (Math.floor(i / 3) - 1) * size / 2.4; im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, z)); im.setColorAt(i, col.set(BRIGHT[i % 6])); }
  im.castShadow = true; g.add(im);
  for (const [y, s] of [[h * 0.45, 0.85], [h * 0.8, 0.6]]) { const p = new THREE.BoxGeometry(size * s, 0.3, size * s); p.translate(0, y, 0); const m = mesh(p, M.paint.clone(), 'deck'); m.material.color.set('#1d8fe0'); g.add(m); }
  const bucket = new THREE.CylinderGeometry(1.4, 1.0, 1.6, 16, 1, true); bucket.translate(0, h + 1.2, 0); const bm = mesh(bucket, M.plastic.clone(), 'tippingBucket'); bm.material.color.set('#f6c21c'); g.add(bm);
  for (let i = 0; i < 3; i++) { const sl = new THREE.CylinderGeometry(0.7, 0.7, 7, 10, 1, true, 0, Math.PI); const m = mesh(sl, M.plastic.clone(), 'miniSlide'); m.material.color.set(BRIGHT[(i + 2) % 6]); m.rotation.x = 1.0; m.rotation.y = i * 2.1; m.position.set(Math.sin(i * 2.1) * size * 0.55, h * 0.3, Math.cos(i * 2.1) * size * 0.55); g.add(m); }
  void rnd; return g;
}
function kayakGeometry() { const g = new THREE.SphereGeometry(1, 12, 6); g.scale(0.35, 0.18, 2.1); return g; }
function kayakDock(f, field, M) {
  const g = new THREE.Group(); const [x, z] = f.position;
  // hướng ra nước = gradient trường khoảng cách Laguna
  const e = 2; const gx = field.lagoon(x + e, z) - field.lagoon(x - e, z), gz = field.lagoon(x, z + e) - field.lagoon(x, z - e); const a = Math.atan2(gx, gz);
  const pier = new THREE.BoxGeometry(3.2, 0.35, 18); pier.translate(0, 0.6, 9); const pm = mesh(pier, M.wood, 'pier'); pm.rotation.y = a; g.add(pm);
  const kg = kayakGeometry(); const im = new THREE.InstancedMesh(kg, M.plastic, 14); const col = new THREE.Color(); const m = new THREE.Matrix4(); const q = new THREE.Quaternion();
  for (let i = 0; i < 14; i++) {
    let p; if (i < 8) { p = new THREE.Vector3(-5 + (i % 4) * 1.2, 0.9 + Math.floor(i / 4) * 0.7, -2); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0); }
    else { const k = i - 8; p = new THREE.Vector3(Math.sin(a) * (10 + k * 4) + Math.cos(a) * (k % 2 ? 4 : -4), -baseHeight(field, x, z) + 0.05, Math.cos(a) * (10 + k * 4) - Math.sin(a) * (k % 2 ? 4 : -4)); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a + k); }
    m.compose(p, q, new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, m); im.setColorAt(i, col.set(BRIGHT[i % 8]));
  }
  im.name = 'kayaks'; g.add(im); return g;
}
function magicBike(f, M) {
  const g = new THREE.Group(); const H = f.railHeightM.value; const pts = [];
  for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * 17, H + Math.sin(a * 2) * 0.8, Math.sin(a) * 8)); }
  const curve = new THREE.CatmullRomCurve3(pts, true); const rail = mesh(new THREE.TubeGeometry(curve, 160, 0.25, 8, true), M.paint.clone(), 'skyRail'); rail.material.color.set('#8b4fd8'); g.add(rail);
  const post = new THREE.CylinderGeometry(0.22, 0.28, H, 8).translate(0, H / 2, 0); const posts = new THREE.InstancedMesh(post, M.steel, 12);
  for (let i = 0; i < 12; i++) { const p = curve.getPointAt(i / 12); posts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, 0, p.z)); } g.add(posts);
  const pods = new THREE.InstancedMesh(new THREE.SphereGeometry(0.7, 10, 8), M.plastic, 4); const col = new THREE.Color();
  for (let i = 0; i < 4; i++) pods.setColorAt(i, col.set(BRIGHT[i])); g.add(pods);
  g.userData.animate = (t) => { for (let i = 0; i < 4; i++) { const p = curve.getPointAt(((t * 0.02) + i / 4) % 1); pods.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y - 1.0, p.z)); } pods.instanceMatrix.needsUpdate = true; };
  return g;
}
function zipline(f, M) {
  const g = new THREE.Group(); const H = f.towerHeightM.value;
  const tA = towerFrame(3.5, H, M, 2); g.add(tA); const tB = towerFrame(2.5, 4, M, 1); tB.position.set(-62, 0, 18); g.add(tB);
  const cg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, H, 0), new THREE.Vector3(-31, H * 0.45, 9), new THREE.Vector3(-62, 4.5, 18)]);
  const cable = new THREE.Line(cg, M.cable); cable.name = 'zipCable'; g.add(cable);
  // xích đu khung chữ A
  const sw = new THREE.Group(); sw.position.set(-14, 0, -12);
  for (const x of [-5, 5]) for (const s of [-1, 1]) { const leg = new THREE.CylinderGeometry(0.15, 0.15, 5.6, 8); leg.translate(0, 2.8, 0); const m = mesh(leg, M.steel, 'swingLeg'); m.position.set(x, 0, s * 1.0); m.rotation.x = s * 0.25; sw.add(m); }
  const top = new THREE.CylinderGeometry(0.15, 0.15, 10.4, 8); top.rotateZ(Math.PI / 2); top.translate(0, 5.4, 0); sw.add(mesh(top, M.steel, 'swingBeam'));
  for (let i = 0; i < 4; i++) { const seat = new THREE.BoxGeometry(0.8, 0.1, 0.4); seat.translate(-3.6 + i * 2.4, 1.0, 0); sw.add(mesh(seat, M.paint, 'seat')); }
  g.add(sw); return g;
}
function coaster(f, field, M) {
  const g = new THREE.Group(); const Hm = f.maxHeightM.value; const pts = [];
  for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; pts.push(new THREE.Vector3(Math.sin(a) * 34, 2.2 + (Hm - 2.2) * (0.5 + 0.5 * Math.sin(a * 2 + 0.6)) * (0.6 + 0.4 * Math.cos(a)), Math.sin(a) * Math.cos(a) * 34)); }
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const frames = curve.computeFrenetFrames(400, true);
  for (const off of [-0.55, 0.55]) {
    const rp = []; for (let i = 0; i < 400; i++) { const p = curve.getPointAt(i / 400); rp.push(p.clone().addScaledVector(frames.binormals[i], off * 0 + 0).addScaledVector(new THREE.Vector3(-frames.tangents[i].z, 0, frames.tangents[i].x).normalize(), off)); }
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rp, true), 400, 0.1, 6, true), M.red, 'rail'));
  }
  const spine = mesh(new THREE.TubeGeometry(curve, 300, 0.22, 8, true), M.red, 'spine'); g.add(spine);
  const sup = new THREE.CylinderGeometry(0.18, 0.24, 1, 8).translate(0, 0.5, 0); const N = 36; const supports = new THREE.InstancedMesh(sup, M.red, N);
  for (let i = 0; i < N; i++) { const p = curve.getPointAt(i / N); supports.setMatrixAt(i, new THREE.Matrix4().makeScale(1, Math.max(0.1, p.y - 0.2), 1).setPosition(p.x, 0, p.z)); } supports.castShadow = true; g.add(supports);
  const car = new THREE.BoxGeometry(1.5, 0.9, 2.2); car.translate(0, 0.6, 0); const cars = new THREE.InstancedMesh(car, M.plastic, 4); const col = new THREE.Color();
  for (let i = 0; i < 4; i++) cars.setColorAt(i, col.set(['#f6c21c', '#1d8fe0', '#2fb565', '#e63b2e'][i])); g.add(cars);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  g.userData.animate = (t) => { const u0 = (t * 0.045) % 1; for (let i = 0; i < 4; i++) { const u = (u0 + i * 0.012) % 1; const p = curve.getPointAt(u), tg = curve.getTangentAt(u); q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tg); m4.compose(p, q, new THREE.Vector3(1, 1, 1)); cars.setMatrixAt(i, m4); } cars.instanceMatrix.needsUpdate = true; void up; };
  void field; return g;
}
function balloonTower(f, M) {
  const g = new THREE.Group(); const H = f.heightM.value;
  const mast = new THREE.CylinderGeometry(0.6, 0.9, H, 16); mast.translate(0, H / 2, 0); const mm = mesh(mast, M.paint.clone(), 'mast'); mm.material.color.set('#f6c21c'); g.add(mm);
  const hub = new THREE.Group(); hub.position.y = H; g.add(hub);
  const topCap = new THREE.ConeGeometry(2.2, 2.4, 16); topCap.translate(0, 1.2, 0); const tc = mesh(topCap, M.paint.clone(), 'cap'); tc.material.color.set('#e63b2e'); hub.add(tc);
  const balloon = new THREE.SphereGeometry(1.6, 16, 12); balloon.scale(1, 1.2, 1); const basket = new THREE.CylinderGeometry(0.7, 0.6, 0.9, 10); basket.translate(0, -2.4, 0);
  const balloons = new THREE.InstancedMesh(balloon, M.plastic, 8), baskets = new THREE.InstancedMesh(basket, M.wood, 8); const col = new THREE.Color();
  for (let i = 0; i < 8; i++) balloons.setColorAt(i, col.set(BRIGHT[i])); g.add(balloons, baskets);
  const arm = new THREE.CylinderGeometry(0.1, 0.1, 5.5, 6); arm.rotateZ(Math.PI / 2); arm.translate(2.75, 0, 0); const arms = new THREE.InstancedMesh(arm, M.steel, 8); hub.add(arms);
  for (let i = 0; i < 8; i++) arms.setMatrixAt(i, new THREE.Matrix4().makeRotationY((i / 8) * Math.PI * 2));
  const m4 = new THREE.Matrix4();
  g.userData.animate = (t) => { hub.rotation.y = t * 0.35; const lift = (Math.sin(t * 0.25) * 0.5 + 0.5) * (H - 6); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + t * 0.35; m4.makeTranslation(Math.cos(a) * 5.6, 4 + lift, -Math.sin(a) * 5.6); balloons.setMatrixAt(i, m4); baskets.setMatrixAt(i, m4); } balloons.instanceMatrix.needsUpdate = baskets.instanceMatrix.needsUpdate = true; };
  g.userData.animate(0); return g;
}
function tentPavilion(M) {
  const g = new THREE.Group(); [[0, 0, '#ff5fa2'], [8, 3, '#8b4fd8'], [-7, 4, '#16c1c8']].forEach(([x, z, c], i) => {
    const t = new THREE.ConeGeometry(4.5, 4, 4, 1, true); t.rotateY(Math.PI / 4); t.translate(0, 5, 0); const m = mesh(t, M.fabric.clone(), 'tent' + i); m.material.color.set(c); m.position.set(x, 0, z); g.add(m);
    const b = new THREE.BoxGeometry(5.5, 3, 5.5); b.translate(0, 1.5, 0); const bm = mesh(b, M.wall, 'booth' + i); bm.position.set(x, 0, z); g.add(bm);
  }); return g;
}
function splashPad(M, r = 9, color = '#1d8fe0') {
  const g = new THREE.Group(); const pad = new THREE.CylinderGeometry(r, r, 0.12, 40); pad.translate(0, 0.06, 0); const pm = mesh(pad, M.paint.clone(), 'pad', false); pm.material.color.set('#7fd0e8'); g.add(pm);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const arch = new THREE.TorusGeometry(2.2, 0.15, 8, 20, Math.PI); const m = mesh(arch, M.paint.clone(), 'sprayArch'); m.material.color.set(i % 2 ? color : '#f6c21c'); m.position.set(Math.cos(a) * r * 0.55, 0, Math.sin(a) * r * 0.55); m.rotation.y = a; g.add(m); }
  return g;
}

/** Dựng 1 tiện ích theo type; trả về Object3D (đã đặt vị trí) hoặc null */
export function buildFeatureObject(f, ctx) {
  const { field, layout, M } = ctx; if (!f.position && !['sandyPark'].includes(f.type)) return null;
  let o = null;
  switch (f.type) {
    case 'thatchDome': o = thatchDome(f.radiusM.value, f.heightM.value, M); break;
    case 'thatchHall': o = serviceHub(f.footprintM.value, f.heightM.value, M); break;
    case 'tentRestaurant': o = tentRestaurant(f.heightM.value, M); break;
    case 'serviceKiosk': o = f.serviceType === 'ticket' ? smallBuilding(M, { w: 5, d: 3.5, color: '#f7e6c4' }) : smallBuilding(M, { w: f.serviceType === 'medical' ? 8 : 7, d: 5, color: f.serviceType === 'medical' ? '#ffffff' : null }); break;
    case 'kiosk': o = thatchUmbrellaHut(M, 3.4, 3.4); break;
    case 'restHut': o = thatchUmbrellaHut(M, 3.0, 3.8); break;
    case 'gate': o = gate(M); break;
    case 'slideTornado': o = slideTornado(f, field, layout, M); break;
    case 'slideStormy': o = slideStormy(f, M); break;
    case 'waterPlayground': o = playStructure(M, 14, 7); break;
    case 'splashPlay': o = splashPad(M, 9); o.add(playStructure(M, 7, 4.5)); break;
    case 'kayakDock': o = kayakDock(f, field, M); break;
    case 'tentPavilion': o = tentPavilion(M); break;
    case 'magicBike': o = magicBike(f, M); break;
    case 'zipline': o = zipline(f, M); break;
    case 'coaster': o = coaster(f, field, M); break;
    case 'balloonTower': o = balloonTower(f, M); break;
    default: return null;
  }
  o.position.copy(at(field, f.position, f.type === 'kayakDock' ? 0 : 0.02));
  if (f.type === 'slideStormy') o.position.z -= 2;
  o.name = f.id; o.userData.featureId = f.id;
  o.traverse((c) => { if (c.isMesh) { c.castShadow = c.castShadow ?? true; c.receiveShadow = true; } });
  return o;
}

/** Ô che nắng, ghế nằm, chòi cứu hộ – phân bố MÔ PHỎNG quanh bể sóng & bãi Laguna (InstancedMesh, tải lười) */
export function buildBeachFurniture({ layout, field, M, exclusions = [] }) {
  const rnd = rng(77); const grp = new THREE.Group(); grp.name = 'BeachFurniture';
  const spots = [];
  const ok = (x, z) => field.park(x, z) > 3 && field.lagoon(x, z) < -3 && field.pool(x, z) < -2.5 && field.mountain(x, z) < -2 && !exclusions.some((e) => (x - e.x) ** 2 + (z - e.z) ** 2 < e.r * e.r);
  const ring = (poly, off, spacing) => { for (const s of sampleAlong(offsetPolygon(smoothClosed(poly, 4), off), spacing)) if (ok(s.x, s.z) && rnd() > 0.12) spots.push({ x: s.x, z: s.z, a: Math.atan2(s.tx, s.tz) }); };
  for (const p of Object.values(layout.pools)) ring(p.polygon, 7.5, 6.5);
  ring(layout.island.polygon, -4.5, 9); ring(layout.lagoonOuter.polygon, 4.5, 10);
  const umbGeo = new THREE.ConeGeometry(1.5, 0.7, 10, 1, true); umbGeo.translate(0, 2.5, 0);
  const poleGeo = new THREE.CylinderGeometry(0.04, 0.04, 2.6, 6); poleGeo.translate(0, 1.3, 0);
  const loungerGeo = new THREE.BoxGeometry(0.7, 0.35, 1.9); loungerGeo.translate(0, 0.3, 0);
  const umb = new THREE.InstancedMesh(umbGeo, M.fabric.clone(), spots.length); umb.material.emissiveIntensity = 0; umb.material.side = THREE.DoubleSide;
  const pole = new THREE.InstancedMesh(poleGeo, M.steel, spots.length); const lounger = new THREE.InstancedMesh(loungerGeo, M.paint, spots.length * 2);
  const col = new THREE.Color(); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const umbColors = ['#f27a1d', '#e63b2e', '#1d8fe0', '#ffffff', '#f6c21c', '#2fb565', '#16c1c8'];
  spots.forEach((s, i) => {
    const y = baseHeight(field, s.x, s.z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.a);
    m.compose(v.set(s.x, y, s.z), q, one); umb.setMatrixAt(i, m); pole.setMatrixAt(i, m); umb.setColorAt(i, col.set(umbColors[Math.floor(rnd() * umbColors.length)]));
    for (const k of [0, 1]) { const ox = (k ? 0.6 : -0.6); m.compose(v.set(s.x + Math.cos(s.a) * ox, y, s.z - Math.sin(s.a) * ox), q, one); lounger.setMatrixAt(i * 2 + k, m); }
  });
  umb.name = 'UMBRELLAS'; umb.userData.featureId = 'UMBRELLAS'; pole.name = 'UMBRELLA_poles'; lounger.name = 'LOUNGERS'; lounger.userData.featureId = 'LOUNGERS';
  [umb, pole, lounger].forEach((x) => { x.castShadow = true; grp.add(x); });
  // chòi cứu hộ: đầu bãi thoải mỗi bể + rải bờ Laguna
  const towers = [];
  for (const p of Object.values(layout.pools)) {
    let best = null; for (const [x, z] of p.polygon) { const d = Math.hypot(x - p.waveOrigin[0], z - p.waveOrigin[1]); if (!best || d > best.d) best = { x, z, d }; }
    const c = centroid(p.polygon); const dx = best.x - c[0], dz = best.z - c[1], L = Math.hypot(dx, dz);
    for (const s of [-1, 1]) { const x = best.x + (dx / L) * 4 + (-dz / L) * s * 12, z = best.z + (dz / L) * 4 + (dx / L) * s * 12; if (field.pool(x, z) < -1) towers.push([x, z]); }
  }
  for (const s of sampleAlong(offsetPolygon(smoothClosed(layout.island.polygon, 4), -3), 140)) if (ok(s.x, s.z)) towers.push([s.x, s.z]);
  const tg = new THREE.Group(); tg.name = 'LIFEGUARD_TOWERS'; tg.userData.featureId = 'LIFEGUARD_TOWERS';
  const leg = new THREE.BoxGeometry(0.12, 2.2, 0.12); leg.translate(0, 1.1, 0); const seat = new THREE.BoxGeometry(1.4, 0.9, 1.2); seat.translate(0, 2.6, 0); const roof = new THREE.ConeGeometry(1.2, 0.6, 4, 1, true); roof.rotateY(Math.PI / 4); roof.translate(0, 3.6, 0);
  const legs = new THREE.InstancedMesh(leg, M.paint, towers.length * 4), seats = new THREE.InstancedMesh(seat, M.red, towers.length), roofs = new THREE.InstancedMesh(roof, M.fabric, towers.length);
  towers.forEach(([x, z], i) => { const y = baseHeight(field, x, z); m.makeTranslation(x, y, z); seats.setMatrixAt(i, m); roofs.setMatrixAt(i, m); [[-0.6, -0.5], [0.6, -0.5], [0.6, 0.5], [-0.6, 0.5]].forEach(([a, b], k) => legs.setMatrixAt(i * 4 + k, new THREE.Matrix4().makeTranslation(x + a, y, z + b))); });
  tg.add(legs, seats, roofs); grp.add(tg);
  void POOL_LEVEL;
  return { group: grp, counts: { umbrellas: spots.length, loungers: spots.length * 2, lifeguardTowers: towers.length } };
}
