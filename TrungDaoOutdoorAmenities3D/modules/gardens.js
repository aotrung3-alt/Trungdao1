/*
 * modules/gardens.js — themed gardens (garden.*): four seasons, herb, zen, bonding, relaxation.
 * Planting is real instanced vegetation (Vegetation species), hedges are leaf-card hedges; hardscape uses
 * PBR stone / gravel / timber. Paths, edging, furniture and water details per theme.
 */
(function (global) {
  'use strict';
  const T = THREE, TD = global.TDOA, H = TD.helpers, S = TD.shapes, OM = global.OutdoorMaterials;
  const D = (id, def) => TD.define(id, Object.assign({ category: 'Vườn cảnh quan' }, def));

  function bed(c, poly, species, n, minD, seed, o = {}) {           // mulched planting bed + scattered plants
    H.slab(c.group, poly, 0, o.h || 0.06, o.soil || 'ground.mulch', { cast: false });
    const sp = [].concat(species); S.scatter(S.offset(poly, -(o.margin || 0.25)), n, minD, seed, o.avoid || []).forEach(([x, z], i) => c.plant(sp[i % sp.length], x, z, Object.assign({ collide: false, y: o.h || 0.06 }, o.plant || {})));
  }
  function stoneLantern(c, x, z, s = 1) {                          // tōrō: base, shaft, firebox, roof, finial
    const g = new T.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); c.group.add(g); const m = 'stone.ledge';
    H.box(g, 0.5, 0.12, 0.5, m, 0, 0, 0, { r: 0.02 }); H.cyl(g, 0.12, 0.14, 0.6, m, 0, 0.12, 0, 6); H.box(g, 0.42, 0.08, 0.42, m, 0, 0.72, 0, { r: 0.015 });
    H.box(g, 0.32, 0.3, 0.32, m, 0, 0.8, 0, { r: 0.015 }); H.box(g, 0.2, 0.16, 0.34, OM.emissive(0xffcf8a, 1.6), 0, 0.87, 0, { cast: false }); H.box(g, 0.34, 0.16, 0.2, OM.emissive(0xffcf8a, 1.6), 0, 0.87, 0, { cast: false });
    H.lathe(g, [[0.01, 0], [0.42, 0], [0.4, 0.05], [0.12, 0.22], [0.01, 0.24]], m, 0, 1.1, 0, 6); H.sphere(g, 0.06, m, 0, 1.38, 0, { seg: 10 });
    c.fixture(x, 0.9 * s, z, { range: 3.5, intensity: 0.6, pool: 1.5, color: 0xffcf8a, height: 0.9 * s }); c.collider({ type: 'box', x, z, w: 0.5 * s, d: 0.5 * s, h: 1.4 * s });
  }
  function steppingStones(c, pts, size = 0.5, mat = 'stone.slate', seed = 1) { pts.forEach(([x, z], i) => H.slab(c.group, S.blob(size / 2, size * 0.42, seed + i, 0.12, 14, x, z), 0, 0.05, mat, { cast: false })); }
  function pathPts(a, b, n, wave = 0, seed = 1) { const o = []; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; o.push([a[0] + (b[0] - a[0]) * t + Math.sin(t * 6 + seed) * wave, a[1] + (b[1] - a[1]) * t + Math.cos(t * 5 + seed) * wave]); } return o; }

  // ================================================================ FOUR SEASONS
  D('garden.four-seasons', {
    name: 'Vườn bốn mùa', en: 'Four-seasons garden', desc: 'Vườn chia 4 khu theo mùa quanh quảng trường tròn có đồng hồ mặt trời: Xuân (anh đào, hoa hồng phấn), Hạ (phượng, hoa vàng/đỏ), Thu (phong lá đỏ, cỏ lau), Đông (cây trụi lá, thông, hoa trắng); viền hoàng dương cắt tỉa, lối đi đá, ghế băng.',
    size: { L: 24, W: 24, H: 8 }, min: { L: 12, W: 12 }, max: { L: 60, W: 60 },
    params: { sundial: { type: 'bool', default: true }, density: { type: 'number', default: 1, min: 0.3, max: 2, step: 0.1 } },
    materials: { path: 'paver.sandstone', plaza: 'stone.travertine', edge: 'stone.quartzite' },
    build(c) {
      const { L, W, p } = c, R = Math.min(L, W) * 0.12, pw = 1.8;
      H.slab(c.group, S.rect(pw, W), 0, 0.05, c.m.path, { cast: false }); H.slab(c.group, S.rect(L, pw), 0, 0.05, c.m.path, { cast: false });
      H.slab(c.group, S.ellipse(R, R, 64), 0, 0.07, c.m.plaza, { cast: false }); H.band(c.group, S.ellipse(R, R, 64), -0.2, 0, 0.06, 0.03, c.m.edge, { cast: false });
      if (p.sundial) { H.cyl(c.group, 0.45, 0.55, 0.8, 'stone.marble', 0, 0.07, 0, 32); H.cyl(c.group, 0.55, 0.55, 0.04, 'metal.champagne', 0, 0.87, 0, 32); const gn = new T.Shape([[0, 0], [0.5, 0], [0, 0.42]].map(q => new T.Vector2(q[0], q[1]))); const gg = new T.ExtrudeGeometry(gn, { depth: 0.02, bevelEnabled: false }); gg.translate(-0.25, 0.91, -0.01); gg.setAttribute('uv2', gg.attributes.uv); const gm = new T.Mesh(gg, OM.get('metal.champagne')); gm.castShadow = true; c.group.add(gm); c.collider({ type: 'circle', x: 0, z: 0, r: 0.55, h: 1.3 }); }
      const seasons = [
        { tree: 'tree.cherry', fl: ['flowers.pink', 'flowers.white'], q: [-1, -1] },
        { tree: 'tree.flame', fl: ['flowers.yellow', 'flowers.red'], q: [1, -1] },
        { tree: 'tree.maple', fl: ['grass.ornamental', 'flowers.red', 'shrub.croton'], q: [1, 1] },
        { tree: 'tree.winter', fl: ['flowers.white', 'shrub.boxwood'], q: [-1, 1], extra: 'tree.pine' },
      ];
      const qw = L / 2 - pw / 2 - 0.3, qd = W / 2 - pw / 2 - 0.3;
      seasons.forEach((s, i) => {
        const cx = s.q[0] * (pw / 2 + qw / 2 + 0.15), cz = s.q[1] * (pw / 2 + qd / 2 + 0.15), quad = S.rect(qw, qd, cx, cz);
        const cut = S.ellipse(R + 0.6, R + 0.6, 48);
        c.hedge(qw, 0.35, 0.45, cx, cz - s.q[1] * (qd / 2 - 0.18), 0, { colors: ['#3f6b34', '#4c7a3b'] });
        c.hedge(qd - 0.4, 0.35, 0.45, cx - s.q[0] * (qw / 2 - 0.18), cz, Math.PI / 2, { colors: ['#3f6b34', '#4c7a3b'] });
        H.slab(c.group, S.offset(quad, -0.4), 0, 0.04, 'grass.lush', { cast: false });
        const tx = cx + s.q[0] * qw * 0.12, tz = cz + s.q[1] * qd * 0.12; c.plant(s.tree, tx, tz, { scale: Math.min(0.8, qw / 12) });
        if (s.extra) { c.plant(s.extra, cx + s.q[0] * qw * 0.32, cz - s.q[1] * qd * 0.05, { scale: 0.7 }); }
        const beds = [S.blob(qw * 0.22, qd * 0.14, i * 7 + 1, 0.2, 24, cx - s.q[0] * qw * 0.18, cz - s.q[1] * qd * 0.25), S.blob(qw * 0.16, qd * 0.2, i * 7 + 2, 0.2, 24, cx - s.q[0] * qw * 0.25, cz + s.q[1] * qd * 0.2)];
        beds.forEach((b, k) => { const avoid = [{ x: 0, z: 0, r: R + 0.8 }]; if (!S.inside([0, 0], b)) bed(c, b, s.fl, Math.round(14 * p.density * qw / 10), 0.4, c.seed + i * 10 + k, { avoid }); });
        c.F.bench(c, s.q[0] * (R + 1.4) * 0.72, s.q[1] * (R + 1.4) * 0.72, Math.atan2(s.q[0], s.q[1]) + Math.PI, { back: true });
        const sign = H.textMaterial(['XUÂN', 'HẠ', 'THU', 'ĐÔNG'][i], { w: 256, h: 96, bg: '#2f3a2c', color: '#e8dcc0', font: 'Georgia, serif' });
        const sx = s.q[0] * (pw / 2 + 0.5), sz = s.q[1] * (pw / 2 + 0.5); H.box(c.group, 0.06, 0.55, 0.06, 'metal.corten', sx, 0, sz); const pl = H.box(c.group, 0.5, 0.2, 0.02, sign, sx, 0.5, sz + 0.04, { cast: false }); pl.rotation.x = -0.4;
      });
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ HERB GARDEN
  D('garden.herb', {
    name: 'Vườn thảo mộc', en: 'Herb garden', desc: 'Luống nâng bằng gỗ/thép corten xếp lưới, trồng bạc hà, húng quế, hương thảo, sả; lối sỏi giữa luống; giàn leo, bàn làm vườn có chậu, thùng hứng nước mưa, bảng tên cây, ghế băng.',
    size: { L: 12, W: 9, H: 2.5 }, min: { L: 5, W: 4 }, max: { L: 40, W: 30 },
    params: { bedMaterial: { type: 'enum', options: ['timber.cedar', 'metal.corten', 'stone.ledge'], default: 'timber.cedar' }, bedHeight: { type: 'number', default: 0.55, min: 0.25, max: 0.9, step: 0.05 } },
    materials: { path: 'ground.gravel', edge: 'metal.corten' },
    build(c) {
      const { L, W, p } = c, bh = p.bedHeight, bw = 1.2, gap = 0.9;
      H.slab(c.group, S.rect(L, W), -0.05, 0.07, c.m.path, { cast: false }); H.band(c.group, S.rect(L, W), -0.04, 0, 0, 0.06, c.m.edge, { cast: false });
      const nx = Math.max(1, Math.floor((L - 2.2 + gap) / (bw * 2 + gap))), nz = Math.max(1, Math.floor((W - 1.6 + gap) / (bw + gap))), bl = Math.min(3.2, (L - 2.2 - gap * (nx - 1)) / nx);
      const herbs = ['herb.mint', 'herb.basil', 'herb.rosemary', 'herb.lemongrass']; let k = 0;
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++, k++) {
        const x = -L / 2 + 1.2 + bl / 2 + i * (bl + gap), z = -W / 2 + 0.9 + bw / 2 + j * (bw + gap), out = S.rect(bl, bw, x, z);
        H.band(c.group, out, -0.05, 0, 0, bh, p.bedMaterial); H.slab(c.group, S.offset(out, -0.05), bh - 0.12, 0.08, 'ground.soil', { cast: false }); H.band(c.group, out, -0.08, 0.02, bh, 0.04, p.bedMaterial);
        const sp = herbs[k % 4], n = Math.max(3, Math.round(bl / 0.35)); for (let a = 0; a < n; a++) for (const b of [-0.28, 0.28]) c.plant(sp, x - bl / 2 + 0.2 + a * (bl - 0.4) / Math.max(1, n - 1) + (b > 0 ? 0.08 : 0), z + b, { y: bh - 0.04, collide: false, scale: 0.9 });
        const lab = H.textMaterial({ 'herb.mint': 'Bạc hà', 'herb.basil': 'Húng quế', 'herb.rosemary': 'Hương thảo', 'herb.lemongrass': 'Sả' }[sp], { w: 256, h: 80, bg: '#f2ead8', color: '#3d4a2c', font: 'Georgia, serif' });
        H.box(c.group, 0.03, 0.35, 0.03, 'timber.teak', x - bl / 2 + 0.12, bh - 0.1, z + bw / 2 + 0.05); const lb = H.box(c.group, 0.28, 0.09, 0.012, lab, x - bl / 2 + 0.12, bh + 0.22, z + bw / 2 + 0.07, { cast: false }); lb.rotation.x = -0.5;
        c.collider({ type: 'box', x, z, w: bl, d: bw, h: bh, kind: 'low' });
      }
      // potting bench + rain barrel + trellis
      const px = L / 2 - 0.6, pz = 0; H.box(c.group, 0.6, 0.05, 1.6, 'timber.teak', px, 0.9, pz, { r: 0.01 }); H.box(c.group, 0.55, 0.03, 1.5, 'timber.teak', px, 0.35, pz); for (const a of [-0.7, 0.7]) for (const b of [-0.25, 0.25]) H.box(c.group, 0.05, 0.9, 0.05, 'timber.teak', px + b, 0, pz + a); for (let i = 0; i < 4; i++) H.lathe(c.group, [[0.01, 0], [0.06, 0], [0.085, 0.12], [0.09, 0.13], [0.01, 0.13]], 'ceramic.#b5653f', px - 0.1, 0.95, pz - 0.55 + i * 0.36, 16); c.collider({ type: 'box', x: px, z: pz, w: 0.6, d: 1.6, h: 0.95, kind: 'low' });
      H.cyl(c.group, 0.3, 0.28, 0.85, 'timber.cedar', px, 0, pz + 1.5, 20); H.cyl(c.group, 0.31, 0.31, 0.04, 'metal.brushedSteel', px, 0.6, pz + 1.5, 20); H.cyl(c.group, 0.31, 0.31, 0.04, 'metal.brushedSteel', px, 0.2, pz + 1.5, 20); c.collider({ type: 'circle', x: px, z: pz + 1.5, r: 0.3, h: 0.9 });
      const tz = -W / 2 + 0.3; for (let i = 0; i < 4; i++) H.box(c.group, 0.08, 2.2, 0.08, 'timber.cedar', -L / 4 + i * L / 6, 0, tz); for (let r = 1; r < 6; r++) H.box(c.group, L / 2 + 0.2, 0.03, 0.03, 'timber.cedar', 0, r * 0.4, tz + 0.05); for (let i = 0; i < 5; i++) c.plant('shrub.bougainvillea', -L / 4 + i * L / 8, tz + 0.3, { scale: 0.6, collide: false });
      c.F.bench(c, -L / 2 + 0.55, 0, Math.PI / 2, { back: true });
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ ZEN GARDEN
  D('garden.zen', {
    name: 'Vườn thiền (Zen)', en: 'Zen garden', desc: 'Sỏi trắng cào vân sóng với các cụm đá “đảo”, gò rêu, đèn đá tōrō, thau đá tsukubai có ống tre chảy nước, sàn gỗ engawa để ngồi thiền, đá bước, hàng rào tre, thông tạo dáng và phong lá đỏ.',
    size: { L: 14, W: 10, H: 4 }, min: { L: 6, W: 5 }, max: { L: 40, W: 30 },
    params: { islands: { type: 'int', default: 3, min: 1, max: 6 }, deck: { type: 'bool', default: true }, fence: { type: 'bool', default: true } },
    materials: { gravel: 'ground.raked', rock: 'stone.ledge', deck: 'deck.teak', moss: 'grass.lush' },
    build(c) {
      const { L, W, p } = c, rnd = c.rnd, dd = p.deck ? 2.0 : 0, gz0 = -W / 2 + 0.3, gz1 = W / 2 - 0.3 - dd;
      const field = S.rect(L - 0.6, gz1 - gz0, 0, (gz0 + gz1) / 2);
      H.slab(c.group, field, -0.04, 0.06, c.m.gravel, { cast: false }); H.band(c.group, field, -0.02, 0.1, -0.04, 0.12, 'stone.slate', { cast: false });
      const isl = []; for (let i = 0; i < p.islands; i++) isl.push([-L / 2 + 1.8 + (L - 3.6) * (p.islands > 1 ? i / (p.islands - 1) : 0.5) + (rnd() - 0.5), (gz0 + gz1) / 2 + (i % 2 ? 1 : -1) * (gz1 - gz0) * 0.15]);
      isl.forEach(([x, z], i) => {
        const r = 0.8 + rnd() * 0.5; for (let k = 1; k <= 4; k++) H.band(c.group, S.ellipse(r + k * 0.28, (r + k * 0.28) * 0.8, 40, x, z), -0.03, 0.03, 0.02, 0.008, 'render.white', { cast: false });
        H.slab(c.group, S.blob(r * 0.85, r * 0.7, i + 4, 0.15, 24, x, z), 0.02, 0.12, c.m.moss, { cast: false, bevel: 0.05 });
        const rocks = [[x, 0.05, z, 0.9 + rnd() * 0.4, rnd() * 6], [x + r * 0.45, 0.05, z + 0.2, 0.5, rnd() * 6], [x - r * 0.4, 0.05, z - 0.25, 0.35, rnd() * 6]];
        c.F.rocks(c, rocks, { material: c.m.rock });
      });
      stoneLantern(c, L / 2 - 1.3, gz0 + 1.0, 1.0);
      // tsukubai: stone basin + bamboo spout + jet
      const tx = -L / 2 + 1.2, tz = gz1 - 0.9; H.cyl(c.group, 0.35, 0.4, 0.42, c.m.rock, tx, 0, tz, 10); H.cyl(c.group, 0.24, 0.24, 0.01, OM.plain('#2b3f3c', 0.05, 0), tx, 0.4, tz, 20); c.water && c.water(S.ellipse(0.24, 0.24, 20, tx, tz), 'fountain', 0.405, { collide: false });
      H.tube(c.group, [[tx - 0.8, 0.55, tz], [tx - 0.2, 0.55, tz]], 0.03, 'timber.grey', { curve: false, seg: 10 }); H.box(c.group, 0.06, 0.6, 0.06, 'timber.grey', tx - 0.8, 0, tz);
      c.jets([{ p: [tx - 0.2, 0.55, tz], v: [0.6, 0, 0], spread: 0.02 }], { count: 40, size: 0.03, life: 0.4 }); c.collider({ type: 'circle', x: tx, z: tz, r: 0.4, h: 0.45 });
      if (p.deck) { const dz = W / 2 - dd / 2 - 0.1; H.slab(c.group, S.rect(L - 0.6, dd - 0.2, 0, dz), 0, 0.4, c.m.deck); for (let i = 0; i < Math.round(L / 2); i++) H.box(c.group, 0.12, 0.4, 0.12, 'timber.grey', -L / 2 + 0.5 + i * (L - 1) / (Math.round(L / 2) - 1), -0.0, dz - dd / 2 + 0.12); c.collider({ type: 'poly', pts: S.rect(L - 0.6, dd - 0.2, 0, dz), h: 0.4, kind: 'floor', top: 0.4 }); for (let i = 0; i < 3; i++) { const cx = -L / 4 + i * L / 4; H.cyl(c.group, 0.22, 0.24, 0.1, 'fabric.taupe', cx, 0.4, dz, 20); } steppingStones(c, [[-L / 2 + 2.8, gz1 - 0.4], [-L / 2 + 3.3, gz1 - 1.0], [-L / 2 + 3.6, gz1 - 1.7]], 0.55, 'stone.slate', 3); }
      if (p.fence) { const fz = -W / 2 + 0.05; for (let i = 0; i < Math.round(L / 0.07); i++) H.cyl(c.group, 0.03, 0.03, 1.8 + (i % 3) * 0.02, 'timber.cedar', -L / 2 + i * 0.07, 0, fz, 7); for (const y of [0.4, 1.3]) H.tube(c.group, [[-L / 2, y, fz + 0.05], [L / 2, y, fz + 0.05]], 0.02, 'fabric.charcoal', { curve: false, seg: 6 }); c.collider({ type: 'box', x: 0, z: fz, w: L, d: 0.1, h: 1.8 }); }
      c.plant('tree.pine', L / 2 - 1.2, gz1 - 0.8, { scale: 0.55 }); c.plant('tree.maple', -L / 2 + 0.8, gz0 + 0.9, { scale: 0.55 }); c.plant('bamboo', L / 2 - 0.4, gz0 + 0.5, { scale: 0.7, collide: false });
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ BONDING GARDEN
  D('garden.bonding', {
    name: 'Vườn gắn kết', en: 'Bonding garden', desc: 'Không gian gia đình: đường hầm vòm hoa giấy dẫn vào, ghế xích đu đôi, ghế tròn bao quanh gốc cây lớn, bãi cỏ picnic, bồn hoa, đèn bollard dọc lối.',
    size: { L: 18, W: 12, H: 5 }, min: { L: 9, W: 7 }, max: { L: 40, W: 30 },
    params: { tunnel: { type: 'bool', default: true }, swing: { type: 'bool', default: true } },
    materials: { path: 'brick.terracotta', lawn: 'grass.lush', frame: 'powder.charcoal', wood: 'timber.teak' },
    build(c) {
      const { L, W, p } = c;
      H.slab(c.group, S.roundRect(L, W, 1.2), -0.04, 0.06, c.m.lawn, { cast: false });
      const path = S.ribbon([[-L / 2 + 0.2, 0], [-L / 4, 0.4], [0, 0], [L / 4 - 2.2, -W / 4 + 0.6]], 1.6); H.slab(c.group, path.outline, 0, 0.07, c.m.path, { cast: false });
      if (p.tunnel) { const n = 6, tx0 = -L / 2 + 0.8; for (let i = 0; i < n; i++) { const x = tx0 + i * 0.9, z = 0.06 * Math.sin(i); const arc = []; for (let k = 0; k <= 12; k++) { const a = Math.PI * k / 12; arc.push([x, 0.0 + Math.sin(a) * 2.4, z + Math.cos(a) * 1.2]); } H.tube(c.group, arc, 0.03, c.m.frame, { seg: 8 }); for (const s of [-1, 1]) c.collider({ type: 'circle', x, z: z + s * 1.2, r: 0.08, h: 2.4 }); } for (const s of [-1, 0, 1]) H.tube(c.group, [[tx0, 2.4 * (s ? 0.75 : 1), s * 0.8], [tx0 + (n - 1) * 0.9, 2.4 * (s ? 0.75 : 1), s * 0.8]], 0.015, c.m.frame, { curve: false }); for (let i = 0; i < n; i++) for (const s of [-1, 1]) if (i % 2 === 0) c.plant('shrub.bougainvillea', tx0 + i * 0.9, s * 1.5, { scale: 0.5, collide: false }); }
      const tx = L / 4, tz = -W / 4 + 0.3; c.plant('tree.banyan', tx, tz, { scale: 0.5 });
      const n = 10, R = 1.4; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; const sb = H.box(c.group, 0.82, 0.05, 0.4, c.m.wood, tx + Math.cos(a) * R, 0.44, tz + Math.sin(a) * R, { r: 0.012 }); sb.rotation.y = -a + Math.PI / 2; const bk = H.box(c.group, 0.88, 0.4, 0.04, c.m.wood, tx + Math.cos(a) * (R + 0.2), 0.5, tz + Math.sin(a) * (R + 0.2), { r: 0.01 }); bk.rotation.y = -a + Math.PI / 2; H.box(c.group, 0.05, 0.44, 0.3, c.m.frame, tx + Math.cos(a) * R, 0, tz + Math.sin(a) * R, { rotY: -a }); }
      c.collider({ type: 'circle', x: tx, z: tz, r: R + 0.3, h: 0.9, kind: 'low' });
      if (p.swing) { const sx = L / 4, sz = W / 2 - 1.6, g = new T.Group(); g.position.set(sx, 0, sz); g.rotation.y = Math.PI; c.group.add(g); for (const s of [-1, 1]) for (const k of [-1, 1]) H.tube(g, [[s * 1.2, 0, k * 0.7], [s * 1.1, 2.3, 0]], 0.05, c.m.wood, { curve: false, seg: 10 }); H.box(g, 2.5, 0.14, 0.14, c.m.wood, 0, 2.25, 0, { r: 0.015 }); for (const s of [-0.75, 0.75]) H.tube(g, [[s, 2.25, 0], [s, 0.95, 0]], 0.008, 'metal.brushedSteel', { curve: false, seg: 4 }); H.box(g, 1.6, 0.06, 0.55, c.m.wood, 0, 0.45, 0, { r: 0.015 }); H.box(g, 1.6, 0.5, 0.05, c.m.wood, 0, 0.5, -0.27, { r: 0.01 }); for (const s of [-1, 1]) H.box(g, 0.05, 0.3, 0.55, c.m.wood, s * 0.8, 0.5, 0); H.box(g, 1.5, 0.08, 0.5, 'fabric.terracotta', 0, 0.51, 0.02, { r: 0.03 }); c.collider({ type: 'box', x: sx, z: sz, w: 2.6, d: 1.5, h: 2.3, kind: 'low' }); }
      c.F.picnicTable(c, -L / 6, W / 2 - 2.0, 0.2);
      for (let i = 0; i < 4; i++) c.F.bollard(c, -L / 2 + 1 + i * L / 6, 1.2, 0);
      bed(c, S.blob(2.2, 1.0, 5, 0.25, 24, L / 2 - 2.6, W / 2 - 1.2), ['flowers.pink', 'flowers.yellow', 'flowers.white'], 18, 0.35, c.seed + 3);
      bed(c, S.blob(2.0, 0.9, 6, 0.25, 24, -L / 2 + 2.6, -W / 2 + 1.2), ['flowers.purple', 'grass.ornamental'], 14, 0.4, c.seed + 4);
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ RELAXATION GARDEN
  D('garden.relax', {
    name: 'Vườn thư giãn', en: 'Relaxation garden', desc: 'Lối đi uốn lượn qua bãi cỏ, võng giữa cột gỗ, ghế nằm thư giãn, bát nước sủi đá (bubbler), bồn cỏ lau và cây hương thơm (hoa sứ, oải hương), ghế băng hướng nước, đèn hắt chân cây.',
    size: { L: 18, W: 12, H: 5 }, min: { L: 8, W: 6 }, max: { L: 40, W: 30 },
    params: { hammocks: { type: 'int', default: 2, min: 0, max: 4 }, loungers: { type: 'int', default: 2, min: 0, max: 6 }, bubbler: { type: 'bool', default: true } },
    materials: { lawn: 'grass.lush', path: 'stone.quartzite', bowl: 'stone.marble' },
    build(c) {
      const { L, W, p } = c;
      H.slab(c.group, S.roundRect(L, W, 1.5), -0.04, 0.06, c.m.lawn, { cast: false });
      const rib = S.ribbon([[-L / 2 + 0.3, -W / 4], [-L / 6, W / 6], [L / 6, -W / 8], [L / 2 - 0.3, W / 4]], 1.3); H.slab(c.group, rib.outline, 0, 0.07, c.m.path, { cast: false });
      for (let i = 0; i < p.hammocks; i++) {
        const x = -L / 2 + 2.5 + i * 3.6, z = -W / 2 + 1.6, span = 3.2, g = new T.Group(); g.position.set(x, 0, z); c.group.add(g);
        for (const s of [-1, 1]) { H.cyl(g, 0.09, 0.1, 2.0, 'timber.teak', s * span / 2, 0, 0, 12); c.collider({ type: 'circle', x: x + s * span / 2, z, r: 0.12, h: 2 }); }
        const N = 14, pos = [], idx = [], uv = []; for (let a = 0; a <= N; a++) for (let b = 0; b <= 4; b++) { const t = a / N, w = 0.45 * Math.min(1, Math.sin(Math.PI * t) * 2.4) + 0.03, zz = (b / 4 - 0.5) * 2 * w, sag = 1.3 - Math.sin(Math.PI * t) * 0.6 + Math.pow(zz / 0.45, 2) * 0.12; pos.push((t - 0.5) * (span - 0.6), sag, zz); uv.push(t * 4, b / 4); }
        for (let a = 0; a < N; a++) for (let b = 0; b < 4; b++) { const k = a * 5 + b; idx.push(k, k + 5, k + 1, k + 1, k + 5, k + 6); }
        const hg = new T.BufferGeometry(); hg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); hg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); hg.setAttribute('uv2', hg.attributes.uv); hg.setIndex(idx); hg.computeVertexNormals();
        const hm = OM.get(['fabric.terracotta', 'fabric.sand', 'fabric.olive', 'fabric.navy'][i % 4]).clone(); hm.side = T.DoubleSide; const mesh = new T.Mesh(hg, hm); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
        for (const s of [-1, 1]) H.tube(g, [[s * span / 2, 1.75, 0], [s * (span / 2 - 0.3), 1.35, 0]], 0.008, 'fabric.sand', { curve: false, seg: 4 });
      }
      for (let i = 0; i < p.loungers; i++) c.F.lounger(c, L / 2 - 1.5 - i * 1.1, W / 2 - 2.4, Math.PI, {});
      if (p.bubbler) { const bx = L / 8, bz = W / 4 + 0.4; H.lathe(c.group, [[0.01, 0], [0.5, 0.0], [0.75, 0.35], [0.8, 0.5], [0.72, 0.52], [0.01, 0.4]], c.m.bowl, bx, 0, bz, 40); c.water(S.ellipse(0.72, 0.72, 40, bx, bz), 'fountain', 0.49, { collide: false }); c.jets([{ p: [bx, 0.5, bz], v: [0, 1.4, 0], spread: 0.25 }], { count: 60, size: 0.04, life: 0.5 }); c.F.rocks(c, [[bx - 0.9, 0, bz + 0.3, 0.4, 1], [bx + 0.95, 0, bz - 0.2, 0.32, 2]], { material: 'stone.ledge' }); c.collider({ type: 'circle', x: bx, z: bz, r: 0.8, h: 0.55 }); c.F.bench(c, bx, bz + 1.8, Math.PI, { back: true }); c.F.uplight(c, bx - 0.85, bz - 0.7, {}); }
      bed(c, S.blob(2.4, 1.2, 9, 0.25, 24, -L / 2 + 2.8, W / 2 - 1.5), ['grass.ornamental', 'flowers.purple'], 16, 0.45, c.seed + 9);
      bed(c, S.blob(1.6, 1.0, 10, 0.25, 24, L / 2 - 2.0, -W / 2 + 1.4), ['flowers.white', 'grass.tuft'], 12, 0.4, c.seed + 10);
      c.plant('tree.frangipani', -L / 2 + 1.2, W / 2 - 1.0, {}); c.plant('tree.frangipani', L / 2 - 1.0, -W / 2 + 1.0, { scale: 0.9 }); c.plant('tree.olive', 0, -W / 2 + 1.0, { scale: 0.8 });
      return { footprint: S.rect(L, W) };
    },
  });
})(window);
