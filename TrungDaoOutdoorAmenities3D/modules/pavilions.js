/*
 * modules/pavilions.js — shelters (pavilion.*) and lounges (lounge.*): family gazebo, rest pavilion,
 * viewing pavilion, covered lounge, private lounge. Real joinery: stone plinths + steps, columns on bases,
 * rafters / ceiling boards under pitched roofs (F.roofCone), fascia, built-in benches, glass balustrades,
 * sheer curtains from TrungDaoLuxury3D, pendant lanterns as night fixtures.
 */
(function (global) {
  'use strict';
  const T = THREE, TD = global.TDOA, H = TD.helpers, S = TD.shapes, OM = global.OutdoorMaterials, LUX = global.TrungDaoLuxury3D;
  const D = (id, def) => TD.define(id, Object.assign({ category: 'Chòi nghỉ & lounge' }, def));

  function plinth(c, out, h, mat, edge = 'stone.quartzite') {      // raised floor + nosing band + floor collider
    H.slab(c.group, out, 0, h, mat, { cast: false }); H.band(c.group, out, -0.04, 0.02, h - 0.05, 0.06, edge, { cast: false });
    c.collider({ type: 'poly', pts: out, h, kind: 'floor', top: h });
  }
  function column(g, x, z, y0, h, mat, base = 'stone.quartzite', s = 0.18) {
    H.box(g, s + 0.12, 0.25, s + 0.12, base, x, y0, z, { r: 0.015 }); H.box(g, s, h - 0.25, s, mat, x, y0 + 0.25, z, { r: 0.012 });
    H.box(g, s + 0.06, 0.06, s + 0.06, mat, x, y0 + h - 0.06, z, { r: 0.01 });
  }
  function lantern(c, g, x, y, z, wx, wz) {                          // hanging rattan lantern + night fixture
    H.tube(g, [[x, y + 0.6, z], [x, y + 0.25, z]], 0.005, 'powder.black', { curve: false, seg: 4 });
    H.lathe(g, [[0.01, 0], [0.16, 0.03], [0.22, 0.18], [0.14, 0.3], [0.03, 0.33]], 'rattan.natural', x, y - 0.1, z, 18);
    const b = H.sphere(g, 0.06, OM.emissive(0xffd29a, 2.4), x, y + 0.05, z, { seg: 10 }); b.castShadow = false;
    c.fixture(wx, y, wz, { range: 7, intensity: 1, pool: 3, height: y });
  }
  const P = (g, x, z) => { const v = new T.Vector3(x, 0, z).applyAxisAngle(new T.Vector3(0, 1, 0), g.rotation.y); return [g.position.x + v.x, g.position.z + v.z]; };

  // ================================================================ FAMILY GAZEBO
  D('pavilion.family', {
    name: 'Chòi nghỉ gia đình (Gazebo)', en: 'Family gazebo', desc: 'Chòi lục giác/bát giác trên bệ đá nâng 0,3 m, cột gỗ chân đá, mái chóp ngói (khung kèo lộ, trần gỗ), ghế băng liền tường có tựa, bàn tròn trung tâm, đèn lồng mây treo; lối vào có bậc.',
    size: { L: 6, W: 6, H: 4.6 }, min: { L: 3.5, W: 3.5 }, max: { L: 12, W: 12 },
    params: { sides: { type: 'enum', options: [6, 8], default: 6 }, table: { type: 'bool', default: true }, roofRise: { type: 'number', default: 1.6, min: 0.8, max: 3, step: 0.1 } },
    materials: { floor: 'stone.travertine', column: 'timber.teak', roof: 'roof.slate', bench: 'timber.teak' },
    build(c) {
      const { L, W, p } = c, n = +p.sides, R = Math.min(L, W) / 2 - 0.45, fh = 0.3, ch = 2.6, Rc = R - 0.15;
      const out = []; for (let i = 0; i < n; i++) { const a = Math.PI / 2 + (i + 0.5) / n * Math.PI * 2; out.push([Math.cos(a) * R, Math.sin(a) * R]); }
      plinth(c, out, fh, c.m.floor); H.steps(c.group, 0, R * Math.cos(Math.PI / n) + 0.6, 1.4, 2, 0.15, 0.3, c.m.floor, 0, 0);
      const g = new T.Group(); c.group.add(g);
      for (let i = 0; i < n; i++) { const a = Math.PI / 2 + i / n * Math.PI * 2; column(g, Math.cos(a) * Rc, Math.sin(a) * Rc, fh, ch, c.m.column); }
      for (let i = 0; i < n; i++) {                                       // ring beam + benches (skip entry side, facing +z)
        const a0 = Math.PI / 2 + i / n * Math.PI * 2, a1 = a0 + Math.PI * 2 / n, x0 = Math.cos(a0) * Rc, z0 = Math.sin(a0) * Rc, x1 = Math.cos(a1) * Rc, z1 = Math.sin(a1) * Rc;
        const l = Math.hypot(x1 - x0, z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, rot = -Math.atan2(z1 - z0, x1 - x0);
        const bm = H.box(g, l + 0.15, 0.22, 0.12, c.m.column, mx, fh + ch - 0.2, mz, { r: 0.01 }); bm.rotation.y = rot;
        const entry = Math.abs(Math.atan2(mz, mx) - Math.PI / 2) < 0.1;
        if (entry) continue;
        const inw = 0.24, nx = -mx / Math.hypot(mx, mz), nz = -mz / Math.hypot(mx, mz), bl = l - 0.25;
        const seat = H.box(g, bl, 0.05, 0.42, c.m.bench, mx + nx * inw, fh + 0.4, mz + nz * inw, { r: 0.012 }); seat.rotation.y = rot;
        const back = H.box(g, bl, 0.45, 0.04, c.m.bench, mx + nx * 0.06, fh + 0.5, mz + nz * 0.06, { r: 0.01 }); back.rotation.y = rot; back.rotation.x = 0; back.rotateX(nz * 0 - 0.12);
        const rail = H.box(g, bl, 0.04, 0.1, c.m.column, mx + nx * 0.02, fh + 0.98, mz + nz * 0.02, { r: 0.01 }); rail.rotation.y = rot;
        for (const t of [-0.4, 0.4]) { const lx = mx + nx * inw + (x1 - x0) * t * 0.9, lz = mz + nz * inw + (z1 - z0) * t * 0.9; H.box(g, 0.06, 0.4, 0.36, 'powder.charcoal', lx, fh, lz, { rotY: rot }); }
        const vb = []; for (let k = 1; k < 6; k++) { const t = k / 6; vb.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]); } vb.forEach(q => H.box(g, 0.035, 0.5, 0.035, c.m.column, q[0], fh + 0.48, q[1]));
      }
      c.F.roofCone(c, g, n, Rc, fh + ch, p.roofRise, { roof: c.m.roof, frame: c.m.column, overhang: 0.55 });
      if (p.table) { H.cyl(g, 0.5, 0.5, 0.05, 'stone.marble', 0, fh + 0.7, 0, 32); H.cyl(g, 0.08, 0.12, 0.7, 'powder.bronze', 0, fh, 0, 16); H.cyl(g, 0.3, 0.32, 0.03, 'powder.bronze', 0, fh, 0, 24); c.collider({ type: 'circle', x: 0, z: 0, r: 0.5, h: 0.75, kind: 'low' }); }
      lantern(c, g, 0, fh + ch - 0.35, 0, 0, 0);
      for (let i = 0; i < n; i++) { const a = Math.PI / 2 + i / n * Math.PI * 2; c.collider({ type: 'circle', x: Math.cos(a) * Rc, z: Math.sin(a) * Rc, r: 0.16, h: ch + fh }); }
      c.plant('shrub.bougainvillea', -R * 0.9, R * 0.95, { scale: 0.8, collide: false }); c.plant('shrub.ixora', R * 0.9, R * 0.95, { scale: 0.9, collide: false });
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ REST PAVILION
  D('pavilion.rest', {
    name: 'Nhà nghỉ chân (Pavilion)', en: 'Rest pavilion', desc: 'Nhà nghỉ chữ nhật mái dốc 4 phía (hip roof) ngói, khung kèo gỗ lộ, cột gỗ chân đá trên bệ; 2 ghế băng đối diện, bàn dài, vòi uống nước; lam chắn nắng một phía.',
    size: { L: 7, W: 4.5, H: 4.4 }, min: { L: 3.5, W: 3 }, max: { L: 16, W: 8 },
    params: { roof: { type: 'enum', options: ['hip', 'gable', 'flat'], default: 'hip' }, screen: { type: 'bool', default: true } },
    materials: { floor: 'paver.granite', column: 'timber.cedar', roof: 'roof.cedar', bench: 'timber.teak' },
    build(c) {
      const { L, W, p } = c, pl = L - 0.6, pw = W - 0.6, fh = 0.2, ch = 2.7, ix = pl / 2 - 0.25, iz = pw / 2 - 0.25;
      plinth(c, S.roundRect(pl, pw, 0.1), fh, c.m.floor);
      const g = new T.Group(); c.group.add(g); const nx = Math.max(2, Math.round(pl / 3) + 1);
      for (let i = 0; i < nx; i++) for (const s of [-1, 1]) { const x = -ix + 2 * ix * i / (nx - 1); column(g, x, s * iz, fh, ch, c.m.column); c.collider({ type: 'circle', x, z: s * iz, r: 0.16, h: ch + fh }); }
      for (const s of [-1, 1]) { H.box(g, 2 * ix + 0.3, 0.24, 0.12, c.m.column, 0, fh + ch - 0.22, s * iz, { r: 0.01 }); H.box(g, 0.12, 0.24, 2 * iz + 0.3, c.m.column, s * ix, fh + ch - 0.22, 0, { r: 0.01 }); }
      const top = fh + ch;
      if (p.roof === 'flat') { H.slab(g, S.roundRect(pl + 1.0, pw + 1.0, 0.1), top, 0.22, 'concrete.smooth'); H.band(g, S.roundRect(pl + 1.0, pw + 1.0, 0.1), -0.02, 0.02, top - 0.02, 0.3, 'timber.cedar'); H.flat(g, S.rect(pl + 0.9, pw + 0.9), top - 0.005, 'timber.cedar'); }
      else if (p.roof === 'gable') {
        const rise = pw * 0.33, ov = 0.5, len = pl + 2 * ov, half = pw / 2 + ov, sl = Math.hypot(half, rise), ang = Math.atan2(rise, half);
        for (const s of [-1, 1]) { const r = H.box(g, len, 0.06, sl, c.m.roof, 0, 0, 0); r.position.set(0, top + rise / 2, s * half / 2); r.rotation.x = s * ang; const u = H.box(g, len - 0.05, 0.02, sl - 0.05, 'timber.cedar', 0, 0, 0, { cast: false }); u.position.set(0, top + rise / 2 - 0.06, s * half / 2); u.rotation.x = s * ang; }
        for (let i = 0; i < Math.round(len / 0.6) + 1; i++) { const x = -len / 2 + i * len / Math.round(len / 0.6); for (const s of [-1, 1]) H.tube(g, [[x, top - 0.02, s * half * 0.98], [x, top + rise - 0.06, 0]], 0.035, c.m.column, { curve: false, seg: 4 }); }
        for (const s of [-1, 1]) { const tri = new T.Shape([[-pw / 2, 0], [pw / 2, 0], [0, rise * pw / 2 / half]].map(q => new T.Vector2(q[0], q[1]))); const tg = new T.ExtrudeGeometry(tri, { depth: 0.04, bevelEnabled: false }); tg.rotateY(Math.PI / 2); tg.translate(s * (ix + 0.06), top, 0); tg.setAttribute('uv2', tg.attributes.uv); const tm = new T.Mesh(tg, OM.get('timber.cedar')); tm.castShadow = true; g.add(tm); }
        H.box(g, len, 0.1, 0.14, c.m.column, 0, top + rise - 0.08, 0);
      } else { const sg = new T.Group(); sg.scale.set(pl / pw, 1, 1); g.add(sg); c.F.roofCone(c, sg, 4, pw / 2 - 0.1, top, pw * 0.38, { roof: c.m.roof, frame: c.m.column, overhang: 0.5 }); }
      for (const s of [-1, 1]) c.F.bench(c, 0, s * (iz - 0.55), s > 0 ? Math.PI : 0, { back: true, length: Math.min(2.4, pl - 1.6), y: fh });
      H.box(g, Math.min(2.2, pl - 2), 0.05, 0.7, 'timber.teak', 0, fh + 0.72, 0, { r: 0.012 }); for (const s of [-1, 1]) H.box(g, 0.08, 0.72, 0.55, 'powder.charcoal', s * (Math.min(2.2, pl - 2) / 2 - 0.2), fh, 0);
      c.collider({ type: 'box', x: 0, z: 0, w: Math.min(2.2, pl - 2), d: 0.7, h: 0.77, kind: 'low' });
      c.F.drinkingFountain(c, ix + 0.6, iz - 0.2, -Math.PI / 2);
      if (p.screen) { for (let i = 0; i < 14; i++) { const z = -iz + 0.1 + i * (2 * iz - 0.2) / 13; H.box(g, 0.04, ch - 0.6, 0.1, c.m.column, -ix - 0.08, fh + 0.3, z, { r: 0.008 }); } }
      lantern(c, g, 0, fh + ch - 0.4, 0, 0, 0);
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ VIEWING PAVILION
  D('pavilion.viewing', {
    name: 'Chòi ngắm cảnh', en: 'Viewing pavilion', desc: 'Sàn ngắm cảnh nâng (mặc định 1,2 m) mặt gỗ, cầu thang bê tông có tay vịn, lan can kính cường lực tay vịn inox, mái đua mỏng cantilever khung thép, ống nhòm ngắm cảnh, ghế băng hướng về cảnh. Hướng nhìn = mặt trước (+Z).',
    size: { L: 7, W: 5, H: 4.2 }, min: { L: 4, W: 3.5 }, max: { L: 16, W: 10 },
    params: { deckHeight: { type: 'number', default: 1.2, min: 0, max: 4, step: 0.1 }, roof: { type: 'bool', default: true }, binocular: { type: 'bool', default: true } },
    materials: { deck: 'deck.ipe', structure: 'concrete.board', frame: 'powder.charcoal', roof: 'concrete.smooth' },
    build(c) {
      const { L, W, p } = c, dh = p.deckHeight, dl = L - 1.6, dw = W - 0.3, x0 = 0.8;
      const out = S.roundRect(dl, dw, 0.15, 6, x0, 0);
      if (dh > 0.05) { H.slab(c.group, S.offset(out, -0.25), 0, dh - 0.15, c.m.structure); H.slab(c.group, out, dh - 0.15, 0.15, c.m.deck); c.collider({ type: 'poly', pts: out, h: dh, kind: 'floor', top: dh }); }
      else plinth(c, out, 0.15, c.m.deck);
      const top = Math.max(dh, 0.15);
      if (dh > 0.3) {                                                    // stair along the back-left, rising toward +x
        const n = Math.round(dh / 0.165), run = 0.3, sw = 1.2, sx = -L / 2 + 0.1, sz = -dw / 2 + sw / 2;
        const len = n * run, st = new T.Group(); st.position.set(x0 - dl / 2, 0, sz); c.group.add(st);
        for (let i = 0; i < n; i++) H.box(st, run + 0.02, (i + 1) * dh / n, sw, c.m.structure, -len + i * run + run / 2, 0, 0, { r: 0.01 });
        for (const s of [-1, 1]) H.tube(st, [[-len - 0.1, 0.95, s * (sw / 2 - 0.05)], [0, dh + 0.95, s * (sw / 2 - 0.05)]], 0.022, 'metal.brushedSteel', { curve: false, seg: 8 });
        for (const s of [-1, 1]) for (const t of [0.1, 0.55, 0.95]) H.cyl(st, 0.018, 0.018, 0.95, 'metal.brushedSteel', -len * (1 - t), dh * t, s * (sw / 2 - 0.05), 8);
        c.collider({ type: 'ramp', x: x0 - dl / 2 - len / 2, z: sz, w: len, d: sw, h: dh, kind: 'ramp', from: [x0 - dl / 2 - len, sz], to: [x0 - dl / 2, sz] });
      }
      // glass balustrade on 3 sides (+z front, ±x ends), leave stair opening
      const gx0 = x0 - dl / 2 + 0.06, gx1 = x0 + dl / 2 - 0.06, gz0 = -dw / 2 + 0.06, gz1 = dw / 2 - 0.06;
      const runs = [[[gx0, gz0 + (dh > 0.3 ? 1.25 : 0)], [gx0, gz1]], [[gx0, gz1], [gx1, gz1]], [[gx1, gz1], [gx1, gz0]], [[gx1, gz0], [gx0 + (dh > 0.3 ? 0 : 0), gz0]]];
      runs.forEach(([a, b], i) => { if (dh <= 0.3 && i === 3) return; const l = Math.hypot(b[0] - a[0], b[1] - a[1]), rot = -Math.atan2(b[1] - a[1], b[0] - a[0]), gl = H.box(c.group, l - 0.05, 1.0, 0.016, 'glass.clear', (a[0] + b[0]) / 2, top + 0.05, (a[1] + b[1]) / 2); gl.rotation.y = rot; gl.castShadow = false; H.tube(c.group, [[a[0], top + 1.08, a[1]], [b[0], top + 1.08, b[1]]], 0.025, 'metal.brushedSteel', { curve: false, seg: 10 }); const sh = H.box(c.group, l, 0.08, 0.06, c.m.frame, (a[0] + b[0]) / 2, top, (a[1] + b[1]) / 2); sh.rotation.y = rot; c.collider({ type: 'box', x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, w: l, d: 0.1, h: 1.1, rot, y: top }); });
      if (p.roof) {                                                       // cantilever slab on 2 rear steel columns + tie-backs
        const rh = top + 2.7, rl = dl + 0.6, rw = dw + 0.8;
        for (const s of [-1, 1]) { H.box(c.group, 0.16, rh - top, 0.16, c.m.frame, x0 + s * (dl / 2 - 0.5), top, -dw / 2 + 0.25, { r: 0.01 }); c.collider({ type: 'circle', x: x0 + s * (dl / 2 - 0.5), z: -dw / 2 + 0.25, r: 0.12, h: rh, y: top }); }
        H.box(c.group, rl, 0.06, 0.2, c.m.frame, x0, rh - 0.24, -dw / 2 + 0.25);
        const rs = S.roundRect(rl, rw, 0.08, 4, x0, 0.4); H.slab(c.group, rs, rh, 0.14, c.m.roof); H.band(c.group, rs, -0.03, 0.01, rh - 0.04, 0.2, c.m.frame);
        H.flat(c.group, S.rect(rl - 0.1, rw - 0.1, x0, 0.4), rh - 0.01, 'timber.cedar'); const un = c.group.children[c.group.children.length - 1]; un.rotation.x = Math.PI; un.position.y = 2 * (rh - 0.01);
        for (let i = 0; i < 3; i++) { const x = x0 - rl / 2 + rl * (i + 0.5) / 3; H.cyl(c.group, 0.05, 0.05, 0.02, OM.emissive(0xffe2b8, 2.5), x, rh - 0.03, 0.6, 16); c.fixture(x, rh - 0.05, 0.6, { range: 8, intensity: 0.9, pool: 3, height: rh }); }
      }
      if (p.binocular) { const bx = x0 + dl / 4, bz = dw / 2 - 0.6; H.cyl(c.group, 0.05, 0.07, 1.15, c.m.frame, bx, top, bz, 14); const g = new T.Group(); g.position.set(bx, top + 1.25, bz); g.rotation.x = -0.15; c.group.add(g); for (const s of [-1, 1]) { H.cyl(g, 0.07, 0.09, 0.32, 'powder.teal', s * 0.09, 0, -0.16, 18, { rotX: Math.PI / 2 }); } H.box(g, 0.32, 0.12, 0.12, 'powder.teal', 0, -0.08, 0, { r: 0.03 }); }
      for (let i = 0; i < Math.max(1, Math.floor(dl / 2.4)); i++) c.F.bench(c, x0 - dl / 2 + 1.4 + i * 2.4, -dw / 2 + 0.9, 0, { back: true, length: 1.6, y: top });
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ COVERED LOUNGE
  D('lounge.covered', {
    name: 'Lounge có mái che', en: 'Covered lounge', desc: 'Pergola nhôm mái lam xoay (louvre) trên sàn gỗ/đá, bộ sofa ngoài trời + ghế bành + bàn trà + thảm, tường lam gỗ phía sau có kệ, chậu cây lớn, đèn dây và đèn treo.',
    size: { L: 7, W: 5, H: 3.2 }, min: { L: 4, W: 3.5 }, max: { L: 14, W: 10 },
    params: { roof: { type: 'enum', options: ['louvre', 'glass', 'fabric', 'open'], default: 'louvre' }, sets: { type: 'int', default: 1, min: 1, max: 3 }, screen: { type: 'bool', default: true } },
    materials: { floor: 'deck.teak', frame: 'powder.charcoal', screen: 'timber.teak', fabric: 'fabric.sand' },
    build(c) {
      const { L, W, p } = c, fh = 0.15;
      plinth(c, S.roundRect(L, W, 0.1), fh, c.m.floor, 'stone.slate');
      c.F.pergola(c, 0, 0, 0, { length: L - 0.4, width: W - 0.4, height: 2.75, frame: c.m.frame, roof: p.roof, post: 0.15, y: fh, fabric: 'fabric.white', lights: true });
      const n = p.sets, sw = (L - 0.8) / n;
      for (let i = 0; i < n; i++) c.F.loungeSet(c, -L / 2 + 0.4 + sw * (i + 0.5), 0.25, 0, { y: fh, fabric: c.m.fabric });
      if (p.screen) { const g = new T.Group(); g.position.set(0, fh, -W / 2 + 0.35); c.group.add(g); const k = Math.round((L - 1) / 0.09); for (let i = 0; i < k; i++) H.box(g, 0.045, 2.5, 0.07, c.m.screen, -L / 2 + 0.5 + i * (L - 1) / (k - 1), 0, 0, { r: 0.006 }); H.box(g, L - 0.8, 0.04, 0.3, c.m.screen, 0, 1.2, 0.12, { r: 0.01 }); c.collider({ type: 'box', x: 0, z: -W / 2 + 0.35, w: L - 0.8, d: 0.12, h: 2.6, y: fh }); for (let i = 0; i < 3; i++) H.lathe(g, [[0.01, 0], [0.08, 0.01], [0.1, 0.18], [0.06, 0.28], [0.02, 0.3]], ['ceramic.#ebe5da', 'ceramic.#9aa58f', 'ceramic.#ebe5da'][i], -L / 4 + i * L / 4, 1.24, 0.12, 16); }
      for (const s of [-1, 1]) { c.F.planter(c, s * (L / 2 - 0.45), W / 2 - 0.45, 0, { length: 0.7, round: true, height: 0.8, plant: 'shrub.croton', y: fh }); }
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ PRIVATE LOUNGE (cabana)
  D('lounge.private', {
    name: 'Lounge riêng tư (Cabana)', en: 'Private lounge cabana', desc: 'Cabana mái bằng khung gỗ trên bệ đá, rèm voan buông 3 phía (thư viện TrungDaoLuxury3D), giường ngủ ngày có nệm gối, 2 ghế nằm, bàn phụ, vách cây xanh phía sau, đèn hắt và đèn treo.',
    size: { L: 5, W: 4.5, H: 3.2 }, min: { L: 3.5, W: 3.2 }, max: { L: 10, W: 8 },
    params: { curtains: { type: 'bool', default: true }, loungers: { type: 'int', default: 2, min: 0, max: 4 }, hedge: { type: 'bool', default: true } },
    materials: { floor: 'stone.travertine', frame: 'timber.teak', roof: 'roof.metal', fabric: 'fabric.white' },
    build(c) {
      const { L, W, p } = c, fh = 0.2, cl = Math.min(L - 0.4, 4), cw = Math.min(W - 1.6, 3.2), ch = 2.6, cz = -W / 2 + 0.2 + cw / 2;
      plinth(c, S.roundRect(L, W, 0.12), fh, c.m.floor);
      const g = new T.Group(); g.position.set(0, fh, cz); c.group.add(g);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { H.box(g, 0.16, ch, 0.16, c.m.frame, sx * (cl / 2 - 0.08), 0, sz * (cw / 2 - 0.08), { r: 0.012 }); c.collider({ type: 'circle', x: sx * (cl / 2 - 0.08), z: cz + sz * (cw / 2 - 0.08), r: 0.12, h: ch + fh }); }
      for (const s of [-1, 1]) { H.box(g, cl + 0.2, 0.22, 0.1, c.m.frame, 0, ch, s * (cw / 2 - 0.08), { r: 0.01 }); H.box(g, 0.1, 0.22, cw, c.m.frame, s * (cl / 2 - 0.08), ch, 0, { r: 0.01 }); }
      H.slab(g, S.roundRect(cl + 0.5, cw + 0.5, 0.05), ch + 0.22, 0.1, c.m.roof); H.band(g, S.roundRect(cl + 0.5, cw + 0.5, 0.05), -0.02, 0.01, ch + 0.18, 0.18, c.m.frame);
      const ceil = H.flat(g, S.rect(cl + 0.4, cw + 0.4), ch + 0.215, 'timber.cedar'); ceil.rotation.x = Math.PI; ceil.position.y = 2 * (ch + 0.215);
      if (p.curtains && LUX && LUX.createSheerCurtain) {
        const sides = [[[-cl / 2 + 0.1, cw / 2 - 0.12], [cl / 2 - 0.1, cw / 2 - 0.12]], [[-cl / 2 + 0.12, -cw / 2 + 0.1], [-cl / 2 + 0.12, cw / 2 - 0.1]], [[cl / 2 - 0.12, cw / 2 - 0.1], [cl / 2 - 0.12, -cw / 2 + 0.1]]];
        sides.forEach(([a, b]) => { try { const cur = LUX.createSheerCurtain({ path: [a, b], top: ch - 0.02, bottom: 0.02, sheerFraction: 0.18, seed: c.seed }).group; cur.userData.noMerge = true; cur.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } }); g.add(cur); } catch (e) { c.F && console.warn('[TDOA] curtain', e.message); } });
      }
      c.F.daybed(c, 0, cz - 0.15, 0, { y: fh, shape: 'square', canopy: false, size: Math.min(2.0, cl - 0.8) });
      for (const s of [-1, 1]) { H.cyl(c.group, 0.22, 0.22, 0.45, 'stone.marble', s * (Math.min(2.0, cl - 0.8) / 2 + 0.35), fh, cz - 0.5, 24); }
      for (let i = 0; i < p.loungers; i++) c.F.lounger(c, -L / 2 + 0.6 + (L - 1.2) * (i + 0.5) / p.loungers, W / 2 - 1.1, 0, { y: fh });
      lantern(c, g, 0, ch - 0.25, 0, 0, cz);
      if (p.hedge) c.hedge(L, 0.6, 1.6, 0, -W / 2 - 0.35, 0, { colors: ['#38612f', '#4a7a3a'] });
      for (const s of [-1, 1]) c.F.uplight(c, s * (cl / 2 + 0.25), cz - cw / 2 + 0.1, { color: 0xffd9a8 });
      return { footprint: S.rect(L, W + 0.7) };
    },
  });
})(window);
