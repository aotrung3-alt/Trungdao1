/*
 * modules/landscape.js — lawns, walkways, bike paths, bike parking and planting modules (landscape.*, plant.*).
 * Path-type modules accept params.path = JSON array of local [x,z] points (metres, inside L×W); without it a
 * gentle S-curve along the length is generated.
 */
(function (global) {
  'use strict';
  const T = THREE, TD = global.TDOA, H = TD.helpers, S = TD.shapes, OM = global.OutdoorMaterials, VEG = global.Vegetation;
  const D = (id, def) => TD.define(id, Object.assign({ category: 'Cảnh quan & giao thông nội bộ' }, def));
  const TREES = ['tree.raintree', 'tree.banyan', 'tree.lagerstroemia', 'tree.frangipani', 'tree.cherry', 'tree.flame', 'tree.maple', 'tree.winter', 'tree.olive', 'tree.pine', 'tree.cypress', 'tree.saodo', 'palm.royal', 'palm.coconut', 'palm.fan', 'bamboo'];
  const GROUND = Object.keys(VEG.species).filter(k => !TREES.includes(k));
  function pathPts(c) {
    if (c.p.path) { try { const p = typeof c.p.path === 'string' ? JSON.parse(c.p.path) : c.p.path; if (p.length >= 2) return p; } catch (e) { console.warn('[TDOA] bad path param'); } }
    const L = c.L, W = c.W, a = c.p.curve != null ? c.p.curve : 0.25, n = 6;
    return Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [-L / 2 + L * t, Math.sin(t * Math.PI * 2) * (W / 2) * a]; });
  }
  // edging strip along both sides of a ribbon
  function edges(c, rib, mat, h = 0.04, w = 0.06) {
    const n = rib.outline.length / 2, Lside = rib.outline.slice(0, n), Rside = rib.outline.slice(n).reverse();
    for (const side of [Lside, Rside]) H.tube(c.group, side.map(p => [p[0], h / 2, p[1]]), w / 2, mat, { curve: false, seg: 4, cast: false });
  }

  D('landscape.lawn', {
    name: 'Thảm cỏ / bãi cỏ trung tâm', en: 'Lawn', desc: 'Thảm cỏ có viền thép, gờ cỏ, bụi cỏ 3D gần mặt đất (khi đi bộ) và cây bóng mát tùy chọn.',
    size: { L: 30, W: 20, H: 0.1 }, min: { L: 4, W: 4 }, max: { L: 200, W: 200 },
    params: { shape: { type: 'enum', default: 'organic', options: ['organic', 'rect', 'oval'] }, trees: { type: 'int', default: 3, min: 0, max: 40, label: 'Số cây bóng mát' },
      species: { type: 'enum', default: 'tree.raintree', options: TREES }, tufts: { type: 'number', default: 1, min: 0, max: 3, label: 'Mật độ bụi cỏ 3D' }, mound: { type: 'number', default: 0.25, min: 0, max: 1.2, label: 'Gò đồi (m)' } },
    materials: { ground: 'grass.lawn', edging: 'metal.corten' },
    build(c) {
      const { L, W, p } = c, out = p.shape === 'rect' ? S.roundRect(L, W, 0.6) : p.shape === 'oval' ? S.ellipse(L / 2, W / 2, 72) : S.blob(L / 2, W / 2, c.seed, 0.14, 72);
      // gently domed lawn surface
      const shape = new T.Shape(out.map(q => new T.Vector2(q[0], -q[1]))), g = new T.ShapeGeometry(shape, 24);
      const tess = new T.PlaneGeometry(L, W, Math.min(80, Math.ceil(L / 1.2)), Math.min(80, Math.ceil(W / 1.2))); tess.rotateX(-Math.PI / 2);
      const pos = tess.attributes.position, keep = [];
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), r = Math.min(1, Math.hypot(x / (L / 2), z / (W / 2))); pos.setY(i, 0.02 + p.mound * Math.pow(Math.cos(r * Math.PI / 2), 2)); }
      tess.computeVertexNormals(); OM.uv.planar(tess, 'y');
      // clip the tessellated dome to the outline by discarding triangles whose centroid is outside
      const idx = tess.index.array, nidx = [];
      for (let i = 0; i < idx.length; i += 3) { const a = idx[i], b = idx[i + 1], d = idx[i + 2], cx = (pos.getX(a) + pos.getX(b) + pos.getX(d)) / 3, cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(d)) / 3; if (S.inside([cx, cz], out)) nidx.push(a, b, d); }
      tess.setIndex(nidx); const lm = new T.Mesh(tess, c.m.ground); lm.receiveShadow = true; c.group.add(lm); g.dispose();
      H.flat(c.group, out, 0.012, c.m.ground);
      H.band(c.group, out, -0.004, 0.004, -0.05, 0.1, c.m.edging, { cast: false });
      const trees = S.scatter(S.offset(out, -Math.min(L, W) * 0.15), p.trees, Math.min(L, W) * 0.3 + 4, c.seed);
      trees.forEach(([x, z]) => c.plant(p.species, x, z, { y: 0.02, scale: 0.85 + c.rnd() * 0.3 }));
      if (p.tufts > 0) { const n = Math.round(L * W * 0.06 * p.tufts); S.scatter(out, n, 0.6, c.seed + 3).forEach(([x, z]) => { const r = Math.min(1, Math.hypot(x / (L / 2), z / (W / 2))); c.plant('grass.tuft', x, z, { y: 0.02 + p.mound * Math.pow(Math.cos(r * Math.PI / 2), 2), scale: 0.8 + c.rnd() * 0.6, collide: false }); }); }
      // the lawn is walkable: no solid collider
      return { footprint: out };
    },
  });

  D('landscape.walkway', {
    name: 'Đường dạo bộ', en: 'Walkway', desc: 'Lối dạo lát đá có viền, dải cây bụi hai bên, đèn trụ thấp và ghế nghỉ theo khoảng cách. Truyền params.path để đi theo tuyến thật.',
    size: { L: 40, W: 6, H: 0.9 }, min: { L: 4, W: 1.6 }, max: { L: 400, W: 40 },
    params: { width: { type: 'number', default: 2.4, min: 1.2, max: 8, label: 'Bề rộng lối (m)' }, curve: { type: 'number', default: 0.3, min: 0, max: 1, label: 'Độ uốn' },
      path: { type: 'string', default: '', label: 'Tuyến [[x,z],…] (tuỳ chọn)' }, lights: { type: 'number', default: 12, min: 0, max: 60, label: 'Đèn trụ mỗi (m), 0 = không' },
      benches: { type: 'number', default: 20, min: 0, max: 100, label: 'Ghế mỗi (m), 0 = không' }, planting: { type: 'bool', default: true, label: 'Dải cây bụi 2 bên' } },
    materials: { paving: 'paver.sandstone', edging: 'paver.basalt' },
    build(c) {
      const { p } = c, pts = pathPts(c), rib = S.ribbon(pts, p.width);
      H.slab(c.group, rib.outline, 0, 0.03, c.m.paving, { cast: false }); edges(c, rib, c.m.edging, 0.05, 0.1);
      const cl = rib.center; let acc = 0, nextL = p.lights || 1e9, nextB = p.benches ? p.benches / 2 : 1e9, side = 1;
      for (let i = 1; i < cl.length; i++) {
        const a = cl[i - 1], b = cl[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]); acc += d;
        const dx = (b[0] - a[0]) / d, dz = (b[1] - a[1]) / d, nx = -dz, nz = dx;
        if (acc >= nextL) { nextL += p.lights; side = -side; c.F.bollard(c, b[0] + nx * side * (p.width / 2 + 0.35), b[1] + nz * side * (p.width / 2 + 0.35), 0); }
        if (acc >= nextB) { nextB += p.benches; const s = -side; c.F.bench(c, b[0] + nx * s * (p.width / 2 + 0.6), b[1] + nz * s * (p.width / 2 + 0.6), Math.atan2(nx * s, nz * s) + Math.PI, { length: 1.8 }); }
        if (p.planting && i % 3 === 0) for (const s of [-1, 1]) { const off = p.width / 2 + 0.9 + c.rnd() * 0.6; if (Math.abs(b[1] + nz * s * off) < c.W / 2) c.plant(['shrub.boxwood', 'grass.ornamental', 'flowers.white', 'shrub.ixora'][(i + (s > 0 ? 1 : 0)) % 4], b[0] + nx * s * off, b[1] + nz * s * off, { scale: 0.8 + c.rnd() * 0.4, collide: false }); }
      }
      return { footprint: S.rect(c.L, c.W) };
    },
  });

  D('landscape.bike-path', {
    name: 'Đường dạo xe đạp', en: 'Cycle path', desc: 'Làn xe đạp 2 chiều mặt nhựa màu (hoặc cao su), vạch tim đứt, vạch biên trắng, ký hiệu xe đạp sơn mặt đường, đèn cột.',
    size: { L: 60, W: 4, H: 4 }, min: { L: 8, W: 2.5 }, max: { L: 600, W: 12 },
    params: { width: { type: 'number', default: 2.8, min: 1.5, max: 5 }, curve: { type: 'number', default: 0.2, min: 0, max: 1 }, path: { type: 'string', default: '' }, lights: { type: 'number', default: 25, min: 0, max: 80 } },
    materials: { surface: 'rubber.terracotta', edging: 'concrete.smooth' },
    build(c) {
      const { p } = c, pts = pathPts(c), rib = S.ribbon(pts, p.width);
      H.slab(c.group, rib.outline, 0, 0.025, c.m.surface, { cast: false }); edges(c, rib, c.m.edging, 0.06, 0.12);
      const white = OM.plain(0xf2f2ee, 0.6), cl = rib.center;
      // side lines + dashed centre line as thin ribbons
      for (const off of [-p.width / 2 + 0.12, p.width / 2 - 0.12]) { const side = cl.map((q, i) => { const a = cl[Math.max(0, i - 1)], b = cl[Math.min(cl.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [q[0] - dz / l * off, q[1] + dx / l * off]; }); H.slab(c.group, S.ribbon(side, 0.08, false).outline, 0.025, 0.003, white, { cast: false }); }
      let acc = 0, dash = 0, sym = 8, lamp = p.lights || 1e9;
      for (let i = 1; i < cl.length; i++) {
        const a = cl[i - 1], b = cl[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]); acc += d;
        const rot = Math.atan2(b[1] - a[1], b[0] - a[0]);
        if (Math.floor(acc / 1.5) % 2 === 0) { const m = H.box(c.group, d + 0.01, 0.003, 0.1, white, (a[0] + b[0]) / 2, 0.025, (a[1] + b[1]) / 2, { cast: false }); m.rotation.y = -rot; }
        if (acc > sym) { sym += 25; const g = new T.Mesh(new T.PlaneGeometry(1.2, 1.2), bikeIcon()); g.rotation.x = -Math.PI / 2; g.rotation.z = -rot + Math.PI / 2; const nx = -(b[1] - a[1]) / d, nz = (b[0] - a[0]) / d; g.position.set(b[0] + nx * p.width / 4, 0.028, b[1] + nz * p.width / 4); c.group.add(g); }
        if (acc > lamp) { lamp += p.lights; const nx = -(b[1] - a[1]) / d, nz = (b[0] - a[0]) / d; c.F.poleLight(c, b[0] + nx * (p.width / 2 + 0.6), b[1] + nz * (p.width / 2 + 0.6), 0, { height: 4.5 }); }
      }
      return { footprint: S.rect(c.L, c.W) };
    },
  });
  let _icon; function bikeIcon() {
    if (_icon) return _icon; const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
    g.strokeStyle = '#f4f4f0'; g.lineWidth = 12; g.lineCap = 'round';
    g.beginPath(); g.arc(70, 170, 46, 0, 7); g.stroke(); g.beginPath(); g.arc(186, 170, 46, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(70, 170); g.lineTo(118, 170); g.lineTo(166, 100); g.lineTo(98, 100); g.lineTo(70, 170); g.moveTo(118, 170); g.lineTo(92, 80); g.moveTo(78, 80); g.lineTo(108, 80); g.moveTo(166, 100); g.lineTo(186, 170); g.moveTo(166, 100); g.lineTo(158, 70); g.lineTo(178, 66); g.stroke();
    const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; _icon = new T.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }); return _icon;
  }

  D('landscape.bike-parking', {
    name: 'Bãi đỗ xe đạp', en: 'Bike parking', desc: 'Sân đỗ lát đá, mái che khung thép – mái kính/tôn, giá Sheffield inox, xe đạp mẫu, biển chỉ dẫn, đèn.',
    size: { L: 10, W: 4.5, H: 2.8 }, min: { L: 3, W: 2.5 }, max: { L: 40, W: 10 },
    params: { canopy: { type: 'enum', default: 'glass', options: ['glass', 'metal', 'none'] }, bikes: { type: 'bool', default: true }, sign: { type: 'string', default: 'BICYCLE PARKING' } },
    materials: { paving: 'paver.granite', frame: 'powder.charcoal', rack: 'metal.brushedSteel' },
    build(c) {
      const { L, W, H: h, p } = c;
      H.slab(c.group, S.rect(L, W), 0, 0.05, c.m.paving, { cast: false });
      c.F.bikeRack(c, 0, -0.2, 0, { count: Math.max(2, Math.floor((L - 1) / 0.9)), bikes: p.bikes, frame: c.mats.rack });
      if (p.canopy !== 'none') {
        const n = Math.max(2, Math.round(L / 4) + 1);
        for (let i = 0; i < n; i++) { const x = -L / 2 + 0.3 + (L - 0.6) * i / (n - 1); H.box(c.group, 0.12, h, 0.12, c.m.frame, x, 0, -W / 2 + 0.25); H.tube(c.group, [[x, h, -W / 2 + 0.25], [x, h + 0.2, 0], [x, h + 0.05, W / 2]], 0.05, c.m.frame, { seg: 6 }); c.collider({ type: 'box', x, z: -W / 2 + 0.25, w: 0.15, d: 0.15, h }); }
        const roof = H.box(c.group, L + 0.2, 0.02, W, p.canopy === 'glass' ? 'glass.smoke' : 'roof.metal', 0, h + 0.12, 0.1); roof.rotation.x = -0.05; roof.castShadow = p.canopy !== 'glass';
        H.box(c.group, L + 0.2, 0.18, 0.1, c.m.frame, 0, h - 0.05, -W / 2 + 0.25);
        for (let i = 0; i < 3; i++) { H.box(c.group, 0.6, 0.02, 0.2, OM.emissive(0xfff0d8, 2), -L / 3 + i * L / 3, h - 0.06, 0); c.fixture(-L / 3 + i * L / 3, h - 0.1, 0, { range: 6, intensity: 0.6, height: h - 0.1 }); }
      }
      const sg = new T.Mesh(new T.PlaneGeometry(2.4, 0.4), H.textMaterial(p.sign, { color: '#f2efe6', bg: '#24443a', w: 1024, h: 170, font: 'Helvetica, Arial, sans-serif' }));
      sg.position.set(0, h - 0.18, -W / 2 + 0.18); c.group.add(sg);
      return {};
    },
  });

  D('plant.tree', {
    name: 'Cây xanh đơn', en: 'Single tree', category: 'Cây xanh & thảm thực vật', desc: 'Cây thủ tục có thân, cành, tán lá nhiều biến thể; tự instancing + LOD.',
    size: { L: 6, W: 6, H: 9 }, min: { H: 1 }, max: { H: 25 },
    params: { species: { type: 'enum', default: 'tree.raintree', options: TREES }, variant: { type: 'int', default: 0, min: 0, max: 2 }, pit: { type: 'enum', default: 'grate', options: ['none', 'grate', 'ring', 'planter'] } },
    materials: { pit: 'metal.corten' },
    build(c) {
      const { p } = c; c.plant(p.species, 0, 0, { height: c.H, variant: p.variant, rotY: 0.3 });
      if (p.pit === 'grate') { H.band(c.group, S.rect(1.5, 1.5), 0, 0.06, 0, 0.03, c.m.pit, { cast: false }); for (let i = 0; i < 12; i++) H.box(c.group, 1.44, 0.02, 0.04, 'powder.charcoal', 0, 0.01, -0.66 + i * 0.12, { cast: false }); H.box(c.group, 0.9, 0.021, 0.9, 'ground.mulch', 0, 0.0, 0, { cast: false }); }
      if (p.pit === 'ring') { H.band(c.group, S.ellipse(1.1, 1.1, 40), 0, 0.3, 0, 0.45, 'concrete.smooth'); H.flat(c.group, S.ellipse(1.1, 1.1, 40), 0.38, 'ground.mulch'); c.collider({ type: 'circle', x: 0, z: 0, r: 1.4, h: 0.45, kind: 'low' }); }
      if (p.pit === 'planter') { H.band(c.group, S.rect(2, 2), -0.05, 0, 0, 0.6, c.m.pit); H.box(c.group, 1.9, 0.02, 1.9, 'ground.mulch', 0, 0.52, 0); c.collider({ type: 'box', x: 0, z: 0, w: 2, d: 2, h: 0.6 }); }
      return { footprint: S.rect(Math.max(1.5, c.L * 0.25), Math.max(1.5, c.W * 0.25)) };
    },
  });
  D('plant.grove', {
    name: 'Cụm cây / rừng cây', en: 'Tree grove', category: 'Cây xanh & thảm thực vật', desc: 'Phủ cây ngẫu nhiên tự nhiên trong vùng L×W với tầng tán, tầng bụi, thảm hoa. Dùng để lấp đầy mảng xanh trên sa bàn.',
    size: { L: 30, W: 20, H: 10 }, min: { L: 4, W: 4 }, max: { L: 300, W: 300 },
    params: { canopy: { type: 'enum', default: 'tropical', options: ['tropical', 'palms', 'flowering', 'zen', 'shade', 'mixed'] }, density: { type: 'number', default: 1, min: 0.2, max: 2.5 }, understory: { type: 'bool', default: true }, mulch: { type: 'bool', default: true } },
    materials: { ground: 'ground.mulch' },
    build(c) {
      const { L, W, p } = c, MIX = { tropical: ['tree.raintree', 'tree.banyan', 'palm.fan', 'tree.frangipani'], palms: ['palm.royal', 'palm.coconut', 'palm.fan'], flowering: ['tree.lagerstroemia', 'tree.flame', 'tree.frangipani', 'tree.cherry'], zen: ['tree.pine', 'tree.maple', 'bamboo'], shade: ['tree.saodo', 'tree.raintree', 'tree.banyan'], mixed: ['tree.raintree', 'tree.lagerstroemia', 'palm.royal', 'tree.olive', 'tree.banyan'] }[p.canopy];
      const out = S.blob(L / 2, W / 2, c.seed + 5, 0.12, 64);
      if (p.mulch) H.flat(c.group, out, 0.015, c.m.ground);
      const n = Math.max(1, Math.round(L * W / 70 * p.density));
      S.scatter(S.offset(out, -1.2), n, 5.5 / Math.sqrt(p.density), c.seed).forEach(([x, z], i) => c.plant(MIX[i % MIX.length], x, z, { scale: 0.8 + c.rnd() * 0.4 }));
      if (p.understory) S.scatter(out, Math.round(L * W / 6 * p.density), 1.1, c.seed + 9).forEach(([x, z], i) => c.plant(['shrub.boxwood', 'fern', 'grass.ornamental', 'shrub.croton', 'flowers.white', 'shrub.ixora'][i % 6], x, z, { scale: 0.7 + c.rnd() * 0.6, collide: false }));
      return { footprint: out };
    },
  });
  D('plant.hedge', {
    name: 'Hàng rào cây xén', en: 'Clipped hedge', category: 'Cây xanh & thảm thực vật', size: { L: 6, W: 0.6, H: 1.2 }, min: { L: 0.5, W: 0.3, H: 0.3 }, max: { L: 60, W: 3, H: 4 },
    params: { tone: { type: 'enum', default: 'green', options: ['green', 'dark', 'lime'] } }, materials: {},
    build(c) { const C = { green: ['#2f5a22', '#3d6a2a', '#4d7b32'], dark: ['#22401c', '#2c4c22', '#365a28'], lime: ['#5a8a2c', '#6c9a34', '#7eaa3e'] }[c.p.tone]; c.hedge(c.L, c.W, c.H, 0, 0, 0, { colors: C }); },
  });
  D('plant.flowerbed', {
    name: 'Bồn hoa / luống hoa', en: 'Flower bed', category: 'Cây xanh & thảm thực vật', desc: 'Luống hoa viền đá (nổi hoặc âm) phối 2–3 loài hoa theo dải màu.',
    size: { L: 6, W: 2, H: 0.5 }, min: { L: 1, W: 0.6 }, max: { L: 60, W: 20 },
    params: { mix: { type: 'enum', default: 'pink-white', options: ['pink-white', 'yellow-purple', 'red-white', 'tropical', 'herbs'] }, raised: { type: 'number', default: 0.35, min: 0, max: 0.9, label: 'Cao bồn (m)' }, oval: { type: 'bool', default: false } },
    materials: { curb: 'stone.ledge', soil: 'ground.soil' },
    build(c) {
      const { L, W, p } = c, out = p.oval ? S.ellipse(L / 2, W / 2, 48) : S.roundRect(L, W, Math.min(0.4, W / 3));
      const MIX = { 'pink-white': ['flowers.pink', 'flowers.white'], 'yellow-purple': ['flowers.yellow', 'flowers.purple'], 'red-white': ['flowers.red', 'flowers.white', 'shrub.boxwood'], tropical: ['shrub.croton', 'shrub.ixora', 'fern'], herbs: ['herb.mint', 'herb.basil', 'herb.rosemary', 'herb.lemongrass'] }[p.mix];
      const y = p.raised;
      if (y > 0.05) { H.band(c.group, out, -0.18, 0, 0, y, c.m.curb); c.collider({ type: 'box', x: 0, z: 0, w: L, d: W, h: y, kind: y < 0.35 ? 'low' : 'solid' }); }
      else H.band(c.group, out, -0.1, 0, -0.05, 0.1, 'paver.basalt', { cast: false });
      H.flat(c.group, S.offset(out, -0.17), Math.max(0.02, y - 0.06), c.m.soil);
      S.scatter(S.offset(out, -0.3), Math.round(L * W * 4), 0.38, c.seed).forEach(([x, z]) => { const band = Math.floor(((x / L + 0.5) * MIX.length * 1.5 + (z / W) * 0.6)) % MIX.length; c.plant(MIX[(band + MIX.length) % MIX.length], x, z, { y: Math.max(0.02, y - 0.06), scale: 0.8 + c.rnd() * 0.4, collide: false }); });
      return { footprint: out };
    },
  });
  TD.plantSpecies = { trees: TREES, ground: GROUND };
})(window);
