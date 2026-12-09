import * as THREE from 'three';
import { smoothOpen, sampleAlong, polylineLength } from '../geometry/polygon.js';
import { baseHeight } from './terrain.js';

// Hệ cầu: khung kim loại, lan can kính, tấm màu trang trí – kiểu dáng theo ảnh tham chiếu.
//  hoop       : cột màu đỏ/xanh/vàng + vòng tròn nghiêng có nan màu (ảnh hoàng hôn & flycam)
//  hoop-plaza : như hoop + quảng trường xoắn ốc đầu bờ (ảnh flycam cầu)
//  tunnel     : vòm ống liên tiếp, tấm kính màu mosaic (ảnh cầu vòm)
// Kích thước (rộng sàn, tĩnh không, chiều cao vòm…) đều MÔ PHỎNG – xem catalog.features[].deckWidthM.status
const PALETTE = ['#e63b2e', '#1d8fe0', '#f6c21c', '#2fb565', '#f27a1d', '#8b4fd8', '#16c1c8', '#ff5fa2'];

let _stripeTex = null;
function stripeTexture() {
  if (_stripeTex) return _stripeTex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#1f86d6'; g.fillRect(0, 0, 512, 64);
  const band = (color, y0, amp, ph) => { g.beginPath(); g.moveTo(0, 64); for (let x = 0; x <= 512; x += 8) g.lineTo(x, y0 + amp * Math.sin((x / 512) * Math.PI * 4 + ph)); g.lineTo(512, 64); g.closePath(); g.fillStyle = color; g.fill(); };
  band('#2fb565', 20, 6, 0); band('#f6c21c', 30, 6, 1); band('#e63b2e', 40, 5, 2); band('#1d8fe0', 52, 4, 3);
  _stripeTex = new THREE.CanvasTexture(c); _stripeTex.wrapS = THREE.RepeatWrapping; _stripeTex.colorSpace = THREE.SRGBColorSpace; return _stripeTex;
}

function makeMaterials(textures) {
  return {
    deck: new THREE.MeshStandardMaterial({ map: textures.variant('paving_albedo', 1, 1), color: '#e4e2dc', roughness: 0.8, name: 'RWP_BridgeDeck' }),
    fascia: new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.45, metalness: 0.2, name: 'RWP_BridgeFascia' }),
    steelWhite: new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.35, metalness: 0.55, name: 'RWP_SteelWhite' }),
    steelColor: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, metalness: 0.45, name: 'RWP_SteelPainted' }),
    glass: new THREE.MeshStandardMaterial({ color: '#cfe9f2', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, name: 'RWP_RailGlass' }),
    panel: new THREE.MeshStandardMaterial({ map: textures.get('bridge_panel'), roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.88, side: THREE.DoubleSide, emissive: '#000000', emissiveMap: textures.get('bridge_panel'), emissiveIntensity: 0, name: 'RWP_BridgeMosaic' }),
    pier: new THREE.MeshStandardMaterial({ color: '#d8dde0', roughness: 0.7, name: 'RWP_Concrete' }),
    plaza: new THREE.MeshStandardMaterial({ color: '#e8e4da', roughness: 0.85, name: 'RWP_Plaza' }),
  };
}

function frames(samples) { // pháp tuyến ngang tại mỗi mẫu
  return samples.map((s) => ({ ...s, nx: -s.tz, nz: s.tx }));
}

function deckGeometry(S, w, thick) {
  const pos = [], uv = [], idx = [], groups = [];
  const L = S.length; let acc = 0;
  const ring = (s, i) => { // 4 đỉnh mặt cắt: trái-trên, phải-trên, phải-dưới, trái-dưới
    const hl = w / 2; return [[s.x + s.nx * hl, s.y, s.z + s.nz * hl], [s.x - s.nx * hl, s.y, s.z - s.nz * hl], [s.x - s.nx * hl, s.y - thick, s.z - s.nz * hl], [s.x + s.nx * hl, s.y - thick, s.z + s.nz * hl]];
  };
  const faces = [[0, 1, 'top'], [3, 0, 'side'], [1, 2, 'side'], [2, 3, 'bottom']];
  const byGroup = { top: [], side: [], bottom: [] };
  for (const [a, b, gname] of faces) {
    acc = 0; const start = pos.length / 3;
    for (let i = 0; i < L; i++) {
      if (i) acc += Math.hypot(S[i].x - S[i - 1].x, S[i].z - S[i - 1].z);
      const r = ring(S[i], i); pos.push(...r[a], ...r[b]);
      uv.push(acc / (gname === 'side' ? 24 : 6), 0, acc / (gname === 'side' ? 24 : 6), 1);
    }
    for (let i = 0; i < L - 1; i++) { const p = start + i * 2; byGroup[gname].push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
  }
  let off = 0; for (const [gname, mi] of [['top', 0], ['side', 1], ['bottom', 2]]) { idx.push(...byGroup[gname]); groups.push([off, byGroup[gname].length, mi]); off += byGroup[gname].length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  groups.forEach(([s, c, m]) => g.addGroup(s, c, m)); g.computeVertexNormals(); return g;
}

function railGlassGeometry(S, w, h) {
  const pos = [], idx = [];
  for (const side of [1, -1]) {
    const start = pos.length / 3;
    S.forEach((s) => { const x = s.x + side * s.nx * (w / 2 - 0.05), z = s.z + side * s.nz * (w / 2 - 0.05); pos.push(x, s.y, z, x, s.y + h, z); });
    for (let i = 0; i < S.length - 1; i++) { const p = start + i * 2; idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function railTubeGeometry(S, w, h, side) {
  const pts = S.map((s) => new THREE.Vector3(s.x + side * s.nx * (w / 2 - 0.05), s.y + h, s.z + side * s.nz * (w / 2 - 0.05)));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(8, pts.length), 0.05, 6, false);
}

function tunnelSkin(S, w, i0, i1, rise) {
  const pos = [], uv = [], idx = []; const segA = 14; const R = w / 2 + 0.4; let acc = 0;
  for (let i = i0; i <= i1; i++) {
    const s = S[i]; if (i > i0) acc += Math.hypot(s.x - S[i - 1].x, s.z - S[i - 1].z);
    for (let a = 0; a <= segA; a++) {
      const th = Math.PI * a / segA; const cx = Math.cos(th) * R, cy = Math.sin(th) * rise;
      pos.push(s.x + s.nx * cx, s.y + cy + 1.0, s.z + s.nz * cx); uv.push(acc / 4.5, a / segA * 2.5);
    }
  }
  const n = i1 - i0;
  for (let i = 0; i < n; i++) for (let a = 0; a < segA; a++) { const p = i * (segA + 1) + a; idx.push(p, p + segA + 1, p + 1, p + 1, p + segA + 1, p + segA + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/**
 * @returns {{group:THREE.Group, heightAt:(x:number,z:number)=>number|null, materials:object}}
 */
export function buildBridges({ layout, field, features, textures }) {
  const mats = makeMaterials(textures); const root = new THREE.Group(); root.name = 'Bridges';
  const decks = [];
  // hình học dùng chung giữa các cầu
  const postGeo = new THREE.CylinderGeometry(0.16, 0.2, 1, 10); postGeo.translate(0, 0.5, 0);
  const ringGeo = new THREE.TorusGeometry(1, 0.06, 6, 48);
  const bladeGeo = new THREE.BoxGeometry(0.06, 1, 0.42); bladeGeo.translate(0, 0.5, 0);
  const strutGeo = new THREE.CylinderGeometry(0.07, 0.07, 1, 6); strutGeo.translate(0, 0.5, 0);
  const archGeo = new THREE.TorusGeometry(1, 0.12, 8, 28, Math.PI);
  const pierGeo = new THREE.CylinderGeometry(0.55, 0.65, 1, 14); pierGeo.translate(0, 0.5, 0);

  for (const f of features.filter((q) => q.type === 'bridge')) {
    const path = smoothOpen(f.path, 10); const w = f.deckWidthM.value; const clr = f.clearanceM.value;
    const L = polylineLength(path);
    let S = frames(sampleAlong(path, 1.0, false)); S.push({ ...S[S.length - 1], x: path[path.length - 1][0], z: path[path.length - 1][1] });
    const yA = baseHeight(field, S[0].x, S[0].z) + 0.15, yB = baseHeight(field, S[S.length - 1].x, S[S.length - 1].z) + 0.15;
    let acc = 0; S = S.map((s, i) => { if (i) acc += Math.hypot(s.x - S[i - 1].x, s.z - S[i - 1].z); const t = acc / L; const arch = Math.pow(Math.sin(Math.PI * Math.min(1, t)), 0.7); return { ...s, t, s: acc, y: yA + (yB - yA) * t + Math.max(0, clr + 0.5 - (yA + (yB - yA) * t)) * arch }; });
    decks.push({ S, w });

    const grp = new THREE.Group(); grp.name = f.id; grp.userData.featureId = f.id;
    const lod = new THREE.LOD(); lod.name = f.id + '_LOD'; grp.add(lod);
    const hi = new THREE.Group(), lo = new THREE.Group();
    const dg = deckGeometry(S, w, 0.55);
    const deckMats = [mats.deck, mats.fascia, mats.pier];
    const deck = new THREE.Mesh(dg, deckMats); deck.castShadow = deck.receiveShadow = true; deck.name = f.id + '_deck'; hi.add(deck);
    const deckLo = new THREE.Mesh(dg, deckMats); deckLo.name = f.id + '_deck_lo'; lo.add(deckLo);
    // trụ cầu
    const piers = S.filter((s, i) => i > 3 && i < S.length - 4 && i % 14 === 7 && field.lagoon(s.x, s.z) > 0);
    const pim = new THREE.InstancedMesh(pierGeo, mats.pier, piers.length * 2); const m = new THREE.Matrix4();
    piers.forEach((s, i) => { for (const sd of [-1, 1]) { const x = s.x + s.nx * sd * (w * 0.3), z = s.z + s.nz * sd * (w * 0.3); m.makeScale(1, s.y + 3, 1).setPosition(x, -3, z); pim.setMatrixAt(i * 2 + (sd > 0 ? 1 : 0), m); } });
    pim.name = f.id + '_piers'; hi.add(pim); lo.add(pim.clone());
    // lan can kính + tay vịn
    const glass = new THREE.Mesh(railGlassGeometry(S, w, 1.1), mats.glass); glass.renderOrder = 1; hi.add(glass);
    for (const side of [1, -1]) hi.add(new THREE.Mesh(railTubeGeometry(S, w, 1.12, side), mats.steelWhite));

    const col = new THREE.Color();
    if (f.style.startsWith('hoop')) {
      const st = S.filter((s, i) => i % 6 === 3 && i < S.length - 3);
      const posts = new THREE.InstancedMesh(postGeo, mats.steelColor, st.length * 2);
      const rings = new THREE.InstancedMesh(ringGeo, mats.steelWhite, st.length);
      const blades = new THREE.InstancedMesh(bladeGeo, mats.steelColor, st.length * 10);
      const struts = new THREE.InstancedMesh(strutGeo, mats.steelColor, st.length * 2);
      const q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), e = new THREE.Euler();
      st.forEach((s, i) => {
        const R = w / 2 + 1.3; const hpost = 5.2 + 1.6 * ((i % 3) / 2);
        const yaw = Math.atan2(s.tx, s.tz); const tilt = (i % 2 ? 1 : -1) * 0.95;
        for (const sd of [0, 1]) {
          const sign = sd ? 1 : -1; const x = s.x + s.nx * sign * (w / 2 + 0.15), z = s.z + s.nz * sign * (w / 2 + 0.15);
          m.compose(v.set(x, s.y - 0.4, z), q.identity(), sc.set(1, hpost + 0.4, 1)); posts.setMatrixAt(i * 2 + sd, m);
          posts.setColorAt(i * 2 + sd, col.set(PALETTE[(i * 2 + sd) % 4]));
          // thanh giằng xanh nghiêng
          const dir = new THREE.Vector3(-s.nx * sign * 1.2 + s.tx * 2.2, 3.2, -s.nz * sign * 1.2 + s.tz * 2.2); const len = dir.length(); dir.normalize();
          q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); m.compose(v.set(x, s.y + 1.2, z), q, sc.set(1, len, 1)); struts.setMatrixAt(i * 2 + sd, m); struts.setColorAt(i * 2 + sd, col.set('#1d8fe0'));
        }
        // vòng tròn nghiêng (bánh xe) phía trên sàn
        const cy = s.y + 4.2;
        e.set(0, yaw, 0, 'YXZ'); q.setFromEuler(e); const qt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tilt);
        const qRing = q.clone().multiply(qt);
        m.compose(v.set(s.x, cy, s.z), qRing, sc.set(R, R, R)); rings.setMatrixAt(i, m);
        for (let b = 0; b < 10; b++) {
          const qb = qRing.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (b / 10) * Math.PI * 2));
          m.compose(v.set(s.x, cy, s.z), qb, sc.set(1, R * 0.97, 1)); blades.setMatrixAt(i * 10 + b, m); blades.setColorAt(i * 10 + b, col.set(PALETTE[(b + i) % PALETTE.length]));
        }
      });
      for (const im of [posts, rings, blades, struts]) { im.castShadow = true; hi.add(im); if (im.instanceColor) im.instanceColor.needsUpdate = true; }
      // bản LOD xa: chỉ cột
      lo.add(posts.clone());
    } else {
      // tunnel: 2 đoạn vòm ống (theo ảnh: 2 cụm vòm, khoảng hở ở giữa)
      const n = S.length; const segs = [[Math.round(n * 0.06), Math.round(n * 0.44)], [Math.round(n * 0.56), Math.round(n * 0.94)]];
      const rise = 5.2;
      for (const [a, b] of segs) {
        const skin = new THREE.Mesh(tunnelSkin(S, w, a, b, rise), mats.panel); skin.name = f.id + '_mosaic'; skin.renderOrder = 1; hi.add(skin);
        lo.add(new THREE.Mesh(skin.geometry, mats.panel));
      }
      const archSt = S.filter((s, i) => segs.some(([a, b]) => i >= a && i <= b && (i - a) % 3 === 0));
      const arches = new THREE.InstancedMesh(archGeo, mats.steelColor, archSt.length); const q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
      archSt.forEach((s, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(s.tx, s.tz)); m.compose(v.set(s.x, s.y + 1.0, s.z), q, sc.set(w / 2 + 0.45, rise, 1)); arches.setMatrixAt(i, m); arches.setColorAt(i, col.set(PALETTE[i % 5])); });
      arches.instanceColor.needsUpdate = true; arches.castShadow = true; hi.add(arches);
    }
    if (f.style === 'hoop-plaza') {
      // quảng trường tròn xoắn ốc đầu bờ (ảnh flycam) – bán kính MÔ PHỎNG
      const end = field.lagoon(S[0].x, S[0].z) < field.lagoon(S[S.length - 1].x, S[S.length - 1].z) ? S[0] : S[S.length - 1];
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
      g.fillStyle = '#e8e4da'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#b9b2a2'; g.lineWidth = 6; g.beginPath();
      for (let t = 0; t < 6 * Math.PI; t += 0.05) { const r = 4 + t * 6.3; const X = 128 + r * Math.cos(t), Y = 128 + r * Math.sin(t); t ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke();
      ['#e63b2e', '#f6c21c', '#1d8fe0', '#2fb565'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(128, 128); g.arc(128, 128, 22, i * Math.PI / 2, (i + 1) * Math.PI / 2); g.fill(); });
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(9, 9.3, 0.5, 48), [new THREE.MeshStandardMaterial({ color: '#d9d5cb', roughness: 0.8 }), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }), mats.pier]);
      disc.position.set(end.x - end.tx * 6, baseHeight(field, end.x, end.z) + 0.1, end.z - end.tz * 6); disc.receiveShadow = true; disc.name = f.id + '_spiralPlaza';
      hi.add(disc);
    }
    lod.addLevel(hi, 0); lod.addLevel(lo, 650);
    grp.userData.lodRef = lod;
    root.add(grp);
  }
  const heightAt = (x, z) => {
    let best = null;
    for (const { S, w } of decks) for (const s of S) { const dx = x - s.x, dz = z - s.z; if (dx * dx + dz * dz < (w / 2) * (w / 2)) { if (best == null || s.y > best) best = s.y; } }
    return best;
  };
  return { group: root, heightAt, materials: mats };
}
