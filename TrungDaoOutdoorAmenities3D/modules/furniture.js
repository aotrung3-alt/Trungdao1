/*
 * modules/furniture.js — shared outdoor furniture, lighting and small-structure builders (TDOA_Furniture)
 * plus their stand-alone modules (furniture.*, light.*). Every builder: F.name(ctx, x, z, rotY, opts) builds in
 * the module's local frame, adds its own collider and returns the THREE.Group. Real-world dimensions (metres).
 */
(function (global) {
  'use strict';
  const T = THREE, TD = global.TDOA, H = TD.helpers, S = TD.shapes, OM = global.OutdoorMaterials, IL = global.InteriorLib;
  const cushionGeo = (() => { const c = new Map(); return (w, h, d, puff = 0.02) => { const k = [w, h, d, puff].map(v => v.toFixed(3)).join(); if (!c.has(k)) c.set(k, IL.geometry.cushion(w, h, d, { puff, sag: 0.01 })); return c.get(k); }; })();
  function G(ctx, x, z, rotY = 0, o = {}) { const g = new T.Group(); g.position.set(x, o.y || 0, z); g.rotation.y = rotY; (o.parent || ctx.group).add(g); return g; }
  function col(ctx, x, z, w, d, h, rot, kind = 'solid', y = 0) { ctx.collider({ type: 'box', x, z, w, d, h, rot, kind, y }); }
  function cushion(g, w, h, d, mat, x, y, z, rx = 0) { const m = new T.Mesh(cushionGeo(w, h, d), OM.get(mat)); m.position.set(x, y + h / 2, z); m.rotation.x = rx; m.castShadow = m.receiveShadow = true; g.add(m); return m; }
  // local→module transform for colliders of rotated sub-groups
  const rotP = (x, z, r, lx, lz) => [x + lx * Math.cos(r) + lz * Math.sin(r), z - lx * Math.sin(r) + lz * Math.cos(r)];

  const F = {
    // ------------------------------------------------------------- seating
    bench(ctx, x, z, rotY = 0, o = {}) {
      const L = o.length || 1.8, back = o.back !== false, g = G(ctx, x, z, rotY, o), wood = o.wood || 'timber.teak', frame = o.frame || 'powder.charcoal';
      for (const sx of [-1, 1]) {                                                      // cast side frames
        const px = sx * (L / 2 - 0.12);
        const side = [[-0.26, 0], [-0.2, 0], [-0.17, 0.4], [0.2, 0.4], [0.22, 0], [0.28, 0], [0.24, 0.45], [-0.22, 0.45]];
        const sh = new T.Shape(side.map(p => new T.Vector2(p[0], p[1]))); const eg = new T.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 });
        eg.translate(0, 0, -0.025); eg.rotateY(Math.PI / 2); const m = new T.Mesh(eg, OM.get(frame)); m.position.set(px, 0, 0); m.castShadow = true; g.add(m);
        if (back) { H.box(g, 0.05, 0.42, 0.05, frame, px, 0.44, -0.24, { r: 0.008, rotX: -0.22 }); }
        if (o.arms !== false && back) { H.box(g, 0.07, 0.035, 0.5, wood, px, 0.66, -0.02, { r: 0.01 }); H.box(g, 0.035, 0.2, 0.035, frame, px, 0.45, 0.18, { r: 0.006 }); }
      }
      for (let i = 0; i < 5; i++) H.box(g, L, 0.035, 0.085, wood, 0, 0.42, -0.2 + i * 0.1, { r: 0.008 });
      if (back) for (let i = 0; i < 3; i++) { const b = H.box(g, L - 0.04, 0.085, 0.03, wood, 0, 0.52 + i * 0.11, -0.27 - i * 0.025, { r: 0.008 }); b.rotation.x = -0.22; }
      col(ctx, x, z, L, 0.6, 0.8, rotY); return g;
    },
    lounger(ctx, x, z, rotY = 0, o = {}) {        // sun lounger 2.0 × 0.72, back raised 40°; front = foot end (+Z)
      const g = G(ctx, x, z, rotY, o), fr = o.frame || 'powder.white', cu = o.cushion || 'fabric.white', wood = o.wood || 'timber.teak';
      for (const sx of [-0.34, 0.34]) { H.box(g, 0.05, 0.05, 1.95, fr, sx, 0.26, 0, { r: 0.012 }); H.box(g, 0.05, 0.26, 0.05, fr, sx, 0, 0.9, { r: 0.012 }); }
      H.cyl(g, 0.07, 0.07, 0.04, 'powder.charcoal', -0.34, 0.07, -0.88, 12, { rotZ: Math.PI / 2 }); H.cyl(g, 0.07, 0.07, 0.04, 'powder.charcoal', 0.34, 0.07, -0.88, 12, { rotZ: Math.PI / 2 });
      for (let i = 0; i < 12; i++) H.box(g, 0.66, 0.02, 0.06, wood, 0, 0.3, -0.05 + i * 0.08, { r: 0.006 });
      cushion(g, 0.66, 0.08, 1.2, cu, 0, 0.32, 0.36);
      const back = new T.Group(); back.position.set(0, 0.32, -0.26); back.rotation.x = -0.75; g.add(back);
      for (let i = 0; i < 7; i++) H.box(back, 0.66, 0.02, 0.06, wood, 0, 0, -0.05 - i * 0.08, { r: 0.006 });
      cushion(back, 0.66, 0.08, 0.66, cu, 0, 0.02, -0.33);
      if (o.towel) { const t = H.box(g, 0.5, 0.012, 0.9, o.towel, 0, 0.405, 0.4, { r: 0.004 }); t.receiveShadow = true; }
      col(ctx, x, z, 0.75, 2.0, 0.45, rotY, 'solid'); return g;
    },
    daybed(ctx, x, z, rotY = 0, o = {}) {        // round / square daybed with canopy (cabana style)
      const g = G(ctx, x, z, rotY, o), S0 = o.size || 2.0, base = o.base || 'rattan.grey', cu = o.cushion || 'fabric.sand';
      H.box(g, S0, 0.32, S0, base, 0, 0.05, 0, { r: 0.05 }); H.box(g, S0 - 0.1, 0.05, S0 - 0.1, 'powder.charcoal', 0, 0, 0);
      cushion(g, S0 - 0.12, 0.16, S0 - 0.12, cu, 0, 0.37, 0);
      for (let i = 0; i < 4; i++) cushion(g, 0.48, 0.42, 0.16, i % 2 ? 'fabric.taupe' : 'fabric.white', -S0 / 2 + 0.35 + i * (S0 - 0.7) / 3, 0.5, -S0 / 2 + 0.2, -0.2);
      if (o.canopy !== false) {
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) H.box(g, 0.08, 2.2, 0.08, o.frame || 'timber.teak', a * (S0 / 2 - 0.04), 0, b * (S0 / 2 - 0.04), { r: 0.01 });
        H.box(g, S0, 0.12, S0, o.frame || 'timber.teak', 0, 2.2, 0, { r: 0.01 }); H.box(g, S0 - 0.16, 0.02, S0 - 0.16, 'fabric.white', 0, 2.28, 0);
        for (const sx of [-1, 1]) { const c = TD.helpers.box(g, 0.02, 2.0, 0.5, 'fabric.white', sx * (S0 / 2 + 0.02), 0.15, -S0 / 2 + 0.3); c.castShadow = false; }
      }
      col(ctx, x, z, S0, S0, 0.6, rotY); return g;
    },
    chair(ctx, x, z, rotY = 0, o = {}) {           // dining armchair, seat 0.45, front +Z
      const g = G(ctx, x, z, rotY, o), fr = o.frame || 'powder.bronze', seat = o.seat || 'rattan.natural', w = 0.56;
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) H.box(g, 0.035, 0.45, 0.035, fr, sx * (w / 2 - 0.03), 0, sz * 0.24, { r: 0.006 });
      H.box(g, w, 0.04, 0.52, seat, 0, 0.43, 0, { r: 0.012 }); cushion(g, w - 0.06, 0.06, 0.46, o.cushion || 'fabric.sand', 0, 0.47, 0.01);
      const b = H.box(g, w, 0.4, 0.035, seat, 0, 0.47, -0.26, { r: 0.012 }); b.rotation.x = -0.12;
      for (const sx of [-1, 1]) { H.box(g, 0.035, 0.36, 0.035, fr, sx * (w / 2 - 0.03), 0.45, -0.24, { r: 0.006, rotX: -0.12 }); H.box(g, 0.05, 0.03, 0.48, fr, sx * (w / 2 - 0.03), 0.66, -0.02, { r: 0.008 }); }
      return g;
    },
    table(ctx, x, z, rotY = 0, o = {}) {           // dining / work table: rect or round
      const g = G(ctx, x, z, rotY, o), L = o.length || 1.8, W = o.width || 0.9, h = o.height || 0.75, top = o.top || 'timber.teak', fr = o.frame || 'powder.charcoal';
      if (o.round) { H.cyl(g, L / 2, L / 2, 0.035, top, 0, h - 0.035, 0, 40); H.cyl(g, 0.05, 0.06, h - 0.035, fr, 0, 0, 0, 12); H.cyl(g, 0.3, 0.32, 0.03, fr, 0, 0, 0, 24); }
      else {
        H.box(g, L, 0.04, W, top, 0, h - 0.04, 0, { r: 0.008 });
        for (const sx of [-1, 1]) { H.box(g, 0.06, h - 0.04, 0.06, fr, sx * (L / 2 - 0.12), 0, -(W / 2 - 0.1), { r: 0.006 }); H.box(g, 0.06, h - 0.04, 0.06, fr, sx * (L / 2 - 0.12), 0, W / 2 - 0.1, { r: 0.006 }); H.box(g, 0.05, 0.05, W - 0.2, fr, sx * (L / 2 - 0.12), h - 0.1, 0); }
        H.box(g, L - 0.24, 0.05, 0.05, fr, 0, h - 0.1, 0);
      }
      col(ctx, x, z, L, o.round ? L : W, h, rotY); return g;
    },
    diningSet(ctx, x, z, rotY = 0, o = {}) {       // table + chairs around
      const n = o.seats || 6, L = o.length || (n > 4 ? 2.0 : 1.2), W = o.width || 0.95, g = G(ctx, x, z, rotY, o);
      F.table(ctx, x, z, rotY, Object.assign({}, o, { length: L, width: W, round: o.round }));
      const per = o.round ? n : Math.floor(n / 2);
      for (let i = 0; i < n; i++) {
        let lx, lz, r;
        if (o.round) { const a = (i / n) * Math.PI * 2; lx = Math.cos(a) * (L / 2 + 0.38); lz = Math.sin(a) * (L / 2 + 0.38); r = -a - Math.PI / 2; }
        else { const side = i < per ? -1 : 1, k = i % per; lx = -L / 2 + (L / per) * (k + 0.5); lz = side * (W / 2 + 0.3); r = side < 0 ? 0 : Math.PI; }
        const [cx, cz] = rotP(x, z, rotY, lx, lz); F.chair(ctx, cx, cz, rotY + r, o);
      }
      col(ctx, x, z, L + 1.0, W + 1.1, 0.8, rotY, 'solid'); return g;
    },
    bistroSet(ctx, x, z, rotY = 0, o = {}) {      // cafe table Ø0.7 + 2–3 chairs
      F.table(ctx, x, z, rotY, { round: true, length: 0.7, height: 0.74, top: o.top || 'stone.marble', frame: 'powder.black', parent: o.parent, y: o.y });
      const n = o.seats || 2;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.4, [cx, cz] = rotP(x, z, rotY, Math.cos(a) * 0.62, Math.sin(a) * 0.62); F.chair(ctx, cx, cz, rotY - a - Math.PI / 2, Object.assign({ frame: 'powder.black', seat: 'rattan.natural' }, o)); }
    },
    picnicTable(ctx, x, z, rotY = 0, o = {}) {
      const g = G(ctx, x, z, rotY, o), L = o.length || 2.0, wood = o.wood || 'timber.cedar', fr = 'powder.charcoal';
      for (let i = 0; i < 5; i++) H.box(g, L, 0.04, 0.14, wood, 0, 0.72, -0.3 + i * 0.15, { r: 0.008 });
      for (const sz of [-1, 1]) for (let i = 0; i < 2; i++) H.box(g, L, 0.04, 0.14, wood, 0, 0.43, sz * (0.62 + i * 0.15 - 0.07), { r: 0.008 });
      for (const sx of [-1, 1]) { H.box(g, 0.06, 0.06, 1.75, fr, sx * (L / 2 - 0.25), 0.38, 0); for (const sz of [-1, 1]) { const l = H.box(g, 0.06, 0.82, 0.06, fr, sx * (L / 2 - 0.25), 0, sz * 0.3, { rotX: sz * 0.45 }); l.position.z = sz * 0.45; } }
      col(ctx, x, z, L, 1.8, 0.8, rotY); return g;
    },
    sofa(ctx, x, z, rotY = 0, o = {}) {           // outdoor modular sofa (rattan or teak frame), seats n, front +Z
      const n = o.seats || 3, w = 0.78 * n + 0.3, d = 0.92, g = G(ctx, x, z, rotY, o), base = o.base || 'rattan.grey', cu = o.cushion || 'fabric.sand';
      H.box(g, w, 0.34, d, base, 0, 0.06, 0, { r: 0.03 }); H.box(g, w - 0.06, 0.06, d - 0.06, 'powder.charcoal', 0, 0, 0);
      H.box(g, w, 0.42, 0.18, base, 0, 0.4, -d / 2 + 0.09, { r: 0.03 });
      for (const sx of [-1, 1]) H.box(g, 0.15, 0.28, d, base, sx * (w / 2 - 0.075), 0.4, 0, { r: 0.03 });
      for (let i = 0; i < n; i++) { const cx = -w / 2 + 0.15 + 0.39 + i * 0.78; cushion(g, 0.76, 0.16, d - 0.24, cu, cx, 0.4, 0.06); cushion(g, 0.72, 0.42, 0.16, cu, cx, 0.54, -d / 2 + 0.26, -0.18); }
      for (let i = 0; i < Math.max(2, n - 1); i++) { const p = new T.Mesh(cushionGeo(0.45, 0.42, 0.12, 0.04), OM.get(['fabric.terracotta', 'fabric.white', 'fabric.olive'][i % 3])); p.position.set(-w / 2 + 0.45 + i * (w - 0.9) / Math.max(1, n - 2), 0.78, -d / 2 + 0.38); p.rotation.x = -0.3; p.rotation.z = (i % 2 ? 1 : -1) * 0.08; p.castShadow = true; g.add(p); }
      col(ctx, x, z, w, d, 0.85, rotY); return g;
    },
    armchair(ctx, x, z, rotY = 0, o = {}) { return F.sofa(ctx, x, z, rotY, Object.assign({}, o, { seats: 1 })); },
    coffeeTable(ctx, x, z, rotY = 0, o = {}) {
      const g = G(ctx, x, z, rotY, o), L = o.length || 1.2, W = o.width || 0.7;
      H.box(g, L, 0.05, W, o.top || 'timber.teak', 0, 0.36, 0, { r: 0.012 }); H.box(g, L - 0.1, 0.03, W - 0.1, o.top || 'timber.teak', 0, 0.08, 0, { r: 0.008 });
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) H.box(g, 0.045, 0.36, 0.045, 'powder.charcoal', a * (L / 2 - 0.05), 0, b * (W / 2 - 0.05));
      if (o.decor !== false) { H.cyl(g, 0.09, 0.07, 0.22, 'ceramic.#e8e2d6', 0.25, 0.41, 0, 20); H.box(g, 0.32, 0.04, 0.24, 'timber.ipe', -0.2, 0.41, 0.05, { r: 0.01 }); }
      col(ctx, x, z, L, W, 0.42, rotY, 'low'); return g;
    },
    loungeSet(ctx, x, z, rotY = 0, o = {}) {      // sofa + 2 armchairs + coffee table + rug, footprint ≈ 4 × 3.6
      const g = G(ctx, x, z, rotY, o);
      const P = (lx, lz) => rotP(x, z, rotY, lx, lz);
      let [a, b] = P(0, -1.2); F.sofa(ctx, a, b, rotY, o);
      [a, b] = P(0, 0.1); F.coffeeTable(ctx, a, b, rotY, o);
      [a, b] = P(-1.65, 0.3); F.armchair(ctx, a, b, rotY + Math.PI / 2, o);
      [a, b] = P(1.65, 0.3); F.armchair(ctx, a, b, rotY - Math.PI / 2, o);
      const rug = H.box(g, 3.2, 0.012, 2.6, o.rug || 'fabric.taupe', 0, 0.005, -0.3, { r: 0.004 }); rug.castShadow = false;
      return g;
    },
    // ------------------------------------------------------------- shade
    umbrella(ctx, x, z, rotY = 0, o = {}) {        // centre-pole market umbrella Ø3 (o.cantilever for offset arm)
      const g = G(ctx, x, z, rotY, o), R = (o.size || 3) / 2, h = o.height || 2.5, fab = o.fabric || 'fabric.sand', fr = o.frame || 'timber.teak';
      const cx = o.cantilever ? R * 0.9 : 0;
      H.box(g, 0.55, 0.08, 0.55, 'concrete.dark', 0, 0, 0, { r: 0.02 });
      if (o.cantilever) { H.box(g, 0.08, h + 0.3, 0.08, 'powder.charcoal', 0, 0.08, 0, { r: 0.01 }); H.tube(g, [[0, h + 0.3, 0], [cx * 0.5, h + 0.55, 0], [cx, h + 0.45, 0]], 0.035, 'powder.charcoal'); }
      else H.cyl(g, 0.025, 0.025, h, fr, 0, 0.08, 0, 10);
      const ribs = 8, top = h + 0.25, can = new T.Group(); can.position.set(cx, 0, 0); g.add(can);
      const pos = [], idx = [], uv = [];
      for (let i = 0; i <= ribs * 4; i++) { const a = (i / (ribs * 4)) * Math.PI * 2, sc = 1 - 0.06 * Math.abs(Math.sin(a * ribs / 2)); for (let k = 0; k <= 6; k++) { const t = k / 6, r = R * t * sc, y = top - 0.55 * Math.pow(t, 1.3) + 0.03 * Math.sin(t * Math.PI); pos.push(Math.cos(a) * r, y, Math.sin(a) * r); uv.push(a * R, t * R); } }
      for (let i = 0; i < ribs * 4; i++) for (let k = 0; k < 6; k++) { const q = i * 7 + k; idx.push(q, q + 1, q + 7, q + 1, q + 8, q + 7); }
      const cg = new T.BufferGeometry(); cg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); cg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); cg.setAttribute('uv2', cg.attributes.uv); cg.setIndex(idx); cg.computeVertexNormals();
      const cm = OM.get(fab).clone(); cm.side = T.DoubleSide; const canopy = new T.Mesh(cg, cm); canopy.castShadow = true; canopy.receiveShadow = true; can.add(canopy);
      for (let i = 0; i < ribs; i++) { const a = (i / ribs) * Math.PI * 2; H.tube(can, [[0, top, 0], [Math.cos(a) * R * 0.5, top - 0.22, Math.sin(a) * R * 0.5], [Math.cos(a) * R * 0.98, top - 0.55, Math.sin(a) * R * 0.98]], 0.008, fr, { seg: 5 }); }
      H.cyl(can, 0.05, 0.03, 0.12, fr, 0, top, 0, 10);
      ctx.collider({ type: 'circle', x, z, r: 0.3, h: 2.2 }); return g;
    },
    pergola(ctx, x, z, rotY = 0, o = {}) {         // timber / aluminium pergola L×W×h with rafters or louvres; o.roof: 'open'|'glass'|'fabric'|'louvre'
      const g = G(ctx, x, z, rotY, o), L = o.length || 4, W = o.width || 3, h = o.height || 2.7, m = o.frame || 'timber.cedar', post = o.post || 0.14;
      const nx = Math.max(2, Math.round(L / 3.2) + 1), nz = Math.max(2, Math.round(W / 3.2) + 1);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { if (o.openFront && j === nz - 1 && i > 0 && i < nx - 1) continue; const px = -L / 2 + post / 2 + (L - post) * i / (nx - 1), pz = -W / 2 + post / 2 + (W - post) * j / (nz - 1); H.box(g, post, h, post, m, px, 0, pz, { r: 0.008 }); H.box(g, post + 0.06, 0.08, post + 0.06, 'concrete.smooth', px, 0, pz); const [cx, cz] = rotP(x, z, rotY, px, pz); col(ctx, cx, cz, post + 0.1, post + 0.1, h, rotY); }
      for (const sz of [-1, 1]) H.box(g, L + 0.3, 0.22, 0.08, m, 0, h, sz * (W / 2 - post / 2), { r: 0.006 });
      for (const sx of [-1, 1]) H.box(g, 0.08, 0.22, W, m, sx * (L / 2 - post / 2), h, 0, { r: 0.006 });
      const roof = o.roof || 'open';
      if (roof === 'louvre') { const n = Math.round(L / 0.2); for (let i = 0; i < n; i++) H.box(g, 0.17, 0.03, W - 0.1, 'powder.charcoal', -L / 2 + 0.1 + i * (L - 0.2) / (n - 1), h + 0.14, 0, { rotZ: 0.6 }); }
      else { const n = Math.round(L / 0.45) + 1; for (let i = 0; i < n; i++) H.box(g, 0.05, 0.16, W + 0.4, m, -L / 2 + 0.05 + i * (L - 0.1) / (n - 1), h + 0.22, 0, { r: 0.005 }); }
      if (roof === 'glass') { const gl = H.box(g, L + 0.2, 0.015, W + 0.3, 'glass.clear', 0, h + 0.38, 0); gl.castShadow = false; }
      if (roof === 'fabric') { for (let i = 0; i < 3; i++) { const s = H.box(g, L / 3 - 0.08, 0.01, W + 0.2, o.fabric || 'fabric.white', -L / 3 + i * L / 3, h + 0.39, 0); s.rotation.x = 0.02; } }
      if (o.lights) for (let i = 0; i < Math.max(1, Math.round(L / 2)); i++) { const px = -L / 2 + L * (i + 0.5) / Math.max(1, Math.round(L / 2)); H.tube(g, [[px, h, 0], [px, h - 0.6, 0]], 0.004, 'powder.black', { curve: false, seg: 4 }); H.lathe(g, [[0, 0], [0.16, 0.02], [0.2, 0.12], [0.05, 0.22], [0.02, 0.24]], 'rattan.natural', px, h - 0.84, 0, 18); const b = H.sphere(g, 0.05, OM.emissive(0xffd8a0, 2.2), px, h - 0.7, 0); b.castShadow = false; const [fx, fz] = rotP(x, z, rotY, px, 0); ctx.fixture(fx, h - 0.72, fz, { range: 6, intensity: 0.9, height: h - 0.72 }); }
      return g;
    },
    // pitched roof (hip/pyramid) over a polygon of n sides with radius R: rafters + ceiling boards + finial
    roofCone(ctx, g, n, R, y0, rise, o = {}) {
      const mat = o.roof || 'roof.slate', frame = o.frame || 'timber.cedar', over = o.overhang || 0.4, Rr = R + over, t = 0.06;
      const rot = n === 4 ? Math.PI / 4 : 0;
      let cone = new T.ConeGeometry(Rr / Math.cos(Math.PI / n), rise, n, 3, true); cone.rotateY(rot); cone.translate(0, y0 + rise / 2 + t, 0); cone = cone.toNonIndexed();
      { const p = cone.attributes.position, uv = new Float32Array(p.count * 2), sl = Math.hypot(rise, Rr) / Rr; for (let i = 0; i < p.count; i += 3) { const ax = p.getX(i + 1) - p.getX(i), ay = p.getY(i + 1) - p.getY(i), az = p.getZ(i + 1) - p.getZ(i), bx = p.getX(i + 2) - p.getX(i), by = p.getY(i + 2) - p.getY(i), bz = p.getZ(i + 2) - p.getZ(i), fx = ay * bz - az * by, fz = ax * by - ay * bx, cx0 = p.getX(i) + p.getX(i + 1) + p.getX(i + 2), cz0 = p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2), sg = fx * cx0 + fz * cz0 < 0 ? -1 : 1; const af = Math.atan2(sg * fz, sg * fx), tx = -Math.sin(af), tz = Math.cos(af), nx2 = Math.cos(af), nz2 = Math.sin(af); for (let k = 0; k < 3; k++) { const x = p.getX(i + k), z = p.getZ(i + k); uv[(i + k) * 2] = x * tx + z * tz; uv[(i + k) * 2 + 1] = -(x * nx2 + z * nz2) * sl; } } cone.setAttribute('uv', new T.BufferAttribute(uv, 2)); cone.setAttribute('uv2', cone.attributes.uv); cone.computeVertexNormals(); }
      const m = new T.Mesh(cone, OM.get(mat)); m.castShadow = true; m.receiveShadow = true; g.add(m);
      const under = new T.ConeGeometry(Rr / Math.cos(Math.PI / n) - 0.02, rise, n, 1, true); under.rotateY(rot); under.translate(0, y0 + rise / 2, 0); OM.uv.planar(under, 'y');
      const um = OM.get(o.ceiling || 'timber.cedar').clone(); um.side = T.BackSide; const u = new T.Mesh(under, um); u.receiveShadow = true; g.add(u);
      for (let i = 0; i < n; i++) { const a = rot + (i / n) * Math.PI * 2, rr = Rr / Math.cos(Math.PI / n); H.tube(g, [[Math.cos(a) * rr * 0.9, y0 + t + rise * 0.1 - 0.1, Math.sin(a) * rr * 0.9], [0, y0 + rise - 0.12, 0]], 0.045, frame, { curve: false, seg: 6 }); }
      // fascia ring
      const ring = []; for (let i = 0; i <= n; i++) { const a = rot + (i / n) * Math.PI * 2, rr = Rr / Math.cos(Math.PI / n); ring.push([Math.cos(a) * rr * 0.995, y0 + t - 0.02, Math.sin(a) * rr * 0.995]); }
      H.tube(g, ring, 0.05, frame, { curve: false, seg: 4 });
      H.cyl(g, 0.06, 0.12, 0.25, o.finial || 'metal.champagne', 0, y0 + rise + t - 0.05, 0, 12); H.sphere(g, 0.07, o.finial || 'metal.champagne', 0, y0 + rise + t + 0.24, 0, { seg: 12 });
    },
    // ------------------------------------------------------------- planters & small items
    planter(ctx, x, z, rotY = 0, o = {}) {
      const g = G(ctx, x, z, rotY, o), L = o.length || 1.2, W = o.width || 0.6, h = o.height || 0.6, mat = o.material || 'metal.corten';
      if (o.round) { H.cyl(g, L / 2, L / 2 * 0.86, h, mat, 0, 0, 0, 28); H.cyl(g, L / 2 - 0.03, L / 2 - 0.03, 0.02, 'ground.mulch', 0, h - 0.06, 0, 28); }
      else { H.band(g, S.rect(L, W), -0.03, 0, 0, h, mat); H.box(g, L - 0.06, 0.02, W - 0.06, 'ground.mulch', 0, h - 0.06, 0); }
      const sp = o.plant || 'shrub.boxwood';
      if (sp) { if (o.round || L < 1.3) ctx.plant(sp, x, z, { y: h - 0.05, height: o.plantHeight, collide: false }); else for (let i = 0; i < Math.round(L / 0.7); i++) { const [px, pz] = rotP(x, z, rotY, -L / 2 + 0.35 + i * 0.7, 0); ctx.plant(sp, px, pz, { y: h - 0.05, height: o.plantHeight, collide: false }); } }
      col(ctx, x, z, L, o.round ? L : W, h, rotY); return g;
    },
    bin(ctx, x, z, rotY = 0) { const g = G(ctx, x, z, rotY); H.cyl(g, 0.22, 0.2, 0.85, 'metal.brushedSteel', 0, 0, 0, 20); H.cyl(g, 0.23, 0.23, 0.06, 'powder.charcoal', 0, 0.85, 0, 20); H.box(g, 0.2, 0.06, 0.02, 'powder.black', 0, 0.7, 0.215); ctx.collider({ type: 'circle', x, z, r: 0.25, h: 0.9 }); return g; },
    bollard(ctx, x, z, rotY = 0, o = {}) {
      const g = G(ctx, x, z, rotY, o), h = o.height || 0.85;
      H.cyl(g, 0.08, 0.09, h - 0.18, 'powder.charcoal', 0, 0, 0, 16); H.cyl(g, 0.075, 0.075, 0.12, OM.emissive(0xffe2b8, 2), 0, h - 0.18, 0, 16); H.cyl(g, 0.11, 0.09, 0.06, 'powder.charcoal', 0, h - 0.06, 0, 16);
      ctx.fixture(x, h - 0.12, z, { range: 4.5, intensity: 0.6, pool: 1.4, height: h - 0.12 }); ctx.collider({ type: 'circle', x, z, r: 0.12, h }); return g;
    },
    poleLight(ctx, x, z, rotY = 0, o = {}) {
      const g = G(ctx, x, z, rotY, o), h = o.height || 4;
      H.cyl(g, 0.16, 0.2, 0.5, 'concrete.smooth', 0, 0, 0, 16); H.cyl(g, 0.05, 0.065, h - 0.5, 'powder.charcoal', 0, 0.5, 0, 12);
      H.lathe(g, [[0.02, 0.32], [0.18, 0.28], [0.26, 0.12], [0.28, 0.06], [0.2, 0.0], [0.02, 0]], 'powder.charcoal', 0, h - 0.1, 0, 24);
      H.cyl(g, 0.2, 0.2, 0.02, OM.emissive(0xfff0d8, 3), 0, h - 0.11, 0, 24);
      ctx.fixture(x, h - 0.15, z, { range: 14, intensity: 1.2, pool: 4.5, height: h - 0.15 }); ctx.collider({ type: 'circle', x, z, r: 0.2, h }); return g;
    },
    uplight(ctx, x, z, o = {}) { const g = G(ctx, x, z, 0, o); H.cyl(g, 0.07, 0.07, 0.02, OM.emissive(o.color || 0xffe8c8, 2.5), 0, 0, 0, 14); ctx.fixture(x, 0.1, z, { range: o.range || 7, intensity: o.intensity || 0.8, pool: 0, up: true, height: 0.1, color: o.color }); return g; },
    stringLights(ctx, pts, o = {}) {               // catenary festoon lights between [x,y,z] anchors
      const sag = o.sag || 0.35, bulbs = [], line = [];
      for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(3, Math.round(L / 0.5)); for (let k = 0; k <= n; k++) { const t = k / n, y = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t); const p = [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t]; line.push(p); if (k > 0 && k < n) bulbs.push(p); } }
      H.tube(ctx.group, line, 0.004, 'powder.black', { curve: false, seg: 4, cast: false });
      const geo = new T.SphereGeometry(0.035, 10, 8); geo.scale(1, 1.3, 1);
      H.instanced(ctx.group, geo, OM.emissive(0xffd49a, 3), bulbs.map(p => H.mat4(p[0], p[1] - 0.06, p[2])), { cast: false });
      bulbs.forEach((p, i) => { if (i % 8 === 4) ctx.fixture(p[0], p[1] - 0.1, p[2], { range: 6, intensity: 0.7, pool: 2, height: p[1] - 0.1 }); });
    },
    // ------------------------------------------------------------- kitchen / service
    bbqStation(ctx, x, z, rotY = 0, o = {}) {       // outdoor kitchen island: stone body, granite top, grill, sink; L≈2.6, D 0.75
      const g = G(ctx, x, z, rotY, o), L = o.length || 2.6, D = 0.75, body = o.body || 'stone.ledge', top = o.top || 'paver.basalt';
      H.box(g, L, 0.86, D, body, 0, 0, 0); H.box(g, L + 0.06, 0.04, D + 0.06, top, 0, 0.86, 0, { r: 0.008 });
      for (let i = 0; i < Math.floor(L / 0.6); i++) { H.box(g, 0.5, 0.6, 0.02, 'metal.brushedSteel', -L / 2 + 0.35 + i * 0.6, 0.12, D / 2 + 0.005, { r: 0.004 }); H.box(g, 0.25, 0.018, 0.03, 'metal.chrome', -L / 2 + 0.35 + i * 0.6, 0.62, D / 2 + 0.03, { r: 0.006 }); }
      const gx = -L / 2 + 0.55;                                                  // grill with open hood
      H.box(g, 0.78, 0.18, 0.52, 'metal.brushedSteel', gx, 0.9, 0, { r: 0.01 });
      for (let i = 0; i < 9; i++) H.box(g, 0.012, 0.012, 0.46, 'powder.black', gx - 0.34 + i * 0.085, 1.07, 0);
      const hood = new T.Group(); hood.position.set(gx, 1.08, -0.26); hood.rotation.x = -1.2; g.add(hood);
      H.box(hood, 0.78, 0.02, 0.5, 'metal.brushedSteel', 0, 0.16, 0.25, { r: 0.01 }); H.box(hood, 0.78, 0.18, 0.02, 'metal.brushedSteel', 0, 0, 0.5);
      for (let i = 0; i < 4; i++) H.cyl(g, 0.022, 0.022, 0.03, 'metal.chrome', gx - 0.24 + i * 0.16, 0.92, D / 2 - 0.08, 12, { rotX: Math.PI / 2 });
      const sx = L / 2 - 0.45; H.box(g, 0.45, 0.005, 0.38, 'metal.brushedSteel', sx, 0.895, 0); H.box(g, 0.4, 0.004, 0.33, 'powder.black', sx, 0.896, 0);
      H.tube(g, [[sx, 0.9, -0.24], [sx, 1.18, -0.24], [sx, 1.24, -0.12], [sx, 1.16, -0.02]], 0.012, 'metal.chrome');
      if (o.hoodLight !== false) ctx.fixture(x, 1.2, z, { range: 5, intensity: 0.6, height: 1.2 });
      col(ctx, x, z, L + 0.06, D + 0.06, 1.0, rotY); return g;
    },
    showerPost(ctx, x, z, rotY = 0) { const g = G(ctx, x, z, rotY); H.box(g, 0.5, 0.03, 0.5, 'paver.basalt', 0, 0, 0); H.cyl(g, 0.045, 0.045, 2.2, 'metal.brushedSteel', 0, 0.03, 0, 16); H.tube(g, [[0, 2.2, 0], [0, 2.3, 0.1], [0, 2.25, 0.3]], 0.025, 'metal.brushedSteel'); H.cyl(g, 0.12, 0.08, 0.04, 'metal.chrome', 0, 2.18, 0.3, 20); H.cyl(g, 0.03, 0.03, 0.12, 'metal.chrome', 0, 1.1, 0.06, 10, { rotX: Math.PI / 2 }); ctx.collider({ type: 'circle', x, z, r: 0.1, h: 2.3 }); return g; },
    drinkingFountain(ctx, x, z, rotY = 0) { const g = G(ctx, x, z, rotY); H.box(g, 0.4, 0.95, 0.4, 'concrete.smooth', 0, 0, 0, { r: 0.02 }); H.box(g, 0.34, 0.06, 0.3, 'metal.brushedSteel', 0, 0.95, 0.03, { r: 0.02 }); H.cyl(g, 0.02, 0.025, 0.08, 'metal.chrome', 0, 1.0, 0.05, 10); ctx.collider({ type: 'circle', x, z, r: 0.25, h: 1 }); return g; },
    bikeRack(ctx, x, z, rotY = 0, o = {}) {         // Sheffield hoops in a row (o.count), with optional parked bikes
      const g = G(ctx, x, z, rotY, o), n = o.count || 6, sp = 0.9;
      for (let i = 0; i < n; i++) { const px = (i - (n - 1) / 2) * sp; H.tube(g, [[px, 0, -0.35], [px, 0.72, -0.35], [px, 0.84, -0.22], [px, 0.84, 0.22], [px, 0.72, 0.35], [px, 0, 0.35]], 0.024, o.frame || 'metal.brushedSteel', { seg: 10 }); if (o.bikes !== false && i % 2 === 0) F.bicycle(g, px + 0.25, 0, i); }
      col(ctx, x, z, n * sp, 1.8, 1.0, rotY); return g;
    },
    bicycle(g, x, z, seed = 0) {                   // detailed city bike, length along local Z
      const b = new T.Group(); b.position.set(x, 0, z); g.add(b); const fr = ['powder.teal', 'powder.white', 'powder.black', 'powder.sage', 'powder.red'][seed % 5];
      for (const wz of [-0.52, 0.52]) {
        const tire = new T.Mesh(new T.TorusGeometry(0.33, 0.022, 8, 32), OM.get('rubber.#1c1c1c')); tire.rotation.y = Math.PI / 2; tire.position.set(0, 0.355, wz); tire.castShadow = true; b.add(tire);
        const rim = new T.Mesh(new T.TorusGeometry(0.31, 0.008, 6, 32), OM.get('metal.chrome')); rim.rotation.y = Math.PI / 2; rim.position.set(0, 0.355, wz); b.add(rim);
        for (let s = 0; s < 8; s++) { const a = s / 8 * Math.PI; H.tube(b, [[0, 0.355 + Math.cos(a) * 0.3, wz + Math.sin(a) * 0.3], [0, 0.355 - Math.cos(a) * 0.3, wz - Math.sin(a) * 0.3]], 0.0018, 'metal.chrome', { curve: false, seg: 3, cast: false }); }
      }
      const P = { rear: [0, 0.355, -0.52], bb: [0, 0.32, -0.05], seat: [0, 0.82, -0.22], head: [0, 0.8, 0.34], front: [0, 0.355, 0.52] };
      for (const [a, c] of [['rear', 'bb'], ['bb', 'seat'], ['seat', 'rear'], ['bb', 'head'], ['seat', 'head'], ['head', 'front']]) H.tube(b, [P[a], P[c]], 0.016, fr, { curve: false, seg: 6 });
      H.box(b, 0.12, 0.04, 0.24, 'leather.#3a2a1e', 0, 0.86, -0.24, { r: 0.015 });
      H.tube(b, [[-0.28, 0.98, 0.3], [-0.1, 0.96, 0.36], [0, 0.92, 0.36], [0.1, 0.96, 0.36], [0.28, 0.98, 0.3]], 0.011, 'metal.chrome');
      H.cyl(b, 0.09, 0.09, 0.01, 'metal.chrome', 0.03, 0.32, -0.05, 16, { rotZ: Math.PI / 2 });
      b.rotation.z = 0.0; return b;
    },
    signPost(ctx, x, z, rotY, text, o = {}) {        // wayfinding totem 0.5 × 2.2
      const g = G(ctx, x, z, rotY, o); H.box(g, 0.5, 2.2, 0.12, o.body || 'metal.corten', 0, 0, 0, { r: 0.01 });
      const p = new T.Mesh(new T.PlaneGeometry(0.42, 1.4), H.textMaterial(text, { w: 256, h: 840, color: '#f3e7cf', bg: '#2f2a26', size: 46, font: 'Helvetica, Arial, sans-serif' })); p.position.set(0, 1.25, 0.062); g.add(p);
      ctx.collider({ type: 'box', x, z, w: 0.5, d: 0.2, h: 2.2, rot: rotY }); return g;
    },
  };
  // ------------------------------------------------------------- natural rocks (6 cached noise-displaced variants, instanced)
  const rockGeo = (() => { const c = new Map(); return (v, flat = 0.6) => { const k = v + ':' + flat; if (!c.has(k)) { const g = new T.IcosahedronGeometry(1, 3), p = g.attributes.position, fbm = IL.noise.fbm;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), u = Math.atan2(z, x) / 6.283 + 0.5, w = y * 0.5 + 0.5, n = fbm(700 + v * 13, u, w, 3, 2, 4), cut = Math.max(0, Math.sin(x * 2.1 + v) * Math.cos(z * 1.7 - v)) * 0.12;
      const k2 = 0.72 + n * 0.5 - cut; p.setXYZ(i, x * k2, Math.max(-0.35, y * k2 * flat), z * k2 * (0.85 + (v % 3) * 0.08)); }
    g.computeVertexNormals(); OM.uv.planar(g, 'y'); const uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, Math.atan2(p.getZ(i), p.getX(i)) * 0.8, p.getY(i) * 1.2 + p.getX(i) * 0.3); g.setAttribute('uv2', uv); c.set(k, g); } return c.get(k); }; })();
  F.rocks = function (ctx, list, o = {}) {        // list: [[x, y, z, size, rotY?], ...]
    const byV = new Map(); list.forEach((r, i) => { const v = (i * 7 + Math.round(r[0] * 3 + r[2] * 5)) % 6; if (!byV.has(v)) byV.set(v, []); byV.get(v).push(r); });
    for (const [v, L] of byV) H.instanced(o.parent || ctx.group, rockGeo(v, o.flat || 0.6), o.material || 'stone.slate', L.map(r => H.mat4(r[0], r[1], r[2], r[4] != null ? r[4] : r[0] * 1.7 + r[2], [r[3], r[3] * (o.yScale || 1), r[3] * 0.9])));
    if (o.collide) list.forEach(r => { if (r[3] > 0.35) ctx.collider({ type: 'circle', x: r[0], z: r[2], r: r[3] * 0.85, h: r[3] * 0.6 + r[1] }); });
  };
  // rocks placed along a closed outline (pond / stream edges)
  F.rockEdge = function (ctx, out, o = {}) { const per = (() => { let L = 0; for (let i = 0; i < out.length; i++) { const a = out[i], b = out[(i + 1) % out.length]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); } return L; })(), n = Math.round(per / (o.spacing || 0.7)), list = [];
    let acc = 0, k = 0; for (let i = 0; i < out.length && k < n; i++) { const a = out[i], b = out[(i + 1) % out.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); while (k < n && k * per / n <= acc + L) { const t = (k * per / n - acc) / L, sz = (o.size || 0.45) * (0.6 + ((k * 37) % 11) / 11 * 0.8); list.push([a[0] + (b[0] - a[0]) * t + (((k * 13) % 7) / 7 - 0.5) * 0.2, (o.y || 0) - sz * 0.15, a[1] + (b[1] - a[1]) * t + (((k * 17) % 5) / 5 - 0.5) * 0.2, sz]); k++; } acc += L; }
    F.rocks(ctx, list, o); return list; };
  // smooth swept tube slide from start (top) to end; returns group
  F.slide = function (c, pts, r, mat = 'plastic.yellow', rail = 'plastic.yellow') {   // tube slide along [[x,y,z]...] (top→bottom), side rails + support posts
    H.tube(c.group, pts, r, mat, { seg: 16, step: 0.08 });
    const left = pts.map((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; return [q[0] - dz / l * r * 0.95, q[1] + r * 0.55, q[2] + dx / l * r * 0.95]; });
    const right = pts.map((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; return [q[0] + dz / l * r * 0.95, q[1] + r * 0.55, q[2] - dx / l * r * 0.95]; });
    H.tube(c.group, left, 0.045, rail, { seg: 8 }); H.tube(c.group, right, 0.045, rail, { seg: 8 });
    for (let i = 2; i < pts.length - 1; i += 3) if (pts[i][1] > 0.6) H.cyl(c.group, 0.06, 0.06, pts[i][1] - r, 'powder.white', pts[i][0], 0, pts[i][2], 10);
  };
  // open stair: thin treads between two inclined stringers + handrails (no solid block); rises toward local -z of its frame
  F.stair = function (c, parent, x, z, w, h, rotY, mat = 'plastic.yellow', rail = 'powder.white') {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; parent.add(g);
    const n = Math.max(3, Math.round(h / 0.22)), rise = h / n, run = 0.27, len = n * run, ang = Math.atan2(h, len), sl = Math.hypot(h, len);
    for (let i = 0; i < n; i++) H.box(g, w, 0.05, run + 0.03, mat, 0, rise * (i + 1) - 0.05, -(i * run + run / 2), { r: 0.015 });
    for (const s of [-1, 1]) {
      const st = H.box(g, 0.06, 0.22, sl, rail, s * (w / 2 + 0.03), 0, 0); st.position.set(s * (w / 2 + 0.03), h / 2 - 0.05, -len / 2); st.rotation.x = ang;
      H.tube(g, [[s * (w / 2 + 0.05), 0.95, 0.1], [s * (w / 2 + 0.05), h + 0.95, -len]], 0.03, rail, { curve: false });
      for (let k = 0; k <= 2; k++) { const t = k / 2; H.cyl(g, 0.025, 0.025, 0.95, rail, s * (w / 2 + 0.05), t * h, -t * len + 0.1 * (1 - t), 8); }
    }
    return g;
  };
  F.rotP = rotP; F.cushion = cushion; F.group = G;
  global.TDOA_Furniture = F;

  // ===================================================== stand-alone furniture / light modules
  const D = (id, def) => TD.define(id, Object.assign({ category: 'Tiện ích phụ trợ' }, def));
  D('furniture.bench', { name: 'Ghế công viên', en: 'Park bench', size: { L: 1.8, W: 0.65, H: 0.85 }, min: { L: 1.2 }, max: { L: 3 }, params: { back: { type: 'bool', default: true, label: 'Có tựa lưng' } }, materials: { wood: 'timber.teak', frame: 'powder.charcoal' },
    build: c => { c.F.bench(c, 0, 0, 0, { length: c.L, back: c.p.back, wood: c.mats.wood, frame: c.mats.frame }); } });
  D('furniture.lounger', { name: 'Giường tắm nắng', en: 'Sun lounger', size: { L: 0.75, W: 2.0, H: 0.9 }, params: { towel: { type: 'bool', default: false } }, materials: { frame: 'powder.white', cushion: 'fabric.white', wood: 'timber.teak' },
    build: c => { c.F.lounger(c, 0, 0, 0, { frame: c.mats.frame, cushion: c.mats.cushion, wood: c.mats.wood, towel: c.p.towel ? 'fabric.navy' : null }); } });
  D('furniture.daybed', { name: 'Giường daybed có mái', en: 'Cabana daybed', size: { L: 2.2, W: 2.2, H: 2.4 }, materials: { base: 'rattan.grey', cushion: 'fabric.sand', frame: 'timber.teak' },
    build: c => { c.F.daybed(c, 0, 0, 0, { size: Math.min(c.L, c.W), base: c.mats.base, cushion: c.mats.cushion, frame: c.mats.frame }); } });
  D('furniture.umbrella', { name: 'Dù che nắng', en: 'Parasol', size: { L: 3, W: 3, H: 2.8 }, min: { L: 2 }, max: { L: 4 }, params: { cantilever: { type: 'bool', default: false } }, materials: { fabric: 'fabric.sand', frame: 'timber.teak' },
    build: c => { c.F.umbrella(c, 0, 0, 0, { size: c.L, height: c.H - 0.3, cantilever: c.p.cantilever, fabric: c.mats.fabric, frame: c.mats.frame }); } });
  D('furniture.dining-set', { name: 'Bộ bàn ăn ngoài trời', en: 'Outdoor dining set', size: { L: 3.0, W: 2.1, H: 0.9 }, params: { seats: { type: 'int', default: 6, min: 2, max: 10 }, round: { type: 'bool', default: false } }, materials: { top: 'timber.teak', frame: 'powder.bronze', seat: 'rattan.natural', cushion: 'fabric.sand' },
    build: c => { c.F.diningSet(c, 0, 0, 0, { seats: c.p.seats, round: c.p.round, length: c.p.round ? 1.4 : Math.max(1.2, c.L - 1.0), width: Math.max(0.8, c.W - 1.2), top: c.mats.top, frame: c.mats.frame, seat: c.mats.seat, cushion: c.mats.cushion }); } });
  D('furniture.cafe-set', { name: 'Bộ bàn cafe', en: 'Bistro set', size: { L: 1.6, W: 1.6, H: 0.9 }, params: { seats: { type: 'int', default: 2, min: 2, max: 4 } }, materials: { top: 'stone.marble' },
    build: c => { c.F.bistroSet(c, 0, 0, 0, { seats: c.p.seats, top: c.mats.top }); } });
  D('furniture.picnic-table', { name: 'Bàn picnic', en: 'Picnic table', size: { L: 2.0, W: 1.8, H: 0.8 }, materials: { wood: 'timber.cedar' }, build: c => { c.F.picnicTable(c, 0, 0, 0, { length: c.L, wood: c.mats.wood }); } });
  D('furniture.lounge-set', { name: 'Bộ sofa lounge ngoài trời', en: 'Outdoor lounge set', size: { L: 4.2, W: 3.6, H: 0.9 }, materials: { base: 'rattan.grey', cushion: 'fabric.sand', top: 'timber.teak', rug: 'fabric.taupe' },
    build: c => { c.F.loungeSet(c, 0, 0.3, 0, { base: c.mats.base, cushion: c.mats.cushion, top: c.mats.top, rug: c.mats.rug }); } });
  D('furniture.planter', { name: 'Bồn cây', en: 'Planter', size: { L: 1.2, W: 0.6, H: 0.6 }, min: { L: 0.4, W: 0.4, H: 0.3 }, max: { L: 6, W: 2, H: 1.2 }, params: { round: { type: 'bool', default: false }, plant: { type: 'enum', default: 'shrub.boxwood', options: ['shrub.boxwood', 'shrub.bougainvillea', 'shrub.ixora', 'shrub.croton', 'grass.ornamental', 'flowers.pink', 'tree.olive', 'tree.frangipani', 'palm.fan', 'bamboo'] } }, materials: { material: 'metal.corten' },
    build: c => { c.F.planter(c, 0, 0, 0, { length: c.L, width: c.W, height: c.H, round: c.p.round, plant: c.p.plant, material: c.mats.material }); } });
  D('furniture.bike-rack', { name: 'Giá để xe đạp', en: 'Bike rack', size: { L: 5.4, W: 1.8, H: 1.0 }, min: { L: 1.8 }, max: { L: 30 }, params: { bikes: { type: 'bool', default: true } }, materials: { frame: 'metal.brushedSteel' },
    build: c => { c.F.bikeRack(c, 0, 0, 0, { count: Math.max(2, Math.round(c.L / 0.9)), bikes: c.p.bikes, frame: c.mats.frame }); } });
  D('light.bollard', { name: 'Đèn trụ thấp', en: 'Bollard light', size: { L: 0.2, W: 0.2, H: 0.85 }, build: c => { c.F.bollard(c, 0, 0, 0, { height: c.H }); } });
  D('light.pole', { name: 'Đèn cột sân vườn', en: 'Pole light', size: { L: 0.4, W: 0.4, H: 4 }, min: { H: 2.5 }, max: { H: 8 }, build: c => { c.F.poleLight(c, 0, 0, 0, { height: c.H }); } });
  TD.define('dev.materials', { category: 'Bảng vật liệu PBR', name: 'Bảng vật liệu ngoài trời', en: 'Material board', scale: 'fixed', desc: 'Mọi vật liệu PBR của outdoor-materials.js trên mẫu tấm + khối cầu (kiểm tra màu, nhám, normal).', size: { L: 24, W: 16, H: 1 },
    build(c) { const list = OM.list(), n = Math.ceil(Math.sqrt(list.length * 1.5)); list.forEach((m, i) => { const x = -c.L / 2 + 1 + (i % n) * 1.6, z = -c.W / 2 + 1 + Math.floor(i / n) * 1.6; H.box(c.group, 1.3, 0.08, 1.3, m.key, x, 0, z); H.sphere(c.group, 0.32, m.key, x, 0.4, z, { seg: 32 }); }); return { footprint: S.rect(n * 1.6 + 0.4, Math.ceil(list.length / n) * 1.6 + 0.4) }; } });
  D('light.string', { name: 'Dây đèn trang trí', en: 'Festoon string lights', size: { L: 8, W: 0.4, H: 3.2 }, min: { L: 2 }, max: { L: 40 },
    build: c => { const L = c.L; for (const sx of [-1, 1]) { c.H && TD.helpers.cyl(c.group, 0.05, 0.06, c.H, 'powder.charcoal', sx * L / 2, 0, 0, 10); c.collider({ type: 'circle', x: sx * L / 2, z: 0, r: 0.08, h: c.H }); } c.F.stringLights(c, [[-L / 2, c.H - 0.1, 0], [L / 2, c.H - 0.1, 0]], { sag: L * 0.05 }); } });
})(window);
