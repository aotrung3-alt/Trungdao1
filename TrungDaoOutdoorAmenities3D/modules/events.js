/*
 * modules/events.js — gathering & events (event.*): BBQ plaza, BBQ garden, multi-purpose plaza, outdoor stage.
 * Outdoor-kitchen islands (F.bbqStation: stone body, granite top, grill, sink), dining sets, festoon lights,
 * patterned granite paving with inlays, tree grates, flag poles, stage with steps, LED wall, aluminium truss + PAR heads.
 */
(function (global) {
  'use strict';
  const T = THREE, TD = global.TDOA, H = TD.helpers, S = TD.shapes, OM = global.OutdoorMaterials;
  const D = (id, def) => TD.define(id, Object.assign({ category: 'Sự kiện & BBQ' }, def));

  function treeGrate(c, x, z, species = 'tree.raintree', scale = 0.7) {
    H.band(c.group, S.rect(1.4, 1.4, x, z), -0.06, 0, -0.02, 0.06, 'metal.corten', { cast: false });
    const n = 7; for (let i = 0; i < n; i++) H.box(c.group, 1.28, 0.02, 0.06, 'powder.charcoal', x, 0.02, z - 0.6 + i * 1.2 / (n - 1), { cast: false });
    c.plant(species, x, z, { scale });
  }
  function festoon(c, posts, h = 3.4) {                                    // posts [[x,z],...] with catenary string lights
    posts.forEach(([x, z]) => { H.cyl(c.group, 0.05, 0.06, h, 'powder.charcoal', x, 0, z, 12); H.cyl(c.group, 0.15, 0.15, 0.08, 'concrete.smooth', x, 0, z, 16); c.collider({ type: 'circle', x, z, r: 0.08, h }); });
    if (c.F.stringLights) for (let i = 0; i < posts.length; i++) { const a = posts[i], b = posts[(i + 1) % posts.length]; if (posts.length === 2 && i === 1) break; c.F.stringLights(c, [[a[0], h - 0.05, a[1]], [b[0], h - 0.05, b[1]]], { sag: 0.5 }); }
  }
  function prepCounter(c, x, z, rot, len = 2.4) { const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; c.group.add(g); H.box(g, len, 0.86, 0.65, 'stone.ledge', 0, 0, 0, { r: 0.02 }); H.box(g, len + 0.05, 0.04, 0.7, 'stone.marble', 0, 0.86, 0, { r: 0.01 }); for (let i = 0; i < 3; i++) H.box(g, len / 3 - 0.1, 0.6, 0.02, 'timber.teak', -len / 3 + i * len / 3, 0.15, 0.33, { r: 0.008 }); c.collider({ type: 'box', x, z, w: len, d: 0.65, h: 0.9, rot }); }

  // ================================================================ BBQ PLAZA
  D('event.bbq-plaza', {
    name: 'Sân BBQ (BBQ plaza)', en: 'BBQ plaza', desc: 'Sân lát đá với 2–4 đảo bếp nướng ngoài trời (thân đá, mặt granite, lò nướng, chậu rửa), quầy sơ chế, pergola che khu ăn, bàn ăn 6 chỗ, đèn dây trang trí, thùng rác phân loại, cây bóng mát.',
    size: { L: 16, W: 12, H: 3.5 }, min: { L: 8, W: 7 }, max: { L: 40, W: 30 },
    params: { stations: { type: 'int', default: 2, min: 1, max: 6 }, tables: { type: 'int', default: 3, min: 1, max: 8 }, pergola: { type: 'bool', default: true } },
    materials: { floor: 'paver.basalt', inlay: 'paver.sandstone', pergola: 'timber.cedar' },
    build(c) {
      const { L, W, p } = c;
      H.slab(c.group, S.roundRect(L, W, 0.5), -0.08, 0.1, c.m.floor, { cast: false });
      for (let i = 1; i < 4; i++) H.flat(c.group, S.rect(L - 1, 0.3, 0, -W / 2 + i * W / 4), 0.021, c.m.inlay);
      const ns = p.stations, sw = (L - 2) / ns;
      for (let i = 0; i < ns; i++) c.F.bbqStation(c, -L / 2 + 1 + sw * (i + 0.5), -W / 2 + 0.75, 0, { length: Math.min(2.6, sw - 0.4) });
      prepCounter(c, L / 2 - 0.6, -W / 2 + 3, -Math.PI / 2, 2.2);
      const dz = 1.2, dl = L - 3, nt = p.tables;
      if (p.pergola) c.F.pergola(c, -0.6, dz, 0, { length: dl, width: Math.min(5, W - 5), height: 2.8, frame: c.m.pergola, roof: 'open', lights: true });
      for (let i = 0; i < nt; i++) c.F.diningSet(c, -0.6 - dl / 2 + dl * (i + 0.5) / nt, dz, 0, { seats: 6 });
      festoon(c, [[-L / 2 + 0.4, W / 2 - 0.4], [L / 2 - 0.4, W / 2 - 0.4]]);
      for (let i = 0; i < 3; i++) c.F.bin(c, L / 2 - 0.5, W / 2 - 2.5 + i * 0.55, -Math.PI / 2);
      treeGrate(c, L / 2 - 1.3, W / 2 - 1.3, 'tree.olive', 0.9); treeGrate(c, -L / 2 + 1.3, W / 2 - 1.3, 'tree.frangipani', 1);
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ BBQ GARDEN
  D('event.bbq-garden', {
    name: 'Vườn BBQ', en: 'BBQ garden', desc: 'Bãi cỏ có lối đá bước, đảo bếp nướng dưới mái pergola nhỏ, bàn picnic gỗ, ghế băng, đèn dây giữa các cây, hàng rào cây xanh bao quanh tạo không gian riêng cho gia đình.',
    size: { L: 14, W: 10, H: 3.5 }, min: { L: 7, W: 6 }, max: { L: 30, W: 24 },
    params: { picnic: { type: 'int', default: 3, min: 1, max: 6 }, hedge: { type: 'bool', default: true } },
    materials: { lawn: 'grass.lawn', pad: 'stone.slate', pergola: 'timber.teak' },
    build(c) {
      const { L, W, p } = c;
      H.slab(c.group, S.roundRect(L, W, 1.5), -0.05, 0.07, c.m.lawn, { cast: false });
      const kx = -L / 2 + 2.6, kz = -W / 2 + 2.0; H.slab(c.group, S.roundRect(4.4, 3.2, 0.2, 4, kx, kz), 0, 0.08, c.m.pad, { cast: false });
      c.F.pergola(c, kx, kz, 0, { length: 4, width: 2.8, height: 2.7, frame: c.m.pergola, roof: 'louvre', y: 0.08 });
      c.F.bbqStation(c, kx, kz - 0.8, 0, { length: 2.6, y: 0.08 });
      for (let i = 0; i < 16; i++) { const t = i / 15, x = kx + 2.4 + t * (L / 2 - 1.2 - kx - 2.4), z = kz + 1.2 + Math.sin(t * 3) * 0.8 + t * 1.2; H.slab(c.group, S.blob(0.32, 0.26, i + 3, 0.15, 12, x, z), 0, 0.06, c.m.pad, { cast: false }); }
      const np = p.picnic; for (let i = 0; i < np; i++) { const x = -L / 2 + 2 + (L - 4) * (i + 0.5) / np, z = W / 2 - 2.4 - (i % 2) * 0.8; c.F.picnicTable(c, x, z, (i % 2 - 0.5) * 0.4); }
      const trees = [[L / 2 - 1.5, -W / 2 + 1.5], [L / 2 - 1.2, W / 2 - 1.2], [-L / 2 + 1.2, W / 2 - 1.0]];
      trees.forEach(([x, z], i) => c.plant(['tree.frangipani', 'tree.olive', 'tree.lagerstroemia'][i], x, z, { scale: 0.9 }));
      if (c.F.stringLights) { const h = 3.0; trees.forEach(([x, z]) => { H.cyl(c.group, 0.04, 0.04, h, 'powder.charcoal', x - 0.6, 0, z, 10); }); for (let i = 0; i < trees.length; i++) { const a = trees[i], b = trees[(i + 1) % trees.length]; c.F.stringLights(c, [[a[0] - 0.6, h, a[1]], [b[0] - 0.6, h, b[1]]], { sag: 0.6 }); } }
      if (p.hedge) { c.hedge(L, 0.6, 1.3, 0, -W / 2 - 0.3, 0); for (const s of [-1, 1]) c.hedge(W, 0.6, 1.3, s * (L / 2 + 0.3), 0, Math.PI / 2); }
      return { footprint: S.rect(L + 1.2, W + 0.6) };
    },
  });

  // ================================================================ MULTI-PURPOSE PLAZA
  D('event.plaza', {
    name: 'Quảng trường đa năng', en: 'Multi-purpose plaza', desc: 'Quảng trường lát granite 2 tông có hoa văn đồng tâm và la bàn inlay, viền đá, cây xanh trong ô lưới gang, ghế băng quanh mép, cột đèn trang trí, bollard, cột cờ; mặt bằng mở cho hội chợ, sự kiện, tập thể dục.',
    size: { L: 24, W: 18, H: 6 }, min: { L: 10, W: 8 }, max: { L: 80, W: 60 },
    params: { pattern: { type: 'enum', options: ['rings', 'grid', 'compass'], default: 'rings' }, trees: { type: 'int', default: 6, min: 0, max: 20 }, flags: { type: 'int', default: 3, min: 0, max: 7 } },
    materials: { floor: 'paver.granite', accent: 'paver.basalt', inlay: 'stone.marble', edge: 'stone.quartzite' },
    build(c) {
      const { L, W, p } = c, R = Math.min(L, W) / 2 - 2;
      H.slab(c.group, S.rect(L, W), -0.1, 0.12, c.m.floor, { cast: false }); H.band(c.group, S.rect(L, W), -0.5, 0, 0.019, 0.003, c.m.edge, { cast: false });
      if (p.pattern === 'grid') { for (let i = 1; i < Math.round(L / 3); i++) H.flat(c.group, S.rect(0.2, W - 1.2, -L / 2 + i * L / Math.round(L / 3), 0), 0.022, c.m.accent); for (let j = 1; j < Math.round(W / 3); j++) H.flat(c.group, S.rect(L - 1.2, 0.2, 0, -W / 2 + j * W / Math.round(W / 3)), 0.0225, c.m.accent); }
      else { for (let k = 1; k <= 4; k++) { const r = R * k / 4; H.band(c.group, S.ellipse(r, r, 72), -0.15, 0.15, 0.019, 0.004, k % 2 ? c.m.accent : c.m.inlay, { cast: false }); } }
      if (p.pattern !== 'grid') {                                            // compass star inlay
        const star = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? R * 0.11 : (i % 4 ? R * 0.22 : R * 0.32); star.push([Math.cos(a) * r, Math.sin(a) * r]); }
        H.flat(c.group, star, 0.024, p.pattern === 'compass' ? 'metal.champagne' : c.m.inlay); H.flat(c.group, S.ellipse(R * 0.06, R * 0.06, 24), 0.025, c.m.accent);
      }
      const nt = p.trees; for (let i = 0; i < nt; i++) { const side = i % 2 ? 1 : -1, k = Math.floor(i / 2), m = Math.ceil(nt / 2), x = -L / 2 + 2 + (L - 4) * (m > 1 ? k / (m - 1) : 0.5), z = side * (W / 2 - 1.3); treeGrate(c, x, z, i % 3 ? 'tree.raintree' : 'tree.lagerstroemia', i % 3 ? 0.45 : 0.9); if (k < m - 1) c.F.bench(c, x + (L - 4) / Math.max(1, m - 1) / 2, z, side > 0 ? Math.PI : 0, { back: true }); }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) c.F.poleLight(c, sx * (L / 2 - 0.6), sz * (W / 2 - 3.2), 0, { height: 4.5 });
      for (let i = 0; i < 7; i++) c.F.bollard(c, -L / 2 + 0.3, -W / 3 + i * W / 9, 0);
      const nf = p.flags; for (let i = 0; i < nf; i++) { const x = -1.6 * (nf - 1) / 2 + i * 1.6, z = -W / 2 + 0.9; H.cyl(c.group, 0.35, 0.35, 0.25, 'stone.marble', x, 0, z, 24); H.cyl(c.group, 0.04, 0.06, 9, 'metal.brushedSteel', x, 0.25, z, 12); H.sphere(c.group, 0.07, 'metal.champagne', x, 9.3, z, { seg: 12 }); const fl = H.box(c.group, 1.5, 1.0, 0.01, ['fabric.white', 'fabric.navy', 'fabric.terracotta'][i % 3], x + 0.78, 8.2, z, { cast: true }); c.collider({ type: 'circle', x, z, r: 0.35, h: 9 }); }
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ OUTDOOR STAGE
  D('event.stage', {
    name: 'Sân khấu ngoài trời', en: 'Outdoor stage', desc: 'Sân khấu nâng 0,9 m ốp gỗ, bậc lên 2 bên, vách hậu với màn hình LED, khung giàn nhôm (truss) tam giác 2 cột + xà ngang treo đèn PAR, loa line-array, khán đài bậc cỏ/ghế phía trước (tùy chọn). Mặt trước sân khấu = +Z.',
    size: { L: 14, W: 16, H: 7 }, min: { L: 6, W: 6 }, max: { L: 40, W: 50 },
    params: { stageDepth: { type: 'number', default: 6, min: 3, max: 15, step: 0.5 }, height: { type: 'number', default: 0.9, min: 0.3, max: 1.5, step: 0.1 }, seating: { type: 'enum', options: ['lawn-steps', 'chairs', 'none'], default: 'lawn-steps' }, screen: { type: 'bool', default: true } },
    materials: { deck: 'deck.ipe', skirt: 'timber.grey', truss: 'metal.brushedSteel', seating: 'grass.lawn' },
    build(c) {
      const { L, W, p } = c, sd = Math.min(p.stageDepth, W - 1), sh = p.height, sl = L - 1, sz = -W / 2 + sd / 2;
      const out = S.roundRect(sl, sd, 0.1, 4, 0, sz); H.slab(c.group, S.offset(out, -0.05), 0, sh - 0.06, c.m.skirt); H.slab(c.group, out, sh - 0.06, 0.06, c.m.deck); c.collider({ type: 'poly', pts: out, h: sh, kind: 'floor', top: sh });
      H.band(c.group, out, -0.03, 0.01, sh - 0.08, 0.08, 'powder.black');
      for (const s of [-1, 1]) { const n = Math.round(sh / 0.18); for (let i = 0; i < n; i++) H.box(c.group, 0.32, sh * (i + 1) / n, 1.4, c.m.deck, s * (sl / 2 + 0.16 + (n - 1 - i) * 0.32), 0, sz + sd / 2 - 1.0, { r: 0.01 }); }
      // backdrop + LED wall
      H.box(c.group, sl, 4.2, 0.25, 'render.charcoal', 0, sh, -W / 2 + 0.15); if (p.screen) { const lw = Math.min(sl - 2, 8), lh = lw * 9 / 16; const scr = H.box(c.group, lw, lh, 0.06, OM.emissive(0x2a5a9a, 0.6), 0, sh + 0.7, -W / 2 + 0.3, { cast: false }); H.box(c.group, lw + 0.12, lh + 0.12, 0.05, 'powder.black', 0, sh + 0.64, -W / 2 + 0.28); }
      c.collider({ type: 'box', x: 0, z: -W / 2 + 0.15, w: sl, d: 0.3, h: sh + 4.2 });
      // box truss: 2 towers + front beam with PAR cans
      const th = sh + 5.2, tz = sz + sd / 2 - 0.5, tw = 0.3, chord = (pts) => H.tube(c.group, pts, 0.024, c.m.truss, { curve: false, seg: 6 });
      const towerAt = (x) => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) chord([[x + a * tw / 2, 0, tz + b * tw / 2], [x + a * tw / 2, th, tz + b * tw / 2]]); for (let y = 0; y < th; y += 0.5) { chord([[x - tw / 2, y, tz - tw / 2], [x + tw / 2, y + 0.5, tz - tw / 2]]); chord([[x - tw / 2, y, tz + tw / 2], [x + tw / 2, y + 0.5, tz + tw / 2]]); } H.box(c.group, 0.8, 0.03, 0.8, 'powder.black', x, 0, tz); c.collider({ type: 'box', x, z: tz, w: 0.4, d: 0.4, h: th }); };
      const tx = sl / 2 + 0.4; towerAt(-tx); towerAt(tx);
      for (const [dy, dz] of [[0, -1], [0, 1], [-tw, -1], [-tw, 1]]) chord([[-tx, th + dy, tz + dz * tw / 2], [tx, th + dy, tz + dz * tw / 2]]);
      for (let x = -tx; x < tx; x += 0.5) { chord([[x, th, tz - tw / 2], [x + 0.5, th - tw, tz - tw / 2]]); chord([[x, th, tz + tw / 2], [x + 0.5, th - tw, tz + tw / 2]]); }
      const np = Math.round(2 * tx / 1.2); for (let i = 0; i < np; i++) { const x = -tx + 0.6 + i * 1.2, g = new T.Group(); g.position.set(x, th - tw - 0.05, tz); g.rotation.x = -0.8 + (i % 2) * 0.25; c.group.add(g); H.tube(g, [[-0.15, 0, 0], [-0.15, -0.25, 0], [0.15, -0.25, 0], [0.15, 0, 0]], 0.012, 'powder.black', { curve: false, seg: 4 }); H.cyl(g, 0.11, 0.13, 0.36, 'powder.black', 0, -0.25, 0, 16, { rotX: -Math.PI / 2 }); H.cyl(g, 0.1, 0.1, 0.01, OM.emissive([0xffd2a0, 0xa0c8ff, 0xffa0d8][i % 3], 2.6), 0, -0.25, 0.37, 16, { rotX: Math.PI / 2 }); if (i % 2 === 0) c.fixture(x, th - 0.6, tz + 0.6, { range: 14, intensity: 1.4, pool: 4, color: [0xffd2a0, 0xa0c8ff, 0xffa0d8][i % 3], height: th - 0.6 }); }
      for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { const b = H.box(c.group, 0.6, 0.28, 0.5, 'powder.black', s * (tx - 0.9), th - 1.0 - k * 0.3, tz + 0.2, { r: 0.03 }); b.rotation.x = 0.04 * k; }
      // audience seating
      const az0 = sz + sd / 2 + 1.2, ad = W / 2 - az0;
      if (p.seating === 'lawn-steps' && ad > 2) { const n = Math.min(5, Math.floor(ad / 1.1)); for (let i = 0; i < n; i++) { const z = az0 + 0.6 + i * 1.1, h = 0.4 * (i + 1); const step = S.rect(L - 2 - i * 0.6, 1.1, 0, z); H.slab(c.group, step, 0, h - 0.05, 'concrete.smooth', { cast: false }); H.slab(c.group, S.rect(L - 2 - i * 0.6, 0.65, 0, z + 0.22), h - 0.05, 0.05, c.m.seating, { cast: false }); H.box(c.group, L - 2.1 - i * 0.6, 0.05, 0.42, 'timber.teak', 0, h - 0.05, z - 0.3, { cast: false }); c.collider({ type: 'poly', pts: step, h, kind: 'floor', top: h }); } }
      else if (p.seating === 'chairs' && ad > 2) { const rows = Math.min(8, Math.floor(ad / 0.95)), per = Math.floor((L - 3) / 0.6); for (let r = 0; r < rows; r++) for (let k = 0; k < per; k++) { if (k === Math.floor(per / 2)) continue; c.F.chair(c, -((per - 1) * 0.6) / 2 + k * 0.6, az0 + 0.5 + r * 0.95, Math.PI, { frame: 'powder.white' }); } }
      return { footprint: S.rect(L, W) };
    },
  });
})(window);
