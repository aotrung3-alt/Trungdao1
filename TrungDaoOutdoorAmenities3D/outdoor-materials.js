/*
 * outdoor-materials.js — PBR material library for outdoor amenities (three.js r128).
 * Extends InteriorLib (interior-lib.js): reuses its noise, pbrSet texture baker, metal / glass / fabric /
 * marble / wood presets and adds the outdoor families below. Everything is procedural, tileable, cached
 * (one texture set + one material per key, shared by every instance) and generated lazily on first use.
 *
 * UV convention: UVs are in METRES (use OutdoorMaterials.uv.* or InteriorLib.geometry.worldUV), so each
 * material's `repeat` is 1 / tile size in metres. aoMap needs uv2 (helpers add it).
 *
 *   OutdoorMaterials.get(spec)      spec = 'family.variant' | '#rrggbb' | { type:'family.variant', color, ... } | THREE.Material
 *   OutdoorMaterials.list()         all keys with a short description (for catalog / ChatGPT)
 *   OutdoorMaterials.uv.planar(geo, axis='y', scale=1)   metre UVs by projection
 *   OutdoorMaterials.uv.box(geo)    InteriorLib.worldUV
 *   OutdoorMaterials.textures()     every baked canvas (for export)
 */
(function (global) {
  'use strict';
  const T = THREE, IL = global.InteriorLib;
  if (!IL) throw new Error('outdoor-materials.js requires interior-lib.js');
  const { pbrSet } = IL.textures, { fbm, rng } = IL.noise;
  const cache = new Map();
  const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
  const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
  const rgb = h => { if (typeof h === 'string') h = parseInt(h.replace('#', ''), 16); return [(h >> 16) & 255, (h >> 8) & 255, h & 255]; };
  const hash = (a, b = 0, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const baked = [];                                                     // {key, set} for export
  function bake(key, W, H, fn, opts) { const s = pbrSet(key, W, H, fn, opts); if (!baked.find(b => b.key === key)) baked.push({ key, set: s }); return s; }

  // Tileable Worley noise: N×N jittered cells; returns [d1, d2, cellId].
  function worley(seed, u, v, N, jitter = 0.85) {
    const x = u * N, y = v * N, xi = Math.floor(x), yi = Math.floor(y);
    let d1 = 9, d2 = 9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = xi + i, cy = yi + j, wx = ((cx % N) + N) % N, wy = ((cy % N) + N) % N;
      const px = cx + 0.5 + (hash(wx, wy, seed) - 0.5) * jitter, py = cy + 0.5 + (hash(wy, wx, seed + 7) - 0.5) * jitter;
      const d = Math.hypot(px - x, py - y);
      if (d < d1) { d2 = d1; d1 = d; id = wy * N + wx; } else if (d < d2) d2 = d;
    }
    return [d1, d2, id];
  }

  function std(params, set, envI = 0.6, physical = false) {
    const m = physical ? new T.MeshPhysicalMaterial(Object.assign({}, set || {}, params)) : new T.MeshStandardMaterial(Object.assign({}, set || {}, params));
    if (set && set.aoMap) m.aoMapIntensity = params.aoMapIntensity != null ? params.aoMapIntensity : 1;
    if (params.color != null) m.color.convertSRGBToLinear();          // hex colours are authored in sRGB
    m.envMapIntensity = envI; m.userData.envI = envI; m.userData.lib = true; m.userData.outdoor = true;
    return m;
  }
  const named = (m, key, desc) => { m.name = key; m.userData.key = key; m.userData.desc = desc; return m; };

  // ------------------------------------------------------------------ STONE PAVERS (running bond)
  const PAVER = {
    granite:    { a: [150, 148, 143], b: [104, 103, 100], speck: 0.55, rough: 0.78, desc: 'Đá granite xám băm nhám 600×300' },
    sandstone:  { a: [205, 186, 155], b: [168, 146, 112], speck: 0.15, rough: 0.82, desc: 'Đá sa thạch vàng kem 600×300' },
    basalt:     { a: [78, 79, 80], b: [52, 53, 55], speck: 0.25, rough: 0.74, desc: 'Đá bazan đen khò lửa 600×300' },
    travertine: { a: [226, 214, 192], b: [196, 180, 152], speck: 0.05, rough: 0.6, desc: 'Đá travertine kem (sàn hồ bơi)' },
    bluestone:  { a: [112, 120, 128], b: [86, 94, 102], speck: 0.3, rough: 0.76, desc: 'Đá xanh Thanh Hóa' },
  };
  function paver(kind = 'granite', { w = 0.6, h = 0.3, joint = 0.006 } = {}) {
    const P = PAVER[kind] || PAVER.granite, cols = Math.round(1.2 / w), rows = Math.round(1.2 / h);
    return memo(`paver:${kind}:${w}:${h}`, () => {
      const set = bake(`paver-${kind}-${w}x${h}`, 512, 512, (u, v) => {
        const r = Math.floor(v * rows), off = (r % 2) * 0.5, cu = u * cols + off, c = Math.floor(cu);
        const fu = cu - c, fv = v * rows - r, jx = joint / w, jy = joint / h;
        const edge = Math.min(fu / jx, (1 - fu) / jx, fv / jy, (1 - fv) / jy);
        const inJ = edge < 1, k = hash(((c % cols) + cols) % cols, r, 3);
        const n = fbm(31, u, v, 24, 24, 3), sp = fbm(32, u, v, 160, 160, 2), cl = fbm(33 + (k * 9 | 0), u, v, 6, 6, 3);
        const t = clamp(0.35 + (k - 0.5) * 0.5 + (cl - 0.5) * 0.6), spk = smooth(0.62, 0.8, sp) * P.speck;
        let c3 = [0, 1, 2].map(i => mix(P.b[i], P.a[i], t) * (1 - spk * 0.45) + (n - 0.5) * 18);
        const bev = smooth(0, 3, edge);
        if (inJ) c3 = c3.map(x => x * 0.42);
        return [c3[0], c3[1], c3[2], inJ ? 0 : 0.45 + bev * 0.4 + n * 0.12 + sp * 0.04, inJ ? 0.95 : clamp(P.rough + (n - 0.5) * 0.15), inJ ? 0.55 : 0.85 + bev * 0.15];
      }, { normalStrength: 3, repeat: [1 / 1.2, 1 / 1.2] });
      return named(std({ roughness: 1, metalness: 0 }, set, 0.5), `paver.${kind}`, P.desc);
    });
  }

  // ------------------------------------------------------------------ BRICK HERRINGBONE
  function herringbone(kind = 'terracotta') {
    const C = { terracotta: [[168, 92, 62], [128, 66, 44]], charcoal: [[84, 82, 80], [58, 56, 55]], sand: [[196, 170, 132], [160, 134, 100]] }[kind] || [[168, 92, 62], [128, 66, 44]];
    return memo(`herring:${kind}`, () => named(std({ roughness: 1 }, bake(`herringbone-${kind}`, 512, 512, (u, v) => {
      const S = 16, x = u * S, y = v * S, i = Math.floor(x), j = Math.floor(y), m = (((i - j) % 4) + 4) % 4;
      let bx = i, by = j, bw = 1, bh = 1;
      if (m === 0) bw = 2; else if (m === 1) { bx = i - 1; bw = 2; } else if (m === 3) bh = 2; else { by = j - 1; bh = 2; }
      const fa = (x - bx) / bw, fb = (y - by) / bh, d = bx * 31 + by, b0 = m < 2 ? 0 : 1;
      const joint = Math.min(fa, 1 - fa) * bw < 0.06 || Math.min(fb, 1 - fb) * bh < 0.06;
      const id = hash(d, b0, 5);
      const n = fbm(41, u, v, 40, 40, 3), t = clamp(id * 0.8 + (n - 0.5) * 0.4);
      const c = [0, 1, 2].map(i => joint ? 150 * 0.7 : mix(C[1][i], C[0][i], t));
      return [c[0], c[1], c[2], joint ? 0 : 0.6 + n * 0.2, joint ? 0.95 : 0.8, joint ? 0.6 : 1];
    }, { normalStrength: 2.5, repeat: [1 / 1.6, 1 / 1.6] }), 0.4), `brick.${kind}`, 'Gạch nung lát xương cá'));
  }

  // ------------------------------------------------------------------ NATURAL STONE (crazy paving / stepping)
  function crazyStone(kind = 'slate') {
    const C = { slate: [[110, 112, 108], [72, 74, 72]], quartzite: [[214, 200, 176], [170, 152, 126]] }[kind] || [[110, 112, 108], [72, 74, 72]];
    return memo(`crazy:${kind}`, () => named(std({ roughness: 1 }, bake(`crazy-${kind}`, 512, 512, (u, v) => {
      const [d1, d2, id] = worley(51, u, v, 5), e = d2 - d1, joint = e < 0.06;
      const n = fbm(52, u, v, 20, 20, 4), k = hash(id, 1, 51);
      const c = [0, 1, 2].map(i => joint ? 120 : mix(C[1][i], C[0][i], clamp(k * 0.7 + n * 0.5 - 0.1)));
      return [c[0], c[1], c[2], joint ? 0 : smooth(0.06, 0.2, e) * 0.6 + n * 0.3, joint ? 0.95 : 0.7 + n * 0.15, joint ? 0.5 : 1];
    }, { normalStrength: 3, repeat: [1 / 2.4, 1 / 2.4] }), 0.45), `stone.${kind}`, 'Đá tự nhiên ghép rối'));
  }

  // ------------------------------------------------------------------ CONCRETE
  function concrete(kind = 'smooth') {
    return memo(`concrete:${kind}`, () => {
      const base = { smooth: [178, 176, 170], exposed: [168, 160, 148], board: [160, 158, 152], dark: [96, 96, 94] }[kind] || [178, 176, 170];
      const set = bake(`concrete-${kind}`, 512, 512, (u, v) => {
        const n = fbm(61, u, v, 8, 8, 5), f = fbm(62, u, v, 64, 64, 2);
        let h = n * 0.3 + f * 0.1, r = 0.85 + (n - 0.5) * 0.2, c = base.map(x => x * (0.9 + n * 0.2));
        if (kind === 'exposed') {                        // washed aggregate: pebbles poking out
          const [d1, , id] = worley(63, u, v, 60, 1), peb = 1 - smooth(0.25, 0.42, d1), k = hash(id, 2, 63);
          c = c.map((x, i) => mix(x, [[200, 190, 172], [120, 108, 96], [230, 226, 218]][(k * 3) | 0][i], peb)); h += peb * 0.5; r -= peb * 0.15;
        }
        if (kind === 'board') { const b = (v * 8) % 1, g = fbm(64, u, v, 3, 60, 3); h += g * 0.2 - (b < 0.02 ? 0.3 : 0); c = c.map(x => x * (0.93 + g * 0.12 - (b < 0.02 ? 0.1 : 0))); }
        if (kind === 'smooth') { const p = smooth(0.7, 0.75, fbm(65, u, v, 90, 90, 1)); h -= p * 0.2; c = c.map(x => x * (1 - p * 0.15)); }
        return [c[0], c[1], c[2], h, clamp(r), 1 - (kind === 'board' && (v * 8) % 1 < 0.02 ? 0.3 : 0)];
      }, { normalStrength: kind === 'exposed' ? 3 : 1.4, repeat: [1 / 2, 1 / 2] });
      return named(std({ roughness: 1 }, set, 0.4), `concrete.${kind}`, { smooth: 'Bê tông mài mịn', exposed: 'Bê tông rửa sỏi', board: 'Bê tông vân ván khuôn', dark: 'Bê tông xám đậm' }[kind]);
    });
  }

  // ------------------------------------------------------------------ TIMBER (deck boards & furniture slats)
  const TIMBER = {
    ipe:   { d: [92, 58, 38], l: [146, 98, 64], desc: 'Gỗ Ipe tự nhiên (sàn deck)' },
    teak:  { d: [128, 88, 52], l: [184, 138, 90], desc: 'Gỗ teak ngoài trời' },
    wpc:   { d: [96, 80, 66], l: [128, 108, 90], desc: 'Gỗ nhựa composite WPC' },
    cedar: { d: [140, 92, 60], l: [196, 142, 98], desc: 'Gỗ tuyết tùng (pergola)' },
    grey:  { d: [112, 106, 98], l: [158, 152, 142], desc: 'Gỗ phong hóa xám bạc' },
  };
  function deck(kind = 'ipe', boardW = 0.14) {
    const P = TIMBER[kind] || TIMBER.ipe, N = Math.round(1.12 / boardW);
    return memo(`deck:${kind}:${boardW}`, () => named(std({ roughness: 1 }, bake(`deck-${kind}`, 512, 512, (u, v) => {
      const b = u * N, bi = Math.floor(b), fb = b - bi, seg = Math.floor(v * 2 + hash(bi, 0, 71) * 2), gap = fb < 0.05;
      const k = hash(bi, seg, 72), warp = fbm(73, u, v, 6, 2, 3);
      const grain = Math.sin((fb * 4 + warp * 3 + k * 9) * 6.283 + v * 1.5) * 0.5 + 0.5, fine = fbm(74, u, v, 160, 6, 2);
      const t = clamp(0.25 + k * 0.5 + grain * 0.18 + (fine - 0.5) * 0.3), butt = (((v * 2 + hash(bi, 0, 71) * 2) % 1) < 0.006);
      const c = [0, 1, 2].map(i => gap || butt ? P.d[i] * 0.25 : mix(P.d[i], P.l[i], t));
      return [c[0], c[1], c[2], gap ? 0 : 0.6 + grain * 0.08 + fine * 0.08 - smooth(0.05, 0.1, fb) * 0 + (fb > 0.95 ? -0.2 : 0), gap ? 1 : 0.62 + fine * 0.15, gap ? 0.4 : 1];
    }, { normalStrength: 2.2, repeat: [1 / 1.12, 1 / 2.4] }), 0.4), `deck.${kind}`, P.desc));
  }
  function timber(kind = 'teak') {
    const P = TIMBER[kind] || TIMBER.teak;
    return memo(`timber:${kind}`, () => named(std({ roughness: 1 }, bake(`timber-${kind}`, 256, 512, (u, v) => {
      const warp = fbm(81, u, v, 3, 1, 3), g = Math.sin((u * 14 + warp * 2.5) * 6.283) * 0.5 + 0.5, f = fbm(82, u, v, 64, 3, 2);
      const t = clamp(0.35 + g * 0.3 + (f - 0.5) * 0.4), c = [0, 1, 2].map(i => mix(P.d[i], P.l[i], t));
      return [c[0], c[1], c[2], g * 0.3 + f * 0.2, 0.6 + f * 0.15, 1];
    }, { normalStrength: 1.2, repeat: [1 / 0.4, 1 / 1.6] }), 0.45), `timber.${kind}`, P.desc));
  }

  // ------------------------------------------------------------------ RUBBER, COURTS, TURF, LAWN
  function rubber(color = '#c0453a') {
    const C = rgb(color), key = `rubber:${color}`;
    return memo(key, () => named(std({ roughness: 1 }, bake(`rubber-${color}`, 256, 256, (u, v) => {
      const [d1, , id] = worley(91, u, v, 48, 1), k = hash(id, 0, 91), gran = 1 - smooth(0.3, 0.5, d1);
      const fleck = k > 0.9 ? 1.5 : k > 0.8 ? 0.6 : 1, c = C.map(x => clamp(x * fleck * (0.85 + gran * 0.2), 0, 255));
      return [c[0], c[1], c[2], gran * 0.6, 0.92, 0.85 + gran * 0.15];
    }, { normalStrength: 2, repeat: [2, 2] }), 0.25), `rubber.${color}`, 'Thảm cao su EPDM an toàn'));
  }
  const COURT = { blue: '#2f5d8a', green: '#3f6e4a', terracotta: '#a4553a', grey: '#6a7178', navy: '#22344f', red: '#9b3a33' };
  function court(color = 'blue') {
    const C = rgb(COURT[color] || color);
    return memo(`court:${color}`, () => named(std({ roughness: 1 }, bake(`court-${color}`, 256, 256, (u, v) => {
      const n = fbm(101, u, v, 128, 128, 2), m = fbm(102, u, v, 4, 4, 3), c = C.map(x => x * (0.94 + n * 0.08 + (m - 0.5) * 0.08));
      return [c[0], c[1], c[2], n, 0.72 + n * 0.1, 1];
    }, { normalStrength: 0.8, repeat: [0.5, 0.5] }), 0.3), `court.${color}`, 'Sơn sân thể thao acrylic'));
  }
  function turf(kind = 'sport') {
    return memo(`turf:${kind}`, () => {
      const set = bake(`turf-${kind}`, 512, 512, (u, v) => {
        const blade = fbm(111, u, v, 220, 220, 2), clump = fbm(112, u, v, 30, 30, 3), dir = fbm(113, u, v, 3, 3, 2);
        const stripe = kind === 'sport' ? (Math.floor(u * 2) % 2 ? 1.06 : 0.94) : 1;
        const g = [56, 112, 46].map((x, i) => x * stripe * (0.75 + blade * 0.45 + (clump - 0.5) * 0.25) + (i === 0 ? (dir - 0.5) * 20 : 0));
        return [g[0], g[1], g[2], blade * 0.8 + clump * 0.2, 0.85, 0.7 + blade * 0.3];
      }, { normalStrength: 3, repeat: [1 / 4, 1 / 4] });
      return named(std({ roughness: 1 }, set, 0.25), `turf.${kind}`, 'Cỏ nhân tạo sân bóng');
    });
  }
  function grass(kind = 'lawn') {
    const C = { lawn: [[82, 106, 54], [112, 130, 70]], lush: [[52, 104, 40], [86, 130, 50]], dry: [[118, 128, 64], [150, 146, 88]] }[kind] || [[70, 118, 48], [104, 140, 58]];
    return memo(`grass:${kind}`, () => named(std({ roughness: 1 }, bake(`grass-${kind}`, 512, 512, (u, v) => {
      const a = fbm(121, u, v, 300, 300, 2), b = fbm(122, u, v, 16, 16, 4), c0 = fbm(123, u, v, 4, 4, 3);
      const clover = smooth(0.78, 0.82, fbm(124, u, v, 40, 40, 2)) * 0.5;
      const t = clamp(c0 * 0.6 + b * 0.5 - 0.15), c = [0, 1, 2].map(i => mix(C[0][i], C[1][i], t) * (0.82 + a * 0.28) * (1 + clover * 0.1));
      return [c[0], c[1], c[2], a * 0.7 + b * 0.3, 0.9, 0.75 + a * 0.25];
    }, { normalStrength: 3, repeat: [1 / 3, 1 / 3] }), 0.25), `grass.${kind}`, 'Thảm cỏ tự nhiên (Nhật / lá gừng)'));
  }
  function ground(kind = 'mulch') {
    const D = {
      mulch:  { c: [[86, 58, 40], [130, 92, 62]], n: 70, desc: 'Vỏ thông phủ gốc' },
      soil:   { c: [[70, 52, 38], [104, 80, 58]], n: 30, desc: 'Đất trồng' },
      sand:   { c: [[214, 196, 160], [234, 220, 190]], n: 200, desc: 'Cát vàng mịn' },
      gravel: { c: [[200, 198, 190], [236, 234, 228]], n: 0, desc: 'Sỏi trắng' },
      pebble: { c: [[108, 104, 98], [176, 170, 160]], n: 0, desc: 'Đá cuội suối' },
      raked:  { c: [[214, 210, 200], [240, 238, 232]], n: 0, desc: 'Sỏi cào vân vườn thiền' },
    }[kind];
    return memo(`ground:${kind}`, () => named(std({ roughness: 1 }, bake(`ground-${kind}`, 512, 512, (u, v) => {
      if (kind === 'gravel' || kind === 'pebble' || kind === 'raked') {
        const N = kind === 'pebble' ? 14 : kind === 'raked' ? 90 : 60, [d1, , id] = worley(131 + N, u, v, N, 0.9), k = hash(id, 4, 131);
        const dome = Math.sqrt(clamp(1 - d1 * d1 * 3.2)), c = [0, 1, 2].map(i => mix(D.c[0][i], D.c[1][i], k) * (0.55 + dome * 0.5));
        let h = dome;
        if (kind === 'raked') { const r = Math.sin(v * 6.283 * 30) * 0.5 + 0.5; h = dome * 0.25 + r * 0.75; c.forEach((x, i) => c[i] = x * (0.82 + r * 0.22)); }
        return [c[0], c[1], c[2], h, 0.7 - dome * 0.2, 0.5 + dome * 0.5];
      }
      const a = fbm(141, u, v, D.n, D.n, 3), b = fbm(142, u, v, 8, 8, 3), t = clamp(a * 0.7 + b * 0.5 - 0.2);
      const c = [0, 1, 2].map(i => mix(D.c[0][i], D.c[1][i], t));
      return [c[0], c[1], c[2], a, 0.95, 0.7 + a * 0.3];
    }, { normalStrength: 3, repeat: [1 / 1.5, 1 / 1.5] }), 0.25), `ground.${kind}`, D.desc));
  }

  // ------------------------------------------------------------------ POOL FINISHES
  const MOSAIC = {
    aqua:      { a: [64, 162, 190], b: [32, 120, 158], c: [150, 210, 220], desc: 'Gạch mosaic thủy tinh xanh ngọc 25mm' },
    deepblue:  { a: [30, 84, 140], b: [22, 60, 112], c: [90, 140, 186], desc: 'Gạch mosaic xanh dương đậm (đường bơi)' },
    white:     { a: [232, 236, 236], b: [206, 214, 216], c: [246, 248, 248], desc: 'Gạch mosaic trắng' },
    emerald:   { a: [52, 130, 118], b: [30, 96, 90], c: [120, 180, 166], desc: 'Gạch mosaic xanh lục bảo' },
    sand:      { a: [212, 200, 176], b: [190, 176, 150], c: [228, 220, 200], desc: 'Gạch men cát (bể sục)' },
    black:     { a: [36, 40, 44], b: [22, 24, 28], c: [70, 76, 82], desc: 'Gạch mosaic đen (bể vô cực)' },
  };
  function mosaic(kind = 'aqua', size = 0.025) {
    const P = MOSAIC[kind] || MOSAIC.aqua, N = Math.round(0.3 / size);
    return memo(`mosaic:${kind}:${size}`, () => named(std({ roughness: 1, clearcoat: 0.6, clearcoatRoughness: 0.1 }, bake(`mosaic-${kind}-${N}`, 512, 512, (u, v) => {
      const x = u * N, y = v * N, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
      const e = Math.min(fx, 1 - fx, fy, 1 - fy), grout = e < 0.06, k = hash(i, j, 151);
      const c = [0, 1, 2].map(q => grout ? 205 : (k < 0.6 ? mix(P.b[q], P.a[q], k / 0.6) : mix(P.a[q], P.c[q], (k - 0.6) / 0.4)));
      return [c[0], c[1], c[2], grout ? 0 : 0.5 + smooth(0.06, 0.16, e) * 0.4, grout ? 0.8 : 0.08 + k * 0.06, grout ? 0.7 : 1];
    }, { normalStrength: 2, repeat: [1 / 0.3, 1 / 0.3] }), 0.9, true), `mosaic.${kind}`, P.desc));
  }

  // ------------------------------------------------------------------ METALS, GLASS, FABRICS (inherited)
  const POWDER = { black: 0x1e1f21, bronze: 0x4a3d2f, white: 0xe9e8e3, sage: 0x7d8b74, charcoal: 0x34373b, champagne: 0xb7a07a, yellow: 0xe2b23a, orange: 0xd9692b, red: 0xc23a2e, blue: 0x2b6cb0, teal: 0x1f8a86, green: 0x5a9a3c, lime: 0x9cc23c, purple: 0x6a4c9c, navy: 0x22345e };
  function powder(color = 'black') {
    const hex = POWDER[color] != null ? POWDER[color] : parseInt(String(color).replace('#', ''), 16);
    return memo(`powder:${color}`, () => {
      const set = bake('powder-orange-peel', 128, 128, (u, v) => { const n = fbm(161, u, v, 24, 24, 3); return [255, 255, 255, n, 0.55 + n * 0.1, 1]; }, { normalStrength: 0.6, repeat: [6, 6] });
      return named(std({ color: hex, metalness: 0.1, roughness: 1, normalMap: set.normalMap, roughnessMap: set.roughnessMap, clearcoat: 0.25, clearcoatRoughness: 0.4 }, null, 0.7, true), `powder.${color}`, 'Nhôm/thép sơn tĩnh điện');
    });
  }
  function corten() {
    return memo('corten', () => named(std({ roughness: 1, metalness: 0.2 }, bake('corten', 512, 512, (u, v) => {
      const a = fbm(171, u, v, 10, 10, 5), b = fbm(172, u, v, 60, 60, 3), streak = fbm(173, u, v, 20, 2, 3);
      const t = clamp(a * 0.8 + b * 0.4 - 0.2 + (streak - 0.5) * 0.3), c = [mix(92, 160, t), mix(42, 78, t), mix(22, 38, t)];
      return [c[0], c[1], c[2], b * 0.5 + a * 0.3, 0.75 + b * 0.2, 1];
    }, { normalStrength: 2, repeat: [1 / 1.5, 1 / 1.5] }), 0.4), 'metal.corten', 'Thép corten gỉ tự nhiên'));
  }
  function fabricOut(color = 'sand') {
    const C = { sand: 0xd8ccb6, white: 0xf0ede6, charcoal: 0x4a4b4d, taupe: 0x9a8b7a, navy: 0x2f3e57, olive: 0x6f7354, terracotta: 0xb56a4a }[color];
    return memo(`fabric:${color}`, () => { const m = IL.materials.fabric('linen', C != null ? C : parseInt(String(color).replace('#', ''), 16)).clone(); m.userData = Object.assign({}, m.userData); return named(m, `fabric.${color}`, 'Vải ngoài trời acrylic chống UV'); });
  }
  function rattan(color = 'natural') {
    const C = { natural: [[150, 118, 80], [196, 160, 112]], dark: [[64, 52, 42], [102, 84, 66]], grey: [[120, 116, 110], [168, 164, 156]] }[color] || [[150, 118, 80], [196, 160, 112]];
    return memo(`rattan:${color}`, () => named(std({ roughness: 1 }, bake(`rattan-${color}`, 256, 256, (u, v) => {
      const N = 14, x = u * N, y = v * N, i = Math.floor(x), j = Math.floor(y), over = (i + j) % 2 === 0;
      const f = over ? x - i : y - j, strand = Math.sin(f * Math.PI), n = fbm(181, u, v, 64, 64, 2);
      const t = clamp(strand * 0.7 + n * 0.3), c = [0, 1, 2].map(q => mix(C[0][q], C[1][q], t) * (0.6 + strand * 0.4));
      return [c[0], c[1], c[2], strand * 0.8 + (over ? 0.2 : 0), 0.55, 0.6 + strand * 0.4];
    }, { normalStrength: 3, repeat: [1 / 0.12, 1 / 0.12] }), 0.4), `rattan.${color}`, 'Mây nhựa PE đan ngoài trời'));
  }
  function plastic(color = 'orange', { gloss = 0.35 } = {}) {
    const hex = POWDER[color] != null ? POWDER[color] : parseInt(String(color).replace('#', ''), 16);
    return memo(`plastic:${color}:${gloss}`, () => named(std({ color: hex, roughness: gloss, metalness: 0, clearcoat: gloss < 0.2 ? 0.8 : 0.2, clearcoatRoughness: 0.15 }, null, 0.6, true), `plastic.${color}`, 'Nhựa HDPE / composite đồ chơi'));
  }
  function render(kind = 'white') {
    const C = { white: [236, 233, 226], warm: [222, 212, 196], grey: [168, 166, 162], charcoal: [70, 71, 74], sand: [205, 188, 160] }[kind] || [236, 233, 226];
    return memo(`render:${kind}`, () => named(std({ roughness: 1 }, bake(`render-${kind}`, 256, 256, (u, v) => {
      const n = fbm(191, u, v, 48, 48, 4), c = C.map(x => x * (0.95 + n * 0.08));
      return [c[0], c[1], c[2], n, 0.9, 1];
    }, { normalStrength: 1.5, repeat: [1, 1] }), 0.5), `render.${kind}`, 'Tường sơn đá / vữa trát'));
  }
  function ledgestone() {
    return memo('ledgestone', () => named(std({ roughness: 1 }, bake('ledgestone', 512, 512, (u, v) => {
      const R = 12, r = Math.floor(v * R), fv = v * R - r, L = 3 + Math.floor(hash(r, 0, 201) * 4), cu = u * L + hash(r, 1, 201), c = Math.floor(cu), fu = cu - c;
      const k = hash(c, r, 202), n = fbm(203, u, v, 30, 30, 4), gap = fv < 0.08 || fu < 0.015;
      const t = clamp(k * 0.8 + n * 0.4 - 0.1), col = [mix(96, 176, t), mix(90, 166, t), mix(82, 150, t)];
      return [gap ? 30 : col[0], gap ? 28 : col[1], gap ? 26 : col[2], gap ? 0 : 0.4 + k * 0.3 + n * 0.3, 0.85, gap ? 0.3 : 1];
    }, { normalStrength: 4, repeat: [1 / 1.2, 1 / 1.2] }), 0.35), 'stone.ledge', 'Đá ốp chẻ tự nhiên'));
  }
  // Roofing: slate tiles / cedar shakes (staggered courses) / standing-seam metal. Tile 1.2 m.
  function roof(kind = 'slate') {
    const C = { slate: [[58, 60, 64], [88, 90, 94]], cedar: [[112, 78, 52], [160, 118, 80]], metal: [[54, 56, 58], [70, 72, 74]], terracotta: [[150, 72, 46], [186, 98, 64]] }[kind] || [[58, 60, 64], [88, 90, 94]];
    return memo(`roof:${kind}`, () => named(std({ roughness: 1, metalness: kind === 'metal' ? 0.6 : 0 }, bake(`roof-${kind}`, 512, 512, (u, v) => {
      if (kind === 'metal') { const s = (u * 3) % 1, seam = s < 0.04 ? 1 : 0, n = fbm(211, u, v, 8, 8, 3); const c = C[0].map((x, i) => x + (C[1][i] - x) * (n * 0.6 + seam * 0.4)); return [c[0], c[1], c[2], seam ? 1 : 0.3 + n * 0.05, 0.42, 1]; }
      const rows = kind === 'terracotta' ? 6 : 8, r = Math.floor(v * rows), fv = v * rows - r, cols = kind === 'cedar' ? 9 + (r % 3) : 5, cu = u * cols + (r % 2) * 0.5 + hash(r, 3, 212) * 0.3, c0 = Math.floor(cu), fu = cu - c0;
      const k = hash(((c0 % cols) + cols) % cols, r, 213), n = fbm(214, u, v, 30, 30, 3), gap = fu < 0.03 || fv > 0.93;
      const t = clamp(k * 0.7 + n * 0.4 - 0.1), c = [0, 1, 2].map(i => mix(C[0][i], C[1][i], t) * (gap ? 0.45 : 0.75 + fv * 0.3));
      const curve = kind === 'terracotta' ? Math.sin(fu * Math.PI) : 0;
      return [c[0], c[1], c[2], gap ? 0 : fv * 0.6 + curve * 0.5 + n * 0.1, kind === 'slate' ? 0.55 : 0.85, gap ? 0.5 : 0.75 + fv * 0.25];
    }, { normalStrength: 3, repeat: [1 / 1.2, 1 / 1.2] }), 0.5), `roof.${kind}`, { slate: 'Ngói đá phiến xám', cedar: 'Ngói gỗ tuyết tùng', metal: 'Mái tôn sóng đứng', terracotta: 'Ngói đất nung' }[kind]));
  }
  function emissive(color = 0xfff1d6, intensity = 2) {
    return memo(`emit:${color}:${intensity}`, () => { const m = new T.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: intensity, roughness: 0.4 }); m.emissive.convertSRGBToLinear(); m.userData.lamp = true; m.userData.lampI = intensity; return named(m, 'emissive', 'Nguồn sáng'); });
  }
  function plain(hex, rough = 0.6, metal = 0) { return memo(`plain:${hex}:${rough}:${metal}`, () => named(std({ color: hex, roughness: rough, metalness: metal }, null, 0.5), `#${new T.Color(hex).getHexString()}`, 'Màu trơn')); }

  // ------------------------------------------------------------------ RESOLVER
  const FAMILIES = {
    paver: v => paver(v), brick: v => herringbone(v), stone: v => v === 'ledge' ? ledgestone() : v === 'marble' ? marbleOut() : crazyStone(v),
    concrete: v => concrete(v), deck: v => deck(v), timber: v => timber(v), rubber: v => rubber(v.startsWith('#') ? v : ({ red: '#b5473b', blue: '#3a78b5', green: '#5f9b4a', yellow: '#e0b33e', terracotta: '#b0604a', grey: '#7d8186', sand: '#c9b48c', teal: '#2f9a94' }[v] || '#b5473b')),
    court: v => court(v), turf: v => turf(v), grass: v => grass(v), ground: v => ground(v), mosaic: v => mosaic(v),
    metal: v => { if (v === 'corten') return corten(); try { return IL.materials.metal(v); } catch (e) { console.warn('[OM] unknown metal ' + v); return IL.materials.metal('brushedSteel'); } }, powder: v => powder(v), glass: v => IL.materials.glass(v),
    fabric: v => fabricOut(v), rattan: v => rattan(v), plastic: v => plastic(v), render: v => render(v), lacquer: v => IL.materials.lacquer(parseInt(v.replace('#', ''), 16) || 0xf0ede6),
    roof: v => roof(v),
    leather: v => IL.materials.leather(parseInt(v.replace('#', ''), 16) || 0x6b4a33), ceramic: v => IL.materials.ceramic(parseInt(v.replace('#', ''), 16) || 0xebe5da),
  };
  function marbleOut() { return memo('marbleOut', () => { const m = IL.materials.marble(3, { base: 0xece6dc, vein: 0x9a9086, scale: 3 }); return named(m, 'stone.marble', 'Đá marble'); }); }
  function get(spec, fallback) {
    if (!spec) return fallback ? get(fallback) : plain(0x888888);
    if (spec.isMaterial) return spec;
    if (typeof spec === 'object') return get(spec.type, fallback);
    if (spec.startsWith('#')) return plain(parseInt(spec.slice(1), 16));
    const [fam, ...rest] = spec.split('.'), v = rest.join('.');
    const f = FAMILIES[fam];
    if (!f) { console.warn('[OutdoorMaterials] unknown material', spec); return fallback ? get(fallback) : plain(0xff00ff); }
    return f(v);
  }
  const LIST = [].concat(
    Object.keys(PAVER).map(k => ['paver.' + k, PAVER[k].desc]),
    [['brick.terracotta', 'Gạch nung xương cá'], ['brick.charcoal', 'Gạch xám than xương cá'], ['brick.sand', 'Gạch cát xương cá'], ['stone.slate', 'Đá phiến ghép rối'], ['stone.quartzite', 'Đá quartzite ghép rối'], ['stone.ledge', 'Đá chẻ ốp tường'], ['stone.marble', 'Đá marble'],
      ['concrete.smooth', 'Bê tông mài'], ['concrete.exposed', 'Bê tông rửa sỏi'], ['concrete.board', 'Bê tông vân gỗ'], ['concrete.dark', 'Bê tông xám đậm']],
    Object.keys(TIMBER).map(k => ['deck.' + k, TIMBER[k].desc + ' – ván sàn']), Object.keys(TIMBER).map(k => ['timber.' + k, TIMBER[k].desc + ' – thanh gỗ']),
    ['red', 'blue', 'green', 'yellow', 'terracotta', 'grey', 'sand', 'teal'].map(k => ['rubber.' + k, 'Cao su EPDM ' + k]),
    Object.keys(COURT).map(k => ['court.' + k, 'Sơn acrylic sân thể thao ' + k]),
    [['turf.sport', 'Cỏ nhân tạo sân bóng'], ['turf.soft', 'Cỏ nhân tạo sân chơi'], ['grass.lawn', 'Cỏ tự nhiên'], ['grass.lush', 'Cỏ xanh đậm'], ['grass.dry', 'Cỏ mùa khô'],
      ['ground.mulch', 'Vỏ thông'], ['ground.soil', 'Đất'], ['ground.sand', 'Cát'], ['ground.gravel', 'Sỏi trắng'], ['ground.pebble', 'Đá cuội'], ['ground.raked', 'Sỏi cào vườn thiền']],
    Object.keys(MOSAIC).map(k => ['mosaic.' + k, MOSAIC[k].desc]),
    [['metal.champagne', 'Kim loại champagne xước (InteriorLib)'], ['metal.brushedSteel', 'Inox xước (InteriorLib)'], ['metal.chrome', 'Inox bóng'], ['metal.blackAlu', 'Nhôm đen'], ['metal.graphite', 'Kim loại graphite'], ['metal.corten', 'Thép corten'],
      ['glass.clear', 'Kính cường lực trong (InteriorLib)'], ['glass.smoke', 'Kính khói'], ['glass.tea', 'Kính trà']],
    Object.keys(POWDER).map(k => ['powder.' + k, 'Sơn tĩnh điện ' + k]),
    ['sand', 'white', 'charcoal', 'taupe', 'navy', 'olive', 'terracotta'].map(k => ['fabric.' + k, 'Vải ngoài trời ' + k]),
    [['roof.slate', 'Ngói đá phiến'], ['roof.cedar', 'Ngói gỗ'], ['roof.metal', 'Mái tôn sóng đứng'], ['roof.terracotta', 'Ngói đất nung']],
    [['rattan.natural', 'Mây đan tự nhiên'], ['rattan.dark', 'Mây đan nâu đậm'], ['rattan.grey', 'Mây đan xám'], ['render.white', 'Sơn đá trắng'], ['render.warm', 'Sơn đá kem'], ['render.grey', 'Sơn đá xám']],
    Object.keys(POWDER).map(k => ['plastic.' + k, 'Nhựa HDPE ' + k]),
  );

  // ------------------------------------------------------------------ UV helpers
  function planar(geo, axis = 'y', scale = 1) {
    const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = axis === 'y' ? [x, -z] : axis === 'x' ? [z, y] : [x, y];
      uv[i * 2] = a[0] * scale; uv[i * 2 + 1] = a[1] * scale;
    }
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setAttribute('uv2', geo.attributes.uv);
    return geo;
  }
  // Cylindrical metre UVs (u = arc length, v = height) for posts, trunks, tubes around Y.
  function cylindrical(geo, radius = 0.05) {
    const p = geo.attributes.position, uv = geo.attributes.uv || new T.BufferAttribute(new Float32Array(p.count * 2), 2);
    for (let i = 0; i < p.count; i++) uv.setXY(i, Math.atan2(p.getZ(i), p.getX(i)) * radius, p.getY(i));
    geo.setAttribute('uv', uv); geo.setAttribute('uv2', uv); return geo;
  }

  global.OutdoorMaterials = {
    version: '1.0.0', get, list: () => LIST.map(([key, desc]) => ({ key, desc })),
    paver, herringbone, crazyStone, concrete, deck, timber, rubber, court, turf, grass, ground, mosaic, powder, corten, fabric: fabricOut, rattan, plastic, render, ledgestone, roof, emissive, plain,
    uv: { planar, cylindrical, box: g => IL.geometry.worldUV(g) },
    noise: { worley, hash, fbm, rng }, util: { clamp, mix, smooth, rgb, memo },
    textures: () => baked.map(b => ({ key: b.key, map: b.set.map.image, normal: b.set.normalMap.image, roughness: b.set.roughnessMap.image, ao: b.set.aoMap.image })),
  };
})(window);
