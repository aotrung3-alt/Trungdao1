/*
 * outdoor-amenities.js — TrungDaoOutdoorAmenities3D core (three.js r128).
 *
 * Independent, parametric 3D amenity modules (pools, courts, pavilions, gardens…) that an orchestrator
 * (e.g. ChatGPT) can pick, size and place on any site plan by real coordinates. Nothing here is tied to a
 * particular project. Depends on: three.js r128, BufferGeometryUtils, interior-lib.js, outdoor-materials.js,
 * vegetation.js, water-engine.js, outdoor-lighting.js. Module builders live in modules/*.js and are loaded
 * lazily the first time one of their ids is used.
 *
 * QUICK START
 *   const engine = TDOA.init({ renderer, scene, camera, quality: 'auto', time: 16 });
 *   const site = engine.createSite({ origin: [0, 0] });            // plan metres: x → right/east, y → up/north
 *   await site.place('pool.olympic50', { x: 120, y: 45, rotation: 0, params: { lanes: 8 } });
 *   await site.load(layoutJson);                                     // { items: [ { id, x, y, rotation, length, width, height, materials, params } ] }
 *   function loop(dt) { engine.update(dt); renderer.render(scene, camera); }
 *
 * MODULE FRAME (every module): origin = centre of the footprint at ground level (y = 0); length L along local
 * +X, width W along local +Z, height H along +Y; FRONT faces local +Z. On the plan, rotation 0 means the
 * front faces plan −y (down the drawing); rotation is in degrees, counter-clockwise (CAD convention).
 * See docs/API.md for the full reference.
 */
(function (global) {
  'use strict';
  const T = THREE, OM = global.OutdoorMaterials, VEG = global.Vegetation, IL = global.InteriorLib;
  if (!OM || !VEG || !IL) throw new Error('TrungDaoOutdoorAmenities3D: load interior-lib.js, outdoor-materials.js, vegetation.js first');
  const VERSION = '1.0.0';
  const DEG = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const scriptBase = (() => { const s = document.currentScript && document.currentScript.src; return s ? s.slice(0, s.lastIndexOf('/') + 1) : ''; })();

  // ===================================================================== REGISTRY
  const defs = new Map();
  const MODULE_FILES = {
    pool: 'modules/pools.js', water: 'modules/water-features.js', waterpark: 'modules/waterparks.js', sport: 'modules/sports.js',
    play: 'modules/play.js', pavilion: 'modules/pavilions.js', lounge: 'modules/pavilions.js', work: 'modules/work.js',
    event: 'modules/events.js', garden: 'modules/gardens.js', pet: 'modules/pets.js', landscape: 'modules/landscape.js',
    arrival: 'modules/arrival.js', furniture: 'modules/furniture.js', dev: 'modules/furniture.js', light: 'modules/furniture.js', plant: 'modules/landscape.js',
  };
  const loading = new Map();
  function loadScript(file) {
    if (!loading.has(file)) loading.set(file, new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = scriptBase + file; s.async = true;
      s.onload = () => res(); s.onerror = () => rej(new Error('Cannot load ' + file)); document.head.appendChild(s);
    }));
    return loading.get(file);
  }
  async function ensure(ids) {
    const files = new Set(['modules/furniture.js']);
    for (const id of [].concat(ids)) if (!defs.has(id)) { const f = MODULE_FILES[id.split('.')[0]]; if (f) files.add(f); }
    for (const f of files) await loadScript(f);
    for (const id of [].concat(ids)) if (!defs.has(id)) throw new Error('Unknown amenity id: ' + id);
  }
  const loadAll = async () => { await loadScript('modules/furniture.js'); const r = await Promise.allSettled([...new Set(Object.values(MODULE_FILES))].map(loadScript)); r.forEach(x => x.status === 'rejected' && console.warn('[TDOA]', x.reason.message)); };

  /*
   * define(id, def)
   *   def = { name (vi), en, category, desc, size:{L,W,H}, min:{L,W,H}, max:{L,W,H}, scale:'param'|'fixed',
   *           params: { key: { type:'number'|'int'|'bool'|'enum'|'string'|'color', default, min, max, options, label } },
   *           materials: { slot: 'family.variant' }, tags:[], build(ctx) }
   */
  function define(id, def) { def.id = id; def.params = def.params || {}; def.materials = def.materials || {}; defs.set(id, def); return def; }

  // ===================================================================== GEOMETRY HELPERS (module-local frame)
  const tmpM = new T.Matrix4();
  function mesh(geo, mat, cast = true) { const m = new T.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; return m; }
  function boxUV(g) { return IL.geometry.worldUV(g); }
  const geoCache = new Map(), gcache = (k, f) => { if (!geoCache.has(k)) geoCache.set(k, f()); return geoCache.get(k); };
  const H = {
    mat: (s, fb) => OM.get(s, fb),
    // box by base-centre (x, y0, z); opts: r (edge radius), rotY, cast
    box(parent, w, h, d, mat, x = 0, y = 0, z = 0, o = {}) {
      const r = o.r || 0, txt = mat && mat.userData && mat.userData.isText, k = `b:${w.toFixed(3)}:${h.toFixed(3)}:${d.toFixed(3)}:${r}${txt ? ':t' : ''}`;
      const g = gcache(k, () => txt ? (() => { const b = new T.BoxGeometry(w, h, d); b.setAttribute('uv2', b.attributes.uv); return b; })() : r > 0 && Math.min(w, h, d) > r * 2.5 ? IL.geometry.roundedBlock(w, h, d, r) : boxUV(new T.BoxGeometry(w, h, d)));   // text labels keep 0..1 face UVs
      const m = mesh(g, H.mat(mat), o.cast !== false); m.position.set(x, y + h / 2, z); if (o.rotY) m.rotation.y = o.rotY; if (o.rotX) m.rotation.x = o.rotX; if (o.rotZ) m.rotation.z = o.rotZ;
      parent.add(m); return m;
    },
    boxMM(parent, x1, y1, z1, x2, y2, z2, mat, o = {}) { return H.box(parent, Math.abs(x2 - x1), Math.abs(y2 - y1), Math.abs(z2 - z1), mat, (x1 + x2) / 2, Math.min(y1, y2), (z1 + z2) / 2, o); },
    cyl(parent, r1, r2, h, mat, x = 0, y = 0, z = 0, seg = 16, o = {}) {
      const g = gcache(`c:${r1}:${r2}:${h}:${seg}:${o.open ? 1 : 0}`, () => OM.uv.cylindrical(new T.CylinderGeometry(r1, r2, h, seg, 1, !!o.open).translate(0, h / 2, 0), Math.max(r1, r2)));
      const m = mesh(g, H.mat(mat), o.cast !== false); m.position.set(x, y, z); if (o.rotX) m.rotation.x = o.rotX; if (o.rotZ) m.rotation.z = o.rotZ; if (o.rotY) m.rotation.y = o.rotY; parent.add(m); return m;
    },
    sphere(parent, r, mat, x = 0, y = 0, z = 0, o = {}) {
      const g = gcache(`s:${r}:${o.seg || 16}:${o.half ? 1 : 0}`, () => { const s = new T.SphereGeometry(r, o.seg || 16, Math.max(6, (o.seg || 16) >> 1), 0, Math.PI * 2, 0, o.half ? Math.PI / 2 : Math.PI); return OM.uv.cylindrical(s, r); });
      const m = mesh(g, H.mat(mat), o.cast !== false); m.position.set(x, y, z); if (o.scale) m.scale.set(...o.scale); parent.add(m); return m;
    },
    // tube through points [[x,y,z],...]; o.closed, o.seg, o.curve (smooth Catmull-Rom) else polyline
    tube(parent, pts, r, mat, o = {}) {
      const v = pts.map(p => new T.Vector3(p[0], p[1], p[2]));
      const curve = o.curve === false ? new T.CurvePath() : new T.CatmullRomCurve3(v, !!o.closed, 'centripetal', 0.3);
      if (o.curve === false) for (let i = 0; i < v.length - 1; i++) curve.add(new T.LineCurve3(v[i], v[i + 1]));
      const len = curve.getLength(), g = new T.TubeGeometry(curve, Math.max(4, Math.ceil(len / (o.step || 0.12))), r, o.seg || 8, !!o.closed);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * r * 6.283, uv.getX(i) * len); g.setAttribute('uv2', uv);
      const m = mesh(g, H.mat(mat), o.cast !== false); parent.add(m); return m;
    },
    // extruded slab from a plan outline [[x,z],...] between y0 and y0+h; holes: array of outlines
    slab(parent, outline, y0, h, mat, o = {}) {
      const shape = new T.Shape(outline.map(p => new T.Vector2(p[0], -p[1])));
      (o.holes || []).forEach(hl => shape.holes.push(new T.Path(hl.map(p => new T.Vector2(p[0], -p[1])))));
      const g = new T.ExtrudeGeometry(shape, { depth: h, bevelEnabled: !!o.bevel, bevelSize: o.bevel || 0, bevelThickness: o.bevel || 0, bevelSegments: 2, curveSegments: o.curveSegments || 24 });
      g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); fixExtrudeUV(g);
      const m = mesh(g, H.mat(mat), o.cast !== false); parent.add(m); return m;
    },
    // flat plane polygon at height y (top face only) — cheap ground surfaces
    flat(parent, outline, y, mat, o = {}) {
      const shape = new T.Shape(outline.map(p => new T.Vector2(p[0], -p[1])));
      (o.holes || []).forEach(hl => shape.holes.push(new T.Path(hl.map(p => new T.Vector2(p[0], -p[1])))));
      const g = new T.ShapeGeometry(shape, o.curveSegments || 24); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); OM.uv.planar(g, 'y');
      const m = mesh(g, H.mat(mat), false); parent.add(m); return m;
    },
    // ring band (coping / curb / basin wall) between outline offset by `inner` and `outer` (metres, + = outward)
    band(parent, outline, inner, outer, y0, h, mat, o = {}) {
      const out = offset(outline, outer), inn = offset(outline, inner);
      return H.slab(parent, out, y0, h, mat, Object.assign({}, o, { holes: [inn.slice().reverse()] }));
    },
    // basin: floor + inner walls for a water body; returns { waterY, depth }
    basin(parent, outline, depth, wallMat, floorMat, o = {}) {
      const t = o.wall || 0.25;
      H.band(parent, outline, 0, t, -depth - 0.2, depth + 0.2 + (o.top || 0), wallMat, { cast: false });
      H.slab(parent, outline, -depth - 0.2, 0.2, floorMat, { cast: false });
      return { depth };
    },
    steps(parent, x, z, width, count, rise, run, mat, rotY = 0, y0 = 0, o = {}) {
      const g = new T.Group(); g.position.set(x, y0, z); g.rotation.y = rotY; parent.add(g);
      for (let i = 0; i < count; i++) H.box(g, width, rise * (i + 1), run, mat, 0, o.down ? -rise * (i + 1) : 0, (o.down ? 1 : -1) * (i * run + run / 2), { r: o.r || 0 });
      return g;
    },
    // posts + rails along a polyline (railing / fence)
    railing(parent, pts, h, mat, o = {}) {
      const g = new T.Group(); parent.add(g); const sp = o.spacing || 1.5, pr = o.post || 0.035;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / sp));
        for (let k = (i === 0 ? 0 : 1); k <= n; k++) { const t = k / n; H.cyl(g, pr, pr, h, mat, a[0] + (b[0] - a[0]) * t, o.y || 0, a[1] + (b[1] - a[1]) * t, 8); }
      }
      for (const y of o.rails || [h]) H.tube(g, pts.map(p => [p[0], (o.y || 0) + y, p[1]]), o.rail || 0.022, mat, { curve: false, seg: 8 });
      return g;
    },
    // straight wall/panel between two plan points (centre-line), thickness t, height h
    wall(parent, a, b, t, h, mat, y0 = 0, o = {}) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const m = H.box(parent, L, h, t, mat, (a[0] + b[0]) / 2, y0, (a[1] + b[1]) / 2, o);
      m.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); return m;
    },
    lathe(parent, profile, mat, x = 0, y = 0, z = 0, seg = 24) {
      const g = new T.LatheGeometry(profile.map(p => new T.Vector2(p[0], p[1])), seg); g.setAttribute('uv2', g.attributes.uv);
      const m = mesh(g, H.mat(mat)); m.position.set(x, y, z); parent.add(m); return m;
    },
    instanced(parent, geo, mat, matrices, o = {}) {
      if (!geo.attributes.uv2 && geo.attributes.uv) geo.setAttribute('uv2', geo.attributes.uv);
      const im = new T.InstancedMesh(geo, H.mat(mat), matrices.length); matrices.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = o.cast !== false; im.receiveShadow = true; im.userData.noMerge = true; parent.add(im);
      // instance bounds for culling
      const b = new T.Box3(), v = new T.Vector3(); matrices.forEach(m => b.expandByPoint(v.setFromMatrixPosition(m)));
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      const s = new T.Sphere(); b.getBoundingSphere(s); s.radius += geo.boundingSphere.radius;
      const g2 = new T.BufferGeometry(); for (const k in geo.attributes) g2.setAttribute(k, geo.attributes[k]); g2.setIndex(geo.index); g2.boundingSphere = s; g2.computeBoundingSphere = () => {};
      im.geometry = g2; return im;
    },
    mat4: (x, y, z, rotY = 0, s = 1, rotX = 0, rotZ = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rotX, rotY, rotZ)), typeof s === 'number' ? new T.Vector3(s, s, s) : new T.Vector3(...s)),
    // canvas text sign texture
    textMaterial(text, o = {}) {
      const key = `txt:${text}:${o.color}:${o.bg}:${o.font}:${o.w}:${o.h}`;
      return gcache(key, () => {
        const W = o.w || 1024, Hh = o.h || 256, c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d');
        if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, W, Hh); } else g.clearRect(0, 0, W, Hh);
        g.fillStyle = o.color || '#c9a66b'; g.textAlign = 'center'; g.textBaseline = 'middle';
        const lines = String(text).split('\n'); let fs = Math.min(Hh / lines.length * 0.62, o.size || 999);
        g.font = `${o.weight || 600} ${fs}px ${o.font || 'Georgia, "Times New Roman", serif'}`;
        while (lines.some(l => g.measureText(l).width > W * 0.92) && fs > 10) { fs *= 0.92; g.font = `${o.weight || 600} ${fs}px ${o.font || 'Georgia, serif'}`; }
        if (o.letterSpacing) g.letterSpacing = o.letterSpacing;
        lines.forEach((l, i) => g.fillText(l, W / 2, Hh / 2 + (i - (lines.length - 1) / 2) * fs * 1.15));
        const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8;
        const m = new T.MeshStandardMaterial({ map: t, transparent: !o.bg, roughness: o.rough != null ? o.rough : 0.35, metalness: o.metal != null ? o.metal : 0.6, emissive: o.glow ? new T.Color(o.color || '#ffffff') : new T.Color(0), emissiveIntensity: o.glow ? 0.15 : 0, emissiveMap: o.glow ? t : null }); m.userData.isText = true;
        if (o.glow) { m.userData.lamp = true; m.userData.lampI = o.glow; }
        return m;
      });
    },
  };
  // Extrude UVs: top/bottom faces planar (metres), sides along perimeter × height.
  function fixExtrudeUV(g) {
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const ny = Math.abs(n.getY(i));
      if (ny > 0.5) uv.setXY(i, p.getX(i), -p.getZ(i));
      else { const nx = Math.abs(n.getX(i)); uv.setXY(i, nx > Math.abs(n.getZ(i)) ? p.getZ(i) : p.getX(i), p.getY(i)); }
    }
    uv.needsUpdate = true; g.setAttribute('uv2', uv);
  }
  // ---------------------------------------------------------------- 2D outline helpers (plan [x,z])
  const Shape2D = {
    rect: (L, W, cx = 0, cz = 0) => [[cx - L / 2, cz - W / 2], [cx + L / 2, cz - W / 2], [cx + L / 2, cz + W / 2], [cx - L / 2, cz + W / 2]],
    roundRect(L, W, r, seg = 6, cx = 0, cz = 0) {
      r = Math.min(r, L / 2 - 1e-3, W / 2 - 1e-3); if (r <= 0.001) return Shape2D.rect(L, W, cx, cz);
      const out = [], c = [[L / 2 - r, W / 2 - r, 0], [-L / 2 + r, W / 2 - r, 90], [-L / 2 + r, -W / 2 + r, 180], [L / 2 - r, -W / 2 + r, 270]];
      for (const [x, z, a0] of c) for (let i = 0; i <= seg; i++) { const a = (a0 + (i / seg) * 90) * DEG; out.push([cx + x + Math.cos(a) * r, cz + z + Math.sin(a) * r]); }
      return out.reverse();
    },
    ellipse(rx, rz, n = 48, cx = 0, cz = 0) { const o = []; for (let i = 0; i < n; i++) { const a = -(i / n) * Math.PI * 2; o.push([cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]); } return o; },
    // organic closed outline inside an ellipse rx×rz (deterministic by seed)
    blob(rx, rz, seed = 1, amp = 0.18, n = 64, cx = 0, cz = 0) {
      const r = IL.noise.rng(seed * 991 + 7), ph = [r() * 6.28, r() * 6.28, r() * 6.28], o = [];
      for (let i = 0; i < n; i++) { const a = -(i / n) * Math.PI * 2, k = 1 - amp + amp * (0.5 * Math.sin(a * 2 + ph[0]) + 0.3 * Math.sin(a * 3 + ph[1]) + 0.2 * Math.sin(a * 5 + ph[2]) + 0.5) * 0.9; o.push([cx + Math.cos(a) * rx * k, cz + Math.sin(a) * rz * k]); }
      return o;
    },
    // ribbon polygon along a polyline (walkways, streams)
    ribbon(pts, width, smooth = true) {
      const P = smooth && pts.length > 2 ? new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p[0], 0, p[1])), false, 'centripetal').getSpacedPoints(Math.max(8, pts.length * 10)).map(v => [v.x, v.z]) : pts;
      const L = [], R = [], w = typeof width === 'function' ? width : () => width;
      P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, hw = w(i / (P.length - 1)) / 2; L.push([p[0] + nx * hw, p[1] + nz * hw]); R.push([p[0] - nx * hw, p[1] - nz * hw]); });
      return { outline: L.concat(R.reverse()), center: P };
    },
    area(poly) { let a = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; },
    inside(pt, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; },
    // scatter n points inside poly with min spacing (deterministic)
    scatter(poly, n, minD, seed = 1, avoid = []) {
      const r = IL.noise.rng(seed * 131 + 5), xs = poly.map(p => p[0]), zs = poly.map(p => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), out = [];
      for (let t = 0; t < n * 40 && out.length < n; t++) {
        const p = [x0 + r() * (x1 - x0), z0 + r() * (z1 - z0)];
        if (!Shape2D.inside(p, poly)) continue; if (out.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < minD)) continue;
        if (avoid.some(a => a.r ? Math.hypot(a.x - p[0], a.z - p[1]) < a.r : Shape2D.inside(p, a))) continue; out.push(p);
      }
      return out;
    },
  };
  // miter offset of a closed outline (positive = outward for CCW-in-plan outlines)
  function offset(poly, d) {
    if (!d) return poly.slice(); const n = poly.length, s = Shape2D.area(poly) > 0 ? 1 : -1, out = [];
    for (let i = 0; i < n; i++) {
      const p = poly[(i - 1 + n) % n], c = poly[i], q = poly[(i + 1) % n];
      const e1 = norm2([c[0] - p[0], c[1] - p[1]]), e2 = norm2([q[0] - c[0], q[1] - c[1]]);
      const n1 = [e1[1] * s, -e1[0] * s], n2 = [e2[1] * s, -e2[0] * s], m = norm2([n1[0] + n2[0], n1[1] + n2[1]]);
      const k = Math.min(3, 1 / Math.max(0.2, m[0] * n1[0] + m[1] * n1[1]));
      out.push([c[0] + m[0] * d * k, c[1] + m[1] * d * k]);
    }
    return out;
  }
  function norm2(v) { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; }
  Shape2D.offset = (poly, d) => offset(poly, d);

  // ===================================================================== OPTIMISATION: merge static meshes by material
  function mergeStatic(root) {
    if (!T.BufferGeometryUtils) return { before: 0, after: 0 };
    root.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(root.matrixWorld).invert(), groups = new Map(), victims = [];
    root.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || o.userData.noMerge || !o.visible) return;
      for (let p = o.parent; p && p !== root; p = p.parent) if (p.userData.noMerge) return;
      if (Array.isArray(o.material) || o.material.isShaderMaterial) return;
      const key = o.material.uuid + (o.castShadow ? 'c' : 'n') + (o.material.vertexColors ? 'v' : '');
      if (!groups.has(key)) groups.set(key, { mat: o.material, cast: o.castShadow, list: [] });
      groups.get(key).list.push(o);
    });
    let before = 0, after = 0;
    for (const G of groups.values()) {
      before += G.list.length; if (G.list.length < 2) { after += G.list.length; continue; }
      const geos = G.list.map(o => {
        let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        g.applyMatrix4(tmpM.multiplyMatrices(inv, o.matrixWorld));
        if (!g.attributes.uv) g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        if (!g.attributes.uv2) g.setAttribute('uv2', g.attributes.uv);
        if (!G.mat.vertexColors && g.attributes.color) g.deleteAttribute('color');
        if (G.mat.vertexColors && !g.attributes.color) g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
        for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'uv2', 'color'].includes(k)) g.deleteAttribute(k);
        g.morphAttributes = {}; g.groups = [];
        return g;
      });
      const merged = T.BufferGeometryUtils.mergeBufferGeometries(geos, false);
      if (!merged) { after += G.list.length; continue; }
      merged.computeBoundingSphere();
      const m = mesh(merged, G.mat, G.cast); m.name = 'merged:' + (G.mat.name || ''); root.add(m); after++;
      G.list.forEach(o => victims.push(o));
    }
    victims.forEach(o => o.parent && o.parent.remove(o));
    // prune empty groups
    const prune = o => { o.children.slice().forEach(prune); if (o !== root && o.type === 'Group' && !o.children.length && !o.userData.keep) o.parent.remove(o); };
    prune(root);
    return { before, after };
  }

  // ===================================================================== COLLIDERS & LOD PROXY
  // collider (local): { type:'box', x, z, w, d, h, y?, rot? (rad) } | { type:'circle', x, z, r, h } | { type:'poly', pts, h, kind }
  // kind: 'solid' (default) | 'water' | 'low' (step-over ≤ 0.3 m, e.g. curbs) | 'walkable' (decks you can stand on)
  function collisionMesh(colliders) {
    const g = new T.Group(); g.name = 'collision'; g.visible = false; g.userData.noMerge = true; g.userData.collision = true;
    const mat = new T.MeshBasicMaterial({ color: 0xff3355, wireframe: true });
    for (const c of colliders) {
      let m;
      if (c.type === 'box') { m = new T.Mesh(new T.BoxGeometry(c.w, c.h, c.d), mat); m.position.set(c.x, (c.y || 0) + c.h / 2, c.z); m.rotation.y = c.rot || 0; }
      else if (c.type === 'circle') { m = new T.Mesh(new T.CylinderGeometry(c.r, c.r, c.h, 12), mat); m.position.set(c.x, (c.y || 0) + c.h / 2, c.z); }
      else if (c.type === 'poly') { const s = new T.Shape(c.pts.map(p => new T.Vector2(p[0], -p[1]))); const e = new T.ExtrudeGeometry(s, { depth: c.h || 0.1, bevelEnabled: false }); e.rotateX(-Math.PI / 2); m = new T.Mesh(e, mat); m.position.y = c.y || 0; }
      if (m) { m.userData.collider = c; g.add(m); }
    }
    return g;
  }
  // far-LOD proxy: keep only the big pieces of the real model (slabs, decks, water, roofs, courts, big frames) with
  // their own PBR materials, merged per material; water shaders become a flat tinted surface. Small parts are dropped.
  function bigProxy(detail, diag) {
    detail.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(detail.matrixWorld).invert(), g = new T.Group(); g.name = 'lod-proxy';
    const minR = Math.max(0.9, diag * 0.035), sc = new T.Vector3();
    detail.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || o.isPoints || !o.visible || !o.geometry) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      o.matrixWorld.decompose(new T.Vector3(), new T.Quaternion(), sc);
      if (o.geometry.boundingSphere.radius * Math.max(sc.x, sc.y, sc.z) < minR) return;
      let mat = o.material; if (Array.isArray(mat)) return;
      if (mat.isShaderMaterial) { if (!o.userData.water) return; mat = memoPlain(0x3f8fae); }
      const m = new T.Mesh(o.geometry, mat); m.matrixAutoUpdate = false; m.matrix.multiplyMatrices(inv, o.matrixWorld); m.matrix.decompose(m.position, m.quaternion, m.scale);
      m.castShadow = o.castShadow && !mat.isShaderMaterial; m.receiveShadow = true; g.add(m);
    });
    if (!g.children.length) return null;
    mergeStatic(g); g.children.forEach(c => { c.matrixAutoUpdate = true; }); g.userData.noMerge = true; return g;
  }
  function proxyFrom(meta, materials) {
    const g = new T.Group(); g.name = 'lod-proxy';
    const avg = mat => { const m = mat && mat.isMaterial ? mat : OM.get(mat); return memoProxyMat(m); };
    const ground = avg(materials.ground || materials.deck || materials.floor || materials.paving || 'paver.granite');
    const fp = meta.footprint; const s = new T.Shape(fp.map(p => new T.Vector2(p[0], -p[1]))); const sg = new T.ShapeGeometry(s); sg.rotateX(-Math.PI / 2); sg.translate(0, 0.03, 0);
    g.add(new T.Mesh(sg, ground));
    const solid = memoProxyMat(OM.get(materials.structure || materials.frame || materials.roof || 'render.white'));
    const water = memoPlain(0x3c8fb0);
    for (const c of meta.colliders) {
      if (c.kind === 'water') { const ws = new T.Shape(c.pts ? c.pts.map(p => new T.Vector2(p[0], -p[1])) : []); if (c.pts) { const wg = new T.ShapeGeometry(ws); wg.rotateX(-Math.PI / 2); wg.translate(0, Math.max((c.waterY || 0) + 0.04, 0.06), 0); g.add(new T.Mesh(wg, water)); } continue; }
      if (c.type === 'box' && c.h > 0.25) { const m = new T.Mesh(new T.BoxGeometry(c.w, c.h, c.d), solid); m.position.set(c.x, (c.y || 0) + c.h / 2, c.z); m.rotation.y = c.rot || 0; m.castShadow = true; g.add(m); }
    }
    g.userData.noMerge = true; return g;
  }
  const proxyMats = new Map();
  function memoProxyMat(m) {
    if (proxyMats.has(m.uuid)) return proxyMats.get(m.uuid);
    let c = m.color ? m.color.clone() : new T.Color(0x999999);
    if (m.map && m.map.image && m.map.image.getContext) { try { const ctx = m.map.image.getContext('2d'), d = ctx.getImageData(0, 0, m.map.image.width, m.map.image.height).data; let r = 0, gg = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 64) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; } c = new T.Color().setRGB(r / n / 255, gg / n / 255, b / n / 255).convertSRGBToLinear().multiply(m.color || new T.Color(1, 1, 1)); } catch (e) { /* ignore */ } }
    const pm = new T.MeshStandardMaterial({ color: c, roughness: 0.85 }); proxyMats.set(m.uuid, pm); return pm;
  }
  function memoPlain(hex) { if (!proxyMats.has(hex)) proxyMats.set(hex, new T.MeshStandardMaterial({ color: hex, roughness: 0.2, metalness: 0.1 })); return proxyMats.get(hex); }

  // ===================================================================== MODULE INSTANTIATION
  let engineRef = null;
  function resolveParams(def, opts) {
    const s = def.size, mn = def.min || {}, mx = def.max || {}, warn = [];
    const dim = (k, v, d) => { let x = v != null ? +v : d; if (mn[k] != null && x < mn[k]) { warn.push(`${k}=${x} < min ${mn[k]} → ${mn[k]}`); x = mn[k]; } if (mx[k] != null && x > mx[k]) { warn.push(`${k}=${x} > max ${mx[k]} → ${mx[k]}`); x = mx[k]; } return x; };
    const L = dim('L', opts.length, s.L), W = dim('W', opts.width, s.W), Hh = dim('H', opts.height, s.H);
    const p = {};
    for (const [k, sp] of Object.entries(def.params)) {
      let v = opts.params && opts.params[k] != null ? opts.params[k] : sp.default;
      if (sp.type === 'number' || sp.type === 'int') { v = +v; if (sp.min != null) v = Math.max(sp.min, v); if (sp.max != null) v = Math.min(sp.max, v); if (sp.type === 'int') v = Math.round(v); }
      if (sp.type === 'bool') v = !!v;
      if (sp.type === 'enum' && sp.options && !sp.options.includes(v)) { warn.push(`param ${k}='${v}' not in [${sp.options}]`); v = sp.default; }
      p[k] = v;
    }
    const mats = {}; const mo = opts.materials || {};
    for (const [slot, d] of Object.entries(def.materials)) mats[slot] = mo[slot] || d;
    for (const k of Object.keys(mo)) if (!(k in def.materials)) warn.push(`material slot '${k}' unknown`);
    return { L, W, H: Hh, p, mats, warn };
  }
  function create(id, opts = {}) {
    const def = defs.get(id); if (!def) throw new Error('Amenity not loaded/unknown: ' + id + ' (use TDOA.ensure or site.place)');
    const R = resolveParams(def, opts);
    const root = new T.Group(); root.name = id; root.userData.amenity = id;
    const detail = new T.Group(); detail.name = 'detail';
    const plants = new T.Group(); plants.name = 'plants'; plants.userData.noMerge = true;
    const fixtures = new T.Group(); fixtures.name = 'fixtures'; fixtures.userData.noMerge = true;
    const colliders = [], excavations = [], m = {}, uwCache = new Map();
    for (const [slot, spec] of Object.entries(R.mats)) m[slot] = OM.get(spec);
    const seed = opts.seed != null ? opts.seed : 1, rnd = IL.noise.rng(seed * 7 + id.length);
    const ctx = {
      id, L: R.L, W: R.W, H: R.H, p: R.p, m, mats: R.mats, seed, rnd, group: detail, helpers: H, S: Shape2D, engine: engineRef, quality: engineRef ? engineRef.quality : 'high',
      collider: c => { colliders.push(Object.assign({ kind: 'solid', h: 1 }, c)); return c; },
      plant: (species, x, z, o = {}) => { const k = VEG.marker(species, Object.assign({ seed: Math.floor(rnd() * 1000) }, o)); k.position.set(x, o.y || 0, z); plants.add(k); if (o.collide !== false) { const tr = VEG.trunkRadius(species, k.scale.x); if (tr > 0.12) colliders.push({ type: 'circle', x, z, r: tr, h: 2, kind: 'solid', plant: species }); } return k; },
      hedge: (L, W, Hh, x, z, rotY = 0, o = {}) => { const h = VEG.hedge(L, W, Hh, o); h.position.set(x, o.y || 0, z); h.rotation.y = rotY; h.userData.noMerge = true; detail.add(h); colliders.push({ type: 'box', x, z, w: L, d: W, h: Hh, rot: rotY, kind: 'solid' }); return h; },
      fixture: (x, y, z, o = {}) => { const f = new T.Object3D(); f.position.set(x, y, z); f.userData.fixture = Object.assign({ color: 0xffd6a0, intensity: 1, range: 8, height: y }, o); fixtures.add(f); return f; },
      water: (outline, preset, y = 0, o = {}) => {
        const shape = new T.Shape(outline.map(p => new T.Vector2(p[0], -p[1]))); const g = new T.ShapeGeometry(shape, 32); g.rotateX(-Math.PI / 2);
        const W8 = engineRef && engineRef.water; let w;
        if (W8) w = W8.surface(g, Object.assign({ preset }, o));
        else { const P = WaterEngine.PRESETS[preset] || WaterEngine.PRESETS.pool; w = mesh(g, new T.MeshPhysicalMaterial({ color: P.shallow, roughness: 0.05, metalness: 0, transmission: 0.6, transparent: true, opacity: 0.85 }), false); w.userData.water = true; }
        w.position.y = y; w.userData.noMerge = true; if (o.lit) w.userData.lit = true; detail.add(w);
        if (o.collide !== false) colliders.push({ type: 'poly', pts: outline, h: 0.1, kind: 'water', waterY: y });
        return w;
      },
      excavate: outline => { excavations.push(outline); return outline; },   // ground cut-out (pools, ponds sunk below grade)
      // underwater-patched material (absorption + caustics below o.waterY, module-local); cached per module
      underwater: (mat, o = {}) => {
        if (!engineRef || !engineRef.water) return OM.get(mat);
        const key = (typeof mat === 'string' ? mat : mat.uuid) + '|' + (o.waterY || 0) + '|' + (o.tint || '') + '|' + (o.clarity || '');
        if (!uwCache.has(key)) { const m2 = engineRef.water.underwater(OM.get(mat), o); m2.userData.uwLocal = o.waterY || 0; uwCache.set(key, m2); }
        return uwCache.get(key);
      },
      jets: (list, o) => { if (!engineRef || !engineRef.water) return null; const j = engineRef.water.jets(list, o); detail.add(j); return j; },
      sheet: (w, h, o) => { if (!engineRef || !engineRef.water) return null; const s = engineRef.water.sheet(w, h, o); detail.add(s); return s; },
      bubbles: (r, o) => { if (!engineRef || !engineRef.water) return null; const b = engineRef.water.bubbles(r, o); detail.add(b); return b; },
      F: global.TDOA_Furniture || null,                 // shared furniture builders (modules/furniture.js)
    };
    ctx.F = global.TDOA_Furniture;
    const footprint = def.build(ctx) || null;
    // footprint polygon (local plan [x,z]); modules may return a custom one
    const fp = (footprint && footprint.footprint) || Shape2D.rect(R.L, R.W);
    const farProxy = opts.lod === false ? null : bigProxy(detail, Math.hypot(R.L, R.W));   // simplified real geometry for far LOD
    const stats = opts.merge === false ? null : mergeStatic(detail);
    detail.updateMatrixWorld(true);
    const bbox = new T.Box3().setFromObject(detail); plants.children.forEach(k => { const hh = VEG.defaultHeight(k.userData.plant.species) * k.scale.x, cr = hh * 0.35; bbox.expandByPoint(new T.Vector3(k.position.x - cr, k.position.y + hh, k.position.z - cr)); bbox.expandByPoint(new T.Vector3(k.position.x + cr, k.position.y, k.position.z + cr)); });
    const meta = {
      id, name: def.name, category: def.category, size: { L: R.L, W: R.W, H: R.H }, params: R.p, materials: R.mats,
      origin: 'footprint centre at ground (0,0,0)', front: '+Z local (plan −y at rotation 0)',
      footprint: fp, bbox: { min: bbox.min.toArray().map(v => +v.toFixed(3)), max: bbox.max.toArray().map(v => +v.toFixed(3)) },
      colliders, excavations, warnings: R.warn, drawStats: stats, plants: plants.children.length, fixtures: fixtures.children.length,
    };
    const lod = new T.LOD(); lod.name = 'lod';
    lod.addLevel(detail, 0);
    if (opts.lod !== false) {
      const diag = Math.hypot(R.L, R.W), q = engineRef ? engineRef.quality : 'high', k = { high: 1, medium: 0.75, low: 0.55 }[q] || 1;
      lod.addLevel(farProxy || proxyFrom(meta, Object.assign({}, R.mats)), Math.max(110, diag * 5) * k);
    }
    root.add(lod, plants, fixtures);
    const col = collisionMesh(colliders); root.add(col);
    root.userData.meta = meta; root.userData.collisionMesh = col; root.userData.uwMats = [...uwCache.values()];
    return { object: root, meta };
  }

  // ===================================================================== SITE (placement by real coordinates)
  function createSite(engine, { origin = [0, 0], elevation = 0, name = 'site' } = {}) {
    const root = new T.Group(); root.name = name; if (engine && engine.scene) engine.scene.add(root);
    const items = new Map(); let uidN = 0, dirty = false, ox = origin[0], oy = origin[1];
    const toWorld = (x, y, z = 0) => new T.Vector3(x - ox, elevation + z, -(y - oy));
    const toPlan = v => ({ x: v.x + ox, y: -v.z + oy, z: v.y - elevation });
    function transformOf(def, o, size) {
      let x = +o.x || 0, y = +o.y || 0; const rot = (+o.rotation || 0) * DEG;
      if (o.anchor === 'corner') { const dx = size.L / 2, dy = size.W / 2; x += dx * Math.cos(rot) - dy * Math.sin(rot); y += dx * Math.sin(rot) + dy * Math.cos(rot); }   // (x,y) = plan corner at local (−L/2, +W/2)
      return { pos: toWorld(x, y, +o.z || 0), rot, cx: x, cy: y };
    }
    function placeSync(id, o = {}) {
      const res = create(id, o), def = defs.get(id), tr = transformOf(def, o, res.meta.size);
      res.object.position.copy(tr.pos); res.object.rotation.y = tr.rot; syncUW(res.object);
      const uid = o.uid || `${id.replace(/\./g, '-')}-${++uidN}`; res.object.userData.uid = uid; res.object.name = uid;
      if (items.has(uid)) remove(uid);
      root.add(res.object); const h = { uid, id, object: res.object, meta: res.meta, opts: JSON.parse(JSON.stringify(o)), center: [tr.cx, tr.cy] };
      items.set(uid, h); dirty = true;
      if (res.meta.warnings.length) console.warn(`[TDOA] ${uid}:`, res.meta.warnings.join('; '));
      return h;
    }
    async function place(id, o = {}) { await ensure(id); return placeSync(id, o); }
    function remove(uid) { const h = items.get(uid); if (!h) return false; if (engine && engine.water) engine.water.forget(h.object); root.remove(h.object); disposeTree(h.object); items.delete(uid); dirty = true; return true; }
    async function update(uid, patch) { const h = items.get(uid); if (!h) throw new Error('No item ' + uid); const o = Object.assign({}, h.opts, patch, { uid, params: Object.assign({}, h.opts.params, patch.params), materials: Object.assign({}, h.opts.materials, patch.materials) }); remove(uid); return place(h.id, o); }
    function move(uid, { x, y, z, rotation } = {}) { const h = items.get(uid); if (!h) return; Object.assign(h.opts, x != null ? { x } : {}, y != null ? { y } : {}, z != null ? { z } : {}, rotation != null ? { rotation } : {}); const tr = transformOf(defs.get(h.id), h.opts, h.meta.size); h.object.position.copy(tr.pos); h.object.rotation.y = tr.rot; syncUW(h.object); h.center = [tr.cx, tr.cy]; dirty = true; }
    function clear() { [...items.keys()].forEach(remove); }
    async function load(layout) {
      if (layout.origin) { ox = layout.origin[0]; oy = layout.origin[1]; }
      if (layout.elevation != null) elevation = layout.elevation;
      const list = layout.items || layout; await ensure([...new Set(list.map(i => i.id))]);
      const out = []; for (const it of list) out.push(placeSync(it.id, it)); return out;
    }
    function toJSON() { return { library: 'TrungDaoOutdoorAmenities3D', version: VERSION, origin: [ox, oy], elevation, items: [...items.values()].map(h => Object.assign({ uid: h.uid, id: h.id }, h.opts, { uid: h.uid, id: h.id })) }; }
    // plan-space helpers --------------------------------------------------
    const localToPlan = (h, p) => { const r = h.object.rotation.y, c = Math.cos(r), s = Math.sin(r); const wx = p[0] * c + p[1] * s, wz = -p[0] * s + p[1] * c; return [+(h.object.position.x + wx + ox).toFixed(3), +(-(h.object.position.z + wz) + oy).toFixed(3)]; };
    function footprints() { return [...items.values()].map(h => ({ uid: h.uid, id: h.id, polygon: h.meta.footprint.map(p => localToPlan(h, p)) })); }
    function colliders({ includeWater = true } = {}) {
      const out = [];
      for (const h of items.values()) for (const c of h.meta.colliders) {
        if (!includeWater && c.kind === 'water') continue;
        const r = h.object.rotation.y, base = { uid: h.uid, kind: c.kind, h: c.h, y: (c.y || 0) + h.object.position.y - elevation };
        if (c.type === 'poly') out.push(Object.assign(base, { type: 'poly', pts: c.pts.map(p => localToPlan(h, p)) }));
        else { const [x, y] = localToPlan(h, [c.x, c.z]); out.push(Object.assign(base, c.type === 'box' ? { type: 'box', x, y, w: c.w, d: c.d, rotation: +(((c.rot || 0) + r) / DEG).toFixed(2) } : { type: 'circle', x, y, r: c.r })); }
      }
      return out;
    }
    function excavations() { const out = []; for (const h of items.values()) for (const e of h.meta.excavations || []) out.push(e.map(p => localToPlan(h, p))); return out; }
    function overlaps(tol = 0.05) {
      const F = footprints(), res = [];
      for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) if (polyOverlap(F[i].polygon, F[j].polygon, tol)) res.push([F[i].uid, F[j].uid]);
      return res;
    }
    function focus(uid) {
      const h = items.get(uid); if (!h) return null; const b = new T.Box3().setFromObject(h.object.getObjectByName('detail') || h.object);
      const c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3()), r = Math.max(s.x, s.z, 6);
      const fwd = new T.Vector3(Math.sin(h.object.rotation.y), 0, Math.cos(h.object.rotation.y));
      return { flycam: { position: c.clone().addScaledVector(fwd, r * 0.9).add(new T.Vector3(r * 0.3, r * 0.65, 0)), target: c },
        eye: { position: c.clone().addScaledVector(fwd, s.z / 2 + 4).setY(elevation + 1.65), target: c.clone().setY(elevation + 1.2) } };
    }
    function bounds() { const b = new T.Box3(); for (const h of items.values()) b.union(new T.Box3(new T.Vector3(...h.meta.bbox.min), new T.Vector3(...h.meta.bbox.max)).applyMatrix4(h.object.matrixWorld)); return b; }
    function commit() { if (!dirty || !engine) return; dirty = false; engine._siteChanged(root); }
    const api = { root, items, place, placeSync, remove, update, move, clear, load, toJSON, footprints, colliders, excavations, overlaps, focus, bounds, toWorld, toPlan, commit,
      get: uid => items.get(uid), list: () => [...items.values()].map(h => ({ uid: h.uid, id: h.id, x: h.center[0], y: h.center[1], rotation: h.opts.rotation || 0, size: h.meta.size })),
      collisionGroup: () => { const g = new T.Group(); for (const h of items.values()) { const c = h.object.userData.collisionMesh; if (c) g.add(c.clone()); } return g; },
      get dirty() { return dirty; } };
    if (engine) engine._sites.push(api);
    return api;
  }
  // underwater shading works in world Y: keep each patched material's water level in step with the module's elevation
  function syncUW(root) { (root.userData.uwMats || []).forEach(m => { if (m.userData.uwUniforms) m.userData.uwUniforms.uWY.value = m.userData.uwLocal + root.position.y; }); }
  function polyOverlap(A, B, tol) {     // SAT for convex polygons (footprints are convex rects by default)
    for (const P of [A, B]) for (let i = 0; i < P.length; i++) {
      const p = P[i], q = P[(i + 1) % P.length], n = [q[1] - p[1], p[0] - q[0]], l = Math.hypot(n[0], n[1]) || 1; n[0] /= l; n[1] /= l;
      const pa = A.map(v => v[0] * n[0] + v[1] * n[1]), pb = B.map(v => v[0] * n[0] + v[1] * n[1]);
      if (Math.max(...pa) - tol <= Math.min(...pb) || Math.max(...pb) - tol <= Math.min(...pa)) return false;
    }
    return true;
  }
  function disposeTree(o) { o.traverse(c => { if (c.geometry && !c.geometry.userData.shared && c.name.startsWith('merged')) c.geometry.dispose(); }); }

  // ===================================================================== ENGINE
  function detectQuality() {
    const coarse = global.matchMedia && global.matchMedia('(pointer: coarse)').matches, small = Math.min(screen.width, screen.height) < 820;
    return coarse || small ? 'low' : (navigator.hardwareConcurrency || 4) <= 4 ? 'medium' : 'high';
  }
  function init({ renderer, scene, camera, quality = 'auto', time = 15.5, northDeg = 0 } = {}) {
    const q = quality === 'auto' ? detectQuality() : quality;
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, q === 'high' ? 2 : q === 'medium' ? 1.5 : 1.25));
    IL.setAnisotropy(renderer.capabilities.getMaxAnisotropy());
    const lighting = OutdoorLighting.create({ renderer, scene, quality: q, northDeg });
    const water = WaterEngine.create({ renderer, scene, lighting, quality: q });
    const forest = VEG.createForest({ scene, quality: q });
    const eng = {
      quality: q, renderer, scene, camera, lighting, water, forest, _sites: [], _grounds: [],
      createSite: o => createSite(eng, o),
      setTime(h) { lighting.setTime(h); water.setNightLights(lighting.nightFactor() > 0.5); },
      _siteChanged() {
        const all = new T.Group(); // forest + lights see every site
        eng._sites.forEach(s => all.children.push(s.root));
        scene.updateMatrixWorld(true);
        forest.sync({ updateMatrixWorld() {}, traverse: f => eng._sites.forEach(s => s.root.traverse(f)) });
        lighting.sync({ updateMatrixWorld() {}, traverse: f => eng._sites.forEach(s => s.root.traverse(f)) });
        water.setNightLights(lighting.nightFactor() > 0.5);
        const b = new T.Box3(); eng._sites.forEach(s => b.union(s.bounds())); if (!b.isEmpty()) lighting.fitShadows(b);
        all.children.length = 0;
        eng._grounds.forEach(g => g.rebuild());
      },
      // Ground plane with holes where modules dig below grade (pools, ponds). Rebuilt automatically on site changes.
      createGround({ size = 1000, material = 'grass.lawn', y = -0.01, center = [0, 0] } = {}) {
        const mesh0 = new T.Mesh(new T.BufferGeometry(), OM.get(material)); mesh0.receiveShadow = true; mesh0.name = 'ground'; scene.add(mesh0);
        const g = { mesh: mesh0, rebuild() {
          const sh = new T.Shape(Shape2D.rect(size, size, center[0], center[1]).map(p => new T.Vector2(p[0], p[1])));
          eng._sites.forEach(s => s.excavations().forEach(poly => { const w = poly.map(p => s.toWorld(p[0], p[1])); sh.holes.push(new T.Path(w.map(v => new T.Vector2(v.x, -v.z)))); }));
          const geo = new T.ShapeGeometry(sh, 16); geo.rotateX(-Math.PI / 2); geo.translate(0, y, 0); OM.uv.planar(geo, 'y');
          mesh0.geometry.dispose(); mesh0.geometry = geo;
        } };
        g.rebuild(); eng._grounds.push(g); return g;
      },
      update(dt, cam = camera) {
        eng._sites.forEach(s => s.commit());
        lighting.update(dt, cam); forest.update(dt, cam); water.update(dt, cam);
      },
    };
    lighting.setTime(time); engineRef = eng;
    return eng;
  }

  // ===================================================================== CAMERA RIG (flycam orbit + eye-level walk, desktop & touch)
  function createCameraRig(camera, dom, { target = new T.Vector3(), mode = 'fly', eyeHeight = 1.65, colliders = () => [] } = {}) {
    const st = { mode, target: target.clone(), yaw: 0.6, pitch: 0.55, dist: 60, keys: {}, look: null, pinch: null, eye: eyeHeight, speed: 2.2, joy: null, groundY: 0 };
    const sph = () => { const cp = Math.cos(st.pitch); return new T.Vector3(Math.sin(st.yaw) * cp, Math.sin(st.pitch), Math.cos(st.yaw) * cp); };
    function apply() {
      if (st.mode === 'fly') { camera.position.copy(st.target).addScaledVector(sph(), st.dist); camera.lookAt(st.target); }
      else { const d = new T.Vector3(-Math.sin(st.yaw) * Math.cos(st.pitch), Math.sin(st.pitch), -Math.cos(st.yaw) * Math.cos(st.pitch)); camera.lookAt(camera.position.clone().add(d)); }
    }
    const ptrs = new Map();
    dom.addEventListener('contextmenu', e => e.preventDefault());
    dom.addEventListener('pointerdown', e => { dom.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button }); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; st.pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
    dom.addEventListener('pointerup', e => { ptrs.delete(e.pointerId); st.pinch = null; });
    dom.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); st.pinch = null; });
    dom.addEventListener('pointermove', e => {
      const p = ptrs.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (st.pinch) { if (st.mode === 'fly') st.dist = clamp(st.dist * st.pinch / d, 3, 1500); else move(0, (d - st.pinch) * 0.03); } st.pinch = d; apply(); return; }
      if (st.mode === 'fly' && (p.b === 2 || e.shiftKey)) { const r = new T.Vector3(Math.cos(st.yaw), 0, -Math.sin(st.yaw)), f = new T.Vector3(Math.sin(st.yaw), 0, Math.cos(st.yaw)); st.target.addScaledVector(r, -dx * st.dist * 0.0015).addScaledVector(f, -dy * st.dist * 0.0015); }
      else { st.yaw -= dx * 0.005; st.pitch = clamp(st.pitch + (st.mode === 'fly' ? dy : -dy) * 0.004, st.mode === 'fly' ? 0.03 : -1.2, st.mode === 'fly' ? 1.5 : 1.2); }
      apply();
    });
    dom.addEventListener('wheel', e => { e.preventDefault(); if (st.mode === 'fly') st.dist = clamp(st.dist * Math.exp(e.deltaY * 0.001), 3, 1500); else move(0, -e.deltaY * 0.01); apply(); }, { passive: false });
    addEventListener('keydown', e => { st.keys[e.code] = true; }); addEventListener('keyup', e => { st.keys[e.code] = false; });
    function collide(p) {
      const list = colliders();
      for (const c of list) {
        if (c.kind === 'low' || c.kind === 'walkable') continue;
        if (c.type === 'circle') { const dx = p.x - c.wx, dz = p.z - c.wz, d = Math.hypot(dx, dz), r = c.r + 0.3; if (d < r && d > 1e-4) { p.x = c.wx + dx / d * r; p.z = c.wz + dz / d * r; } }
        else if (c.type === 'box') { const cs = Math.cos(c.wrot), sn = Math.sin(c.wrot), lx = (p.x - c.wx) * cs - (p.z - c.wz) * sn, lz = (p.x - c.wx) * sn + (p.z - c.wz) * cs, hx = c.w / 2 + 0.3, hz = c.d / 2 + 0.3; if (Math.abs(lx) < hx && Math.abs(lz) < hz) { let nx = lx, nz = lz; if (hx - Math.abs(lx) < hz - Math.abs(lz)) nx = Math.sign(lx) * hx; else nz = Math.sign(lz) * hz; p.x = c.wx + nx * cs + nz * sn; p.z = c.wz - nx * sn + nz * cs; } }
      }
    }
    function move(strafe, fwd) {
      if (st.mode !== 'walk') return;
      const f = new T.Vector3(-Math.sin(st.yaw), 0, -Math.cos(st.yaw)), r = new T.Vector3(-f.z, 0, f.x);
      const p = camera.position.clone().addScaledVector(f, fwd).addScaledVector(r, strafe); collide(p); p.y = st.groundY + st.eye; camera.position.copy(p);
    }
    function update(dt) {
      const k = st.keys, sp = st.speed * (k.ShiftLeft ? 2.2 : 1) * dt * (st.mode === 'fly' ? st.dist * 0.4 : 1);
      let f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), s = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
      if (st.joy) { f += st.joy.y; s += st.joy.x; }
      if (!f && !s) return;
      if (st.mode === 'walk') { move(s * sp, f * sp); apply(); }
      else { const fw = new T.Vector3(-Math.sin(st.yaw), 0, -Math.cos(st.yaw)), r = new T.Vector3(-fw.z, 0, fw.x); st.target.addScaledVector(fw, f * sp).addScaledVector(r, s * sp); apply(); }
    }
    const rig = {
      state: st, update, apply,
      setJoystick(x, y) { st.joy = x || y ? { x, y } : null; },
      fly(target, dist, yaw, pitch) { st.mode = 'fly'; if (target) st.target.copy(target); if (dist) st.dist = dist; if (yaw != null) st.yaw = yaw; if (pitch != null) st.pitch = pitch; apply(); },
      walk(pos, yaw = st.yaw, groundY = 0) { st.mode = 'walk'; st.groundY = groundY; camera.position.set(pos.x, groundY + st.eye, pos.z); st.yaw = yaw; st.pitch = -0.05; apply(); },
      lookFrom(pos, target) { st.mode = 'fly'; st.target.copy(target); const d = pos.clone().sub(target); st.dist = d.length(); st.pitch = Math.asin(clamp(d.y / st.dist, -1, 1)); st.yaw = Math.atan2(d.x, d.z); apply(); },
    };
    apply(); return rig;
  }
  // world-space collider list from sites for the walk rig
  function worldColliders(sites) {
    const out = [];
    for (const s of sites) for (const h of s.items.values()) {
      const o = h.object, r = o.rotation.y, c0 = Math.cos(r), s0 = Math.sin(r);
      for (const c of h.meta.colliders) {
        if (c.kind === 'water' && c.type === 'poly') { continue; }
        const wx = o.position.x + c.x * c0 + c.z * s0, wz = o.position.z - c.x * s0 + c.z * c0;
        out.push(Object.assign({}, c, { wx, wz, wrot: (c.rot || 0) + r }));
      }
    }
    return out;
  }

  global.TrungDaoOutdoorAmenities3D = global.TDOA = {
    version: VERSION, init, define, create, ensure, loadAll, createCameraRig, worldColliders, helpers: H, shapes: Shape2D, mergeStatic,
    get(id) { return defs.get(id); }, ids: () => [...defs.keys()],
    catalog() {                                   // machine-readable catalogue of every loaded module
      return [...defs.values()].map(d => ({
        id: d.id, name: d.name, en: d.en, category: d.category, desc: d.desc, tags: d.tags || [], file: MODULE_FILES[d.id.split('.')[0]],
        size: d.size, min: d.min || null, max: d.max || null, origin: 'footprint centre, ground level', front: '+Z local = plan −y at rotation 0', rotation: 'degrees CCW on plan',
        params: d.params, materials: d.materials,
      }));
    },
    materials: OM, vegetation: VEG, moduleFiles: MODULE_FILES,
  };
})(window);
