/*
 * modules/pools.js — swimming pools (pool.*): Olympic 50 m, infinity edge, kids, jacuzzi island, sun shelf.
 * Every pool is a real basin dug below its deck: tiled walls + floor (underwater absorption + caustics), coping,
 * waterline tile, steps / ladders, lane ropes, starting blocks, underwater lights (night), excavation outline for
 * the site ground, colliders (water polygon + solid fixtures).
 */
(function (global) {
  'use strict';
  const T = THREE, TD = global.TDOA, H = TD.helpers, S = TD.shapes, OM = global.OutdoorMaterials, IL = global.InteriorLib;
  const D = (id, def) => TD.define(id, Object.assign({ category: 'Mặt nước & hồ bơi' }, def));

  // overflow-gutter grating texture (white HDPE bars + dark slots), tile 0.3 m
  const grate = (() => { let m; return () => m || (m = (() => { const set = IL.textures.pbrSet('pool-grate', 128, 64, (u, v) => { const slot = (u * 12) % 1 < 0.35; return slot ? [30, 40, 46, 0, 0.9, 0.4] : [236, 238, 236, 0.6, 0.45, 1]; }, { normalStrength: 2, repeat: [1 / 0.3, 1 / 0.15] }); const mm = new T.MeshStandardMaterial(Object.assign({ roughness: 1 }, set)); mm.envMapIntensity = 0.5; return mm; })()); })();

  /*
   * Generic basin. out = local outline [x,z] (CCW in plan); o = { waterY, depth | depthShallow/depthDeep (slope along x),
   *   tile, floor, coping, copingW, wall, preset, lights, gutter, excavate }
   */
  function basin(c, out, o) {
    const wy = o.waterY != null ? o.waterY : -0.08, topY = o.topY != null ? o.topY : 0;
    const d0 = o.depthShallow || o.depth || 1.4, d1 = o.depthDeep || o.depth || d0, deepest = Math.max(d0, d1) + (wy - topY < 0 ? topY - wy : 0);
    const uw = (spec) => c.underwater(spec, { waterY: wy, tint: o.tint || 0x2a8fb0, clarity: o.clarity != null ? o.clarity : 0.65 });
    const wallMat = uw(o.tile || 'mosaic.aqua'), floorMat = uw(o.floor || o.tile || 'mosaic.aqua');
    const bottom = topY - deepest - 0.1;
    // walls (inner face = outline) down to the deepest point
    H.band(c.group, out, 0, o.wall || 0.3, bottom - 0.25, topY - (bottom - 0.25), wallMat, { cast: false });
    // waterline tile band (dark, glossy) — slightly proud of the wall face
    if (o.waterline !== false) H.band(c.group, out, -0.004, 0.02, wy - 0.16, 0.24, uw(o.waterlineTile || 'mosaic.deepblue'), { cast: false });
    // floor: planar slope from x min (shallow) to x max (deep)
    const xs = out.map(p => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
    const sh = new T.Shape(out.map(p => new T.Vector2(p[0], -p[1]))), fg = new T.ShapeGeometry(sh, 32); fg.rotateX(-Math.PI / 2);
    const pa = fg.attributes.position; for (let i = 0; i < pa.count; i++) { const t = (pa.getX(i) - x0) / Math.max(0.01, x1 - x0); pa.setY(i, wy - (d0 + (d1 - d0) * t)); }
    fg.computeVertexNormals(); OM.uv.planar(fg, 'y'); const fm = new T.Mesh(fg, floorMat); fm.receiveShadow = true; c.group.add(fm);
    // coping (bullnose) or gutter
    if (o.gutter) {
      H.band(c.group, out, 0, 0.32, topY - 0.06, 0.06, grate(), { cast: false });
      H.band(c.group, out, 0.32, 0.62, topY - 0.02, 0.04, o.coping || 'paver.travertine', { cast: false });
    } else H.band(c.group, out, -0.03, o.copingW || 0.35, topY - 0.05, 0.07, o.coping || 'paver.travertine', { bevel: 0.015, cast: false });
    // water
    const w = c.water(out, o.preset || 'pool', wy, { depth: Math.max(d0, d1), lit: o.lights !== false });
    if (o.excavate !== false) c.excavate(S.offset(out, (o.wall || 0.3) + 0.02));
    // underwater lights: emissive lenses on the walls + fixtures (night glow inside the water)
    if (o.lights !== false) {
      const per = perimeter(out), n = Math.max(2, Math.round(per / (o.lightSpacing || 6)));
      sampleAlong(out, n).forEach(([x, z, nx, nz]) => {
        const lens = H.cyl(c.group, 0.13, 0.13, 0.03, OM.emissive(0xbfe8ff, 2.2), x - nx * 0.012, wy - 0.45, z - nz * 0.012, 18, { rotX: Math.PI / 2, cast: false });
        lens.rotation.set(Math.PI / 2, 0, 0); lens.lookAt(lens.position.x + nx, lens.position.y, lens.position.z + nz); lens.rotateX(Math.PI / 2); lens.userData.noMerge = false;
        c.fixture(x - nx * 0.6, wy - 0.3, z - nz * 0.6, { color: 0x9fdcff, intensity: 0.9, range: 6, pool: 0, height: 0 });
      });
    }
    return { waterY: wy, water: w, bottom };
  }
  function perimeter(p) { let L = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); } return L; }
  // n evenly spaced points along a closed outline with outward normals (CCW in plan → outward = (dz, -dx))
  function sampleAlong(p, n) {
    const per = perimeter(p), out = [], s = S.area(p) > 0 ? 1 : -1; let acc = 0, k = 0;
    for (let i = 0; i < p.length && k < n; i++) {
      const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      while (k < n && (k + 0.5) * per / n <= acc + L) { const t = ((k + 0.5) * per / n - acc) / L, dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, dz * s, -dx * s]); k++; }
      acc += L;
    }
    return out;
  }
  // deck slab around a pool (rect footprint minus the pool + coping)
  function deck(c, L, W, holes, mat, y = 0, h = 0.05) { H.slab(c.group, S.rect(L, W), y - h, h, mat, { holes, cast: false }); }
  // stainless ladder hung on the wall at (x,z) facing the water along (nx,nz) (outward normal of the wall)
  function ladder(c, x, z, nx, nz, wy) {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(-nx, -nz); c.group.add(g);
    for (const sx of [-0.25, 0.25]) H.tube(g, [[sx, -1.1, 0.16], [sx, -0.2, 0.16], [sx, 0.25, 0.12], [sx, 0.85, -0.12], [sx, 0.9, -0.38], [sx, 0.75, -0.45], [sx, 0, -0.45]], 0.021, 'metal.chrome', { seg: 10 });
    for (let i = 0; i < 3; i++) H.box(g, 0.5, 0.03, 0.08, 'metal.brushedSteel', 0, -0.35 - i * 0.28 + wy * 0, 0.12, { r: 0.008 });
  }
  function steps(c, x, z, rotY, width, n, rise, run, wy, mat) {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; c.group.add(g);
    for (let i = 0; i < n; i++) { const top = -(i + 1) * rise + 0.02; H.box(g, width, rise * (n - i) + 0.02, run, mat, 0, top - rise * (n - i - 1) - 0.02, i * run + run / 2); H.box(g, width, 0.03, 0.05, c.underwater('mosaic.deepblue', { waterY: wy }), 0, top - 0.01, i * run + 0.025, { cast: false }); }
    return g;
  }

  // ======================================================================= OLYMPIC 50 m
  D('pool.olympic50', {
    name: 'Bể bơi Olympic 50 m', en: 'Olympic 50 m pool', desc: 'Bể thi đấu 50 m chuẩn FINA: 8/10 làn × 2.5 m, sâu 2–3 m, máng tràn sát sàn có tấm lưới, phao phân làn, bục xuất phát, cờ bơi ngửa, vạch đáy T, thang inox, đèn dưới nước, ghế cứu hộ.',
    size: { L: 58, W: 35, H: 2.4 }, min: { L: 30, W: 16 }, max: { L: 70, W: 45 },
    params: { lanes: { type: 'int', default: 10, min: 4, max: 10, label: 'Số làn' }, depth: { type: 'number', default: 2.0, min: 1.35, max: 3.0, label: 'Độ sâu (m)' }, poolLength: { type: 'number', default: 50, min: 25, max: 50, label: 'Chiều dài bể (m)' },
      laneRopes: { type: 'bool', default: true }, blocks: { type: 'bool', default: true, label: 'Bục xuất phát' }, flags: { type: 'bool', default: true, label: 'Cờ bơi ngửa' }, loungers: { type: 'int', default: 12, min: 0, max: 40 } },
    materials: { deck: 'paver.travertine', tile: 'mosaic.aqua', lane: 'mosaic.deepblue' },
    build(c) {
      const { L, W, p } = c, PL = Math.min(p.poolLength, L - 4), PW = Math.min(p.lanes * 2.5, W - 4), out = S.rect(PL, PW), wy = -0.03;
      const B = basin(c, out, { depth: p.depth, waterY: wy, gutter: true, tile: c.mats.tile, preset: 'pool', lightSpacing: 7.5 });
      deck(c, L, W, [S.offset(out, 0.62).slice().reverse()], c.m.deck);
      const laneM = c.underwater(c.mats.lane, { waterY: wy });
      for (let i = 0; i < p.lanes; i++) {                                   // floor lane lines with T ends + wall targets
        const z = -PW / 2 + 1.25 + i * 2.5, fy = wy - p.depth + 0.004;
        H.box(c.group, PL - 4, 0.006, 0.25, laneM, 0, fy, z, { cast: false }); for (const sx of [-1, 1]) { H.box(c.group, 0.25, 0.006, 1.0, laneM, sx * (PL / 2 - 2), fy, z, { cast: false }); H.box(c.group, 0.02, 0.5, 0.25, laneM, sx * (PL / 2 - 0.012), fy, z, { cast: false }); H.box(c.group, 0.02, 0.25, 0.5, laneM, sx * (PL / 2 - 0.012), wy - 0.55, z, { cast: false }); }
      }
      if (p.laneRopes) {                                                     // instanced floats, red near the walls
        const geo = new T.CylinderGeometry(0.07, 0.07, 0.14, 8); geo.rotateZ(Math.PI / 2);
        const mats = [], cols = []; const red = new T.Color(0xd23a2e), blue = new T.Color(0x2b6cb0), yellow = new T.Color(0xf2c230), green = new T.Color(0x3f9a4a);
        for (let r = 1; r < p.lanes; r++) { const z = -PW / 2 + r * 2.5, base = r === 1 || r === p.lanes - 1 ? green : r % 2 ? blue : yellow; for (let x = -PL / 2 + 0.1; x <= PL / 2 - 0.1; x += 0.15) { mats.push(H.mat4(x, wy + 0.01, z)); cols.push(Math.abs(x) > PL / 2 - 5 ? red : base); } }
        const im = H.instanced(c.group, geo, OM.plastic('white', { gloss: 0.3 }), mats); cols.forEach((col, i) => im.setColorAt(i, col.clone().convertSRGBToLinear())); im.instanceColor.needsUpdate = true;
        for (let r = 1; r < p.lanes; r++) for (const sx of [-1, 1]) H.cyl(c.group, 0.03, 0.03, 0.12, 'metal.chrome', sx * (PL / 2 + 0.05), wy - 0.05, -PW / 2 + r * 2.5, 10);
      }
      if (p.blocks) for (let i = 0; i < p.lanes; i++) {                    // starting blocks at the +x end
        const z = -PW / 2 + 1.25 + i * 2.5, x = PL / 2 + 0.55, g = new T.Group(); g.position.set(x, 0, z); c.group.add(g);
        H.box(g, 0.5, 0.06, 0.6, 'concrete.smooth', 0.05, 0, 0); H.box(g, 0.3, 0.6, 0.12, 'metal.brushedSteel', 0.12, 0.06, 0, { r: 0.02 });
        const top = H.box(g, 0.74, 0.06, 0.52, 'plastic.white', -0.1, 0.66, 0, { r: 0.015 }); top.rotation.z = 0.1;
        const pad = H.box(g, 0.7, 0.01, 0.48, 'rubber.#3a6ea8', -0.1, 0.725, 0, { cast: false }); pad.rotation.z = 0.1;
        H.box(g, 0.12, 0.1, 0.4, 'plastic.white', 0.1, 0.72, 0, { r: 0.01, rotZ: 0.6 });
        for (const sz of [-0.2, 0.2]) H.tube(g, [[-0.38, 0.6, sz], [-0.42, 0.45, sz], [-0.4, 0.05, sz]], 0.016, 'metal.chrome', { seg: 6 });
        const num = new T.Mesh(new T.PlaneGeometry(0.3, 0.3), H.textMaterial(String(i + 1), { color: '#ffffff', bg: '#1f4f86', w: 128, h: 128, font: 'Helvetica, Arial, sans-serif', metal: 0, rough: 0.5 }));
        num.position.set(0.12 + 0.065, 0.4, 0); num.rotation.y = Math.PI / 2; g.add(num);
        c.collider({ type: 'box', x: x - 0.05, z, w: 0.75, d: 0.55, h: 0.75 });
      }
      if (p.flags) for (const sx of [-1, 1]) {                             // backstroke flags 5 m from each wall
        const x = sx * (PL / 2 - 5), zE = PW / 2 + 1.2; for (const sz of [-1, 1]) { H.cyl(c.group, 0.035, 0.035, 2.0, 'metal.brushedSteel', x, 0, sz * zE, 10); c.collider({ type: 'circle', x, z: sz * zE, r: 0.1, h: 2 }); }
        const n = Math.round(zE * 2 / 0.4), tri = new T.BufferGeometry(); tri.setAttribute('position', new T.Float32BufferAttribute([-0.1, 0, 0, 0.1, 0, 0, 0, -0.22, 0], 3)); tri.computeVertexNormals();
        const fm = []; for (let k = 0; k < n; k++) fm.push(H.mat4(x, 1.82, -zE + (k + 0.5) * (2 * zE / n), Math.PI / 2));
        const fl = H.instanced(c.group, tri, OM.plain(0xffffff, 0.8), fm, { cast: false }); fl.material = fl.material.clone(); fl.material.side = T.DoubleSide;
        const pal = [0xd23a2e, 0xffffff, 0x2b6cb0]; fm.forEach((_, k) => fl.setColorAt(k, new T.Color(pal[k % 3]).convertSRGBToLinear())); fl.instanceColor.needsUpdate = true;
        H.tube(c.group, [[x, 1.84, -zE], [x, 1.8, 0], [x, 1.84, zE]], 0.004, 'powder.black', { seg: 4, cast: false });
      }
      for (const [x, z, nx, nz] of [[-PL / 2 + 3, -PW / 2, 0, -1], [PL / 2 - 3, PW / 2, 0, 1], [-PL / 2 + 3, PW / 2, 0, 1], [PL / 2 - 3, -PW / 2, 0, -1]]) ladder(c, x, z, nx, nz, wy);
      // lifeguard chair, loungers, showers
      const lg = new T.Group(); lg.position.set(0, 0, -PW / 2 - 1.6); c.group.add(lg);
      for (const [a, b] of [[-0.35, -0.3], [0.35, -0.3], [-0.35, 0.3], [0.35, 0.3]]) H.box(lg, 0.06, 1.9, 0.06, 'plastic.white', a, 0, b, { r: 0.01, rotX: b * 0.15 });
      H.box(lg, 0.7, 0.05, 0.6, 'plastic.white', 0, 1.6, 0, { r: 0.02 }); H.box(lg, 0.7, 0.5, 0.05, 'plastic.white', 0, 1.65, -0.3, { r: 0.02 }); for (let i = 0; i < 4; i++) H.box(lg, 0.62, 0.035, 0.08, 'plastic.white', 0, 0.35 + i * 0.35, 0.4 + i * 0.05);
      c.collider({ type: 'box', x: 0, z: -PW / 2 - 1.6, w: 0.9, d: 1.0, h: 2.1 });
      const nL = p.loungers, side = W / 2 - 1.2;
      for (let i = 0; i < nL; i++) { const x = -L / 2 + 4 + (i % Math.ceil(nL / 2)) * Math.min(1.1, (L - 8) / Math.ceil(nL / 2)), z = i < Math.ceil(nL / 2) ? side : -side; if (Math.abs(x) < 3 && z < 0) continue; c.F.lounger(c, x, z, z > 0 ? Math.PI : 0, { towel: i % 3 === 0 ? 'fabric.navy' : null }); }
      for (const sx of [-1, 1]) c.F.showerPost(c, sx * (L / 2 - 1.2), -W / 2 + 1.2, 0);
      return { footprint: S.rect(L, W) };
    },
  });

  // ======================================================================= INFINITY EDGE
  D('pool.infinity', {
    name: 'Bể bơi vô cực', en: 'Infinity-edge pool', desc: 'Bể tràn vô cực trên bục nâng: cạnh trước tràn nước xuống máng thu ẩn, gạch mosaic tối tạo hiệu ứng gương, sàn gỗ/đá, bậc xuống nước góc, ghế tắm nắng và dù, bậc lên bục.',
    size: { L: 30, W: 14, H: 1.6 }, min: { L: 10, W: 7 }, max: { L: 80, W: 30 },
    params: { podium: { type: 'number', default: 1.1, min: 0, max: 3, label: 'Cao bục (m)' }, depth: { type: 'number', default: 1.4, min: 0.9, max: 2.2 }, sunShelf: { type: 'bool', default: true, label: 'Bậc tắm nắng trong nước' }, loungers: { type: 'int', default: 8, min: 0, max: 30 }, edge: { type: 'enum', default: 'front', options: ['front', 'front+right'] } },
    materials: { deck: 'deck.ipe', tile: 'mosaic.black', coping: 'paver.basalt', cladding: 'stone.ledge' },
    build(c) {
      const { L, W, p } = c, P = p.podium, backDeck = Math.min(4.5, W * 0.35), side = 1.2, front = 0.9;
      const PL = L - side * 2, PWd = W - backDeck - front, pz = -W / 2 + backDeck + PWd / 2, out = S.rect(PL, PWd, 0, pz), wy = P - 0.005;
      // podium: stone-clad perimeter + deck (U-shape around the pool, open on the vanishing edge)
      const ez = pz + PWd / 2, x0 = -PL / 2 - 0.3, x1 = PL / 2 + 0.3, zb = pz - PWd / 2 - 0.3;
      if (P > 0.05) { H.band(c.group, S.rect(L, ez + W / 2, 0, (ez - W / 2) / 2), -0.3, 0, 0, P - 0.06, c.m.cladding); c.collider({ type: 'box', x: 0, z: (ez - W / 2) / 2, w: L, d: ez + W / 2, h: P, kind: 'walkable' }); }
      for (const [a1, b1, a2, b2] of [[-L / 2, -W / 2, L / 2, zb], [-L / 2, zb, x0, ez], [x1, zb, L / 2, ez]]) H.boxMM(c.group, a1, P - 0.06, b1, a2, P, b2, c.m.deck, { cast: false });
      // basin with no coping on the vanishing edge: draw coping on 3 sides only
      const B = basin(c, out, { depth: p.depth, depthShallow: p.sunShelf ? p.depth * 0.8 : p.depth, waterY: wy, topY: P, tile: c.mats.tile, coping: c.mats.coping, copingW: 0.01, preset: 'infinity', waterline: false, excavate: P - p.depth < -0.05 });
      for (const [x1, z1, x2, z2] of [[-PL / 2 - 0.35, pz - PWd / 2 - 0.35, PL / 2 + 0.35, pz - PWd / 2], [-PL / 2 - 0.35, pz - PWd / 2, -PL / 2, pz + PWd / 2], [PL / 2, pz - PWd / 2, PL / 2 + 0.35, pz + PWd / 2]]) H.boxMM(c.group, x1, P - 0.02, z1, x2, P + 0.04, z2, c.m.coping, { r: 0.012 });
      // vanishing edge: knife edge at water level, sheet of water into a catch trough at the foot of the podium
      H.boxMM(c.group, -PL / 2, 0.45, ez, PL / 2, P - 0.012, ez + 0.12, c.underwater(c.mats.tile, { waterY: wy }));
      const sheetH = Math.max(0.3, P - 0.5), sh = c.sheet(PL, sheetH, { speed: 1.2, opacity: 0.55 }); if (sh) sh.position.set(0, 0.5 + sheetH / 2 - 0.02, ez + 0.13);
      H.band(c.group, S.rect(PL + 0.4, front - 0.1, 0, ez + front / 2 + 0.07), -0.12, 0, 0, 0.5, c.m.cladding);
      c.water(S.rect(PL + 0.16, front - 0.34, 0, ez + front / 2 + 0.07), 'pool', 0.42, { collide: true, depth: 0.3 });
      H.flat(c.group, S.rect(PL + 0.16, front - 0.34, 0, ez + front / 2 + 0.07), 0.12, c.underwater(c.mats.tile, { waterY: 0.42 }));
      // corner steps + ladder
      steps(c, -PL / 2 + 1.1, pz - PWd / 2 + 0.01, 0, 2.0, 4, 0.25, 0.4, wy, c.underwater(c.mats.tile, { waterY: wy }));
      // back steps up the podium (centre) + glass balustrade on the open sides
      if (P > 0.2) { const n = Math.round(P / 0.16), g = H.steps(c.group, 0, -W / 2 - 0.0, 3.0, n, P / n, 0.32, c.m.coping, Math.PI, 0); for (const sx of [-1.6, 1.6]) H.box(c.group, 0.1, P + 0.9, n * 0.32 + 0.1, c.m.cladding, sx, 0, -W / 2 - (n * 0.32) / 2 + 0.05); }
      // loungers + umbrellas on the back deck
      const n = p.loungers, step = Math.min(1.6, (L - 3) / Math.max(1, n));
      for (let i = 0; i < n; i++) { const x = -((n - 1) * step) / 2 + i * step; if (Math.abs(x) < 1.8 && P > 0.2) continue; c.F.lounger(c, x, -W / 2 + backDeck / 2 + 0.2, Math.PI, { y: P, towel: i % 2 ? 'fabric.charcoal' : null }); if (i % 2 === 1) c.F.umbrella(c, x - step / 2, -W / 2 + 0.9, 0, { y: P, size: 2.7, fabric: 'fabric.white' }); }
      // the planted strip on the open side
      for (const sx of [-1, 1]) c.plant('palm.fan', sx * (L / 2 - 0.6), -W / 2 + 0.7, { y: P, scale: 0.8 });
      return { footprint: S.rect(L, W) };
    },
  });

  // ======================================================================= KIDS POOL
  D('pool.kids', {
    name: 'Bể bơi trẻ em', en: 'Children\'s pool', desc: 'Bể nông 0.3–0.6 m dạng tự do, gạch mosaic sáng, nấm phun nước, cầu trượt mini composite, hàng rào kính an toàn 1.2 m, buồm che nắng, sàn cao su chống trơn.',
    size: { L: 14, W: 11, H: 3.5 }, min: { L: 7, W: 6 }, max: { L: 40, W: 30 },
    params: { depth: { type: 'number', default: 0.45, min: 0.25, max: 0.8 }, slide: { type: 'bool', default: true }, mushroom: { type: 'bool', default: true }, fence: { type: 'bool', default: true }, shade: { type: 'bool', default: true } },
    materials: { deck: 'rubber.sand', tile: 'mosaic.white', fence: 'glass.clear', sail: 'fabric.white' },
    build(c) {
      const { L, W, p } = c, out = S.blob(L / 2 - 2.2, W / 2 - 2.2, c.seed + 2, 0.12, 64), wy = -0.06;
      basin(c, out, { depthShallow: p.depth * 0.6, depthDeep: p.depth, waterY: wy, tile: c.mats.tile, coping: 'paver.sandstone', preset: 'kids', clarity: 0.9, lightSpacing: 5 });
      deck(c, L, W, [S.offset(out, 0.34).slice().reverse()], c.m.deck);
      if (p.mushroom) {                                                       // mushroom umbrella fountain with a ring of water
        const mx = -L * 0.12, mz = 0, g = new T.Group(); g.position.set(mx, wy - p.depth * 0.75, mz); c.group.add(g);
        H.cyl(g, 0.12, 0.16, 2.0, 'plastic.yellow', 0, 0, 0, 16); H.lathe(g, [[0, 0], [1.1, -0.05], [1.0, 0.18], [0.5, 0.4], [0, 0.45]], 'plastic.orange', 0, 2.0, 0, 32);
        for (let i = 0; i < 6; i++) H.sphere(g, 0.12, 'plastic.white', Math.cos(i) * 0.6, 2.34 - 0.05 * (i % 2), Math.sin(i) * 0.6, { seg: 10 });
        const list = []; for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; list.push({ p: [mx + Math.cos(a) * 1.08, wy - p.depth * 0.75 + 1.97, mz + Math.sin(a) * 1.08], v: [Math.cos(a) * 0.4, 0.05, Math.sin(a) * 0.4], spread: 0.1 }); }
        c.jets(list, { count: 22, size: 0.06, life: 0.9 }); c.collider({ type: 'circle', x: mx, z: mz, r: 0.25, h: 2.4 });
      }
      if (p.slide) {                                                          // mini slide from the deck into the water
        const sx = L * 0.22, sz = -W / 2 + 2.6, g = new T.Group(); g.position.set(sx, 0, sz); c.group.add(g);
        H.box(g, 1.0, 1.2, 1.0, 'plastic.blue', 0, 0, -0.8, { r: 0.08 }); H.steps(g, 0, -1.3, 0.7, 4, 0.3, 0.25, 'plastic.yellow', Math.PI, 0);
        const curve = []; for (let i = 0; i <= 12; i++) { const t = i / 12; curve.push([Math.sin(t * 1.2) * 0.5, 1.2 - t * 1.25, -0.3 + t * 2.4]); }
        H.tube(g, curve, 0.36, 'plastic.orange', { seg: 14 }); for (const s2 of [-1, 1]) H.tube(g, curve.map(q => [q[0] + s2 * 0.34, q[1] + 0.25, q[2]]), 0.04, 'plastic.yellow', { seg: 8 });
        c.collider({ type: 'box', x: sx, z: sz - 0.8, w: 1.1, d: 1.1, h: 1.6 });
      }
      if (p.fence) {                                                          // glass pool fence with a gate gap
        const r = S.rect(L - 0.4, W - 0.4), pts = [r[0], r[1], r[2], r[3], r[0]];
        for (let i = 0; i < 4; i++) { const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(len / 1.6);
          for (let k = 0; k < n; k++) { if (i === 2 && k === Math.floor(n / 2)) continue; const t0 = k / n, t1 = (k + 1) / n, A = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], Bb = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1];
            const gp = H.wall(c.group, [A[0] + (Bb[0] - A[0]) * 0.02, A[1] + (Bb[1] - A[1]) * 0.02], [Bb[0] - (Bb[0] - A[0]) * 0.02, Bb[1] - (Bb[1] - A[1]) * 0.02], 0.012, 1.15, c.m.fence, 0.08); gp.castShadow = false;
            H.box(c.group, 0.1, 0.12, 0.1, 'metal.brushedSteel', A[0], 0, A[1]); }
          c.collider({ type: 'box', x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, w: Math.max(0.05, Math.abs(b[0] - a[0])), d: Math.max(0.05, Math.abs(b[1] - a[1])), h: 1.2 }); }
      }
      if (p.shade) {                                                          // tensioned shade sail on 3 masts
        const A = [[-L / 2 + 1, 3.6, -W / 2 + 1], [L / 2 - 1, 3.0, -W / 2 + 1.5], [L * 0.1, 3.4, W / 2 - 1]];
        A.forEach(q => { H.cyl(c.group, 0.07, 0.09, q[1] + 0.2, 'powder.white', q[0], 0, q[2], 12); c.collider({ type: 'circle', x: q[0], z: q[2], r: 0.12, h: q[1] }); });
        const g = new T.BufferGeometry(), n = 10, pos = [], idx = [], uv = [];
        for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v; const x = A[0][0] * w + A[1][0] * u + A[2][0] * v, z = A[0][2] * w + A[1][2] * u + A[2][2] * v, y = A[0][1] * w + A[1][1] * u + A[2][1] * v - 0.35 * 4 * Math.min(u + v, 1) * (w + 0.0001) * 0 - 0.6 * (u * v + v * w + w * u); pos.push(x, y, z); uv.push(x, z); }
        let k = 0; const row = []; for (let i = 0; i <= n; i++) { row.push(k); k += n - i + 1; }
        for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) { const a = row[i] + j, b = row[i + 1] + j, cc = a + 1; idx.push(a, b, cc); if (j < n - i - 1) idx.push(b, b + 1, cc); }
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('uv2', g.attributes.uv); g.setIndex(idx); g.computeVertexNormals();
        const sm = OM.get(c.mats.sail).clone(); sm.side = T.DoubleSide; const sail = new T.Mesh(g, sm); sail.castShadow = true; sail.receiveShadow = true; c.group.add(sail);
      }
      for (let i = 0; i < 4; i++) c.F.lounger(c, -L / 2 + 1.4 + i * 1.0, W / 2 - 1.3, Math.PI, { cushion: 'fabric.terracotta', y: 0 });
      return { footprint: S.rect(L, W) };
    },
  });

  // ======================================================================= JACUZZI ISLAND
  D('pool.jacuzzi-island', {
    name: 'Đảo Jacuzzi', en: 'Jacuzzi island', desc: 'Bể sục tròn nâng cao ốp đá đặt trên đảo giữa hồ bơi, nước sủi bọt và tràn mép xuống hồ, lối bước đá nối ra sàn, cây cau và đèn ngầm.',
    size: { L: 18, W: 14, H: 1.2 }, min: { L: 9, W: 8 }, max: { L: 40, W: 30 },
    params: { spaDiameter: { type: 'number', default: 3.4, min: 2.2, max: 5 }, raised: { type: 'number', default: 0.45, min: 0.2, max: 0.8 }, steppingStones: { type: 'bool', default: true } },
    materials: { deck: 'paver.travertine', tile: 'mosaic.aqua', spaTile: 'mosaic.emerald', cladding: 'stone.ledge' },
    build(c) {
      const { L, W, p } = c, out = S.blob(L / 2 - 1.6, W / 2 - 1.6, c.seed + 11, 0.1, 72), wy = -0.08;
      basin(c, out, { depth: 1.3, waterY: wy, tile: c.mats.tile, preset: 'pool' });
      deck(c, L, W, [S.offset(out, 0.34).slice().reverse()], c.m.deck);
      const R = p.spaDiameter / 2, iR = R + 0.9, cx = L * 0.08, cz = -W * 0.04;
      // island
      H.slab(c.group, S.ellipse(iR, iR * 0.92, 48, cx, cz), wy - 1.4, 1.4 + 0.02 - wy - 0.0, c.underwater(c.mats.tile, { waterY: wy }));
      H.slab(c.group, S.ellipse(iR, iR * 0.92, 48, cx, cz), -0.02, 0.06, c.m.deck, { bevel: 0.02, cast: false });
      // raised spa: clad ring, spill lip, bubbling water
      const sy = p.raised;
      H.band(c.group, S.ellipse(R, R, 48, cx, cz), 0, 0.28, 0.04, sy, c.m.cladding);
      H.band(c.group, S.ellipse(R, R, 48, cx, cz), -0.02, 0.34, sy + 0.04, 0.06, 'paver.basalt', { bevel: 0.01 });
      H.slab(c.group, S.ellipse(R, R, 48, cx, cz), sy - 0.9, 0.05, c.underwater(c.mats.spaTile, { waterY: sy + 0.06 }));
      H.band(c.group, S.ellipse(R - 0.45, R - 0.45, 40, cx, cz), 0, 0.45, sy - 0.88, 0.45, c.underwater(c.mats.spaTile, { waterY: sy + 0.06 }));   // bench seat
      c.water(S.ellipse(R - 0.01, R - 0.01, 48, cx, cz), 'jacuzzi', sy + 0.06, { depth: 0.9, lit: true });
      const bub = c.bubbles(R * 0.85, { count: 300 }); if (bub) bub.position.set(cx, sy + 0.06, cz);
      c.fixture(cx, sy - 0.3, cz, { color: 0x9fdcff, intensity: 1.0, range: 5, pool: 0 });
      c.collider({ type: 'circle', x: cx, z: cz, r: R + 0.3, h: sy + 0.1 });
      for (let i = 0; i < 2; i++) { const a = 2.2 + i * 2.6; c.plant(i ? 'palm.royal' : 'palm.coconut', cx + Math.cos(a) * (iR - 0.4), cz + Math.sin(a) * (iR - 0.4) * 0.92, { scale: i ? 0.55 : 0.7 }); }
      H.steps(c.group, cx, cz - R - 0.55, 0.9, 2, sy / 2, 0.28, 'paver.basalt', 0, 0);
      // stepping stones from the deck to the island
      if (p.steppingStones) { const n = 6, x0 = cx, z0 = cz - iR, z1 = -W / 2 + 1.2; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, z = z0 + (z1 - z0) * t; H.cyl(c.group, 0.45, 0.45, 1.5, 'stone.slate', x0 + Math.sin(i * 1.3) * 0.3, wy - 1.42, z, 24); } }
      return { footprint: S.rect(L, W) };
    },
  });

  // ======================================================================= SUN SHELF / IN-WATER LOUNGING
  D('pool.sunshelf', {
    name: 'Khu tắm nắng dưới nước', en: 'Sun shelf (in-water loungers)', desc: 'Bậc nông 0.2–0.3 m nối hồ sâu: ghế nằm đặt chìm trong nước, dù cắm hốc chìm, bậc xuống nước, sủi bọt nhẹ; có thể ghép cạnh hồ bơi chính.',
    size: { L: 14, W: 8, H: 3 }, min: { L: 6, W: 4 }, max: { L: 40, W: 20 },
    params: { shelfDepth: { type: 'number', default: 0.25, min: 0.15, max: 0.4 }, loungers: { type: 'int', default: 6, min: 0, max: 20 }, umbrellas: { type: 'bool', default: true } },
    materials: { deck: 'paver.travertine', tile: 'mosaic.sand', lounger: 'concrete.smooth' },
    build(c) {
      const { L, W, p } = c, out = S.roundRect(L - 2.4, W - 2.4, 1.2), wy = -0.08, shelfW = (W - 2.4) * 0.62;
      basin(c, out, { depth: 1.3, waterY: wy, tile: c.mats.tile, preset: 'kids', clarity: 0.9 });
      deck(c, L, W, [S.offset(out, 0.34).slice().reverse()], c.m.deck);
      const z0 = -(W - 2.4) / 2, tileM = c.underwater(c.mats.tile, { waterY: wy });
      H.boxMM(c.group, -(L - 2.4) / 2 + 0.01, wy - 1.35, z0 + 0.01, (L - 2.4) / 2 - 0.01, wy - p.shelfDepth, z0 + shelfW, tileM);
      H.boxMM(c.group, -(L - 2.4) / 2 + 0.01, wy - p.shelfDepth - 0.02, z0 + shelfW - 0.04, (L - 2.4) / 2 - 0.01, wy - p.shelfDepth + 0.01, z0 + shelfW + 0.02, c.underwater('mosaic.deepblue', { waterY: wy }));
      const n = p.loungers, sp = (L - 4) / Math.max(1, n);
      for (let i = 0; i < n; i++) {                                           // sculpted in-water loungers
        const x = -(L - 4) / 2 + sp * (i + 0.5), g = new T.Group(); g.position.set(x, wy - p.shelfDepth, z0 + shelfW * 0.45); c.group.add(g);
        const prof = new T.Shape([[-0.95, 0], [0.95, 0], [0.95, 0.12], [0.1, 0.16], [-0.45, 0.32], [-0.95, 0.62], [-1.0, 0.55], [-0.95, 0.0]].map(q => new T.Vector2(q[0], q[1])));
        const eg = new T.ExtrudeGeometry(prof, { depth: 0.7, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 }); eg.translate(0, 0, -0.35); eg.rotateY(Math.PI / 2); OM.uv.planar(eg, 'x');
        const lm = new T.Mesh(eg, c.underwater(c.mats.lounger, { waterY: wy })); lm.castShadow = lm.receiveShadow = true; g.add(lm);
        if (p.umbrellas && i % 2 === 0) c.F.umbrella(c, x + sp / 2, z0 + shelfW * 0.12, 0, { y: wy - p.shelfDepth, size: 2.6, height: 2.6 });
      }
      steps(c, (L - 2.4) / 2 - 1.2, z0 + shelfW + 0.01, 0, 1.8, 4, 0.27, 0.35, wy, tileM);
      const list = []; for (let i = 0; i < 6; i++) list.push({ p: [-(L - 4) / 2 + i * (L - 4) / 5, wy - p.shelfDepth + 0.02, z0 + shelfW * 0.9], v: [0, 1.3, 0], spread: 0.15 });
      c.jets(list, { count: 30, size: 0.05 });
      return { footprint: S.rect(L, W) };
    },
  });
  TD.pools = { basin, sampleAlong, deck, ladder, steps };
})(window);
