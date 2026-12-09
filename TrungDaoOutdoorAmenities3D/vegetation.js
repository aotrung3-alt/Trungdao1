/*
 * vegetation.js — procedural trees, palms, bamboo, shrubs, hedges, flowers and aquatic plants (three.js r128).
 *
 * Trees are generated, not loaded: a seeded branching skeleton (tapered tubes, metre UVs, bark PBR) carrying
 * leaf-cluster cards drawn per species (alpha-tested, spherical "crown" normals, vertex AO, wind sway).
 * Every species has VARIANTS (different seeds) and two detail levels (hi / lo).
 *
 *   Vegetation.species                         id -> definition (see SPECIES below; catalog lists them)
 *   Vegetation.marker(species, opts) -> Object3D   placeholder for modules: { seed|variant, scale, height, rotY }
 *   Vegetation.hedge(L, W, H, opts) -> Group   parametric clipped hedge (real geometry, merged)
 *   const F = Vegetation.createForest({ scene, quality, lighting })
 *   F.sync(root)          collect markers under root into chunked InstancedMeshes (40 m grid cells → culling)
 *   F.update(dt, camera)  wind time + hi/lo LOD swap per instance (throttled)
 *   F.add(species, position, opts) / F.clear() / F.stats()
 *
 * Collision: Vegetation.trunkRadius(species, scale) gives the trunk radius for collider generation.
 */
(function (global) {
  'use strict';
  const T = THREE, IL = global.InteriorLib, OM = global.OutdoorMaterials;
  const { fbm, rng } = IL.noise, { pbrSet } = IL.textures;
  const cache = new Map(), memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const windTime = { value: 0 };

  // ================================================================ SPECIES
  // kind: tree | palm | bamboo | shrub | ground | aquatic
  const SPECIES = {
    'tree.raintree':   { vi: 'Cây muồng/me tây tán rộng', kind: 'tree', h: [9, 13], crown: [0.62, 0.42], shape: 'umbrella', trunk: 0.5, tr: 0.32, br: 6, leaf: 'small', colors: ['#3f6b2c', '#557f34', '#6c9440'], bark: 'rough', density: 1.1 },
    'tree.banyan':     { vi: 'Cây đa/sung cảnh tán tròn', kind: 'tree', h: [7, 10], crown: [0.55, 0.5], shape: 'sphere', trunk: 0.35, tr: 0.3, br: 7, leaf: 'oval', colors: ['#2d5a24', '#3d6d2a', '#4f7f34'], bark: 'smooth', density: 1.2 },
    'tree.lagerstroemia': { vi: 'Bằng lăng tím', kind: 'tree', h: [6, 8], crown: [0.45, 0.45], shape: 'vase', trunk: 0.38, tr: 0.18, br: 5, leaf: 'oval', colors: ['#4c7a34', '#5f8c3c'], flowers: ['#9a6fc6', '#b58ad8', '#7f58b0'], bark: 'smooth', density: 1 },
    'tree.frangipani': { vi: 'Cây sứ (đại) trắng', kind: 'tree', h: [3.5, 5], crown: [0.6, 0.45], shape: 'umbrella', trunk: 0.3, tr: 0.16, br: 5, forks: true, leaf: 'frangipani', colors: ['#4a7a30', '#5c8c38'], flowers: ['#fbf8ee', '#f6e7a8'], bark: 'smooth', density: 0.65 },
    'tree.cherry':     { vi: 'Anh đào (mùa xuân)', kind: 'tree', h: [5, 7], crown: [0.6, 0.48], shape: 'sphere', trunk: 0.32, tr: 0.18, br: 6, leaf: 'blossom', colors: ['#f3c1d0', '#eaa6bb', '#f9dbe3'], bark: 'cherry', density: 1.15 },
    'tree.flame':      { vi: 'Phượng vĩ (mùa hạ)', kind: 'tree', h: [7, 10], crown: [0.7, 0.4], shape: 'umbrella', trunk: 0.4, tr: 0.28, br: 6, leaf: 'small', colors: ['#4c7c30', '#5f8f38'], flowers: ['#e2452b', '#f0602e', '#d23a24'], bark: 'smooth', density: 1 },
    'tree.maple':      { vi: 'Phong lá đỏ (mùa thu)', kind: 'tree', h: [5, 7], crown: [0.55, 0.5], shape: 'sphere', trunk: 0.3, tr: 0.16, br: 6, leaf: 'maple', colors: ['#c0392b', '#d35400', '#a93226', '#e67e22'], bark: 'smooth', density: 1.1 },
    'tree.winter':     { vi: 'Cây trút lá (mùa đông)', kind: 'tree', h: [6, 8], crown: [0.5, 0.5], shape: 'vase', trunk: 0.32, tr: 0.18, br: 7, leaf: null, colors: [], bark: 'smooth', density: 0 },
    'tree.olive':      { vi: 'Ô liu bạc', kind: 'tree', h: [3.5, 5], crown: [0.6, 0.5], shape: 'sphere', trunk: 0.35, tr: 0.2, br: 5, forks: true, leaf: 'narrow', colors: ['#7d8c6a', '#95a383', '#6d7c5c'], bark: 'rough', density: 1 },
    'tree.pine':       { vi: 'Tùng La Hán / thông dáng (vườn thiền)', kind: 'tree', h: [3, 4.5], crown: [0.7, 0.35], shape: 'pads', trunk: 0.25, tr: 0.15, br: 5, leaf: 'needle', colors: ['#2d4a2a', '#3a5a33', '#24402a'], bark: 'pine', density: 1 },
    'tree.cypress':    { vi: 'Bách tán / tùng tháp', kind: 'tree', h: [4, 6], crown: [0.14, 0.9], shape: 'column', trunk: 0.08, tr: 0.1, br: 0, leaf: 'needle', colors: ['#2f4f2c', '#3c5e34'], bark: 'rough', density: 1.3 },
    'tree.saodo':      { vi: 'Sao đen / dầu (cây bóng mát cao)', kind: 'tree', h: [12, 16], crown: [0.34, 0.5], shape: 'column', trunk: 0.48, tr: 0.36, br: 7, leaf: 'oval', colors: ['#355f28', '#46702f', '#2d5222'], bark: 'rough', density: 1.1 },
    'palm.royal':      { vi: 'Cau vua', kind: 'palm', h: [9, 13], fronds: 14, frondL: 3.6, tr: 0.26, bulge: true, crownshaft: true, colors: ['#4f7a32', '#5e8a3a'], bark: 'palmSmooth' },
    'palm.coconut':    { vi: 'Dừa cảnh', kind: 'palm', h: [7, 10], fronds: 16, frondL: 4.0, tr: 0.2, lean: 0.12, nuts: true, colors: ['#5a8a34', '#6e9a3e'], bark: 'palm' },
    'palm.fan':        { vi: 'Cọ dầu / cọ quạt', kind: 'palm', h: [4, 6], fronds: 20, frondL: 2.0, tr: 0.18, fan: true, colors: ['#4c7a34', '#3f6b2c'], bark: 'palm' },
    'bamboo':          { vi: 'Trúc / tre cảnh', kind: 'bamboo', h: [5, 7], culms: 16, tr: 0.035, colors: ['#5f8a3a', '#7aa046', '#4c7a2c'], bark: 'bamboo' },
    'shrub.boxwood':   { vi: 'Bụi cắt tròn (ắc ó / hoàng dương)', kind: 'shrub', h: [0.7, 1.1], leaf: 'small', colors: ['#3d6a2a', '#4d7b32', '#2f5a22'], shape: 'ball' },
    'shrub.bougainvillea': { vi: 'Hoa giấy', kind: 'shrub', h: [1.2, 1.8], leaf: 'oval', colors: ['#3f6c2c', '#4f7c34'], flowers: ['#d6338a', '#e84f9e', '#c22a78'], shape: 'mound' },
    'shrub.ixora':     { vi: 'Mẫu đơn / trang đỏ', kind: 'shrub', h: [0.6, 0.9], leaf: 'oval', colors: ['#2f5f24', '#3e6e2c'], flowers: ['#e0402f', '#f25a3a'], shape: 'mound' },
    'shrub.croton':    { vi: 'Cô tòng / lá màu', kind: 'shrub', h: [0.6, 1.0], leaf: 'oval', colors: ['#c2a02a', '#a84a26', '#4f7a2c', '#d8b23a'], shape: 'mound' },
    'grass.ornamental':{ vi: 'Cỏ đuôi chồn / cỏ lông', kind: 'ground', h: [0.6, 1.0], blades: 46, colors: ['#8d9a5a', '#a4ad6c', '#6f824a'], plume: '#d8cfb0' },
    'grass.tuft':      { vi: 'Bụi cỏ nhỏ', kind: 'ground', h: [0.12, 0.22], blades: 18, colors: ['#5f8a3e', '#76a04a'] },
    'flowers.pink':    { vi: 'Bồn hoa hồng/dừa cạn', kind: 'ground', h: [0.3, 0.45], flowerBed: true, colors: ['#3f6c2c', '#4f7c34'], flowers: ['#e9799e', '#f29bb5', '#d85a86'] },
    'flowers.yellow':  { vi: 'Bồn hoa cúc vàng', kind: 'ground', h: [0.3, 0.45], flowerBed: true, colors: ['#3f6c2c', '#4f7c34'], flowers: ['#f2c230', '#f6d65a', '#e8a91c'] },
    'flowers.white':   { vi: 'Bồn hoa trắng', kind: 'ground', h: [0.3, 0.45], flowerBed: true, colors: ['#3f6c2c', '#4f7c34'], flowers: ['#faf8f0', '#efe9d8'] },
    'flowers.purple':  { vi: 'Bồn hoa tím (oải hương/dạ yến thảo)', kind: 'ground', h: [0.35, 0.55], flowerBed: true, spikes: true, colors: ['#6f8458', '#7e9464'], flowers: ['#8a6cc0', '#a189d0', '#7457b0'] },
    'flowers.red':     { vi: 'Bồn hoa đỏ (trạng nguyên)', kind: 'ground', h: [0.35, 0.5], flowerBed: true, colors: ['#3f6c2c', '#4f7c34'], flowers: ['#d42c2c', '#e8463a'] },
    'herb.mint':       { vi: 'Bạc hà / húng', kind: 'ground', h: [0.25, 0.4], herb: true, colors: ['#5f9a3e', '#72aa48', '#4f8a34'] },
    'herb.basil':      { vi: 'Húng quế tía', kind: 'ground', h: [0.3, 0.45], herb: true, colors: ['#3f6c2c', '#5a3a5a', '#4f7c34'], flowers: ['#8a5aa0'] },
    'herb.rosemary':   { vi: 'Hương thảo', kind: 'ground', h: [0.4, 0.6], herb: true, needle: true, colors: ['#5c7a5a', '#6d8b66'] },
    'herb.lemongrass': { vi: 'Sả', kind: 'ground', h: [0.7, 1.0], blades: 34, colors: ['#7fa25a', '#93b46a', '#6a8e48'] },
    'fern':            { vi: 'Dương xỉ', kind: 'ground', h: [0.5, 0.8], fern: true, colors: ['#3f7a32', '#4f8a3a'] },
    'aquatic.lotus':   { vi: 'Sen', kind: 'aquatic', h: [0.6, 1.2], lotus: true, colors: ['#4f7f3a', '#5f8f44', '#3f6f30'], flowers: ['#f3a6be', '#f7c4d4', '#ffffff'] },
    'aquatic.waterlily': { vi: 'Súng', kind: 'aquatic', h: [0.05, 0.1], lily: true, colors: ['#3f6f30', '#4f7f3a', '#5a7a2c'], flowers: ['#f6f2f8', '#f2a0c0', '#f2d24a'] },
    'aquatic.papyrus': { vi: 'Cói giấy / thủy trúc', kind: 'aquatic', h: [1.0, 1.6], papyrus: true, colors: ['#5f8a3a', '#6f9a44'] },
  };

  // ================================================================ TEXTURES
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const R = r => () => r();
  function leafPath(g, shape, L, W) {
    g.beginPath();
    if (shape === 'maple') {
      for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2, r = i % 2 ? W * 0.45 : L * 0.5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r + L * 0.1); }
    } else {
      g.moveTo(0, 0); g.bezierCurveTo(W * 0.6, -L * 0.2, W * 0.5, -L * 0.8, 0, -L); g.bezierCurveTo(-W * 0.5, -L * 0.8, -W * 0.6, -L * 0.2, 0, 0);
    }
    g.closePath();
  }
  function shade(hex, k) { const c = new T.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); }
  function drawLeafCluster(def, seed) {
    return memo('leafTex:' + def.leaf + def.colors.join() + (def.flowers || []).join() + seed, () => {
      const N = 256, c = canvas(N, N), g = c.getContext('2d'), r = rng(seed * 97 + 13);
      const pick = a => a[(r() * a.length) | 0];
      const style = def.leaf, cx = N / 2, cy = N / 2;
      const spec = { small: [15, 7], oval: [26, 11], narrow: [34, 6], blossom: [12, 7], maple: [22, 22], frangipani: [46, 15] }[style] || [20, 9];
      if (style === 'needle') {
        for (let i = 0; i < 90; i++) {
          const x = cx + (r() - 0.5) * N * 0.8, y = cy + (r() - 0.5) * N * 0.7; if (Math.hypot(x - cx, (y - cy) * 1.15) > N * 0.42) continue;
          const col = pick(def.colors); g.strokeStyle = col; g.lineWidth = 1.5;
          for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2 + r() * 0.3, l = 12 + r() * 10; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.7); g.stroke(); }
        }
      } else {
        // sprigs radiating from the card centre, leaves in pairs along each sprig (dense, natural silhouette)
        const sprigs = style === 'frangipani' ? 6 : 11;
        for (let sI = 0; sI < sprigs; sI++) {
          const a0 = (sI / sprigs) * Math.PI * 2 + r() * 0.5, len = N * (0.26 + r() * 0.16), st = style === 'small' ? 11 : style === 'frangipani' ? 1 : 6;
          const x0 = cx + Math.cos(a0) * N * 0.05, y0 = cy + Math.sin(a0) * N * 0.05, bend = (r() - 0.5) * 0.6;
          g.strokeStyle = '#5a4a36'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x0, y0);
          const P = []; for (let k = 1; k <= st; k++) { const t = k / st, a = a0 + bend * t, d = len * t; P.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d, a]); }
          P.forEach(q => g.lineTo(q[0], q[1])); g.stroke();
          P.forEach((q, k) => {
            for (const side of style === 'frangipani' ? [-1, 0, 1, 2, 3] : [-1, 1]) {
              const L = spec[0] * (0.75 + r() * 0.5) * (style === 'small' ? 1 : 0.8 + 0.4 * (k / st)), W = spec[1] * (0.75 + r() * 0.5), col = pick(def.colors);
              const ang = q[2] + (style === 'frangipani' ? side * 0.9 : side * (0.9 + r() * 0.4));
              g.save(); g.translate(q[0], q[1]); g.rotate(ang + Math.PI / 2);
              const gr = g.createLinearGradient(0, 0, 0, -L); gr.addColorStop(0, shade(col, 0.7)); gr.addColorStop(0.55, col); gr.addColorStop(1, shade(col, 1.15));
              g.fillStyle = gr; leafPath(g, style === 'maple' ? 'maple' : 'oval', L, W); g.fill();
              if (L > 16) { g.strokeStyle = shade(col, 1.35); g.globalAlpha = 0.45; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L * 0.85); g.stroke(); g.globalAlpha = 1; }
              g.restore();
            }
          });
        }
      }
      if (style === 'blossom' || def.flowers) {
        const fl = def.flowers || def.colors, n = style === 'blossom' ? 90 : def.leaf === 'frangipani' ? 9 : 26;
        for (let i = 0; i < n; i++) {
          const a = r() * Math.PI * 2, d = Math.sqrt(r()) * N * 0.4, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.9;
          const s = style === 'frangipani' || def.leaf === 'frangipani' ? 13 : style === 'blossom' ? 7 : 6 + r() * 4, col = pick(fl);
          for (let p = 0; p < 5; p++) { g.save(); g.translate(x, y); g.rotate((p / 5) * Math.PI * 2 + i); g.fillStyle = col; g.beginPath(); g.ellipse(0, -s * 0.55, s * 0.38, s * 0.6, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
          g.fillStyle = def.leaf === 'frangipani' ? '#f2c94c' : shade(col, 0.6); g.beginPath(); g.arc(x, y, s * 0.22, 0, Math.PI * 2); g.fill();
        }
      }
      const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
    });
  }
  function frondTexture(def) {               // pinnate palm frond (u across, v along)
    return memo('frond:' + def.colors.join() + !!def.fan, () => {
      const W = 128, H = 512, c = canvas(W, H), g = c.getContext('2d');
      if (def.fan) {                                   // radial: centre = petiole, leaflets split towards the rim
        c.width = c.height = 256; const R0 = 126;
        for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, a2 = a + Math.PI * 2 / 60 * 0.82, col = def.colors[i % def.colors.length];
          const gr = g.createRadialGradient(128, 128, 4, 128, 128, R0); gr.addColorStop(0, shade(col, 0.7)); gr.addColorStop(0.6, col); gr.addColorStop(1, shade(col, 1.15));
          g.fillStyle = gr; g.beginPath(); g.moveTo(128, 128); const rr = R0 * (0.86 + 0.14 * ((i * 7) % 5) / 4); g.lineTo(128 + Math.cos(a) * rr * 0.55, 128 + Math.sin(a) * rr * 0.55); g.lineTo(128 + Math.cos(a + 0.01) * rr, 128 + Math.sin(a + 0.01) * rr); g.lineTo(128 + Math.cos(a2) * rr * 0.62, 128 + Math.sin(a2) * rr * 0.62); g.lineTo(128 + Math.cos(a2) * rr * 0.5, 128 + Math.sin(a2) * rr * 0.5); g.fill(); }
      } else {
        g.strokeStyle = '#8a8a4a'; g.lineWidth = 5; g.beginPath(); g.moveTo(W / 2, H); g.lineTo(W / 2, 0); g.stroke();
        for (let y = 8; y < H; y += 7) {
          const t = y / H, len = W * 0.5 * Math.sin(Math.min(1, (1 - t) * 1.15 + 0.08) * Math.PI) * 0.98;
          for (const s of [-1, 1]) {
            const col = def.colors[(y + (s > 0 ? 1 : 0)) % def.colors.length];
            const gr = g.createLinearGradient(W / 2, 0, W / 2 + s * len, 0); gr.addColorStop(0, shade(col, 0.75)); gr.addColorStop(1, shade(col, 1.1));
            g.fillStyle = gr; g.beginPath(); g.moveTo(W / 2, y); g.quadraticCurveTo(W / 2 + s * len * 0.6, y - 10, W / 2 + s * len, y - 22 - t * 10); g.quadraticCurveTo(W / 2 + s * len * 0.6, y - 4, W / 2, y + 3); g.fill();
          }
        }
      }
      const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
    });
  }
  const BARK = {
    rough:  { d: [48, 40, 33], l: [96, 82, 68], fiss: 1 }, smooth: { d: [86, 82, 76], l: [130, 124, 114], fiss: 0.25 },
    cherry: { d: [70, 44, 38], l: [112, 78, 66], fiss: 0.15, bands: 1 }, pine: { d: [80, 48, 34], l: [140, 96, 66], fiss: 0.8, plates: 1 },
    palm:   { d: [78, 70, 60], l: [122, 110, 94], rings: 1 }, palmSmooth: { d: [128, 124, 116], l: [170, 166, 158], rings: 0.4 },
    bamboo: { d: [70, 110, 48], l: [120, 156, 70], nodes: 1 },
  };
  function barkMaterial(kind) {
    const P = BARK[kind] || BARK.rough;
    return memo('bark:' + kind, () => {
      const set = pbrSet('bark-' + kind, 256, 512, (u, v) => {
        let h = 0.5, t;
        const n = fbm(601, u, v, 6, 3, 4), f = fbm(602, u, v, 24, 4, 3);
        if (P.rings) { const ring = Math.abs(Math.sin(v * 6.283 * 6)); h = 0.4 + (1 - Math.pow(ring, 8)) * 0.3 * P.rings + n * 0.2; t = 0.3 + ring * 0.3 + n * 0.4; }
        else if (P.nodes) { const nd = (v * 3) % 1, node = nd < 0.04 ? 1 : 0; h = 0.5 - node * 0.3 + f * 0.05; t = 0.5 + (n - 0.5) * 0.6 - node * 0.25; }
        else { const fiss = Math.pow(Math.abs(Math.sin((u * 10 + n * 2.5) * 6.283)), 0.4); h = fiss * P.fiss + n * 0.4; t = 0.25 + fiss * 0.4 * P.fiss + n * 0.4 + (P.bands ? Math.sin(v * 6.283 * 18) * 0.08 : 0); if (P.plates) { h = Math.floor(n * 6) / 6 * 0.6 + fiss * 0.4; } }
        t = clamp(t); const c = [0, 1, 2].map(i => P.d[i] + (P.l[i] - P.d[i]) * t);
        return [c[0], c[1], c[2], h, 0.88, 0.6 + h * 0.4];
      }, { normalStrength: 3, repeat: [1 / 0.4, 1 / 0.9] });
      const m = new T.MeshStandardMaterial(Object.assign({ roughness: 1, metalness: 0 }, set)); m.envMapIntensity = 0.3; m.name = 'bark.' + kind; return m;
    });
  }
  function leafMaterial(tex, key) {
    return memo('leafMat:' + key, () => {
      const m = new T.MeshStandardMaterial({ map: tex, alphaTest: 0.42, side: T.DoubleSide, vertexColors: true, roughness: 0.72, metalness: 0 });
      m.envMapIntensity = 0.45; m.name = 'foliage';
      m.onBeforeCompile = sh => {
        sh.uniforms.uWind = windTime;
        sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec2 iw = instanceMatrix[3].xz;
          #else
            vec2 iw = vec2(0.0);
          #endif
          float sw = sin(uWind * 1.7 + iw.x * 0.31 + iw.y * 0.23 + position.y * 0.6) * 0.5 + sin(uWind * 3.1 + position.x * 1.7 + position.z * 1.3) * 0.25;
          transformed.xz += vec2(sw, sw * 0.6) * 0.035 * clamp(position.y, 0.0, 6.0);`);
      };
      m.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: tex, alphaTest: 0.42 });
      return m;
    });
  }
  function plainMat(hex, rough = 0.7, side = T.FrontSide) { return memo('pm:' + hex + rough + side, () => { const m = new T.MeshStandardMaterial({ color: hex, roughness: rough, side }); m.color.convertSRGBToLinear(); m.envMapIntensity = 0.4; return m; }); }

  // ================================================================ GEOMETRY BUILDERS
  // Collects triangles into flat arrays; turned into one BufferGeometry per (material) part.
  function Builder() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  Builder.prototype.vert = function (x, y, z, nx, ny, nz, u, v, cr = 1, cg = 1, cb = 1) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(u, v); this.c.push(cr, cg, cb); return this.p.length / 3 - 1; };
  Builder.prototype.geo = function () {
    const g = new T.BufferGeometry(); if (!this.p.length) return null;
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2)); g.setAttribute('uv2', g.attributes.uv); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  };
  // Tapered tube through points pts[k] = {p:Vector3, r}
  function tube(b, pts, seg, vScale = 1) {
    const base = b.p.length / 3, up = new T.Vector3(0, 1, 0), tmp = new T.Vector3();
    let len = 0, prevN = null;
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k].p, d = (k < pts.length - 1 ? pts[k + 1].p.clone().sub(p) : p.clone().sub(pts[k - 1].p)).normalize();
      if (k > 0) len += p.distanceTo(pts[k - 1].p);
      let n1 = prevN ? prevN.clone().sub(d.clone().multiplyScalar(prevN.dot(d))).normalize() : tmp.copy(Math.abs(d.y) > 0.9 ? new T.Vector3(1, 0, 0) : up).cross(d).normalize().clone();
      prevN = n1; const n2 = d.clone().cross(n1).normalize(), r = pts[k].r;
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * Math.PI * 2, nx = n1.x * Math.cos(a) + n2.x * Math.sin(a), ny = n1.y * Math.cos(a) + n2.y * Math.sin(a), nz = n1.z * Math.cos(a) + n2.z * Math.sin(a);
        b.vert(p.x + nx * r, p.y + ny * r, p.z + nz * r, nx, ny, nz, (s / seg) * Math.max(0.15, r * 6.283), len * vScale);
      }
    }
    for (let k = 0; k < pts.length - 1; k++) for (let s = 0; s < seg; s++) {
      const a = base + k * (seg + 1) + s, c = a + seg + 1; b.i.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
  // A leaf card (quad) centred at c, facing dir n, rotated by twist; normals = crownN (spherical shading).
  function card(b, c, size, n, twist, crownN, ao, tint) {
    const up = Math.abs(n.y) > 0.95 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0);
    const t1 = up.clone().cross(n).normalize(), t2 = n.clone().cross(t1).normalize();
    const ca = Math.cos(twist), sa = Math.sin(twist), ax = t1.clone().multiplyScalar(ca).addScaledVector(t2, sa), ay = t2.clone().multiplyScalar(ca).addScaledVector(t1, -sa);
    const h = size / 2, base = b.p.length / 3, k = ao;
    const cr = k * tint[0], cg = k * tint[1], cb = k * tint[2];
    [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]].forEach(([sx, sy, u, v]) => {
      const p = c.clone().addScaledVector(ax, sx * h).addScaledVector(ay, sy * h);
      b.vert(p.x, p.y, p.z, crownN.x, crownN.y, crownN.z, u, v, cr, cg, cb);
    });
    b.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  // ----------------------------------------------------------- broadleaf / conifer trees
  function buildTree(def, seed, lod) {
    const r = rng(seed * 7919 + 17), rnd = (a, b) => a + (b - a) * r();
    const H = (def.h[0] + def.h[1]) / 2, crownR = H * def.crown[0], crownH = H * def.crown[1];
    const trunkTop = H * (def.shape === 'column' ? 0.25 : def.trunk + 0.15), cc = new T.Vector3(0, H - crownH * 0.55, 0);
    const bark = new Builder(), leaves = new Builder(), seg = lod ? 5 : 9;
    const tips = [];
    // trunk: gently curved
    const lean = new T.Vector3(rnd(-1, 1), 0, rnd(-1, 1)).multiplyScalar(0.06 * H);
    const trunk = []; const nT = lod ? 4 : 8;
    for (let k = 0; k <= nT; k++) { const t = k / nT, p = new T.Vector3(lean.x * t * t + Math.sin(t * 5 + seed) * 0.05, t * trunkTop, lean.z * t * t); trunk.push({ p, r: def.tr * (1 - t * 0.35) * (1 + 0.3 * Math.exp(-t * 25)) }); }
    tube(bark, trunk, seg);
    const top = trunk[nT].p, topR = trunk[nT].r;
    function branch(start, dir, len, rad, level) {
      const pts = [], n = lod ? 3 : 5; let p = start.clone(), d = dir.clone();
      for (let k = 0; k <= n; k++) {
        pts.push({ p: p.clone(), r: rad * (1 - (k / n) * 0.6) });
        d.y += def.shape === 'umbrella' ? -0.05 : def.shape === 'pads' ? -0.08 : 0.03; d.x += rnd(-0.15, 0.15); d.z += rnd(-0.15, 0.15); d.normalize();
        p.addScaledVector(d, len / n);
      }
      tube(bark, pts, Math.max(4, seg - level * 2));
      const end = pts[n].p;
      if (level < (lod ? 1 : 2) && rad > 0.025) {
        const kids = def.forks ? 2 : 3;
        for (let c = 0; c < kids; c++) {
          const at = pts[Math.max(1, n - 1 - (c % 2))].p, a = rnd(0, 6.283);
          const nd = dir.clone().add(new T.Vector3(Math.cos(a), def.shape === 'umbrella' || def.shape === 'pads' ? rnd(-0.1, 0.3) : rnd(0.1, 0.6), Math.sin(a)).multiplyScalar(0.8)).normalize();
          branch(c === 0 ? end : at, nd, len * rnd(0.5, 0.7), rad * 0.55, level + 1);
        }
      } else tips.push({ p: end, d: d });
      if (level >= 1) tips.push({ p: pts[(n / 2) | 0].p, d: d });
    }
    if (def.br) {
      for (let k = 0; k < def.br; k++) {
        const a = (k / def.br) * 6.283 + rnd(-0.3, 0.3), elev = def.shape === 'umbrella' ? rnd(0.25, 0.55) : def.shape === 'vase' ? rnd(0.9, 1.4) : def.shape === 'pads' ? rnd(0.0, 0.35) : rnd(0.5, 1.0);
        const at = def.shape === 'column' ? H * (0.25 + 0.6 * (k / def.br)) : trunkTop * rnd(0.8, 1.0);
        const st = new T.Vector3(top.x * (at / trunkTop), at, top.z * (at / trunkTop));
        const dir = new T.Vector3(Math.cos(a), elev, Math.sin(a)).normalize();
        branch(st, dir, def.shape === 'column' ? crownR * 1.2 : crownR * rnd(0.75, 1.0), topR * 0.6, 0);
      }
      // leader
      if (def.shape !== 'umbrella') branch(top, new T.Vector3(0, 1, 0), (H - trunkTop) * 0.7, topR * 0.55, 1);
    }
    if (def.leaf) {
      const tex = drawLeafCluster(def, (seed % 3) + 1), tints = [[1, 1, 1], [0.92, 1, 0.9], [1.05, 1.02, 0.95], [0.95, 0.95, 1]];
      const count = Math.round((lod ? 70 : 420) * (def.density || 1) * (H / 9) ** 0.6);
      const size0 = (lod ? 1.9 : 1.05) * Math.max(0.6, crownR / 3.4) * (def.leaf === 'needle' ? 0.8 : 1);
      for (let i = 0; i < count; i++) {
        let p;
        if (def.shape === 'column') { const t = r(), a = r() * 6.283, rr = (crownR) * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.08)) * (0.75 + 0.25 * r()); p = new T.Vector3(Math.cos(a) * rr, H * (0.12 + 0.86 * t), Math.sin(a) * rr); }
        else if (def.shape === 'pads' && tips.length) { const tp = tips[(r() * tips.length) | 0]; p = tp.p.clone().add(new T.Vector3(rnd(-0.6, 0.6), rnd(-0.08, 0.18), rnd(-0.6, 0.6))); }
        else {
          const tp = tips.length ? tips[(r() * tips.length) | 0] : { p: cc };
          const u = r(), v = r(), th = u * 6.283, ph = Math.acos(2 * v - 1), rr = Math.cbrt(r());
          const s = new T.Vector3(Math.sin(ph) * Math.cos(th) * crownR, Math.cos(ph) * crownH * 0.5, Math.sin(ph) * Math.sin(th) * crownR).multiplyScalar(0.25 + 0.75 * rr);
          if (def.shape === 'umbrella' && s.y < -crownH * 0.15) s.y *= 0.3;
          p = r() < 0.6 ? tp.p.clone().add(new T.Vector3(rnd(-0.7, 0.7), rnd(-0.4, 0.5), rnd(-0.7, 0.7)).multiplyScalar(crownR * 0.35)) : cc.clone().add(s);
        }
        const out = p.clone().sub(cc); out.y *= 0.8; const dist = out.length() / Math.max(crownR, crownH * 0.5);
        const crownN = out.lengthSq() > 1e-4 ? out.clone().normalize() : new T.Vector3(0, 1, 0); crownN.y = crownN.y * 0.7 + 0.3; crownN.normalize();
        const facing = crownN.clone().add(new T.Vector3(rnd(-0.6, 0.6), rnd(-0.3, 0.6), rnd(-0.6, 0.6))).normalize();
        if (def.shape === 'pads') facing.set(rnd(-0.2, 0.2), 1, rnd(-0.2, 0.2)).normalize();
        const ao = clamp(0.42 + dist * 0.5 + (p.y - cc.y) / (crownH * 2), 0.38, 1.08);
        card(leaves, p, size0 * rnd(0.75, 1.25), facing, rnd(0, 6.283), crownN, ao, tints[(r() * 4) | 0]);
      }
      return { parts: [{ geo: bark.geo(), mat: barkMaterial(def.bark) }, { geo: leaves.geo(), mat: leafMaterial(tex, def.leaf + def.colors.join() + ((seed % 3) + 1)) }], H, R: crownR };
    }
    return { parts: [{ geo: bark.geo(), mat: barkMaterial(def.bark) }], H, R: crownR };
  }

  // ----------------------------------------------------------- palms
  function buildPalm(def, seed, lod) {
    const r = rng(seed * 4241 + 5), rnd = (a, b) => a + (b - a) * r();
    const H = (def.h[0] + def.h[1]) / 2, bark = new Builder(), fr = new Builder(), extra = new Builder(), seg = lod ? 6 : 12;
    const lean = (def.lean || 0.03) * H, la = rnd(0, 6.283), pts = [], n = lod ? 5 : 12;
    for (let k = 0; k <= n; k++) { const t = k / n, bend = lean * t * t; pts.push({ p: new T.Vector3(Math.cos(la) * bend, t * H, Math.sin(la) * bend), r: def.tr * (1 + (def.bulge ? 0.35 * Math.exp(-((t - 0.12) ** 2) / 0.01) : 0) + (k === 0 ? 0.3 : 0) - t * 0.18) }); }
    tube(bark, pts, seg, 1);
    const top = pts[n].p.clone();
    if (def.crownshaft) { const cs = []; for (let k = 0; k <= 4; k++) cs.push({ p: top.clone().add(new T.Vector3(0, k * 0.4, 0)), r: def.tr * (0.95 - k * 0.08) }); tube(extra, cs, seg); top.y += 1.6; }
    const nf = lod ? Math.round(def.fronds * 0.6) : def.fronds, tex = frondTexture(def);
    for (let f = 0; f < nf; f++) {
      const a = (f / nf) * 6.283 + rnd(-0.2, 0.2), tier = f % 3, L = def.frondL * rnd(0.85, 1.1) * (tier === 2 ? 0.8 : 1);
      const elev = tier === 0 ? rnd(0.5, 0.9) : tier === 1 ? rnd(0.1, 0.4) : rnd(-0.3, 0.0), droop = def.fan ? 0.15 : 0.55;
      const dir = new T.Vector3(Math.cos(a), 0, Math.sin(a)), side = new T.Vector3(-Math.sin(a), 0, Math.cos(a));
      if (def.fan) {                                    // petiole + pleated, drooping fan blade
        const pl = L * 0.55, tip = new T.Vector3(top.x, top.y, top.z).addScaledVector(dir, Math.cos(elev) * pl); tip.y += Math.sin(elev) * pl;
        tube(extra, [{ p: top.clone(), r: 0.025 }, { p: tip.clone(), r: 0.015 }], 4);
        const nrm = dir.clone().multiplyScalar(Math.sin(0.5 + elev * 0.6)).setY(Math.cos(0.5 + elev * 0.6)).normalize(), t1 = side.clone(), t2 = nrm.clone().cross(t1).normalize();
        const R = L * 0.55, segA = lod ? 10 : 22, segR = lod ? 2 : 4, b0 = fr.p.length / 3, span = Math.PI * 1.5;
        for (let j = 0; j <= segR; j++) for (let k = 0; k <= segA; k++) {
          const rr = (j / segR) * R, a = -span / 2 + (k / segA) * span, pleat = (k % 2 ? 1 : -1) * 0.05 * R * (j / segR);
          const p = tip.clone().addScaledVector(t1, Math.sin(a) * rr).addScaledVector(t2, Math.cos(a) * rr).addScaledVector(nrm, pleat - 0.35 * R * (j / segR) ** 2);
          const ao = 0.55 + 0.45 * (j / segR); fr.vert(p.x, p.y, p.z, nrm.x, nrm.y, nrm.z, 0.5 + 0.5 * (j / segR) * Math.sin(a), 0.5 + 0.5 * (j / segR) * Math.cos(a), ao, ao, ao);
        }
        for (let j = 0; j < segR; j++) for (let k = 0; k < segA; k++) { const q = b0 + j * (segA + 1) + k; fr.i.push(q, q + segA + 1, q + 1, q + 1, q + segA + 1, q + segA + 2); }
        continue;
      }
      const steps = lod ? 4 : 9, base = fr.p.length / 3, wMax = L * 0.16;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, along = L * t, y = top.y + Math.sin(elev) * along - droop * along * t * (def.fan ? 0.3 : 1);
        const c = new T.Vector3(top.x, 0, top.z).addScaledVector(dir, Math.cos(elev) * along); c.y = y;
        const w = def.fan ? wMax * Math.min(1, t * 1.4) : wMax * Math.sin(Math.min(1, t * 1.1 + 0.05) * Math.PI) * 0.9;
        const fold = def.fan ? 0.02 : w * 0.25, nrm = new T.Vector3(0, 1, 0).addScaledVector(dir, -0.2).normalize();
        const ao = 0.6 + 0.4 * t;
        fr.vert(c.x - side.x * w, c.y - fold, c.z - side.z * w, nrm.x, nrm.y, nrm.z, 0, t, ao, ao, ao);
        fr.vert(c.x, c.y + fold * 0.6, c.z, nrm.x, nrm.y, nrm.z, 0.5, t, ao, ao, ao);
        fr.vert(c.x + side.x * w, c.y - fold, c.z + side.z * w, nrm.x, nrm.y, nrm.z, 1, t, ao, ao, ao);
      }
      for (let k = 0; k < steps; k++) { const a0 = base + k * 3; fr.i.push(a0, a0 + 3, a0 + 1, a0 + 1, a0 + 3, a0 + 4, a0 + 1, a0 + 4, a0 + 2, a0 + 2, a0 + 4, a0 + 5); }
    }
    if (def.nuts && !lod) for (let i = 0; i < 7; i++) { const a = rnd(0, 6.283); const s = new T.SphereGeometry(0.11, 8, 6); s.translate(top.x + Math.cos(a) * 0.25, top.y - 0.35 - r() * 0.2, top.z + Math.sin(a) * 0.25); mergeInto(extra, s, [0.42, 0.36, 0.14]); }
    const parts = [{ geo: bark.geo(), mat: barkMaterial(def.bark) }, { geo: fr.geo(), mat: leafMaterial(tex, 'frond' + def.colors.join() + !!def.fan) }];
    const eg = extra.geo(); if (eg) parts.push({ geo: eg, mat: def.crownshaft ? plainMat(0x6f8f4a, 0.5) : plainMat(0x6a5a32, 0.6) });
    return { parts, H: top.y, R: def.frondL };
  }
  function mergeInto(b, geo, col = [1, 1, 1]) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    const base = b.p.length / 3;
    for (let i = 0; i < p.count; i++) b.vert(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0, col[0], col[1], col[2]);
    for (let i = 0; i < p.count; i++) b.i.push(base + i);
  }

  // ----------------------------------------------------------- bamboo clump
  function buildBamboo(def, seed, lod) {
    const r = rng(seed * 313 + 1), rnd = (a, b) => a + (b - a) * r(), H = (def.h[0] + def.h[1]) / 2;
    const bark = new Builder(), leaves = new Builder(), tex = drawLeafCluster({ leaf: 'narrow', colors: def.colors }, seed % 3 + 1);
    const n = lod ? 8 : def.culms;
    for (let c = 0; c < n; c++) {
      const a = rnd(0, 6.283), d = rnd(0, 0.45), h = H * rnd(0.7, 1.05), tilt = new T.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(rnd(0.04, 0.16));
      const pts = []; for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push({ p: new T.Vector3(Math.cos(a) * d + tilt.x * h * t * t, h * t, Math.sin(a) * d + tilt.z * h * t * t), r: def.tr * (1 - t * 0.5) }); }
      tube(bark, pts, lod ? 4 : 7);
      const cnt = lod ? 6 : 16;
      for (let i = 0; i < cnt; i++) { const t = 0.45 + 0.55 * r(), p = pts[0].p.clone().lerp(pts[6].p, t).add(new T.Vector3(rnd(-0.5, 0.5), 0, rnd(-0.5, 0.5))); const nn = new T.Vector3(p.x, 0.6, p.z).normalize(); card(leaves, p, (lod ? 1.3 : 0.85) * rnd(0.8, 1.2), nn.clone().add(new T.Vector3(rnd(-1, 1), 0, rnd(-1, 1))).normalize(), rnd(0, 6.28), nn, 0.55 + t * 0.5, [1, 1, 1]); }
    }
    return { parts: [{ geo: bark.geo(), mat: barkMaterial('bamboo') }, { geo: leaves.geo(), mat: leafMaterial(tex, 'bamboo' + (seed % 3 + 1)) }], H, R: 0.9 };
  }

  // ----------------------------------------------------------- shrubs & ground plants
  function buildShrub(def, seed) {
    const r = rng(seed * 211 + 3), rnd = (a, b) => a + (b - a) * r(), H = (def.h[0] + def.h[1]) / 2, Rr = def.shape === 'ball' ? H * 0.55 : H * 0.75;
    const leaves = new Builder(), core = new Builder(), tex = drawLeafCluster(def, seed % 3 + 1), cnt = def.shape === 'ball' ? 90 : 60;
    const c0 = new T.Vector3(0, def.shape === 'ball' ? Rr : H * 0.45, 0);
    for (let i = 0; i < cnt; i++) {
      const u = r(), v = r(), th = u * 6.283, ph = Math.acos(2 * v - 1);
      const s = new T.Vector3(Math.sin(ph) * Math.cos(th) * Rr, Math.cos(ph) * (def.shape === 'ball' ? Rr : H * 0.5), Math.sin(ph) * Math.sin(th) * Rr);
      if (s.y < -c0.y * 0.9) s.y = -c0.y * 0.9 + r() * 0.1;
      const n = s.clone().normalize(), p = c0.clone().add(s.multiplyScalar(def.shape === 'ball' ? 0.92 : rnd(0.6, 1)));
      card(leaves, p, (def.shape === 'ball' ? 0.42 : 0.55) * H * rnd(0.8, 1.3) / 0.9, n.clone().add(new T.Vector3(rnd(-0.3, 0.3), rnd(-0.3, 0.3), rnd(-0.3, 0.3))).normalize(), rnd(0, 6.28), n, clamp(0.55 + (p.y / H) * 0.5, 0.5, 1.05), [1, 1, 1]);
    }
    const ball = new T.SphereGeometry(Rr * 0.85, 10, 8); ball.scale(1, def.shape === 'ball' ? 1 : (H * 0.45) / Rr, 1); ball.translate(0, c0.y, 0); mergeInto(core, ball, [0.55, 0.6, 0.5]);
    return { parts: [{ geo: core.geo(), mat: leafCoreMat(def.colors[0]) }, { geo: leaves.geo(), mat: leafMaterial(tex, 'shrub' + def.colors.join() + (def.flowers || []).join() + (seed % 3 + 1)) }], H, R: Rr };
  }
  function leafCoreMat(hex) { return memo('core:' + hex, () => { const m = new T.MeshStandardMaterial({ color: new T.Color(hex).convertSRGBToLinear().multiplyScalar(0.55), roughness: 0.9, vertexColors: true }); m.envMapIntensity = 0.3; return m; }); }
  function buildGround(def, seed) {
    const r = rng(seed * 101 + 7), rnd = (a, b) => a + (b - a) * r(), H = (def.h[0] + def.h[1]) / 2;
    const b = new Builder(), fl = new Builder(), col = new T.Color(), parts = [];
    if (def.blades) {                                         // grasses: curved tapered ribbons
      for (let i = 0; i < def.blades; i++) {
        const a = rnd(0, 6.283), lean = rnd(0.15, 0.6), h = H * rnd(0.6, 1.1), base = b.p.length / 3, wid = def.h[1] > 0.5 ? 0.012 : 0.006, st = 5;
        col.set(def.colors[i % def.colors.length]).convertSRGBToLinear();
        for (let k = 0; k <= st; k++) {
          const t = k / st, x = Math.cos(a) * (0.04 + lean * h * t * t * 0.6), z = Math.sin(a) * (0.04 + lean * h * t * t * 0.6), y = h * t * (1 - lean * t * 0.3), w = wid * (1 - t);
          const k2 = 0.5 + 0.6 * t, nx = Math.cos(a) * 0.3, nz = Math.sin(a) * 0.3;
          b.vert(x - Math.sin(a) * w, y, z + Math.cos(a) * w, nx, 1, nz, 0, t, col.r * k2, col.g * k2, col.b * k2);
          b.vert(x + Math.sin(a) * w, y, z - Math.cos(a) * w, nx, 1, nz, 1, t, col.r * k2, col.g * k2, col.b * k2);
        }
        for (let k = 0; k < st; k++) { const q = base + k * 2; b.i.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
        if (def.plume && i % 3 === 0) { const s = new T.ConeGeometry(0.025, 0.22, 5); s.rotateX(Math.PI); s.translate(Math.cos(a) * (0.04 + lean * h * 0.6), h * (1 - lean * 0.3) + 0.08, Math.sin(a) * (0.04 + lean * h * 0.6)); mergeInto(fl, s, [1, 1, 1]); }
      }
      parts.push({ geo: b.geo(), mat: memo('bladeMat', () => { const m = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.8 }); m.envMapIntensity = 0.35; return m; }) });
      if (def.plume) parts.push({ geo: fl.geo(), mat: plainMat(def.plume, 0.9) });
      return { parts, H, R: H * 0.5 };
    }
    if (def.lotus || def.lily) return buildAquatic(def, seed);
    if (def.papyrus) {
      for (let i = 0; i < 14; i++) {
        const a = rnd(0, 6.283), d = rnd(0, 0.2), h = H * rnd(0.7, 1.1), tip = new T.Vector3(Math.cos(a) * (d + 0.15), h, Math.sin(a) * (d + 0.15));
        tube(b, [{ p: new T.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d), r: 0.008 }, { p: tip, r: 0.005 }], 4);
        for (let k = 0; k < 18; k++) { const aa = (k / 18) * 6.283; tube(fl, [{ p: tip, r: 0.003 }, { p: tip.clone().add(new T.Vector3(Math.cos(aa) * 0.2, 0.05 - (k % 3) * 0.04, Math.sin(aa) * 0.2)), r: 0.002 }], 3); }
      }
      parts.push({ geo: b.geo(), mat: plainMat(0x5f8a3a, 0.7) }, { geo: fl.geo(), mat: plainMat(0x7a9a46, 0.8) });
      return { parts, H, R: 0.4 };
    }
    // flower beds, herbs, ferns: leaf-cluster cards around a low mound
    const d2 = Object.assign({}, def, { leaf: def.fern ? 'narrow' : def.needle ? 'needle' : def.herb ? 'oval' : 'oval', flowers: def.flowers });
    const tex = drawLeafCluster(d2, seed % 3 + 1), cnt = def.fern ? 14 : 18;
    for (let i = 0; i < cnt; i++) {
      const a = rnd(0, 6.283), rr = Math.sqrt(r()) * 0.32, p = new T.Vector3(Math.cos(a) * rr, H * rnd(0.35, 0.8), Math.sin(a) * rr);
      const n = new T.Vector3(p.x, 0.9, p.z).normalize();
      card(b, p, H * rnd(0.9, 1.3) + 0.12, n.clone().add(new T.Vector3(rnd(-0.8, 0.8), 0, rnd(-0.8, 0.8))).normalize(), rnd(0, 6.28), n, 0.6 + p.y / H * 0.4, [1, 1, 1]);
    }
    if (def.spikes) for (let i = 0; i < 26; i++) { const a = rnd(0, 6.283), rr = Math.sqrt(r()) * 0.3, s = new T.CylinderGeometry(0.012, 0.016, 0.14, 5); s.translate(Math.cos(a) * rr, H + rnd(0, 0.12), Math.sin(a) * rr); mergeInto(fl, s, [1, 1, 1]); }
    parts.push({ geo: b.geo(), mat: leafMaterial(tex, 'g' + def.colors.join() + (def.flowers || []).join() + def.fern + (seed % 3 + 1)) });
    if (def.spikes) parts.push({ geo: fl.geo(), mat: plainMat(def.flowers[0], 0.8) });
    return { parts, H, R: 0.35 };
  }
  function buildAquatic(def, seed) {
    const r = rng(seed * 59 + 11), rnd = (a, b) => a + (b - a) * r(), pads = new Builder(), stems = new Builder(), petals = new Builder(), pod = new Builder();
    const pad = (cx, cy, cz, R, tiltX, tiltZ, col, notch) => {
      const base = pads.p.length / 3, seg = 20, k = 0.85 + r() * 0.25;
      pads.vert(cx, cy + (notch ? 0 : R * 0.08), cz, 0, 1, 0, 0.5, 0.5, col.r * k, col.g * k, col.b * k);
      for (let s = 0; s <= seg; s++) {
        let a = (s / seg) * 6.283; if (notch) a = 0.25 + (s / seg) * (6.283 - 0.5);
        const x = Math.cos(a) * R, z = Math.sin(a) * R, y = (notch ? 0.005 : -R * 0.06 + Math.sin(a * 6) * R * 0.03) + x * tiltX + z * tiltZ;
        pads.vert(cx + x, cy + y, cz + z, 0, 1, 0, 0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5, col.r * k * 1.1, col.g * k * 1.1, col.b * k * 1.1);
      }
      for (let s = 0; s < seg; s++) pads.i.push(base, base + s + 2, base + s + 1);
    };
    const flower = (cx, cy, cz, s, hex, open) => {
      const c = new T.Color(hex).convertSRGBToLinear();
      for (let ring = 0; ring < 2; ring++) for (let i = 0; i < (ring ? 8 : 7); i++) {
        const a = (i / (ring ? 8 : 7)) * 6.283 + ring * 0.3, tilt = (ring ? 0.75 : 0.35) * open, g = new T.SphereGeometry(s * 0.5, 6, 5, 0, 6.283, 0, Math.PI / 2);
        g.scale(0.42, 1, 0.22); g.rotateX(-Math.PI / 2 + 0.0); g.rotateX(tilt); g.translate(0, 0, 0); g.rotateY(-a + Math.PI / 2); g.translate(cx, cy, cz);
        mergeInto(petals, g, [c.r * (ring ? 1 : 0.92), c.g * (ring ? 1 : 0.9), c.b]);
      }
      const p = new T.CylinderGeometry(s * 0.18, s * 0.13, s * 0.15, 10); p.translate(cx, cy + s * 0.1, cz); mergeInto(pod, p, [0.85, 0.8, 0.35]);
    };
    const n = def.lotus ? 7 : 9;
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.283), d = rnd(0.1, 0.9), x = Math.cos(a) * d, z = Math.sin(a) * d, col = new T.Color(def.colors[i % def.colors.length]).convertSRGBToLinear();
      if (def.lotus && i % 2 === 0) { const h = rnd(0.3, 1.0); tube(stems, [{ p: new T.Vector3(x, -0.3, z), r: 0.008 }, { p: new T.Vector3(x * 1.05, h, z * 1.05), r: 0.006 }], 4); pad(x * 1.05, h, z * 1.05, rnd(0.18, 0.3), rnd(-0.3, 0.3), rnd(-0.3, 0.3), col, false); }
      else pad(x, 0.01, z, def.lotus ? rnd(0.16, 0.26) : rnd(0.1, 0.17), 0, 0, col, true);
    }
    const nf = def.lotus ? 3 : 3;
    for (let i = 0; i < nf; i++) {
      const a = rnd(0, 6.283), d = rnd(0.1, 0.6), x = Math.cos(a) * d, z = Math.sin(a) * d, h = def.lotus ? rnd(0.5, 1.1) : 0.03, s = def.lotus ? 0.2 : 0.09;
      if (def.lotus) tube(stems, [{ p: new T.Vector3(x, -0.3, z), r: 0.006 }, { p: new T.Vector3(x, h, z), r: 0.005 }], 4);
      flower(x, h, z, s, def.flowers[i % def.flowers.length], def.lotus && i === 2 ? 0.25 : 1);
    }
    const padMat = memo('padMat', () => { const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: T.DoubleSide }); m.envMapIntensity = 0.6; return m; });
    const parts = [{ geo: pads.geo(), mat: padMat }, { geo: petals.geo(), mat: memo('petal', () => { const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: T.DoubleSide }); return m; }) }, { geo: pod.geo(), mat: memo('pod', () => new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })) }];
    const sg = stems.geo(); if (sg) parts.push({ geo: sg, mat: plainMat(0x5a7a3a, 0.7) });
    return { parts: parts.filter(p => p.geo), H: def.lotus ? 1.1 : 0.05, R: 1 };
  }

  function proto(species, variant, lod) {
    const def = SPECIES[species]; if (!def) throw new Error('Unknown plant species ' + species);
    const v = variant % 3, useLod = (def.kind === 'tree' || def.kind === 'palm' || def.kind === 'bamboo') && lod;
    return memo(`proto:${species}:${v}:${useLod ? 1 : 0}`, () => {
      const seed = v * 31 + species.length * 7 + species.charCodeAt(species.length - 1);
      const P = def.kind === 'tree' ? buildTree(def, seed, useLod) : def.kind === 'palm' ? buildPalm(def, seed, useLod) : def.kind === 'bamboo' ? buildBamboo(def, seed, useLod) : def.kind === 'shrub' ? buildShrub(def, seed) : buildGround(def, seed);
      P.parts = P.parts.filter(p => p.geo); return P;
    });
  }
  const H0 = s => { const d = SPECIES[s]; return (d.h[0] + d.h[1]) / 2; };

  // ================================================================ HEDGE (parametric)
  function hedge(L, W, H, { colors = ['#2f5a22', '#3d6a2a', '#4d7b32'], seed = 1 } = {}) {
    const key = `hedge:${L.toFixed(1)}:${W.toFixed(2)}:${H.toFixed(2)}:${colors.join()}`;
    const P = memo(key, () => {
      const r = rng(seed + Math.round(L * 10)), b = new Builder(), tex = drawLeafCluster({ leaf: 'small', colors }, 2);
      const area = 2 * L * H + 2 * W * H + L * W, n = Math.min(2400, Math.round(area * 26)), faces = [[L * H, 0], [L * H, 1], [W * H, 2], [W * H, 3], [L * W, 4]], tot = faces.reduce((a, f) => a + f[0], 0);
      for (let i = 0; i < n; i++) {
        let x = r() * tot, f = 0; for (; f < 4 && x > faces[f][0]; f++) x -= faces[f][0];
        let p, nn; const jitter = 0.04 * (r() - 0.5);
        if (f === 0 || f === 1) { const s = f === 0 ? 1 : -1; p = new T.Vector3((r() - 0.5) * L, r() * H * 0.97, s * (W / 2 + jitter)); nn = new T.Vector3(0, 0.25, s); }
        else if (f === 2 || f === 3) { const s = f === 2 ? 1 : -1; p = new T.Vector3(s * (L / 2 + jitter), r() * H * 0.97, (r() - 0.5) * W); nn = new T.Vector3(s, 0.25, 0); }
        else { p = new T.Vector3((r() - 0.5) * L, H + jitter, (r() - 0.5) * W); nn = new T.Vector3(0, 1, 0); }
        nn.normalize();
        const ao = 0.55 + (p.y / H) * 0.5;
        card(b, p, 0.32 + r() * 0.12, nn.clone().add(new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.8)).normalize(), r() * 6.28, nn, ao, [1, 1, 1]);
      }
      const core = new T.BoxGeometry(L - 0.06, H - 0.04, W - 0.06); core.translate(0, H / 2 - 0.02, 0);
      const cc = new Builder(); mergeInto(cc, core, [0.6, 0.6, 0.6]);
      return [{ geo: cc.geo(), mat: leafCoreMat(colors[0]) }, { geo: b.geo(), mat: leafMaterial(tex, 'hedge' + colors.join()) }];
    });
    const g = new T.Group(); g.name = 'hedge';
    for (const p of P) { const m = new T.Mesh(p.geo, p.mat); m.castShadow = true; m.receiveShadow = true; if (p.mat.customDepthMaterial) m.customDepthMaterial = p.mat.customDepthMaterial; g.add(m); }
    g.userData.collider = { type: 'box', size: [L, H, W] };
    return g;
  }

  // ================================================================ MARKERS & FOREST
  function marker(species, { variant, seed = 0, scale = 1, height = null, rotY = null } = {}) {
    if (!SPECIES[species]) throw new Error('Unknown plant species ' + species);
    const o = new T.Object3D(); o.name = 'plant:' + species;
    const s = height ? height / H0(species) : scale;
    o.scale.setScalar(s); o.rotation.y = rotY != null ? rotY : ((seed * 2.399) % 6.283);
    o.userData.plant = { species, variant: variant != null ? variant : seed % 3 };
    return o;
  }
  function trunkRadius(species, scale = 1) { const d = SPECIES[species]; if (!d) return 0; return d.kind === 'tree' || d.kind === 'palm' ? (d.tr || 0.2) * 1.3 * scale : d.kind === 'bamboo' ? 0.45 * scale : d.kind === 'shrub' ? 0.35 * scale : 0; }

  function createForest({ scene, quality = 'high', lodDistance } = {}) {
    const root = new T.Group(); root.name = 'forest'; scene.add(root);
    const LODD = lodDistance || { high: 70, medium: 45, low: 28 }[quality] || 50, CELL = 40;
    const lists = new Map();   // key species|variant|cell -> { species, variant, mats:[Matrix4], pos:[Vector3], meshes:{hi:[], lo:[]} }
    let timer = 0, extra = [];
    function clear() { for (const L of lists.values()) for (const k of ['hi', 'lo']) for (const m of L.meshes[k]) { root.remove(m); m.dispose && m.dispose(); } lists.clear(); }
    function build() {
      for (const L of lists.values()) {
        const def = SPECIES[L.species], hasLod = def.kind === 'tree' || def.kind === 'palm' || def.kind === 'bamboo';
        const center = new T.Vector3(); L.pos.forEach(p => center.add(p)); center.divideScalar(L.pos.length);
        let rad = 0; L.pos.forEach((p, i) => { rad = Math.max(rad, p.distanceTo(center) + (proto(L.species, L.variant, false).R + proto(L.species, L.variant, false).H) * L.scale[i]); });
        for (const lvl of hasLod ? ['hi', 'lo'] : ['hi']) {
          const P = proto(L.species, L.variant, lvl === 'lo');
          for (const part of P.parts) {
            const g = new T.BufferGeometry(); for (const k in part.geo.attributes) g.setAttribute(k, part.geo.attributes[k]); g.setIndex(part.geo.index);
            g.boundingSphere = new T.Sphere(center.clone(), rad); g.boundingBox = null;
            const im = new T.InstancedMesh(g, part.mat, L.mats.length); im.castShadow = def.kind !== 'ground' && def.kind !== 'aquatic'; im.receiveShadow = true;
            im.instanceMatrix.setUsage(T.DynamicDrawUsage); im.count = 0; im.name = `${L.species}#${L.variant}:${lvl}`;
            if (part.mat.customDepthMaterial) im.customDepthMaterial = part.mat.customDepthMaterial;
            g.computeBoundingSphere = () => {}; root.add(im); L.meshes[lvl].push(im);
          }
        }
        L.hasLod = hasLod; assign(L, null);
      }
    }
    function assign(L, cam) {
      const hi = [], lo = [];
      L.pos.forEach((p, i) => { if (!L.hasLod || !cam || p.distanceTo(cam) < LODD * Math.max(0.6, L.scale[i])) hi.push(i); else lo.push(i); });
      const put = (meshes, idx) => meshes.forEach(m => { idx.forEach((ii, k) => m.setMatrixAt(k, L.mats[ii])); m.count = idx.length; m.instanceMatrix.needsUpdate = true; });
      put(L.meshes.hi, hi); put(L.meshes.lo, lo);
    }
    function addEntry(species, variant, matrix) {
      const pos = new T.Vector3().setFromMatrixPosition(matrix), cell = `${Math.floor(pos.x / CELL)}:${Math.floor(pos.z / CELL)}`, key = `${species}|${variant % 3}|${cell}`;
      if (!lists.has(key)) lists.set(key, { species, variant: variant % 3, mats: [], pos: [], scale: [], meshes: { hi: [], lo: [] } });
      const L = lists.get(key); L.mats.push(matrix.clone()); L.pos.push(pos); L.scale.push(new T.Vector3().setFromMatrixScale(matrix).x);
    }
    function sync(sceneRoot) {
      clear(); sceneRoot.updateMatrixWorld(true);
      sceneRoot.traverse(o => { if (o.userData.plant && o.visible !== false) { let vis = true; for (let p = o; p; p = p.parent) if (p.visible === false) vis = false; if (vis) addEntry(o.userData.plant.species, o.userData.plant.variant, o.matrixWorld); } });
      extra.forEach(e => addEntry(e.species, e.variant, e.matrix));
      build();
    }
    function add(species, position, { variant = 0, scale = 1, rotY = 0 } = {}) { const m = new T.Matrix4().compose(position, new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), rotY), new T.Vector3(scale, scale, scale)); extra.push({ species, variant, matrix: m }); }
    function update(dt, camera) {
      windTime.value += dt; timer -= dt;
      if (timer > 0 || !camera) return; timer = 0.3;
      for (const L of lists.values()) if (L.hasLod) assign(L, camera.position);
    }
    function stats() { let inst = 0, draws = 0; for (const L of lists.values()) { inst += L.mats.length; draws += L.meshes.hi.length + L.meshes.lo.length; } return { instances: inst, instancedMeshes: draws, chunks: lists.size }; }
    return { root, sync, update, add, clear: () => { extra = []; clear(); }, stats };
  }

  // Standalone (non-instanced) plant for previews / GLB export.
  function createPlant(species, opts = {}) {
    const P = proto(species, opts.variant || 0, !!opts.lod), g = new T.Group(); g.name = 'plant:' + species;
    for (const p of P.parts) { const m = new T.Mesh(p.geo, p.mat); m.castShadow = true; m.receiveShadow = true; if (p.mat.customDepthMaterial) m.customDepthMaterial = p.mat.customDepthMaterial; g.add(m); }
    if (opts.height) g.scale.setScalar(opts.height / H0(species)); else if (opts.scale) g.scale.setScalar(opts.scale);
    return g;
  }

  global.Vegetation = {
    version: '1.0.0', species: SPECIES, list: () => Object.keys(SPECIES).map(k => ({ id: k, vi: SPECIES[k].vi, kind: SPECIES[k].kind, height: SPECIES[k].h })),
    marker, hedge, createForest, createPlant, proto, trunkRadius, windTime, barkMaterial, leafTexture: drawLeafCluster, defaultHeight: H0,
  };
})(window);
