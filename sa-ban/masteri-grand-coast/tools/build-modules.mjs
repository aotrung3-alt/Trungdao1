// Sinh 4 mô-đun mặt ngoài Masteri Grand Coast -> GLB (mét, Y lên, mặt đứng hướng +Z).
// Chạy: node tools/build-modules.mjs
// Quy ước gốc: (0,0,0) = mép dưới-trái của mặt đứng, trên mặt phẳng chuẩn (mặt ngoài tường, z = 0).
// Phía trong nhà là -Z. Mọi kích thước gắn cờ est=true là ƯỚC LƯỢNG từ phối cảnh.
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Builder } from './geom.mjs';

// ---- polyfill FileReader cho GLTFExporter chạy trong Node
globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(b => { this.result = b; this.onloadend && this.onloadend(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then(b => { this.result = 'data:' + blob.type + ';base64,' + Buffer.from(b).toString('base64'); this.onloadend && this.onloadend(); }); }
};

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ===================== THAM SỐ =====================
// given = số liệu sa bàn cung cấp; est = ước lượng từ ảnh phối cảnh.
export const P = {
  H:      { v: 3.6,  src: 'given', note: 'Chiều cao tầng điển hình' },
  H1:     { v: 5.0,  src: 'given', note: 'Chiều cao tầng 1 (tầng đế)' },
  BAY:    { v: 7.2,  src: 'est',   note: 'Bề rộng một nhịp căn (giữa 2 lam champagne)' },
  NB:     { v: 3,    src: 'model', note: 'Số nhịp mỗi mô-đun thẳng' },
  NF:     { v: 3,    src: 'model', note: 'Số tầng mỗi mô-đun điển hình / góc cong (chu kỳ lặp của đèn ngang)' },
  SLAB:   { v: 0.30, src: 'est',   note: 'Bề cao gờ ngang (mép sàn)' },
  SLAB_P: { v: 0.08, src: 'est',   note: 'Gờ ngang nhô khỏi mặt tường' },
  WALL_T: { v: 0.20, src: 'est',   note: 'Bề dày lớp tường mặt ngoài' },
  FIN_W:  { v: 0.24, src: 'est',   note: 'Bề rộng lam đứng champagne' },
  LED_W:  { v: 0.12, src: 'model', note: 'Bề rộng dải LED (phóng đại so với thực tế ~5–7 cm để không mất nét khi zoom xa)' },
  FIN_D:  { v: 0.35, src: 'est',   note: 'Lam đứng nhô khỏi mặt tường' },
  WIN_X:  { v: [0.6, 2.4], src: 'est', note: 'Ô cửa sổ phòng ngủ trong nhịp (x từ trục nhịp)' },
  WIN_Y:  { v: [0.8, 3.15], src: 'est', note: 'Bệ / đầu cửa sổ (so với cao độ đáy tầng)' },
  LOG_X:  { v: [2.9, 6.6], src: 'est', note: 'Ô lô gia trong nhịp (x từ trục nhịp)' },
  LOG_D:  { v: 1.5,  src: 'est',   note: 'Chiều sâu lô gia (từ mặt tường vào mặt cửa)' },
  RAIL_H: { v: 1.1,  src: 'est',   note: 'Chiều cao lan can kính tính từ mặt sàn lô gia' },
  DOOR_H: { v: 2.6,  src: 'est',   note: 'Chiều cao cửa kính trượt lô gia (từ mặt sàn)' },
  R:      { v: 4.5,  src: 'est',   note: 'Bán kính góc kính cong (mặt kính ngoài)' },
  CORNER_PANELS: { v: 6, src: 'est', note: 'Số tấm kính cong mỗi tầng trên cung 90°' },
  PODIUM_INTERIOR_DEPTH: { v: 6.0, src: 'model', note: 'Chiều sâu nội thất shop/sảnh dựng sau kính tầng đế (để kính trong suốt có chiều sâu)' },
  STORE_SETBACK: { v: 0.6, src: 'est', note: 'Kính tầng đế lùi sau mặt cột' },
  COL:    { v: 0.8,  src: 'est',   note: 'Cột tầng đế (vuông)' },
  CANOPY: { v: { x: [7.6, 14.0], y: [4.0, 4.35], depth: 3.5 }, src: 'est', note: 'Mái sảnh: đặt ở nhịp giữa, nhô 3,5 m' },
  CROWN_A: { v: { x: [0, 14.4], top: 9.0 }, src: 'est', note: 'Đoạn mái cao (2 nhịp trái), đỉnh khung +9,0 m trên đáy mô-đun đỉnh' },
  CROWN_B: { v: { x: [14.4, 21.6], top: 5.4 }, src: 'est', note: 'Đoạn mái thấp (1 nhịp phải), đỉnh khung +5,4 m' },
  CROWN_C: { v: { top: 5.4 }, src: 'est', note: 'Đỉnh tòa cong (M4C): đỉnh khung +5,4 m, lấy bằng đoạn thấp B để dầm nối liền; phía sau cung gặp trụ trái đoạn cao A của M4 kế tiếp' },
  CROWN_DEPTH: { v: 4.0, src: 'est', note: 'Chiều sâu dải mái phủ sau mặt đứng (phần lõi mái do khối sa bàn đảm nhận)' },
  LOUVER: { v: { w: 0.10, d: 0.35, pitch: 0.4 }, src: 'est', note: 'Lam đứng đỉnh tòa' },
};
const v = k => P[k].v;
const H = v('H'), H1 = v('H1'), BAY = v('BAY'), NB = v('NB'), NF = v('NF');
const W = BAY * NB;
const SL = v('SLAB'), SLP = v('SLAB_P'), WT = v('WALL_T');
const FW = v('FIN_W'), FD = v('FIN_D'), LW = v('LED_W'), LH = LW / 2;

// ===================== VẬT LIỆU (dùng chung tên + thông số cho cả 4 file) =====================
function makeMaterials() {
  const M = {};
  const std = (key, name, o, ud = {}) => {
    const m = new THREE.MeshStandardMaterial({ name, ...o });
    m.userData = { mgc_material: key, ...ud };
    M[key] = m;
  };
  // Kính trong, KHÔNG low-e / không phản quang: điện môi (metalness 0) nên chỉ phản xạ Fresnel ~4% khi nhìn thẳng,
  // tăng dần ở góc nghiêng. Màu nền = lòng phòng tối nhìn qua kính trong, trung tính, hơi ánh xanh lá của cạnh kính.
  std('glass', 'MGC_Glass_Clear', { color: 0x30383a, metalness: 0.0, roughness: 0.02 }, { mgc_role: 'glass', glass_type: 'clear, non low-e' });
  // Cùng màu kính; ban đêm phát sáng ấm = căn hộ bật đèn. Một nửa số ô kính chia đều 3 nhóm A/B/C
  // (chọn cố định theo hạt giống). Sa bàn bật/tắt từng nhóm cho mỗi khối để tránh lặp mẫu khi xếp chồng.
  for (const g of ['A', 'B', 'C'])
    std('glassLit' + g, 'MGC_Glass_WindowLit_' + g, { color: 0x30383a, metalness: 0.0, roughness: 0.02, emissive: 0xffb877, emissiveIntensity: 0.5 },
      { mgc_role: 'window_light', window_light_group: g, emissive_day: 0.0, emissive_night: 0.5 });
  M.glassLit = M.glassLitA;
  std('glassStore', 'MGC_Glass_Storefront', { color: 0xdde6e2, metalness: 0.0, roughness: 0.02, transparent: true, opacity: 0.2 }, { mgc_role: 'storefront_glass' });
  // Nội thất tầng đế: tự phát sáng nhẹ để giả lập ánh sáng phản xạ trong shop (emissive không chiếu sáng mặt khác)
  std('interior', 'MGC_Interior_Warm', { color: 0xd8c9b2, metalness: 0.0, roughness: 0.85, emissive: 0xffd6a0, emissiveIntensity: 0.45 },
    { mgc_role: 'interior', emissive_day: 0.08, emissive_night: 0.45 });
  std('ilight', 'MGC_Interior_Light', { color: 0xfff3e0, emissive: 0xffe2b8, emissiveIntensity: 2.2, metalness: 0.0, roughness: 0.6 },
    { mgc_role: 'interior_light', emissive_day: 0.35, emissive_night: 2.2 });
  std('frame', 'MGC_Alu_Graphite', { color: 0x33363a, metalness: 0.6, roughness: 0.4 }, { mgc_role: 'frame' });
  std('wall', 'MGC_Wall_WarmGrey_Dark', { color: 0x57514b, metalness: 0.0, roughness: 0.82 }, { mgc_role: 'wall' });
  std('wallLight', 'MGC_Wall_WarmGrey_Light', { color: 0xc8c0b3, metalness: 0.0, roughness: 0.72 }, { mgc_role: 'slab_edge_soffit' });
  std('champ', 'MGC_Trim_Champagne_Matte', { color: 0xbba383, metalness: 0.7, roughness: 0.48 }, { mgc_role: 'trim' });
  std('rail', 'MGC_Railing_Glass', { color: 0xcfdcd8, metalness: 0.0, roughness: 0.02, transparent: true, opacity: 0.15, side: THREE.DoubleSide }, { mgc_role: 'railing_glass' });
  std('led', 'MGC_LED_Strip', { color: 0xf3ead9, emissive: 0xffdcae, emissiveIntensity: 3.0, metalness: 0.0, roughness: 0.5 },
    { mgc_role: 'led_strip', emissive_day: 0.0, emissive_night: 3.0, note: 'Mọi vật liệu có emissive_day/emissive_night: sa bàn đặt emissiveIntensity theo chế độ' });
  return M;
}

function joint(name, pos, rotYdeg, ud) {
  const o = new THREE.Object3D();
  o.name = name;
  o.position.set(...pos);
  o.rotation.y = THREE.MathUtils.degToRad(rotYdeg);
  o.userData = { mgc_joint: name, position_m: pos, rotY_deg: rotYdeg, ...ud };
  return o;
}

// Chọn ô kính sáng đèn ban đêm: băm cố định (cùng kết quả mỗi lần sinh)
function lit(...k) {
  let h = 2166136261;
  for (const c of k.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  const r = ((h >>> 0) % 1000) / 1000;
  return r < 0.5 ? 'ABC'[Math.floor(r * 6)] : null;
}
const glassOf = (...k) => { const g = lit(...k); return g ? 'glassLit' + g : 'glass'; };

// Lam đứng champagne + dải LED tại trục x = xc, cao [y0,y1]
function fin(B, xc, y0, y1) {
  B.inlay('champ', 'led', xc - FW / 2, xc + FW / 2, y0, y1, 0, FD, [{ x0: xc - LH, x1: xc + LH, y0, y1 }], 0.02, 0.006);
}

// ===================== M1: MẶT ĐỨNG THẲNG =====================
function buildM1(M) {
  const B = new Builder(), CAP = new Builder();
  const [wx0, wx1] = v('WIN_X'), [wy0, wy1] = v('WIN_Y');
  const [lx0, lx1] = v('LOG_X'), LD = v('LOG_D');
  const RH = v('RAIL_H'), DH = v('DOOR_H');
  const zBack = -LD;                     // mặt cửa lô gia
  const FR = 0.07;                       // bản khung nhôm
  for (let f = 0; f < NF; f++) {
    const y = f * H, yF = y + SL;       // yF = mặt sàn hoàn thiện (đỉnh gờ)
    // gờ ngang liên tục, có rãnh cho dải LED ngang so le (chu kỳ 3 tầng → xếp chồng liền nhịp)
    const holes = [];
    for (let b = 0; b < NB; b++) if ((f + b) % 3 === 0) holes.push({ x0: b * BAY + FW / 2, x1: b * BAY + lx0, y0: y + 0.09, y1: y + 0.09 + LW });
    B.inlay('wallLight', 'led', 0, W, y, yF, -WT, SLP, holes);
    for (let b = 0; b < NB; b++) {
      const x = b * BAY;
      // sàn lô gia (đồng thời là trần lô gia tầng dưới)
      // + đèn ốp trần cho lô gia tầng dưới (khoét rãnh dưới bản sàn, không mặt trùng)
      const lc = x + (lx0 + lx1) / 2, lz = (zBack - 0.2 - WT) / 2;
      B.inlayDown('wallLight', 'ilight', x + lx0, x + lx1, zBack - 0.2, -WT, y, SL,
        [{ x0: lc - 0.6, x1: lc + 0.6, y0: lz - 0.05, y1: lz + 0.05 }], 'py');
      // trụ tường tối
      B.box('wall', x, x + wx0, yF, y + H, -WT, 0);
      B.box('wall', x + wx1, x + lx0, yF, y + H, -WT, 0);
      B.box('wall', x + lx1, x + BAY, yF, y + H, -WT, 0);
      // tường dưới bệ và trên đầu cửa sổ
      B.box('wall', x + wx0, x + wx1, yF, y + wy0, -WT, 0);
      B.box('wall', x + wx0, x + wx1, y + wy1, y + H, -WT, 0);
      // --- cửa sổ lùi vào ô tường 0,08 m (thấy má tường), bậu nhôm nhô ra, khung bao, đố, kính
      const X0 = x + wx0, X1 = x + wx1, Y0 = y + wy0, Y1 = y + wy1, zf = -0.08;
      B.box('frame', X0, X0 + FR, Y0, Y1, zf - 0.11, zf);
      B.box('frame', X1 - FR, X1, Y0, Y1, zf - 0.11, zf);
      B.box('frame', X0 + FR, X1 - FR, Y0, Y0 + FR, zf - 0.11, zf);
      B.box('frame', X0 + FR, X1 - FR, Y1 - FR, Y1, zf - 0.11, zf);
      B.box('frame', (X0 + X1) / 2 - 0.03, (X0 + X1) / 2 + 0.03, Y0 + FR, Y1 - FR, zf - 0.095, zf - 0.015);
      B.box('frame', X0 + FR, (X0 + X1) / 2 - 0.03, Y1 - 0.62, Y1 - 0.56, zf - 0.095, zf - 0.015);
      B.box('frame', (X0 + X1) / 2 + 0.03, X1 - FR, Y1 - 0.62, Y1 - 0.56, zf - 0.095, zf - 0.015);
      B.box('frame', X0 - 0.03, X1 + 0.03, Y0 - 0.04, Y0 + 0.015, zf - 0.005, 0.05);   // bậu nhôm nhô ra
      B.box(glassOf('M1', f, b, 'w'), X0 + FR - 0.01, X1 - FR + 0.01, Y0 + FR - 0.01, Y1 - FR + 0.01, zf - 0.065, zf - 0.045);
      // --- lô gia: tường hai bên (sáng), tường trên cửa, cửa trượt 4 cánh
      const L0 = x + lx0, L1 = x + lx1;
      B.box('wall', L0, L0 + 0.15, yF, y + H, zBack, -WT, 'nx');
      B.box('wall', L1 - 0.15, L1, yF, y + H, zBack, -WT, 'px');
      B.box('wall', L0 + 0.15, L1 - 0.15, yF + DH, y + H, zBack - 0.2, zBack, 'nz');
      const D0 = L0 + 0.15, D1 = L1 - 0.15, DY0 = yF, DY1 = yF + DH, zd = zBack - 0.1;
      B.box('frame', D0, D1, DY1 - FR, DY1, zd, zd + 0.12);           // khung đầu
      B.box('frame', D0, D1, DY0, DY0 + 0.04, zd, zd + 0.12);         // ray dưới
      B.box('frame', D0, D0 + FR, DY0, DY1, zd, zd + 0.12);
      B.box('frame', D1 - FR, D1, DY0, DY1, zd, zd + 0.12);
      // 4 cánh trượt trên 2 ray lệch nhau; mỗi cánh có khung riêng, cánh kề nhau chồng 4 cm như cửa thật
      const nP = 4, pw = (D1 - D0 - 2 * FR) / nP, dGlass = glassOf('M1', f, b, 'd');
      for (let k = 0; k < nP; k++) {
        const a = D0 + FR + k * pw - (k > 0 ? 0.02 : 0.02), c = D0 + FR + (k + 1) * pw + (k < nP - 1 ? 0.02 : 0.02);
        const t0 = zd + (k === 1 || k === 2 ? 0.008 : 0.064), t1 = t0 + 0.045;      // ray trong / ray ngoài
        const ly0 = DY0 + 0.02, ly1 = DY1 - FR + 0.02, S = 0.055;
        B.box('frame', a, a + S, ly0, ly1, t0, t1);
        B.box('frame', c - S, c, ly0, ly1, t0, t1);
        B.box('frame', a + S, c - S, ly0, ly0 + 0.09, t0, t1);
        B.box('frame', a + S, c - S, ly1 - S, ly1, t0, t1);
        B.box(dGlass, a + S - 0.01, c - S + 0.01, ly0 + 0.08, ly1 - S + 0.01, t0 + 0.017, t0 + 0.029);
      }
      // lan can kính: 3 tấm, tay vịn nhôm, đế máng
      const RX0 = L0 + 0.15, RX1 = L1 - 0.15, rz = -0.06;
      B.box('frame', RX0, RX1, yF, yF + 0.1, rz - 0.05, rz + 0.05);           // máng đế
      B.box('frame', RX0, RX1, yF + RH - 0.05, yF + RH, rz - 0.035, rz + 0.035); // tay vịn
      const nR = 3, rw = (RX1 - RX0) / nR;
      for (let k = 0; k < nR; k++) {
        B.box('rail', RX0 + k * rw + 0.01, RX0 + (k + 1) * rw - 0.01, yF + 0.1, yF + RH - 0.05, rz - 0.01, rz + 0.01);
      }
    }
  }
  for (let b = 0; b < NB; b++) fin(B, b * BAY, 0, NF * H);
  fin(CAP, W, 0, NF * H);

  const root = new THREE.Group();
  root.name = 'MGC_M1_FacadeTypical';
  const main = B.toGroup(M, 'M1_Main', { led: { mgc_role: 'led_strip' } });
  const cap = CAP.toGroup(M, 'M1_CAP_RIGHT', { led: { mgc_role: 'led_strip' } });
  cap.userData = { mgc_optional: true, note: 'Lam + LED tại mép phải x=W. Ẩn khi mô-đun khác (M1 hoặc M2) nối vào JOIN_RIGHT.' };
  root.add(main, cap);
  root.add(joint('JOIN_BOTTOM', [0, 0, 0], 0, { mates: 'M3.JOIN_TOP | M1.JOIN_TOP' }));
  root.add(joint('JOIN_TOP', [0, NF * H, 0], 0, { mates: 'M1.JOIN_BOTTOM | M4.JOIN_BOTTOM' }));
  root.add(joint('JOIN_RIGHT', [W, 0, 0], 0, { mates: 'M1.JOIN_BOTTOM (cùng hướng) | M2.JOIN_START' }));
  return { root, tris: B.triCount() + CAP.triCount(), dims: { width: W, height: NF * H, depth_back: -(v('LOG_D') + 0.2), proj_front: FD + 0.006 } };
}

// ===================== M2: GÓC KÍNH CONG =====================
function buildM2(M) {
  const B = new Builder();
  const R = v('R'), NP = v('CORNER_PANELS');
  const cx = 0, cz = -R, A = Math.PI / 2;
  const SEG = 24;                         // phân đoạn hình khối cong (gờ, LED)
  const GSEG = 2;                          // mỗi tấm kính chia 2 mặt (pháp tuyến mượt)
  const ySp = 0.9;                         // đỉnh dải kính spandrel tối
  for (let f = 0; f < NF; f++) {
    const y = f * H, yF = y + SL;
    // gờ ngang + sàn hình quạt (kín khi nhìn từ trên)
    // (lõi + vỏ có rãnh LED: không có mặt nào nằm ngay sau dải đèn)
    const rO = R + SLP, rG = rO - 0.02;
    B.sector('wallLight', cx, cz, 0, rG, 0, A, y, yF, SEG, { caps: false, outer: false });
    B.sector('wallLight', cx, cz, rG, rO, 0, A, y, y + 0.09, SEG, { caps: false, inner: false, top: false });
    B.sector('wallLight', cx, cz, rG, rO, 0, A, y + 0.09 + LW, yF, SEG, { caps: false, inner: false, bottom: false });
    B.sector('led', cx, cz, rG, rO + 0.006, 0, A, y + 0.09, y + 0.09 + LW, SEG, { caps: false, inner: false });
    // dải spandrel (kính mờ tối) và kính nhìn
    B.sector('wall', cx, cz, R - 0.2, R - 0.06, 0, A, yF, y + ySp, SEG, { caps: false, inner: false, bottom: false });
    for (let k = 0; k < NP; k++)
      B.sector(glassOf('M2', f, k), cx, cz, R - 0.06, R - 0.04, A * k / NP, A * (k + 1) / NP, y + ySp, y + H, GSEG, { caps: false, inner: false, top: false, bottom: false });
    // đố ngang tại chân kính nhìn và đỉnh tầng
    B.sector('frame', cx, cz, R - 0.1, R + 0.0, 0, A, y + ySp - 0.04, y + ySp + 0.04, SEG, { caps: false, inner: false });
    // đố đứng theo từng tấm kính
    for (let k = 0; k <= NP; k++) {
      const t = A * k / NP;
      if (k === 0) continue;               // mép đầu do lam champagne che
      B.radialBox('frame', cx, cz, t, -0.035, 0.035, yF, y + H, R - 0.12, R + 0.02, 'nz');
    }
  }
  // lam đứng champagne + LED tại điểm bắt đầu (mô-đun sở hữu mép trái, như M1)
  fin(B, 0, 0, NF * H);

  const root = new THREE.Group();
  root.name = 'MGC_M2_CornerCurved';
  root.add(B.toGroup(M, 'M2_Main', { led: { mgc_role: 'led_strip' } }));
  const ex = cx + R, ez = cz;              // điểm cuối cung (R, 0, -R)
  root.add(joint('JOIN_START', [0, 0, 0], 0, { mates: 'M1.JOIN_RIGHT (ẩn M1_CAP_RIGHT)' }));
  root.add(joint('JOIN_END', [ex, 0, ez], 90, { mates: 'M1.JOIN_BOTTOM: đặt M1 tại điểm này, quay +90° quanh Y (mặt đứng hướng +X, chạy theo -Z)' }));
  root.add(joint('JOIN_TOP', [0, NF * H, 0], 0, { mates: 'M2.JOIN_BOTTOM | M4C.JOIN_BOTTOM' }));
  root.add(joint('JOIN_BOTTOM', [0, 0, 0], 0, { mates: 'M2.JOIN_TOP | M3C.JOIN_TOP' }));
  root.add(joint('ARC_CENTER', [cx, 0, cz], 0, { radius_m: R, sweep_deg: 90 }));
  return { root, tris: B.triCount(), dims: { radius: R, sweep_deg: 90, height: NF * H, end_point: [ex, 0, ez] } };
}

// ===================== M3: TẦNG ĐẾ =====================
function buildM3(M) {
  const B = new Builder(), CAP = new Builder();
  const SB = v('STORE_SETBACK'), C = v('COL');
  const zg = -SB;                          // mặt kính
  const yT = 3.2, yH = 4.2;                // đố ngang (ô kính trên), đáy dầm đầu
  const can = P.CANOPY.v;
  const column = (Bd, xc) => {
    Bd.box('wall', xc - C / 2, xc + C / 2, 0, H1, -C, 0);
    fin(Bd, xc, 0, H1);
  };
  for (let b = 0; b < NB; b++) {
    const x = b * BAY;
    column(B, x);
    const g0 = x + C / 2, g1 = x + BAY - C / 2;
    // bậc nền + bậu chân kính
    B.box('frame', g0, g1, 0, 0.15, zg - 0.1, zg + 0.1);
    // dầm đầu tối + diềm champagne
    // khung kính cao
    const isLobby = b === 1;
    const nPan = 4, pw = (g1 - g0) / nPan;
    for (let k = 0; k <= nPan; k++) {
      const xm = g0 + k * pw;
      B.box('frame', xm - 0.05, xm + 0.05, 0.15, yH, zg - 0.12, zg + 0.08);
    }
    B.box('frame', g0, g1, yT - 0.05, yT + 0.05, zg - 0.1, zg + 0.06);
    for (let k = 0; k < nPan; k++) {
      const a = g0 + k * pw + 0.05, c = g0 + (k + 1) * pw - 0.05;
      if (isLobby && (k === 1 || k === 2)) {
        // cửa sảnh: 2 cánh kính, khung dày hơn, cao 2,8 m
        B.box('glassStore', a, c, 0.15, 2.95, zg - 0.03, zg - 0.01);
        B.box('frame', a, c, 2.95, 3.03, zg - 0.08, zg + 0.04);
        B.box('frame', (a + c) / 2 - 0.03, (a + c) / 2 + 0.03, 0.15, 2.95, zg - 0.06, zg + 0.03);
        B.box('champ', (a + c) / 2 - 0.1, (a + c) / 2 - 0.06, 0.9, 2.0, zg + 0.03, zg + 0.08);
        B.box('champ', (a + c) / 2 + 0.06, (a + c) / 2 + 0.1, 0.9, 2.0, zg + 0.03, zg + 0.08);
        B.box('glassStore', a, c, 3.03, yT - 0.05, zg - 0.03, zg - 0.01);
      } else {
        B.box('glassStore', a, c, 0.15, yT - 0.05, zg - 0.03, zg - 0.01);
      }
      B.box('glassStore', a, c, yT + 0.05, yH, zg - 0.03, zg - 0.01);
    }
    // trần hiên (giữa mặt cột và kính) + dầm đầu
    B.box('wallLight', g0, g1, yH - 0.02, yH + 0.15, zg - 0.1, 0, 'nz,py');
    B.box('wall', g0, g1, yH + 0.15, H1, zg - 0.1, 0, 'nz');
    B.box('champ', g0, g1, H1 - 0.3, H1 - 0.05, 0, 0.06, 'nz');
    // sàn hiên
    B.box('wallLight', g0, g1, 0, 0.02, zg, 0, 'ny');
  }
  column(CAP, W);
  // --- nội thất shop/sảnh (nút tuỳ chọn M3_INTERIOR): sàn, tường hậu, vách chia theo nhịp, trần có dải đèn
  const IN = new Builder(), ID = P.PODIUM_INTERIOR_DEPTH.v;
  IN.box('interior', 0, W, 0, 0.02, -ID, zg - 0.1, 'ny');
  IN.box('interior', 0, W, 0, yH + 0.15, -ID - 0.2, -ID);
  for (let b = 1; b < NB; b++) IN.box('interior', b * BAY - 0.075, b * BAY + 0.075, 0.02, yH, -ID, -C);
  const strips = [];
  for (let b = 0; b < NB; b++) for (const zz of [-1.6, -3.3, -5.0]) strips.push({ x0: b * BAY + 0.9, x1: (b + 1) * BAY - 0.9, y0: zz - 0.06, y1: zz + 0.06 });
  IN.inlayDown('interior', 'ilight', 0, W, -ID, zg - 0.1, yH, 0.15, strips);
  // --- mái sảnh nhô ra (nhịp giữa)
  const [cx0, cx1] = can.x, [cy0, cy1] = can.y, cd = can.depth;
  B.box('frame', cx0, cx1, cy0 + 0.05, cy1, 0, cd - 0.15);           // thân mái
  B.box('wallLight', cx0 + 0.05, cx1 - 0.05, cy0, cy0 + 0.05, 0, cd - 0.15, 'py'); // trần mái
  B.inlay('champ', 'led', cx0 - 0.05, cx1 + 0.05, cy0 - 0.05, cy1 + 0.1, cd - 0.15, cd,
    [{ x0: cx0 + 0.1, x1: cx1 - 0.1, y0: cy0 + 0.08, y1: cy0 + 0.08 + LW }]);            // diềm trước + dải đèn viền
  B.box('champ', cx0 - 0.05, cx0 + 0.05, cy0 - 0.05, cy1 + 0.1, 0, cd - 0.15);    // diềm hông
  B.box('champ', cx1 - 0.05, cx1 + 0.05, cy0 - 0.05, cy1 + 0.1, 0, cd - 0.15);
  B.box('led', cx0 + 0.15, cx1 - 0.15, cy0 - 0.03, cy0, cd - 0.45, cd - 0.38, 'py');  // dải đèn hắt dưới trần mái
  // thanh treo xiên (2 thanh) neo vào dầm đầu
  for (const xx of [cx0 + 0.6, cx1 - 0.6]) {
    const len = Math.hypot(cd - 0.4, (H1 - 0.4) - cy1);
    const ang = Math.atan2((H1 - 0.4) - cy1, cd - 0.4);
    const m = new THREE.Matrix4().makeTranslation(xx, cy1, cd - 0.3).multiply(new THREE.Matrix4().makeRotationX(-ang));
    B.withMatrix(m, () => B.box('frame', -0.03, 0.03, -0.03, 0.03, -len, 0));
  }
  const root = new THREE.Group();
  root.name = 'MGC_M3_Podium';
  root.add(B.toGroup(M, 'M3_Main', { led: { mgc_role: 'led_strip' } }));
  const capG = CAP.toGroup(M, 'M3_CAP_RIGHT', { led: { mgc_role: 'led_strip' } });
  capG.userData = { mgc_optional: true, note: 'Cột + lam tại x=W. Ẩn khi nối tiếp mô-đun tầng đế khác.' };
  root.add(capG);
  const inG = IN.toGroup(M, 'M3_INTERIOR');
  inG.userData = { mgc_optional: true, note: `Nội thất sâu ${ID} m sau kính. Khối lõi sa bàn phải lùi sau z = -${ID + 0.2}, hoặc ẩn nút này.` };
  root.add(inG);
  root.add(joint('JOIN_BOTTOM', [0, 0, 0], 0, { mates: 'mặt đất sa bàn (cao độ ±0.00 tầng 1)' }));
  root.add(joint('JOIN_TOP', [0, H1, 0], 0, { mates: 'M1.JOIN_BOTTOM' }));
  root.add(joint('JOIN_RIGHT', [W, 0, 0], 0, { mates: 'M3.JOIN_BOTTOM | M3C.JOIN_START' }));
  return { root, tris: B.triCount() + CAP.triCount() + IN.triCount(), dims: { width: W, height: H1, canopy_projection: can.depth } };
}

// ===================== M4: ĐỈNH TÒA =====================
function buildM4(M) {
  const B = new Builder();
  const A = P.CROWN_A.v, Bs = P.CROWN_B.v, DP = v('CROWN_DEPTH');
  const L = P.LOUVER.v;
  const PW = 0.6, PD = 0.6;               // tiết diện khung champagne (rộng x nhô)
  const yG1 = SL, yG2 = H;                 // tầng kính sân thượng (sky level)
  // gờ mái tầng điển hình cuối + sàn
  B.box('wallLight', 0, W, 0, SL, -DP, SLP);
  // tường hai đầu + lưng (kín khối)
  const segs = [
    { x0: A.x[0], x1: A.x[1], top: A.top },
    { x0: Bs.x[0], x1: Bs.x[1], top: Bs.top },
  ];
  for (const s of segs) {
    const beamY0 = s.top - 0.6, roofY = beamY0 - 0.2;
    // tầng kính sân thượng lùi 0.3
    const zg = -0.3, nM = Math.round((s.x1 - s.x0) / 1.2);
    for (let k = 0; k < nM; k++) {
      const a = s.x0 + k * (s.x1 - s.x0) / nM, c = s.x0 + (k + 1) * (s.x1 - s.x0) / nM;
      B.box('glassLitA', a + 0.035, c - 0.035, yG1, yG2, zg - 0.03, zg - 0.01);
      B.box('frame', Math.max(a - 0.035, s.x0), a + 0.035, yG1, yG2, zg - 0.1, zg + 0.04);
    }
    B.box('frame', s.x1 - 0.035, s.x1, yG1, yG2, zg - 0.1, zg + 0.04);
    // dải ngang trên tầng kính
    B.box('wallLight', s.x0, s.x1, yG2, yG2 + 0.3, -DP + 0.2, SLP);   // sau lưng do tường hậu che
    // tường nền tối sau lam
    B.box('wall', s.x0, s.x1, yG2 + 0.3, roofY, -1.2, -1.0);
    // lam đứng champagne
    const lx0 = s.x0 + PW / 2 + 0.1, lx1 = s.x1 - PW / 2 - 0.1;
    const n = Math.floor((lx1 - lx0) / L.pitch);
    const off = ((lx1 - lx0) - n * L.pitch) / 2;
    for (let k = 0; k <= n; k++) {
      const xm = lx0 + off + k * L.pitch;
      B.box('champ', xm - L.w / 2, xm + L.w / 2, yG2 + 0.3, beamY0, -L.d, 0);
    }
    // mái phẳng (đóng kín khi nhìn từ trên) + tường hai đầu + lưng
    B.box('wall', s.x0, s.x1, roofY, beamY0, -DP, -1.0);
    B.box('wall', s.x0, s.x0 + 0.2, yG2 + 0.3, roofY, -DP, -1.0);
    B.box('wall', s.x1 - 0.2, s.x1, yG2 + 0.3, roofY, -DP, -1.0);
    B.box('wall', s.x0, s.x1, yG1, roofY, -DP, -DP + 0.2);
    B.box('wall', s.x0, s.x0 + 0.2, yG1, yG2, -DP, zg - 0.03);
    B.box('wall', s.x1 - 0.2, s.x1, yG1, yG2, -DP, zg - 0.03);
    // khung champagne: dầm đỉnh + 2 trụ (trụ trái của đoạn B dùng chung trụ phải của đoạn A)
    // khung ở hai đầu mô-đun nhô 2 cm ra ngoài để che mặt đầu gờ/tường (tránh mặt trùng ở đầu tòa)
    const e0 = s.x0 === 0 ? -0.02 : 0, e1 = s.x1 === W ? 0.02 : 0;
    B.inlay('champ', 'led', s.x0 + e0, s.x1 + e1, beamY0, s.top, -1.2, PD, [
      { x0: s.x0 + 0.05, x1: s.x1 - 0.05, y0: beamY0 + 0.06, y1: beamY0 + 0.06 + LW },
      { x0: s.x0 + 0.05, x1: s.x1 - 0.05, y0: s.top - 0.06 - LW, y1: s.top - 0.06 }]);
    B.box('wall', s.x0, s.x1, beamY0, beamY0 + 0.25, -DP, -1.2);   // mái sau dầm
    const posts = s === segs[0] ? [s.x0, s.x1 - PW] : [s.x1 - PW];
    // trụ khung, LED đứng chạy giữa mặt trụ
    for (const px of posts) {
      const xm = px + PW / 2;
      // trụ chia 2 phần: phần sau đứng trên gờ mái (đáy không trùng đáy gờ), phần trước chạm đáy mô-đun
      const q0 = px + (px === 0 ? -0.02 : 0), q1 = px + PW + (px + PW === W ? 0.02 : 0);
      B.box('champ', q0, q1, SL, beamY0, -1.0, SLP);
      B.inlay('champ', 'led', q0, q1, 0, beamY0, SLP, PD, [{ x0: xm - LH, x1: xm + LH, y0: 0, y1: beamY0 }]);
    }
  }
  // tường hông lộ ra giữa hai cao độ mái
  B.box('wall', A.x[1] - 0.2, A.x[1], Bs.top, A.top - 0.6, -DP, -1.0);
  const root = new THREE.Group();
  root.name = 'MGC_M4_Crown';
  root.add(B.toGroup(M, 'M4_Main', { led: { mgc_role: 'led_strip' } }));
  root.add(joint('JOIN_BOTTOM', [0, 0, 0], 0, { mates: 'M1.JOIN_TOP' }));
  root.add(joint('JOIN_RIGHT', [W, 0, 0], 0, { mates: 'M4C.JOIN_START' }));
  return { root, tris: B.triCount(), dims: { width: W, height_high: A.top, height_low: Bs.top, depth: DP, proj_front: PD + 0.006 } };
}

// ===================== XUẤT FILE =====================
async function exportGLB(root) {
  const scene = new THREE.Scene();
  scene.add(root);
  const ex = new GLTFExporter();
  const ab = await ex.parseAsync(scene, { binary: true, onlyVisible: false });
  return Buffer.from(ab);
}

// ===================== M3C: TẦNG ĐẾ CONG (dưới góc kính M2) =====================
// Cùng tâm cung, bán kính và điểm nối với M2: lắp tại M3.JOIN_RIGHT, đầu cuối nối M3 xoay +90°.
function buildM3C(M) {
  const B = new Builder();
  const R = v('R'), NP = v('CORNER_PANELS'), SB = v('STORE_SETBACK'), C = v('COL');
  const cx = 0, cz = -R, A = Math.PI / 2, SEG = 24, GS = NP * 2;
  const Rg = R - SB;                       // bán kính mặt kính (lùi sau mặt cột như M3)
  const yT = 3.2, yH = 4.2;
  // cột + lam ở đầu cung (mô-đun sở hữu mép trái; thay cho M3_CAP_RIGHT)
  B.box('wall', -C / 2, C / 2, 0, H1, -C, 0);
  fin(B, 0, 0, H1);
  // sàn hiên + bậc nền + bậu chân kính
  B.sector('wallLight', cx, cz, 0, R, 0, A, 0, 0.02, SEG, { caps: false, bottom: false });
  B.sector('frame', cx, cz, Rg - 0.1, Rg + 0.1, 0, A, 0, 0.15, SEG, { caps: false, bottom: false });
  // kính cong: ô dưới (tới đố ngang) + ô trên
  B.sector('glassStore', cx, cz, Rg - 0.03, Rg - 0.01, 0, A, 0.15, yT - 0.05, GS, { caps: false, top: false, bottom: false });
  B.sector('glassStore', cx, cz, Rg - 0.03, Rg - 0.01, 0, A, yT + 0.05, yH, GS, { caps: false, top: false, bottom: false });
  // nội thất: trần hình quạt có 2 vòng đèn (đèn thấp hơn trần 1 cm, không chồng mặt)
  const IN = new Builder(), rc = Rg - 0.1;
  const rings = [[0, 1.4, 0], [1.4, 1.52, 1], [1.52, 2.8, 0], [2.8, 2.92, 1], [2.92, rc, 0]];
  for (const [r0, r1, isL] of rings) IN.sector(isL ? 'ilight' : 'interior', cx, cz, r0, r1, 0, A, yH - (isL ? 0.01 : 0), yH + 0.15, SEG, { caps: false });
  B.sector('frame', cx, cz, Rg - 0.1, Rg + 0.06, 0, A, yT - 0.05, yT + 0.05, SEG, { caps: false });
  // đố đứng theo tấm (hai đầu cung do cột của M3 và M3C che)
  for (let k = 1; k < NP; k++) B.radialBox('frame', cx, cz, A * k / NP, -0.05, 0.05, 0.15, yH, Rg - 0.12, Rg + 0.08);
  // trần hiên, dầm đầu tối, diềm champagne — chạy theo cung
  B.sector('wallLight', cx, cz, Rg - 0.1, R, 0, A, yH - 0.02, yH + 0.15, SEG, { caps: false, top: false });
  B.sector('wall', cx, cz, Rg - 0.1, R, 0, A, yH + 0.15, H1, SEG, { caps: false, bottom: false });
  B.sector('champ', cx, cz, R, R + 0.06, 0, A, H1 - 0.3, H1 - 0.05, SEG, { caps: true, inner: false });
  const root = new THREE.Group();
  root.name = 'MGC_M3C_PodiumCorner';
  root.add(B.toGroup(M, 'M3C_Main', { led: { mgc_role: 'led_strip' } }));
  const inC = IN.toGroup(M, 'M3C_INTERIOR');
  inC.userData = { mgc_optional: true, note: 'Trần nội thất có đèn sau kính cong. Ẩn cùng M3_INTERIOR nếu cần.' };
  root.add(inC);
  root.add(joint('JOIN_START', [0, 0, 0], 0, { mates: 'M3.JOIN_RIGHT (ẩn M3_CAP_RIGHT)' }));
  root.add(joint('JOIN_END', [R, 0, -R], 90, { mates: 'M3.JOIN_BOTTOM: đặt M3 tại điểm này, quay +90° quanh Y' }));
  root.add(joint('JOIN_TOP', [0, H1, 0], 0, { mates: 'M2.JOIN_BOTTOM' }));
  root.add(joint('ARC_CENTER', [cx, 0, cz], 0, { radius_m: R, sweep_deg: 90 }));
  return { root, tris: B.triCount() + IN.triCount(), dims: { radius: R, glass_radius: Rg, sweep_deg: 90, height: H1, end_point: [R, 0, -R] } };
}

// ===================== M4C: ĐỈNH TÒA CONG (trên góc kính M2) =====================
// Dầm khung champagne chạy cong nối liền dầm đoạn thấp (B) của M4 với trụ trái của M4 kế tiếp:
// không có trụ riêng. Cao độ khung lấy theo đoạn thấp (CROWN_C.top).
function buildM4C(M) {
  const B = new Builder();
  const R = v('R'), NP = v('CORNER_PANELS'), L = P.LOUVER.v;
  const cx = 0, cz = -R, A = Math.PI / 2, SEG = 24, GS = NP * 2;
  const top = P.CROWN_C.v.top, beamY0 = top - 0.6, roofY = beamY0 - 0.2;
  const PD = 0.6, yG1 = SL, yG2 = H, rg = R - 0.3;
  const pie = { caps: false };
  // gờ mái tầng điển hình cuối + dải ngang trên tầng kính
  B.sector('wallLight', cx, cz, 0, R + SLP, 0, A, 0, yG1, SEG, pie);
  B.sector('wallLight', cx, cz, 0, R + SLP, 0, A, yG2, yG2 + 0.3, SEG, pie);
  // tầng kính sân thượng cong (lùi 0,3 m như M4)
  B.sector('glassLitA', cx, cz, rg - 0.03, rg - 0.01, 0, A, yG1, yG2, GS, { caps: false, top: false, bottom: false });
  for (let k = 1; k < NP; k++) B.radialBox('frame', cx, cz, A * k / NP, -0.035, 0.035, yG1, yG2, rg - 0.1, rg + 0.04);
  // tường nền tối sau lam + lam đứng champagne xếp theo cung
  B.sector('wall', cx, cz, R - 1.2, R - 1.0, 0, A, yG2 + 0.3, beamY0, SEG, { caps: false });
  const nL = Math.floor(R * A / L.pitch);
  for (let k = 0; k < nL; k++) B.radialBox('champ', cx, cz, A * (k + 0.5) / nL, -L.w / 2, L.w / 2, yG2 + 0.3, beamY0, R - L.d, R);
  // mái phẳng (đóng kín khi nhìn từ trên)
  B.sector('wall', cx, cz, 0, R - 1.2, 0, A, roofY, beamY0 + 0.25, SEG, pie);
  // dầm khung champagne cong + 2 dải LED trong rãnh
  B.sectorInlay('champ', 'led', cx, cz, R - 1.2, R + PD, 0, A, beamY0, top,
    [[beamY0 + 0.06, beamY0 + 0.06 + LW], [top - 0.06 - LW, top - 0.06]], SEG);
  const root = new THREE.Group();
  root.name = 'MGC_M4C_CrownCorner';
  root.add(B.toGroup(M, 'M4C_Main', { led: { mgc_role: 'led_strip' } }));
  root.add(joint('JOIN_START', [0, 0, 0], 0, { mates: 'M4.JOIN_RIGHT' }));
  root.add(joint('JOIN_END', [R, 0, -R], 90, { mates: 'M4.JOIN_BOTTOM: đặt M4 tại điểm này, quay +90° quanh Y' }));
  root.add(joint('JOIN_BOTTOM', [0, 0, 0], 0, { mates: 'M2.JOIN_TOP' }));
  root.add(joint('ARC_CENTER', [cx, 0, cz], 0, { radius_m: R, sweep_deg: 90 }));
  return { root, tris: B.triCount(), dims: { radius: R, sweep_deg: 90, height: top, frame_projection: PD, end_point: [R, 0, -R] } };
}

const MODULES = [
  { id: 'M1', file: 'mgc_m1_mat_dung_thang.glb', title: 'Mặt đứng thẳng (3 tầng × 3 nhịp)', build: buildM1 },
  { id: 'M2', file: 'mgc_m2_goc_kinh_cong.glb', title: 'Góc kính cong 90°', build: buildM2 },
  { id: 'M3', file: 'mgc_m3_tang_de.glb', title: 'Tầng đế (tầng 1, 5 m) + mái sảnh', build: buildM3 },
  { id: 'M4', file: 'mgc_m4_dinh_toa.glb', title: 'Đỉnh tòa: khung champagne, lam đứng, mái lệch cao độ', build: buildM4 },
  { id: 'M3C', file: 'mgc_m3c_tang_de_cong.glb', title: 'Tầng đế cong 90° dưới góc kính', build: buildM3C },
  { id: 'M4C', file: 'mgc_m4c_dinh_toa_cong.glb', title: 'Đỉnh tòa cong 90° trên góc kính', build: buildM4C },
];

const manifest = {
  project: 'Masteri Grand Coast — bộ mô-đun mặt ngoài (thử nghiệm sa bàn)',
  units: 'm', up: '+Y', facade_normal: '+Z', interior: '-Z',
  origin: 'Mép dưới-trái của mặt đứng, trên mặt phẳng chuẩn (mặt ngoài tường, z=0)',
  tower_code: null,
  tower_code_note: 'Chưa gắn mã tòa L/Z: chưa có mặt bằng hoặc chú thích xác nhận.',
  floor_heights: { typical: H, ground: H1 },
  params: P,
  modules: [],
};

for (const mod of MODULES) {
  const M = makeMaterials();               // cùng tên + thông số ở mọi file
  const { root, tris, dims } = mod.build(M);
  root.userData = { mgc_module: mod.id, title: mod.title, units: 'm', up: '+Y', tower_code: null, dims };
  const buf = await exportGLB(root);
  const out = path.join(ROOT, 'glb', mod.file);
  fs.writeFileSync(out, buf);
  const joints = root.children.filter(c => c.userData.mgc_joint).map(c => ({ name: c.name, ...c.userData }));
  manifest.modules.push({ id: mod.id, file: `glb/${mod.file}`, title: mod.title, triangles: tris, bytes: buf.length, dims, joints });
  console.log(`${mod.id}  ${mod.file.padEnd(32)} ${String(tris).padStart(7)} tris  ${(buf.length / 1024).toFixed(1)} KB`);
}
fs.writeFileSync(path.join(ROOT, 'glb', 'manifest.json'), JSON.stringify(manifest, null, 2));
