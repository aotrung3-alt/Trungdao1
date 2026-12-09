/*
 * modules/sports.js — outdoor sport facilities (sport.*): pickleball, half basketball court, mini futsal,
 * table tennis, yoga deck, outdoor fitness, skatepark. Regulation dimensions (USAPA / FIBA / futsal), painted
 * lines as real strips (arcs included), alpha-tested net / chain-link materials, posts, fences, floodlights.
 * Shared sport helpers are exported as TDOA.sport (paint, line, arc, net, fence, floodlight).
 */
(function (global) {
  'use strict';
  const T = THREE, TD = global.TDOA, H = TD.helpers, S = TD.shapes, OM = global.OutdoorMaterials;
  const D = (id, def) => TD.define(id, Object.assign({ category: 'Thể thao' }, def));

  // ---------------------------------------------------------------- nets (canvas textures, shared)
  const netCache = new Map();
  function netMaterial(kind = 'sport') {
    if (netCache.has(kind)) return netCache.get(kind);
    const cv = document.createElement('canvas'), N = 64; cv.width = cv.height = N; const g = cv.getContext('2d');
    g.clearRect(0, 0, N, N);
    const conf = { sport: ['#f2f2ee', 3, 'square'], dark: ['#1d1f22', 3, 'square'], chain: ['#2f4a3a', 4, 'diamond'], steel: ['#9aa0a6', 4, 'diamond'], goal: ['#f4f4f0', 4, 'hex'] }[kind] || ['#f2f2ee', 3, 'square'];
    g.strokeStyle = conf[0]; g.lineWidth = conf[1]; g.lineCap = 'round';
    if (conf[2] === 'diamond') { g.beginPath(); g.moveTo(0, 0); g.lineTo(N, N); g.moveTo(N, 0); g.lineTo(0, N); g.moveTo(-N / 2, N / 2); g.lineTo(N / 2, -N / 2); g.stroke(); g.beginPath(); g.moveTo(N / 2, N * 1.5); g.lineTo(N * 1.5, N / 2); g.stroke(); }
    else if (conf[2] === 'hex') { g.beginPath(); g.moveTo(0, N / 2); g.lineTo(N / 4, 0); g.lineTo(3 * N / 4, 0); g.lineTo(N, N / 2); g.lineTo(3 * N / 4, N); g.lineTo(N / 4, N); g.closePath(); g.stroke(); }
    else { g.strokeRect(0, 0, N, N); }
    const tex = new T.CanvasTexture(cv); tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.encoding = T.sRGBEncoding; tex.anisotropy = 4;
    const m = new T.MeshStandardMaterial({ map: tex, alphaTest: 0.04, transparent: true, depthWrite: false, side: T.DoubleSide, roughness: 0.7, metalness: kind === 'chain' || kind === 'steel' ? 0.4 : 0 });
    m.name = 'net.' + kind; netCache.set(kind, m); return m;
  }
  // plane panel w×h, uv in mesh cells (cell metres); base at y0; centre (x,z); rotY
  function net(parent, w, h, kind, x, y0, z, rotY = 0, cell) {
    cell = cell || { sport: 0.045, dark: 0.045, chain: 0.06, steel: 0.06, goal: 0.12 }[kind] || 0.05;
    const geo = new T.PlaneGeometry(w, h); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / cell, uv.getY(i) * h / cell); geo.setAttribute('uv2', uv);
    const m = new T.Mesh(geo, netMaterial(kind)); m.position.set(x, y0 + h / 2, z); m.rotation.y = rotY; m.castShadow = false; m.receiveShadow = true; parent.add(m); return m;
  }
  // ---------------------------------------------------------------- painted lines (thin flat strips)
  const paintCache = new Map();
  function paint(hex = '#f3f1ea') { if (!paintCache.has(hex)) { const m = OM.plain(hex, 0.75, 0).clone(); m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; m.name = 'paint ' + hex; paintCache.set(hex, m); } return paintCache.get(hex); }
  function strip(parent, pts, w, y, mat, closed = false) {   // polyline [[x,z],...] → strip geometry
    const P = closed ? pts.concat([pts[0]]) : pts, pos = [], nrm = [], uv = [], idx = [];
    P.forEach((p, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const nx = -dz * w / 2, nz = dx * w / 2; pos.push(p[0] + nx, y, p[1] + nz, p[0] - nx, y, p[1] - nz); nrm.push(0, 1, 0, 0, 1, 0); uv.push(p[0], p[1], p[0], p[1]);
      if (i < P.length - 1) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('uv2', g.attributes.uv); g.setIndex(idx);
    const m = new T.Mesh(g, typeof mat === 'string' ? paint(mat) : (mat || paint())); m.receiveShadow = true; parent.add(m); return m;
  }
  const line = (parent, x1, z1, x2, z2, w, y, mat) => strip(parent, [[x1, z1], [x2, z2]], w, y, mat);
  function arc(parent, cx, cz, r, a0, a1, w, y, mat, n) { n = n || Math.max(8, Math.ceil(Math.abs(a1 - a0) * r * 4)); const p = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } return strip(parent, p, w, y, mat); }
  function rectLine(parent, L, W, w, y, mat, cx = 0, cz = 0) { const r = S.rect(L - w, W - w, cx, cz); return strip(parent, r, w, y, mat, true); }

  // ---------------------------------------------------------------- fences + floodlights
  // fence along polyline pts (plan), height h; kind: chain|steel|dark; o.gate: [segmentIndex, t] gap 1.2 m; o.closed
  function fence(c, pts, h, kind = 'chain', o = {}) {
    const P = o.closed ? pts.concat([pts[0]]) : pts, post = o.post || 'powder.charcoal', sp = o.spacing || 2.5;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / sp)), rot = -Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n, gate = o.gate && o.gate[0] === i && Math.abs((t0 + t1) / 2 - o.gate[1]) < 0.5 / n;
        const x0 = a[0] + (b[0] - a[0]) * t0, z0 = a[1] + (b[1] - a[1]) * t0, x1 = a[0] + (b[0] - a[0]) * t1, z1 = a[1] + (b[1] - a[1]) * t1;
        H.cyl(c.group, 0.04, 0.04, h, post, x0, 0, z0, 10);
        if (gate) { H.box(c.group, 0.08, 0.02, 0.08, post, x1, h, z1); continue; }
        const seg = Math.hypot(x1 - x0, z1 - z0); net(c.group, seg - 0.06, h - 0.12, kind, (x0 + x1) / 2, 0.06, (z0 + z1) / 2, rot);
        if (kind !== 'dark') { const kb = H.box(c.group, seg, 0.12, 0.03, 'powder.charcoal', (x0 + x1) / 2, 0, (z0 + z1) / 2); kb.rotation.y = rot; }
      }
      H.cyl(c.group, 0.04, 0.04, h, post, b[0], 0, b[1], 10);
      H.tube(c.group, [[a[0], h, a[1]], [b[0], h, b[1]]], 0.025, post, { curve: false, seg: 8 }); H.tube(c.group, [[a[0], h * 0.5, a[1]], [b[0], h * 0.5, b[1]]], 0.018, post, { curve: false, seg: 6 });
      if (o.collide !== false) c.collider({ type: 'box', x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, w: L, d: 0.1, h, rot });
    }
  }
  function floodlight(c, x, z, aimX, aimZ, h = 7, n = 2) {    // mast with LED flood heads aimed at (aimX, aimZ)
    H.cyl(c.group, 0.22, 0.26, 0.6, 'concrete.smooth', x, 0, z, 16); H.cyl(c.group, 0.07, 0.1, h - 0.6, 'metal.brushedSteel', x, 0.6, z, 14);
    const a = Math.atan2(aimZ - z, aimX - x), g = new T.Group(); g.position.set(x, h, z); g.rotation.y = -a; c.group.add(g);
    H.box(g, 0.08, 0.08, 0.2 + n * 0.5, 'metal.brushedSteel', 0.12, -0.04, 0);
    for (let i = 0; i < n; i++) { const hd = new T.Group(); hd.position.set(0.25, 0, (i - (n - 1) / 2) * 0.5); hd.rotation.z = -0.55; g.add(hd); H.box(hd, 0.12, 0.08, 0.42, 'powder.charcoal', 0, -0.04, 0, { r: 0.02 }); H.box(hd, 0.32, 0.05, 0.4, 'powder.charcoal', 0.16, -0.06, 0, { r: 0.015 }); H.box(hd, 0.28, 0.01, 0.34, OM.emissive(0xf4f8ff, 3.5), 0.16, -0.075, 0); }
    c.fixture(x + Math.cos(a) * 1.5, h - 0.2, z + Math.sin(a) * 1.5, { color: 0xf2f6ff, intensity: 1.6, range: 26, pool: 9, height: h });
    c.collider({ type: 'circle', x, z, r: 0.26, h });
  }
  TD.sport = { netMaterial, net, paint, strip, line, arc, rectLine, fence, floodlight };

  // court slab with run-off: surround colour + inner playing colour, edges bevelled; returns top y
  function courtSlab(c, L, W, inL, inW, outer, inner) {
    H.slab(c.group, S.roundRect(L, W, 0.15), -0.1, 0.12, 'concrete.smooth', { cast: false });
    H.flat(c.group, S.rect(L - 0.1, W - 0.1), 0.021, outer); H.flat(c.group, S.rect(inL, inW), 0.0225, inner);
    return 0.025;
  }
  const bench = (c, x, z, rot) => c.F && c.F.bench(c, x, z, rot, { back: true, length: 1.6 });

  // ================================================================ PICKLEBALL
  D('sport.pickleball', {
    name: 'Sân Pickleball', en: 'Pickleball court', desc: 'Sân chuẩn 13,41 × 6,10 m, mặt sơn acrylic 2 màu, vạch 5 cm, vùng “kitchen” 2,13 m, lưới 0,914/0,86 m, hàng rào lưới 3 m, đèn cột, ghế nghỉ.',
    size: { L: 19.5, W: 10.4, H: 4 }, min: { L: 15, W: 8 }, max: { L: 40, W: 30 },
    params: { courts: { type: 'int', default: 1, min: 1, max: 4 }, fence: { type: 'bool', default: true }, lights: { type: 'bool', default: true } },
    materials: { surround: 'court.green', court: 'court.blue', kitchen: 'court.navy' },
    build(c) {
      const { L, W, p } = c, n = p.courts, cw = W / n, y = 0.024, lw = 0.05;
      H.slab(c.group, S.roundRect(L, W, 0.15), -0.1, 0.12, 'concrete.smooth', { cast: false }); H.flat(c.group, S.rect(L - 0.1, W - 0.1), 0.021, c.m.surround);
      for (let k = 0; k < n; k++) {
        const cz = -W / 2 + cw * (k + 0.5), CL = Math.min(13.41, L - 2), CW = Math.min(6.1, cw - 1.2), kit = 2.13 * CL / 13.41;
        H.flat(c.group, S.rect(CL, CW, 0, cz), 0.0225, c.m.court); for (const s of [-1, 1]) H.flat(c.group, S.rect(kit, CW, s * kit / 2, cz), 0.0235, c.m.kitchen);
        rectLine(c.group, CL, CW, lw, y, null, 0, cz);
        for (const s of [-1, 1]) { line(c.group, s * kit, cz - CW / 2, s * kit, cz + CW / 2, lw, y); line(c.group, s * kit, cz, s * CL / 2, cz, lw, y); }
        // net: posts outside sidelines, sagging top band
        const pz = CW / 2 + 0.3;
        for (const s of [-1, 1]) { H.cyl(c.group, 0.04, 0.04, 0.95, 'powder.charcoal', 0, y, cz + s * pz, 12); H.cyl(c.group, 0.1, 0.1, 0.02, 'powder.charcoal', 0, y, cz + s * pz, 16); }
        const g = new T.Group(); g.position.set(0, y, cz); c.group.add(g);
        const top = [], NS = 12; for (let i = 0; i <= NS; i++) { const t = i / NS, zz = -pz + 2 * pz * t; top.push([0, 0.914 - 0.054 * (1 - Math.pow(2 * t - 1, 2)), zz]); }
        H.tube(g, top, 0.025, 'fabric.white', { seg: 6 });
        net(g, 2 * pz - 0.05, 0.84, 'dark', 0, 0.03, 0, Math.PI / 2);
        H.box(g, 0.05, 0.84, 0.03, 'fabric.white', 0, 0.03, 0);
        c.collider({ type: 'box', x: 0, z: cz, w: 0.1, d: 2 * pz, h: 0.92, kind: 'low' });
        if (k > 0) line(c.group, -L / 2 + 0.3, -W / 2 + cw * k, L / 2 - 0.3, -W / 2 + cw * k, 0.08, y, '#d9d6cc');
      }
      if (p.fence) fence(c, S.rect(L - 0.2, W - 0.2), 3, 'chain', { closed: true, gate: [3, 0.5] });
      for (const s of [-1, 1]) { bench(c, s * (L / 2 - 1.2), -W / 2 + 0.7, 0); }
      if (p.lights) for (const sx of [-1, 1]) for (const sz of [-1, 1]) floodlight(c, sx * (L / 2 - 0.4), sz * (W / 2 + 0.35), 0, 0, 6.5, 1);
      c.F && c.F.bin(c, L / 2 - 0.6, -W / 2 + 0.7, 0);
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ HALF BASKETBALL
  function hoop(c, x, z, rotY, y0) {                         // post + arm, glass board 1.8 × 1.05, ring Ø450 at 3.05
    const g = new T.Group(); g.position.set(x, y0, z); g.rotation.y = rotY; c.group.add(g);
    H.box(g, 0.6, 0.15, 0.6, 'concrete.smooth', 0, -0.12, -2.2); H.box(g, 0.2, 3.35, 0.2, 'powder.navy', 0, 0, -2.2, { r: 0.02 });
    H.box(g, 0.32, 1.8, 0.32, 'rubber.#2a3d6b', 0, 0, -2.2, { r: 0.05 });                 // safety pad
    H.tube(g, [[0, 3.2, -2.15], [0, 3.4, -1.2], [0, 3.3, -0.05]], 0.06, 'powder.navy', { curve: false, seg: 10 });
    H.tube(g, [[0, 2.6, -2.15], [0, 2.95, -0.05]], 0.045, 'powder.navy', { curve: false, seg: 8 });
    H.box(g, 1.8, 1.05, 0.03, 'glass.clear', 0, 2.9, 0);
    const frame = []; for (const [a, b] of [[-0.9, 2.9], [0.9, 2.9], [0.9, 3.95], [-0.9, 3.95], [-0.9, 2.9]]) frame.push([a, b, 0.02]); H.tube(g, frame, 0.02, 'metal.brushedSteel', { curve: false, seg: 6 });
    const sq = [[-0.295, 3.05], [0.295, 3.05], [0.295, 3.5], [-0.295, 3.5], [-0.295, 3.05]].map(q => [q[0], q[1], 0.017]); H.tube(g, sq, 0.025, OM.plain('#f3f1ea', 0.6), { curve: false, seg: 4 });
    const ring = new T.Mesh(new T.TorusGeometry(0.225, 0.01, 8, 40), OM.get('powder.orange')); ring.rotation.x = Math.PI / 2; ring.position.set(0, 3.05, 0.151 + 0.225); ring.castShadow = true; g.add(ring);
    H.box(g, 0.12, 0.1, 0.16, 'powder.orange', 0, 3.0, 0.08);
    const ng = new T.LatheGeometry([[0.225, 0], [0.2, -0.2], [0.15, -0.42]].map(q => new T.Vector2(q[0], q[1])), 16, 0, Math.PI * 2); const uv = ng.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 12, uv.getY(i) * 5); ng.setAttribute('uv2', uv);
    const nm = new T.Mesh(ng, netMaterial('goal')); nm.position.set(0, 3.05, 0.376); g.add(nm);
    c.collider({ type: 'box', x: x - Math.sin(rotY) * 2.2, z: z - Math.cos(rotY) * 2.2, w: 0.35, d: 0.35, h: 3.4 });
  }
  D('sport.basketball-half', {
    name: 'Sân bóng rổ nửa sân', en: 'Half basketball court', desc: 'Nửa sân FIBA 15 × 14 m: vạch 3 điểm 6,75 m, khu cấm địa 4,9 × 5,8 m, vòng ném phạt, nửa vòng tròn giữa sân; trụ rổ vươn 1,2 m, bảng kính cường lực, vành và lưới; rào lưới, đèn pha.',
    size: { L: 17, W: 16, H: 7 }, min: { L: 11, W: 10 }, max: { L: 30, W: 30 },
    params: { fence: { type: 'bool', default: true }, lights: { type: 'bool', default: true } },
    materials: { surround: 'court.green', court: 'court.terracotta', key: 'court.blue' },
    build(c) {
      const { L, W, p } = c, CL = Math.min(15, L - 1.6), CW = Math.min(14, W - 1.6), y = courtSlab(c, L, W, CL, CW, c.m.surround, c.m.court), lw = 0.05;
      const bz = -CW / 2, hz = bz + 1.575, k = Math.min(1, CL / 15);
      H.flat(c.group, S.rect(4.9 * k, 5.8, 0, bz + 2.9), 0.0235, c.m.key);
      rectLine(c.group, CL, CW, lw, y);
      rectLine(c.group, 4.9 * k, 5.8, lw, y, null, 0, bz + 2.9);
      arc(c.group, 0, bz + 5.8, 1.8, 0, Math.PI, lw, y);
      for (let i = 0; i < 6; i++) { const a0 = Math.PI + i * Math.PI / 6; arc(c.group, 0, bz + 5.8, 1.8, a0, a0 + Math.PI / 12, lw, y); }
      arc(c.group, 0, hz, 1.25, 0, Math.PI, lw, y);
      const R3 = 6.75, xc = Math.min(6.6, CL / 2 - 0.9), zc = hz + Math.sqrt(Math.max(0, R3 * R3 - xc * xc)), ac = Math.atan2(zc - hz, xc);
      for (const s of [-1, 1]) line(c.group, s * xc, bz, s * xc, zc, lw, y);
      if (CW > R3 + 1.6) arc(c.group, 0, hz, R3, ac, Math.PI - ac, lw, y, null, 60);
      arc(c.group, 0, CW / 2, 1.8, Math.PI, 2 * Math.PI, lw, y);
      hoop(c, 0, bz - 0.0 + 1.2, 0, 0);
      if (p.fence) fence(c, [[-L / 2 + 0.1, W / 2 - 0.1], [-L / 2 + 0.1, -W / 2 + 0.1], [L / 2 - 0.1, -W / 2 + 0.1], [L / 2 - 0.1, W / 2 - 0.1]], 4, 'chain', {});
      for (const s of [-1, 1]) bench(c, s * (L / 2 - 0.6), W / 2 - 3, s > 0 ? -Math.PI / 2 : Math.PI / 2);
      c.F && c.F.drinkingFountain(c, L / 2 - 0.6, W / 2 - 1.2, -Math.PI / 2);
      if (p.lights) for (const s of [-1, 1]) floodlight(c, s * (L / 2 + 0.3), 0, 0, -1, 7.5, 2);
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ MINI FUTSAL
  function goal(c, x, rotY, w = 3, h = 2, d = 1) {
    const g = new T.Group(); g.position.set(x, 0, 0); g.rotation.y = rotY; c.group.add(g); const pm = 'powder.white';
    H.tube(g, [[0, 0, -w / 2], [0, h, -w / 2], [0, h, w / 2], [0, 0, w / 2]], 0.04, pm, { curve: false, seg: 12 });
    H.tube(g, [[0, h, -w / 2], [-d * 0.6, h, -w / 2], [-d, 0, -w / 2]], 0.022, pm, { curve: false }); H.tube(g, [[0, h, w / 2], [-d * 0.6, h, w / 2], [-d, 0, w / 2]], 0.022, pm, { curve: false }); H.tube(g, [[-d, 0.02, -w / 2], [-d, 0.02, w / 2]], 0.022, pm, { curve: false });
    net(g, w, h, 'goal', -d * 0.6 - 0.02, 0, 0, Math.PI / 2).scale.set(1, 1, 1);
    const back = net(g, w, Math.hypot(h, d * 0.4), 'goal', -d * 0.8, 0, 0, Math.PI / 2); back.position.y = h / 2; back.rotation.set(0, Math.PI / 2, 0); back.rotateX(-Math.atan2(d * 0.4, h));
    net(g, w, d * 0.6, 'goal', -d * 0.3, h - 0.0, 0, Math.PI / 2).rotateX(-Math.PI / 2);
    for (const s of [-1, 1]) { const sn = net(g, d, h, 'goal', -d / 2, 0, s * w / 2, 0); }
    const [cx] = [x]; c.collider({ type: 'box', x: cx - Math.cos(rotY) * d / 2, z: 0, w: d, d: w + 0.1, h, rot: rotY });
  }
  D('sport.futsal-mini', {
    name: 'Sân bóng đá mini (futsal)', en: 'Mini futsal pitch', desc: 'Sân cỏ nhân tạo 5 người, vạch sơn trắng, vòng giữa sân R3, khu cấm địa cong R6, chấm phạt đền; khung thành 3 × 2 m có lưới; rào lưới 4–5 m, đèn pha LED 4 góc.',
    size: { L: 28, W: 17, H: 6 }, min: { L: 16, W: 10 }, max: { L: 50, W: 32 },
    params: { fence: { type: 'bool', default: true }, fenceHeight: { type: 'number', default: 4.5, min: 2, max: 8, step: 0.5 }, lights: { type: 'bool', default: true } },
    materials: { turf: 'turf.sport', surround: 'rubber.green' },
    build(c) {
      const { L, W, p } = c, FL = L - 3, FW = W - 2, y = 0.03, lw = 0.08;
      H.slab(c.group, S.rect(L, W), -0.1, 0.11, 'concrete.smooth', { cast: false }); H.flat(c.group, S.rect(L - 0.1, W - 0.1), 0.012, c.m.surround); H.flat(c.group, S.rect(FL, FW), 0.026, c.m.turf);
      rectLine(c.group, FL, FW, lw, y); line(c.group, 0, -FW / 2, 0, FW / 2, lw, y);
      const R = Math.min(3, FW / 5); arc(c.group, 0, 0, R, 0, Math.PI * 2, lw, y, null, 64); arc(c.group, 0, 0, 0.1, 0, Math.PI * 2, 0.2, y + 0.001, null, 16);
      const PR = Math.min(6, FL / 4, FW / 2 - 0.5);
      for (const s of [-1, 1]) {
        const gx = s * FL / 2, dir = -s;
        const pts = []; for (let i = 0; i <= 20; i++) { const a = -Math.PI / 2 + i / 20 * Math.PI / 2; pts.push([gx + dir * Math.cos(a) * PR, -0.8 + Math.sin(a) * PR]); }
        pts.push([gx + dir * PR, 0.8]); for (let i = 0; i <= 20; i++) { const a = i / 20 * Math.PI / 2; pts.push([gx + dir * Math.cos(a) * PR, 0.8 + Math.sin(a) * PR]); }
        strip(c.group, pts, lw, y); arc(c.group, gx + dir * Math.min(6, PR), 0, 0.1, 0, Math.PI * 2, 0.2, y + 0.001, null, 16);
        goal(c, gx, s > 0 ? 0 : Math.PI, Math.min(3, FW / 4), 2, 1);
        for (const z of [-1, 1]) arc(c.group, gx, z * FW / 2, 0.25, s > 0 ? (z > 0 ? Math.PI : Math.PI / 2) : (z > 0 ? -Math.PI / 2 : 0), s > 0 ? (z > 0 ? 1.5 * Math.PI : Math.PI) : (z > 0 ? 0 : Math.PI / 2), lw, y, null, 8);
      }
      if (p.fence) fence(c, S.rect(L - 0.2, W - 0.2), p.fenceHeight, 'dark', { closed: true, gate: [0, 0.2], spacing: 3 });
      if (p.lights) for (const sx of [-1, 1]) for (const sz of [-1, 1]) floodlight(c, sx * (L / 2 - 1), sz * (W / 2 + 0.4), sx * L / 6, 0, 9, 3);
      for (let i = 0; i < 2; i++) bench(c, -3 + i * 6, -W / 2 + 0.65, 0);
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ TABLE TENNIS
  function ttTable(c, x, z, rot) {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; c.group.add(g);
    for (const s of [-1, 1]) { H.box(g, 0.16, 0.7, 1.2, 'concrete.smooth', s * 0.75, 0, 0, { r: 0.03 }); H.box(g, 0.5, 0.06, 1.3, 'concrete.smooth', s * 0.75, 0, 0, { r: 0.02 }); }
    H.box(g, 2.74, 0.06, 1.525, 'powder.blue', 0, 0.70, 0, { r: 0.012 });
    const yy = 0.762; rectLine(g, 2.74, 1.525, 0.02, yy, '#f4f4f0'); line(g, -1.37, 0, 1.37, 0, 0.003, yy, '#f4f4f0');
    H.box(g, 0.012, 0.1525, 1.83, 'metal.brushedSteel', 0, yy, 0); H.box(g, 0.03, 0.03, 1.83, 'metal.brushedSteel', 0, yy + 0.1525, 0);
    for (const s of [-1, 1]) H.cyl(g, 0.015, 0.015, 0.17, 'metal.brushedSteel', 0, yy, s * 0.915, 8);
    c.collider({ type: 'box', x, z, w: 2.74, d: 1.525, h: 0.76, rot, kind: 'low' });
  }
  D('sport.table-tennis', {
    name: 'Khu bóng bàn ngoài trời', en: 'Outdoor table tennis', desc: 'Bàn bóng bàn bê tông ngoài trời chuẩn 2,74 × 1,525 × 0,76 m, lưới thép đục lỗ, sàn lát đá, ghế chờ, cây bóng mát.',
    size: { L: 8, W: 6, H: 3 }, min: { L: 6, W: 4.5 }, max: { L: 30, W: 20 },
    params: { tables: { type: 'int', default: 1, min: 1, max: 6 }, trees: { type: 'bool', default: true } },
    materials: { floor: 'paver.granite' },
    build(c) {
      const { L, W, p } = c, n = p.tables, sw = L / n;
      H.slab(c.group, S.roundRect(L, W, 0.3), -0.1, 0.12, c.m.floor, { cast: false }); H.band(c.group, S.roundRect(L, W, 0.3), -0.15, 0, -0.1, 0.13, 'concrete.smooth', { cast: false });
      for (let i = 0; i < n; i++) ttTable(c, -L / 2 + sw * (i + 0.5), 0, n > 1 ? Math.PI / 2 : 0);
      if (n > 1) for (let i = 0; i < n; i++) bench(c, -L / 2 + sw * (i + 0.5), -W / 2 + 0.5, 0);
      else for (const s of [-1, 1]) bench(c, s * (L / 2 - 1), -W / 2 + 0.5, 0);
      if (p.trees) { c.plant('tree.raintree', -L / 2 - 1, W / 2 + 0.5, { scale: 0.7 }); c.plant('tree.raintree', L / 2 + 1, -W / 2 - 0.3, { scale: 0.65 }); }
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ YOGA DECK
  D('sport.yoga', {
    name: 'Sàn tập Yoga ngoài trời', en: 'Outdoor yoga deck', desc: 'Sàn gỗ nâng 0,3 m, mép bo tròn; giàn pergola che nắng vải căng; thảm yoga, gạch tập, khăn; tre và cỏ trang trí làm phông nền; đèn hắt chân.',
    size: { L: 12, W: 9, H: 3.2 }, min: { L: 6, W: 5 }, max: { L: 30, W: 20 },
    params: { mats: { type: 'int', default: 8, min: 0, max: 30 }, pergola: { type: 'bool', default: true }, screen: { type: 'bool', default: true } },
    materials: { deck: 'deck.teak', frame: 'timber.cedar', shade: 'fabric.sand' },
    build(c) {
      const { L, W, p } = c, out = S.roundRect(L, W, Math.min(2, W / 4)), y = 0.3;
      H.slab(c.group, out, 0, y, c.m.deck, { cast: false }); H.band(c.group, out, -0.06, 0, -0.02, y - 0.02, 'timber.grey', { cast: false });
      H.steps(c.group, 0, W / 2 + 0.7, 2.4, 2, 0.15, 0.35, c.m.deck, 0, 0);
      c.collider({ type: 'poly', pts: out, h: y, kind: 'floor', top: y });
      if (p.pergola) c.F && c.F.pergola(c, 0, -0.3, 0, { length: L - 1.2, width: W - 1.8, height: 2.9, frame: c.m.frame, roof: 'fabric', fabric: c.m.shade, y });
      const cols = ['rubber.#6d8a7a', 'rubber.#b07c6c', 'rubber.#7d7aa0', 'rubber.#c7b17e'], nx = Math.max(1, Math.round((L - 2) / 1.2)), nz = Math.max(1, Math.round((W - 2.5) / 2.3));
      let k = 0; for (let j = 0; j < nz && k < p.mats; j++) for (let i = 0; i < nx && k < p.mats; i++, k++) {
        const x = -L / 2 + 1 + (L - 2) * (i + 0.5) / nx, z = -W / 2 + 1.4 + (W - 2.6) * (j + 0.5) / nz; H.box(c.group, 0.61, 0.006, 1.83, cols[k % 4], x, y, z, { cast: false });
        if (k % 3 === 0) { H.box(c.group, 0.23, 0.08, 0.15, 'rubber.#9bb5c8', x + 0.2, y, z - 0.75, { r: 0.01 }); }
        if (k % 4 === 1) { const r = H.cyl(c.group, 0.06, 0.06, 0.61, cols[(k + 1) % 4], x - 0.35, y + 0.06, z - 0.9, 16, { rotZ: Math.PI / 2 }); r.position.x = x + 0.3; }
      }
      if (p.screen) { for (let i = 0; i < Math.round(L / 1.1); i++) c.plant('bamboo', -L / 2 + 0.6 + i * (L - 1.2) / Math.max(1, Math.round(L / 1.1) - 1), -W / 2 - 0.6, { scale: 0.8, collide: false }); }
      for (let i = 0; i < 6; i++) c.plant('grass.ornamental', (i % 2 ? 1 : -1) * (L / 2 + 0.5), -W / 2 + 1 + i / 2 * 2.5, { scale: 0.9, collide: false });
      for (const s of [-1, 1]) c.F && c.F.uplight(c, s * (L / 2 + 0.5), W / 2 - 0.5, {});
      return { footprint: S.rect(L + 1, W + 1.2) };
    },
  });

  // ================================================================ OUTDOOR FITNESS
  const FIT = {
    pullup(c, g, m, s) { for (const x of [-0.9, 0, 0.9]) H.cyl(g, 0.055, 0.055, 2.4, m, x, 0, 0, 14); H.tube(g, [[-0.9, 2.3, 0], [0.9, 2.3, 0]], 0.019, s, { curve: false, seg: 10 }); H.tube(g, [[-0.9, 2.0, 0], [0, 2.0, 0]], 0.019, s, { curve: false, seg: 10 }); return [2, 0.4, 2.4]; },
    dips(c, g, m, s) { for (const x of [-0.6, 0.6]) for (const z of [-0.3, 0.3]) H.cyl(g, 0.05, 0.05, 1.25, m, x, 0, z, 12); for (const z of [-0.3, 0.3]) H.tube(g, [[-0.65, 1.25, z], [0.65, 1.25, z]], 0.025, s, { curve: false, seg: 10 }); return [1.5, 0.8, 1.3]; },
    situp(c, g, m, s) { const b = H.box(g, 0.45, 0.07, 1.6, 'rubber.#3c4248', 0, 0, 0, { r: 0.02 }); b.position.y = 0.55; b.rotation.x = 0.3; for (const z of [-0.65, 0.6]) H.cyl(g, 0.045, 0.045, z < 0 ? 0.85 : 0.35, m, 0, 0, z, 12); H.tube(g, [[-0.25, 0.95, -0.75], [0.25, 0.95, -0.75]], 0.03, 'rubber.#3c4248', { curve: false }); return [0.6, 1.8, 1]; },
    walker(c, g, m, s) { H.cyl(g, 0.07, 0.07, 1.5, m, 0, 0, 0, 14); H.tube(g, [[-0.5, 1.45, 0], [0.5, 1.45, 0]], 0.04, m, { curve: false, seg: 10 }); for (const sx of [-0.35, 0.35]) { H.tube(g, [[sx, 1.45, 0], [sx, 0.35, 0.15]], 0.025, s, { curve: false }); H.box(g, 0.16, 0.03, 0.32, 'rubber.#3c4248', sx, 0.33, 0.2, { r: 0.01 }); } H.tube(g, [[-0.25, 1.25, 0.05], [-0.25, 1.3, 0.35], [0.25, 1.3, 0.35], [0.25, 1.25, 0.05]], 0.02, s, { curve: false }); return [1.2, 0.9, 1.5]; },
    press(c, g, m, s) { H.box(g, 0.5, 0.06, 0.45, 'rubber.#3c4248', 0, 0.5, 0, { r: 0.02 }); H.box(g, 0.5, 0.6, 0.06, 'rubber.#3c4248', 0, 0.6, -0.25, { r: 0.02 }); H.cyl(g, 0.07, 0.07, 1.4, m, 0, 0, -0.35, 14); H.cyl(g, 0.045, 0.045, 0.5, m, 0, 0, 0, 12); for (const sx of [-1, 1]) H.tube(g, [[0, 1.3, -0.35], [sx * 0.35, 1.25, -0.2], [sx * 0.35, 1.1, 0.25], [sx * 0.2, 1.1, 0.35]], 0.024, s, { curve: false }); return [1, 1, 1.5]; },
    twister(c, g, m, s) { H.cyl(g, 0.06, 0.06, 1.3, m, 0, 0, 0, 14); H.tube(g, [[-0.3, 1.2, 0.05], [-0.3, 1.25, 0.3], [0.3, 1.25, 0.3], [0.3, 1.2, 0.05]], 0.022, s, { curve: false }); H.cyl(g, 0.3, 0.3, 0.04, 'rubber.#3c4248', 0, 0.2, 0.5, 24); H.cyl(g, 0.04, 0.04, 0.2, m, 0, 0, 0.5, 10); return [0.8, 1.2, 1.3]; },
    parallel(c, g, m, s) { for (const x of [-1.2, 1.2]) for (const z of [-0.25, 0.25]) H.cyl(g, 0.045, 0.045, 1.1, m, x, 0, z, 12); for (const z of [-0.25, 0.25]) H.tube(g, [[-1.25, 1.1, z], [1.25, 1.1, z]], 0.022, s, { curve: false, seg: 10 }); return [2.6, 0.7, 1.1]; },
    beam(c, g, m, s) { for (const x of [-1.3, 0, 1.3]) H.box(g, 0.1, 0.25, 0.3, m, x, 0, 0); H.box(g, 3, 0.1, 0.12, 'timber.ipe', 0, 0.25, 0, { r: 0.015 }); return [3.1, 0.4, 0.35]; },
  };
  D('sport.fitness', {
    name: 'Khu tập Gym ngoài trời', en: 'Outdoor fitness station', desc: 'Sàn cao su EPDM, bộ thiết bị tập thép mạ sơn tĩnh điện: xà đơn, xà kép, ghế gập bụng, máy đi bộ trên không, đẩy ngực, xoay eo, xà song song, cầu thăng bằng; bảng hướng dẫn, ghế nghỉ, cây xanh.',
    size: { L: 14, W: 9, H: 3 }, min: { L: 6, W: 5 }, max: { L: 40, W: 25 },
    params: { stations: { type: 'string', default: 'pullup,dips,situp,walker,press,twister,parallel,beam' }, trees: { type: 'bool', default: true } },
    materials: { floor: 'rubber.grey', accent: 'rubber.green', frame: 'powder.green', steel: 'metal.brushedSteel' },
    build(c) {
      const { L, W, p } = c, out = S.roundRect(L, W, 1.0), list = String(p.stations).split(',').map(s => s.trim()).filter(k => FIT[k]);
      H.slab(c.group, out, -0.05, 0.08, 'concrete.smooth', { cast: false }); H.flat(c.group, S.offset(out, -0.15), 0.031, c.m.floor); H.band(c.group, out, -0.6, -0.15, 0.029, 0.004, c.m.accent, { cast: false });
      const nx = Math.ceil(list.length / 2), cw = (L - 2) / nx;
      list.forEach((k, i) => {
        const row = i % 2, col = Math.floor(i / 2), x = -L / 2 + 1 + cw * (col + 0.5), z = row ? W / 4 - 0.2 : -W / 4 + 0.2;
        const g = new T.Group(); g.position.set(x, 0.03, z); g.rotation.y = row ? Math.PI : 0; c.group.add(g);
        H.box(g, 0.5, 0.02, 0.5, 'concrete.smooth', 0, -0.03, 0);
        const [w, d, h] = FIT[k](c, g, c.m.frame, c.m.steel); c.collider({ type: 'box', x, z, w, d, h, kind: 'low' });
      });
      const sg = new T.Group(); sg.position.set(-L / 2 + 0.4, 0, 0); sg.rotation.y = Math.PI / 2; c.group.add(sg);
      for (const s of [-0.5, 0.5]) H.cyl(sg, 0.04, 0.04, 1.9, 'powder.charcoal', s, 0, 0, 10);
      H.box(sg, 1.2, 0.8, 0.04, 'powder.charcoal', 0, 1.0, 0, { r: 0.01 }); const tm = H.textMaterial ? H.textMaterial('OUTDOOR FITNESS', { w: 512, h: 340, bg: '#2f5a43', color: '#f4f1e8' }) : 'powder.green';
      H.box(sg, 1.12, 0.72, 0.005, tm, 0, 1.04, 0.022, { cast: false });
      for (const s of [-1, 1]) bench(c, s * (L / 4), W / 2 - 0.5, Math.PI);
      if (p.trees) { c.plant('tree.raintree', L / 2 + 1.2, -W / 2 + 1, { scale: 0.7 }); c.plant('tree.lagerstroemia', -L / 2 - 1, W / 2 - 0.5, { scale: 0.9 }); }
      return { footprint: S.rect(L, W) };
    },
  });

  // ================================================================ SKATEPARK
  function quarterPipe(c, x, rot, w, h, r, deck = 1.2) {
    const g = new T.Group(); g.position.set(x, 0, 0); g.rotation.y = rot; c.group.add(g);
    const N = 16;
    // profile in (x=run, y=height): transition curve from (r,0) up to (0,h) with radius r
    const prof = [[r + 0.2, 0]]; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI / 2; prof.push([r - Math.sin(a) * r, r - Math.cos(a) * r]); } prof.push([0, h]); prof.push([-deck, h]); prof.push([-deck, 0]);
    const s2 = new T.Shape(prof.map(q => new T.Vector2(q[0], q[1]))), geo = new T.ExtrudeGeometry(s2, { depth: w, bevelEnabled: false, curveSegments: 4 }); geo.translate(0, 0, -w / 2);
    const uv = geo.attributes.uv, P = geo.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (P.getX(i) + P.getZ(i)) * 0.5, (P.getY(i) + P.getZ(i)) * 0.5); geo.setAttribute('uv2', uv);
    const m = new T.Mesh(geo, OM.get('concrete.smooth')); m.castShadow = m.receiveShadow = true; g.add(m);
    H.tube(g, [[0.03, h + 0.03, -w / 2], [0.03, h + 0.03, w / 2]], 0.03, 'metal.brushedSteel', { curve: false, seg: 10 });
    H.railing(g, [[-deck + 0.05, -w / 2], [-deck + 0.05, w / 2]], 1.0, 'powder.charcoal', { y: h, rails: [0.5, 1.0], spacing: 1.2 });
    c.collider({ type: 'box', x: x + Math.cos(rot) * (r - deck) / 2, z: 0, w: r + deck, d: w, h, rot, kind: 'ramp' });
  }
  D('sport.skatepark', {
    name: 'Sân trượt ván (Skatepark)', en: 'Skatepark', desc: 'Mặt bê tông đánh bóng; 2 quarter-pipe có viền thép (coping) và sàn đứng; funbox giữa sân với ray trượt; gờ ledge bê tông viền thép; manual pad; hàng rào thấp, ghế khán giả, đèn pha.',
    size: { L: 26, W: 14, H: 3 }, min: { L: 14, W: 8 }, max: { L: 60, W: 40 },
    params: { rampHeight: { type: 'number', default: 1.5, min: 0.8, max: 2.5, step: 0.1 }, rail: { type: 'bool', default: true }, lights: { type: 'bool', default: true } },
    materials: { floor: 'concrete.smooth', accent: 'powder.orange' },
    build(c) {
      const { L, W, p } = c, h = p.rampHeight, r = h * 1.3, w = Math.min(W - 2, 10);
      H.slab(c.group, S.roundRect(L, W, 1), -0.1, 0.1, c.m.floor, { cast: false });
      for (const s of [-1, 1]) quarterPipe(c, s * (L / 2 - 1.3), s > 0 ? Math.PI : 0, w, h, r, 1.2);
      // funbox (trapezoid) + rail
      const fb = new T.Shape([[-3, 0], [-1.6, 0.6], [1.6, 0.6], [3, 0]].map(q => new T.Vector2(q[0], q[1]))), fg = new T.ExtrudeGeometry(fb, { depth: 3, bevelEnabled: false }); fg.translate(0, 0, -1.5);
      const fuv = fg.attributes.uv, FP = fg.attributes.position; for (let i = 0; i < fuv.count; i++) fuv.setXY(i, (FP.getX(i) + FP.getZ(i)) * 0.5, (FP.getY(i) + FP.getZ(i)) * 0.5); fg.setAttribute('uv2', fuv);
      const fm = new T.Mesh(fg, OM.get(c.m.floor)); fm.castShadow = fm.receiveShadow = true; fm.position.y = 0.1; c.group.add(fm);
      for (const s of [-1, 1]) H.tube(c.group, [[-1.6, 0.72, s * 1.5], [1.6, 0.72, s * 1.5]], 0.025, 'metal.brushedSteel', { curve: false });
      c.collider({ type: 'box', x: 0, z: 0, w: 6, d: 3, h: 0.7, kind: 'ramp' });
      if (p.rail) { const z = -W / 2 + 2.2; for (const x of [-2.5, 0, 2.5]) H.cyl(c.group, 0.04, 0.04, 0.4, c.m.accent, x, 0.1, z, 10); H.tube(c.group, [[-3, 0.5, z], [3, 0.5, z]], 0.03, c.m.accent, { curve: false, seg: 12 }); }
      const lz = W / 2 - 2.2; H.box(c.group, 5, 0.45, 0.6, 'concrete.exposed', 0, 0.1, lz, { r: 0.02 }); H.tube(c.group, [[-2.5, 0.56, lz - 0.3], [2.5, 0.56, lz - 0.3]], 0.02, 'metal.brushedSteel', { curve: false }); c.collider({ type: 'box', x: 0, z: lz, w: 5, d: 0.6, h: 0.55, kind: 'low' });
      fence(c, [[-L / 2 + 0.2, W / 2 - 0.2], [-L / 2 + 0.2, -W / 2 + 0.2], [L / 2 - 0.2, -W / 2 + 0.2], [L / 2 - 0.2, W / 2 - 0.2]], 1.2, 'steel', { spacing: 2.4 });
      for (let i = 0; i < 3; i++) bench(c, -4 + i * 4, W / 2 + 0.6, Math.PI);
      if (p.lights) for (const s of [-1, 1]) floodlight(c, s * L / 4, -W / 2 - 0.4, s * L / 4, 0, 7, 2);
      return { footprint: S.rect(L, W + 1.4) };
    },
  });
})(window);
