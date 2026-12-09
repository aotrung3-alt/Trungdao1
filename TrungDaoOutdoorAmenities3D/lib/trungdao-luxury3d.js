/*
 * TrungDaoLuxury3D — Modern Luxury building blocks for apartment tours (three.js r128).
 * Built on InteriorLib (interior-lib.js), which it re-exports as TrungDaoLuxury3D.core.
 *
 * Builders (all return { group, ...controls }; every size is in metres, local frame documented per builder):
 *   createLuxuryCurtain(opts)   createSheerCurtain(opts)   createCurvedCurtain(opts)
 *   createOLEDTV(opts)
 *   createDoorFrame(opts)  createDoorHandle(opts)  createSmartDoorLock(opts)
 *   createEntranceDoor(opts)  createBedroomDoor(opts)  createBathroomDoor(opts)
 * Shared materials: TrungDaoLuxury3D.materials.door() -> { WalnutDoorMaterial, WalnutFrameMaterial,
 *   BrushedChampagneMaterial, GraphiteMetalMaterial, SmartLockGlassMaterial, DoorSealMaterial,
 *   MoistureResistantDoorMaterial, BrushedSteelMaterial }, materials.curtain(), materials.tv().
 * Placement helper: place(object, { x, y, z, rotY }).
 * Geometry, materials and textures are cached and shared between all instances.
 */
(function (global) {
  'use strict';
  const T = THREE, IL = global.InteriorLib;
  if (!IL) throw new Error('TrungDaoLuxury3D requires interior-lib.js');
  const { pbrSet } = IL.textures, { fbm } = IL.noise, G = IL.geometry, M = IL.materials;
  const cache = new Map();
  const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lib = m => { m.userData.lib = true; m.userData.envI = m.envMapIntensity; return m; };
  const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
  const ctex = (c, { srgb = false, repeat = [1, 1] } = {}) => {
    const t = new T.CanvasTexture(c); if (srgb) t.encoding = T.sRGBEncoding;
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); t.anisotropy = 8; return t;
  };
  function place(o, { x = 0, y = 0, z = 0, rotY = 0 } = {}) { o.position.set(x, y, z); o.rotation.y = rotY; return o; }
  function mesh(geo, mat, cast = true) { const m = new T.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; return m; }

  // =====================================================================================================
  // MATERIALS
  // =====================================================================================================
  // Quarter-cut walnut veneer for doors: straight vertical grain, tile 0.6 m x 2.4 m (one tile per leaf height).
  function doorVeneerSet() {
    return pbrSet('door-walnut', 512, 1024, (u, v) => {
      const warp = fbm(91, u, v, 4, 1, 3), streak = fbm(92, u, v, 40, 3, 3), broad = fbm(93, u, v, 3, 2, 3);
      const line = Math.sin((u * 34 + warp * 3 + Math.sin(v * 6.283) * 0.2) * 6.283);
      const pores = smooth(0.68, 0.85, fbm(94, u, v, 160, 10, 2));
      const t = clamp(0.5 + line * 0.1 + (streak - 0.5) * 0.16 + (broad - 0.5) * 0.35 - pores * 0.08);
      const d = [50, 35, 27], l = [104, 74, 55];
      return [d[0] + (l[0] - d[0]) * t, d[1] + (l[1] - d[1]) * t, d[2] + (l[2] - d[2]) * t,
        0.6 - pores * 0.5 + line * 0.03, clamp(0.88 + pores * 0.12), 1 - pores * 0.2];
    }, { normalStrength: 0.5, repeat: [1 / 0.6, 1 / 2.4] });
  }
  function veneerMaterial(key, roughness, extra = {}) {
    return memo('veneer:' + key, () => lib(Object.assign(new T.MeshPhysicalMaterial(Object.assign({
      metalness: 0, roughness, clearcoat: 0.12, clearcoatRoughness: 0.45, envMapIntensity: 0.5,
    }, doorVeneerSet(), extra)), { name: key })));
  }
  const doorMaterials = () => memo('doorMaterials', () => ({
    WalnutDoorMaterial: veneerMaterial('WalnutDoorMaterial', 0.4),                  // entrance 0.35–0.45
    WalnutBedroomDoorMaterial: veneerMaterial('WalnutBedroomDoorMaterial', 0.45),   // bedroom 0.4–0.5
    WalnutFrameMaterial: veneerMaterial('WalnutFrameMaterial', 0.45),
    MoistureResistantDoorMaterial: veneerMaterial('MoistureResistantDoorMaterial', 0.5, { clearcoat: 0.3, clearcoatRoughness: 0.5 }),
    BrushedChampagneMaterial: M.metal('champagne'),                                 // metalness 1, roughness 0.28
    GraphiteMetalMaterial: M.metal('graphite'),                                     // metalness 1, roughness 0.32
    BrushedSteelMaterial: (() => { const m = M.metal('brushedSteel').clone(); m.roughness = 0.34; return lib(m); })(),
    SmartLockGlassMaterial: lib(new T.MeshPhysicalMaterial({ color: 0x07080a, metalness: 0, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 0.8 })),
    DoorSealMaterial: (() => {
      const set = pbrSet('rubber', 128, 128, (u, v) => { const n = fbm(55, u, v, 32, 32, 2); return [26, 26, 27, n, 0.9 + n * 0.05, 1]; }, { normalStrength: 0.4, repeat: [20, 20] });
      return lib(new T.MeshStandardMaterial(Object.assign({ metalness: 0, roughness: 1, envMapIntensity: 0.3 }, set)));
    })(),
    LockBodyMaterial: lib(new T.MeshPhysicalMaterial({ color: 0x1d1e21, metalness: 0, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.4, envMapIntensity: 0.5 })),   // graphite powder-coat
    MatteBlackMaterial: lib(new T.MeshStandardMaterial({ color: 0x111214, metalness: 0, roughness: 0.7, envMapIntensity: 0.4 })),
  }));

  // Curtain fabrics. Linen-poly blend: InteriorLib linen weave (8 cm tile, sheen, micro-normal, roughness 0.84–0.96).
  // Sheer voile: alpha-mapped open weave (1.6 cm tile) + slub streaks, no glass/transmission.
  const curtainMaterials = () => memo('curtainMaterials', () => {
    const drape = M.fabric('linen', 0x8f8170).clone(); drape.side = T.DoubleSide; lib(drape); drape.envMapIntensity = drape.userData.envI = 0.3;
    const hem = drape.clone(); hem.color = new T.Color(0xd6d0c8); lib(hem);
    const weave = canvas(128, 128, (g, w, h) => {
      g.fillStyle = 'rgb(70,70,70)'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < w; i += 4) { g.fillStyle = `rgb(${215 + (i * 37 % 30)},0,0)`; g.fillRect(i, 0, 2, h); }
      for (let j = 0; j < h; j += 4) { g.fillStyle = 'rgba(230,230,230,0.85)'; g.fillRect(0, j, w, 2); }
      for (let k = 0; k < 10; k++) { g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect((k * 53) % w, 0, 1 + (k % 3), h); }   // slubs
    });
    const img = weave.getContext('2d').getImageData(0, 0, 128, 128);
    for (let i = 0; i < img.data.length; i += 4) { const a = Math.max(img.data[i], img.data[i + 1]); img.data[i] = img.data[i + 1] = img.data[i + 2] = a; }
    weave.getContext('2d').putImageData(img, 0, 0);
    const alpha = ctex(weave, { repeat: [1 / 0.016, 1 / 0.016] });
    const nrm = IL.textures.normalFromCanvas(weave, 1.5, [1 / 0.016, 1 / 0.016]);
    const sheer = lib(new T.MeshPhysicalMaterial({
      color: 0xf2ede3, alphaMap: alpha, normalMap: nrm, transparent: true, opacity: 0.78, side: T.DoubleSide, depthWrite: false,
      metalness: 0, roughness: 0.93, sheen: new T.Color(0x8a857c), emissive: 0xfff4e2, emissiveIntensity: 0.1, envMapIntensity: 0.25,
    }));
    sheer.normalScale = new T.Vector2(0.4, 0.4); sheer.userData.backlight = 0.1;
    const track = M.metal('graphite'), slot = lib(new T.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.9 }));
    return { drape, hem, sheer, track, slot };
  });

  // =====================================================================================================
  // CURTAINS
  // =====================================================================================================
  // Polyline helper: arc-length sampling with tangent & left normal (normal = +Z for a path along +X).
  function pathSampler(points) {
    const P = points.map(p => new T.Vector2(p[0], p[1])), L = [0];
    for (let i = 1; i < P.length; i++) L.push(L[i - 1] + P[i].distanceTo(P[i - 1]));
    const total = L[L.length - 1];
    return {
      total,
      at(s) {
        s = clamp(s, 0, total); let i = 1; while (i < L.length - 1 && L[i] < s) i++;
        const a = P[i - 1], b = P[i], t = (s - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]);
        const tan = b.clone().sub(a).normalize();
        // smooth the tangent across vertices of curved paths
        if (P.length > 2) {
          const prev = i > 1 ? P[i - 1].clone().sub(P[i - 2]).normalize() : tan, next = i < P.length - 1 ? P[i + 1].clone().sub(P[i]).normalize() : tan;
          if (t < 0.5) tan.lerp(prev, 0.5 - t).normalize(); else tan.lerp(next, t - 0.5).normalize();
        }
        return { p: a.clone().lerp(b, t), tan, nrm: new T.Vector2(-tan.y, tan.x) };
      },
    };
  }
  /*
   * One gathered curtain panel hanging from a track path (local XZ plane, y up).
   * opts: path [[x,z],...] (track centre line), s0/s1 (arc-length range of the panel), top, bottom (y),
   *       offset (distance from the track toward +normal), pleat (m per fold), depth (fold amplitude), seed,
   *       material, hemMaterial, hem (bool), leadEdge (+1/-1 side that carries the side hem).
   */
  function curtainPanel(o) {
    const sp = pathSampler(o.path), span = Math.abs(o.s1 - o.s0), H = o.top - o.bottom;
    const nu = Math.max(24, Math.ceil(span / 0.011)), nv = 42, seed = o.seed || 1;
    const pleats = Math.max(2, span / (o.pleat || 0.11)), A0 = o.depth || 0.045;
    const geo = new T.PlaneGeometry(1, 1, nu, nv), pos = geo.attributes.position, uv = geo.attributes.uv;
    const rows = [];
    const noise = (u, k) => Math.sin(u * 7.3 + seed * 1.7 + k) * 0.6 + Math.sin(u * 17.1 + seed * 3.1 + k * 2) * 0.3 + Math.sin(u * 31.7 + seed) * 0.1;
    for (let j = 0; j <= nv; j++) {
      const v = j / nv, row = [];
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, idx = j * (nu + 1) + i;
        // fold phase: irregular pleat widths; amplitude varies per fold and flares toward the hem
        const ph = 6.283 * (u * pleats + 0.22 * noise(u, 0) + 0.05 * v * noise(u * 0.5, 4));
        const foldA = A0 * (0.72 + 0.28 * (0.5 + 0.5 * Math.sin(u * pleats * 0.73 + seed * 2.3))) * (0.82 + 0.38 * Math.pow(v, 1.3));
        const tape = v < 0.03 ? 0.92 : 1;
        let d = foldA * tape * (Math.sin(ph + 0.42 * Math.sin(ph)) + 0.1 * Math.sin(2 * ph + 1.3));
        d += 0.006 * Math.sin(u * 9 + v * 4 + seed) * v;                       // soft secondary ripples
        const drift = 0.012 * Math.sin(u * 3.1 + seed) * v * v;               // gentle lean of the lower cloth
        let y = o.top - v * H;
        if (j === nv) y = o.bottom + 0.004 * (1 + Math.sin(ph + 0.6));        // hem lifts slightly on the crests
        const s = o.s0 + (o.s1 - o.s0) * u, f = sp.at(s + drift);
        const x = f.p.x + f.nrm.x * (o.offset + d), z = f.p.y + f.nrm.y * (o.offset + d);
        pos.setXYZ(idx, x, y, z);
        uv.setXY(idx, u * span * 1.55, y);                                     // metres (≈1.55 fullness)
        row.push(new T.Vector3(x, y, z));
      }
      rows.push(row);
    }
    geo.computeVertexNormals(); G.ensureUV2(geo);
    const g = new T.Group(), cloth = mesh(geo, o.material, false); cloth.receiveShadow = false; g.add(cloth);
    if (o.hem !== false) {
      const hemMat = o.hemMaterial || o.material, bottom = rows[nv], k = Math.round(nv * (1 - 0.05 / H));
      const tube = (pts, r, mat, off = 0) => {
        const c = new T.CatmullRomCurve3(pts.filter((_, i) => i % 2 === 0).map(p => p.clone()));
        const m = new T.Mesh(new T.TubeGeometry(c, Math.max(8, pts.length), r, 5, false), mat);
        if (off) m.position.y = off; g.add(m); return m;
      };
      tube(bottom, o.hemRadius || 0.006, o.material);                          // weighted bottom hem (thickness)
      tube(rows[k], 0.0012, hemMat, 0);                                        // stitch line 5 cm above the hem
      const side = o.leadEdge === -1 ? 0 : nu;
      tube(rows.map(r => r[side]), 0.004, o.material);                         // side hem on the leading edge
    }
    return g;
  }
  // Track: recessed ceiling slot + graphite rail following the path.
  function curtainTrack(path, y, mats, off = 0) {
    const sp = pathSampler(path), pts = [];
    for (let i = 0; i <= 40; i++) { const f = sp.at(sp.total * i / 40); pts.push(new T.Vector3(f.p.x + f.nrm.x * off, y, f.p.y + f.nrm.y * off)); }
    const curve = new T.CatmullRomCurve3(pts), g = new T.Group();
    const rail = new T.Mesh(new T.TubeGeometry(curve, 80, 0.007, 6, false), mats.track); g.add(rail);
    const slot = new T.Mesh(new T.TubeGeometry(curve, 80, 0.014, 4, false), mats.slot); slot.position.y = 0.012; g.add(slot);
    return g;
  }
  /*
   * createCurvedCurtain — two-layer curtain set gathered at both ends of a (curved or straight) track.
   * opts: path [[x,z],...] local track centre line (curtains hang on the +normal side), top, bottom,
   *       drapeFraction / sheerFraction (share of the run covered on EACH side), drapeOffset, sheerOffset,
   *       seed, materials {drape, sheer, hem}. Local frame: y up, path in XZ.
   */
  function createCurvedCurtain(opts) {
    const mats = Object.assign({}, curtainMaterials(), opts.materials || {});
    const sp = pathSampler(opts.path), L = sp.total, g = new T.Group(), seed = opts.seed || 1;
    const layers = [
      { mat: mats.sheer, frac: opts.sheerFraction ?? 0.24, off: opts.sheerOffset ?? 0.055, pleat: 0.085, depth: 0.03, hemR: 0.0045 },
      { mat: mats.drape, frac: opts.drapeFraction ?? 0.14, off: opts.drapeOffset ?? 0.15, pleat: 0.12, depth: 0.05, hemR: 0.0065 },
    ];
    if (opts.layers === 'drape') layers.shift(); if (opts.layers === 'sheer') layers.pop();
    layers.forEach((ly, li) => {
      g.add(curtainTrack(opts.path, opts.top + 0.01, mats, ly.off));
      const span = L * ly.frac;
      for (const [k, s0, s1, lead] of [[0, 0, span, 1], [1, L - span, L, -1]]) {
        const panel = curtainPanel({ path: opts.path, s0, s1, top: opts.top, bottom: opts.bottom + 0.008, offset: ly.off,
          pleat: ly.pleat, depth: ly.depth, seed: seed * 13 + li * 5 + k * 7, material: ly.mat, hemMaterial: mats.hem, hemRadius: ly.hemR, leadEdge: lead });
        g.add(panel);
      }
    });
    g.userData.noContactShadow = true;
    return { group: g };
  }
  // Straight window: local +X along the window (0..width), curtains hang toward +Z.
  function createLuxuryCurtain(opts) {
    return createCurvedCurtain(Object.assign({}, opts, { path: [[0, 0], [opts.width, 0]] }));
  }
  function createSheerCurtain(opts) {
    return createCurvedCurtain(Object.assign({}, opts, { path: opts.path || [[0, 0], [opts.width, 0]], layers: 'sheer' }));
  }

  // =====================================================================================================
  // OLED TV — local frame: origin at screen centre, screen faces +Z, wall behind at z = -(wallGap + body).
  // =====================================================================================================
  const tvMaterials = () => memo('tvMaterials', () => {
    const glassMap = ctex(canvas(256, 144, (g, w, h) => {
      const r = g.createRadialGradient(w * 0.45, h * 0.4, 10, w / 2, h / 2, w * 0.7);
      r.addColorStop(0, '#0d1013'); r.addColorStop(1, '#050607'); g.fillStyle = r; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#020203'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);               // ink bezel
    }), { srgb: true });
    glassMap.wrapS = glassMap.wrapT = T.ClampToEdgeWrapping; glassMap.repeat.set(1, 1);
    const glass = lib(new T.MeshPhysicalMaterial({ map: glassMap, metalness: 0, roughness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.15, envMapIntensity: 0.22 }));
    const vent = canvas(256, 64, (g, w, h) => { g.fillStyle = '#888'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; for (let x = 6; x < w - 6; x += 7) g.fillRect(x, 10, 3, h - 20); });
    const back = M.lacquer(0x1c1d20);
    const ventMat = lib(new T.MeshStandardMaterial({ color: 0x1a1b1e, roughness: 0.6, map: ctex(vent), normalMap: IL.textures.normalFromCanvas(vent, 4) }));
    ventMat.map.encoding = T.sRGBEncoding;
    return { glass, back, ventMat, frame: M.metal('graphite'), mount: M.metal('blackAlu'),
      ledOff: lib(new T.MeshStandardMaterial({ color: 0x220806, emissive: 0xff3020, emissiveIntensity: 0.5 })),
      ledOn: lib(new T.MeshStandardMaterial({ color: 0x222222, emissive: 0xffffff, emissiveIntensity: 0.25 })) };
  });
  /*
   * opts: width, height (overall), wallGap (m), image (THREE.Texture shown when on), brightness (emissive 0..1), on (bool)
   * returns { group, setPower(on) }
   */
  function createOLEDTV(opts = {}) {
    const W = opts.width || 1.76, H = opts.height || 1.0, mats = tvMaterials(), g = new T.Group();
    const panelD = 0.0042, bulgeD = 0.024, gap = opts.wallGap ?? 0.04, bez = 0.003;
    // metal frame (thin slab with rounded edges) — the glass sits in it with a 2 mm rim
    const slab = mesh(G.roundedBlock(W, H, panelD, 0.0012, 1), mats.frame); slab.position.z = -panelD / 2; g.add(slab);
    const glassGeo = new T.PlaneGeometry(W - 2 * 0.002, H - 2 * 0.002);
    const glass = new T.Mesh(glassGeo, mats.glass); glass.position.z = 0.0004; g.add(glass);
    // lower electronics housing (thicker bottom), back cover, vents
    const bw = W * 0.64, bh = H * 0.44, by = -H / 2 + bh / 2 + 0.05;
    const bulge = mesh(G.roundedBlock(bw, bh, bulgeD, 0.008, 2), mats.back); bulge.position.set(0, by, -panelD - bulgeD / 2); g.add(bulge);
    const ventGeo = new T.PlaneGeometry(bw * 0.7, 0.05);
    for (const vy of [by + bh / 2 - 0.05, by - bh / 2 + 0.06]) { const v = new T.Mesh(ventGeo, mats.ventMat); v.rotation.y = Math.PI; v.position.set(0, vy, -panelD - bulgeD - 0.0005); g.add(v); }
    const backSkin = new T.Mesh(new T.PlaneGeometry(W - 0.01, H - 0.01), mats.back); backSkin.rotation.y = Math.PI; backSkin.position.z = -panelD - 0.0004; g.add(backSkin);
    // wall bracket: plate on the wall + two arms to the housing
    const wallZ = -panelD - bulgeD - gap;
    const plate = mesh(G.roundedBlock(0.42, 0.3, 0.008, 0.003), mats.mount); plate.position.set(0, by, wallZ + 0.004); g.add(plate);
    for (const ax of [-0.14, 0.14]) { const arm = mesh(G.roundedBlock(0.03, 0.34, gap, 0.004), mats.mount); arm.position.set(ax, by, -panelD - bulgeD - gap / 2); g.add(arm); }
    // status LED centred under the bottom edge
    const led = new T.Mesh(G.roundedBlock(0.012, 0.0022, 0.003, 0.0008), mats.ledOff); led.position.set(0, -H / 2 - 0.0011, -0.0022); g.add(led);
    // "on" material: image framed by the 3 mm ink bezel, controlled emissive (not toneMapped-free bloom)
    let onMat = null;
    if (opts.image) {
      const img = opts.image.image, c = canvas(1920, Math.round(1920 * (H - 0.004) / (W - 0.004)), (cg, w, h) => {
        cg.fillStyle = '#030304'; cg.fillRect(0, 0, w, h); const b = Math.round(w * bez / W);
        cg.drawImage(img, b, b, w - 2 * b, h - 2 * b);
      });
      const t = ctex(c, { srgb: true }); t.wrapS = t.wrapT = T.ClampToEdgeWrapping;
      onMat = lib(new T.MeshPhysicalMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: opts.brightness ?? 0.85,
        metalness: 0, roughness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.15, envMapIntensity: 0.15 }));
    }
    const api = {
      group: g, on: false,
      setPower(on) { api.on = !!on && !!onMat; glass.material = api.on ? onMat : mats.glass; led.material = api.on ? mats.ledOn : mats.ledOff; },
    };
    api.setPower(!!opts.on);
    g.userData.noContactShadow = true;
    return api;
  }

  // =====================================================================================================
  // DOORS — local frame of an opening: origin at floor level in the middle of the wall, X along the opening,
  // Y up, Z through the wall; the leaf swings toward +Z and is flush with the +Z face of the frame.
  // =====================================================================================================
  const D = { jambT: 0.028, gap: 0.003, floorGap: 0.008, casingW: 0.065, casingT: 0.012, stopW: 0.012, sealT: 0.004 };
  // Vertical block (grain along height). Horizontal members reuse it rotated so the grain runs along their length.
  function vblock(w, h, d, mat, r = 0.0025) { return mesh(G.roundedBlock(w, h, d, r), mat); }
  function hblock(len, h, d, mat, r = 0.0025) { const m = vblock(h, len, d, mat, r); m.rotation.z = Math.PI / 2; return m; }
  /*
   * createDoorFrame: jamb lining, casings (nẹp) on both faces, door stop and rubber seal.
   * opts: width, height (clear opening), wallThickness, leafThickness, materials {frame, seal}
   */
  function createDoorFrame(o) {
    const m = Object.assign({ frame: doorMaterials().WalnutFrameMaterial, seal: doorMaterials().DoorSealMaterial }, o.materials || {});
    const W = o.width, H = o.height, Tw = o.wallThickness, lt = o.leafThickness || 0.04, g = new T.Group();
    const add = (x, y, z, obj) => { obj.position.set(x, y, z); g.add(obj); return obj; };
    for (const s of [-1, 1]) add(s * (W / 2 - D.jambT / 2), H / 2, 0, vblock(D.jambT, H, Tw + 0.002, m.frame));        // side jambs
    add(0, H - D.jambT / 2, 0, hblock(W - 2 * D.jambT, D.jambT, Tw + 0.002, m.frame));                                  // head jamb
    for (const f of [-1, 1]) {                                                                                         // casings
      const z = f * (Tw / 2 + D.casingT / 2);
      for (const s of [-1, 1]) add(s * (W / 2 - D.jambT + D.casingW / 2), (H + D.casingW - D.jambT) / 2, z, vblock(D.casingW, H + D.casingW - D.jambT, D.casingT, m.frame, 0.003));
      add(0, H - D.jambT + D.casingW / 2, z, hblock(W - 2 * D.jambT + 2 * D.casingW, D.casingW, D.casingT, m.frame, 0.003));
    }
    // stop + seal on the non-swing side of the leaf
    const zStop = Tw / 2 - lt - D.stopW / 2, zSeal = Tw / 2 - lt - D.sealT / 2;
    const inner = W / 2 - D.jambT;
    for (const s of [-1, 1]) {
      add(s * (inner - 0.006), (H - D.jambT) / 2, zStop, vblock(0.012, H - D.jambT, D.stopW, m.frame, 0.002));
      add(s * (inner - 0.013), (H - D.jambT) / 2, zSeal, vblock(0.004, H - D.jambT - 0.01, D.sealT, m.seal, 0.0012));
    }
    add(0, H - D.jambT - 0.006, zStop, hblock(2 * inner, 0.012, D.stopW, m.frame, 0.002));
    add(0, H - D.jambT - 0.013, zSeal, hblock(2 * inner - 0.02, 0.004, D.sealT, m.seal, 0.0012));
    return { group: g, clearWidth: 2 * inner, clearHeight: H - D.jambT };
  }
  /*
   * createDoorHandle: rose (đế), spindle (trục) and a rounded lever, mounted on a face pointing +Z.
   * opts: material, length, dir (+1 lever points +X / -1 points -X), lock: 'key' | 'thumbturn' | 'indicator' | null
   */
  function createDoorHandle(o = {}) {
    const mat = o.material || doorMaterials().BrushedChampagneMaterial, dir = o.dir || 1, len = o.length || 0.13, g = new T.Group();
    const geo = memo('handleGeo', () => ({
      rose: new T.CylinderGeometry(0.026, 0.026, 0.008, 32), spindle: new T.CylinderGeometry(0.0085, 0.0085, 0.05, 16),
      lever: G.roundedBlock(len, 0.017, 0.021, 0.007, 2), tip: new T.SphereGeometry(0.0105, 16, 10),
      lockRose: new T.CylinderGeometry(0.02, 0.02, 0.007, 28), key: new T.BoxGeometry(0.004, 0.014, 0.002),
      turn: G.roundedBlock(0.034, 0.009, 0.012, 0.003), disc: new T.CylinderGeometry(0.008, 0.008, 0.002, 20, 1, false, 0, Math.PI),
    }));
    const rose = mesh(geo.rose, mat); rose.rotation.x = Math.PI / 2; rose.position.z = 0.004; g.add(rose);
    const sp = mesh(geo.spindle, mat); sp.rotation.x = Math.PI / 2; sp.position.z = 0.031; g.add(sp);
    const lever = mesh(geo.lever, mat); lever.position.set(dir * (len / 2 - 0.012), 0, 0.056); g.add(lever);
    const tip = mesh(geo.tip, mat); tip.scale.set(1, 0.8, 1); tip.position.set(dir * (len - 0.014), 0, 0.056); g.add(tip);
    if (o.lock) {
      const lr = mesh(geo.lockRose, mat); lr.rotation.x = Math.PI / 2; lr.position.set(0, -0.085, 0.0035); g.add(lr);
      if (o.lock === 'key') { const k = new T.Mesh(geo.key, doorMaterials().MatteBlackMaterial); k.position.set(0, -0.085, 0.0075); g.add(k); }
      if (o.lock === 'thumbturn') { const t = mesh(geo.turn, mat); t.position.set(0, -0.085, 0.013); g.add(t); }
      if (o.lock === 'indicator') {
        const red = lib(new T.MeshStandardMaterial({ color: 0x9a2a22, roughness: 0.5 })), white = lib(new T.MeshStandardMaterial({ color: 0xe9e6e0, roughness: 0.5 }));
        for (const [mm, rz] of [[red, 0], [white, Math.PI]]) { const d = new T.Mesh(geo.disc, mm); d.rotation.set(Math.PI / 2, 0, rz); d.position.set(0, -0.085, 0.0075); g.add(d); }
      }
    }
    return { group: g };
  }
  /*
   * createSmartDoorLock: push-pull smart lock pair. Exterior unit faces -Z (keypad, fingerprint, handle);
   * interior unit faces +Z (glass touch panel, thumb-turn, handle). Origin = handle spindle centre on the leaf,
   * leaf faces at z = ±leafThickness/2.
   */
  function keypadTexture() {
    return memo('keypadTex', () => {
      const c = canvas(128, 320, (g, w, h) => {
        g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#c9d6e4'; g.font = '22px Helvetica, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
        const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
        keys.forEach((k, i) => g.fillText(k, 24 + (i % 3) * 40, 52 + Math.floor(i / 3) * 52));
        g.strokeStyle = '#c9d6e4'; g.lineWidth = 2; g.strokeRect(54, 262, 20, 16); g.beginPath(); g.arc(64, 262, 7, Math.PI, 0); g.stroke();
      });
      const t = ctex(c, { srgb: true }); t.wrapS = t.wrapT = T.ClampToEdgeWrapping; return t;
    });
  }
  function createSmartDoorLock(o = {}) {
    const dm = doorMaterials(), lt = o.leafThickness || 0.06, body = o.bodyMaterial || dm.LockBodyMaterial;
    const handleMat = o.handleMaterial || dm.BrushedChampagneMaterial, g = new T.Group();
    const keyGlass = memo('keyGlass', () => lib(new T.MeshPhysicalMaterial({ color: 0x07080a, map: keypadTexture(), emissive: 0xffffff, emissiveMap: keypadTexture(), emissiveIntensity: 0.18,
      metalness: 0, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 0.8 })));
    const unit = (face) => {                              // face = +1 interior, -1 exterior
      const u = new T.Group(); u.position.z = face * lt / 2; if (face < 0) u.rotation.y = Math.PI; g.add(u);
      const h = face > 0 ? 0.34 : 0.38, bw = 0.072;
      const b = mesh(G.roundedBlock(bw, h, 0.022, 0.008, 2), body); b.position.set(0, -0.03, 0.011); u.add(b);
      const glass = mesh(G.roundedBlock(bw - 0.01, face > 0 ? 0.13 : 0.2, 0.003, 0.0015), face > 0 ? dm.SmartLockGlassMaterial : keyGlass);
      glass.position.set(0, face > 0 ? 0.07 : 0.05, 0.0235); u.add(glass);
      if (face < 0) {                                      // fingerprint sensor with champagne ring
        const ring = mesh(new T.TorusGeometry(0.0125, 0.0018, 8, 32), handleMat); ring.position.set(0, -0.085, 0.0235); u.add(ring);
        const pad = new T.Mesh(new T.CylinderGeometry(0.0115, 0.0115, 0.002, 32), dm.SmartLockGlassMaterial); pad.rotation.x = Math.PI / 2; pad.position.set(0, -0.085, 0.0228); u.add(pad);
        const keyCover = mesh(G.roundedBlock(0.022, 0.012, 0.003, 0.0012), handleMat); keyCover.position.set(0, -0.17, 0.023); u.add(keyCover);
      } else {                                             // thumb-turn + status dot
        const knob = mesh(new T.CylinderGeometry(0.016, 0.018, 0.016, 24), handleMat); knob.rotation.x = Math.PI / 2; knob.position.set(0, -0.15, 0.03); u.add(knob);
        const fin = mesh(G.roundedBlock(0.03, 0.008, 0.01, 0.003), handleMat); fin.position.set(0, -0.15, 0.04); u.add(fin);
        const dot = new T.Mesh(new T.SphereGeometry(0.002, 8, 6), lib(new T.MeshStandardMaterial({ color: 0x0a1a10, emissive: 0x3cff8a, emissiveIntensity: 0.4 }))); dot.position.set(0, 0.0, 0.0235); u.add(dot);
      }
      // pull handle: two standoffs + rounded grip bar
      for (const y of [-0.05, -0.0]) { const s = mesh(new T.CylinderGeometry(0.006, 0.006, 0.03, 12), handleMat); s.rotation.x = Math.PI / 2; s.position.set(bw / 2 + 0.012, y - 0.025, 0.035); u.add(s); }
      const grip = mesh(G.roundedBlock(0.016, 0.16, 0.016, 0.006), handleMat); grip.position.set(bw / 2 + 0.012, -0.05, 0.052); u.add(grip);
      return u;
    };
    unit(1); unit(-1);
    return { group: g };
  }
  // Hinge knuckles (barrel + leaves) on the frame at the hinge edge.
  function hinges(g, x, zFace, heights, mat) {
    const geo = memo('hingeGeo', () => ({ barrel: new T.CylinderGeometry(0.0065, 0.0065, 0.1, 16), cap: new T.SphereGeometry(0.0065, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2) }));
    for (const y of heights) {
      const b = mesh(geo.barrel, mat); b.position.set(x, y, zFace + 0.004); g.add(b);
      const c = mesh(geo.cap, mat); c.position.set(x, y + 0.05, zFace + 0.004); g.add(c);
    }
  }
  /*
   * Generic hinged door (used by bedroom / bathroom). opts:
   *   width, height (opening), wallThickness, hingeSide (+1 hinge at +X, -1 at -X),
   *   leafMaterial, handleMaterial, lock ('key'|'privacy'), privacySide (+1 thumb-turn on the +Z face, -1 on -Z)
   * returns { group, setOpen(t 0..1), leafPivot }
   */
  function hingedDoor(o) {
    const dm = doorMaterials(), lt = o.leafThickness || 0.04, Tw = o.wallThickness, hs = o.hingeSide || -1;
    const frame = createDoorFrame({ width: o.width, height: o.height, wallThickness: Tw, leafThickness: lt, materials: o.frameMaterials });
    const g = frame.group, lw = frame.clearWidth - 2 * D.gap, lh = frame.clearHeight - D.gap - D.floorGap;
    const pivot = new T.Group(); pivot.position.set(hs * (frame.clearWidth / 2 - D.gap), D.floorGap, Tw / 2); g.add(pivot);
    const leaf = mesh(G.roundedBlock(lw, lh, lt, 0.003, 2), o.leafMaterial); leaf.position.set(-hs * lw / 2, lh / 2, -lt / 2); pivot.add(leaf);
    // latch face plate on the leaf edge + strike plate on the jamb
    const hm = o.handleMaterial || dm.BrushedSteelMaterial, hy = 1.02;
    const latch = mesh(G.roundedBlock(0.002, 0.2, 0.022, 0.0008), hm); latch.position.set(-hs * (lw + 0.001), hy - D.floorGap - 0.04, -lt / 2); pivot.add(latch);
    const strike = mesh(G.roundedBlock(0.002, 0.22, 0.026, 0.0008), hm); strike.position.set(-hs * (frame.clearWidth / 2 - 0.0005), hy - 0.04, Tw / 2 - lt / 2); g.add(strike);
    // handles on both faces; lever points toward the hinge
    for (const face of [1, -1]) {
      let lock = null;
      if (o.lock === 'key') lock = 'key';
      if (o.lock === 'privacy') lock = face === (o.privacySide || 1) ? 'thumbturn' : 'indicator';
      const h = createDoorHandle({ material: hm, dir: face > 0 ? hs : -hs, lock }).group;
      h.position.set(-hs * (lw - 0.065), hy - D.floorGap, face > 0 ? 0 : -lt); if (face < 0) h.rotation.y = Math.PI;
      pivot.add(h);
    }
    hinges(g, hs * (frame.clearWidth / 2 - D.gap + 0.002), Tw / 2, [0.22, lh / 2 + 0.05, lh - 0.2], o.hingeMaterial || hm);
    const api = { group: g, leafPivot: pivot, setOpen(t) { pivot.rotation.y = hs * (Math.PI / 2) * clamp(t); } };
    return api;
  }
  function createBedroomDoor(o) {
    const dm = doorMaterials();
    return hingedDoor(Object.assign({ leafMaterial: dm.WalnutBedroomDoorMaterial, handleMaterial: dm.BrushedChampagneMaterial, lock: 'key' }, o));
  }
  function createBathroomDoor(o) {
    const dm = doorMaterials();
    return hingedDoor(Object.assign({ leafMaterial: dm.MoistureResistantDoorMaterial, handleMaterial: dm.BrushedSteelMaterial, lock: 'privacy' }, o));
  }
  /*
   * createEntranceDoor: solid 70 mm walnut leaf (closed), deep frame, seal, concealed-hinge knuckles, smart lock.
   * opts: width, height (opening incl. jambs), wallThickness, hingeSide, lockOffset (from latch edge)
   */
  function createEntranceDoor(o) {
    const dm = doorMaterials(), lt = 0.07, Tw = o.wallThickness, hs = o.hingeSide || -1;
    const frame = createDoorFrame({ width: o.width, height: o.height, wallThickness: Tw, leafThickness: lt, materials: { frame: dm.WalnutFrameMaterial } });
    const g = frame.group, lw = frame.clearWidth - 2 * D.gap, lh = frame.clearHeight - D.gap - D.floorGap;
    const leafG = new T.Group(); leafG.position.set(0, D.floorGap, Tw / 2 - lt / 2); g.add(leafG);
    const leaf = mesh(G.roundedBlock(lw, lh, lt, 0.004, 2), dm.WalnutDoorMaterial); leaf.position.y = lh / 2; leafG.add(leaf);
    // champagne inlay lines (both faces) toward the lock edge
    const inlayGeo = G.roundedBlock(0.006, lh - 0.36, 0.002, 0.0008);
    for (const face of [1, -1]) for (const dx of [0.17, 0.21]) {
      const i = mesh(inlayGeo, dm.BrushedChampagneMaterial); i.position.set(-hs * (lw / 2 - dx), lh / 2, face * (lt / 2 + 0.0006)); leafG.add(i);
    }
    // threshold seal strip
    const sill = mesh(G.roundedBlock(lw, 0.006, 0.02, 0.002), dm.DoorSealMaterial); sill.position.set(0, 0.003, 0); leafG.add(sill);
    const lock = createSmartDoorLock({ leafThickness: lt }).group; lock.position.set(-hs * (lw / 2 - (o.lockOffset || 0.075)), 1.08 - D.floorGap, 0); leafG.add(lock);
    hinges(g, hs * (frame.clearWidth / 2 - D.gap + 0.002), Tw / 2, [0.25, lh * 0.38, lh * 0.66, lh - 0.22], dm.GraphiteMetalMaterial);
    return { group: g };
  }

  // Daylight hook: sheer curtains glow softly only when daylight is behind them.
  function setDaylight(level) {
    const s = curtainMaterials().sheer; s.emissiveIntensity = s.userData.backlight * clamp(level);
  }

  global.TrungDaoLuxury3D = {
    version: '1.0.0', core: IL, place,
    materials: { door: doorMaterials, curtain: curtainMaterials, tv: tvMaterials },
    createLuxuryCurtain, createSheerCurtain, createCurvedCurtain, createOLEDTV,
    createDoorFrame, createDoorHandle, createSmartDoorLock, createEntranceDoor, createBedroomDoor, createBathroomDoor,
    setDaylight,
  };
})(window);
