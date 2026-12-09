/*
 * modules/work.js — reading & work outdoors (work.*): reading corner, outdoor co-working, covered co-working.
 * Lounge chairs + side tables, a “little library” cabinet with real book rows (instanced), communal tables with
 * power pedestals, privacy planters, pendant / reading lamps (night fixtures), shading by pergolas / umbrellas / trees.
 */
(function (global) {
  'use strict';
  const T = THREE, TD = global.TDOA, H = TD.helpers, S = TD.shapes, OM = global.OutdoorMaterials;
  const D = (id, def) => TD.define(id, Object.assign({ category: 'Đọc sách & làm việc' }, def));

  function bookCase(c, x, z, rot, w = 1.4, h = 1.9, mat = 'timber.teak') {   // weatherproof cabinet: glass doors, pitched cap, books
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; c.group.add(g); const d = 0.4, sh = 4;
    H.box(g, w, 0.1, d, 'concrete.smooth', 0, 0, 0); for (const s of [-1, 1]) H.box(g, 0.04, h, d, mat, s * (w / 2 - 0.02), 0.1, 0, { r: 0.008 });
    H.box(g, w, h, 0.02, mat, 0, 0.1, -d / 2 + 0.01); for (let i = 0; i <= sh; i++) H.box(g, w - 0.08, 0.025, d - 0.04, mat, 0, 0.1 + i * (h - 0.05) / sh, 0);
    const cap = H.box(g, w + 0.2, 0.06, d + 0.16, 'roof.metal', 0, h + 0.12, 0.02, { r: 0.02 }); cap.rotation.x = -0.12;
    const gl = H.box(g, w - 0.06, h - 0.04, 0.012, 'glass.clear', 0, 0.12, d / 2 - 0.006); gl.castShadow = false;
    H.box(g, 0.012, h - 0.04, 0.03, mat, 0, 0.12, d / 2);
    const geo = new T.BoxGeometry(1, 1, 1), mats = [], cols = ['#7a2e2a', '#2e4a6b', '#c9b07a', '#3e5a3a', '#e9e2d0', '#6b4a7a', '#b8642e', '#2a2a2a'];
    const rnd = c.rnd, list = cols.map(() => []);
    for (let i = 0; i < sh; i++) { let xx = -w / 2 + 0.06; while (xx < w / 2 - 0.12) { const bw = 0.025 + rnd() * 0.035, bh = 0.2 + rnd() * 0.14, k = Math.floor(rnd() * cols.length); if (rnd() > 0.92) { xx += 0.08; continue; } const m = new T.Matrix4().compose(new T.Vector3(xx + bw / 2, 0.125 + i * (h - 0.05) / sh + bh / 2, -0.02), new T.Quaternion().setFromEuler(new T.Euler(0, 0, rnd() > 0.95 ? 0.2 : 0)), new T.Vector3(bw, bh, 0.22 + rnd() * 0.05)); list[k].push(m); xx += bw + 0.003; } }
    list.forEach((ms, k) => { if (ms.length) H.instanced(g, geo, OM.plain(cols[k], 0.75), ms, { cast: false }); });
    c.collider({ type: 'box', x, z, w, d, h: h + 0.2, rot });
  }
  function readingLamp(c, x, z, rot) {                              // arched floor lamp over a chair
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; c.group.add(g);
    H.cyl(g, 0.18, 0.2, 0.04, 'stone.marble', 0, 0, 0, 24); H.tube(g, [[0, 0.04, 0], [0, 1.5, 0], [0.25, 1.85, 0], [0.7, 1.75, 0]], 0.018, 'metal.champagne', { seg: 8 });
    H.lathe(g, [[0.02, 0.12], [0.08, 0.1], [0.17, -0.02], [0.16, -0.03]], 'powder.charcoal', 0.72, 1.62, 0, 20);
    H.cyl(g, 0.12, 0.12, 0.005, OM.emissive(0xffe0b0, 2.5), 0.72, 1.6, 0, 18);
    const v = new T.Vector3(0.72, 0, 0).applyAxisAngle(new T.Vector3(0, 1, 0), rot); c.fixture(x + v.x, 1.55, z + v.z, { range: 4.5, intensity: 0.7, pool: 1.5, height: 1.55 });
  }
  function powerPost(c, x, z) { H.box(c.group, 0.16, 0.85, 0.16, 'metal.brushedSteel', x, 0, z, { r: 0.02 }); H.box(c.group, 0.12, 0.18, 0.01, 'powder.charcoal', x, 0.55, z + 0.08); H.box(c.group, 0.12, 0.04, 0.012, OM.emissive(0x7fd0ff, 1.2), x, 0.75, z + 0.08, { cast: false }); c.collider({ type: 'circle', x, z, r: 0.12, h: 0.85, kind: 'low' }); }
  function stool(c, x, z) { H.cyl(c.group, 0.19, 0.19, 0.05, 'timber.teak', x, 0.42, z, 20); H.cyl(c.group, 0.03, 0.03, 0.42, 'powder.charcoal', x, 0, z, 10); H.cyl(c.group, 0.17, 0.2, 0.02, 'powder.charcoal', x, 0, z, 20); }
  function communal(c, x, z, rot, len = 3.2, o = {}) {              // solid-timber bench table, stools or chairs, power strip in the middle
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; c.group.add(g); const w = 1.0;
    H.box(g, len, 0.06, w, o.top || 'timber.teak', 0, 0.7, 0, { r: 0.015 });
    for (const s of [-1, 1]) { H.box(g, 0.08, 0.7, w - 0.2, 'powder.charcoal', s * (len / 2 - 0.3), 0, 0); H.box(g, 0.3, 0.04, w - 0.15, 'powder.charcoal', s * (len / 2 - 0.3), 0.62, 0); }
    H.box(g, len - 0.6, 0.03, 0.12, 'metal.brushedSteel', 0, 0.76, 0, { r: 0.01 });
    const n = Math.max(1, Math.floor(len / 0.8));
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const lx = -len / 2 + len * (i + 0.5) / n, lz = s * 0.72; const v = new T.Vector3(lx, 0, lz).applyAxisAngle(new T.Vector3(0, 1, 0), rot); if (o.chairs) c.F.chair(c, x + v.x, z + v.z, rot + (s > 0 ? Math.PI : 0)); else stool(c, x + v.x, z + v.z); }
    for (let i = 0; i < Math.min(n, 3); i++) { const lx = -len / 2 + len * (i + 0.5) / n; H.box(g, 0.32, 0.015, 0.22, 'powder.charcoal', lx, 0.76, 0.25, { cast: false }); const scr = H.box(g, 0.3, 0.2, 0.01, 'powder.black', lx, 0.775, 0.14); scr.rotation.x = -0.25; }
    c.collider({ type: 'box', x, z, w: len, d: w, h: 0.76, rot, kind: 'low' });
  }

  // ================================================================ READING CORNER
  D('work.reading', {
    name: 'Góc đọc sách', en: 'Reading corner', desc: 'Sàn gỗ dưới tán cây, tủ sách ngoài trời cửa kính (sách thật xếp kệ), 3–4 ghế bành + bàn phụ, đèn đọc sách cần cong, ghế nằm thư giãn, vòng hàng rào cây thấp tạo không gian yên tĩnh.',
    size: { L: 8, W: 6, H: 3 }, min: { L: 4, W: 3.5 }, max: { L: 16, W: 12 },
    params: { chairs: { type: 'int', default: 4, min: 1, max: 8 }, shadeTree: { type: 'enum', options: ['tree.raintree', 'tree.frangipani', 'tree.banyan', 'tree.olive', 'none'], default: 'tree.frangipani' }, hedge: { type: 'bool', default: true } },
    materials: { floor: 'deck.ipe', cabinet: 'timber.teak' },
    build(c) {
      const { L, W, p } = c, out = S.roundRect(L - 1.0, W - 1.0, 1.2);
      H.slab(c.group, out, 0, 0.12, c.m.floor, { cast: false }); H.band(c.group, out, -0.04, 0.02, 0, 0.1, 'stone.slate', { cast: false });
      bookCase(c, -L / 4, -W / 2 + 0.75, 0, Math.min(1.6, L / 3), 1.9, c.m.cabinet); bookCase(c, L / 4 - 0.4, -W / 2 + 0.75, 0, Math.min(1.2, L / 4), 1.5, c.m.cabinet);
      const n = p.chairs;
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (0.15 + 0.7 * (n > 1 ? i / (n - 1) : 0.5)), r = Math.min(L, W) * 0.3, x = Math.cos(a) * r * (L / W), z = 0.5 + Math.sin(a) * r * 0.6;
        const rot = Math.atan2(-x, -(z - 0.2)) + Math.PI; c.F.armchair(c, x, z, rot + Math.PI, { y: 0.12 });
        H.cyl(c.group, 0.22, 0.22, 0.5, 'timber.teak', x + Math.cos(rot) * 0.65, 0.12, z - Math.sin(rot) * 0.65, 24);
        if (i % 2 === 0) readingLamp(c, x - Math.sin(rot) * 0.55 + Math.cos(rot) * 0.4, z - Math.cos(rot) * 0.55, rot + Math.PI / 2);
      }
      if (p.shadeTree !== 'none') c.plant(p.shadeTree, 0, -0.3, { scale: 0.8 });
      if (p.hedge) { c.hedge(L, 0.5, 1.0, 0, -W / 2 + 0.25, 0); for (const s of [-1, 1]) c.hedge(W - 1.5, 0.5, 1.0, s * (L / 2 - 0.25), -0.5, Math.PI / 2); }
      for (const s of [-1, 1]) c.plant('flowers.' + (s > 0 ? 'white' : 'purple'), s * (L / 2 - 1.2), W / 2 - 0.6, { collide: false });
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ OUTDOOR CO-WORKING
  D('work.cowork-outdoor', {
    name: 'Co-working ngoài trời', en: 'Outdoor co-working', desc: 'Sân lát đá với bàn làm việc chung bằng gỗ đặc (ổ cắm, laptop), ghế đôn, trụ sạc điện/Wi-Fi, dù lệch tâm che nắng, bồn cây ngăn không gian, cây bóng mát, đèn cột.',
    size: { L: 12, W: 9, H: 3.2 }, min: { L: 6, W: 5 }, max: { L: 30, W: 20 },
    params: { tables: { type: 'int', default: 3, min: 1, max: 8 }, umbrellas: { type: 'bool', default: true } },
    materials: { floor: 'paver.travertine', table: 'timber.teak', umbrella: 'fabric.sand' },
    build(c) {
      const { L, W, p } = c, n = p.tables;
      H.slab(c.group, S.roundRect(L, W, 0.4), -0.08, 0.1, c.m.floor, { cast: false });
      const cols = Math.min(n, Math.max(1, Math.floor((L - 2) / 4.2))), rows = Math.ceil(n / cols);
      for (let i = 0; i < n; i++) {
        const cI = i % cols, rI = Math.floor(i / cols), x = -L / 2 + 1 + (L - 2) * (cI + 0.5) / cols, z = -W / 2 + 1.6 + (W - 3) * (rows > 1 ? rI / (rows - 1) : 0.4);
        communal(c, x, z, 0, Math.min(3.2, (L - 2) / cols - 1), { top: c.m.table });
        if (p.umbrellas) c.F.umbrella(c, x, z, 0, { size: 3.2, fabric: c.m.umbrella });
        powerPost(c, x + Math.min(3.2, (L - 2) / cols - 1) / 2 + 0.35, z);
      }
      for (let i = 0; i < 3; i++) c.F.planter(c, -L / 2 + L * (i + 0.5) / 3, W / 2 - 0.5, 0, { length: 2.2, width: 0.6, height: 0.7, plant: 'grass.ornamental' });
      c.plant('tree.olive', -L / 2 + 0.8, -W / 2 + 0.8, { scale: 0.9 }); c.plant('tree.olive', L / 2 - 0.8, -W / 2 + 0.8, { scale: 0.85 });
      for (const s of [-1, 1]) c.F.poleLight(c, s * (L / 2 - 0.3), W / 2 - 1.4, 0, { height: 3.6 });
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ COVERED CO-WORKING
  D('work.cowork-covered', {
    name: 'Co-working có mái che', en: 'Covered co-working', desc: 'Pergola khung nhôm mái kính (hoặc lam) trên sàn gỗ, bàn làm việc chung có ghế tựa, quầy bar cao dọc mép có ghế đôn, đèn thả mây, quạt trần, vách lam gỗ + bồn tre riêng tư, trụ sạc điện.',
    size: { L: 10, W: 7, H: 3.3 }, min: { L: 5, W: 4 }, max: { L: 24, W: 14 },
    params: { roof: { type: 'enum', options: ['glass', 'louvre', 'fabric'], default: 'glass' }, tables: { type: 'int', default: 2, min: 1, max: 6 }, bar: { type: 'bool', default: true } },
    materials: { floor: 'deck.wpc', frame: 'powder.charcoal', table: 'timber.ipe', screen: 'timber.teak' },
    build(c) {
      const { L, W, p } = c, fh = 0.15;
      H.slab(c.group, S.roundRect(L, W, 0.1), 0, fh, c.m.floor, { cast: false }); c.collider({ type: 'poly', pts: S.rect(L, W), h: fh, kind: 'floor', top: fh });
      c.F.pergola(c, 0, 0, 0, { length: L - 0.3, width: W - 0.3, height: 2.8, frame: c.m.frame, roof: p.roof, post: 0.16, y: fh, lights: true });
      const n = p.tables, tl = Math.min(3.0, (L - 2) / n - 0.6);
      for (let i = 0; i < n; i++) { const x = -L / 2 + 1 + (L - 2) * (i + 0.5) / n; communal(c, x, -0.3, Math.PI / 2, tl, { chairs: true, top: c.m.table }); }
      if (p.bar) { const bz = W / 2 - 0.6; H.box(c.group, L - 1.4, 0.05, 0.5, c.m.table, 0, fh + 1.05, bz, { r: 0.012 }); for (let i = 0; i < 3; i++) H.box(c.group, 0.06, 1.05, 0.4, c.m.frame, -L / 2 + 0.9 + i * (L - 1.8) / 2, fh, bz); for (let i = 0; i < Math.floor((L - 1.6) / 0.8); i++) { const x = -L / 2 + 1.1 + i * 0.8; H.cyl(c.group, 0.17, 0.17, 0.05, 'timber.teak', x, fh + 0.75, bz - 0.45, 18); H.cyl(c.group, 0.025, 0.025, 0.75, c.m.frame, x, fh, bz - 0.45, 8); H.cyl(c.group, 0.16, 0.18, 0.02, c.m.frame, x, fh, bz - 0.45, 18); } c.collider({ type: 'box', x: 0, z: bz, w: L - 1.4, d: 0.5, h: 1.1, kind: 'low' }); }
      const sg = new T.Group(); sg.position.set(0, fh, -W / 2 + 0.25); c.group.add(sg); const k = Math.round((L - 0.8) / 0.1); for (let i = 0; i < k; i++) H.box(sg, 0.05, 2.45, 0.08, c.m.screen, -L / 2 + 0.4 + i * (L - 0.8) / (k - 1), 0, 0, { r: 0.006 }); c.collider({ type: 'box', x: 0, z: -W / 2 + 0.25, w: L - 0.6, d: 0.12, h: 2.5, y: fh });
      for (const s of [-1, 1]) { c.F.planter(c, s * (L / 2 - 0.5), 0.8, Math.PI / 2, { length: 1.8, width: 0.5, height: 0.6, plant: 'bamboo', plantHeight: 2.4, y: fh }); powerPost(c, s * (L / 2 - 0.5), -1.0); }
      for (let i = 0; i < 2; i++) { const x = -L / 4 + i * L / 2, y = fh + 2.6; H.cyl(c.group, 0.02, 0.02, 0.3, c.m.frame, x, y - 0.3, 0.6, 8); H.cyl(c.group, 0.1, 0.1, 0.12, c.m.frame, x, y - 0.42, 0.6, 16); for (let b = 0; b < 3; b++) { const bl = H.box(c.group, 0.6, 0.01, 0.13, 'timber.teak', x + Math.cos(b * 2.094) * 0.38, y - 0.36, 0.6 + Math.sin(b * 2.094) * 0.38, { r: 0.004 }); bl.rotation.y = -b * 2.094; } }
      return { footprint: S.rect(L, W) };
    },
  });
})(window);
