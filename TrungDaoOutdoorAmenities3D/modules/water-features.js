/*
 * modules/water-features.js — landscape water (water.*): lotus pond, aquarium/koi pond, art bubbler fountain, stream.
 */
(function (global) {
  'use strict';
  const T = THREE, TD = global.TDOA, H = TD.helpers, S = TD.shapes, OM = global.OutdoorMaterials;
  const D = (id, def) => TD.define(id, Object.assign({ category: 'Mặt nước & hồ bơi' }, def));

  // natural pond basin: sloped earth/pebble bottom, rock edge, water; returns outline
  function pond(c, out, { depth = 0.8, wy = -0.15, preset = 'pond', bottom = 'ground.pebble', clarity = 0.35, tint = 0x2a4a34, rocks = true } = {}) {
    const uw = s => c.underwater(s, { waterY: wy, tint, clarity });
    // dished bottom: tessellate the outline and push vertices down towards the middle
    const xs = out.map(p => p[0]), zs = out.map(p => p[1]), L = Math.max(...xs) - Math.min(...xs), W = Math.max(...zs) - Math.min(...zs);
    const g = new T.PlaneGeometry(L + 1, W + 1, Math.ceil(L / 0.6), Math.ceil(W / 0.6)); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, keep = [];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.min(1, Math.hypot(x / (L / 2), z / (W / 2))); p.setY(i, wy - depth * (1 - r * r) - 0.05); }
    const idx = g.index.array, ni = []; for (let i = 0; i < idx.length; i += 3) { const a = idx[i], b = idx[i + 1], d = idx[i + 2]; if (S.inside([(p.getX(a) + p.getX(b) + p.getX(d)) / 3, (p.getZ(a) + p.getZ(b) + p.getZ(d)) / 3], S.offset(out, 0.25))) ni.push(a, b, d); }
    g.setIndex(ni); g.computeVertexNormals(); OM.uv.planar(g, 'y'); const m = new T.Mesh(g, uw(bottom)); m.receiveShadow = true; c.group.add(m);
    H.band(c.group, out, 0, 0.35, wy - depth - 0.2, depth + 0.2 - wy - 0.04 + 0.0, uw('ground.soil'), { cast: false });
    c.water(out, preset, wy, { depth });
    c.excavate(S.offset(out, 0.36));
    if (rocks) c.F.rockEdge(c, S.offset(out, 0.12), { size: 0.42, y: 0.02, material: 'stone.slate' });
    return out;
  }

  D('water.lotus-pond', {
    name: 'Hồ sen', en: 'Lotus pond', desc: 'Hồ tự nhiên nước xanh rêu, lá và hoa sen nhiều tầng, súng, cói giấy ven bờ, bờ đá cuội, cầu gỗ zíc-zắc và sàn ngắm.',
    size: { L: 22, W: 14, H: 1.5 }, min: { L: 6, W: 5 }, max: { L: 120, W: 80 },
    params: { coverage: { type: 'number', default: 0.45, min: 0.05, max: 0.9, label: 'Mật độ sen' }, bridge: { type: 'bool', default: true, label: 'Cầu zíc-zắc' }, deck: { type: 'bool', default: true, label: 'Sàn ngắm' } },
    materials: { deck: 'deck.ipe', rail: 'timber.ipe', edge: 'ground.pebble' },
    build(c) {
      const { L, W, p } = c, out = S.blob(L / 2 - 0.6, W / 2 - 0.6, c.seed + 3, 0.16, 72), wy = -0.15;
      pond(c, out, { depth: 0.8, wy, preset: 'lotus' });
      H.band(c.group, out, 0.35, 0.9, -0.03, 0.05, c.m.edge, { cast: false });
      const inner = S.offset(out, -0.8), n = Math.round(L * W * 0.12 * p.coverage);
      S.scatter(inner, n, 1.3, c.seed).forEach(([x, z], i) => c.plant(i % 4 === 3 ? 'aquatic.waterlily' : 'aquatic.lotus', x, z, { y: wy, scale: 0.9 + c.rnd() * 0.5, collide: false }));
      S.scatter(S.offset(out, -0.25), Math.round((L + W) * 0.4), 1.6, c.seed + 4).filter(([x, z]) => !S.inside([x, z], S.offset(out, -0.9))).forEach(([x, z]) => c.plant('aquatic.papyrus', x, z, { y: wy, collide: false }));
      if (p.bridge) {                                                    // zig-zag boardwalk across the pond
        const pts = [[-L / 2 + 0.3, -W * 0.1], [-L * 0.22, -W * 0.1], [-L * 0.22, W * 0.12], [L * 0.12, W * 0.12], [L * 0.12, -W * 0.05], [L / 2 - 0.3, -W * 0.05]];
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), rot = -Math.atan2(b[1] - a[1], b[0] - a[0]), g = new T.Group(); g.position.set((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2); g.rotation.y = rot; c.group.add(g);
          H.box(g, len + 1.6, 0.06, 1.6, c.m.deck, 0, 0.18, 0, { r: 0.005 });
          for (let k = 0; k <= Math.ceil(len / 1.8); k++) for (const sz of [-0.7, 0.7]) H.cyl(g, 0.07, 0.07, 1.4, 'timber.ipe', -len / 2 + k * len / Math.ceil(len / 1.8), wy - 1.0, sz, 10);
          for (const sz of [-0.76, 0.76]) { for (let k = 0; k <= Math.ceil(len / 1.5); k++) H.box(g, 0.07, 0.85, 0.07, c.m.rail, -len / 2 + k * len / Math.ceil(len / 1.5), 0.24, sz, { r: 0.008 }); H.box(g, len + 0.07, 0.06, 0.1, c.m.rail, 0, 1.06, sz, { r: 0.01 }); }
          c.collider({ type: 'box', x: g.position.x, z: g.position.z, w: len + 1.6, d: 1.6, h: 0.24, rot, kind: 'walkable' });
        }
      }
      if (p.deck) { const dz = W / 2 - 1.6; H.boxMM(c.group, -2.5, 0.12, dz - 1.2, 2.5, 0.2, dz + 1.4, c.m.deck); for (let k = 0; k < 3; k++) c.F.bench(c, -1.8 + k * 1.8, dz + 0.9, Math.PI, { back: false, length: 1.5, y: 0.2 }); c.collider({ type: 'box', x: 0, z: dz + 0.1, w: 5, d: 2.6, h: 0.2, kind: 'walkable' }); }
      c.F.uplight(c, -L * 0.3, W * 0.35); c.F.uplight(c, L * 0.3, -W * 0.35);
      return { footprint: out.map(q => [q[0] * 1.06, q[1] * 1.06]) };
    },
  });

  D('water.koi-pond', {
    name: 'Hồ thủy sinh – cá Koi', en: 'Aquatic koi pond', desc: 'Hồ nước trong nhìn thấy đáy sỏi, cá koi bơi (hoạt ảnh), thác đá nhỏ, cây thủy sinh, ghềnh đá, đèn ngầm và bậc đá bước qua.',
    size: { L: 16, W: 10, H: 2.2 }, min: { L: 5, W: 4 }, max: { L: 60, W: 40 },
    params: { fish: { type: 'int', default: 18, min: 0, max: 80 }, waterfall: { type: 'bool', default: true }, steppingStones: { type: 'bool', default: true } },
    materials: { bottom: 'ground.pebble', rock: 'stone.slate' },
    build(c) {
      const { L, W, p } = c, out = S.blob(L / 2 - 0.5, W / 2 - 0.5, c.seed + 8, 0.18, 72), wy = -0.12, depth = 0.9;
      pond(c, out, { depth, wy, preset: 'koi', bottom: c.mats.bottom, clarity: 0.85, tint: 0x2c6a62 });
      // underwater rocks + plants
      S.scatter(S.offset(out, -0.8), Math.round(L * W / 18), 1.4, c.seed).forEach(([x, z], i) => { if (i % 2) c.F.rocks(c, [[x, wy - depth * 0.7, z, 0.35 + c.rnd() * 0.3]], { material: c.underwater(c.mats.rock, { waterY: wy, clarity: 0.85, tint: 0x2c6a62 }) }); else c.plant('fern', x, z, { y: wy - depth * 0.75, scale: 0.8, collide: false }); });
      c.plant('aquatic.waterlily', L * 0.15, W * 0.1, { y: wy, collide: false }); c.plant('aquatic.papyrus', -L * 0.35, -W * 0.25, { y: wy, collide: false });
      if (p.waterfall) {                                                 // stacked rocks + spill sheet
        const fx = -L / 2 + 1.4, fz = 0;
        c.F.rocks(c, [[fx - 0.6, 0, fz, 1.1], [fx - 0.4, 0.8, fz - 0.6, 0.8], [fx - 0.5, 0.9, fz + 0.6, 0.75], [fx - 0.9, 1.4, fz, 0.7], [fx + 0.2, 0.1, fz - 1.1, 0.6], [fx + 0.2, 0.1, fz + 1.1, 0.55]], { material: c.mats.rock, collide: true, flat: 0.75 });
        H.box(c.group, 0.9, 0.06, 0.7, c.mats.rock, fx + 0.05, 1.18, fz, { r: 0.02 });
        const sh = c.sheet(0.75, 1.32, { speed: 1.8, opacity: 0.7 }); if (sh) { sh.position.set(fx + 0.5, 0.5, fz); sh.rotation.y = Math.PI / 2; }
        c.jets([{ p: [fx + 0.5, wy + 0.02, fz], v: [0.3, 0.6, 0], spread: 0.6 }], { count: 60, size: 0.05 });
      }
      if (p.steppingStones) { const n = 7; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; H.cyl(c.group, 0.33, 0.36, depth + 0.1, 'paver.basalt', L * 0.15 + Math.sin(i) * 0.4, wy - depth + 0.0, -W / 2 + 0.3 + t * (W - 0.6), 20); } }
      // koi: instanced, animated along looping paths (cheap JS matrices, ≤ 80 fish)
      if (p.fish > 0) {
        const body = new T.SphereGeometry(0.1, 12, 8); body.scale(2.6, 0.75, 0.95); const tail = new T.ConeGeometry(0.08, 0.18, 6); tail.rotateZ(Math.PI / 2); tail.scale(1, 1, 0.25); tail.translate(-0.33, 0, 0);
        const geo = T.BufferGeometryUtils.mergeBufferGeometries([body.toNonIndexed(), tail.toNonIndexed()]); geo.setAttribute('uv2', geo.attributes.uv);
        const mat = OM.plain(0xffffff, 0.35), im = H.instanced(c.group, geo, mat, Array.from({ length: p.fish }, () => new T.Matrix4()), { cast: false });
        const pal = [0xe8642c, 0xf2f0ea, 0xd8442a, 0xf0a030, 0x2a2a2a, 0xf6e6c8]; const fish = [];
        for (let i = 0; i < p.fish; i++) { im.setColorAt(i, new T.Color(pal[i % pal.length]).convertSRGBToLinear()); fish.push({ cx: (c.rnd() - 0.5) * L * 0.35, cz: (c.rnd() - 0.5) * W * 0.3, rx: L * (0.12 + c.rnd() * 0.15), rz: W * (0.1 + c.rnd() * 0.15), sp: (0.15 + c.rnd() * 0.2) * (c.rnd() < 0.5 ? -1 : 1), ph: c.rnd() * 6.28, y: wy - 0.15 - c.rnd() * 0.35, s: 0.7 + c.rnd() * 0.7 }); }
        im.instanceColor.needsUpdate = true; im.frustumCulled = false; const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), sc = new T.Vector3();
        const W8 = c.engine && c.engine.water;
        im.onBeforeRender = () => { const t = W8 ? W8.time.value : performance.now() / 1000; fish.forEach((f, i) => { const a = f.ph + t * f.sp / Math.max(f.rx, f.rz) * 2; v.set(f.cx + Math.cos(a) * f.rx, f.y + Math.sin(t * 0.7 + i) * 0.05, f.cz + Math.sin(a) * f.rz); const dx = -Math.sin(a) * f.rx * Math.sign(f.sp), dz = Math.cos(a) * f.rz * Math.sign(f.sp); e.set(0, Math.atan2(-dz, dx) + Math.sin(t * 6 + i) * 0.12, 0); q.setFromEuler(e); sc.setScalar(f.s); im.setMatrixAt(i, m4.compose(v, q, sc)); }); im.instanceMatrix.needsUpdate = true; };
      }
      c.F.uplight(c, L * 0.32, W * 0.3, { color: 0xcfe8ff });
      return { footprint: out.map(q => [q[0] * 1.06, q[1] * 1.06]) };
    },
  });

  D('water.fountain-art', {
    name: 'Hồ sủi nghệ thuật', en: 'Art bubbler fountain', desc: 'Hồ hình học viền đá granite, các vòi sủi bọt, vòi vòm, cột nước trung tâm, ánh sáng đổi màu ban đêm, đáy đá đen tạo gương.',
    size: { L: 16, W: 10, H: 3 }, min: { L: 4, W: 3 }, max: { L: 60, W: 40 },
    params: { shape: { type: 'enum', default: 'rect', options: ['rect', 'round', 'oval'] }, pattern: { type: 'enum', default: 'grid', options: ['grid', 'ring', 'arc', 'center'] }, jetHeight: { type: 'number', default: 1.2, min: 0.3, max: 6 }, nightColors: { type: 'bool', default: true } },
    materials: { coping: 'paver.granite', tile: 'mosaic.black' },
    build(c) {
      const { L, W, p } = c, out = p.shape === 'round' ? S.ellipse(Math.min(L, W) / 2 - 0.4, Math.min(L, W) / 2 - 0.4, 64) : p.shape === 'oval' ? S.ellipse(L / 2 - 0.4, W / 2 - 0.4, 64) : S.roundRect(L - 0.8, W - 0.8, 0.3);
      const wy = 0.32, uw = s => c.underwater(s, { waterY: wy, tint: 0x203a48, clarity: 0.75 });
      H.band(c.group, out, 0, 0.4, 0, 0.42, c.m.coping, { bevel: 0.015 });
      H.slab(c.group, out, -0.05, 0.05, uw(c.mats.tile), { cast: false });
      c.water(out, 'fountain', wy, { depth: 0.37, lit: true });
      c.collider({ type: 'poly', pts: S.offset(out, 0.4), h: 0.42, kind: 'solid' });
      const jets = [], v0 = Math.sqrt(2 * 9.81 * p.jetHeight), xs = out.map(q => q[0]), zs = out.map(q => q[1]), hl = (Math.max(...xs) - Math.min(...xs)) / 2 - 0.6, hw = (Math.max(...zs) - Math.min(...zs)) / 2 - 0.6;
      const nozzle = (x, z) => H.cyl(c.group, 0.06, 0.08, 0.06, 'metal.brushedSteel', x, wy - 0.05, z, 12);
      if (p.pattern === 'grid') { const nx = Math.max(2, Math.round(hl / 1.2)), nz = Math.max(1, Math.round(hw / 1.2)); for (let i = -nx; i <= nx; i++) for (let j = -nz; j <= nz; j++) { const x = i * hl / nx, z = j * hw / Math.max(1, nz); jets.push({ p: [x, wy, z], v: [0, v0 * (0.6 + 0.4 * ((i + j) % 2 === 0 ? 1 : 0.6)), 0], spread: 0.05 }); nozzle(x, z); } }
      if (p.pattern === 'ring' || p.pattern === 'center') { const n = p.pattern === 'ring' ? 16 : 0; for (let i = 0; i < n; i++) { const a = i / n * 6.283; const x = Math.cos(a) * hl * 0.8, z = Math.sin(a) * hw * 0.8; jets.push({ p: [x, wy, z], v: [-Math.cos(a) * 0.9, v0 * 0.8, -Math.sin(a) * 0.9 * hw / hl], spread: 0.03 }); nozzle(x, z); } jets.push({ p: [0, wy, 0], v: [0, v0 * 1.6, 0], spread: 0.04 }); nozzle(0, 0); }
      if (p.pattern === 'arc') { const n = Math.max(4, Math.round(hl * 2 / 0.9)); for (let i = 0; i < n; i++) { const x = -hl + i * 2 * hl / (n - 1); for (const s of [-1, 1]) { jets.push({ p: [x, wy, s * hw], v: [0, v0 * 0.75, -s * Math.min(hw * 1.5, 2.2)], spread: 0.02 }); nozzle(x, s * hw); } } }
      c.jets(jets, { count: jets.length > 40 ? 45 : 80, size: 0.07 });
      const bub = []; for (const j of jets) bub.push({ p: [j.p[0], wy, j.p[2]], v: [0, 0.9, 0], spread: 0.9 }); c.jets(bub, { count: 14, size: 0.06, life: 0.3 });
      // underwater colour lights
      const cols = p.nightColors ? [0x5ab0ff, 0xff6ab4, 0x7cffc4, 0xffd26a] : [0xbfe4ff];
      jets.slice(0, 12).forEach((j, i) => { H.cyl(c.group, 0.09, 0.09, 0.02, OM.emissive(cols[i % cols.length], 2.4), j.p[0] + 0.25, 0.0, j.p[2], 14); c.fixture(j.p[0], 0.6, j.p[2], { color: cols[i % cols.length], intensity: 0.8, range: 5, up: true, pool: 0 }); });
      return { footprint: S.offset(out, 0.4) };
    },
  });

  D('water.stream', {
    name: 'Suối cảnh quan', en: 'Landscape stream', desc: 'Dòng suối uốn lượn hạ bậc (ghềnh tràn), lòng sỏi, bờ đá tảng, cây ven suối, cầu gỗ nhỏ. Truyền params.path để đi theo tuyến thực.',
    size: { L: 30, W: 8, H: 1.5 }, min: { L: 6, W: 2.5 }, max: { L: 300, W: 30 },
    params: { width: { type: 'number', default: 2.2, min: 0.8, max: 8 }, drops: { type: 'int', default: 3, min: 0, max: 8, label: 'Số bậc ghềnh' }, path: { type: 'string', default: '' }, bridge: { type: 'bool', default: true } },
    materials: { bed: 'ground.pebble', rock: 'stone.slate' },
    build(c) {
      const { L, W, p } = c; let pts;
      try { pts = p.path ? JSON.parse(p.path) : null; } catch (e) { pts = null; }
      pts = pts || Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [-L / 2 + 0.5 + (L - 1) * t, Math.sin(t * 5.2) * (W / 2 - p.width / 2 - 0.6)]; });
      const n = p.drops + 1, rib = S.ribbon(pts, q => p.width * (0.8 + 0.4 * Math.sin(q * 9) ** 2)), C = rib.center, seg = Math.ceil(C.length / n);
      // split the ribbon into terraces stepping down from upstream (+0) to downstream (-0.25 per drop)
      for (let k = 0; k < n; k++) {
        const i0 = k * seg, i1 = Math.min(C.length - 1, (k + 1) * seg); if (i1 <= i0) break;
        const sub = S.ribbon(C.slice(i0, i1 + 1), p.width, false), wy = -0.1 - k * 0.22;
        H.slab(c.group, sub.outline, wy - 0.4, 0.05, c.underwater(c.mats.bed, { waterY: wy, tint: 0x3a5a48, clarity: 0.8 }), { cast: false });
        H.band(c.group, sub.outline, 0, 0.3, wy - 0.45, 0.45 + Math.abs(wy) - 0.02, c.underwater('ground.soil', { waterY: wy }), { cast: false });
        c.water(sub.outline, 'stream', wy, { depth: 0.4, flow: [0.4, 0] });
        c.excavate(S.offset(sub.outline, 0.32));
        if (k > 0) { const q = C[i0], a = C[Math.max(0, i0 - 1)], b = C[Math.min(C.length - 1, i0 + 1)], rot = Math.atan2(b[1] - a[1], b[0] - a[0]); const sh = c.sheet(p.width * 0.9, 0.24, { speed: 2.2, opacity: 0.75 }); if (sh) { sh.position.set(q[0], wy + 0.11, q[1]); sh.rotation.y = -rot + Math.PI / 2; } c.jets([{ p: [q[0], wy, q[1]], v: [0, 0.5, 0], spread: 1.2 }], { count: 40, size: 0.05, life: 0.35 }); c.F.rocks(c, [[q[0] - Math.sin(rot) * p.width * 0.55, wy + 0.1, q[1] + Math.cos(rot) * p.width * 0.55, 0.5], [q[0] + Math.sin(rot) * p.width * 0.55, wy + 0.1, q[1] - Math.cos(rot) * p.width * 0.55, 0.45]], { material: c.mats.rock }); }
      }
      c.F.rockEdge(c, rib.outline, { size: 0.38, spacing: 0.9, y: 0.0, material: c.mats.rock });
      S.scatter(S.offset(S.rect(L, W), -0.5), Math.round(L * 0.8), 1.6, c.seed).filter(q => !S.inside(q, S.offset(rib.outline, 0.6))).forEach((q, i) => c.plant(['fern', 'grass.ornamental', 'shrub.boxwood', 'aquatic.papyrus', 'flowers.white'][i % 5], q[0], q[1], { collide: false, scale: 0.8 + c.rnd() * 0.4 }));
      if (p.bridge) { const q = C[Math.floor(C.length * 0.5)], a = C[Math.floor(C.length * 0.5) - 1], rot = Math.atan2(q[1] - a[1], q[0] - a[0]), g = new T.Group(); g.position.set(q[0], 0, q[1]); g.rotation.y = -rot; c.group.add(g);
        const span = p.width + 1.6; for (let i = 0; i < 9; i++) { const t = i / 8 - 0.5; H.box(g, 1.5, 0.05, span / 9 + 0.01, 'deck.ipe', 0, 0.12 + 0.25 * (1 - 4 * t * t), t * span, { rotX: -t * 0.5 }); }
        for (const sx of [-0.72, 0.72]) H.tube(g, Array.from({ length: 9 }, (_, i) => { const t = i / 8 - 0.5; return [sx, 1.0 + 0.25 * (1 - 4 * t * t), t * span]; }), 0.035, 'timber.ipe');
        for (const sx of [-0.72, 0.72]) for (const t of [-0.5, 0, 0.5]) H.box(g, 0.07, 0.9, 0.07, 'timber.ipe', sx, 0.12 + 0.25 * (1 - 4 * t * t), t * span);
      }
      return { footprint: S.rect(L, W) };
    },
  });
  TD.pond = pond;
})(window);
