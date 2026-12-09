/*
 * modules/pets.js — pet amenities (pet.*): fenced dog park with agility course, compact pet corner.
 * Steel picket fence with double-gate airlock, agility (hurdles, tunnel, weave poles, A-frame, tyre jump),
 * waste stations, dog-height drinking fountain, shade.
 */
(function (global) {
  'use strict';
  const T = THREE, TD = global.TDOA, H = TD.helpers, S = TD.shapes, OM = global.OutdoorMaterials;
  const D = (id, def) => TD.define(id, Object.assign({ category: 'Thú cưng' }, def));

  function picket(c, a, b, h, mat) {                                    // steel picket run with posts every 2 m
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 0.12)), np = Math.max(1, Math.round(L / 2));
    for (let i = 0; i <= n; i++) { const t = i / n; H.box(c.group, 0.02, h - 0.05, 0.02, mat, a[0] + (b[0] - a[0]) * t, 0.05, a[1] + (b[1] - a[1]) * t, { cast: false }); }
    for (let i = 0; i <= np; i++) { const t = i / np; H.box(c.group, 0.06, h + 0.05, 0.06, mat, a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t); }
    for (const y of [0.12, h - 0.08]) H.tube(c.group, [[a[0], y, a[1]], [b[0], y, b[1]]], 0.015, mat, { curve: false, seg: 6 });
    c.collider({ type: 'box', x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, w: L, d: 0.08, h, rot: -Math.atan2(b[1] - a[1], b[0] - a[0]) });
  }
  function wasteStation(c, x, z, rot = 0) {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; c.group.add(g);
    H.cyl(g, 0.04, 0.04, 1.5, 'powder.green', 0, 0, 0, 12); H.box(g, 0.25, 0.32, 0.12, 'powder.green', 0, 1.1, 0.07, { r: 0.02 });
    const sign = H.textMaterial('PET\nWASTE', { w: 128, h: 128, bg: '#2f5a3a', color: '#ffffff', font: 'Arial, sans-serif', weight: 800 }); H.box(g, 0.2, 0.2, 0.01, sign, 0, 1.17, 0.135, { cast: false });
    H.cyl(g, 0.2, 0.18, 0.7, 'powder.green', 0.35, 0, 0, 20); H.cyl(g, 0.21, 0.21, 0.04, 'powder.charcoal', 0.35, 0.7, 0, 20);
    c.collider({ type: 'circle', x, z, r: 0.3, h: 1.5, kind: 'low' });
  }
  function petFountain(c, x, z, rot = 0) {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; c.group.add(g);
    H.box(g, 0.35, 0.95, 0.35, 'concrete.smooth', 0, 0, 0, { r: 0.02 }); H.box(g, 0.3, 0.05, 0.28, 'metal.brushedSteel', 0, 0.95, 0.05, { r: 0.02 });
    H.cyl(g, 0.22, 0.18, 0.08, 'metal.brushedSteel', 0, 0, 0.4, 24); H.cyl(g, 0.2, 0.2, 0.005, OM.plain('#6e8c96', 0.05, 0.2), 0, 0.07, 0.4, 24); H.tube(g, [[0, 0.35, 0.17], [0, 0.3, 0.3], [0, 0.22, 0.4]], 0.012, 'metal.chrome', { seg: 6 });
    c.collider({ type: 'circle', x, z, r: 0.3, h: 1, kind: 'low' });
  }
  const AGI = {
    hurdle(c, g) { for (const s of [-0.6, 0.6]) { H.cyl(g, 0.025, 0.025, 0.9, 'plastic.white', s, 0, 0, 10); H.box(g, 0.2, 0.02, 0.3, 'plastic.blue', s, 0, 0); } H.tube(g, [[-0.6, 0.45, 0], [0.6, 0.45, 0]], 0.02, 'plastic.red', { curve: false, seg: 8 }); return [1.4, 0.3]; },
    tunnel(c, g) { const geo = new T.CylinderGeometry(0.32, 0.32, 3, 24, 12, true); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = 1 + 0.04 * Math.cos(y * 12); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); p.setY(i, y); } geo.rotateZ(Math.PI / 2); geo.translate(0, 0.32, 0); geo.computeVertexNormals(); geo.setAttribute('uv2', geo.attributes.uv); const m = OM.get('plastic.yellow').clone(); m.side = T.DoubleSide; const tm = new T.Mesh(geo, m); tm.castShadow = tm.receiveShadow = true; g.add(tm); for (const s of [-1.2, 0, 1.2]) H.box(g, 0.08, 0.08, 0.8, 'rubber.#2a2a2c', s, 0, 0); return [3, 0.8]; },
    weave(c, g) { H.box(g, 3.2, 0.03, 0.1, 'plastic.white', 0, 0, 0); for (let i = 0; i < 6; i++) { H.cyl(g, 0.02, 0.02, 1.0, i % 2 ? 'plastic.yellow' : 'plastic.blue', -1.5 + i * 0.6, 0.03, 0, 8); } return [3.2, 0.3]; },
    aframe(c, g) { for (const s of [-1, 1]) { const r = H.box(g, 1.9, 0.05, 0.9, 'timber.teak', 0, 0, 0, { r: 0.01 }); r.position.set(s * 0.8, 0.55, 0); r.rotation.z = -s * Math.atan2(1.1, 1.6); const tp = H.box(g, 0.6, 0.055, 0.92, 'plastic.yellow', 0, 0, 0); tp.position.set(s * 1.45, 0.12, 0); tp.rotation.z = r.rotation.z; } for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6; for (const s of [-1, 1]) { const sl = H.box(g, 0.03, 0.02, 0.85, 'timber.cedar', s * (1.6 - t * 1.6), t * 1.1 + 0.03, 0); sl.rotation.z = -s * Math.atan2(1.1, 1.6); } } return [3.3, 0.95]; },
    tyre(c, g) { for (const s of [-0.65, 0.65]) H.cyl(g, 0.03, 0.03, 1.4, 'powder.charcoal', s, 0, 0, 10); H.tube(g, [[-0.65, 1.4, 0], [0.65, 1.4, 0]], 0.03, 'powder.charcoal', { curve: false }); const t = new T.Mesh(new T.TorusGeometry(0.28, 0.07, 12, 28), OM.get('rubber.#2a2a2c')); t.position.set(0, 0.8, 0); t.castShadow = true; g.add(t); for (const s of [-1, 1]) H.tube(g, [[s * 0.65, 1.3, 0], [s * 0.34, 0.9, 0]], 0.006, 'metal.brushedSteel', { curve: false, seg: 4 }); return [1.4, 0.2]; },
  };

  D('pet.park', {
    name: 'Công viên thú cưng', en: 'Dog park', desc: 'Sân chó chạy rào song thép 1,2 m, cổng đôi kiểu “khóa khí” an toàn, cỏ/ cỏ nhân tạo, khu vận động agility (rào nhảy, ống chui, cọc zíc-zắc, cầu chữ A, vòng lốp), trạm vệ sinh túi + thùng, vòi uống cho thú cưng, ghế chủ nuôi, cây bóng mát. Có thể chia sân chó lớn/chó nhỏ.',
    size: { L: 24, W: 16, H: 3 }, min: { L: 10, W: 8 }, max: { L: 60, W: 40 },
    params: { split: { type: 'bool', default: true }, agility: { type: 'string', default: 'hurdle,tunnel,weave,aframe,tyre' }, trees: { type: 'int', default: 2, min: 0, max: 6 } },
    materials: { ground: 'turf.landscape', fence: 'powder.black', path: 'concrete.exposed' },
    build(c) {
      const { L, W, p } = c, h = 1.2, gx = -L / 2, ez = W / 2;
      H.slab(c.group, S.rect(L, W), -0.05, 0.07, c.m.ground, { cast: false });
      // airlock entry on the front (+z) left: 2.2 × 2.2 pen with two gates
      const ax = gx + 2.2, aw = 2.2, ad = 2.2; H.slab(c.group, S.rect(aw, ad, ax, ez - ad / 2), 0, 0.08, c.m.path, { cast: false });
      picket(c, [gx, ez], [ax - aw / 2, ez], h, c.m.fence); picket(c, [ax + aw / 2, ez], [L / 2, ez], h, c.m.fence);
      picket(c, [ax - aw / 2, ez], [ax - aw / 2, ez - ad], h, c.m.fence); picket(c, [ax + aw / 2, ez], [ax + aw / 2, ez - ad], h, c.m.fence);
      picket(c, [ax - aw / 2, ez - ad], [ax - 0.55, ez - ad], h, c.m.fence); picket(c, [ax + 0.55, ez - ad], [ax + aw / 2, ez - ad], h, c.m.fence);
      for (const [x0, z0] of [[ax - 0.55, ez], [ax - 0.55, ez - ad]]) { const gt = new T.Group(); gt.position.set(x0, 0, z0); gt.rotation.y = z0 === ez ? -0.5 : 0; c.group.add(gt); for (let i = 0; i <= 9; i++) H.box(gt, 0.02, h - 0.1, 0.02, c.m.fence, 0.05 + i * 0.11, 0.08, 0, { cast: false }); for (const y of [0.15, h - 0.08]) H.box(gt, 1.08, 0.04, 0.03, c.m.fence, 0.54, y, 0); }
      picket(c, [gx, ez], [gx, -W / 2], h, c.m.fence); picket(c, [gx, -W / 2], [L / 2, -W / 2], h, c.m.fence); picket(c, [L / 2, -W / 2], [L / 2, ez], h, c.m.fence);
      if (p.split) { const sx = -L / 6; picket(c, [sx, -W / 2], [sx, ez - ad - 1.6], h, c.m.fence); const sg = H.textMaterial('CHÓ NHỎ · SMALL DOGS', { w: 512, h: 96, bg: '#2f5a3a', color: '#fff', font: 'Arial, sans-serif', weight: 700 }); H.box(c.group, 1.2, 0.24, 0.02, sg, sx, h + 0.1, ez - ad - 1.6 + 0.03, { cast: false }); }
      const list = String(p.agility).split(',').map(s => s.trim()).filter(k => AGI[k]); const x0 = p.split ? -L / 6 + 1.6 : gx + 4;
      list.forEach((k, i) => { const x = x0 + (L / 2 - 1.5 - x0) * (list.length > 1 ? i / (list.length - 1) : 0.5), z = (i % 2 ? 1 : -1) * W * 0.12 - 0.6, g = new T.Group(); g.position.set(x, 0.02, z); g.rotation.y = (i % 2 ? 0.3 : -0.3) + Math.PI / 2; c.group.add(g); const [w, d] = AGI[k](c, g); c.collider({ type: 'box', x, z, w, d, h: 1, rot: g.rotation.y, kind: 'low' }); });
      wasteStation(c, ax + aw / 2 + 0.6, ez - 0.6, Math.PI); wasteStation(c, L / 2 - 0.6, -W / 2 + 0.6, -Math.PI / 2);
      petFountain(c, ax + 1.6, ez - ad - 1.0, Math.PI);
      for (let i = 0; i < 3; i++) c.F.bench(c, gx + 0.6, -W / 2 + 2.5 + i * 3, Math.PI / 2, { back: true });
      for (let i = 0; i < p.trees; i++) c.plant(i % 2 ? 'tree.frangipani' : 'tree.olive', -L / 2 + 1.5 + i * (L - 3) / Math.max(1, p.trees - 1), -W / 2 + 1.4, { scale: 0.9 });
      return { footprint: S.rect(L, W) };
    },
  });

  D('pet.corner', {
    name: 'Góc thú cưng', en: 'Pet corner', desc: 'Khu nhỏ cho thú cưng đi vệ sinh và nghỉ: thảm cỏ nhân tạo viền đá, trụ cứu hỏa mô hình, trạm túi vệ sinh, vòi uống nước, ghế chủ nuôi, bồn cây, biển hướng dẫn.',
    size: { L: 5, W: 4, H: 2 }, min: { L: 2.5, W: 2 }, max: { L: 12, W: 10 },
    params: { fence: { type: 'bool', default: true } },
    materials: { turf: 'turf.landscape', edge: 'stone.quartzite', paving: 'paver.granite' },
    build(c) {
      const { L, W, p } = c, tl = L * 0.6, tw = W - 0.6;
      H.slab(c.group, S.rect(L, W), -0.06, 0.08, c.m.paving, { cast: false }); H.slab(c.group, S.roundRect(tl, tw, 0.4, 6, -L / 2 + tl / 2 + 0.3, 0), 0, 0.06, c.m.turf, { cast: false }); H.band(c.group, S.roundRect(tl, tw, 0.4, 6, -L / 2 + tl / 2 + 0.3, 0), 0, 0.12, 0, 0.12, c.m.edge, { cast: false });
      const hx = -L / 2 + tl * 0.6, hz = -tw / 4; H.cyl(c.group, 0.13, 0.15, 0.5, 'powder.red', hx, 0.06, hz, 18); H.sphere(c.group, 0.13, 'powder.red', hx, 0.56, hz, { seg: 14, half: true }); for (const s of [-1, 1]) H.cyl(c.group, 0.05, 0.05, 0.12, 'powder.red', hx + s * 0.18, 0.36, hz, 10, { rotZ: Math.PI / 2 }); H.cyl(c.group, 0.04, 0.04, 0.06, 'metal.champagne', hx, 0.72, hz, 8);
      c.collider({ type: 'circle', x: hx, z: hz, r: 0.18, h: 0.7, kind: 'low' });
      wasteStation(c, L / 2 - 0.5, -W / 2 + 0.5, -Math.PI / 2); petFountain(c, L / 2 - 0.5, 0.6, -Math.PI / 2);
      c.F.bench(c, L / 2 - 1.2, W / 2 - 0.4, Math.PI, { back: true, length: 1.4 });
      if (p.fence) { const m = 'powder.black', x0 = -L / 2 + 0.3, x1 = -L / 2 + tl + 0.3; picket(c, [x0, -tw / 2], [x1, -tw / 2], 0.6, m); picket(c, [x0, tw / 2], [x1 - 1.0, tw / 2], 0.6, m); picket(c, [x0, -tw / 2], [x0, tw / 2], 0.6, m); }
      c.plant('shrub.boxwood', L / 2 - 0.5, W / 2 - 0.5, { collide: false });
      return { footprint: S.rect(L, W) };
    },
  });
})(window);
