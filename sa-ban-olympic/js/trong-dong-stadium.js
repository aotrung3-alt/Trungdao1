/**
 * Sân vận động VinFast – Trống Đồng · khối kiến trúc 3D độc lập cho sa bàn Three.js
 *
 *   import { createTrongDongStadium } from './trong-dong-stadium.js';
 *   const stadium = createTrongDongStadium({ radius: 204, height: 80, scale: 1 });
 *   scene.add(stadium.group);
 *   // trong vòng lặp animate:  stadium.update(clock.getDelta());
 *   // UI:  stadium.setRoofOpen(0..1) · stadium.setNightMode(true|false) · stadium.setCutaway(true|false)
 *
 * Quy ước: 1 unit = 1 m (khi scale = 1), tâm công trình tại (0,0,0), mặt đáy y = 0.
 * Trục dọc sân bóng nằm theo trục X cục bộ: xoay group.rotation.y để định hướng trên sa bàn.
 * Toàn bộ vật liệu là CanvasTexture vẽ thủ tục, không dùng ảnh ngoài.
 */
import * as THREE from 'three';

// ---------- kích thước gốc (m) ----------
const R = 204;            // bán kính ngoài vỏ (đường kính 408 m)
const H = 80;             // cao độ mép trong vành mái
const R_IN = 86;          // bán kính lỗ mở mái trung tâm
const Y_IN = H;           // cao độ vành mái ở mép trong
const Y_OUT = H - 2;      // cao độ vành mái ở mép ngoài
const Y_SHELL = H - 2.5;  // đỉnh vỏ trống
const SLOPE = (Y_IN - Y_OUT) / (R - R_IN);
const ringY = r => Y_IN - SLOPE * (r - R_IN);
const SHELL_GAP = 1.2;    // khoảng cách vỏ ngoài – vỏ trong
const COL_R = 180, COL_H = 72, COL_W = 10, COL_D = 13;
const PETALS = 14;        // 14 cánh = 14 tia ngôi sao mặt trống
const BOWL_A = 68, BOWL_B = 50, BOWL_N = 3, BOWL_RO = 168; // lòng chảo khán đài
const PITCH_Y = 0.3;

const C = {
  bronze: '#C8943A', groove: '#6E4B16', light: '#E6BA60', drum: '#D4A346',
  membrane: '#E8EEF2', steel: '#3B424A', concrete: '#B5BAC0', bearing: '#1F2429',
  steps: '#7C828A', red: '#B71C1C', gold: '#D4A017', navy: '#1A2B4C', glass: '#142D42',
  grassA: '#2E7D32', grassB: '#3A913F', amber: '#FFB300', amberDeep: '#FF6F00',
};

// ---------- tiện ích canvas ----------
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function texture(c, { srgb = true, repeat = [1, 1] } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); t.anisotropy = 8;
  return t;
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Chim Lạc cách điệu: mỏ dài, mào lông, cánh và đuôi xòe – vẽ tại gốc tọa độ, bay sang trái
function lacBird(g, lw) {
  g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.ellipse(0, 0, 30, 9, -0.08, 0, Math.PI * 2); g.fill(); g.stroke();
  g.beginPath(); g.arc(-37, -4, 6.5, 0, Math.PI * 2); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-42, -6); g.lineTo(-96, 3); g.lineTo(-42, -1); g.closePath(); g.fill(); g.stroke();
  for (const [x, y] of [[-6, -34], [4, -31], [12, -26]]) { g.beginPath(); g.moveTo(-34, -9); g.quadraticCurveTo(-24, -26, x, y); g.stroke(); }
  for (const [x, y] of [[34, -44], [46, -38], [56, -31], [62, -23]]) { g.beginPath(); g.moveTo(-6, -6); g.quadraticCurveTo(18, -24, x, y); g.stroke(); }
  for (const [x, y] of [[74, -9], [80, 1], [74, 11]]) { g.beginPath(); g.moveTo(26, 1); g.quadraticCurveTo(50, 0, x, y); g.stroke(); }
}

// ---------- texture mặt dựng vàng đồng (màu / bump / phát sáng) ----------
function facadeTextures() {
  const W = 2048, Hh = 1024;
  const out = {};
  for (const mode of ['col', 'bump', 'emi']) {
    const [c, g] = canvas(W, Hh);
    const P = {
      col: { base: C.bronze, dark: C.groove, hi: C.light, glowA: C.groove, glowB: C.groove },
      bump: { base: '#808080', dark: '#1c1c1c', hi: '#e8e8e8', glowA: '#1c1c1c', glowB: '#1c1c1c' },
      emi: { base: '#000000', dark: '#000000', hi: '#000000', glowA: C.amber, glowB: C.amberDeep },
    }[mode];
    g.fillStyle = P.base; g.fillRect(0, 0, W, Hh);
    if (mode === 'col') { // biến thiên patina nhẹ
      const r = rng(7);
      for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < .5 ? '255,220,150' : '90,60,20'},${0.03 + r() * 0.05})`; g.fillRect(r() * W, r() * Hh, 2 + r() * 30, 1 + r() * 6); }
    }
    const hline = (y, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); };
    // dải đỉnh
    hline(14, P.hi, 6); hline(30, P.glowA, 4);
    // răng cưa Đông Sơn (trên)
    const saw = (y0, y1, n, up) => {
      g.fillStyle = P.dark; g.strokeStyle = P.glowA; g.lineWidth = 3; g.beginPath();
      for (let i = 0; i < n; i++) { const x = i * W / n, w = W / n; g.moveTo(x, up ? y1 : y0); g.lineTo(x + w / 2, up ? y0 : y1); g.lineTo(x + w, up ? y1 : y0); }
      g.fill(); g.stroke();
    };
    saw(42, 104, 64, true);
    hline(114, P.hi, 4); hline(124, P.glowA, 3);
    // dải chim Lạc
    g.fillStyle = P.dark; g.strokeStyle = P.glowB;
    for (let i = 0; i < 8; i++) { g.save(); g.translate(128 + i * W / 8, 190); g.scale(1.25, 1.25); lacBird(g, 3); g.restore(); }
    hline(252, P.glowA, 3); hline(262, P.hi, 4);
    // vòng tròn tiếp tuyến
    const n = 26, cy = 312, rr = 26;
    g.strokeStyle = P.glowA; g.lineWidth = 4;
    for (let i = 0; i < n; i++) {
      const cx = (i + .5) * W / n;
      g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.stroke();
      g.fillStyle = P.dark; g.beginPath(); g.arc(cx, cy, 8, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(cx + rr * .7, cy - rr * .7); g.lineTo(cx + W / n - rr * .7, cy + rr * .7); g.stroke();
    }
    hline(362, P.hi, 4); hline(374, P.glowA, 3);
    // lam đứng
    for (let x = 0; x < W; x += 32) {
      g.fillStyle = P.dark; g.fillRect(x, 384, 7, 492);
      g.fillStyle = P.hi; g.fillRect(x + 8, 384, 2, 492);
      if (x % 128 === 0) { g.fillStyle = P.glowB; g.fillRect(x + 2, 384, 3, 492); }
    }
    hline(884, P.glowA, 3); hline(894, P.hi, 4);
    saw(902, 962, 64, false);
    // chân đế
    g.fillStyle = mode === 'emi' ? '#000' : (mode === 'bump' ? '#404040' : '#5a3e12'); g.fillRect(0, 970, W, 54);
    hline(970, P.hi, 3);
    out[mode] = texture(c, { srgb: mode !== 'bump', repeat: [6, 1] });
  }
  return out;
}

// ---------- texture mặt trống trên vành mái (nhìn từ trên, phủ [-R, R]) ----------
function drumTextures() {
  const N = 2048, k = N / (2 * R), cx = N / 2;
  const out = {};
  for (const mode of ['col', 'bump', 'emi']) {
    const [c, g] = canvas(N, N);
    const P = {
      col: { base: C.drum, dark: C.groove, hi: C.light, glow: C.groove },
      bump: { base: '#808080', dark: '#1c1c1c', hi: '#e8e8e8', glow: '#1c1c1c' },
      emi: { base: '#000000', dark: '#000000', hi: '#000000', glow: C.amberDeep },
    }[mode];
    g.fillStyle = P.base; g.fillRect(0, 0, N, N);
    g.translate(cx, cx);
    const circ = (r, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r * k, 0, Math.PI * 2); g.stroke(); };
    // vành mặt trời quanh lỗ mở + 14 tia
    g.fillStyle = P.hi; g.beginPath(); g.arc(0, 0, 98 * k, 0, Math.PI * 2); g.arc(0, 0, R_IN * k, 0, Math.PI * 2, true); g.fill();
    circ(98, P.glow, 3);
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2, da = Math.PI / 14 * 0.55;
      g.fillStyle = P.hi; g.strokeStyle = P.glow; g.lineWidth = 3;
      g.beginPath(); g.moveTo(Math.cos(a - da) * 98 * k, Math.sin(a - da) * 98 * k); g.lineTo(Math.cos(a) * 128 * k, Math.sin(a) * 128 * k);
      g.lineTo(Math.cos(a + da) * 98 * k, Math.sin(a + da) * 98 * k); g.closePath(); g.fill(); g.stroke();
      // họa tiết lông công giữa các tia
      const b = a + Math.PI / 14; g.strokeStyle = P.dark; g.lineWidth = 2;
      for (let j = 0; j < 4; j++) { const r0 = (102 + j * 6) * k; g.beginPath(); g.moveTo(Math.cos(b - .04) * r0, Math.sin(b - .04) * r0); g.lineTo(Math.cos(b) * (r0 + 4 * k), Math.sin(b) * (r0 + 4 * k)); g.lineTo(Math.cos(b + .04) * r0, Math.sin(b + .04) * r0); g.stroke(); }
    }
    circ(130, P.glow, 3); circ(132, P.hi, 2);
    // dải thang (vạch hướng tâm)
    g.strokeStyle = P.dark; g.lineWidth = 2;
    for (let i = 0; i < 360; i++) { const a = i / 360 * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * 134 * k, Math.sin(a) * 134 * k); g.lineTo(Math.cos(a) * 143 * k, Math.sin(a) * 143 * k); g.stroke(); }
    circ(145, P.glow, 3);
    // đàn chim Lạc bay vòng quanh
    g.fillStyle = P.dark;
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2; g.save(); g.rotate(a); g.translate(0, 157 * k); g.scale(.95, .95); g.strokeStyle = P.glow; lacBird(g, 2.5); g.restore();
    }
    circ(170, P.glow, 3); circ(172, P.hi, 2);
    // vòng tròn tiếp tuyến
    const n = 96; g.strokeStyle = P.glow; g.lineWidth = 2.5;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, x = Math.cos(a) * 180 * k, y = Math.sin(a) * 180 * k;
      g.beginPath(); g.arc(x, y, 4.2 * k, 0, Math.PI * 2); g.stroke();
      g.fillStyle = P.dark; g.beginPath(); g.arc(x, y, 1.3 * k, 0, Math.PI * 2); g.fill();
    }
    circ(187, P.hi, 2);
    // răng cưa vành ngoài
    g.fillStyle = P.dark; g.beginPath();
    for (let i = 0; i < 160; i++) { const a0 = i / 160 * Math.PI * 2, a1 = (i + 1) / 160 * Math.PI * 2, am = (a0 + a1) / 2; g.moveTo(Math.cos(a0) * 190 * k, Math.sin(a0) * 190 * k); g.lineTo(Math.cos(am) * 198 * k, Math.sin(am) * 198 * k); g.lineTo(Math.cos(a1) * 190 * k, Math.sin(a1) * 190 * k); }
    g.fill();
    circ(200, P.glow, 3);
    out[mode] = texture(c, { srgb: mode !== 'bump' });
    out[mode].wrapS = out[mode].wrapT = THREE.ClampToEdgeWrapping;
  }
  return out;
}

function concreteTextures() {
  const [c, g] = canvas(512, 512), [b, gb] = canvas(512, 512);
  g.fillStyle = C.concrete; g.fillRect(0, 0, 512, 512); gb.fillStyle = '#808080'; gb.fillRect(0, 0, 512, 512);
  const r = rng(11);
  for (let i = 0; i < 9000; i++) { const v = r(), x = r() * 512, y = r() * 512, s = 1 + r() * 3; g.fillStyle = `rgba(${v < .5 ? '60,64,70' : '235,238,242'},${0.05 + r() * 0.12})`; g.fillRect(x, y, s, s); gb.fillStyle = `rgba(${v < .5 ? '0,0,0' : '255,255,255'},.25)`; gb.fillRect(x, y, s, s); }
  for (const ctx of [g, gb]) { ctx.strokeStyle = ctx === g ? 'rgba(70,75,80,.5)' : '#303030'; ctx.lineWidth = 2; for (let y = 0; y <= 512; y += 128) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(256, 0); ctx.lineTo(256, 512); ctx.stroke();
    ctx.fillStyle = ctx === g ? 'rgba(60,62,66,.6)' : '#202020'; for (let y = 32; y < 512; y += 64) for (let x = 32; x < 512; x += 64) { ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); } }
  return { col: texture(c), bump: texture(b, { srgb: false }) };
}

// bậc khán đài + ghế: 1 ô = 1 khối giữa 2 lối đi (~14 m) × 4 hàng ghế
function seatTexture(seatCol) {
  const [c, g] = canvas(512, 128);
  g.fillStyle = C.steps; g.fillRect(0, 0, 512, 128);
  const r = rng(seatCol.length * 31 + seatCol.charCodeAt(1));
  const base = new THREE.Color(seatCol);
  for (let row = 0; row < 4; row++) {
    const y = row * 32;
    g.fillStyle = '#5f656c'; g.fillRect(0, y, 512, 6);          // cổ bậc
    for (let x = 44; x < 512; x += 18) {
      const col = base.clone().offsetHSL(0, 0, (r() - .5) * .06);
      g.fillStyle = '#' + col.getHexString(); g.fillRect(x, y + 9, 14, 17);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x, y + 9, 14, 3);
    }
  }
  g.fillStyle = '#8d939a'; g.fillRect(0, 0, 40, 128);                // lối đi bậc thang
  g.fillStyle = '#6a7077'; for (let y = 0; y < 128; y += 16) g.fillRect(0, y, 40, 3);
  return texture(c);
}

function floorsTexture() { // tường hậu khán đài: 9 tầng sàn
  const [c, g] = canvas(256, 512);
  g.fillStyle = '#9aa0a7'; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 9; i++) { const y = i * 512 / 9; g.fillStyle = '#6d737a'; g.fillRect(0, y, 256, 6); g.fillStyle = '#2a3440'; for (let x = 8; x < 256; x += 32) g.fillRect(x, y + 14, 22, 512 / 9 - 26); }
  return texture(c);
}

function ledTexture() {
  const [c, g] = canvas(4096, 256);
  const grd = g.createLinearGradient(0, 0, 4096, 0);
  grd.addColorStop(0, '#0b1d3a'); grd.addColorStop(.5, '#14305e'); grd.addColorStop(1, '#0b1d3a');
  g.fillStyle = grd; g.fillRect(0, 0, 4096, 256);
  g.font = 'bold 150px sans-serif'; g.textBaseline = 'middle';
  const items = [['VIỆT NAM', '#ffd23f'], ['TRỐNG ĐỒNG', '#ffffff'], ['★', '#da251d'], ['OLYMPIC HÀ NỘI', '#7fd1ff'], ['★', '#da251d']];
  let x = 60; for (const [t, col] of items) { g.fillStyle = col; g.fillText(t, x, 132); x += g.measureText(t).width + 120; }
  g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 0; y < 256; y += 4) g.fillRect(0, y, 4096, 1);
  const t = texture(c, { repeat: [-3, 1] }); // nhìn từ bên trong → lật chiều u
  return t;
}

function pitchTexture() {
  // phủ vùng [-68,68] × [-50,50] m; sân 105 × 68 m
  const k = 15, W = 136 * k, Hh = 100 * k;
  const [c, g] = canvas(W, Hh);
  const X = x => (x + 68) * k, Y = y => (y + 50) * k;
  const stripes = 18;
  for (let i = 0; i < stripes; i++) { g.fillStyle = i % 2 ? C.grassA : C.grassB; g.fillRect(i * W / stripes, 0, W / stripes + 1, Hh); }
  const r = rng(5); for (let i = 0; i < 40000; i++) { g.fillStyle = `rgba(${r() < .5 ? '10,40,10' : '120,190,110'},.06)`; g.fillRect(r() * W, r() * Hh, 2, 2); }
  g.strokeStyle = '#FFFFFF'; g.lineWidth = 0.12 * k * 1.6; g.lineCap = 'butt';
  const L = 52.5, Wd = 34;
  g.strokeRect(X(-L), Y(-Wd), 105 * k, 68 * k);
  g.beginPath(); g.moveTo(X(0), Y(-Wd)); g.lineTo(X(0), Y(Wd)); g.stroke();
  g.beginPath(); g.arc(X(0), Y(0), 9.15 * k, 0, Math.PI * 2); g.stroke();
  const dot = (x, y) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(X(x), Y(y), 0.25 * k, 0, 7); g.fill(); };
  dot(0, 0);
  for (const s of [-1, 1]) {
    const gx = s * L;
    g.strokeRect(Math.min(X(gx), X(gx - s * 16.5)), Y(-20.16), 16.5 * k, 40.32 * k);
    g.strokeRect(Math.min(X(gx), X(gx - s * 5.5)), Y(-9.16), 5.5 * k, 18.32 * k);
    dot(gx - s * 11, 0);
    const a = Math.acos(5.5 / 9.15); // cung cấm địa
    g.beginPath(); if (s < 0) g.arc(X(gx - s * 11), Y(0), 9.15 * k, -a, a); else g.arc(X(gx - s * 11), Y(0), 9.15 * k, Math.PI - a, Math.PI + a); g.stroke();
    for (const t of [-1, 1]) { g.beginPath(); g.arc(X(gx), Y(t * Wd), 1 * k, 0, Math.PI * 2); g.stroke(); }
  }
  return texture(c);
}

// ---------- hình học ----------
function bowlPoint(th, f) {
  const c = Math.cos(th), s = Math.sin(th), e = 2 / BOWL_N;
  const ex = BOWL_A * Math.sign(c) * Math.pow(Math.abs(c), e), ez = BOWL_B * Math.sign(s) * Math.pow(Math.abs(s), e);
  return [ex + (BOWL_RO * c - ex) * f, ez + (BOWL_RO * s - ez) * f];
}

// quét một mặt cắt [f, y] quanh lòng chảo
function sweep(section, { segs = 192, uRep = 1, vLen = 10 } = {}) {
  const pos = [], uv = [], idx = [];
  const d = [0];
  for (let i = 1; i < section.length; i++) {
    const [x0, z0] = bowlPoint(Math.PI / 4, section[i - 1][0]), [x1, z1] = bowlPoint(Math.PI / 4, section[i][0]);
    d.push(d[i - 1] + Math.hypot(x1 - x0, z1 - z0, section[i][1] - section[i - 1][1]));
  }
  for (let j = 0; j <= segs; j++) {
    const th = j / segs * Math.PI * 2;
    for (let i = 0; i < section.length; i++) {
      const [x, z] = bowlPoint(th, section[i][0]);
      pos.push(x, section[i][1], z); uv.push(j / segs * uRep, d[i] / vLen);
    }
  }
  const n = section.length;
  for (let j = 0; j < segs; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = (j + 1) * n + i;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

function shadowAll(obj, cast = true, receive = true) { obj.traverse(o => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; } }); }

// ============================================================
export function createTrongDongStadium(options = {}) {
  const radius = options.radius ?? 204, height = options.height ?? 80, scale = options.scale ?? 1;
  const group = new THREE.Group(); group.name = 'SVD_TrongDong';
  const root = new THREE.Group(); root.scale.set(scale * radius / R, scale * height / H, scale * radius / R);
  group.add(root);
  const disposables = [];
  const keep = m => { disposables.push(m); return m; };

  // ----- vật liệu -----
  const fac = facadeTextures();
  const facadeMat = keep(new THREE.MeshStandardMaterial({
    color: 0xffffff, map: fac.col, bumpMap: fac.bump, bumpScale: 3, metalness: 0.82, roughness: 0.28,
    emissive: 0xffffff, emissiveMap: fac.emi, emissiveIntensity: 0, side: THREE.FrontSide,
  }));
  const shellInnerMat = keep(new THREE.MeshStandardMaterial({ color: '#8a6326', metalness: 0.7, roughness: 0.45, side: THREE.BackSide }));
  const lipMat = keep(new THREE.MeshStandardMaterial({ color: C.light, metalness: 0.85, roughness: 0.25 }));
  const drum = drumTextures();
  const drumMat = keep(new THREE.MeshStandardMaterial({
    color: 0xffffff, map: drum.col, bumpMap: drum.bump, bumpScale: 3, metalness: 0.80, roughness: 0.30,
    emissive: 0xffffff, emissiveMap: drum.emi, emissiveIntensity: 0, side: THREE.DoubleSide,
  }));
  const membraneMat = keep(new THREE.MeshStandardMaterial({
    color: C.membrane, metalness: 0.15, roughness: 0.35, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false,
  }));
  const steelMat = keep(new THREE.MeshStandardMaterial({ color: C.steel, metalness: 0.78, roughness: 0.38 }));
  const ct = concreteTextures(); ct.col.repeat.set(1, 6); ct.bump.repeat.set(1, 6);
  const concreteMat = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, map: ct.col, bumpMap: ct.bump, bumpScale: 1, metalness: 0.05, roughness: 0.85 }));
  const bearingMat = keep(new THREE.MeshStandardMaterial({ color: C.bearing, metalness: 0.85, roughness: 0.40 }));
  const stepMat = keep(new THREE.MeshStandardMaterial({ color: C.steps, roughness: 0.90, metalness: 0, side: THREE.DoubleSide }));
  const wallMat = keep(new THREE.MeshStandardMaterial({ map: floorsTexture(), roughness: 0.85, side: THREE.DoubleSide }));
  wallMat.map.repeat.set(60, 1);
  const glassMat = keep(new THREE.MeshStandardMaterial({ color: C.glass, metalness: 0.90, roughness: 0.08, side: THREE.DoubleSide, emissive: '#ffcf80', emissiveIntensity: 0 }));
  const seatMats = [C.red, C.gold, C.navy].map(col => keep(new THREE.MeshStandardMaterial({ map: seatTexture(col), roughness: 0.75, metalness: 0.02, side: THREE.DoubleSide })));
  const grassMat = keep(new THREE.MeshStandardMaterial({ map: pitchTexture(), roughness: 0.92, metalness: 0 }));
  const ledTex = ledTexture();
  const ledMat = keep(new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: ledTex, emissiveIntensity: 0.9, side: THREE.BackSide }));
  const whiteMat = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
  const haloMat = keep(new THREE.MeshBasicMaterial({ color: '#fff4d6', transparent: true, opacity: 0 }));

  // ----- 1. vỏ trống đồng (Lathe 96 phân đoạn, thắt eo, loe vành) -----
  const prof = [[0.955, 0], [0.945, 0.12], [0.930, 0.32], [0.925, 0.50], [0.935, 0.66], [0.958, 0.80], [0.985, 0.92], [1.0, 1.0]]
    .map(([r, y]) => new THREE.Vector2(r * R, y * Y_SHELL));
  const shell = new THREE.Mesh(new THREE.LatheGeometry(prof, 96), facadeMat);
  const shellIn = new THREE.Mesh(new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p.x - SHELL_GAP, p.y)), 96), shellInnerMat);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(R - 0.2, 1.1, 10, 192), lipMat);
  lip.rotation.x = Math.PI / 2; lip.position.y = Y_SHELL + 0.4;
  const shellGroup = new THREE.Group(); shellGroup.add(shell, shellIn, lip); root.add(shellGroup);

  // ----- 2. 8 siêu trụ bê tông 72 m + gối đỡ thép -----
  const colGroup = new THREE.Group();
  const colGeo = new THREE.BoxGeometry(COL_D, COL_H, COL_W), brgGeo = new THREE.BoxGeometry(COL_D + 2, 3, COL_W + 2);
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + i * Math.PI / 4;
    const col = new THREE.Mesh(colGeo, concreteMat); col.position.set(COL_R * Math.cos(a), COL_H / 2, COL_R * Math.sin(a)); col.rotation.y = -a;
    const brg = new THREE.Mesh(brgGeo, bearingMat); brg.position.set(COL_R * Math.cos(a), COL_H + 1.5, COL_R * Math.sin(a)); brg.rotation.y = -a;
    colGroup.add(col, brg);
  }
  root.add(colGroup);

  // ----- 3a. vành mái tĩnh – mặt trống -----
  const ringGeo = new THREE.RingGeometry(R_IN, R, 192, 12);
  ringGeo.rotateX(-Math.PI / 2);
  { const p = ringGeo.attributes.position; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)); p.setY(i, ringY(r)); } ringGeo.computeVertexNormals(); }
  const ring = new THREE.Mesh(ringGeo, drumMat); root.add(ring);

  // ----- 3b. giàn thép không gian dưới vành mái (InstancedMesh) -----
  const members = [];
  const NR = 56, NK = 8, r0 = R_IN + 1, r1 = R - 4;
  const top = r => ringY(r) - 0.45, depth = r => 7 - 4 * (r - r0) / (r1 - r0);
  const node = (j, kk, bottom) => { const a = j / NR * Math.PI * 2, r = r0 + (r1 - r0) * kk / NK, y = top(r) - (bottom ? depth(r) : 0); return new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a)); };
  for (let j = 0; j < NR; j++) for (let kk = 0; kk <= NK; kk++) {
    members.push([node(j, kk, 0), node(j, kk, 1), 0.25]);
    members.push([node(j, kk, 1), node(j + 1, kk, 1), 0.3]);
    if (kk % 2 === 0) members.push([node(j, kk, 0), node(j + 1, kk, 0), 0.3]);
    if (kk < NK) {
      members.push([node(j, kk, 0), node(j, kk + 1, 0), 0.45], [node(j, kk, 1), node(j, kk + 1, 1), 0.45], [node(j, kk, 0), node(j, kk + 1, 1), 0.25]);
      members.push([node(j, kk, 1), node(j + 1, kk + 1, 1), 0.2]);
    }
  }
  const trussGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
  const truss = new THREE.InstancedMesh(trussGeo, steelMat, members.length);
  { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3();
    members.forEach(([a, b, rr], i) => { const d = b.clone().sub(a), len = d.length(); q.setFromUnitVectors(up, d.normalize()); s.set(rr, len, rr); m.compose(a.clone().add(b).multiplyScalar(.5), q, s); truss.setMatrixAt(i, m); }); }
  root.add(truss);

  // ----- 3c. cánh mái đóng mở (14 cánh trượt hướng tâm trên vành mái) -----
  const petals = [];
  const petalGeo = (() => {
    const da = Math.PI * 2 / PETALS, segs = 12, rOut = R_IN + 4, pos = [0, ringY(0) + 0.6, 0], idx = [];
    for (let i = 0; i <= segs; i++) { const a = -da / 2 + da * i / segs; pos.push(rOut * Math.cos(a), ringY(rOut) + 0.6, rOut * Math.sin(a)); if (i) idx.push(0, i + 1, i); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  })();
  const petalEdge = new THREE.LineBasicMaterial({ color: C.steel });
  for (let i = 0; i < PETALS; i++) {
    const a = i / PETALS * Math.PI * 2;
    const p = new THREE.Group(); p.rotation.y = -a; // trục x cục bộ = hướng tâm
    const m = new THREE.Mesh(petalGeo, membraneMat); m.renderOrder = 2;
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(petalGeo), petalEdge);
    p.add(m, e); p.userData.slide = 0; petals.push(p); root.add(p);
  }

  // ----- 4. khán đài lòng chảo 3 tầng chính (9 tầng sàn) -----
  const stands = new THREE.Group();
  const perim = 2 * Math.PI * 120;
  const parts = [
    { sec: [[0, PITCH_Y], [0, 2.2]], mat: stepMat },                              // tường chắn đầu sân
    { sec: [[0, 2.2], [0.30, 18]], mat: seatMats[0], seats: true },               // tầng 1 – đỏ cờ
    { sec: [[0.30, 18], [0.335, 18]], mat: stepMat },                             // sàn hành lang
    { sec: [[0.335, 18], [0.335, 26]], mat: glassMat },                           // vách kính VIP/VVIP
    { sec: [[0.335, 26], [0.60, 40]], mat: seatMats[1], seats: true },            // tầng 2 – vàng đồng
    { sec: [[0.60, 40], [0.635, 40], [0.635, 44]], mat: stepMat },                // hành lang kỹ thuật
    { sec: [[0.635, 44], [1.0, 56]], mat: seatMats[2], seats: true },             // tầng 3 – xanh navy
    { sec: [[1.0, 56], [1.0, 0]], mat: wallMat },                                 // tường hậu 9 tầng
  ];
  for (const p of parts) {
    const geo = sweep(p.sec, p.seats ? { uRep: Math.round(perim / 14), vLen: 3.4 } : { uRep: 1, vLen: 56 });
    stands.add(new THREE.Mesh(geo, p.mat));
  }
  root.add(stands);

  // ----- 5. mặt sân + khung thành -----
  const fShape = new THREE.Shape();
  for (let j = 192; j >= 0; j--) { const [x, z] = bowlPoint(j / 192 * Math.PI * 2, 0); j < 192 ? fShape.lineTo(x, -z) : fShape.moveTo(x, -z); }
  const floorGeo = new THREE.ShapeGeometry(fShape, 4); floorGeo.rotateX(-Math.PI / 2);
  { const p = floorGeo.attributes.position, uv = []; for (let i = 0; i < p.count; i++) uv.push((p.getX(i) + 68) / 136, 1 - (p.getZ(i) + 50) / 100); floorGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
  const field = new THREE.Mesh(floorGeo, grassMat); field.position.y = PITCH_Y; root.add(field);
  const goals = new THREE.Group();
  const netMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 });
  for (const s of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(s * 52.5, PITCH_Y, 0);
    const post = new THREE.CylinderGeometry(0.06, 0.06, 2.44, 10);
    for (const z of [-3.66, 3.66]) { const m = new THREE.Mesh(post, whiteMat); m.position.set(0, 1.22, z); g.add(m); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 7.44, 10), whiteMat); bar.rotation.x = Math.PI / 2; bar.position.y = 2.44; g.add(bar);
    const net = []; const dx = s * 2; // lưới sâu 2 m
    for (let z = -3.66; z <= 3.661; z += 0.61) net.push(0, 2.44, z, dx, 2.0, z, dx, 2.0, z, dx, 0, z);
    for (let y = 0; y <= 2.0; y += 0.5) net.push(dx, y, -3.66, dx, y, 3.66);
    for (const z of [-3.66, 3.66]) for (let y = 0; y <= 2.0; y += 0.5) net.push(0, Math.min(2.44, y + 0.44 * y / 2), z, dx, y, z);
    const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(net, 3));
    g.add(new THREE.LineSegments(ng, netMat)); goals.add(g);
  }
  root.add(goals);

  // ----- 6. màn hình LED treo quanh vành trong -----
  const ledY0 = top(r0) - depth(r0) - 9.5;
  const led = new THREE.Mesh(new THREE.CylinderGeometry(R_IN + 3, R_IN + 3, 9, 192, 1, true), ledMat);
  led.position.y = ledY0 + 4.5;
  const ledBack = new THREE.Mesh(new THREE.CylinderGeometry(R_IN + 3.4, R_IN + 3.4, 9, 192, 1, true), steelMat);
  ledBack.position.y = led.position.y;
  root.add(led, ledBack);

  // ----- 7. đèn pha chiếu sân (ban đêm) -----
  const halo = new THREE.Mesh(new THREE.TorusGeometry(R_IN + 2, 0.7, 8, 192), haloMat);
  halo.rotation.x = Math.PI / 2; halo.position.y = ledY0 - 0.8; root.add(halo);
  const spots = [];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    const sp = new THREE.SpotLight('#fff2d8', 0, 260, 0.75, 0.6, 0);
    sp.position.set((R_IN + 2) * Math.cos(a), ledY0 - 1, (R_IN + 2) * Math.sin(a));
    sp.target.position.set(0, 0, 0); sp.castShadow = false;
    root.add(sp, sp.target); spots.push(sp);
  }

  // ----- đổ bóng -----
  shadowAll(root);
  for (const o of [led, ledBack, halo]) { o.castShadow = false; o.receiveShadow = false; }
  for (const p of petals) shadowAll(p, false, false);
  shellIn.castShadow = false;

  // ----- điều khiển -----
  let roofTarget = 0, roofT = 0, night = false;
  const applyRoof = t => {
    const s = t * (R_IN + 0.5); // trượt cánh ra hết mép trong vành mái
    for (const p of petals) { const a = -p.rotation.y; p.position.set(s * Math.cos(a), -SLOPE * s, s * Math.sin(a)); }
  };
  applyRoof(0);

  return {
    group,
    setRoofOpen(t, immediate = false) { roofTarget = THREE.MathUtils.clamp(t, 0, 1); if (immediate) { roofT = roofTarget; applyRoof(roofT); } },
    setNightMode(isNight) {
      night = !!isNight;
      facadeMat.emissiveIntensity = night ? 1.6 : 0;
      drumMat.emissiveIntensity = night ? 1.2 : 0;
      glassMat.emissiveIntensity = night ? 0.35 : 0;
      ledMat.emissiveIntensity = night ? 1.4 : 0.9;
      haloMat.opacity = night ? 1 : 0;
      for (const s of spots) s.intensity = night ? 3.2 : 0;
    },
    setCutaway(isCutaway) {
      for (const m of [facadeMat, shellInnerMat, lipMat]) { m.transparent = !!isCutaway; m.opacity = isCutaway ? 0.2 : 1; m.depthWrite = !isCutaway; m.needsUpdate = true; }
      shell.castShadow = !isCutaway; lip.castShadow = !isCutaway;
    },
    update(delta = 0.016) {
      if (Math.abs(roofT - roofTarget) > 1e-4) { roofT += (roofTarget - roofT) * Math.min(1, delta * 1.5); if (Math.abs(roofT - roofTarget) < 1e-3) roofT = roofTarget; applyRoof(roofT); }
      ledTex.offset.x = (ledTex.offset.x + delta * 0.01) % 1;
    },
    dispose() { group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const m of disposables) { for (const k of ['map', 'bumpMap', 'emissiveMap']) m[k]?.dispose(); m.dispose(); } },
    get roofOpen() { return roofT; },
    get nightMode() { return night; },
  };
}

/* ---- Ví dụ ghép vào sa bàn ----
import { createTrongDongStadium } from './js/trong-dong-stadium.js';
const stadium = createTrongDongStadium({ radius: 204, height: 80, scale: 1 });
stadium.group.position.set(x, 0, z);         // tọa độ SVĐ trên sa bàn
stadium.group.rotation.y = Math.PI / 2;      // trục dọc sân theo hướng Bắc – Nam
scene.add(stadium.group);
renderer.shadowMap.enabled = true;
// vật liệu kim loại PBR cần scene.environment (vd. PMREM + RoomEnvironment) để lên màu vàng đồng
const timer = new THREE.Timer();
renderer.setAnimationLoop(() => { timer.update(); stadium.update(timer.getDelta()); renderer.render(scene, camera); });
// stadium.setRoofOpen(1); stadium.setNightMode(true); stadium.setCutaway(true);
*/
