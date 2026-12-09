/*
 * modules/play.js — children's play (play.*): exploration playground, linked movement circuit, brain-games area.
 * EN1176-style proportions: deck heights 0.9–1.8 m, guard rails, rubber safety surfacing (EPDM, coloured
 * graphics), robinia-timber / powder-coated steel / HDPE panels, rope nets (alpha-tested), shade sails.
 */
(function (global) {
  'use strict';
  const T = THREE, TD = global.TDOA, H = TD.helpers, S = TD.shapes, OM = global.OutdoorMaterials;
  const D = (id, def) => TD.define(id, Object.assign({ category: 'Vui chơi trẻ em' }, def));
  const netMat = () => (TD.sport ? TD.sport.netMaterial('dark') : OM.get('powder.charcoal'));
  function ropeNet(parent, corners, nu, nv, r = 0.012, mat = 'fabric.charcoal') {    // real rope grid between 4 corners [[x,y,z]x4] (bilinear)
    const P = (u, v) => { const [a, b, c2, d] = corners; return [0, 1, 2].map(k => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c2[k] * u) * v); };
    for (let i = 0; i <= nu; i++) H.tube(parent, [P(i / nu, 0), P(i / nu, 0.5), P(i / nu, 1)], r, mat, { seg: 5, step: 0.3 });
    for (let j = 0; j <= nv; j++) H.tube(parent, [P(0, j / nv), P(0.5, j / nv), P(1, j / nv)], r, mat, { seg: 5, step: 0.3 });
  }
  function safety(c, out, base, accents = []) {                    // EPDM surfacing with inlaid coloured graphics
    H.slab(c.group, out, -0.08, 0.1, base, { cast: false });
    accents.forEach(([poly, m]) => H.flat(c.group, poly, 0.021, m));
  }
  function deckTower(c, g, x, z, h, s, roof, o = {}) {           // 4 posts, deck, guard panels on chosen sides, hip roof
    const post = o.post || 'timber.cedar', panel = o.panel || 'plastic.green';
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) H.box(g, 0.11, h + 1.35, 0.11, post, x + a * s / 2, 0, z + b * s / 2, { r: 0.012 });
    H.box(g, s + 0.1, 0.06, s + 0.1, 'timber.grey', x, h - 0.06, z, { r: 0.01 });
    (o.guards || ['n', 'w']).forEach(side => {
      const rot = { n: 0, s: 0, e: Math.PI / 2, w: Math.PI / 2 }[side], off = { n: [0, -s / 2], s: [0, s / 2], e: [s / 2, 0], w: [-s / 2, 0] }[side];
      const p = H.box(g, s - 0.12, 0.7, 0.03, panel, x + off[0], h + 0.15, z + off[1], { r: 0.012 }); p.rotation.y = rot;
      const rl = H.box(g, s, 0.05, 0.06, post, x + off[0], h + 0.92, z + off[1], { r: 0.01 }); rl.rotation.y = rot;
    });
    if (roof) H.lathe(g, [[0.01, 0], [s * 0.82, 0], [s * 0.78, 0.05], [0.06, 0.95], [0.01, 1.0]], roof, x, h + 1.35, z, 4).rotation.y = Math.PI / 4;
    c.collider({ type: 'box', x: g.position.x + x, z: g.position.z + z, w: s + 0.2, d: s + 0.2, h: h + 2.3 });
  }
  function swing(c, x, z, rot, seats = 2, o = {}) {             // A-frame swing, beam 2.4 m, chains 1.9 m, flat + nest seats
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; c.group.add(g); const L = seats * 1.3 + 0.5, hb = 2.45, m = o.frame || 'powder.teal';
    for (const s of [-1, 1]) for (const k of [-1, 1]) H.tube(g, [[s * L / 2, 0, k * 0.85], [s * L / 2, hb, 0]], 0.05, m, { curve: false, seg: 12 });
    H.tube(g, [[-L / 2 - 0.05, hb, 0], [L / 2 + 0.05, hb, 0]], 0.06, m, { curve: false, seg: 12 });
    for (let i = 0; i < seats; i++) {
      const sx = -L / 2 + 0.9 + i * 1.3;
      if (i === seats - 1 && o.nest) { for (const a of [0, 1, 2, 3]) H.tube(g, [[sx, hb, 0], [sx + Math.cos(a * 1.571) * 0.45, 0.6, Math.sin(a * 1.571) * 0.45]], 0.008, 'metal.brushedSteel', { curve: false, seg: 4 }); const ring = new T.Mesh(new T.TorusGeometry(0.5, 0.045, 10, 32), OM.get('rubber.#2f2f33')); ring.rotation.x = Math.PI / 2; ring.position.set(sx, 0.55, 0); ring.castShadow = true; g.add(ring); const nt = new T.Mesh(new T.CircleGeometry(0.48, 24), netMat()); nt.rotation.x = -Math.PI / 2; nt.position.set(sx, 0.55, 0); g.add(nt); continue; }
        for (const s of [-0.22, 0.22]) H.tube(g, [[sx + s, hb, 0], [sx + s, 0.47, 0]], 0.008, 'metal.brushedSteel', { curve: false, seg: 4 });
      H.box(g, 0.45, 0.04, 0.18, 'rubber.#2f2f33', sx, 0.43, 0, { r: 0.015 });
    }
    c.collider({ type: 'box', x, z, w: L, d: 1.8, h: hb, rot, kind: 'low' });
  }
  function springRider(c, x, z, rot, mat, kind = 'horse') {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; c.group.add(g);
    const sp = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 14; sp.push([Math.cos(a) * 0.09, 0.05 + i / 40 * 0.32, Math.sin(a) * 0.09]); } H.tube(g, sp, 0.014, 'powder.charcoal', { seg: 5, step: 0.03 });
    H.cyl(g, 0.16, 0.16, 0.05, 'powder.charcoal', 0, 0, 0, 16);
    H.sphere(g, 0.3, mat, 0, 0.62, 0, { scale: [1.3, 0.6, 0.55] }); H.sphere(g, 0.17, mat, 0.38, 0.88, 0, { scale: [1.1, 0.9, 0.8] });
    if (kind === 'horse') { H.box(g, 0.06, 0.18, 0.12, mat, 0.38, 0.98, 0); } else { for (const s of [-1, 1]) H.sphere(g, 0.06, mat, 0.36, 1.03, s * 0.09, { seg: 10 }); }
    H.tube(g, [[0.25, 0.85, -0.14], [0.25, 0.9, 0], [0.25, 0.85, 0.14]], 0.015, 'powder.yellow', { seg: 6 });
    c.collider({ type: 'circle', x, z, r: 0.45, h: 1, kind: 'low' });
  }
  function shadeSail(c, pts, mat) {                              // tensioned 4-point sail with catenary edges, masts
    pts.forEach(p => { H.cyl(c.group, 0.06, 0.08, p[1] + 0.25, 'powder.white', p[0], 0, p[2], 12); c.collider({ type: 'circle', x: p[0], z: p[2], r: 0.1, h: p[1] }); });
    const N = 10, pos = [], idx = []; const P = (u, v) => { const [a, b, c2, d] = pts; const q = [0, 1, 2].map(k => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c2[k] * u) * v); q[1] -= 0.35 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v); const e = Math.min(u, 1 - u, v, 1 - v); q[0] += 0; return q; };
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const q = P(i / N, j / N); pos.push(...q); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * (N + 1) + i; idx.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const uv = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) uv.push(i / N * 3, j / N * 3); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('uv2', g.attributes.uv);
    const mm = OM.get(mat).clone(); mm.side = T.DoubleSide; const m = new T.Mesh(g, mm); m.castShadow = true; m.receiveShadow = true; c.group.add(m);
  }

  // ================================================================ EXPLORATION PLAYGROUND
  D('play.explore', {
    name: 'Sân chơi khám phá', en: 'Exploration playground', desc: 'Tổ hợp 2 tháp chơi gỗ–thép (sàn 1,2/1,8 m, mái chóp), cầu treo lắc, cầu trượt ống xoắn và cầu trượt thẳng, vách leo có núm, lưới leo; xích đu 2 ghế + ghế tổ chim; thú nhún lò xo; hố cát; mái che căng buồm; sàn cao su EPDM.',
    size: { L: 22, W: 16, H: 5 }, min: { L: 12, W: 10 }, max: { L: 50, W: 40 },
    params: { swings: { type: 'bool', default: true }, sandpit: { type: 'bool', default: true }, sail: { type: 'bool', default: true }, theme: { type: 'enum', options: ['forest', 'candy', 'ocean'], default: 'forest' } },
    materials: { surface: 'rubber.#5f8a5a', accent: 'rubber.#d9b44a', post: 'timber.cedar', sail: 'fabric.sand' },
    build(c) {
      const { L, W, p } = c, out = S.blob(L / 2 - 0.3, W / 2 - 0.3, c.seed + 5, 0.08, 64);
      const th = { forest: ['plastic.green', 'timber.teak', 'plastic.orange'], candy: ['plastic.red', 'plastic.yellow', 'plastic.purple'], ocean: ['plastic.blue', 'plastic.teal', 'plastic.yellow'] }[p.theme] || ['plastic.green', 'timber.teak', 'plastic.orange'];
      safety(c, out, c.m.surface, [[S.blob(2.2, 1.6, 3, 0.2, 32, -L * 0.28, W * 0.25), c.m.accent], [S.ellipse(1.2, 1.2, 32, L * 0.05, W * 0.3), 'rubber.#4f7fa8']]);
      H.band(c.group, out, -0.05, 0.12, -0.08, 0.16, 'concrete.smooth', { cast: false });
      const g = new T.Group(); g.position.set(-L * 0.05, 0, -W * 0.12); c.group.add(g);
      deckTower(c, g, -2.4, 0, 1.2, 1.6, th[0], { post: c.m.post, panel: th[0], guards: ['n', 'w'] });
      deckTower(c, g, 2.4, 0, 1.8, 1.6, th[2], { post: c.m.post, panel: th[0], guards: ['n', 'e'] });
      // wobbly bridge between decks (planks on chains + rope side nets)
      const n = 9; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = -1.6 + t * 3.2, y = 1.2 + t * 0.6 - 0.12 * Math.sin(Math.PI * t); const pl = H.box(g, 0.14, 0.04, 0.85, 'timber.teak', x, y, 0, { r: 0.01 }); pl.rotation.z = Math.atan2(0.6, 3.2); }
      for (const s of [-0.48, 0.48]) { H.tube(g, [[-1.6, 2.1, s], [0, 2.35, s], [1.6, 2.7, s]], 0.02, 'fabric.charcoal', { seg: 6 }); ropeNet(g, [[-1.6, 1.2, s], [1.6, 1.8, s], [1.6, 2.7, s], [-1.6, 2.1, s]], 10, 3); }
      // tube slide from high tower, straight wide slide from low tower
      const sp = []; for (let i = 0; i <= 24; i++) { const t = i / 24, a = -Math.PI / 2 + t * Math.PI * 1.3; sp.push([g.position.x + 2.4 + 0.9 + Math.cos(a) * 1.3, 1.8 + 0.3 - t * 1.75, g.position.z + 0.8 + 1.3 + Math.sin(a) * 1.3]); }
      c.F.slide(c, sp, 0.38, th[1] === 'timber.teak' ? 'plastic.yellow' : th[1], 'plastic.white');
      const ws = new T.Group(); ws.position.set(g.position.x - 2.4, 0, g.position.z + 0.8); c.group.add(ws);
      const wsg = H.box(ws, 0.9, 0.03, 2.6, 'metal.brushedSteel', 0, 0, 0); wsg.position.set(0, 0.7, 1.15); wsg.rotation.x = Math.atan2(1.0, 2.4); for (const s of [-1, 1]) { const sw = H.box(ws, 0.04, 0.25, 2.6, th[0], s * 0.47, 0, 0, { r: 0.015 }); sw.position.set(s * 0.47, 0.75, 1.15); sw.rotation.x = wsg.rotation.x; }
      // climbing wall + holds on the low tower's west, cargo net on the high tower's east
      const cw = new T.Group(); cw.position.set(g.position.x - 3.4, 0, g.position.z); cw.rotation.z = 0.25; c.group.add(cw);
      H.box(cw, 0.06, 1.6, 1.5, th[1], 0, 0, 0, { r: 0.02 }); const hc = ['plastic.red', 'plastic.yellow', 'plastic.blue', 'plastic.green'];
      for (let i = 0; i < 12; i++) H.sphere(cw, 0.06, hc[i % 4], -0.05, 0.2 + (i % 6) * 0.25, -0.55 + Math.floor(i / 6) * 0.6 + (i % 2) * 0.25, { seg: 8, scale: [0.6, 1, 1.2] });
      ropeNet(c.group, [[g.position.x + 3.2, 1.8, g.position.z - 0.8], [g.position.x + 3.2, 1.8, g.position.z + 0.8], [g.position.x + 4.8, 0.05, g.position.z + 0.9], [g.position.x + 4.8, 0.05, g.position.z - 0.9]].map(q => q), 8, 8, 0.014);
      H.cyl(c.group, 0.05, 0.05, 0.15, 'powder.charcoal', g.position.x + 4.8, 0, g.position.z, 8);
      if (p.swings) swing(c, L * 0.27, W * 0.22, 0.2, 3, { nest: true });
      springRider(c, -L * 0.38, -W * 0.05, 0.4, th[2]); springRider(c, -L * 0.33, W * 0.02, -0.3, th[0], 'bear');
      if (p.sandpit) { const sb = S.roundRect(3.2, 2.4, 0.6, 6, -L * 0.28, W * 0.25); H.band(c.group, sb, 0, 0.18, -0.1, 0.42, 'timber.teak'); H.slab(c.group, sb, -0.1, 0.3, 'ground.sand', { cast: false }); c.collider({ type: 'poly', pts: sb, h: 0.3, kind: 'low' }); }
      if (p.sail) shadeSail(c, [[-L * 0.42, 3.9, -W * 0.4], [L * 0.14, 4.4, -W * 0.44], [L * 0.2, 4.8, W * 0.08], [-L * 0.36, 4.2, W * 0.1]], c.m.sail);
      for (let i = 0; i < 3; i++) c.F.bench(c, L / 2 - 0.6, -W / 4 + i * W / 4, -Math.PI / 2, { back: true });
      c.plant('tree.raintree', -L / 2 + 1.0, W / 2 - 1, { scale: 0.75 }); c.plant('tree.frangipani', L / 2 - 1.0, W / 2 - 0.8, {});
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ MOVEMENT CIRCUIT
  D('play.circuit', {
    name: 'Chuỗi vận động liên hoàn', en: 'Linked movement circuit', desc: 'Đường chạy vòng cao su màu nối các trạm thử thách: cọc nhảy cao thấp, cầu thăng bằng zíc-zắc, cầu lốp xe, xà đu tay (monkey bars), dây đi thăng bằng, kim tự tháp lưới leo, rào vượt; biển số trạm.',
    size: { L: 26, W: 14, H: 4 }, min: { L: 14, W: 8 }, max: { L: 60, W: 30 },
    params: { stations: { type: 'int', default: 7, min: 3, max: 7 }, track: { type: 'enum', options: ['loop', 'line'], default: 'loop' } },
    materials: { track: 'rubber.#c25b3e', infield: 'rubber.#6e8f5c', frame: 'powder.teal', timber: 'timber.cedar' },
    build(c) {
      const { L, W, p } = c, rx = L / 2 - 1.6, rz = W / 2 - 1.6, base = S.roundRect(L, W, Math.min(3, W / 3));
      H.slab(c.group, base, -0.08, 0.1, c.m.infield, { cast: false });
      const path = []; const N = 80; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; const sx = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.5), sz = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.5); path.push([sx * rx, sz * rz]); }
      if (p.track === 'loop') TD.sport && TD.sport.strip(c.group, path, 1.4, 0.021, OM.get(c.m.track), true);
      else TD.sport && TD.sport.strip(c.group, [[-rx, rz], [rx, rz]], 1.4, 0.021, OM.get(c.m.track));
      for (let i = 0; i < N; i += 4) { const a = path[i], b = path[(i + 2) % N]; TD.sport && TD.sport.line(c.group, a[0], a[1], b[0], b[1], 0.06, 0.024, '#f1e9d6'); }
      const fr = c.m.frame, tb = c.m.timber, st = [];
      st.push((x, z) => { for (let i = 0; i < 7; i++) { const h = 0.25 + (i % 3) * 0.15 + i * 0.03; H.cyl(c.group, 0.16, 0.16, h, tb, x - 2.4 + i * 0.8, 0, z + (i % 2 ? 0.35 : -0.35), 16); H.cyl(c.group, 0.165, 0.165, 0.025, 'rubber.#2f2f33', x - 2.4 + i * 0.8, h, z + (i % 2 ? 0.35 : -0.35), 16); } c.collider({ type: 'box', x, z, w: 5.4, d: 1.1, h: 0.6, kind: 'low' }); });
      st.push((x, z) => { const pts = [[-2.5, -0.5], [-0.8, 0.5], [0.8, -0.5], [2.5, 0.5]]; for (let i = 0; i < 3; i++) { const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); const bm = H.box(c.group, l, 0.1, 0.12, tb, x + (a[0] + b[0]) / 2, 0.3, z + (a[1] + b[1]) / 2, { r: 0.015 }); bm.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); } pts.forEach(q => H.cyl(c.group, 0.08, 0.08, 0.4, fr, x + q[0], 0, z + q[1], 12)); c.collider({ type: 'box', x, z, w: 5, d: 1.1, h: 0.4, kind: 'low' }); });
      st.push((x, z) => { for (const s of [-1, 1]) { H.cyl(c.group, 0.07, 0.07, 1.5, fr, x - 2, 0, z + s * 0.6, 12); H.cyl(c.group, 0.07, 0.07, 1.5, fr, x + 2, 0, z + s * 0.6, 12); H.tube(c.group, [[x - 2, 1.4, z + s * 0.6], [x + 2, 1.4, z + s * 0.6]], 0.03, fr, { curve: false }); } for (let i = 0; i < 9; i++) { const xx = x - 1.8 + i * 0.45; const sg = []; for (let k = 0; k <= 6; k++) sg.push([xx, 1.4 - 0.25 * Math.sin(Math.PI * k / 6) - 0.15, z - 0.6 + k * 0.2]); const tyre = new T.Mesh(new T.TorusGeometry(0.22, 0.08, 10, 20), OM.get('rubber.#2a2a2c')); tyre.position.set(xx, 0.45, z); tyre.rotation.y = Math.PI / 2; tyre.castShadow = true; c.group.add(tyre); for (const s of [-1, 1]) H.tube(c.group, [[xx, 1.4, z + s * 0.6], [xx, 0.55, z + s * 0.22]], 0.008, 'metal.brushedSteel', { curve: false, seg: 4 }); } c.collider({ type: 'box', x, z, w: 4.2, d: 1.4, h: 1.5, kind: 'low' }); });
      st.push((x, z) => { const h = 2.0; for (const sx of [-1.8, 1.8]) for (const s of [-0.45, 0.45]) H.cyl(c.group, 0.06, 0.06, h, fr, x + sx, 0, z + s, 12); for (const s of [-0.45, 0.45]) H.tube(c.group, [[x - 1.8, h, z + s], [x - 0.6, h + 0.25, z + s], [x + 0.6, h + 0.25, z + s], [x + 1.8, h, z + s]], 0.035, fr, { seg: 10 }); for (let i = 0; i < 9; i++) { const xx = x - 1.6 + i * 0.4, yy = h + 0.25 * Math.sin(Math.PI * (i + 0.5) / 9); H.tube(c.group, [[xx, yy, z - 0.45], [xx, yy, z + 0.45]], 0.02, 'metal.brushedSteel', { curve: false, seg: 8 }); } for (const sx of [-1, 1]) H.steps(c.group, x + sx * 2.3, z, 0.6, 3, 0.25, 0.25, tb, sx > 0 ? Math.PI / 2 : -Math.PI / 2); c.collider({ type: 'box', x, z, w: 4, d: 1.1, h: 2.3, kind: 'low' }); });
      st.push((x, z) => { for (const sx of [-2.2, 2.2]) H.cyl(c.group, 0.08, 0.08, 1.9, fr, x + sx, 0, z, 12); H.tube(c.group, [[x - 2.2, 0.35, z], [x, 0.28, z], [x + 2.2, 0.35, z]], 0.018, 'fabric.charcoal', { seg: 6 }); H.tube(c.group, [[x - 2.2, 1.85, z], [x, 1.75, z], [x + 2.2, 1.85, z]], 0.018, 'fabric.charcoal', { seg: 6 }); for (let i = 1; i < 5; i++) { const xx = x - 2.2 + i * 0.88; H.tube(c.group, [[xx, 1.78, z], [xx, 1.2, z + 0.05]], 0.012, 'fabric.charcoal', { curve: false, seg: 5 }); H.sphere(c.group, 0.05, 'plastic.red', xx, 1.18, z + 0.05, { seg: 8 }); } c.collider({ type: 'box', x, z, w: 4.5, d: 0.3, h: 1.9, kind: 'low' }); });
      st.push((x, z) => { const top = [x, 2.6, z], R = 1.5; H.cyl(c.group, 0.06, 0.06, 2.8, fr, x, 0, z, 12); const base4 = []; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; base4.push([x + Math.cos(a) * R, 0.05, z + Math.sin(a) * R]); H.cyl(c.group, 0.04, 0.04, 0.2, 'powder.charcoal', base4[i][0], 0, base4[i][2], 8); } for (let i = 0; i < 6; i++) { const a = base4[i], b = base4[(i + 1) % 6]; ropeNet(c.group, [a, b, top, top], 5, 6, 0.013); } c.collider({ type: 'circle', x, z, r: R, h: 2.6, kind: 'low' }); });
      st.push((x, z) => { for (let i = 0; i < 4; i++) { const xx = x - 1.8 + i * 1.2, h = 0.3 + (i % 2) * 0.15; for (const s of [-0.4, 0.4]) H.cyl(c.group, 0.035, 0.035, h, fr, xx, 0, z + s, 10); H.tube(c.group, [[xx, h, z - 0.4], [xx, h, z + 0.4]], 0.035, 'plastic.yellow', { curve: false, seg: 10 }); } c.collider({ type: 'box', x, z, w: 4, d: 0.9, h: 0.5, kind: 'low' }); });
      const n = Math.min(p.stations, st.length), slots = [];
      for (let i = 0; i < n; i++) { const row = i % 2, k = Math.floor(i / 2), cols = Math.ceil(n / 2); slots.push([-L / 2 + 3.6 + (L - 7.2) * (cols > 1 ? k / (cols - 1) : 0.5), row ? rz - 3.2 : -rz + 3.2]); }
      slots.forEach(([x, z], i) => {
        const inside = Math.abs(x) < rx - 2.5 && Math.abs(z) < rz - 1.0; const zz = inside ? z : z * 0.6;
        st[i](x, Math.sign(zz) * Math.min(Math.abs(zz), rz - 2.8));
        const tag = H.textMaterial(String(i + 1), { w: 128, h: 128, bg: '#f1e9d6', color: '#2c4a4a', font: 'Arial, sans-serif', weight: 800 });
        H.cyl(c.group, 0.04, 0.04, 1.1, 'powder.charcoal', x - 2.9, 0, Math.sign(zz) * Math.min(Math.abs(zz), rz - 2.8), 8); H.box(c.group, 0.3, 0.3, 0.02, tag, x - 2.9, 1.1, Math.sign(zz) * Math.min(Math.abs(zz), rz - 2.8) + 0.03, { cast: false });
      });
      for (const sx of [-1, 1]) c.plant('tree.lagerstroemia', sx * (L / 2 - 0.9), 0, { scale: 0.7 });
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ BRAIN GAMES
  function chessPiece(c, x, z, type, white, s = 1) {
    const m = white ? 'plastic.white' : 'powder.charcoal';
    const base = [[0.01, 0], [0.32, 0], [0.33, 0.05], [0.28, 0.1], [0.3, 0.14], [0.2, 0.2]];
    const prof = {
      p: [[0.13, 0.45], [0.1, 0.5], [0.16, 0.52], [0.13, 0.56], [0.17, 0.66], [0.13, 0.76], [0.01, 0.79]],
      r: [[0.17, 0.6], [0.24, 0.62], [0.24, 0.8], [0.17, 0.8], [0.17, 0.74], [0.01, 0.74]],
      b: [[0.12, 0.7], [0.18, 0.72], [0.13, 0.76], [0.17, 0.86], [0.1, 1.0], [0.05, 1.03], [0.06, 1.07], [0.01, 1.1]],
      q: [[0.12, 0.8], [0.22, 0.83], [0.14, 0.86], [0.24, 1.08], [0.18, 1.1], [0.06, 1.14], [0.07, 1.2], [0.01, 1.22]],
      k: [[0.13, 0.85], [0.23, 0.88], [0.15, 0.9], [0.22, 1.12], [0.12, 1.15], [0.03, 1.18], [0.01, 1.2]],
      n: [[0.15, 0.45], [0.01, 0.46]],
    }[type];
    const g = new T.Group(); g.position.set(x, 0.03, z); g.scale.setScalar(s); c.group.add(g);
    H.lathe(g, base.concat(prof), m, 0, 0, 0, 28);
    if (type === 'k') { H.box(g, 0.05, 0.22, 0.05, m, 0, 1.18, 0); H.box(g, 0.16, 0.05, 0.05, m, 0, 1.26, 0); }
    if (type === 'n') { const hd = new T.Shape([[-0.12, 0], [0.15, 0], [0.2, 0.25], [0.12, 0.55], [-0.02, 0.62], [-0.24, 0.45], [-0.25, 0.36], [-0.08, 0.32], [-0.14, 0.15]].map(q => new T.Vector2(q[0], q[1]))); const hg = new T.ExtrudeGeometry(hd, { depth: 0.16, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }); hg.translate(0, 0.42, -0.08); hg.setAttribute('uv2', hg.attributes.uv); const hm = new T.Mesh(hg, OM.get(m)); hm.castShadow = true; hm.rotation.y = white ? 0 : Math.PI; g.add(hm); }
    if (type === 'r') for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + 0.4; H.box(g, 0.1, 0.09, 0.1, m, Math.cos(a) * 0.19, 0.8, Math.sin(a) * 0.19); }
  }
  D('play.brain', {
    name: 'Khu trò chơi trí tuệ', en: 'Brain-games play area', desc: 'Bàn cờ vua khổng lồ 8 × 8 lát đá 2 màu với quân cờ cao 0,8–1,2 m; mê cung cây xanh; bàn tính khổng lồ; khối xoay cờ caro; ống âm thanh (xylophone); ô nhảy lò cò; ghế ngồi và cây bóng mát.',
    size: { L: 22, W: 14, H: 3 }, min: { L: 10, W: 8 }, max: { L: 50, W: 30 },
    params: { chess: { type: 'bool', default: true }, maze: { type: 'bool', default: true }, square: { type: 'number', default: 0.8, min: 0.5, max: 1.2, step: 0.05 } },
    materials: { floor: 'paver.sandstone', light: 'stone.marble', dark: 'paver.basalt', frame: 'timber.teak' },
    build(c) {
      const { L, W, p } = c, sq = p.square, B = sq * 8;
      H.slab(c.group, S.roundRect(L, W, 1), -0.1, 0.12, c.m.floor, { cast: false });
      const cx = -L / 2 + B / 2 + 1.2;
      if (p.chess) {
        H.box(c.group, B + 0.3, 0.025, B + 0.3, 'concrete.dark', cx, 0.0, 0);
        for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) H.box(c.group, sq - 0.012, 0.03, sq - 0.012, (i + j) % 2 ? c.m.light : c.m.dark, cx - B / 2 + sq * (i + 0.5), 0.0, -B / 2 + sq * (j + 0.5), { cast: false });
        const order = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'], s = sq / 0.8;
        for (let i = 0; i < 8; i++) { if (i % 3 === 1) continue; chessPiece(c, cx - B / 2 + sq * (i + 0.5), -B / 2 + sq * 0.5, order[i], true, s); chessPiece(c, cx - B / 2 + sq * (i + 0.5), B / 2 - sq * 0.5, order[i], false, s); }
        for (let i = 0; i < 8; i += 2) { chessPiece(c, cx - B / 2 + sq * (i + 0.5), -B / 2 + sq * 1.5, 'p', true, s); chessPiece(c, cx - B / 2 + sq * (i + 1.5), B / 2 - sq * 2.5, 'p', false, s); }
        c.F.bench(c, cx, -B / 2 - 1.0, 0, { back: true }); c.F.bench(c, cx, B / 2 + 1.0, Math.PI, { back: true });
      }
      const rx = p.chess ? cx + B / 2 + 1.0 : -L / 2 + 1, rest = L / 2 - rx - 0.8;
      if (p.maze && rest > 5) {                                                       // compact hedge maze 6 × 6
        const M = Math.min(6.5, rest * 0.55, W - 2), mx = rx + M / 2, mz = -W / 2 + M / 2 + 0.8, cell = M / 4;
        const walls = [[0, 0, 4, 0], [0, 4, 4, 4], [0, 0, 0, 3], [4, 1, 4, 4], [1, 1, 3, 1], [1, 1, 1, 3], [2, 2, 2, 4], [3, 2, 3, 3], [1, 3, 2, 3]];
        walls.forEach(([a, b, c2, d]) => { const x1 = mx - M / 2 + a * cell, z1 = mz - M / 2 + b * cell, x2 = mx - M / 2 + c2 * cell, z2 = mz - M / 2 + d * cell, l = Math.hypot(x2 - x1, z2 - z1); c.hedge(l + 0.45, 0.45, 0.95, (x1 + x2) / 2, (z1 + z2) / 2, x1 === x2 ? Math.PI / 2 : 0, { colors: ['#3e6b34', '#4d7d3c'] }); });
        H.flat(c.group, S.rect(M, M, mx, mz), 0.021, 'ground.gravel');
      }
      // abacus + tic-tac-toe + sound pipes along the back
      const bx = rx + Math.max(2, rest * 0.75), bz = W / 2 - 2.0;
      { const g = new T.Group(); g.position.set(bx - 2.4, 0, bz); c.group.add(g); for (const s of [-1, 1]) H.box(g, 0.12, 1.6, 0.12, c.m.frame, s * 0.9, 0, 0, { r: 0.015 }); for (let r2 = 0; r2 < 6; r2++) { const y = 0.45 + r2 * 0.2; H.tube(g, [[-0.9, y, 0], [0.9, y, 0]], 0.012, 'metal.brushedSteel', { curve: false, seg: 6 }); for (let k = 0; k < 8; k++) { const b = new T.Mesh(new T.TorusGeometry(0.05, 0.035, 8, 14), OM.get(['plastic.red', 'plastic.yellow', 'plastic.blue', 'plastic.green', 'plastic.orange', 'plastic.purple'][r2])); b.rotation.y = Math.PI / 2; b.position.set(-0.75 + k * 0.1 + (k > 4 ? 0.5 : 0), y, 0); b.castShadow = true; g.add(b); } } H.box(g, 1.95, 0.1, 0.14, c.m.frame, 0, 1.6, 0, { r: 0.015 }); c.collider({ type: 'box', x: bx - 2.4, z: bz, w: 2, d: 0.3, h: 1.7, kind: 'low' }); }
      { const g = new T.Group(); g.position.set(bx, 0, bz); c.group.add(g); for (const s of [-1, 1]) H.box(g, 0.12, 1.5, 0.12, c.m.frame, s * 0.7, 0, 0, { r: 0.015 }); for (let r2 = 0; r2 < 3; r2++) { const y = 0.6 + r2 * 0.32; H.tube(g, [[-0.7, y + 0.14, 0], [0.7, y + 0.14, 0]], 0.015, 'metal.brushedSteel', { curve: false, seg: 6 }); for (let k = 0; k < 3; k++) { const bk = H.box(g, 0.3, 0.28, 0.3, k === r2 ? 'plastic.red' : (k + r2) % 2 ? 'plastic.blue' : 'plastic.white', -0.35 + k * 0.35, y, 0, { r: 0.03 }); bk.rotation.x = (k * r2) % 2 ? Math.PI / 4 : 0; } } H.box(g, 1.55, 0.1, 0.14, c.m.frame, 0, 1.5, 0, { r: 0.015 }); c.collider({ type: 'box', x: bx, z: bz, w: 1.6, d: 0.4, h: 1.6, kind: 'low' }); }
      { const g = new T.Group(); g.position.set(bx + 2.2, 0, bz); c.group.add(g); for (let k = 0; k < 7; k++) { const h = 1.6 - k * 0.12; H.cyl(g, 0.055, 0.055, h, ['powder.red', 'powder.orange', 'powder.yellow', 'powder.green', 'powder.teal', 'powder.blue', 'powder.purple'][k], -0.6 + k * 0.2, 0, 0, 16); H.cyl(g, 0.045, 0.045, 0.01, 'powder.black', -0.6 + k * 0.2, h, 0, 16); } H.tube(g, [[-0.8, 1.0, 0.12], [0.8, 1.0, 0.12]], 0.02, 'metal.brushedSteel', { curve: false }); c.collider({ type: 'box', x: bx + 2.2, z: bz, w: 1.6, d: 0.3, h: 1.6, kind: 'low' }); }
      // hopscotch
      if (TD.sport) { const hx = rx + 1.4, hz = W / 2 - 4.6; const cells = [[0, 0], [0, 1], [-0.5, 2], [0.5, 2], [0, 3], [-0.5, 4], [0.5, 4], [0, 5]]; cells.forEach(([u, v], i) => { const x = hx + v * 0.55, z = hz + u * 1.1; H.flat(c.group, S.rect(0.5, 0.5, x, z), 0.022, i % 2 ? 'rubber.#d9b44a' : 'rubber.#4f7fa8'); TD.sport.rectLine(c.group, 0.52, 0.52, 0.03, 0.024, '#f4f1e8', x, z); }); }
      c.plant('tree.raintree', L / 2 - 1.5, -W / 2 + 1.5, { scale: 0.7 }); c.plant('tree.frangipani', -L / 2 + 0.8, W / 2 - 0.8, {});
      return { footprint: S.rect(L, W) };
    },
  });
})(window);
