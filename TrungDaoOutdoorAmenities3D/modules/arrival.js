/*
 * modules/arrival.js — arrival & service (arrival.*): outdoor cafe kiosk, drop-off porte-cochère, signage wall,
 * entrance gate, security checkpoint, basement-ramp canopy. Text (project name, labels) is a parameter —
 * nothing project-specific is hard-coded. Front = +Z local (the approach side).
 */
(function (global) {
  'use strict';
  const T = THREE, TD = global.TDOA, H = TD.helpers, S = TD.shapes, OM = global.OutdoorMaterials;
  const D = (id, def) => TD.define(id, Object.assign({ category: 'Đón tiếp & dịch vụ' }, def));
  const paint = (hex) => (TD.sport ? TD.sport.paint(hex) : OM.plain(hex, 0.7));
  const line = (c, x1, z1, x2, z2, w, y, hex = '#f2f0e8') => TD.sport ? TD.sport.line(c.group, x1, z1, x2, z2, w, y, hex) : H.box(c.group, Math.hypot(x2 - x1, z2 - z1), 0.004, w, OM.plain(hex), (x1 + x2) / 2, y, (z1 + z2) / 2);

  function boom(c, x, z, rot, len = 4) {                               // boom barrier: cabinet + striped arm
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; c.group.add(g);
    H.box(g, 0.35, 1.0, 0.3, 'powder.yellow', 0, 0, 0, { r: 0.03 }); H.box(g, 0.37, 0.05, 0.32, 'powder.charcoal', 0, 1.0, 0, { r: 0.01 });
    const n = Math.round(len / 0.5); for (let i = 0; i < n; i++) H.box(g, 0.5, 0.08, 0.06, i % 2 ? 'powder.red' : 'powder.white', 0.35 + i * 0.5, 0.88, 0, { r: 0.01 });
    H.cyl(g, 0.03, 0.03, 0.75, 'powder.charcoal', len + 0.1, 0, 0, 8); H.box(g, 0.05, 0.03, 0.1, 'powder.charcoal', len + 0.1, 0.75, 0);
    H.cyl(g, 0.05, 0.05, 0.05, OM.emissive(0xff3020, 2), 0, 1.06, 0, 12);
    c.collider({ type: 'box', x, z, w: 0.4, d: 0.35, h: 1.05, rot });
  }
  function letters(text, o = {}) { return H.textMaterial(text, Object.assign({ w: 1024, h: 192, color: '#d9c08f', font: '"Didot", "Bodoni MT", Georgia, serif', weight: 500, metal: 0.8, rough: 0.3, glow: true }, o)); }
  function speedBump(c, x, z, w, rot = 0) { const b = H.box(c.group, w, 0.06, 0.4, 'powder.yellow', x, 0, z, { r: 0.02, rotY: rot }); for (let i = 0; i < Math.round(w / 0.5); i += 2) H.box(c.group, 0.48, 0.062, 0.41, 'powder.black', x - w / 2 + 0.25 + i * 0.5, 0, z, { rotY: rot, cast: false }); }

  // ================================================================ OUTDOOR CAFE
  D('arrival.cafe', {
    name: 'Cafe ngoài trời', en: 'Outdoor cafe', desc: 'Ki-ốt cafe hộp kính khung nhôm, quầy pha chế đá, mái hiên vải xếp, bảng menu, sân lát gỗ/đá với bộ bàn bistro, dù che, bồn cây, đèn dây.',
    size: { L: 12, W: 9, H: 3.5 }, min: { L: 6, W: 5 }, max: { L: 30, W: 20 },
    params: { tables: { type: 'int', default: 6, min: 0, max: 20 }, umbrellas: { type: 'bool', default: true }, name: { type: 'string', default: 'CAFÉ' } },
    materials: { floor: 'deck.teak', kiosk: 'powder.charcoal', counter: 'stone.marble', awning: 'fabric.navy' },
    build(c) {
      const { L, W, p } = c, kl = Math.min(4.5, L * 0.4), kw = 2.6, kz = -W / 2 + kw / 2 + 0.2;
      H.slab(c.group, S.roundRect(L, W, 0.3), -0.06, 0.1, c.m.floor, { cast: false });
      const g = new T.Group(); g.position.set(-L / 2 + kl / 2 + 0.3, 0.04, kz); c.group.add(g);
      H.box(g, kl, 0.12, kw, 'concrete.smooth', 0, 0, 0); H.box(g, kl + 0.3, 0.25, kw + 0.3, c.m.kiosk, 0, 2.75, 0, { r: 0.02 });
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) H.box(g, 0.08, 2.63, 0.08, c.m.kiosk, a * (kl / 2 - 0.04), 0.12, b * (kw / 2 - 0.04));
      H.box(g, kl - 0.1, 2.6, 0.03, 'render.white', 0, 0.12, -kw / 2 + 0.05);
      for (const s of [-1, 1]) { const gl = H.box(g, 0.012, 2.5, kw - 0.1, 'glass.clear', s * (kl / 2 - 0.04), 0.14, 0); gl.castShadow = false; }
      const fg = H.box(g, kl - 0.1, 1.3, 0.012, 'glass.clear', 0, 1.35, kw / 2 - 0.04); fg.castShadow = false;
      H.box(g, kl - 0.2, 1.05, 0.6, 'timber.teak', 0, 0.12, kw / 2 - 0.4, { r: 0.015 }); H.box(g, kl - 0.1, 0.05, 0.75, c.m.counter, 0, 1.17, kw / 2 - 0.35, { r: 0.01 });
      H.box(g, 0.55, 0.45, 0.45, 'metal.brushedSteel', -kl / 4, 1.22, kw / 2 - 0.45, { r: 0.04 }); H.cyl(g, 0.06, 0.06, 0.25, 'metal.chrome', kl / 4, 1.22, kw / 2 - 0.4, 14);
      for (let i = 0; i < 3; i++) H.box(g, kl - 0.4, 0.03, 0.3, 'timber.teak', 0, 1.5 + i * 0.4, -kw / 2 + 0.25);
      const aw = new T.Group(); aw.position.set(0, 2.6, kw / 2 + 0.1); aw.rotation.x = 0.35; g.add(aw); const ns = Math.round(kl / 0.5); for (let i = 0; i < ns; i++) H.box(aw, kl / ns - 0.01, 0.02, 1.4, i % 2 ? c.m.awning : 'fabric.white', -kl / 2 + (i + 0.5) * kl / ns, 0, 0.7);
      H.box(g, kl, 0.4, 0.04, letters(String(p.name || 'CAFÉ'), { bg: '#1e1f21', color: '#e6cf9a' }), 0, 2.78, kw / 2 + 0.17, { cast: false });
      c.fixture(g.position.x, 2.3, kz + kw / 2 + 0.8, { range: 8, intensity: 1, pool: 3, height: 2.3 }); c.collider({ type: 'box', x: g.position.x, z: kz, w: kl, d: kw, h: 3 });
      const mb = new T.Group(); mb.position.set(g.position.x + kl / 2 + 0.6, 0.04, kz + kw / 2 + 0.5); mb.rotation.y = -0.4; c.group.add(mb); for (const s of [-1, 1]) { const lg = H.box(mb, 0.04, 1.2, 0.04, 'timber.teak', s * 0.28, 0, 0.12 * 0); lg.rotation.x = 0.12 * s; } H.box(mb, 0.6, 0.85, 0.03, H.textMaterial('MENU\nCoffee · Tea\nJuice · Cake', { w: 256, h: 360, bg: '#1d2420', color: '#f0e6d0', font: 'Georgia, serif' }), 0, 0.4, 0.05, { r: 0.01 });
      const zone = S.rect(L - kl - 1.2, W - 1.2, (kl + 0.3) / 2 + 0.3, 0.3), pts = S.scatter(zone, p.tables, 2.2, c.seed + 3); pts.forEach(([x, z], i) => { c.F.bistroSet(c, x, z, i * 0.7, { seats: 2 + (i % 2) }); if (p.umbrellas && i % 2 === 0) c.F.umbrella(c, x + 0.05, z, 0, { size: 2.6, fabric: 'fabric.white' }); });
      for (let i = 0; i < 3; i++) c.F.planter(c, -L / 2 + 0.6 + i * 1.4 + kl, W / 2 - 0.4, 0, { length: 1.2, width: 0.45, height: 0.6, plant: 'grass.ornamental' });
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ DROP-OFF / PORTE-COCHÈRE
  D('arrival.dropoff', {
    name: 'Sảnh đón trả khách (Drop-off)', en: 'Drop-off porte-cochère', desc: 'Mái sảnh đón kết cấu thép vươn xa (cantilever) ốp nhôm, trần gỗ có đèn âm trần, cột ốp đá, làn xe lát đá tự nhiên, bó vỉa hạ, cột chắn bollard, bảng tên dự án trên mái, bồn cây ở đảo giữa. Làn xe chạy song song trục X.',
    size: { L: 18, W: 12, H: 6.5 }, min: { L: 10, W: 8 }, max: { L: 40, W: 30 },
    params: { title: { type: 'string', default: 'THE RESIDENCE' }, clearance: { type: 'number', default: 4.5, min: 3.5, max: 8, step: 0.1 }, columns: { type: 'int', default: 2, min: 0, max: 6 } },
    materials: { lane: 'paver.granite', walk: 'stone.travertine', column: 'stone.marble', canopy: 'metal.champagne', ceiling: 'timber.teak' },
    build(c) {
      const { L, W, p } = c, ch = p.clearance, laneW = Math.min(7, W * 0.5), wz = -W / 2 + (W - laneW) / 2;   // walkway at back (−z), lane in front
      H.slab(c.group, S.rect(L, laneW, 0, W / 2 - laneW / 2), -0.1, 0.1, c.m.lane, { cast: false });
      const walk = S.rect(L, W - laneW, 0, wz); H.slab(c.group, walk, -0.1, 0.25, c.m.walk, { cast: false }); H.band(c.group, walk, -0.3, 0, 0, 0.15, 'stone.quartzite', { cast: false });
      c.collider({ type: 'poly', pts: walk, h: 0.15, kind: 'floor', top: 0.15 });
      for (let i = 0; i < 2; i++) line(c, -L / 2 + 0.5, W / 2 - laneW / 2 + (i - 0.5) * (laneW / 2), L / 2 - 0.5, W / 2 - laneW / 2 + (i - 0.5) * (laneW / 2), 0.12, 0.004, '#e8e4d8');
      for (let i = 0; i < 5; i++) { const x = -3 + i * 1.5; line(c, x, W / 2 - laneW + 0.3, x + 0.8, W / 2 - laneW + 0.3, 0.3, 0.004, '#f2f0e8'); }
      // canopy: deep slab cantilevering over the lane from columns at the kerb + wall at back
      const cl = Math.min(L - 1, 16), cd = laneW + 2.5, cz = W / 2 - laneW + cd / 2 - 2.0, t = 0.6;
      const ca = S.roundRect(cl, cd, 0.6, 8, 0, cz); H.slab(c.group, ca, ch, t, c.m.canopy); H.slab(c.group, S.offset(ca, -0.12), ch + t, 0.03, 'roof.metal', { cast: false }); H.band(c.group, ca, -0.02, 0.03, ch + t - 0.02, 0.1, 'powder.charcoal'); for (let i = 1; i < 6; i++) H.box(c.group, cl - 0.4, 0.02, 0.04, 'powder.charcoal', 0, ch + 0.06, cz - cd / 2 + i * cd / 6 + 0.02, { cast: false }); H.flat(c.group, S.offset(ca, -0.15), ch - 0.005, c.m.ceiling).rotation.x = 0;
      const ceil = c.group.children[c.group.children.length - 1]; ceil.rotation.x = Math.PI; ceil.position.y = 2 * (ch - 0.005);
      const nc = p.columns; for (let i = 0; i < nc; i++) { const x = -cl / 2 + 1.5 + (cl - 3) * (nc > 1 ? i / (nc - 1) : 0.5), z = W / 2 - laneW - 0.6; H.box(c.group, 0.7, ch, 0.7, c.m.column, x, 0.15, z, { r: 0.03 }); c.collider({ type: 'box', x, z, w: 0.7, d: 0.7, h: ch }); }
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const x = -cl / 2 + cl * (i + 0.5) / 4, z = cz - cd / 4 + j * cd / 2; H.cyl(c.group, 0.12, 0.12, 0.01, OM.emissive(0xfff0d8, 3), x, ch - 0.02, z, 18); if (j === 1) c.fixture(x, ch - 0.1, z, { range: 12, intensity: 1.2, pool: 4, height: ch }); }
      H.box(c.group, Math.min(cl - 2, String(p.title).length * 0.55 + 1), 0.45, 0.04, letters(String(p.title)), 0, ch + 0.08, cz + cd / 2 + 0.02, { cast: false });
      for (let i = 0; i < Math.round(L / 1.6); i++) c.F.bollard(c, -L / 2 + 0.8 + i * 1.6, W / 2 - laneW - 0.2, 0);
      for (const s of [-1, 1]) c.F.planter(c, s * (L / 2 - 1.5), wz - 0.5, 0, { length: 1.6, round: true, height: 0.8, plant: 'palm.fan', plantHeight: 3.2, y: 0.15 });
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ SIGNAGE
  D('arrival.signage', {
    name: 'Biển hiệu dự án', en: 'Project signage wall', desc: 'Tường biển hiệu đá ốp nguyên khối với chữ nổi kim loại (nội dung là tham số), đèn hắt chân, bồn hoa phía trước; kiểu “monolith” đứng hoặc “wall” nằm ngang.',
    size: { L: 6, W: 1.6, H: 2.4 }, min: { L: 1.2, W: 0.8 }, max: { L: 20, W: 4 },
    params: { text: { type: 'string', default: 'THE RESIDENCE' }, subtext: { type: 'string', default: '' }, style: { type: 'enum', options: ['wall', 'monolith'], default: 'wall' }, planting: { type: 'bool', default: true } },
    materials: { body: 'stone.slate', base: 'concrete.dark', letters: 'metal.champagne' },
    build(c) {
      const { L, W, H: Hh, p } = c, mono = p.style === 'monolith', bw = mono ? Math.min(1.4, L) : L - 0.4, bh = mono ? Math.max(Hh, 2.8) : Hh, bd = 0.45;
      H.box(c.group, bw + 0.2, 0.2, bd + 0.2, c.m.base, 0, 0, -W / 2 + bd / 2 + 0.1, { r: 0.02 }); H.box(c.group, bw, bh - 0.2, bd, c.m.body, 0, 0.2, -W / 2 + bd / 2 + 0.1, { r: 0.015 });
      const tz = -W / 2 + bd + 0.11;
      if (mono) { const t = String(p.text).split(' ').join('\n'); H.box(c.group, bw * 0.8, bh * 0.55, 0.02, letters(t, { w: 512, h: 768, bg: null }), 0, bh * 0.3, tz, { cast: false }); }
      else { H.box(c.group, bw * 0.9, Math.min(0.6, bh * 0.3), 0.02, letters(String(p.text), { bg: null }), 0, bh * 0.45, tz, { cast: false }); if (p.subtext) H.box(c.group, bw * 0.6, 0.22, 0.02, letters(String(p.subtext), { bg: null, w: 1024, h: 128, color: '#f0ece2' }), 0, bh * 0.45 - 0.35, tz, { cast: false }); }
      H.box(c.group, bw * 0.9, 0.03, 0.03, c.m.letters, 0, bh - 0.25, tz - 0.01);
      c.collider({ type: 'box', x: 0, z: -W / 2 + bd / 2 + 0.1, w: bw + 0.2, d: bd + 0.2, h: bh });
      if (p.planting && W > 0.9) { const pz = (W / 2 + tz + 0.1) / 2, pd = W / 2 - tz - 0.15; H.slab(c.group, S.rect(bw + 0.2, pd, 0, pz), 0, 0.2, 'ground.mulch', { cast: false }); H.band(c.group, S.rect(bw + 0.2, pd, 0, pz), 0, 0.06, 0, 0.25, c.m.base); for (let i = 0; i < Math.round(bw / 0.35); i++) c.plant(i % 3 ? 'grass.tuft' : 'flowers.white', -bw / 2 + 0.2 + i * 0.35, pz + (i % 2 ? 0.1 : -0.1), { collide: false, y: 0.2, scale: 0.7 }); }
      for (let i = 0; i < Math.max(2, Math.round(bw / 2)); i++) c.F.uplight(c, -bw / 2 + bw * (i + 0.5) / Math.max(2, Math.round(bw / 2)), tz + 0.25, { color: 0xffe2b0, intensity: 1 });
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ ENTRANCE GATE
  D('arrival.gate', {
    name: 'Cổng vào', en: 'Entrance gate', desc: 'Cổng chính: 2 trụ đá lớn có đèn lồng, cổng trượt thép nan dọc (2 làn vào/ra), cổng đi bộ phụ, tên dự án trên trụ, tường rào thấp hai bên với bồn cây, vạch dừng xe. Cổng có thể mở (tham số).',
    size: { L: 16, W: 4, H: 3.6 }, min: { L: 8, W: 2.5 }, max: { L: 40, W: 10 },
    params: { title: { type: 'string', default: 'THE RESIDENCE' }, open: { type: 'number', default: 0, min: 0, max: 1, step: 0.05 }, pedestrian: { type: 'bool', default: true } },
    materials: { pier: 'stone.ledge', cap: 'stone.marble', gate: 'powder.bronze', wall: 'render.warm' },
    build(c) {
      const { L, W, p } = c, gw = Math.min(8, L * 0.5), ph = 3.2, pw = 0.9;
      H.slab(c.group, S.rect(gw, W), -0.1, 0.1, 'paver.granite', { cast: false });
      const pier = (x, big) => { const w = big ? pw : 0.6, h = big ? ph : 2.4; H.box(c.group, w + 0.1, 0.2, w + 0.1, 'concrete.dark', x, 0, 0); H.box(c.group, w, h - 0.2, w, c.m.pier, x, 0.2, 0, { r: 0.015 }); H.box(c.group, w + 0.15, 0.12, w + 0.15, c.m.cap, x, h, 0, { r: 0.02 }); if (big) { H.lathe(c.group, [[0.01, 0], [0.16, 0], [0.2, 0.08], [0.2, 0.42], [0.24, 0.48], [0.05, 0.62], [0.01, 0.66]], 'powder.black', x, h + 0.12, 0, 4).rotation.y = Math.PI / 4; H.cyl(c.group, 0.12, 0.12, 0.32, OM.emissive(0xffd29a, 2), x, h + 0.2, 0, 4); c.fixture(x, h + 0.35, 0, { range: 9, intensity: 1, pool: 3, height: h + 0.35 }); } c.collider({ type: 'box', x, z: 0, w: w + 0.1, d: w + 0.1, h }); };
      pier(-gw / 2 - pw / 2, true); pier(gw / 2 + pw / 2, true); pier(0, false);
      const tl = letters(String(p.title), { bg: null, w: 1024, h: 160 }); for (const s of [-1, 1]) H.box(c.group, pw * 0.92, 0.18, 0.02, tl, s * (gw / 2 + pw / 2), ph * 0.62, pw / 2 + 0.011, { cast: false });
      const leaf = (x0, dir, len) => { const g = new T.Group(); g.position.set(x0 + dir * p.open * len * 0.95, 0, -0.05); c.group.add(g); const n = Math.round(len / 0.12); for (let i = 0; i < n; i++) H.box(g, 0.035, 2.0, 0.035, c.m.gate, dir * (0.06 + i * 0.12), 0.08, 0, { cast: true }); for (const y of [0.08, 1.0, 2.05]) H.box(g, len, 0.08, 0.05, c.m.gate, dir * len / 2, y, 0); H.box(g, len * 0.4, 0.3, 0.012, c.m.gate, dir * len / 2, 1.3, 0.03); if (p.open < 0.5) c.collider({ type: 'box', x: x0 + dir * len / 2, z: -0.05, w: len, d: 0.1, h: 2.1 }); };
      leaf(-gw / 2, 1, gw / 2 - 0.3); leaf(gw / 2, -1, gw / 2 - 0.3);
      const rest = (L - gw) / 2 - pw;
      for (const s of [-1, 1]) { const x0 = s * (gw / 2 + pw), x1 = s * (L / 2); if (rest < 1) continue;
        if (p.pedestrian && rest > 2.4) { pier(s * (gw / 2 + pw + 1.4), false); const pg = new T.Group(); pg.position.set(s * (gw / 2 + pw), 0, 0); c.group.add(pg); for (let i = 0; i < 9; i++) H.box(pg, 0.03, 1.9, 0.03, c.m.gate, s * (0.15 + i * 0.12), 0.06, 0); for (const y of [0.06, 1.95]) H.box(pg, 1.1, 0.06, 0.04, c.m.gate, s * 0.6, y, 0); }
        const wx0 = p.pedestrian && rest > 2.4 ? s * (gw / 2 + pw + 1.7) : x0, wl = Math.abs(x1 - wx0); if (wl > 0.5) { H.box(c.group, wl, 1.2, 0.3, c.m.wall, (wx0 + x1) / 2, 0, -0.2, { r: 0.01 }); H.box(c.group, wl, 0.06, 0.36, c.m.cap, (wx0 + x1) / 2, 1.2, -0.2); H.slab(c.group, S.rect(wl, 0.8, (wx0 + x1) / 2, 0.45), 0, 0.12, 'ground.mulch', { cast: false }); for (let i = 0; i < Math.round(wl / 0.9); i++) c.plant('shrub.ixora', wx0 + s * (0.45 + i * 0.9), 0.45, { collide: false, scale: 0.8 }); c.collider({ type: 'box', x: (wx0 + x1) / 2, z: -0.2, w: wl, d: 0.3, h: 1.2 }); }
      }
      line(c, -gw / 2 + 0.2, W / 2 - 0.4, gw / 2 - 0.2, W / 2 - 0.4, 0.3, 0.004);
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ SECURITY CHECKPOINT
  D('arrival.guardhouse', {
    name: 'Chốt bảo vệ / kiểm soát', en: 'Security checkpoint', desc: 'Bốt bảo vệ kính trên đảo giữa 2 làn vào/ra, mái phẳng đua rộng, barie tự động mỗi làn, đầu đọc thẻ, gờ giảm tốc, vạch dừng và mũi tên chỉ hướng, mái che làn xe (tùy chọn).',
    size: { L: 14, W: 10, H: 4.5 }, min: { L: 9, W: 6 }, max: { L: 30, W: 20 },
    params: { canopy: { type: 'bool', default: true }, lanes: { type: 'int', default: 2, min: 1, max: 4 } },
    materials: { lane: 'concrete.exposed', island: 'stone.quartzite', booth: 'powder.white', roof: 'metal.blackAlu' },
    build(c) {
      const { L, W, p } = c, n = p.lanes, iw = 2.2, lw = Math.min(4, (W - iw) / n);
      H.slab(c.group, S.rect(L, W), -0.1, 0.1, c.m.lane, { cast: false });
      const isl = S.roundRect(L * 0.6, iw, 0.9, 8, 0, 0); H.slab(c.group, isl, 0, 0.18, c.m.island); H.band(c.group, isl, 0, 0.15, 0, 0.18, 'powder.yellow', { cast: false }); c.collider({ type: 'poly', pts: isl, h: 0.18, kind: 'floor', top: 0.18 });
      const g = new T.Group(); g.position.set(0, 0.18, 0); c.group.add(g); const bl = 2.4, bw = 1.6, bh = 2.5;
      H.box(g, bl, 0.9, bw, c.m.booth, 0, 0, 0, { r: 0.02 }); for (const [a, b, w, d] of [[0, bw / 2, bl, 0.012], [0, -bw / 2, bl, 0.012], [bl / 2, 0, 0.012, bw], [-bl / 2, 0, 0.012, bw]]) { const gl = H.box(g, w, bh - 0.9, d, 'glass.tea', a, 0.9, b); gl.castShadow = false; }
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) H.box(g, 0.07, bh, 0.07, c.m.booth, a * (bl / 2 - 0.03), 0, b * (bw / 2 - 0.03));
      H.box(g, bl + 1.4, 0.22, bw + 1.2, c.m.roof, 0, bh, 0, { r: 0.02 }); H.box(g, 1.2, 0.05, 0.5, 'timber.teak', 0, 0.85, bw / 2 - 0.3); H.box(g, 0.5, 0.35, 0.05, 'powder.black', 0.2, 0.9, bw / 2 - 0.45);
      c.fixture(0, 0.18 + bh - 0.2, 0, { range: 8, intensity: 1, pool: 3, height: bh }); c.collider({ type: 'box', x: 0, z: 0, w: bl, d: bw, h: bh + 0.2 });
      for (let i = 0; i < n; i++) {
        const side = i < n / 2 ? -1 : 1, k = side < 0 ? i : i - Math.ceil(n / 2), z = side * (iw / 2 + lw * (k + 0.5)), dir = side < 0 ? 1 : -1;
        const bx = dir * (L * 0.3 - 0.4); boom(c, bx, side * (iw / 2 + 0.25) + 0 * z, side < 0 ? Math.PI / 2 : -Math.PI / 2, lw - 0.4);
        H.box(c.group, 0.25, 1.1, 0.25, 'powder.charcoal', bx - dir * 1.6, 0.18, side * (iw / 2 - 0.2), { r: 0.02 }); H.box(c.group, 0.2, 0.25, 0.04, 'powder.black', bx - dir * 1.6, 1.0, side * (iw / 2 - 0.05));
        speedBump(c, bx - dir * 5, z, lw - 0.3, Math.PI / 2);
        line(c, bx - dir * 0.6, z - lw / 2 + 0.2, bx - dir * 0.6, z + lw / 2 - 0.2, 0.3, 0.004);
        const ax = bx - dir * 3.2, arrow = [[ax - dir * 0.9, z - 0.12], [ax + dir * 0.3, z - 0.12], [ax + dir * 0.3, z - 0.4], [ax + dir * 0.95, z], [ax + dir * 0.3, z + 0.4], [ax + dir * 0.3, z + 0.12], [ax - dir * 0.9, z + 0.12]]; H.flat(c.group, dir > 0 ? arrow : arrow.slice().reverse(), 0.004, paint('#f2f0e8'));
      }
      if (p.canopy) { const cl = L * 0.62, cw = W - 0.4; for (const sx of [-1, 1]) { H.box(c.group, 0.25, 4.6, 0.25, c.m.roof, sx * (cl / 2 - 0.4), 0.18, 0, { r: 0.02 }); c.collider({ type: 'box', x: sx * (cl / 2 - 0.4), z: 0, w: 0.25, d: 0.25, h: 4.6 }); } H.box(c.group, cl, 0.12, cw, 'glass.smoke', 0, 4.78, 0).castShadow = false; for (let i = 0; i < 7; i++) H.box(c.group, 0.1, 0.25, cw, c.m.roof, -cl / 2 + i * cl / 6, 4.6, 0); for (const s of [-1, 1]) H.box(c.group, cl, 0.25, 0.1, c.m.roof, 0, 4.6, s * cw / 2); }
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ BASEMENT RAMP CANOPY
  D('arrival.ramp-canopy', {
    name: 'Mái che dốc hầm', en: 'Basement ramp canopy', desc: 'Dốc xuống hầm xe (độ dốc tham số, mặt bê tông rãnh chống trượt), tường chắn hai bên ốp đá, mái che vòm cong kính/ tôn trên khung thép, thanh giới hạn chiều cao, đèn LED dải, rãnh thu nước đầu dốc. Xe đi xuống theo hướng −Z.',
    size: { L: 7, W: 18, H: 4.2 }, min: { L: 3.5, W: 8 }, max: { L: 14, W: 40 },
    params: { depth: { type: 'number', default: 3.6, min: 2.5, max: 6, step: 0.1 }, roof: { type: 'enum', options: ['glass', 'metal', 'green'], default: 'glass' }, clearance: { type: 'number', default: 2.4, min: 2.0, max: 3.5, step: 0.1 } },
    materials: { ramp: 'concrete.board', wall: 'stone.slate', frame: 'powder.charcoal' },
    build(c) {
      const { L, W, p } = c, rw = L - 0.8, d = p.depth, z0 = W / 2 - 0.5, z1 = -W / 2;
      const ys = (z) => { const t = (z0 - z) / (z0 - z1); return -d * (t < 0.12 ? t * t / 0.24 / 0.94 : (t > 0.88 ? 1 - (1 - t) * (1 - t) / 0.24 / 0.94 : (t - 0.06) / 0.94)); };
      c.excavate(S.rect(rw + 0.6, W - 0.5, 0, -0.25));
      const N = 24, pos = [], idx = [], uv = []; for (let i = 0; i <= N; i++) { const z = z0 + (z1 - z0) * i / N, y = ys(z); pos.push(-rw / 2, y, z, rw / 2, y, z); uv.push(0, z, rw, z); if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
      const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); rg.setAttribute('uv2', rg.attributes.uv); rg.setIndex(idx); rg.computeVertexNormals();
      const rm = new T.Mesh(rg, OM.get(c.m.ramp)); rm.receiveShadow = true; c.group.add(rm);
      for (let i = 1; i < 40; i++) { const z = z0 + (z1 - z0) * i / 40; H.box(c.group, rw - 0.2, 0.012, 0.03, 'concrete.dark', 0, ys(z), z, { cast: false }); }
      for (const s of [-1, 1]) { const wpos = [], widx = [], wuv = []; for (let i = 0; i <= N; i++) { const z = z0 + (z1 - z0) * i / N, y = ys(z); wpos.push(s * (rw / 2 + 0.15), y - 0.2, z, s * (rw / 2 + 0.15), 1.0, z); wuv.push(z, y, z, 1.0); if (i < N) { const k = i * 2; s > 0 ? widx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3) : widx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(wpos, 3)); wg.setAttribute('uv', new T.Float32BufferAttribute(wuv, 2)); wg.setAttribute('uv2', wg.attributes.uv); wg.setIndex(widx); wg.computeVertexNormals(); const wm = OM.get(c.m.wall).clone(); wm.side = T.DoubleSide; const w = new T.Mesh(wg, wm); w.receiveShadow = w.castShadow = true; c.group.add(w); H.box(c.group, 0.35, 0.08, W - 0.5, 'stone.quartzite', s * (rw / 2 + 0.17), 1.0, -0.25); c.collider({ type: 'box', x: s * (rw / 2 + 0.17), z: -0.25, w: 0.35, d: W - 0.5, h: 1.08 }); H.box(c.group, 0.04, 0.03, W - 1, OM.emissive(0xf4f6ff, 1.8), s * (rw / 2 - 0.02), 0.95, -0.5, { cast: false }); }
      H.box(c.group, rw, 0.06, 0.3, 'metal.brushedSteel', 0, -0.03, z0 - 0.2, { cast: false });
      c.collider({ type: 'ramp', x: 0, z: (z0 + z1) / 2, w: rw, d: W, h: d, kind: 'ramp', from: [0, z0], to: [0, z1], drop: d });
      // canopy: steel arches from the top of the ramp over its first 60 %
      const ca = 0.6 * (z0 - z1), na = Math.max(3, Math.round(ca / 1.8)), span = rw + 0.7, rise = p.clearance + 1.6;
      for (let i = 0; i <= na; i++) { const z = z0 - i * ca / na, base = Math.max(ys(z), -0.0) * 0 + 1.0, pts = []; for (let k = 0; k <= 12; k++) { const a = Math.PI * k / 12; pts.push([-Math.cos(a) * span / 2, base + Math.sin(a) * (rise - base), z]); } H.tube(c.group, pts, 0.06, c.m.frame, { seg: 8 }); }
      for (const s of [-1, 1]) H.tube(c.group, [[s * span / 2, 1.0, z0], [s * span / 2, 1.0, z0 - ca]], 0.05, c.m.frame, { curve: false });
      const shell = []; for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16; shell.push(new T.Vector2(-Math.cos(a) * span / 2, 1.0 + Math.sin(a) * (rise - 1.0) + 0.07)); }
      const sp = new T.Shape(); sp.moveTo(shell[0].x, shell[0].y); shell.forEach(v => sp.lineTo(v.x, v.y)); for (let k = 16; k >= 0; k--) sp.lineTo(shell[k].x * 1.002, shell[k].y + 0.015);
      const sg = new T.ExtrudeGeometry(sp, { depth: ca, bevelEnabled: false, curveSegments: 4 }); sg.translate(0, 0, z0 - ca); sg.setAttribute('uv2', sg.attributes.uv);
      const sm = new T.Mesh(sg, OM.get(p.roof === 'glass' ? 'glass.smoke' : p.roof === 'green' ? 'grass.lush' : 'roof.metal')); sm.castShadow = p.roof !== 'glass'; sm.receiveShadow = true; c.group.add(sm);
      const hb = H.box(c.group, rw, 0.15, 0.15, 'powder.yellow', 0, p.clearance + 0.3, z0 + 0.3); for (let i = 0; i < Math.round(rw / 0.4); i += 2) H.box(c.group, 0.4, 0.152, 0.152, 'powder.black', -rw / 2 + 0.2 + i * 0.4, p.clearance + 0.3, z0 + 0.3, { cast: false });
      for (const s of [-1, 1]) H.tube(c.group, [[s * rw / 2, 1.0, z0 + 0.3], [s * rw / 2, p.clearance + 0.38, z0 + 0.3]], 0.012, 'metal.brushedSteel', { curve: false });
      H.box(c.group, 0.9, 0.45, 0.03, H.textMaterial('H ≤ ' + p.clearance.toFixed(1) + ' m', { w: 256, h: 128, bg: '#ffffff', color: '#b02020', font: 'Arial, sans-serif', weight: 800 }), 0, p.clearance + 0.5, z0 + 0.3, { cast: false });
      return { footprint: S.rect(L, W) };
    },
  });
})(window);
