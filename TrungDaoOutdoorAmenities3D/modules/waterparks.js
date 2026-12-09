/*
 * modules/waterparks.js — themed splash parks (waterpark.*): Ocean and Solar-System.
 * Zero-depth splash pad (rubberised / mosaic) with ground jets, sculpted figures that spray, slides into a shallow
 * pool, tipping bucket, safety surround. Jets are GPU particles (water-engine), all figures merge to few draw calls.
 */
(function (global) {
  'use strict';
  const T = THREE, TD = global.TDOA, H = TD.helpers, S = TD.shapes, OM = global.OutdoorMaterials;
  const D = (id, def) => TD.define(id, Object.assign({ category: 'Mặt nước & hồ bơi' }, def));

  function splashPad(c, out, wy) {
    const pad = S.offset(out, 0), uw = c.underwater('mosaic.aqua', { waterY: wy, clarity: 0.95 });
    H.slab(c.group, pad, -0.12, 0.08, uw, { cast: false });
    c.water(pad, 'kids', wy, { depth: 0.08, collide: false, opacity: 0.25 });
    c.excavate(S.offset(pad, 0.02));
  }
  function groundJets(c, pts, h = 1.6) { const v = Math.sqrt(2 * 9.81 * h); pts.forEach(([x, z]) => H.cyl(c.group, 0.07, 0.07, 0.015, 'metal.brushedSteel', x, -0.04, z, 12)); return c.jets(pts.map(([x, z], i) => ({ p: [x, -0.04, z], v: [0, v * (0.7 + 0.3 * (i % 3) / 2), 0], spread: 0.05 })), { count: 50, size: 0.06 }); }
  // smooth swept tube slide from start (top) to end; returns group
  function slide(c, pts, r, mat, rail = 'plastic.yellow') {
    H.tube(c.group, pts, r, mat, { seg: 16, step: 0.08 });
    const left = pts.map((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; return [q[0] - dz / l * r * 0.95, q[1] + r * 0.55, q[2] + dx / l * r * 0.95]; });
    const right = pts.map((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; return [q[0] + dz / l * r * 0.95, q[1] + r * 0.55, q[2] - dx / l * r * 0.95]; });
    H.tube(c.group, left, 0.045, rail, { seg: 8 }); H.tube(c.group, right, 0.045, rail, { seg: 8 });
    for (let i = 2; i < pts.length - 1; i += 3) if (pts[i][1] > 0.6) H.cyl(c.group, 0.06, 0.06, pts[i][1] - r, 'powder.white', pts[i][0], 0, pts[i][2], 10);
  }
  // open stair: thin treads between two inclined stringers + handrails (no solid block); rises toward local -z of its frame
  function stair(c, parent, x, z, w, h, rotY, mat = 'plastic.yellow', rail = 'powder.white') {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; parent.add(g);
    const n = Math.max(3, Math.round(h / 0.22)), rise = h / n, run = 0.27, len = n * run, ang = Math.atan2(h, len), sl = Math.hypot(h, len);
    for (let i = 0; i < n; i++) H.box(g, w, 0.05, run + 0.03, mat, 0, rise * (i + 1) - 0.05, -(i * run + run / 2), { r: 0.015 });
    for (const s of [-1, 1]) {
      const st = H.box(g, 0.06, 0.22, sl, rail, s * (w / 2 + 0.03), 0, 0); st.position.set(s * (w / 2 + 0.03), h / 2 - 0.05, -len / 2); st.rotation.x = ang;
      H.tube(g, [[s * (w / 2 + 0.05), 0.95, 0.1], [s * (w / 2 + 0.05), h + 0.95, -len]], 0.03, rail, { curve: false });
      for (let k = 0; k <= 2; k++) { const t = k / 2; H.cyl(g, 0.025, 0.025, 0.95, rail, s * (w / 2 + 0.05), t * h, -t * len + 0.1 * (1 - t), 8); }
    }
    return g;
  }
  function tower(c, x, z, h, roof, deckMat = 'plastic.blue') {   // play tower with stairs + roof
    const s = 2.2; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) H.cyl(c.group, 0.08, 0.08, h + 1.6, 'powder.white', x + a * s / 2, 0, z + b * s / 2, 12);
    H.box(c.group, s + 0.2, 0.12, s + 0.2, deckMat, x, h, z, { r: 0.03 });
    for (const [a, b, rot] of [[0, -1, 0], [-1, 0, Math.PI / 2]]) { const pn = H.box(c.group, s, 0.9, 0.06, 'plastic.white', x + a * s / 2, h + 0.12, z + b * s / 2, { r: 0.02 }); pn.rotation.y = rot; }
    if (roof) H.lathe(c.group, [[0, 0], [1.9, 0], [1.6, 0.3], [0.2, 1.4], [0, 1.45]], roof, x, h + 1.6, z, 6);
    H.steps(c.group, x + s / 2 + 0.55, z, 1.0, Math.round(h / 0.25), 0.25, 0.3, 'plastic.yellow', -Math.PI / 2, 0);
    c.collider({ type: 'box', x, z, w: s + 0.3, d: s + 0.3, h: h + 1.6 });
  }
  function bucket(c, x, z, h, mat) {                         // tipping bucket on a frame
    for (const s of [-0.9, 0.9]) H.cyl(c.group, 0.1, 0.1, h, 'powder.white', x + s, 0, z, 12);
    H.tube(c.group, [[x - 0.9, h, z], [x + 0.9, h, z]], 0.07, 'powder.white', { curve: false });
    H.lathe(c.group, [[0, -0.5], [0.45, -0.45], [0.65, 0.3], [0.6, 0.32], [0.4, -0.4], [0, -0.44]], mat, x, h - 0.1, z, 24);
    c.jets([{ p: [x + 0.55, h - 0.1, z], v: [0.6, 0.2, 0], spread: 0.4 }], { count: 120, size: 0.09 });
    c.collider({ type: 'box', x, z, w: 2, d: 0.4, h });
  }

  D('waterpark.ocean', {
    name: 'Công viên nước chủ đề Đại Dương', en: 'Ocean-themed splash park', desc: 'Sàn phun nước không độ sâu, cá voi xanh khổng lồ có cầu trượt và vòi phun, bạch tuộc, san hô phun mưa, vòi nền, xô nước nghiêng, hồ nông nhận cầu trượt.',
    size: { L: 22, W: 16, H: 6 }, min: { L: 12, W: 10 }, max: { L: 60, W: 40 },
    params: { whale: { type: 'bool', default: true }, octopus: { type: 'bool', default: true }, bucket: { type: 'bool', default: true }, groundJets: { type: 'int', default: 14, min: 0, max: 60 } },
    materials: { surround: 'rubber.teal', whale: 'plastic.blue', coral: 'plastic.orange' },
    build(c) {
      const { L, W, p } = c, out = S.blob(L / 2 - 1.5, W / 2 - 1.5, c.seed + 21, 0.12, 64), wy = -0.05;
      splashPad(c, out, wy); H.slab(c.group, S.rect(L, W), -0.04, 0.04, c.m.surround, { holes: [S.offset(out, 0.02).slice().reverse()], cast: false });
      H.band(c.group, out, 0, 0.2, -0.04, 0.06, 'paver.sandstone', { cast: false });
      if (p.whale) {                                                       // whale: lathe body + tail + fins, slide from its back
        const g = new T.Group(); g.position.set(-L * 0.18, 0, -W * 0.08); g.rotation.y = 0.25; c.group.add(g);
        const prof = []; for (let i = 0; i <= 24; i++) { const t = i / 24, r = 1.6 * Math.sin(Math.PI * Math.pow(t, 0.7)) * (1 - 0.35 * t); prof.push([Math.max(0.01, r), t * 7.0]); }
        const body = H.lathe(g, prof, c.m.whale, 0, 0, 0, 40); body.rotation.z = Math.PI / 2; body.position.set(3.4, 1.7, 0); body.scale.set(1, 1, 0.85);
        const belly = H.lathe(g, prof.map(q => [q[0] * 0.98, q[1]]), 'plastic.white', 0, 0, 0, 40); belly.rotation.z = Math.PI / 2; belly.position.set(3.4, 1.62, 0); belly.scale.set(1, 1, 0.84);
        const tail = new T.Shape([[0, 0], [1.2, 1.1], [0.9, 0.2], [1.3, -0.6], [0, -0.2]].map(q => new T.Vector2(q[0], q[1]))); const tg = new T.ExtrudeGeometry(tail, { depth: 0.18, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3 }); tg.rotateX(Math.PI / 2); tg.translate(-3.8, 2.2, -0.09);
        const tm = new T.Mesh(tg, c.m.whale); tm.castShadow = true; g.add(tm);
        for (const s of [-1, 1]) { const f = H.sphere(g, 0.6, c.m.whale, 1.2, 0.8, s * 1.4, { scale: [1.2, 0.2, 0.7] }); f.rotation.x = s * 0.5; }
        for (const s of [-1, 1]) { H.sphere(g, 0.16, 'plastic.white', 2.9, 2.1, s * 1.05, { seg: 12 }); H.sphere(g, 0.09, 'powder.black', 2.98, 2.12, s * 1.1, { seg: 10 }); }
        c.jets([{ p: [-L * 0.18 + 0.6, 3.25, -W * 0.08], v: [0, 6.5, 0], spread: 0.08 }, { p: [-L * 0.18 + 0.4, 3.25, -W * 0.08], v: [-0.6, 5.5, 0.4], spread: 0.1 }], { count: 140, size: 0.09 });
        const sp = []; for (let i = 0; i <= 14; i++) { const t = i / 14; sp.push([-1.2 + t * 6.5, 3.2 - t * 3.0 + 0.4 * Math.sin(t * 3.14), 1.2 + Math.sin(t * 2.4) * 1.6]); }
        const sg = new T.Group(); sg.position.copy(g.position); sg.rotation.y = g.rotation.y; c.group.add(sg); const save = c.group; c.group = sg; slide(c, sp, 0.42, 'plastic.yellow', 'plastic.orange'); c.group = save;
        { const sl = Math.round(3.2 / 0.22) * 0.27; stair(c, g, -1.9 - sl, -2.0, 1.0, 3.2, -Math.PI / 2); H.box(g, 1.4, 0.1, 3.0, 'plastic.yellow', -1.2, 3.1, -1.0, { r: 0.03 }); for (const [a, b] of [[-0.6, -2.4], [0.6, -2.4]]) H.cyl(g, 0.06, 0.06, 3.1, 'powder.white', -1.2 + a, 0, b, 10); H.railing(g, [[-1.9, -2.5], [-0.5, -2.5], [-0.5, 0.4]], 1.0, 'powder.white', { rails: [0.5, 1.0], spacing: 0.7, y: 3.2 }); }
        c.collider({ type: 'box', x: -L * 0.18, z: -W * 0.08, w: 8.5, d: 3.2, h: 3.4, rot: 0.25 });
      }
      if (p.octopus) {                                                     // octopus with 8 spraying tentacles
        const ox = L * 0.22, oz = W * 0.12; H.sphere(c.group, 1.0, 'plastic.purple', ox, 2.0, oz, { scale: [1, 1.2, 1] }); H.sphere(c.group, 0.85, 'plastic.purple', ox, 1.2, oz, { scale: [1.25, 0.7, 1.25] });
        for (const s of [-1, 1]) { H.sphere(c.group, 0.2, 'plastic.white', ox + s * 0.38, 2.1, oz + 0.78, { seg: 12 }); H.sphere(c.group, 0.1, 'powder.black', ox + s * 0.38, 2.12, oz + 0.95, { seg: 10 }); }
        const list = []; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, pts = []; for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push([ox + Math.cos(a) * (0.8 + t * 2.2), 1.0 - t * 0.8 + Math.sin(t * 6) * 0.25 + (t > 0.85 ? (t - 0.85) * 4 : 0), oz + Math.sin(a) * (0.8 + t * 2.2)]); } H.tube(c.group, pts, 0.2, 'plastic.purple', { seg: 10 }); const e = pts[8]; list.push({ p: [e[0], e[1] + 0.2, e[2]], v: [Math.cos(a) * 0.8, 3.2, Math.sin(a) * 0.8], spread: 0.12 }); }
        c.jets(list, { count: 50, size: 0.07 }); c.collider({ type: 'circle', x: ox, z: oz, r: 1.3, h: 3 });
      }
      for (let i = 0; i < 4; i++) {                                         // coral spray trees
        const x = -L * 0.32 + i * L * 0.2, z = W * 0.3 - (i % 2) * 0.6, pts = [];
        for (let k = 0; k < 5; k++) { const a = k * 1.3 + i, h = 1.6 + (k % 3) * 0.5; H.tube(c.group, [[x, 0, z], [x + Math.cos(a) * 0.3, h * 0.5, z + Math.sin(a) * 0.3], [x + Math.cos(a) * 0.7, h, z + Math.sin(a) * 0.7]], 0.09, i % 2 ? c.m.coral : 'plastic.red', { seg: 8 }); H.sphere(c.group, 0.16, 'plastic.yellow', x + Math.cos(a) * 0.7, h, z + Math.sin(a) * 0.7, { seg: 10 }); pts.push({ p: [x + Math.cos(a) * 0.7, h + 0.1, z + Math.sin(a) * 0.7], v: [Math.cos(a) * 0.6, 1.8, Math.sin(a) * 0.6], spread: 0.2 }); }
        c.jets(pts, { count: 36, size: 0.06 }); c.collider({ type: 'circle', x, z, r: 0.4, h: 2.4 });
      }
      if (p.bucket) bucket(c, L * 0.05, -W * 0.3, 4.2, 'plastic.yellow');
      if (p.groundJets) groundJets(c, S.scatter(S.offset(out, -1.2), p.groundJets, 1.1, c.seed + 4, [{ x: -L * 0.18, z: -W * 0.08, r: 4.5 }, { x: L * 0.22, z: W * 0.12, r: 3.5 }]), 1.8);
      for (let i = 0; i < 3; i++) c.F.umbrella(c, -L / 2 + 1.2, -W / 2 + 2 + i * 4, 0, { fabric: 'fabric.white', size: 2.6 });
      return { footprint: S.rect(L, W) };
    },
  });

  D('waterpark.solar', {
    name: 'Công viên nước chủ đề Hệ Mặt Trời', en: 'Solar-system splash park', desc: 'Mái vòm khung thép “quỹ đạo” với các hành tinh phun nước, Mặt Trời trung tâm tạo màn mưa, tên lửa có cầu trượt xoắn, vành Sao Thổ phun vòng, vòi nền theo quỹ đạo.',
    size: { L: 22, W: 18, H: 7 }, min: { L: 12, W: 10 }, max: { L: 60, W: 40 },
    params: { rocket: { type: 'bool', default: true }, dome: { type: 'bool', default: true }, groundJets: { type: 'int', default: 16, min: 0, max: 60 } },
    materials: { surround: 'rubber.blue', frame: 'powder.white' },
    build(c) {
      const { L, W, p } = c, out = S.ellipse(L / 2 - 1.5, W / 2 - 1.5, 64), wy = -0.05;
      splashPad(c, out, wy); H.slab(c.group, S.rect(L, W), -0.04, 0.04, c.m.surround, { holes: [S.offset(out, 0.02).slice().reverse()], cast: false });
      // orbit rings painted on the pad
      for (let k = 1; k <= 3; k++) H.band(c.group, S.ellipse(k * L / 9, k * W / 9, 64), 0, 0.08, -0.04, 0.005, 'plastic.white', { cast: false });
      const sx = -L * 0.12, sz = 0;
      if (p.dome) {                                                           // orbit dome: arched ribs + ring
        const R = Math.min(L, W) * 0.26, h = 5.2;
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI; const pts = []; for (let k = 0; k <= 16; k++) { const t = k / 16 * Math.PI; pts.push([sx + Math.cos(t) * R * Math.cos(a), Math.sin(t) * h, sz + Math.cos(t) * R * Math.sin(a)]); } H.tube(c.group, pts, 0.07, c.m.frame, { seg: 8 }); }
        H.tube(c.group, S.ellipse(R * 0.86, R * 0.86, 40, sx, sz).map(q => [q[0], h * 0.5, q[1]]).concat([[sx + R * 0.86, h * 0.5, sz]]), 0.06, 'plastic.yellow', { curve: false });
        H.sphere(c.group, 0.85, 'plastic.orange', sx, h + 0.4, sz, { seg: 28 }); c.fixture(sx, h + 0.4, sz, { color: 0xffb050, intensity: 1.4, range: 12 });
        for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; const r = H.box(c.group, 0.08, 0.5, 0.08, 'plastic.yellow', sx + Math.cos(a) * 1.0, h + 0.15, sz + Math.sin(a) * 1.0); r.rotation.set(0, -a, Math.PI / 2 - 0.0); r.rotation.order = 'YXZ'; }
        const rain = []; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; rain.push({ p: [sx + Math.cos(a) * 0.7, h + 0.2, sz + Math.sin(a) * 0.7], v: [Math.cos(a) * 1.4, 0.6, Math.sin(a) * 1.4], spread: 0.15 }); }
        c.jets(rain, { count: 60, size: 0.07 });
        const PL = [['plastic.red', 0.35], ['plastic.blue', 0.45], ['plastic.orange', 0.55], ['plastic.teal', 0.4], ['plastic.purple', 0.5], ['plastic.yellow', 0.38]];
        PL.forEach(([m, r], i) => { const a = i / PL.length * 6.283 + 0.4, x = sx + Math.cos(a) * R * 0.86, z = sz + Math.sin(a) * R * 0.86; H.cyl(c.group, 0.05, 0.05, 0.6, c.m.frame, x, h * 0.5 - 0.6, z, 8); H.sphere(c.group, r, m, x, h * 0.5 - 0.6 - r, z, { seg: 20 }); c.jets([{ p: [x, h * 0.5 - 0.6 - 2 * r, z], v: [0, -0.5, 0], spread: 0.6 }], { count: 40, size: 0.06, life: 0.9 }); });
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI; for (const s of [-1, 1]) c.collider({ type: 'circle', x: sx + s * R * Math.cos(a), z: sz + s * R * Math.sin(a), r: 0.15, h }); }
      }
      // Saturn: planet + ring that sprays a circle of water
      const tx = L * 0.2, tz = W * 0.22; H.cyl(c.group, 0.12, 0.16, 1.6, c.m.frame, tx, 0, tz, 12); H.sphere(c.group, 0.75, 'plastic.yellow', tx, 2.3, tz, { seg: 24 });
      const ring = new T.Mesh(new T.TorusGeometry(1.25, 0.08, 10, 48), OM.get('plastic.orange')); ring.rotation.x = Math.PI / 2 - 0.35; ring.position.set(tx, 2.3, tz); ring.castShadow = true; c.group.add(ring);
      const rl = []; for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283; rl.push({ p: [tx + Math.cos(a) * 1.25, 2.3 + Math.sin(a) * 1.25 * Math.sin(0.35), tz + Math.sin(a) * 1.25 * Math.cos(0.35)], v: [Math.cos(a) * 0.9, 0.4, Math.sin(a) * 0.9], spread: 0.1 }); }
      c.jets(rl, { count: 26, size: 0.06 }); c.collider({ type: 'circle', x: tx, z: tz, r: 0.3, h: 3 });
      if (p.rocket) {                                                         // rocket tower + spiral slide
        const rx = L * 0.28, rz = -W * 0.22, h = 3.2, g = new T.Group(); g.position.set(rx, 0, rz); c.group.add(g);
        H.lathe(g, [[0.01, 0], [1.1, 0], [1.1, 4.2], [0.95, 5.2], [0.5, 6.1], [0.01, 6.5]], 'plastic.white', 0, 0, 0, 32);
        for (let i = 0; i < 3; i++) { const fin = H.box(g, 0.08, 1.6, 0.9, 'plastic.red', 0, 0, 0, { r: 0.03 }); const a = i / 3 * 6.283; fin.position.set(Math.cos(a) * 1.3, 0.8, Math.sin(a) * 1.3); fin.rotation.y = -a; }
        for (let i = 0; i < 2; i++) { const wdw = H.sphere(g, 0.32, 'glass.smoke', 0, 3.2 + i * 1.2, 1.02, { scale: [1, 1, 0.25] }); }
        H.band(g, S.ellipse(1.15, 1.15, 32), 0, 0.06, 4.15, 0.12, 'plastic.red'); H.lathe(g, [[0.01, 6.3], [0.55, 6.0], [0.01, 7.2]], 'plastic.red', 0, 0, 0, 24);
        const sp = []; for (let i = 0; i <= 30; i++) { const t = i / 30, a = t * Math.PI * 2.2; sp.push([rx + Math.cos(a) * 2.0, h - t * (h - 0.35), rz + Math.sin(a) * 2.0]); }
        slide(c, sp, 0.45, 'plastic.blue', 'plastic.yellow');
        stair(c, c.group, rx - 2.2 - Math.round(h / 0.22) * 0.27, rz + 1.9, 1.0, h, -Math.PI / 2);
        H.box(c.group, 1.6, 0.1, 1.4, 'plastic.yellow', rx - 1.4, h - 0.1, rz + 1.9, { r: 0.03 }); for (const [a, b] of [[-0.7, -0.6], [0.7, -0.6], [-0.7, 0.6], [0.7, 0.6]]) H.cyl(c.group, 0.06, 0.06, h, 'powder.white', rx - 1.4 + a, 0, rz + 1.9 + b, 10);
        c.collider({ type: 'circle', x: rx, z: rz, r: 2.6, h: 6.5 });
      }
      if (p.groundJets) { const pts = []; for (let i = 0; i < p.groundJets; i++) { const a = i / p.groundJets * 6.283, k = 1 + (i % 3); pts.push([Math.cos(a) * k * L / 9, Math.sin(a) * k * W / 9]); } groundJets(c, pts.filter(q => Math.hypot(q[0] - sx, q[1] - sz) > 1.5), 1.4); }
      for (let i = 0; i < 4; i++) c.F.bench(c, -L / 2 + 0.6, -W / 2 + 3 + i * 3.5, -Math.PI / 2, { back: true });
      return { footprint: S.rect(L, W) };
    },
  });
})(window);
