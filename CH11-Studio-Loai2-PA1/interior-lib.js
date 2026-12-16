/*
 * interior-lib.js — shared PBR materials + furniture geometry for interior tours (three.js r128).
 *
 *   InteriorLib.materials   wood / lacquer / leather / fabric / metal / glass / crystal / bottle / ceramic / marble
 *   InteriorLib.geometry    roundedBlock, cushion, pillow, garment, worldUV
 *   InteriorLib.contactShadow(object, parent, floorY)
 *   InteriorLib.createInteriorEnvironment(renderer)   HDR equirect -> PMREM
 *   InteriorLib.upgrade(root, rules)                  material/geometry remap pass for an existing scene
 *
 * Every texture is generated procedurally (no network), tileable, and returned as a PBR set:
 * base colour (sRGB), normal, roughness (G channel) and ambient occlusion (R channel, needs uv2).
 * UVs are in metres (see geometry.worldUV), so `scale` arguments below are metres per texture tile.
 * r128 note: MeshPhysicalMaterial supports transmission + ior; thickness/attenuation are set for
 * forward compatibility (r130+) and approximated here with tint + transmission amount.
 */
(function (global) {
  'use strict';
  const T = THREE;
  let maxAniso = 8;
  const cache = new Map();
  const memo = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };

  // ---------------------------------------------------------------- noise
  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  // Tileable value noise lattice of Px × Py cells, sampled with u,v in [0,1).
  function lattice(seed, Px, Py) {
    return memo(`n${seed}:${Px}:${Py}`, () => {
      const r = rng(seed), g = new Float32Array(Px * Py);
      for (let i = 0; i < g.length; i++) g[i] = r();
      return (u, v) => {
        let x = u * Px, y = v * Py;
        x = ((x % Px) + Px) % Px; y = ((y % Py) + Py) % Py;
        const xi = x | 0, yi = y | 0, xf = x - xi, yf = y - yi;
        const x1 = (xi + 1) % Px, y1 = (yi + 1) % Py;
        const a = g[yi * Px + xi], b = g[yi * Px + x1], c = g[y1 * Px + xi], d = g[y1 * Px + x1];
        const s = xf * xf * (3 - 2 * xf), t = yf * yf * (3 - 2 * yf);
        return a + (b - a) * s + (c - a) * t + (a - b - c + d) * s * t;
      };
    });
  }
  // Fractal noise (0..1), anisotropic base frequency fx × fy, tileable.
  function fbm(seed, u, v, fx, fy, oct = 4) {
    let sum = 0, amp = 0.5, norm = 0;
    for (let o = 0; o < oct; o++) {
      const k = 1 << o;
      sum += amp * lattice(seed + o * 101, fx * k, fy * k)(u, v);
      norm += amp; amp *= 0.5;
    }
    return sum / norm;
  }
  const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
  const hexRGB = hex => [(hex >> 16 & 255), (hex >> 8 & 255), (hex & 255)];

  // ---------------------------------------------------------------- PBR set builder
  // fn(u, v) -> [r, g, b, height(0..1), roughness(0..1), ao(0..1)]
  function pbrSet(key, W, H, fn, { normalStrength = 2, repeat = [1, 1], wrap = true } = {}) {
    return memo('pbr:' + key, () => {
      const n = W * H, col = new Uint8ClampedArray(n * 4), hgt = new Float32Array(n);
      const rough = new Uint8ClampedArray(n * 4), ao = new Uint8ClampedArray(n * 4), nrm = new Uint8ClampedArray(n * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, o = fn(x / W, y / H);
        col[i * 4] = o[0]; col[i * 4 + 1] = o[1]; col[i * 4 + 2] = o[2]; col[i * 4 + 3] = 255;
        hgt[i] = o[3];
        const r = o[4] * 255; rough[i * 4] = rough[i * 4 + 1] = rough[i * 4 + 2] = r; rough[i * 4 + 3] = 255;
        const a = o[5] * 255; ao[i * 4] = ao[i * 4 + 1] = ao[i * 4 + 2] = a; ao[i * 4 + 3] = 255;
      }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const xl = (x - 1 + W) % W, xr = (x + 1) % W, yu = (y - 1 + H) % H, yd = (y + 1) % H;
        const dx = (hgt[y * W + xr] - hgt[y * W + xl]) * normalStrength;
        const dy = (hgt[yd * W + x] - hgt[yu * W + x]) * normalStrength;
        const len = Math.hypot(dx, dy, 1), i = (y * W + x) * 4;
        nrm[i] = (-dx / len * 0.5 + 0.5) * 255; nrm[i + 1] = (dy / len * 0.5 + 0.5) * 255; nrm[i + 2] = (1 / len * 0.5 + 0.5) * 255; nrm[i + 3] = 255;
      }
      const tex = (data, srgb) => {
        const c = document.createElement('canvas'); c.width = W; c.height = H;
        c.getContext('2d').putImageData(new ImageData(data, W, H), 0, 0);
        const t = new T.CanvasTexture(c);
        if (srgb) t.encoding = T.sRGBEncoding;
        if (wrap) t.wrapS = t.wrapT = T.RepeatWrapping;
        t.repeat.set(repeat[0], repeat[1]);
        t.anisotropy = maxAniso;
        return t;
      };
      return { map: tex(col, true), normalMap: tex(nrm), roughnessMap: tex(rough), aoMap: tex(ao) };
    });
  }
  // Normal map from any greyscale canvas (e.g. an existing bump canvas).
  function normalFromCanvas(canvas, strength = 2, repeat = [1, 1]) {
    const W = canvas.width, H = canvas.height, src = canvas.getContext('2d').getImageData(0, 0, W, H).data;
    const h = i => src[i * 4] / 255, out = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = (h(y * W + (x + 1) % W) - h(y * W + (x - 1 + W) % W)) * strength;
      const dy = (h(((y + 1) % H) * W + x) - h(((y - 1 + H) % H) * W + x)) * strength;
      const len = Math.hypot(dx, dy, 1), i = (y * W + x) * 4;
      out[i] = (-dx / len * 0.5 + 0.5) * 255; out[i + 1] = (dy / len * 0.5 + 0.5) * 255; out[i + 2] = (1 / len * 0.5 + 0.5) * 255; out[i + 3] = 255;
    }
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    c.getContext('2d').putImageData(new ImageData(out, W, H), 0, 0);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = maxAniso;
    return t;
  }

  function physical(params, set, envI) {
    const m = new T.MeshPhysicalMaterial(Object.assign({}, set || {}, params));
    if (set && set.normalMap) m.normalScale = new T.Vector2(1, 1);
    if (set && set.aoMap) m.aoMapIntensity = params.aoMapIntensity != null ? params.aoMapIntensity : 1;
    m.userData.envI = envI; m.envMapIntensity = envI;
    m.userData.lib = true;
    return m;
  }

  // ---------------------------------------------------------------- material presets
  const WOOD = {
    walnut:       { dark: [62, 42, 30], light: [118, 84, 58], seed: 11, figure: 1.0 },
    smokedWalnut: { dark: [40, 29, 23], light: [86, 63, 47], seed: 23, figure: 0.9 },
    oakHoney:     { dark: [112, 80, 52], light: [166, 124, 84], seed: 37, figure: 0.6 },
    oakPale:      { dark: [196, 172, 140], light: [232, 218, 194], seed: 41, figure: 0.25, ring: 0.035, fine: 0.08, warp: 0.45 },   // melamine light oak: soft, low-contrast grain
  };
  // Veneer: grain runs along V (vertical on fronts, along the long side on tops). Tile = 0.5 m × 2.0 m.
  function wood(kind = 'walnut', opts = {}) {
    const P = WOOD[kind];
    return memo(`wood:${kind}:${opts.clearcoat || 0}`, () => {
      const set = pbrSet(`wood-${kind}`, 512, 1024, (u, v) => {
        const warp = fbm(P.seed, u, v, 3, 1, 3);
        const fine = fbm(P.seed + 3, u, v, 48, 2, 3);
        const ring = Math.sin((u * 11 + warp * 6 + fine * 1.5 + Math.sin(v * 6.283) * 0.3) * 6.283);
        const cathedral = smooth(0.6, 1, Math.abs(Math.sin((u * 4 + warp * 3.5 - v * 0.5) * 3.1416))) * P.figure;
        const pores = smooth(0.62, 0.8, fbm(P.seed + 7, u, v, 160, 6, 2));
        const tone = clamp(0.5 + ring * (P.ring ?? 0.1) + (fine - 0.5) * (P.fine ?? 0.3) + (warp - 0.5) * (P.warp ?? 0.7) - cathedral * 0.15 - pores * 0.1);
        const c = [0, 1, 2].map(k => mix(P.dark[k], P.light[k], tone));
        return [c[0], c[1], c[2], 0.6 - pores * 0.5 + ring * 0.05, clamp(0.38 + pores * 0.18 + (1 - tone) * 0.06), 1 - pores * 0.3];
      }, { normalStrength: 1.4, repeat: [2, 0.5] });
      return physical({ roughness: 1, metalness: 0, clearcoat: opts.clearcoat || 0.15, clearcoatRoughness: 0.45 }, set, 0.55);
    });
  }
  // Matte sprayed MDF (orange-peel micro texture, ±1.5% tone drift). Tile = 0.5 m.
  function lacquer(hex, opts = {}) {
    return memo(`lacq:${hex}:${opts.gloss || 0}`, () => {
      const base = hexRGB(hex), seed = hex % 997;
      const set = pbrSet(`lacq-${hex}`, 256, 256, (u, v) => {
        const peel = fbm(seed, u, v, 48, 48, 2), drift = fbm(seed + 3, u, v, 3, 3, 3) - 0.5;
        const c = base.map(x => x * (1 + drift * 0.03));
        return [c[0], c[1], c[2], peel, clamp((opts.gloss ? 0.32 : 0.58) + (peel - 0.5) * 0.08), 1];
      }, { normalStrength: 0.35, repeat: [2, 2] });
      return physical({ roughness: 1, metalness: 0, clearcoat: opts.gloss ? 0.3 : 0 }, set, 0.5);
    });
  }
  // Nappa leather: pebble grain + creases, roughness 0.42–0.55. Tile = 0.25 m.
  function leather(hex) {
    return memo(`leather:${hex}`, () => {
      const base = hexRGB(hex), seed = 300 + hex % 977;
      const set = pbrSet(`leather-${hex}`, 512, 512, (u, v) => {
        const pebble = 1 - Math.abs(fbm(seed, u, v, 64, 64, 3) * 2 - 1);
        const crease = smooth(0.48, 0.5, fbm(seed + 9, u, v, 6, 6, 4)) * (1 - smooth(0.5, 0.52, fbm(seed + 9, u, v, 6, 6, 4)));
        const mott = fbm(seed + 5, u, v, 4, 4, 3) - 0.5;
        const c = base.map(x => x * (1 + mott * 0.05 - crease * 0.06 - pebble * 0.03));
        return [c[0], c[1], c[2], pebble * 0.5 - crease * 0.4, clamp(0.44 + pebble * 0.08 + crease * 0.03, 0.4, 0.55), 1 - crease * 0.2];
      }, { normalStrength: 1.0, repeat: [4, 4] });
      return physical({ roughness: 1, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.55 }, set, 0.4);
    });
  }
  // Woven textiles with sheen + micro-normal. Tile = 0.08 m.
  const WEAVE = {
    linen:  (s, u, v) => { const w = Math.sin(u * 6.283 * 32) * Math.sin(v * 6.283 * 32); const slub = fbm(s, u, v, 6, 48, 2); return [0.5 + w * 0.25 + (slub - 0.5) * 0.5, slub]; },
    boucle: (s, u, v) => { const l = 1 - Math.abs(fbm(s, u, v, 40, 40, 3) * 2 - 1); return [l, fbm(s + 1, u, v, 8, 8, 2)]; },
    velvet: (s, u, v) => { const m = fbm(s, u, v, 4, 4, 3); return [0.5 + (fbm(s + 2, u, v, 96, 96, 1) - 0.5) * 0.15, m]; },
    knit:   (s, u, v) => { const row = (v * 24) % 1, col = Math.abs(((u * 24 + (row < 0.5 ? 0.25 : 0)) % 1) - 0.5) * 2; const k = Math.sin(row * 3.1416) * (1 - col * 0.6); return [k, fbm(s, u, v, 8, 8, 2)]; },
  };
  const SHEEN = { linen: 0.06, boucle: 0.1, velvet: 0.3, knit: 0.08 };
  function fabric(type = 'linen', hex = 0xb8ab98) {
    return memo(`fabric:${type}:${hex}`, () => {
      const base = hexRGB(hex), seed = 500 + hex % 991, f = WEAVE[type];
      const set = pbrSet(`fabric-${type}-${hex}`, 256, 256, (u, v) => {
        const [h, tone] = f(seed, u, v);
        const c = base.map(x => x * (0.88 + h * 0.16 + (tone - 0.5) * 0.08));
        return [c[0], c[1], c[2], h, clamp(type === 'velvet' ? 0.72 + h * 0.1 : 0.84 + (1 - h) * 0.12), 1 - (1 - h) * 0.25];
      }, { normalStrength: type === 'velvet' ? 0.6 : 2.5, repeat: [12.5, 12.5] });
      const sh = new T.Color(hex).multiplyScalar(0.6).lerp(new T.Color(0xffffff), SHEEN[type]);
      return physical({ roughness: 1, metalness: 0, sheen: sh }, set, 0.35);
    });
  }
  // Metals: metalness 1, roughness 0.18–0.35 with brushed streak micro-normal. Tile = 0.2 m.
  const METAL = {
    champagne:    { hex: 0xd2bd93, rough: 0.28, brushed: true },
    bronze:       { hex: 0x8c6c4a, rough: 0.32, brushed: true },
    brushedSteel: { hex: 0xc6c9cc, rough: 0.30, brushed: true },
    chrome:       { hex: 0xe6e8ea, rough: 0.18, brushed: false },
    blackAlu:     { hex: 0x2a2b2e, rough: 0.35, brushed: true },
    graphite:     { hex: 0x3b3c40, rough: 0.32, brushed: true },
  };
  function metal(kind = 'champagne') {
    const P = METAL[kind];
    return memo(`metal:${kind}`, () => {
      const set = pbrSet(`metal-${P.brushed}`, 256, 256, (u, v) => {
        const s = P.brushed ? fbm(77, u, v, 2, 256, 2) : fbm(78, u, v, 8, 8, 2);
        return [255, 255, 255, s, clamp(0.85 + (s - 0.5) * 0.3), 1];
      }, { normalStrength: 0.25, repeat: [5, 5] });
      const m = physical({ color: P.hex, metalness: 1, roughness: P.rough, normalMap: set.normalMap, roughnessMap: set.roughnessMap }, null, 1.0);
      return m;
    });
  }
  // Glass: transmission + IOR 1.5. Tint approximates attenuation in r128.
  const GLASS = {
    clear:   { hex: 0xf4f8f8, trans: 0.96, rough: 0.02 },
    tea:     { hex: 0x6b5038, trans: 0.9, rough: 0.04 },
    smoke:   { hex: 0x4e4a46, trans: 0.88, rough: 0.04 },
    emerald: { hex: 0x2a7d70, trans: 0.75, rough: 0.03 },
  };
  function glass(kind = 'clear', extra = {}) {
    const P = GLASS[kind];
    return memo(`glass:${kind}:${extra.key || ''}`, () => {
      const m = new T.MeshPhysicalMaterial(Object.assign({
        color: P.hex, metalness: 0, roughness: P.rough, transmission: P.trans, transparent: true, opacity: 1,
        side: T.DoubleSide, depthWrite: false,
      }, extra.params || {}));
      m.ior = 1.5;
      m.thickness = extra.thickness || 0.006;                  // r130+ (ignored by r128)
      m.attenuationColor = new T.Color(P.hex); m.attenuationDistance = 0.25;
      const e = extra.envI || (kind === 'clear' ? 1.0 : 0.3);
      m.envMapIntensity = e; m.userData.envI = e; m.userData.lib = true;
      return m;
    });
  }
  function crystal() { return glass('clear', { key: 'crystal', params: { roughness: 0.0, transmission: 0.985, color: 0xffffff } }); }
  function bottle(hex = 0x1b2a14) {
    return memo(`bottle:${hex}`, () => {
      const m = new T.MeshPhysicalMaterial({ color: hex, metalness: 0, roughness: 0.05, transmission: 0.1, transparent: true, clearcoat: 1, clearcoatRoughness: 0.03 });
      m.ior = 1.5; m.envMapIntensity = 0.6; m.userData.envI = 0.6; m.userData.lib = true;
      return m;
    });
  }
  function ceramic(hex = 0xebe5da) {
    return memo(`ceramic:${hex}`, () => {
      const set = pbrSet(`ceramic-${hex}`, 128, 128, (u, v) => {
        const n = fbm(9, u, v, 6, 6, 3), c = hexRGB(hex).map(x => x * (0.98 + n * 0.04));
        return [c[0], c[1], c[2], n, 0.22, 1];
      }, { normalStrength: 0.2, repeat: [4, 4] });
      return physical({ roughness: 1, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.08 }, set, 0.8);
    });
  }
  // Natural marble: domain-warped veins, one large tile (no visible repeat on furniture). Tile = `scale` m.
  function marble(seed = 1, { base = 0xf1eee8, vein = 0x8a8178, gold = 0xb99a66, scale = 2.6 } = {}) {
    return memo(`marble:${seed}:${base}`, () => {
      const B = hexRGB(base), V = hexRGB(vein), G = hexRGB(gold);
      const set = pbrSet(`marble-${seed}-${base}`, 1024, 1024, (u, v) => {
        const w1 = fbm(seed, u, v, 3, 3, 5), w2 = fbm(seed + 1, u + w1 * 0.3, v, 4, 4, 4);
        const line = Math.abs(Math.sin((u * 1.6 + v * 0.9 + w2 * 2.6) * 3.1416 * 2.2));
        const fine = Math.abs(Math.sin((u * 3.3 - v * 1.4 + w1 * 4.2) * 3.1416 * 3.1));
        const main = 1 - smooth(0, 0.07, line), hair = (1 - smooth(0, 0.025, fine)) * 0.6;
        const cloud = (fbm(seed + 4, u, v, 5, 5, 4) - 0.5) * 0.08;
        const gold = main * smooth(0.55, 0.75, w1);
        const c = [0, 1, 2].map(k => mix(mix(B[k] * (1 + cloud), V[k], Math.max(main * 0.85, hair)), G[k], gold * 0.7));
        return [c[0], c[1], c[2], 0.5 - main * 0.15, clamp(0.1 + main * 0.1 + hair * 0.05), 1];
      }, { normalStrength: 0.3, repeat: [1 / scale, 1 / scale] });
      return physical({ roughness: 1, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.08 }, set, 0.8);
    });
  }
  // A non-repeating instance: same material family, unique texture offset per object.
  function instance(material, r = Math.random) {
    const m = material.clone(); m.userData = Object.assign({}, material.userData);
    for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) if (m[k]) {
      m[k] = m[k].clone(); m[k].needsUpdate = true; m[k].offset.set(r(), r());
    }
    return m;
  }

  // ---------------------------------------------------------------- geometry
  // Box mapping in metres; on horizontal faces V runs along the longer side (wood grain direction).
  function worldUV(geo) {
    if (geo.userData.worldUV) return geo;
    geo.computeBoundingBox();
    const s = new T.Vector3(); geo.boundingBox.getSize(s);
    const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
    if (!uv || !nor) return geo;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
      if (ny >= nx && ny >= nz) uv.setXY(i, s.x >= s.z ? z : x, s.x >= s.z ? x : z);
      else if (nx >= nz) uv.setXY(i, z, y);
      else uv.setXY(i, x, y);
    }
    uv.needsUpdate = true;
    geo.userData.worldUV = true;
    return ensureUV2(geo);
  }
  function ensureUV2(geo) {
    if (geo.attributes.uv && !geo.attributes.uv2) geo.setAttribute('uv2', geo.attributes.uv);
    return geo;
  }
  // Box with genuinely rounded edges (subdivided box pushed onto a radius), centred, UVs in metres.
  function roundedBlock(w, h, d, r = 0.006, seg = 2) {
    r = Math.max(0.001, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
    const sx = Math.max(2, seg * 2), geo = new T.BoxGeometry(w, h, d, sx, Math.max(2, seg * 2), Math.max(2, seg * 2));
    const pos = geo.attributes.position, hw = w / 2, hh = h / 2, hd = d / 2, p = new T.Vector3(), c = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      // pull grid lines next to the edges in to the bevel zone so the radius is resolved
      const snap = (val, half) => Math.abs(val) < half - 1e-6 && Math.abs(val) > half * 0.2 ? Math.sign(val) * (half - r) : val;
      p.set(snap(p.x, hw), snap(p.y, hh), snap(p.z, hd));
      c.set(clamp(p.x, -hw + r, hw - r), clamp(p.y, -hh + r, hh - r), clamp(p.z, -hd + r, hd - r));
      const dlt = p.clone().sub(c);
      if (dlt.lengthSq() > 0) p.copy(c.add(dlt.normalize().multiplyScalar(r)));
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    geo.computeVertexNormals();
    geo.userData.rounded = true;
    return worldUV(geo);
  }
  // Upholstered cushion: rounded body, puffed top, sag in the sitting zone, optional piping seam.
  function cushion(w, h, d, { puff = 0.018, sag = 0.012, r = null, seamMat = null } = {}) {
    const R = r || Math.min(h * 0.45, 0.06);
    const geo = new T.BoxGeometry(w, h, d, 16, 6, 16), pos = geo.attributes.position;
    const hw = w / 2, hh = h / 2, hd = d / 2, p = new T.Vector3(), c = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      c.set(clamp(p.x, -hw + R, hw - R), clamp(p.y, -hh + R, hh - R), clamp(p.z, -hd + R, hd - R));
      const dl = p.clone().sub(c); if (dl.lengthSq() > 0) p.copy(c.clone().add(dl.normalize().multiplyScalar(R)));
      const nx = p.x / hw, nz = p.z / hd, ny = (p.y + hh) / h;
      const dome = (1 - nx * nx) * (1 - nz * nz);
      p.y += ny * (puff * dome - sag * Math.exp(-(nx * nx * 2 + nz * nz * 3)));
      p.x += Math.sign(p.x) * puff * 0.4 * Math.sin(ny * Math.PI) * (1 - nz * nz);
      p.z += Math.sign(p.z) * puff * 0.4 * Math.sin(ny * Math.PI) * (1 - nx * nx);
      p.y += 0.0025 * Math.sin(p.x * 31 + p.z * 17) * ny;                       // fine wrinkles
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    geo.computeVertexNormals(); worldUV(geo);
    if (!seamMat) return geo;
    const g = new T.Group(), pts = [], k = 0.82;
    for (let a = 0; a < 64; a++) {
      const t = a / 64 * Math.PI * 2, cx = Math.cos(t), sz = Math.sin(t);
      pts.push(new T.Vector3(Math.sign(cx) * Math.pow(Math.abs(cx), 0.25) * hw * k, hh - R * 0.25, Math.sign(sz) * Math.pow(Math.abs(sz), 0.25) * hd * k));
    }
    g.userData.piping = new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 128, 0.0035, 5, true);
    g.userData.body = geo;
    return g;
  }
  function cushionMesh(w, h, d, mat, opts = {}) {
    const res = cushion(w, h, d, opts);
    if (res.isBufferGeometry) { const m = new T.Mesh(res, mat); m.castShadow = m.receiveShadow = true; return m; }
    const g = new T.Group(), body = new T.Mesh(res.userData.body, mat);
    body.castShadow = body.receiveShadow = true; g.add(body);
    g.add(new T.Mesh(res.userData.piping, opts.seamMat));
    return g;
  }
  // Pillow: width along Z, height Y, thickness X; thins to a piped seam with soft wrinkles.
  function pillow(width, height, thick, mat, seamMat) {
    const geo = new T.SphereGeometry(1, 40, 28), pos = geo.attributes.position, hw = width / 2, hh = height / 2;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const Z = Math.sign(z) * Math.pow(Math.abs(z), 0.32) * hw, Y = Math.sign(y) * Math.pow(Math.abs(y), 0.32) * hh;
      const edge = Math.max(Math.abs(Z) / hw, Math.abs(Y) / hh);
      let X = x * thick / 2 * (1 - 0.82 * Math.pow(edge, 3));
      X += 0.004 * Math.sin(Y * 37 + Z * 21) * (1 - edge) + 0.003 * Math.sin(Z * 55) * edge;
      pos.setXYZ(i, X, Y * (1 - 0.06 * Math.pow(Math.abs(Z) / hw, 4)), Z * (1 - 0.06 * Math.pow(Math.abs(Y) / hh, 4)));
    }
    geo.computeVertexNormals(); ensureUV2(geo);
    const g = new T.Group(), m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m);
    if (seamMat) {
      const pts = [];
      for (let a = 0; a < 72; a++) {
        const t = a / 72 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
        pts.push(new T.Vector3(0, Math.sign(s) * Math.pow(Math.abs(s), 0.32) * hh * 0.985, Math.sign(c) * Math.pow(Math.abs(c), 0.32) * hw * 0.985));
      }
      g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 144, 0.004, 5, true), seamMat));
    }
    return g;
  }
  // Hanging garment on a hanger: shoulders along local X, hangs down -Y, thin in Z.
  function garment(span, length, mat, opts = {}) {
    const key = `garment:${span.toFixed(3)}:${length.toFixed(3)}:${opts.kind || 'shirt'}:${mat.uuid}:${opts.hangerMat ? opts.hangerMat.uuid : ''}`;
    return memo(key, () => buildGarment(span, length, mat, opts)).clone();   // clones share geometry
  }
  function buildGarment(span, length, mat, { kind = 'shirt', hangerMat = null } = {}) {
    const g = new T.Group(), hw = span / 2;
    if (hangerMat) {
      const bar = new T.Mesh(new T.TorusGeometry(hw * 0.95, 0.005, 6, 24, Math.PI * 0.62), hangerMat);
      bar.rotation.z = Math.PI * 0.19; bar.position.y = -hw * 0.95 * Math.cos(Math.PI * 0.31) + 0.02; g.add(bar);
      const hook = new T.Mesh(new T.TorusGeometry(0.018, 0.003, 6, 14, Math.PI * 1.3), hangerMat); hook.position.y = 0.05; g.add(hook);
    }
    const body = new T.BoxGeometry(span, length, 0.03, 12, 28, 1), pos = body.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const t = (length / 2 - y) / length;                                   // 0 at shoulders, 1 at hem
      const nx = x / hw;
      y -= length / 2 + 0.02;
      y -= Math.abs(nx) * 0.055 * (1 - t);                                   // shoulder slope
      x *= (kind === 'coat' ? 1.0 + 0.1 * t : 0.92 + 0.04 * t) * (t < 0.08 ? 0.7 + t * 3.75 : 1);
      z = z * (1 - 0.5 * Math.abs(nx)) + 0.012 * Math.sin(nx * 9 + t * 2) * t + 0.006 * Math.sin(nx * 23) * t * t;
      y += 0.012 * Math.sin(nx * 7) * t * t * t;                             // uneven hem
      pos.setXYZ(i, x, y, z);
    }
    body.computeVertexNormals(); ensureUV2(body);
    const m = new T.Mesh(body, mat); m.castShadow = true; g.add(m);
    // collar
    const collar = new T.Mesh(new T.TorusGeometry(0.055, 0.011, 6, 18, Math.PI * 1.25), mat);
    collar.rotation.set(Math.PI / 2 - 0.25, 0, -Math.PI * 0.125 + Math.PI); collar.position.set(0, -0.035, 0.01); g.add(collar);
    if (kind === 'coat') {
      for (const s of [-1, 1]) {                                              // lapels
        const lap = new T.Mesh(new T.BoxGeometry(0.05, 0.28, 0.008), mat); lap.position.set(s * 0.04, -0.2, 0.02); lap.rotation.z = s * 0.25; g.add(lap);
      }
    }
    // sleeves with cuffs and soft folds
    for (const s of [-1, 1]) {
      const sl = length * (kind === 'coat' ? 0.62 : 0.55);
      const sg = new T.CylinderGeometry(0.03, 0.042, sl, 10, 8, false), sp = sg.attributes.position;
      for (let i = 0; i < sp.count; i++) {
        const yy = sp.getY(i);
        sp.setX(i, sp.getX(i) * (1 + 0.08 * Math.sin(yy * 30))); sp.setZ(i, sp.getZ(i) * 0.75 + 0.004 * Math.sin(yy * 22));
      }
      sg.computeVertexNormals(); ensureUV2(sg);
      const sleeve = new T.Mesh(sg, mat); sleeve.position.set(s * (hw - 0.02), -0.06 - sl / 2, 0.012); sleeve.rotation.z = s * 0.06; sleeve.castShadow = true; g.add(sleeve);
      const cuff = new T.Mesh(new T.CylinderGeometry(0.032, 0.032, 0.03, 10), mat); cuff.position.set(s * (hw - 0.02) + s * sl * 0.03, -0.06 - sl + 0.01, 0.012); g.add(cuff);
    }
    return g;
  }

  // ---------------------------------------------------------------- contact shadow
  const shadowTex = memo('shadowTex', () => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), grd = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    grd.addColorStop(0, 'rgba(0,0,0,1)'); grd.addColorStop(0.55, 'rgba(0,0,0,0.55)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(c);
  });
  function contactShadow(object, parent, floorY, { opacity = 0.42, margin = 0.12 } = {}) {
    const box = new T.Box3().setFromObject(object), size = new T.Vector3(), ctr = new T.Vector3();
    box.getSize(size); box.getCenter(ctr);
    const m = new T.Mesh(new T.PlaneGeometry(size.x + margin * 2, size.z + margin * 2),
      new T.MeshBasicMaterial({ color: 0x000000, alphaMap: shadowTex, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.x = -Math.PI / 2; m.position.set(ctr.x, floorY + 0.003, ctr.z); m.renderOrder = 1;
    m.userData.contactShadow = true;
    parent.add(m); return m;
  }

  // ---------------------------------------------------------------- HDR interior environment (PMREM)
  function createInteriorEnvironment(renderer, { windowLum = 7, lampLum = 14 } = {}) {
    const W = 512, H = 256, data = new Float32Array(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / H, i = (y * W + x) * 4;
      let r, g, b;
      if (v < 0.22) { r = 0.78; g = 0.75; b = 0.7; }                         // ceiling
      else if (v > 0.62) { const k = 0.12 + 0.03 * Math.sin(u * 60); r = k * 1.1; g = k * 0.75; b = k * 0.55; }  // timber floor
      else { r = 0.46; g = 0.42; b = 0.37; }                                 // greige walls
      const win = (a0, a1) => u > a0 && u < a1 && v > 0.3 && v < 0.6;
      if (win(0.05, 0.3) || win(0.55, 0.72)) { const s = 1 - (v - 0.3) / 0.3 * 0.35; r = windowLum * 0.92 * s; g = windowLum * 0.97 * s; b = windowLum * s; }
      for (let k = 0; k < 8; k++) {                                          // warm downlights
        const du = u - (k + 0.5) / 8, dv = v - 0.12, d2 = du * du * 400 + dv * dv * 900;
        if (d2 < 1) { const e = lampLum * (1 - d2); r += e; g += e * 0.86; b += e * 0.66; }
      }
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 1;
    }
    const tex = new T.DataTexture(data, W, H, T.RGBAFormat, T.FloatType);
    tex.mapping = T.EquirectangularReflectionMapping;
    tex.minFilter = tex.magFilter = T.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
    const pm = new T.PMREMGenerator(renderer);
    const env = pm.fromEquirectangular(tex).texture;
    pm.dispose(); tex.dispose();
    return env;
  }

  // ---------------------------------------------------------------- scene upgrade pass
  /*
   * rules = {
   *   skip(obj) -> bool                      objects to leave untouched (and their subtree)
   *   material(mesh, oldMat) -> newMat|null  replacement material
   *   bevel(mesh, newMat) -> radius|0        replace an axis-aligned BoxGeometry with a rounded block
   * }
   */
  function upgrade(root, rules) {
    const stats = { materials: 0, bevels: 0 }, geoCache = new Map();
    const visit = (o) => {
      if (rules.skip && rules.skip(o)) return;
      if (o.isMesh && !o.userData.contactShadow) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        const next = mats.map(m => (rules.material && rules.material(o, m)) || m);
        if (next.some((m, i) => m !== mats[i])) { o.material = Array.isArray(o.material) ? next : next[0]; stats.materials++; }
        const nm = Array.isArray(o.material) ? o.material[0] : o.material;
        const geo = o.geometry;
        if (geo && geo.type === 'BoxGeometry' && !geo.userData.rounded && nm.userData && nm.userData.lib) {
          const r = rules.bevel ? rules.bevel(o, nm) : 0;
          const pr = geo.parameters;
          if (!geo.boundingBox) geo.computeBoundingBox();
          const centred = geo.boundingBox.getCenter(new T.Vector3()).lengthSq() < 1e-8;
          const key = `${geo.uuid}:${centred && r > 0 && Math.min(pr.width, pr.height, pr.depth) > r * 2.5 ? r : 0}`;
          if (!geoCache.has(key)) {
            const k = +key.split(':')[1];
            geoCache.set(key, k ? roundedBlock(pr.width, pr.height, pr.depth, k) : worldUV(geo.clone()));
          }
          o.geometry = geoCache.get(key); if (+key.split(':')[1]) stats.bevels++;
        } else if (geo && nm.aoMap) ensureUV2(geo);
      }
      for (const c of o.children.slice()) visit(c);
    };
    visit(root);
    return stats;
  }
  function restoreEnvIntensity(root) {
    root.traverse(o => {
      if (!o.material) return;
      for (const m of [].concat(o.material)) if (m.userData && m.userData.envI != null) m.envMapIntensity = m.userData.envI;
    });
  }

  global.InteriorLib = {
    version: '1.0.0',
    setAnisotropy(n) { maxAniso = Math.min(8, n || 8); },
    noise: { rng, fbm }, textures: { pbrSet, normalFromCanvas },
    materials: { wood, lacquer, leather, fabric, metal, glass, crystal, bottle, ceramic, marble, instance },
    geometry: { roundedBlock, cushion, cushionMesh, pillow, garment, worldUV, ensureUV2 },
    contactShadow, createInteriorEnvironment, upgrade, restoreEnvIntensity,
  };
})(window);
