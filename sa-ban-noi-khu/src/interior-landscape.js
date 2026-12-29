/* Cảnh quan nội khu 4 công viên. Dùng với three.js r128.
 *   const L = createInteriorLandscape(THREE, { quality: 'high' | 'low' });
 *   siteGroup.add(L.group);            // group tên "interiorLandscapeGroup"
 *   L.setNight(true|false);  L.update(giây);
 * Đơn vị mét, +Y lên trên, +Z về phía hồ. Toạ độ đo từ ảnh "Mặt bằng tổng thể",
 * tỉ lệ suy từ bể Olympic 50 m (0,545 m / pixel ảnh). */
function createInteriorLandscape(THREE, opts) {
  opts = opts || {};
  const LOW = opts.quality === 'low';
  const V3 = THREE.Vector3, group = new THREE.Group();
  group.name = 'interiorLandscapeGroup';
  const U = { time: { value: 0 }, night: { value: 0 } };
  const stats = { instances: {}, rejected: 0, pathInTower: 0, placed: [] };

  /* ---------- tiện ích ---------- */
  let seed = 20261229;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const rr = (a, b) => a + (b - a) * rnd();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sstep = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  // toạ độ điểm trên 4 ảnh cắt của mặt bằng -> mét
  const M = 0.545, QX = [0, 244, 514, 784], QS = [295 / 1500, 0.214, 0.214, 296 / 1500];
  const P = (q, x, y) => [(QX[q] + x * QS[q] - 528) * M, (35 + y * QS[q] - 164) * M];
  const PL = (q, a) => { const r = []; for (let i = 0; i < a.length; i += 2) r.push(P(q, a[i], a[i + 1])); return r; };
  const k = q => QS[q] * M;
  const X0 = -280, X1 = 280, Z0 = -55, Z1 = 55, RC = 9; // RC: bán kính bo góc khu đất
  const cornerOut = (x, z) => { const a = Math.abs(x) - X1 + RC, b = Math.abs(z) - Z1 + RC; return a > 0 && b > 0 && Math.hypot(a, b) > RC - .7; };

  const smooth = (pts, closed, n) => {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new V3(p[0], 0, p[1])), !!closed, 'centripetal');
    const a = c.getSpacedPoints(n || Math.max(12, Math.round(c.getLength() / 0.9))).map(p => [p.x, p.z]);
    if (closed) a.pop();
    return a;
  };
  const area = c => { let s = 0; for (let i = 0; i < c.length; i++) { const a = c[i], b = c[(i + 1) % c.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  const ccw = c => area(c) < 0 ? c.slice().reverse() : c;
  const inside = (c, x, z) => { let r = false; for (let i = 0, j = c.length - 1; i < c.length; j = i++) { const a = c[i], b = c[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) r = !r; } return r; };
  const offset = (c, d) => { c = ccw(c); const n = c.length; return c.map((p, i) => { const a = c[(i + n - 1) % n], b = c[(i + 1) % n]; let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; return [p[0] + tz / l * d, p[1] - tx / l * d]; }); };
  const circle = (x, z, rx, rz, n, wob) => { const a = []; n = n || 40; for (let i = 0; i < n; i++) { const t = i / n * 6.2832, w = 1 + (wob || 0) * (Math.sin(t * 3 + x) * 0.6 + Math.sin(t * 2 + z) * 0.4); a.push([x + Math.cos(t) * rx * w, z + Math.sin(t) * (rz || rx) * w]); } return a; };
  const rrect = (x0, z0, x1, z1, r, m = 8) => { const a = [], c = [[x1 - r, z1 - r, 0], [x0 + r, z1 - r, 1], [x0 + r, z0 + r, 2], [x1 - r, z0 + r, 3]]; c.forEach(q => { for (let i = 0; i <= m; i++) { const t = (q[2] + i / m) * Math.PI / 2; a.push([q[0] + Math.cos(t) * r, q[1] + Math.sin(t) * r]); } }); return a; };
  const qrect = (q, x0, y0, x1, y1, r) => { const a = P(q, x0, y0), b = P(q, x1, y1); return rrect(a[0], a[1], b[0], b[1], r); };

  /* ---------- 7 toà (chỉ dùng chân đế để tránh va chạm) ---------- */
  const towers = [
    ['L1', PL(0, [435, 182, 835, 182, 865, 230, 865, 345, 835, 372, 530, 372, 500, 395, 390, 575, 360, 585, 225, 510, 220, 480, 370, 235])],
    ['Z1', PL(0, [1085, 500, 1280, 500, 1280, 735, 1355, 735, 1355, 1105, 1170, 1105, 1150, 1010, 1115, 885, 1085, 880])],
    ['L2', PL(1, [330, 168, 705, 165, 760, 200, 905, 440, 900, 475, 800, 540, 765, 530, 640, 345, 340, 340, 315, 300, 315, 190])],
    ['Z2', PL(2, [70, 458, 240, 458, 240, 675, 310, 675, 310, 1020, 150, 1020, 125, 940, 110, 830, 70, 820])],
    ['L3', PL(2, [985, 167, 1360, 167, 1390, 200, 1390, 330, 1360, 355, 1085, 355, 1060, 370, 940, 535, 905, 535, 790, 465, 785, 435, 925, 225])],
    ['Z3', PL(3, [165, 730, 250, 730, 250, 500, 435, 500, 435, 880, 385, 890, 380, 1108, 165, 1108])],
    ['L4', PL(3, [590, 182, 1000, 182, 1070, 225, 1225, 480, 1215, 510, 1085, 585, 1060, 580, 935, 372, 590, 370, 570, 340, 570, 205])]
  ].map(t => { const pts = ccw(t[1]); const c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]); return { id: t[0], pts, center: c }; });
  const towerPad = towers.map(t => offset(t.pts, 1));
  const inTower = (x, z) => towerPad.some(t => inside(t, x, z));

  /* ---------- texture canvas ---------- */
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; };
  const tex = (c, srgb, rep) => { const t = new THREE.CanvasTexture(c); if (srgb) t.encoding = THREE.sRGBEncoding; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  const wrapDraw = (s, x, y, r, f) => { for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) if (x + dx > -r && x + dx < s + r && y + dy > -r && y + dy < s + r) f(x + dx, y + dy); };
  function speckle(size, base, n, cols, r0, r1, a) {
    const c = cv(size), g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, size, size); g.globalAlpha = a;
    for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; const r = rr(r0, r1); wrapDraw(size, rnd() * size, rnd() * size, r, (x, y) => { g.beginPath(); g.ellipse(x, y, r, r * rr(0.5, 1), rnd() * 3, 0, 7); g.fill(); }); }
    return c;
  }
  const T = {};
  { // cỏ: lá ngắn nhiều sắc
    const c = speckle(512, '#8a8a8a', 160, ['#7a7a7a', '#9a9a9a'], 20, 70, 0.12), g = c.getContext('2d');
    for (let i = 0; i < 9000; i++) { const v = 95 + rnd() * 90 | 0; g.strokeStyle = `rgba(${v},${v},${v},.5)`; g.lineWidth = rr(0.7, 1.6); const x = rnd() * 512, y = rnd() * 512, t = rnd() * 7, l = rr(4, 10); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(t) * l, y + Math.sin(t) * l); g.stroke(); }
    T.grass = tex(c, false, true);
  }
  { // đá tự nhiên lát so le, 1 ô = 3 m
    const c = cv(512), g = c.getContext('2d'); g.fillStyle = '#aaa49a'; g.fillRect(0, 0, 512, 512);
    for (let r = 0; r < 8; r++) { const o = (r % 2) * 48; for (let i = -1; i < 6; i++) { const v = rr(-13, 13); g.fillStyle = `rgb(${226 + v | 0},${221 + v | 0},${212 + v | 0})`; g.fillRect(i * 102.4 + o + 1.5, r * 64 + 1.5, 99.4, 61); if (i === -1) continue; } }
    g.globalAlpha = 0.10; for (let i = 0; i < 2600; i++) { g.fillStyle = i % 2 ? '#fff' : '#6b655c'; g.fillRect(rnd() * 512, rnd() * 512, rr(1, 4), rr(1, 3)); }
    T.stone = tex(c, true, true);
  }
  { // ván teak, 1 ô = 2 m, 14 nan
    const c = cv(512), g = c.getContext('2d'), n = 14, h = 512 / n;
    for (let i = 0; i < n; i++) { const v = rr(-16, 16); g.fillStyle = `rgb(${146 + v | 0},${104 + v * .8 | 0},${74 + v * .6 | 0})`; g.fillRect(0, i * h, 512, h); for (let j = 0; j < 16; j++) { g.strokeStyle = `rgba(${j % 2 ? '70,42,24' : '196,150,110'},.16)`; g.beginPath(); const y = i * h + rnd() * h; g.moveTo(0, y); g.bezierCurveTo(170, y + rr(-4, 4), 340, y + rr(-4, 4), 512, y); g.stroke(); } g.fillStyle = '#3a2416'; g.fillRect(0, i * h, 512, 2.6); g.fillRect((i * 197) % 512, i * h, 2, h); }
    T.wood = tex(c, true, true);
  }
  { // mosaic đáy bể
    const c = cv(512), g = c.getContext('2d'); g.fillStyle = '#b9dfe2'; g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const v = rr(-26, 22); g.fillStyle = `rgb(${205 + v | 0},${226 + v * .8 | 0},${230 + v * .7 | 0})`; g.fillRect(x * 16 + .8, y * 16 + .8, 14.4, 14.4); }
    T.mosaic = tex(c, true, true);
  }
  T.epdm = tex(speckle(256, '#e2e2e2', 4200, ['#ffffff', '#b9b9b9', '#d0d0d0', '#f4f4f4'], 0.8, 2.2, 0.7), true, true);
  T.asphalt = tex(speckle(256, '#c4c4c4', 3000, ['#e6e6e6', '#9c9c9c', '#b2b2b2'], 0.6, 1.8, 0.6), true, true);
  { // sóng (normal) và tia sáng đáy bể (caustic), đều lặp liền mạch
    const n = 256, c = cv(n), g = c.getContext('2d'), im = g.createImageData(n, n), H = new Float32Array(n * n), w = [];
    for (let i = 0; i < 22; i++) w.push([Math.round(rr(-9, 9)), Math.round(rr(-9, 9)), rnd() * 6.28, rr(.4, 1)]);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (const q of w) s += Math.sin((q[0] * x + q[1] * y) / n * 6.28318 + q[2]) * q[3]; H[y * n + x] = s; }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = H[y * n + (x + 1) % n] - H[y * n + (x + n - 1) % n], dy = H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x], i = (y * n + x) * 4; const a = -dx * 0.16, b = -dy * 0.16, l = Math.hypot(a, b, 1); im.data[i] = (a / l * .5 + .5) * 255; im.data[i + 1] = (b / l * .5 + .5) * 255; im.data[i + 2] = (1 / l * .5 + .5) * 255; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0); T.wave = tex(c, false, true);
    const c2 = cv(n), g2 = c2.getContext('2d'), im2 = g2.createImageData(n, n), pt = []; for (let i = 0; i < 26; i++) pt.push([rnd() * n, rnd() * n]);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let a = 1e9, b = 1e9; for (const p of pt) { let dx = Math.abs(p[0] - x), dy = Math.abs(p[1] - y); if (dx > n / 2) dx = n - dx; if (dy > n / 2) dy = n - dy; const d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; } else if (d < b) b = d; } const v = Math.pow(1 - Math.min(1, (b - a) / 15), 2.4) * 255, i = (y * n + x) * 4; im2.data[i] = im2.data[i + 1] = im2.data[i + 2] = v; im2.data[i + 3] = 255; }
    g2.putImageData(im2, 0, 0); T.caustic = tex(c2, false, true);
  }
  function leafTex(flower, fine) { // cụm lá trên nền trong suốt
    const c = cv(256), g = c.getContext('2d');
    const leaf = (x, y, r, t, col) => { g.save(); g.translate(x, y); g.rotate(t); g.fillStyle = col; g.beginPath(); g.moveTo(-r, 0); g.quadraticCurveTo(0, -r * (fine ? .28 : .62), r, 0); g.quadraticCurveTo(0, r * (fine ? .28 : .62), -r, 0); g.fill(); g.restore(); };
    for (let i = 0; i < 330; i++) { const d = Math.pow(rnd(), .6) * 104, a = rnd() * 6.283, v = 120 + (i / 330) * 105 + rr(-22, 22) | 0; leaf(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, rr(9, 19), a + rr(-.9, .9), flower ? `rgb(${v * .42 | 0},${v * .56 | 0},${v * .26 | 0})` : `rgb(${v},${Math.min(255, v + 8)},${v - 16})`); }
    if (flower) for (let i = 0; i < 64; i++) { const d = Math.sqrt(rnd()) * 100, a = rnd() * 6.283, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, r = rr(8, 13); g.fillStyle = flower[i % flower.length]; for (let p = 0; p < 5; p++) { g.beginPath(); g.arc(x + Math.cos(p * 1.257) * r * .62, y + Math.sin(p * 1.257) * r * .62, r * .55, 0, 7); g.fill(); } g.fillStyle = '#f7e7a8'; g.beginPath(); g.arc(x, y, r * .26, 0, 7); g.fill(); }
    return tex(c, true);
  }
  T.leaf = leafTex(); T.coral = leafTex(['#ff7a62', '#f2573f', '#ff9a80']); T.yellow = leafTex(['#ffe79a', '#f8d873', '#fff0bd']); T.white = leafTex(['#ffffff', '#f6f1e6']);
  { // tàu lá cọ: sống lá + lá chét
    const c = cv(128, 512), g = c.getContext('2d');
    for (let i = 0; i < 44; i++) for (const s of [-1, 1]) { const y = 506 - i * 11.2 + (s > 0 ? 5 : 0), w = 61 * Math.sin(Math.min(1, i / 8 + .25) * 1.57) * (1 - Math.pow(i / 44, 3) * .7), v = rr(-26, 26) + i * .6, e = [64 + s * w, y - 40 + rr(-5, 5)], th = 3.6; g.fillStyle = `rgb(${142 + v | 0},${160 + v | 0},${104 + v | 0})`; g.beginPath(); g.moveTo(64, y - th); g.quadraticCurveTo(64 + s * w * .55, y - 17 - th, e[0], e[1]); g.quadraticCurveTo(64 + s * w * .55, y - 13 + th, 64, y + th); g.fill(); }
    g.strokeStyle = '#b9b27c'; g.lineWidth = 5; g.beginPath(); g.moveTo(64, 512); g.lineTo(64, 14); g.stroke(); T.frond = tex(c, true);
  }
  { const c = cv(32), g = c.getContext('2d'), q = g.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.35, 'rgba(255,255,255,.38)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 32, 32); T.glow = tex(c); }
  { const c = cv(32, 128), g = c.getContext('2d'); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${rr(.15, .8)})`; g.fillRect(rnd() * 32, rnd() * 128, rr(1, 3), rr(4, 22)); } T.jet = tex(c, false, true); }

  /* ---------- vật liệu ---------- */
  const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: .85, metalness: 0 }, o));
  const off = n => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 2 });
  const worldVar = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=transformed;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;uniform float uTime;uniform float uNight;'); s.uniforms.uTime = U.time; s.uniforms.uNight = U.night; };
  const mats = {
    asphalt: std({ map: T.asphalt, color: '#424347', roughness: .95, ...off(2) }),
    curb: std({ map: T.epdm, color: '#d9d3c7', ...off(1) }),
    stone: std({ map: T.stone, color: '#b3aca0', roughness: .8, ...off(3) }),
    jog: std({ map: T.epdm, color: '#b5795a', roughness: .92, ...off(5) }),
    epdm0: std({ map: T.epdm, vertexColors: true, roughness: .92, ...off(4) }),
    epdm1: std({ map: T.epdm, vertexColors: true, roughness: .92, ...off(6) }),
    epdm2: std({ map: T.epdm, vertexColors: true, roughness: .92, ...off(8) }),
    wood: std({ map: T.wood, roughness: .72 }),
    paint: std({ vertexColors: true, roughness: .62 }),
    metal: std({ vertexColors: true, roughness: .38, metalness: .55 }),
    coping: std({ map: T.stone, color: '#f1ede4', roughness: .6 }),
    rock: std({ vertexColors: true, roughness: .95, flatShading: false }),
    led: std({ color: '#efe6d6', emissive: '#ffd9a8', emissiveIntensity: 0 }),
    glow: std({ color: '#fff3df', emissive: '#ffb86c', emissiveIntensity: 0 }),
    fabric: std({ color: '#f7f1e5', roughness: .95, side: THREE.DoubleSide }),
    curtain: std({ color: '#fbf7ee', roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: .82 }),
    mist: std({ color: '#d9f0f4', roughness: .15, transparent: true, opacity: .45, side: THREE.DoubleSide, depthWrite: false }),
    jet: new THREE.MeshBasicMaterial({ map: T.jet, color: '#e9f8fb', transparent: true, opacity: .6, side: THREE.DoubleSide, depthWrite: false })
  };
  // đáy bể: xanh ngọc chuyển xanh lam + tia sáng lay động + hắt sáng ban đêm
  const poolFloor = (shallow, deep, ca) => {
    const m = std({ map: T.mosaic, roughness: .5, emissive: '#000000' });
    m.onBeforeCompile = s => {
      worldVar(s); s.uniforms.uC = { value: T.caustic }; s.uniforms.uA = { value: new THREE.Color(shallow).convertSRGBToLinear() }; s.uniforms.uB = { value: new THREE.Color(deep).convertSRGBToLinear() };
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uC;uniform vec3 uA,uB;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float dp=.5+.5*sin(vWP.x*.13+sin(vWP.z*.21)*1.3); diffuseColor.rgb*=mix(uA,uB,dp)*1.1;
          float ca=min(texture2D(uC,vWP.xz*.16+vec2(uTime*.018,uTime*.011)).r,texture2D(uC,vWP.zx*.13-vec2(uTime*.014,uTime*.02)).r);
          diffuseColor.rgb*=1.+ca*${ca.toFixed(2)};`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance+=uNight*(vec3(.04,.51,.94)*.34*(1.-dp*.45)+diffuseColor.rgb*.5)*(.85+ca*.9);`);
    };
    return m;
  };
  mats.floor = poolFloor('#1fa6b8', '#0f6e8c', .8); mats.shelf = poolFloor('#6ccdd3', '#46b7c4', .8); mats.pond = poolFloor('#3f6250', '#23463e', .25);
  mats.pond.map = T.epdm;
  const waves = [];
  const water = (op, col) => { const n = T.wave.clone(); n.needsUpdate = true; waves.push(n); return std({ color: col, roughness: .08, metalness: .15, transparent: true, opacity: op, normalMap: n, normalScale: new THREE.Vector2(.22, .22), depthWrite: false, envMapIntensity: 1.25 }); };
  mats.water = water(.3, '#2f9fb4'); mats.pondWater = water(.5, '#3a5f55');
  // lá: gió nhẹ, pháp tuyến hướng ra ngoài tán, ánh đèn hắt ban đêm
  const foliage = (map, sway, o) => {
    const m = std(Object.assign({ map, alphaTest: .38, side: THREE.DoubleSide, vertexColors: true, roughness: .9 }, o || {}));
    m.onBeforeCompile = s => {
      s.uniforms.uTime = U.time; s.uniforms.uNight = U.night;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;varying float vH;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vH=transformed.y;
        #ifdef USE_INSTANCING
        float ph=instanceMatrix[3][0]*.21+instanceMatrix[3][2]*.17;
        transformed.x+=sin(uTime*1.1+ph+position.z*.5)*${sway.toFixed(3)}*max(0.,position.y);
        transformed.z+=cos(uTime*.9+ph+position.x*.6)*${(sway * .7).toFixed(3)}*max(0.,position.y);
        #endif`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;varying float vH;')
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*(vec3(1.,.55,.22)*exp(-vH*.3)*.42)*uNight;');
    };
    return m;
  };
  mats.leaf = foliage(T.leaf, .006); mats.frond = foliage(T.frond, .008); mats.shrub = foliage(T.leaf, .02);
  mats.fcoral = foliage(T.coral, .02); mats.fyellow = foliage(T.yellow, .02); mats.fwhite = foliage(T.white, .02);
  mats.core = foliage(null, .006, { alphaTest: 0, side: THREE.FrontSide });
  const alphaDepth = map => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .38, side: THREE.DoubleSide });
  const depthOf = { leaf: alphaDepth(T.leaf), frond: alphaDepth(T.frond) };
  const NOCAST = new Set(['asphalt', 'curb', 'stone', 'jog', 'epdm0', 'epdm1', 'epdm2', 'floor', 'shelf', 'pond', 'water', 'pondWater', 'led', 'glow', 'mist', 'jet', 'shrub', 'fcoral', 'fyellow', 'fwhite']);
  const ORDER = { pondWater: 1, water: 2, curtain: 3, mist: 4, jet: 5 };

  /* ---------- gộp hình học ---------- */
  const tmpC = new THREE.Color();
  class Bag {
    constructor() { this.m = new Map(); }
    add(key, geo, mtx, col) {
      let g = geo.index ? geo.toNonIndexed() : geo; if (mtx) { if (g === geo) g = g.clone(); g.applyMatrix4(mtx); }
      if (!g.attributes.normal) g.computeVertexNormals();
      const n = g.attributes.position.count; let c = g.attributes.color && g.attributes.color.array;
      if (!c) { c = new Float32Array(n * 3); tmpC.set(col || '#ffffff').convertSRGBToLinear(); for (let i = 0; i < n; i++) { c[i * 3] = tmpC.r; c[i * 3 + 1] = tmpC.g; c[i * 3 + 2] = tmpC.b; } }
      if (!this.m.has(key)) this.m.set(key, []);
      this.m.get(key).push([g.attributes.position.array, g.attributes.normal.array, g.attributes.uv ? g.attributes.uv.array : new Float32Array(n * 2), c]);
    }
    build() {
      const r = {};
      this.m.forEach((l, key) => { const g = new THREE.BufferGeometry(); ['position', 'normal', 'uv', 'color'].forEach((nm, a) => { let t = 0; l.forEach(e => t += e[a].length); const f = new Float32Array(t); t = 0; l.forEach(e => { f.set(e[a], t); t += e[a].length; }); g.setAttribute(nm, new THREE.BufferAttribute(f, nm === 'uv' ? 2 : 3)); }); g.computeBoundingSphere(); r[key] = g; });
      return r;
    }
  }
  const zoneOf = x => x < -138 ? 0 : x < 16 ? 1 : x < 168 ? 2 : 3;
  const zones = [0, 1, 2, 3].map(() => new Bag());
  const at = (x, y, z, ry, s) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), ry || 0), typeof s === 'object' ? s : new V3(s || 1, s || 1, s || 1));
  const put = (key, geo, mtx, col) => { const g = geo.index ? geo.toNonIndexed() : geo; if (mtx) g.applyMatrix4(mtx); g.computeBoundingSphere(); zones[zoneOf(g.boundingSphere.center.x)].add(key, g, null, col); };

  const mk = (pos, uv, nor) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals(); return g; };
  // mặt phẳng ngang theo đường bao, uv theo mét
  function flat(c, y, scale, holes, rot) {
    c = ccw(c); const s = 1 / (scale || 3), all = c.concat(...(holes || [])), v2 = a => a.map(p => new THREE.Vector2(p[0], p[1]));
    const f = THREE.ShapeUtils.triangulateShape(v2(c), (holes || []).map(h => v2(ccw(h).slice().reverse())));
    if (holes) { let i = c.length; holes.forEach(h => ccw(h).slice().reverse().forEach(p => all[i++] = p)); }
    const pos = [], uv = [], nor = [], cs = Math.cos(rot || 0), sn = Math.sin(rot || 0);
    f.forEach(t => { const a = all[t[0]], b = all[t[1]], d = all[t[2]], up = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) > 0; (up ? [a, d, b] : [a, b, d]).forEach(p => { pos.push(p[0], y, p[1]); uv.push((p[0] * cs + p[1] * sn) * s, (p[1] * cs - p[0] * sn) * s); nor.push(0, 1, 0); }); });
    return mk(pos, uv, nor);
  }
  const quad = (pos, uv, a, b, c, d, s) => { [a, b, c, a, c, d].forEach(p => pos.push(p[0], p[1], p[2])); uv.push(0, 0, s, 0, s, 1, 0, 0, s, 1, 0, 1); };
  // vành từ đường bao dOut..dIn, từ y0 lên y1 (thành bể, bậc, sàn viền)
  function ring(c, dIn, dOut, y0, y1, scale) {
    const a = offset(c, dIn), b = offset(c, dOut), n = a.length, pos = [], uv = [], s = 1 / (scale || 3);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, A = a[i], B = a[j], C = b[j], D = b[i];
      [[D, y1], [A, y1], [B, y1], [D, y1], [B, y1], [C, y1]].forEach(p => { pos.push(p[0][0], p[1], p[0][1]); uv.push(p[0][0] * s, p[0][1] * s); });
      quad(pos, uv, [C[0], y0, C[1]], [D[0], y0, D[1]], [D[0], y1, D[1]], [C[0], y1, C[1]], .3);
      quad(pos, uv, [A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y1, B[1]], [A[0], y1, A[1]], .3);
    }
    return mk(pos, uv);
  }
  function prism(c, y0, y1, scale, rot) {
    c = ccw(c); const g = flat(c, y1, scale, null, rot), pos = Array.from(g.attributes.position.array), uv = Array.from(g.attributes.uv.array);
    for (let i = 0; i < c.length; i++) { const A = c[i], B = c[(i + 1) % c.length]; quad(pos, uv, [B[0], y0, B[1]], [A[0], y0, A[1]], [A[0], y1, A[1]], [B[0], y1, B[1]], .3); }
    return mk(pos, uv);
  }
  function ribbon(pts, w, y, scale, side, closed) { // side: lệch tim đường
    const pos = [], uv = [], nor = [], n = pts.length, s = 1 / (scale || 3), L = [], R = []; side = side || 0;
    for (let i = 0; i < n; i++) { const a = pts[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]; let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; L.push([pts[i][0] - tz * (side + w / 2), pts[i][1] + tx * (side + w / 2)]); R.push([pts[i][0] - tz * (side - w / 2), pts[i][1] + tx * (side - w / 2)]); }
    for (let i = 0; i < (closed ? n : n - 1); i++) { const j = (i + 1) % n; [L[i], L[j], R[j], L[i], R[j], R[i]].forEach(p => { pos.push(p[0], y, p[1]); uv.push(p[0] * s, p[1] * s); nor.push(0, 1, 0); }); }
    return mk(pos, uv, nor);
  }
  // quét biên dạng 2D dọc đường cong 3D (cầu trượt, thành cong)
  function sweep(curve, prof, seg) {
    const pos = [], uv = [], up = new V3(0, 1, 0), rows = [];
    for (let i = 0; i <= seg; i++) { const p = curve.getPoint(i / seg), t = curve.getTangent(i / seg), s = new V3().crossVectors(t, up).normalize(), u = new V3().crossVectors(s, t); rows.push(prof.map(q => p.clone().addScaledVector(s, q[0]).addScaledVector(u, q[1]))); }
    for (let i = 0; i < seg; i++) for (let j = 0; j < prof.length - 1; j++) { const a = rows[i][j], b = rows[i][j + 1], c = rows[i + 1][j + 1], d = rows[i + 1][j];[a, b, c, a, c, d].forEach(p => { pos.push(p.x, p.y, p.z); uv.push(0, 0); }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
  }
  const tube = (pts, r, seg, rad) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new V3(p[0], p[1], p[2]))), seg || 12, r, rad || 6, false);
  const cyl = (r0, r1, h, n) => new THREE.CylinderGeometry(r0, r1, h, n || 10);
  const bar = (w, h, d) => new THREE.BoxGeometry(w, h, d); // chỉ dùng cho nan, thanh mảnh
  function blob(r, det, amp, sx, sy, sz) { // khối hữu cơ biến dạng bất đối xứng
    const g = new THREE.IcosahedronGeometry(r, det), p = g.attributes.position, a = rnd() * 9, b = rnd() * 9;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r, n = 1 + amp * (Math.sin(x * 3.1 + a) * Math.cos(z * 2.7 + b) + .55 * Math.sin(y * 5.3 + a * 2 + x * 4)); p.setXYZ(i, x * r * n * sx, y * r * n * sy, z * r * n * sz); }
    // pháp tuyến trơn: ước lượng theo elip
    const N = g.attributes.normal; const v = new V3(); for (let i = 0; i < p.count; i++) { v.set(p.getX(i) / (sx * sx), p.getY(i) / (sy * sy), p.getZ(i) / (sz * sz)).normalize(); N.setXYZ(i, v.x, v.y, v.z); }
    return g;
  }
  const paintGeo = (g, f) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const q = f(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = q[0]; c[i * 3 + 1] = q[1]; c[i * 3 + 2] = q[2]; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };

  /* ---------- mặt nạ: ô nào là hardscape / thảm cỏ ---------- */
  const MW = 2048, MH = Math.round(MW * (Z1 - Z0) / (X1 - X0)), mcv = cv(MW, MH), mg = mcv.getContext('2d', { willReadFrequently: true });
  const mp = p => [(p[0] - X0) / (X1 - X0) * MW, (p[1] - Z0) / (Z1 - Z0) * MH];
  mg.fillStyle = '#000'; mg.fillRect(0, 0, MW, MH); mg.lineJoin = mg.lineCap = 'round';
  const maskPoly = (c, col, grow) => { mg.beginPath(); c.forEach((p, i) => { const m = mp(p); i ? mg.lineTo(m[0], m[1]) : mg.moveTo(m[0], m[1]); }); mg.closePath(); mg.fillStyle = mg.strokeStyle = col; mg.fill(); if (grow) { mg.lineWidth = grow * 2 * MW / (X1 - X0); mg.stroke(); } };
  const maskLine = (c, w, col) => { mg.beginPath(); c.forEach((p, i) => { const m = mp(p); i ? mg.lineTo(m[0], m[1]) : mg.moveTo(m[0], m[1]); }); mg.strokeStyle = col; mg.lineWidth = w * MW / (X1 - X0); mg.stroke(); };
  const HARD = '#f00', LAWN = '#0f0';

  /* ---------- thảm cỏ (trước, để đường và bể đè lên) ---------- */
  const lawns = [
    PL(0, [420, 720, 520, 700, 640, 680, 730, 620, 780, 560, 860, 540, 880, 640, 860, 700, 780, 760, 770, 840, 640, 845, 500, 825, 410, 810, 385, 760]),
    circle(...P(0, 580, 525), 9.2, 9.2), PL(0, [720, 470, 780, 440, 850, 465, 800, 480, 740, 490]), PL(0, [340, 690, 420, 690, 400, 740, 330, 750]), PL(0, [930, 760, 990, 760, 990, 820, 930, 820]),
    PL(1, [190, 720, 290, 730, 330, 790, 280, 850, 230, 890, 185, 860]), PL(1, [360, 470, 480, 450, 520, 510, 610, 540, 700, 540, 700, 610, 560, 580, 370, 600]), circle(...P(1, 590, 425), 8, 6.5),
    PL(1, [1070, 200, 1180, 190, 1190, 260, 1150, 320, 1100, 350, 1040, 330, 1030, 280]), PL(1, [1200, 330, 1290, 300, 1360, 420, 1290, 440, 1150, 440]),
    PL(1, [960, 560, 1040, 460, 1180, 490, 1240, 620, 1210, 720, 1150, 800, 1110, 700, 1020, 700, 990, 860, 900, 870, 850, 770]), PL(1, [360, 830, 385, 960, 520, 985, 840, 960, 860, 990, 640, 1000, 480, 1010, 390, 990]),
    PL(2, [250, 470, 330, 540, 340, 660, 270, 650, 250, 560]), PL(2, [380, 490, 450, 470, 450, 510, 390, 515]), circle(...P(2, 1105, 435), 7.2, 7), PL(2, [380, 600, 430, 590, 420, 640, 400, 760, 440, 850, 390, 860]),
    PL(2, [1060, 950, 1190, 900, 1240, 860, 1290, 720, 1320, 740, 1300, 860, 1200, 960, 1080, 980]), PL(2, [700, 750, 760, 650, 830, 660, 790, 740, 720, 800]), PL(2, [780, 960, 900, 1000, 1000, 960, 960, 1000, 850, 1000]),
    PL(3, [650, 540, 700, 470, 740, 520, 770, 620, 850, 670, 960, 665, 1025, 690, 940, 730, 890, 790, 840, 838, 770, 835, 735, 780, 745, 700, 690, 620]), circle(...P(3, 880, 505), 7.6, 7), PL(3, [580, 560, 620, 580, 640, 620, 580, 620]), PL(3, [1100, 930, 1200, 910, 1200, 990, 1150, 1020, 1090, 970])
  ].map((c, i) => c.length === 40 ? c : smooth(c, true));
  lawns.forEach(c => maskPoly(c, LAWN));

  /* ---------- đường xe, sảnh đón ---------- */
  const roads = [
    [[...P(0, 330, 158)], [...P(1, 160, 152)], [...P(1, 830, 148)]], [P(2, 860, 148), P(3, 215, 158), P(3, 1130, 160)],
    [P(1, 172, 150), P(1, 172, 392)], [P(3, 215, 150), P(3, 215, 440)],
    [P(0, 1050, 520), P(0, 1045, 940)], [P(1, 1296, 480), P(1, 1292, 860)], [P(3, 470, 520), P(3, 470, 940)]
  ];
  roads.forEach((r, i) => { const w = i < 2 ? 4.6 : 6.4, y = .06; put('curb', ribbon(smooth(r), w + .5, y - .012)); put('asphalt', ribbon(smooth(r), w, y)); maskLine(r, w + .6, HARD); });
  const aprons = [
    qrect(0, 905, 895, 1148, 1118, 3), qrect(0, 655, 1055, 960, 1116, 2.5), qrect(0, 655, 1100, 750, 1175, 2), qrect(0, 1050, 1100, 1140, 1175, 2),
    qrect(1, 1206, 830, 1368, 1040, 3), qrect(1, 975, 982, 1230, 1022, 2), qrect(1, 1268, 1020, 1366, 1068, 2),
    qrect(3, 390, 905, 562, 1112, 3), qrect(3, 540, 1060, 812, 1098, 1.6), qrect(3, 400, 1100, 505, 1175, 2),
    smooth(PL(0, [320, 158, 425, 165, 370, 232, 290, 340, 250, 372, 200, 350, 178, 280, 205, 205, 270, 165]), true), smooth(PL(1, [820, 145, 900, 180, 955, 225, 972, 320, 930, 362, 880, 320, 830, 230, 770, 170]), true),
    smooth(PL(2, [780, 200, 870, 145, 975, 160, 905, 230, 850, 320, 800, 335, 765, 280]), true), smooth(PL(3, [1060, 160, 1190, 170, 1250, 260, 1245, 355, 1205, 375, 1150, 300, 1080, 210]), true)
  ];
  aprons.forEach(c => { put('curb', flat(offset(c, .3), .048)); put('asphalt', flat(c, .06)); maskPoly(c, HARD, .4); });
  // đá hoa văn tròn ở sảnh đón
  { const c = cv(1024), g = c.getContext('2d'); g.translate(512, 512); g.fillStyle = '#cfc8bb'; g.beginPath(); g.arc(0, 0, 511, 0, 7); g.fill(); for (let r = 13; r > 0; r--) { const n = Math.max(8, r * 9), R0 = (r - 1) * 39, R1 = r * 39; for (let i = 0; i < n; i++) { const v = rr(-9, 9), d = r === 13 || r === 8 || (r > 3 && r < 8 && (i + r) % 9 < 2); g.fillStyle = d ? `rgb(${150 + v | 0},${134 + v | 0},${116 + v | 0})` : `rgb(${218 + v | 0},${211 + v | 0},${199 + v | 0})`; const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, e = 1.2 / R1; g.beginPath(); g.arc(0, 0, R1 - 1.4, a + e, b - e); g.arc(0, 0, R0 + .4, b - e, a + e, true); g.fill(); } } T.rosette = tex(c, true); }
  mats.rosette = std({ map: T.rosette, color: '#b5aea2', roughness: .75, transparent: true, ...off(4) }); NOCAST.add('rosette');
  const drops = [[...P(0, 1026, 1000), 9.4], [...P(1, 1278, 925), 9], [...P(3, 487, 1000), 8.8], [...P(0, 262, 262), 6.5], [...P(1, 905, 268), 6.6], [...P(2, 812, 240), 6.4], [...P(3, 1195, 262), 6.6]];
  drops.forEach(d => { const g = new THREE.CircleGeometry(d[2], 48); g.rotateX(-Math.PI / 2); put('rosette', g, at(d[0], .085, d[1])); const c = circle(d[0], d[1], d[2] * .36, 0, 32); put('coping', ring(c, 0, .35, .05, .4)); put('rock', flat(c, .3), null, '#4b4a30'); });

  /* ---------- đường dạo ---------- */
  const paths = [], addPath = (pts, w, jog, closed) => { const s = smooth(pts, closed); paths.push({ s, w, jog, closed }); };
  const loop = [ // trục chính liền mạch L1 -> L4
    ...PL(0, [285, 645, 380, 656, 480, 632, 600, 652, 680, 630, 730, 560, 800, 492, 900, 482, 1000, 450, 1085, 440, 1190, 450]),
    ...PL(1, [70, 428, 150, 440, 240, 420, 340, 440, 420, 418, 495, 432, 540, 500, 610, 520, 690, 545, 745, 600, 880, 612, 950, 570, 1000, 485, 1060, 412, 1140, 370, 1200, 292, 1250, 255, 1312, 282]),
    ...PL(2, [126, 342, 200, 362, 290, 430, 345, 515, 370, 562, 450, 572, 650, 565, 750, 572, 830, 612, 920, 642, 1020, 628, 1150, 652, 1240, 618, 1288, 540, 1300, 452, 1355, 422, 1430, 430]),
    ...PL(3, [280, 462, 380, 446, 530, 472, 640, 440, 740, 437, 800, 482, 795, 580, 850, 632, 960, 632, 1040, 682, 1150, 660, 1215, 690, 1222, 755, 1150, 830, 1090, 910, 1000, 938, 930, 880, 850, 842])];
  addPath(loop, 3, true);
  addPath(PL(0, [285, 645, 215, 640, 175, 720, 180, 820, 240, 872]), 2.2, true);
  addPath(PL(0, [940, 480, 972, 600, 950, 720, 880, 805, 825, 900, 795, 975, 700, 1022, 600, 1060, 540, 1040, 430, 1010, 380, 1005]), 2.6, true);
  addPath(PL(0, [240, 872, 275, 800, 340, 765, 390, 810, 430, 850, 480, 850, 520, 930, 500, 1010, 452, 1060, 450, 1140]), 1.9);
  addPath(PL(0, [540, 430, 498, 480, 492, 560, 545, 640]), 1.7); addPath(PL(0, [345, 690, 330, 740, 340, 765]), 1.4);
  addPath(PL(1, [285, 425, 330, 470, 340, 540, 312, 620, 400, 632, 560, 605, 565, 745]), 2); addPath(PL(1, [312, 620, 250, 660, 175, 650, 150, 560, 150, 440]), 1.9);
  addPath(PL(1, [312, 690, 230, 700, 185, 780, 190, 880, 245, 910, 340, 830]), 1.7);
  addPath(PL(1, [200, 970, 280, 895, 330, 960, 440, 1030, 560, 1022, 700, 985, 820, 1002, 890, 1000, 930, 912, 1010, 882, 1080, 900, 1140, 870, 1135, 790, 1115, 722, 1050, 716, 1020, 762, 1040, 830]), 2.2);
  addPath(PL(1, [950, 590, 900, 680, 845, 745, 860, 800, 900, 870, 895, 990]), 2); addPath(PL(1, [560, 620, 650, 700, 740, 715, 845, 745]), 1.9);
  addPath(PL(1, [1085, 178, 1015, 250, 1020, 345, 1095, 388, 1170, 340, 1215, 250, 1200, 180, 1140, 160]), 1.8, false, true);
  addPath(PL(1, [1070, 460, 1130, 480, 1180, 520]), 1.7);
  addPath(PL(2, [40, 240, 120, 220, 200, 235, 270, 250, 330, 330, 400, 390, 345, 515]), 1.9); addPath(PL(2, [200, 235, 300, 190, 420, 205, 540, 170, 640, 250, 655, 440, 640, 560]), 1.9); addPath(PL(2, [485, 470, 545, 340, 640, 250]), 1.8);
  addPath(PL(2, [1062, 440, 1042, 520, 1050, 590, 1080, 632]), 1.8); addPath(PL(2, [1185, 420, 1165, 480, 1240, 560]), 1.6);
  addPath(PL(2, [1300, 500, 1375, 490, 1420, 560, 1400, 640, 1335, 680, 1345, 800, 1325, 900, 1200, 950, 1060, 985, 940, 1022, 830, 995, 700, 968, 600, 930, 570, 965, 480, 1010, 405, 960, 385, 850, 385, 720, 365, 600]), 2.2);
  addPath(PL(2, [680, 740, 760, 650, 850, 648, 920, 645]), 1.9); addPath(PL(2, [680, 740, 700, 790, 640, 870, 600, 930]), 1.9); addPath(PL(2, [1060, 640, 1068, 700, 1130, 720, 1260, 690, 1335, 600]), 1.9);
  addPath(PL(3, [560, 472, 620, 580, 655, 660, 700, 730, 690, 830, 640, 860, 610, 950, 650, 1028, 740, 990, 790, 940]), 2.2, true); addPath(PL(3, [820, 850, 865, 980, 850, 1055, 895, 1115]), 1.8); addPath(PL(3, [1080, 920, 1115, 980, 1160, 1035]), 1.6);
  addPath(PL(3, [930, 425, 960, 480, 940, 560, 860, 590, 800, 540]), 1.6);
  paths.forEach(p => {
    p.s.forEach(q => { if (towers.some(t => inside(t.pts, q[0], q[1]))) stats.pathInTower++; });
    put('curb', ribbon(p.s, p.w + .36, .066, 3, 0, p.closed)); put('stone', ribbon(p.s, p.w, .08, 3, 0, p.closed)); maskLine(p.closed ? p.s.concat([p.s[0]]) : p.s, p.w + .5, HARD);
    if (p.jog) { put('jog', ribbon(p.s, 1.35, .088, 1.5, p.w / 2 + .1)); maskLine(p.s.map((q, i) => { const a = p.s[Math.max(0, i - 1)], b = p.s[Math.min(p.s.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [q[0] - (b[1] - a[1]) / l * (p.w / 2 + .1), q[1] + (b[0] - a[0]) / l * (p.w / 2 + .1)]; }), 1.7, HARD); }
    if (!p.closed) [p.s[0], p.s[p.s.length - 1]].forEach(e => put('stone', flat(circle(e[0], e[1], p.w / 2, 0, 20), .08)));
  });
  const pave = (c, y) => { put('curb', flat(offset(c, .2), (y || .08) - .014)); put('stone', flat(c, y || .08)); maskPoly(c, HARD, .3); };
  [ // sân lát: quảng trường, BBQ, sảnh cà phê, thềm quanh chân toà
    circle(...P(1, 1078, 590), 10, 10, 60, .12), circle(...P(3, 700, 775), 7, 9, 48, .1), smooth(PL(0, [700, 880, 780, 850, 830, 870, 810, 960, 740, 970, 700, 930]), true), circle(...P(0, 520, 660), 2.6), circle(...P(0, 640, 990), 6.4, 5),
    qrect(2, 1050, 530, 1235, 610, 3), qrect(1, 610, 620, 670, 690, 1.5), circle(...P(1, 935, 768), 6, 4.4, 40, .1), circle(...P(1, 240, 950), 6, 5, 40, .1), circle(...P(2, 485, 855), 5.4, 5), qrect(3, 295, 372, 440, 432, 2),
    smooth(PL(0, [160, 390, 215, 385, 240, 420, 205, 470, 215, 520, 175, 480]), true), smooth(PL(1, [925, 380, 985, 445, 960, 480, 915, 470]), true), smooth(PL(2, [735, 345, 830, 345, 785, 420, 770, 455, 735, 420]), true), smooth(PL(3, [1180, 385, 1250, 420, 1235, 470, 1225, 450]), true), qrect(0, 880, 280, 925, 385, 1.5), qrect(1, 270, 290, 330, 390, 1.5)
  ].forEach(c => pave(c));
  towers.forEach(t => { put('curb', flat(offset(t.pts, 2.1), .055)); maskPoly(t.pts, HARD, 2.2); put('stone', flat(offset(t.pts, 1.8), .072)); });

  /* ---------- bể bơi, hồ ---------- */
  const seats = []; // vùng nước nông
  function pool(c, o) {
    c = ccw(c); const w = o.w, f = o.f;
    put(o.floor || 'floor', flat(c, f, 1.6)); put(o.water || 'water', flat(c, w, 6));
    put(o.rim || 'coping', ring(c, 0, .42, .02, w + .12, 1.5)); put('led', ring(c, -.03, .01, w + .05, w + .085));
    maskPoly(c, HARD, .8);
  }
  // The Wave: Olympic 50 m, bể tầng trên, sàn gỗ
  const oly = qrect(1, 405, 806, 835, 950, 1.2); const OA = P(1, 405, 806), OB = P(1, 835, 950);
  put('wood', ring(oly, .42, 2.6, .02, .26, 2)); maskPoly(oly, HARD, 3); pool(oly, { w: .3, f: .07 });
  for (let i = 1; i < 8; i++) { const z = OA[1] + 2.3 + (OB[1] - OA[1] - 2.6) * i / 8; put('paint', flat(rrect(OA[0] + 2, z - .11, OB[0] - 2, z + .11, .05), .078), null, '#1c5f7d'); }
  const shelfW = rrect(...P(1, 470, 808), ...P(1, 752, 828), .9); put('coping', prism(shelfW, .06, .15)); put('shelf', flat(shelfW, .157, 1.6)); seats.push([P(1, 480, 818), P(1, 742, 818), 11, 0]);
  const shelfS = rrect(...P(1, 640, 925), ...P(1, 770, 948), .9); put('coping', prism(shelfS, .06, .15)); put('shelf', flat(shelfS, .157, 1.6));
  for (let i = 0; i < 3; i++) { const c = rrect(OA[0] + .02, OA[1] + 3, OA[0] + 1.6 - i * .5, OB[1] - 3, .3); put('shelf', prism(c, .06, .11 + i * .05, 1.6)); } // bậc thang chìm rộng
  const deckW = qrect(1, 335, 752, 600, 800, 1); put('wood', prism(deckW, .02, .35, 2)); put('led', ring(deckW, 0, .02, .28, .32)); maskPoly(deckW, HARD, .6);
  put('wood', prism(qrect(1, 320, 742, 610, 806, 1), .02, .19, 2)); // bậc giật cấp
  const kid = smooth(PL(1, [352, 690, 385, 672, 440, 684, 500, 670, 545, 684, 552, 722, 530, 748, 470, 742, 410, 750, 360, 742, 346, 718]), true);
  put('wood', ring(kid, .42, 1.6, .02, .5, 2)); put('led', ring(kid, 1.6, 1.62, .4, .45)); maskPoly(kid, HARD, 2); pool(kid, { w: .74, f: .5 });
  const kshelf = smooth(PL(1, [420, 690, 500, 676, 540, 690, 540, 712, 480, 716, 425, 708]), true); put('shelf', prism(kshelf, .5, .6, 1.6)); seats.push([P(1, 440, 700), P(1, 525, 698), 4, 0, .6]);
  const island = (x, z, r, y, jac) => { const c = circle(x, z, r, r * .82, 30, .06); put('coping', ring(c, 0, .35, y - .25, y + .22, 1.5)); if (jac) { put('shelf', flat(c, y - .02, 1.2)); put('water', flat(c, y + .1, 4)); } else put('rock', flat(c, y + .16), null, '#4c4b30'); return [x, z, r]; };
  const isles = [island(...P(1, 540, 902), 2.6, .3)]; island(...P(1, 470, 905), 1.7, .3, true);
  // The Sand: bể vô cực dáng tự do, đảo cây và Jacuzzi
  const lag = smooth(PL(2, [688, 845, 720, 818, 800, 814, 900, 814, 1000, 814, 1100, 814, 1180, 818, 1192, 860, 1165, 915, 1120, 938, 1070, 925, 1015, 902, 960, 922, 900, 962, 840, 968, 790, 932, 745, 905, 700, 885]), true);
  put('wood', ring(lag, .42, 1.3, .02, .24, 2)); maskPoly(lag, HARD, 1.8); pool(lag, { w: .3, f: .07 });
  const lshelf = smooth(PL(2, [800, 820, 900, 818, 990, 820, 975, 850, 900, 862, 830, 852]), true); put('coping', prism(lshelf, .06, .15)); put('shelf', flat(lshelf, .157, 1.6)); seats.push([P(2, 820, 834), P(2, 975, 834), 7, 0]);
  isles.push(island(...P(2, 738, 862), 2.5, .3), island(...P(2, 1132, 866), 3, .3)); island(...P(2, 1055, 850), 1.8, .3, true); island(...P(2, 850, 915), 1.8, .3, true);
  const up2 = smooth(PL(2, [835, 700, 870, 684, 930, 682, 985, 684, 978, 730, 962, 768, 890, 772, 815, 770, 812, 735]), true);
  put('wood', ring(up2, .42, 1.4, .02, .5, 2)); put('led', ring(up2, 1.4, 1.42, .4, .45)); maskPoly(up2, HARD, 1.8); pool(up2, { w: .74, f: .5 });
  put('shelf', prism(smooth(PL(2, [830, 742, 900, 748, 958, 742, 955, 764, 890, 767, 822, 765]), true), .5, .6, 1.6)); seats.push([P(2, 840, 755), P(2, 945, 755), 5, Math.PI, .6]);
  const deck2 = qrect(2, 992, 738, 1192, 804, 1), deck3 = qrect(2, 800, 782, 1192, 805, .8);
  put('wood', prism(offset(deck2, .7), .02, .17, 2)); put('wood', prism(deck2, .02, .33, 2)); put('wood', prism(deck3, .02, .32, 2)); put('led', ring(deck2, 0, .02, .26, .3)); maskPoly(deck2, HARD, 1.2); maskPoly(deck3, HARD, .6);
  // hồ cảnh quan, hồ sen
  const ponds = [PL(0, [525, 870, 640, 852, 665, 885, 610, 935, 580, 960, 585, 1030, 530, 1005, 530, 940]), PL(0, [445, 890, 490, 895, 508, 940, 480, 985, 435, 965, 425, 925]), PL(0, [470, 1062, 520, 1065, 525, 1100, 495, 1115, 468, 1100]),
    PL(3, [1105, 700, 1165, 712, 1178, 742, 1120, 775, 1075, 830, 1052, 895, 1005, 905, 985, 850, 978, 785, 1040, 742]), PL(3, [880, 905, 935, 912, 985, 955, 960, 1000, 935, 1040, 885, 1042, 875, 980]), PL(2, [225, 290, 262, 275, 305, 290, 310, 325, 275, 340, 240, 322])].map(c => smooth(c, true));
  ponds.forEach(c => { put('pond', flat(c, .06, 2)); put('pondWater', flat(c, .15, 6)); put('coping', ring(c, 0, .3, .02, .2, 1.5)); maskPoly(c, HARD, .5); });
  const streams = [smooth(PL(2, [20, 190, 80, 180, 140, 250, 190, 290, 240, 305])), smooth(PL(2, [300, 325, 330, 400, 390, 440, 430, 420, 470, 380, 440, 330]))];
  streams.forEach(s => { put('pond', ribbon(s, 1.7, .092)); put('pondWater', ribbon(s, 1.7, .125, 5)); maskLine(s, 2.4, HARD); });

  /* ---------- sân chơi EPDM ---------- */
  const EP = { blue: '#4f8fb3', deep: '#2f6f93', cream: '#e6dcc4', grey: '#b9bcba', jade: '#7fbfb8', sand: '#d8c7a4', white: '#f3f1ea', yellow: '#e2b84a', coral: '#d9795f' };
  const epdm = (c, col, l) => { put('epdm' + (l || 0), flat(c, .084 + (l || 0) * .008, 1.2), null, col); if (!l) { put('curb', flat(offset(c, .22), .068)); maskPoly(c, HARD, .5); } };
  const pad = circle(...P(1, 262, 590), 5.4, 7.6, 60, .07); epdm(pad, EP.jade); epdm(circle(...P(1, 262, 590), 4.2, 6, 50, .1), '#a9d6d0', 1); epdm(circle(...P(1, 250, 570), 2.4, 2, 30, .12), EP.white, 2); epdm(circle(...P(1, 275, 620), 1.8, 1.5, 30, .12), EP.grey, 2);
  const kids0 = smooth(PL(0, [300, 815, 350, 808, 385, 860, 408, 905, 372, 945, 365, 1020, 280, 1040, 205, 985, 240, 930, 305, 915, 292, 860]), true); epdm(kids0, '#8fb2cb'); epdm(circle(...P(0, 285, 985), 4.6, 3.4, 40, .12), EP.cream, 1); epdm(circle(...P(0, 335, 880), 2.4, 3, 40, .1), EP.blue, 1);
  const wp = smooth(PL(2, [432, 645, 485, 612, 520, 640, 512, 700, 560, 735, 640, 738, 652, 800, 620, 842, 560, 850, 500, 822, 430, 780, 402, 720]), true); epdm(wp, '#6fa3bd'); epdm(circle(...P(2, 470, 680), 5, 5.4, 40, .12), EP.cream, 1); epdm(circle(...P(2, 588, 795), 5.6, 4.6, 40, .1), EP.deep, 1); epdm(circle(...P(2, 500, 770), 4.4, 2.8, 36, .12), EP.sand, 1); epdm(circle(...P(2, 455, 660), 2, 2, 30, .1), EP.yellow, 2); epdm(circle(...P(2, 560, 778), 1.4, 1.2, 24, .1), EP.cream, 2);
  const wet = smooth(PL(2, [535, 640, 610, 622, 718, 640, 700, 690, 630, 728, 575, 700, 540, 670]), true); epdm(wet, EP.sand); epdm(circle(...P(2, 620, 668), 6.4, 3.6, 40, .1), '#ece4d2', 1); [[585, 660, 1.1, EP.yellow], [625, 650, .7, EP.coral], [655, 680, .9, EP.blue], [610, 695, .6, EP.jade]].forEach(a => epdm(circle(...P(2, a[0], a[1]), a[2], 0, 24), a[3], 2));
  const kids3 = smooth(PL(3, [645, 925, 715, 880, 785, 900, 775, 950, 705, 990, 640, 985]), true); epdm(kids3, '#8fb2cb'); epdm(circle(...P(3, 705, 935), 3.8, 3, 36, .1), EP.cream, 1); epdm(circle(...P(3, 750, 915), 1.5, 1.4, 24, .1), EP.coral, 2);
  { // đường chạy trẻ em có số và vạch
    const c = cv(1024, 128), g = c.getContext('2d'); g.fillStyle = '#3d7fa6'; g.fillRect(0, 0, 1024, 128); g.fillStyle = g.strokeStyle = '#f5f3ec'; g.lineWidth = 6; g.strokeRect(3, 5, 1018, 118); g.font = 'bold 74px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 10; i++) { g.fillText(i + 1, i * 102.4 + 51, 66); g.fillRect(i * 102.4, 5, 5, 118); }
    T.track = tex(c, true); mats.track = std({ map: T.track, ...off(9) }); NOCAST.add('track');
    [[...P(2, 588, 795), 4.4, .2, 2.7], [...P(0, 285, 985), 4.4, 3.3, 5.6]].forEach(a => { const g2 = new THREE.RingGeometry(a[2] - .55, a[2] + .55, 40, 1, a[3], a[4] - a[3]), p = g2.attributes.position, uv = g2.attributes.uv; for (let i = 0; i < p.count; i++) { const t = Math.atan2(p.getY(i), p.getX(i)); uv.setXY(i, (((t < 0 ? t + 6.2832 : t) - a[3]) / (a[4] - a[3])), Math.hypot(p.getX(i), p.getY(i)) > a[2] ? 1 : 0); } for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); g2.rotateX(-Math.PI / 2); put('track', g2, at(a[0], .108, a[1])); });
  }

  /* ---------- sân thể thao (vạch bằng CanvasTexture) ---------- */
  function court(name, w, d, draw) { const s = 1024 / Math.max(w, d), c = cv(Math.round(w * s), Math.round(d * s)), g = c.getContext('2d'); g.scale(s, s); g.lineWidth = .06; g.strokeStyle = '#f6f4ee'; draw(g); g.globalAlpha = .05; for (let i = 0; i < 3000; i++) { g.fillStyle = i % 2 ? '#000' : '#fff'; g.fillRect(rnd() * w, rnd() * d, .05, .05); } mats[name] = std({ map: tex(c, true), roughness: .88, ...off(5) }); NOCAST.add(name); return (x, z) => { const g2 = new THREE.PlaneGeometry(w, d); g2.rotateX(-Math.PI / 2); put(name, g2, at(x, .09, z)); const r = rrect(x - w / 2, z - d / 2, x + w / 2, z + d / 2, .1); put('curb', flat(offset(r, .3), .07)); maskPoly(r, HARD, .9); }; }
  const pb = court('pickle', 15.4, 15, g => { g.fillStyle = '#3f5845'; g.fillRect(0, 0, 15.4, 15); for (const x of [.8, 8.5]) { g.fillStyle = '#2c506e'; g.fillRect(x, .8, 6.1, 13.4); g.strokeRect(x, .8, 6.1, 13.4); g.fillStyle = '#3a627f'; g.fillRect(x, 7.5 - 2.13, 6.1, 4.26); g.strokeRect(x, 7.5 - 2.13, 6.1, 4.26); g.beginPath(); g.moveTo(x + 3.05, .8); g.lineTo(x + 3.05, 5.37); g.moveTo(x + 3.05, 9.63); g.lineTo(x + 3.05, 14.2); g.stroke(); } });
  const bb = court('basket', 12.4, 13.4, g => { g.fillStyle = '#c9b089'; g.fillRect(0, 0, 12.4, 13.4); g.fillStyle = '#a9785a'; g.beginPath(); g.arc(6.2, 1.6, 5.6, 0, 7); g.fill(); g.fillStyle = '#44637c'; g.fillRect(3.75, .5, 4.9, 5.8); g.strokeRect(.4, .5, 11.6, 12.4); g.strokeRect(3.75, .5, 4.9, 5.8); g.beginPath(); g.arc(6.2, 6.3, 1.8, 0, 7); g.stroke(); g.beginPath(); g.arc(6.2, 1.6, 5.6, 0, Math.PI); g.stroke(); g.beginPath(); g.arc(6.2, 12.9, 1.8, Math.PI, 0); g.stroke(); });
  const fs = court('futsal', 11.4, 16.6, g => { for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#49603a' : '#405533'; g.fillRect(0, i * 1.85, 11.4, 1.86); } g.strokeRect(.7, .7, 10, 15.2); g.beginPath(); g.moveTo(.7, 8.3); g.lineTo(10.7, 8.3); g.stroke(); g.beginPath(); g.arc(5.7, 8.3, 1.8, 0, 7); g.stroke(); g.beginPath(); g.arc(5.7, .7, 3, 0, Math.PI); g.stroke(); g.beginPath(); g.arc(5.7, 15.9, 3, Math.PI, 0); g.stroke(); });
  const pbs = [P(0, 1127, 325), P(0, 1291, 325)]; pbs.forEach(p => pb(p[0], p[1])); const bbp = P(3, 337, 303), fsp = P(3, 463, 290); bb(...bbp); fs(...fsp);
  const line = (a, b, r, key, col) => { const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A), g = cyl(r, r, d.length(), 6); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()))); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); put(key || 'metal', g, null, col || '#3a3632'); };
  { const c = cv(64), g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(0, 0, 64, 64); T.net = tex(c, false, true); mats.net = std({ map: T.net, alphaMap: T.net, transparent: true, opacity: .75, color: '#e8e8e2', side: THREE.DoubleSide, depthWrite: false }); NOCAST.add('net'); ORDER.net = 3; }
  const net = (x0, z0, x1, z1, y0, y1, s) => { const l = Math.hypot(x1 - x0, z1 - z0), pos = [], uv = []; [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]].forEach(q => { pos.push(x0 + (x1 - x0) * q[0], y0 + (y1 - y0) * q[1], z0 + (z1 - z0) * q[0]); uv.push(q[0] * l / s, q[1] * (y1 - y0) / s); }); put('net', mk(pos, uv)); };
  pbs.forEach(p => [-3.85, 3.85].forEach(o => { net(p[0] + o - 3.2, p[1], p[0] + o + 3.2, p[1], .12, .95, .12); [-3.25, 3.25].forEach(e => line([p[0] + o + e, .09, p[1]], [p[0] + o + e, 1, p[1]], .035)); line([p[0] + o - 3.25, .97, p[1]], [p[0] + o + 3.25, .97, p[1]], .025, 'paint', '#f4f1ea'); }));
  const fence = (x, z, w, d, h) => { const c = [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]]; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3); net(a[0], a[1], b[0], b[1], .1, h, .22); for (let j = 0; j < n; j++) line([a[0] + (b[0] - a[0]) * j / n, .05, a[1] + (b[1] - a[1]) * j / n], [a[0] + (b[0] - a[0]) * j / n, h, a[1] + (b[1] - a[1]) * j / n], .03); line([a[0], h, a[1]], [b[0], h, b[1]], .03); } };
  pbs.forEach(p => fence(p[0], p[1], 15.4, 15, 2.4)); fence(fsp[0], fsp[1], 11.4, 16.6, 3);
  [-1, 1].forEach(s => { const z = fsp[1] + s * 7.6, x = fsp[0]; line([x - 1.5, .1, z], [x - 1.5, 2, z], .05, 'paint', '#f4f1ea'); line([x + 1.5, .1, z], [x + 1.5, 2, z], .05, 'paint', '#f4f1ea'); line([x - 1.5, 2, z], [x + 1.5, 2, z], .05, 'paint', '#f4f1ea'); net(x - 1.5, z + s * .5, x + 1.5, z + s * .5, .1, 2, .14); });
  { const x = bbp[0], z = bbp[1] - 6.7; put('metal', tube([[x, .05, z - .6], [x, 2.4, z - .55], [x, 3.3, z - .1], [x, 3.4, z + .5]], .09, 20, 8), null, '#33363a'); put('mist', new THREE.PlaneGeometry(1.8, 1.05), at(x, 3.45, z + .55)); const t = new THREE.TorusGeometry(.23, .02, 6, 20); t.rotateX(Math.PI / 2); put('metal', t, at(x, 3.05, z + .85), '#d0583a'); }

  /* ---------- mẫu lặp (instancing) ---------- */
  const protos = {}, defProto = (n, f) => { const b = new Bag(); f((key, g, m, c) => b.add(key, g, m, c)); protos[n] = { geo: b.build(), list: [[], [], [], []] }; };
  const place = (n, x, z, ry, s, y, col, free) => { if (cornerOut(x, z) || !free && inTower(x, z)) { stats.rejected++; return false; } protos[n].list[zoneOf(x)].push([x, y === undefined ? groundAt(x, z) : y, z, ry || 0, s || 1, col]); stats.placed.push([n, x, z]); return true; };
  const BR = '#4a3b2f', CH = '#b99a7b', TE = '#8a6044', CR = '#f4f1ea';
  defProto('lounger', a => { // ghế chữ S ngập nước
    const s = new THREE.SplineCurve([[-.98, .1], [-.72, .2], [-.42, .15], [-.12, .1], [.14, .26], [.38, .3], [.62, .2], [.96, .12]].map(p => new THREE.Vector2(p[0], p[1]))).getPoints(LOW ? 14 : 24);
    s.reverse(); // đầu ghế nâng cao hơn
    const top = s.map(p => new THREE.Vector2(p.x, p.y + (p.x < -.4 ? (-.4 - p.x) * .75 : 0) + .05)), sh = new THREE.Shape(top.concat(top.slice().reverse().map(p => new THREE.Vector2(p.x, p.y - .09))));
    const g = new THREE.ExtrudeGeometry(sh, { depth: .56, bevelEnabled: true, bevelSize: .035, bevelThickness: .04, bevelSegments: 2, steps: 1 }); g.translate(0, .02, -.28); g.rotateY(-Math.PI / 2); a('paint', g, null, CR);
  });
  defProto('daybed', a => { // ghế nằm trên sàn gỗ
    const s = [[-.95, .3], [.3, .3], [.95, .72]].map(p => new THREE.Vector2(p[0], p[1])), sh = new THREE.Shape([...s, ...s.slice().reverse().map(p => new THREE.Vector2(p.x, p.y - .06))]), g = new THREE.ExtrudeGeometry(sh, { depth: .6, bevelEnabled: false }); g.translate(0, 0, -.3); a('paint', g, null, TE);
    const s2 = s.map(p => new THREE.Vector2(p.x * .97, p.y + .09)), sh2 = new THREE.Shape([...s2, ...s2.slice().reverse().map(p => new THREE.Vector2(p.x, p.y - .085))]), g2 = new THREE.ExtrudeGeometry(sh2, { depth: .5, bevelEnabled: true, bevelSize: .03, bevelThickness: .04, bevelSegments: 2 }); g2.translate(0, 0, -.25); a('fabric', g2);
    [[-.8, -.24], [-.8, .24], [.55, -.24], [.55, .24]].forEach(q => a('paint', cyl(.025, .02, .3, 6), at(q[0], .15, q[1]), BR));
  });
  defProto('umbrella', a => {
    const n = 8, pos = [], uv = [], R = 1.55, seg = 5, pt = (i, j) => { const t = i / (n * 2) * 6.2832, r = R * j / seg, sag = (i % 2 ? .09 : 0) * (j / seg); return [Math.cos(t) * r * (i % 2 ? .955 : 1), 2.72 - Math.pow(j / seg, 1.35) * .55 - sag, Math.sin(t) * r * (i % 2 ? .955 : 1)]; };
    for (let i = 0; i < n * 2; i++) { for (let j = 0; j < seg; j++) quad(pos, uv, pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1), 1); const e = pt(i, seg), f = pt(i + 1, seg); quad(pos, uv, e, f, [f[0], f[1] - .13, f[2]], [e[0], e[1] - .13, e[2]], 1); }
    a('fabric', mk(pos, uv)); a('paint', cyl(.03, .035, 2.7, 8), at(0, 1.36, 0), TE); a('paint', cyl(.28, .32, .08, 18), at(0, .05, 0), '#8b867d'); a('paint', new THREE.SphereGeometry(.05, 8, 6), at(0, 2.76, 0), TE);
  });
  defProto('cabana', a => { // khung champagne, mái nan gỗ thưa, 4 rèm voan
    const W = 1.45, H = 2.55; for (const x of [-W, W]) for (const z of [-W, W]) a('metal', cyl(.045, .045, H, 8), at(x, H / 2, z), CH);
    for (const s of [-W, W]) { a('metal', bar(W * 2 + .2, .1, .08), at(0, H, s), CH); a('metal', bar(.08, .1, W * 2 + .2), at(s, H, 0), CH); }
    for (let i = 0; i < 15; i++) a('paint', bar(W * 2 + .42, .06, .05), at(0, H + .09, -W - .1 + i * (W * 2 + .2) / 14), i % 3 ? TE : '#9a6d4d');
    a('paint', prism(rrect(-1.05, -.85, 1.05, .85, .12), .12, .34), null, TE); a('fabric', prism(rrect(-1, -.8, 1, .8, .18), .34, .5)); for (const x of [-.55, 0, .55]) a('fabric', blob(.24, 1, 0, 1, .55, .5), at(x, .62, -.6));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { // rèm buộc eo, xếp ly mềm
      const nu = 14, nv = 9, P0 = (i, j) => { const v = j / nv, wst = v < .58 ? 1 - .62 * sstep(0, .58, v) : .38 + .3 * sstep(.58, 1, v), u = i / nu, w = .95 * wst * u, fold = Math.sin(u * 22) * .045 * (1 - v * .3); return [sx * (W - .04 - w), H - .05 - v * (H - .14), sz * (W + fold)]; }, pos = [], uv = [];
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) quad(pos, uv, P0(i, j), P0(i + 1, j), P0(i + 1, j + 1), P0(i, j + 1), 1); a('curtain', mk(pos, uv));
    }
    a('glow', new THREE.SphereGeometry(.07, 10, 8), at(0, H - .12, 0)); a('metal', cyl(.006, .006, .1, 4), at(0, H - .03, 0), CH);
  });
  defProto('bollard', a => { for (const x of [-.09, .09]) for (const z of [-.09, .09]) a('metal', cyl(.011, .011, .55, 5), at(x, .29, z), BR); a('metal', cyl(.145, .145, .03, 14), at(0, .015, 0), BR); a('metal', cyl(.13, .15, .035, 14), at(0, .575, 0), BR); a('glow', cyl(.055, .055, .3, 10), at(0, .27, 0)); });
  defProto('bench', a => { for (let i = 0; i < 5; i++) a('paint', bar(1.8, .035, .075), at(0, .44, -.18 + i * .09), TE); for (let i = 0; i < 3; i++) a('paint', bar(1.8, .07, .03), at(0, .58 + i * .11, -.25 - i * .03), TE); for (const x of [-.7, .7]) a('metal', tube([[x, 0, .16], [x, .4, .18], [x, .41, -.2], [x, .86, -.34]], .022, 14, 5), null, BR); });
  defProto('dining', a => { a('paint', cyl(.46, .46, .035, 24), at(0, .74, 0), TE); a('metal', cyl(.03, .16, .72, 8), at(0, .36, 0), BR); for (let i = 0; i < 4; i++) { const t = i * 1.5708 + .78, m = at(Math.cos(t) * .82, 0, Math.sin(t) * .82, -t + 1.5708), q = (g, x, y, z) => { g.translate(x, y, z); return g; }; a('fabric', q(cyl(.23, .21, .07, 14), 0, .45, 0), m); a('metal', q(cyl(.02, .2, .42, 8), 0, .21, 0), m, BR); const b = new THREE.CylinderGeometry(.25, .23, .34, 12, 1, true, -1.1, 2.2); a('fabric', q(b, 0, .64, 0), m); } });
  defProto('pergola', a => { const W = 2.6, D = 1.9, H = 2.6; for (const x of [-W, W]) for (const z of [-D, D]) { a('paint', cyl(.07, .08, H, 8), at(x, H / 2, z), TE); a('coping', cyl(.16, .18, .22, 12), at(x, .11, z)); } for (const z of [-D, D]) a('paint', bar(W * 2 + .9, .16, .08), at(0, H, z), TE); for (let i = 0; i < 17; i++) a('paint', bar(.05, .12, D * 2 + 1), at(-W - .3 + i * (W * 2 + .6) / 16, H + .13, 0), '#96694a'); for (const x of [-1.2, 1.2]) a('glow', new THREE.SphereGeometry(.09, 10, 8), at(x, H - .25, 0)); });
  defProto('gazebo', a => { // chòi tròn mái lá cong
    const p = []; for (let i = 0; i <= 10; i++) { const t = i / 10; p.push(new THREE.Vector2(.05 + t * 2.3, 3.7 - Math.pow(t, .72) * 1.25)); } p.push(new THREE.Vector2(2.3, 2.36), new THREE.Vector2(.1, 2.7)); const g = new THREE.LatheGeometry(p, 28); a('paint', g, null, '#8d7352');
    for (let i = 0; i < 6; i++) { const t = i * 1.0472; a('paint', cyl(.06, .07, 2.6, 8), at(Math.cos(t) * 1.8, 1.3, Math.sin(t) * 1.8), TE); } a('wood', cyl(2.1, 2.15, .16, 28), at(0, .08, 0)); a('fabric', new THREE.TorusGeometry(1.35, .2, 8, 24, 4.4).rotateX(Math.PI / 2), at(0, .46, 0)); a('glow', new THREE.SphereGeometry(.12, 10, 8), at(0, 2.35, 0)); });
  defProto('palmspray', a => { // trụ phun hình cây cọ vàng
    a('paint', tube([[0, 0, 0], [.05, 1.4, 0], [0, 2.7, 0]], .085, 10, 8), null, '#33479b'); for (let i = 0; i < 6; i++) { const t = i * 1.0472, c = new THREE.CatmullRomCurve3([[0, 2.7], [.5, 2.95], [1, 2.75], [1.3, 2.35]].map(p => new V3(Math.cos(t) * p[0], p[1], Math.sin(t) * p[0]))); a('paint', sweep(c, [[-.22, -.05], [0, .04], [.22, -.05], [0, .02], [-.22, -.05]], 8), null, '#e6b73a'); const j = new THREE.CylinderGeometry(.03, .12, 2.2, 6, 1, true); a('jet', j, at(Math.cos(t) * 1.3, 1.2, Math.sin(t) * 1.3)); } });
  defProto('arch', a => { const c = (r, x) => tube([[-r, 0, x], [-r, 1.3, x], [-r * .75, 2.2, x], [0, 2.6, x], [r * .75, 2.2, x], [r, 1.3, x], [r, 0, x]], .055, 26, 8); ['#d8604b', '#e2b84a', '#4f9aa8', '#6b8fc0'].forEach((q, i) => a('paint', c(1.25, i * .85 - 1.3), null, q)); const g = new THREE.CylinderGeometry(1.2, 1.2, 2.4, 20, 1, true, 0, Math.PI); g.rotateZ(Math.PI / 2); g.rotateY(Math.PI / 2); a('mist', g, at(0, 1.35, 0)); });
  defProto('fountain', a => { for (let i = 0; i < 6; i++) { const t = i * 1.0472; a('jet', tube([[Math.cos(t) * .9, 0, Math.sin(t) * .9], [Math.cos(t) * .7, .9, Math.sin(t) * .7], [Math.cos(t) * .3, 1.1, Math.sin(t) * .3], [0, .1, 0]], .035, 12, 5)); } a('jet', new THREE.CylinderGeometry(.03, .09, 1.7, 7, 1, true), at(0, .85, 0)); });
  defProto('lily', a => { const g = new THREE.CircleGeometry(.34, 14, .25, 5.8); g.rotateX(-Math.PI / 2); a('paint', g, null, '#5c8248'); });
  defProto('lotus', a => { for (let r = 0; r < 2; r++) for (let i = 0; i < 7; i++) { const g = new THREE.SphereGeometry(.13, 6, 4); g.scale(.45, 1, .2); g.translate(0, .13, 0); g.rotateX(.95 - r * .5); a('paint', g, at(0, 0, 0, i * .8976 + r * .4), r ? '#f7d3dc' : '#e9a4b6'); } });
  defProto('rock', a => a('rock', blob(.5, 2, .13, 1.2, .62, .9), null, '#a39c90')); defProto('rock2', a => a('rock', blob(.5, 2, .2, .8, .9, 1.1), null, '#8d887e'));

  // cây bóng mát: lõi 5-6 khối cầu biến dạng + lớp lá bên ngoài
  function treeProto(n, H, spread, squash) {
    defProto(n, a => {
      const bl = [], N = 5 + (rnd() > .5 ? 1 : 0); for (let i = 0; i < N; i++) { const t = i / N * 6.283 + rr(-.4, .4), d = i ? spread * rr(.34, .56) : 0; bl.push([Math.cos(t) * d, H * .67 + (i ? rr(-.55, .4) : .75), Math.sin(t) * d, spread * (i ? rr(.4, .56) : .62)]); }
      a('paint', tube([[0, -.1, 0], [rr(-.1, .1), H * .25, rr(-.1, .1)], [rr(-.2, .2), H * .6, rr(-.2, .2)]], .13, 6, 7), null, '#6d5a49'); bl.slice(1).forEach(b => a('paint', tube([[0, H * .32, 0], [b[0] * .45, H * .46, b[2] * .45], [b[0] * .9, b[1], b[2] * .9]], .055, 4, 5), null, '#6d5a49'));
      const y0 = H * .42, y1 = H * 1.05, shade = (x, y, z) => { const v = .5 + .5 * sstep(y0, y1, y); return [v, v, v]; };
      bl.forEach(b => { const g = blob(b[3] * .74, 1, .1, rr(.9, 1.15), squash, rr(.9, 1.15)); g.translate(b[0], b[1], b[2]); a('core', paintGeo(g, (x, y, z) => shade(x, y, z).map(v => v * .5))); });
      const pos = [], uv = [], nor = [], v = new V3(), e1 = new V3(), e2 = new V3(), cnt = LOW ? 17 : 28;
      bl.forEach(b => { for (let i = 0; i < cnt; i++) { const y = 1 - i / cnt * 1.75, r = Math.sqrt(Math.max(0, 1 - y * y)), t = i * 2.39996 + b[0]; v.set(Math.cos(t) * r, y, Math.sin(t) * r); const R = b[3] * rr(.72, 1.02), cx = b[0] + v.x * R, cy = b[1] + v.y * R * squash, cz = b[2] + v.z * R; e1.set(-Math.sin(t), rr(-.4, .4), Math.cos(t)).normalize(); e2.crossVectors(v, e1).normalize().addScaledVector(v, rr(.1, .7)).normalize(); const s = spread * rr(.25, .36); const q = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]; const nn = new V3(cx, (cy - H * .6) * 1.25, cz).normalize().lerp(v, .45).normalize(); q.forEach(w => { pos.push(cx + (e1.x * w[0] + e2.x * w[1]) * s, cy + (e1.y * w[0] + e2.y * w[1]) * s, cz + (e1.z * w[0] + e2.z * w[1]) * s); uv.push(w[0] * .5 + .5, w[1] * .5 + .5); nor.push(nn.x, nn.y, nn.z); }); } });
      a('leaf', paintGeo(mk(pos, uv, nor), shade));
    });
  }
  treeProto('treeA', 7, 2.7, .82); treeProto('treeB', 8.6, 3, .92); treeProto('treeC', 5.6, 2.3, .74);
  function palmProto(n, H, lean, L, segF, segT) {
    defProto(n, a => {
      const tr = tube([[0, -.1, 0], [lean * .15, H * .35, 0], [lean * .5, H * .7, .05], [lean, H, .1]], .16, segT || 14, segT ? 6 : 8); a('paint', paintGeo(tr, (x, y) => { const s = .75 + .25 * (Math.sin(y * 19) > 0 ? 1 : 0); return [.30 * s, .215 * s, .15 * s]; })); a('paint', blob(.3, segT ? 0 : 1, .1, 1, 1.2, 1), at(lean, H, .1), '#7c6443');
      const pos = [], uv = [], nor = [], NF = 12, seg = segF || (LOW ? 5 : 8);
      for (let i = 0; i < NF; i++) { const t = i * 2.39996, el = i < 4 ? rr(.85, 1.1) : i < 8 ? rr(.45, .65) : rr(.05, .25), len = L * rr(.9, 1.08), dx = Math.cos(t), dz = Math.sin(t), rows = []; let x = 0, y = 0, an = el; for (let j = 0; j <= seg; j++) { const u = j / seg, w = .7 * Math.sin(Math.min(1, u * 3.4 + .3) * 1.57) * (1 - u * u * .45); rows.push([[lean + dx * x - dz * w, H + .1 + y - w * .42, .1 + dz * x + dx * w], [lean + dx * x, H + .1 + y, .1 + dz * x], [lean + dx * x + dz * w, H + .1 + y - w * .42, .1 + dz * x - dx * w], u]); x += Math.cos(an) * len / seg; y += Math.sin(an) * len / seg; an -= (1.75 + .3 * el) / seg * (.6 + u); }
        for (let j = 0; j < seg; j++) for (let s = 0; s < 2; s++) { const A = rows[j], B = rows[j + 1], u0 = s * .5, u1 = u0 + .5; [[A, s, u0], [A, s + 1, u1], [B, s + 1, u1], [A, s, u0], [B, s + 1, u1], [B, s, u0]].forEach(q => { const p = q[0][q[1]]; pos.push(...p); uv.push(q[2], q[0][3]); const nx = (p[0] - lean) * .22, nz = (p[2] - .1) * .22, l = Math.hypot(nx, 1, nz); nor.push(nx / l, 1 / l, nz / l); }); } }
      a('frond', paintGeo(mk(pos, uv, nor), (x, y, z) => { const v = .62 + .4 * sstep(H - 1.6, H + 1.1, y); return [v, v, v]; }));
    });
  }
  palmProto('palmA', 7.2, .55, 3.1); palmProto('palmB', 8.8, -.75, 3.3); palmProto('palmC', 5.4, .35, 2.8);
  function shrubProto(n, key, H, W, cards) { defProto(n, a => { const pos = [], uv = [], nor = []; for (let i = 0; i < cards; i++) { const t = i * 2.39996, d = i ? W * rr(.15, .42) : 0, cx = Math.cos(t) * d, cz = Math.sin(t) * d, h = H * rr(.8, 1.15), w = W * rr(.42, .6), ax = Math.cos(t + 1.3), az = Math.sin(t + 1.3), tx = Math.cos(t) * .45 * h, tz = Math.sin(t) * .45 * h; [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]].forEach(q => { const p = [cx + ax * q[0] * w + tx * q[1], q[1] * h - .04, cz + az * q[0] * w + tz * q[1]]; pos.push(...p); uv.push(q[0] * .5 + .5, .08 + q[1] * .88); const l = Math.hypot(p[0], 1.1, p[2]); nor.push(p[0] / l, 1.1 / l, p[2] / l); }); } a(key, paintGeo(mk(pos, uv, nor), (x, y) => { const v = .45 + .6 * clamp(y / H, 0, 1); return [v, v, v]; })); }); }
  shrubProto('shrub', 'shrub', .85, 1.05, LOW ? 5 : 7); shrubProto('coral', 'fcoral', .62, .85, LOW ? 4 : 6); shrubProto('yellow', 'fyellow', .55, .8, LOW ? 4 : 6); shrubProto('white', 'fwhite', .55, .8, LOW ? 4 : 6);

  /* ---------- địa hình mềm ---------- */
  const md = mg.getImageData(0, 0, MW, MH).data, hard = (x, z) => { const i = clamp((x - X0) / (X1 - X0) * MW | 0, 0, MW - 1), j = clamp((z - Z0) / (Z1 - Z0) * MH | 0, 0, MH - 1); return md[(j * MW + i) * 4] > 60; }, lawnAt = (x, z) => { const i = clamp((x - X0) / (X1 - X0) * MW | 0, 0, MW - 1), j = clamp((z - Z0) / (Z1 - Z0) * MH | 0, 0, MH - 1); return md[(j * MW + i) * 4 + 1] > 128 && md[(j * MW + i) * 4] < 60; };
  const GX = 449, GZ = 89, dx = (X1 - X0) / (GX - 1), dz = (Z1 - Z0) / (GZ - 1); let near = new Float32Array(GX * GZ);
  for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) { const x = X0 + i * dx, z = Z0 + j * dz; let h = 0; for (const o of [[0, 0], [.6, 0], [-.6, 0], [0, .6], [0, -.6], [1.1, 1.1], [-1.1, 1.1], [1.1, -1.1], [-1.1, -1.1]]) if (hard(x + o[0], z + o[1])) h = 1; if (j < 2 || j > GZ - 3 || i < 2 || i > GX - 3) h = 1; near[j * GX + i] = h; }
  const free = near.map(v => v ? 0 : 99); // khoảng cách tới hardscape (chamfer)
  const rel = (i, j, a, b, c) => { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < GX && jj < GZ) free[j * GX + i] = Math.min(free[j * GX + i], free[jj * GX + ii] + c); };
  for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) { rel(i, j, -1, 0, 1.25); rel(i, j, 0, -1, 1.25); rel(i, j, -1, -1, 1.77); rel(i, j, 1, -1, 1.77); }
  for (let j = GZ - 1; j >= 0; j--) for (let i = GX - 1; i >= 0; i--) { rel(i, j, 1, 0, 1.25); rel(i, j, 0, 1, 1.25); rel(i, j, 1, 1, 1.77); rel(i, j, -1, 1, 1.77); }
  const hills = []; for (let i = 0; i < 90; i++) hills.push([rr(X0, X1), rr(Z0, Z1), rr(5, 11), rr(.35, .85)]);
  const hgt = new Float32Array(GX * GZ); for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) { const x = X0 + i * dx, z = Z0 + j * dz; let h = 0; for (const g of hills) { const d = ((x - g[0]) ** 2 + (z - g[1]) ** 2) / (g[2] * g[2]); if (d < 6) h += g[3] * Math.exp(-d); } hgt[j * GX + i] = .04 + Math.min(.81, h) * sstep(0, 5.5, free[j * GX + i]); }
  function sample(f, x, z) { const u = clamp((x - X0) / dx, 0, GX - 1.001), v = clamp((z - Z0) / dz, 0, GZ - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j; return (f[j * GX + i] * (1 - a) + f[j * GX + i + 1] * a) * (1 - b) + (f[(j + 1) * GX + i] * (1 - a) + f[(j + 1) * GX + i + 1] * a) * b; }
  function groundAt(x, z) { return hard(x, z) ? .08 : sample(hgt, x, z); }
  { // mặt nền + màu
    const s = 4096 / MW, c = cv(4096, MH * s), g = c.getContext('2d'); g.fillStyle = '#4d5a34'; g.fillRect(0, 0, c.width, c.height); g.globalAlpha = .12; for (let i = 0; i < 1500; i++) { g.fillStyle = ['#38491f', '#77804a', '#6b5a3c', '#46562d'][i % 4]; g.beginPath(); g.ellipse(rnd() * c.width, rnd() * c.height, rr(10, 60), rr(8, 40), rnd() * 3, 0, 7); g.fill(); } g.globalAlpha = 1;
    const poly = (l, col, lw) => { g.beginPath(); l.forEach((p, i) => { const m = mp(p); i ? g.lineTo(m[0] * s, m[1] * s) : g.moveTo(m[0] * s, m[1] * s); }); g.closePath(); if (lw) { g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); } else { g.fillStyle = col; g.fill(); } };
    lawns.forEach(l => { for (let i = 5; i > 0; i--) poly(l, 'rgba(112,132,72,.16)', i * 3); poly(l, '#74894a'); g.save(); g.clip(); g.globalAlpha = .07; for (let i = 0; i < 260; i++) { const p = mp(l[rnd() * l.length | 0]); g.fillStyle = i % 2 ? '#a9b56c' : '#5f7a3c'; g.beginPath(); g.ellipse((p[0] + rr(-60, 60)) * s, (p[1] + rr(-60, 60)) * s, rr(12, 50), rr(10, 30), rnd() * 3, 0, 7); g.fill(); } g.restore(); });
    T.ground = tex(c, true); const pos = new Float32Array(GX * GZ * 3), uv = new Float32Array(GX * GZ * 2), idx = [];
    for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) { const q = j * GX + i; pos[q * 3] = X0 + i * dx; pos[q * 3 + 1] = hgt[q]; pos[q * 3 + 2] = Z0 + j * dz; uv[q * 2] = i / (GX - 1); uv[q * 2 + 1] = 1 - j / (GZ - 1); if (i < GX - 1 && j < GZ - 1) idx.push(q, q + GX, q + 1, q + 1, q + GX, q + GX + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = std({ map: T.ground, roughness: .97 }); m.onBeforeCompile = sh => { worldVar(sh); sh.uniforms.uD = { value: T.grass }; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uD;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat gd=texture2D(uD,vWP.xz*.42).r*.62+texture2D(uD,vWP.zx*.071).r*.38;diffuseColor.rgb*=.42+gd*1.12;vec2 rq=abs(vWP.xz)-vec2(271.,46.);if(min(rq.x,rq.y)>0.&&length(rq)>9.)discard;'); };
    const mesh = new THREE.Mesh(geo, m); mesh.name = 'nen-co'; mesh.receiveShadow = true; group.add(mesh);
  }
  /* ---------- đặt tiện ích ---------- */
  const lerpP = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  seats.forEach(s => { for (let i = 0; i < s[2]; i++) { const p = lerpP(s[0], s[1], (i + .5) / s[2]); place('lounger', p[0], p[1], s[3], 1, s[4] || .157); } });
  // cabana: 8 ở The Wave, 6 ở The Sand
  [[P(1, 365, 776), P(1, 575, 776), 5, .35], [P(2, 1025, 768), P(2, 1160, 768), 4, .33]].forEach(r => { for (let i = 0; i < r[2]; i++) { const p = lerpP(r[0], r[1], i / (r[2] - 1)); place('cabana', p[0], p[1], 0, 1, r[3]); } });
  [[P(1, 868, 850), 1.57], [P(1, 866, 905), 1.57], [P(1, 372, 880), -1.57], [P(2, 1225, 800), 1.57], [P(2, 770, 795), .3]].forEach(c => { const y = .2; put('wood', prism(rrect(c[0][0] - 1.9, c[0][1] - 1.9, c[0][0] + 1.9, c[0][1] + 1.9, .3), .02, y, 2)); place('cabana', c[0][0], c[0][1], c[1], 1, y); });
  // ô và ghế nằm men bể
  for (let i = 0; i < 9; i++) { const x = OA[0] + 4 + i * 5.2; if (i < 6 || i > 8) place('umbrella', x, OB[1] + 1.55, 0, 1, .26); [-1, 1].forEach(s => place('daybed', x + s * 1.15, OB[1] + 1.5, 1.5708, .92, .26)); }
  for (let i = 0; i < 6; i++) { const p = P(1, 625 + i * 36, 796); place(i % 2 ? 'umbrella' : 'daybed', p[0], p[1], -1.5708, .92, .26); }
  for (let i = 0; i < 6; i++) { const p = P(2, 825 + i * 30, 793); place(i % 2 ? 'umbrella' : 'daybed', p[0], p[1], -1.5708, .95, .32); }
  // sân chơi nước The Wave: cá voi, rùa, sao biển, vòi phun
  { const [x, z] = P(1, 262, 590), y = .1; const wh = new THREE.SphereGeometry(1, 28, 18); { const p = wh.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getX(i) + 1) / 2; p.setXYZ(i, p.getX(i) * 1.7, Math.max(-.25, p.getY(i) * (.35 + .65 * t)) * .95 + .25 + (1 - t) ** 3 * .7, p.getZ(i) * (.18 + .8 * Math.sqrt(t))); } wh.computeVertexNormals(); }
    put('paint', wh, at(x - .4, y, z - 3, -.5), '#4f93ab'); for (const s of [-1, 1]) { const f = new THREE.SphereGeometry(.45, 14, 8); f.scale(1, .16, .5); f.rotateY(s * .75); put('paint', f, at(x - 1.9 - s * .1, y + 1.02, z - 3.9 + s * .36, -.5), '#4f93ab'); } place('fountain', x + .1, z - 2.6, 0, .55, 1.15);
    const sh = new THREE.SphereGeometry(.85, 24, 12, 0, 6.2832, 0, 1.5708); sh.scale(1.15, .72, 1); put('paint', sh, at(x + .8, y, z + 2.6, .6), '#6f9d74'); for (const q of [[1.15, 0, .3], [.7, .8, .24], [.7, -.8, .24], [-.75, .7, .2], [-.75, -.7, .2]]) { const f = new THREE.SphereGeometry(q[2], 14, 8); f.scale(1.3, .6, .9); f.translate(q[0], .16, q[1]); put('paint', f, at(x + .8, y, z + 2.6, .6), '#b8cf94'); }
    [[-2.6, 1.4, '#e0866b'], [2.7, -1.2, '#e8c063'], [-1.4, 4.6, '#e8c063']].forEach(q => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const t = i * .6283, r = i % 2 ? .28 : .7; i ? s.lineTo(Math.cos(t) * r, Math.sin(t) * r) : s.moveTo(r, 0); } const g = new THREE.ExtrudeGeometry(s, { depth: .08, bevelEnabled: true, bevelSize: .09, bevelThickness: .08, bevelSegments: 3 }); g.rotateX(-Math.PI / 2); put('paint', g, at(x + q[0], y + .08, z + q[1], q[0]), q[2]); });
    [[-1.8, -.2], [2.2, 1], [0, .4], [-.8, 3.6], [1.6, 5]].forEach(q => place('fountain', x + q[0], z + q[1], 0, .8, y)); }
  // cụm leo trèo + cầu trượt
  function playTower(x, z, ry, s) {
    const m = at(x, .1, z, ry, s), T2 = (g, col, key) => put(key || 'paint', g, m, col), tw = (cx, cz, h, col) => { for (let i = 0; i < 6; i++) { const t = i * 1.0472; T2(cyl(.055, .06, h + 2, 7).translate(cx + Math.cos(t) * .85, (h + 2) / 2, cz + Math.sin(t) * .85), TE); } T2(cyl(.95, .95, .1, 6).translate(cx, h, cz), '#9a7350'); const r = new THREE.LatheGeometry([[.02, 1], [.35, .72], [.8, .42], [1.25, .2], [1.2, .15]].map(p => new THREE.Vector2(p[0], p[1])), 6); r.translate(cx, h + 1.9, cz); T2(r, col); for (let i = 0; i < 6; i++) if (i % 2) { const t = i * 1.0472 + .52; T2(cyl(.022, .022, .85, 5).rotateZ(1.5708).rotateY(-t + 1.5708).translate(cx + Math.cos(t) * .74, h + .8, cz + Math.sin(t) * .74), '#d9795f'); } };
    tw(0, 0, 1.7, '#d9a441'); tw(3.3, .4, 1.3, '#4a86a8');
    T2(sweep(new THREE.CatmullRomCurve3([[.6, 1.45, 0], [1.7, 1.2, .1], [2.7, 1.2, .3]].map(p => new V3(...p))), [[-.4, .02], [.4, .02]], 10), '#9a7350', 'fabric'); for (const s2 of [-.45, .45]) T2(tube([[.6, 2.25, s2], [1.7, 2, s2 + .1], [2.7, 2.05, s2 + .3]], .025, 10, 5), '#6d5a49');
    const U2 = []; for (let i = 0; i <= 8; i++) { const t = Math.PI * i / 8; U2.push([Math.cos(t) * .36, -Math.sin(t) * .3 + .16]); } const U3 = U2.concat(U2.slice().reverse().map(p => [p[0] * 1.1, p[1] - .035]));
    T2(sweep(new THREE.CatmullRomCurve3([[-.7, 1.75, 0], [-1.5, 1.5, .1], [-2.4, .95, .6], [-2.7, .5, 1.5], [-2.4, .22, 2.4], [-2.1, .2, 2.9]].map(p => new V3(...p))), U3, 26), '#e2b84a');
    T2(sweep(new THREE.CatmullRomCurve3([[3.5, 1.35, 1.1], [3.6, .95, 1.9], [3.6, .35, 3], [3.6, .2, 3.6]].map(p => new V3(...p))), U3, 16), '#3f79a8');
    for (let i = 0; i < 6; i++) { T2(tube([[-.5 + i * .2, 1.7, -.8], [-.8 + i * .32, .8, -1.5], [-1 + i * .4, 0, -2]], .016, 8, 4), '#c9b48c'); T2(tube([[-.5 - i * .1, 1.7 - i * .32, -.8 - i * .24], [0, 1.66 - i * .33, -.83 - i * .24], [.5 + i * .1, 1.7 - i * .32, -.8 - i * .24]], .016, 6, 4), '#c9b48c'); }
  }
  playTower(...P(2, 585, 790), .5, 1.25); playTower(...P(0, 285, 985), 2.4, 1); playTower(...P(3, 705, 935), .9, .85); playTower(...P(2, 468, 672), -1, .9);
  [[P(2, 452, 725), 1], [P(2, 500, 720), 1.15], [P(2, 598, 652), .95], [P(2, 668, 655), 1.1], [P(0, 335, 875), .9], [P(1, 238, 552), .7]].forEach(a => place('palmspray', a[0][0], a[0][1], rnd() * 6, a[1], .1)); place('arch', ...P(2, 640, 690), .6, .9, .1); place('arch', ...P(2, 495, 772), 1.2, 1, .1);
  { const [x, z] = P(2, 635, 660); const g = new THREE.CylinderGeometry(.22, 1.15, 2.3, 4, 6); g.rotateY(.5); put('paint', g, at(x, 1.25, z), '#e0b436'); put('paint', tube([[0, 0, 0], [0, .45, 0], [.25, .72, 0], [.75, .7, 0], [.9, .35, 0]], .13, 18, 10), at(x, 2.35, z), '#3a4aa5'); put('paint', new THREE.TorusGeometry(.25, .06, 8, 20).rotateX(1.57), at(x, 3.12, z), '#3a4aa5'); put('jet', new THREE.CylinderGeometry(.06, .25, 2.4, 8, 1, true), at(x + .95, 1.35, z)); }
  [[600, 640], [575, 675], [650, 700], [690, 660], [540, 800], [620, 820]].forEach(p => place('fountain', ...P(2, p[0], p[1]), 0, .75, .1));
  // vườn thiền: cát cào + đá
  { const c = cv(512), g = c.getContext('2d'); g.fillStyle = '#ddd4c0'; g.fillRect(0, 0, 512, 512); g.lineWidth = 2.4; for (let y = -200; y < 712; y += 9) { g.strokeStyle = '#b9ae97'; g.beginPath(); for (let x = 0; x <= 512; x += 8) { const w = 22 * Math.exp(-((x - 190) ** 2 + (y - 210) ** 2) / 9000) - 18 * Math.exp(-((x - 350) ** 2 + (y - 330) ** 2) / 6000); g.lineTo(x, y + w + Math.sin(x * .012) * 6); } g.stroke(); } [[190, 210], [350, 330]].forEach(q => { for (let r = 6; r > 0; r--) { g.beginPath(); g.arc(q[0], q[1], r * 10, 0, 7); g.fillStyle = r % 2 ? '#ddd4c0' : '#d3c8b1'; g.fill(); g.stroke(); } }); mats.zen = std({ map: tex(c, true), roughness: 1, ...off(5) }); NOCAST.add('zen'); }
  const zens = [[...P(2, 700, 505), 3.6], [...P(0, 860, 575), 2]]; zens.forEach(q => { const g = new THREE.CircleGeometry(q[2], 40); g.rotateX(-1.5708); put('zen', g, at(q[0], .098, q[1])); put('coping', ring(circle(q[0], q[1], q[2], 0, 40), 0, .22, .02, .19)); [[-.26, -.18, 1], [.36, .28, .75], [-.12, -.28, .5]].forEach((r, i) => place(i % 2 ? 'rock2' : 'rock', q[0] + r[0] * q[2], q[1] + r[1] * q[2], i, r[2], .2)); });
  // sân khấu bậc thang cong
  [[0, 232, 690, 2.2, 3.9, 1], [3, 1165, 700, -1.1, .9, 1]].forEach(q => { const [x, z] = P(q[0], q[1], q[2]); for (let i = 0; i < 3; i++) { const R = 4.6 + i * 1.15, c = []; for (let j = 0; j <= 18; j++) { const t = q[3] + (q[4] - q[3]) * j / 18; c.push([x + Math.cos(t) * R, z + Math.sin(t) * R]); } for (let j = 18; j >= 0; j--) { const t = q[3] + (q[4] - q[3]) * j / 18; c.push([x + Math.cos(t) * (R + .8), z + Math.sin(t) * (R + .8)]); } put('coping', prism(c, .02, .3 + i * .28)); } });
  // BBQ, cà phê, pergola, chòi
  [[P(3, 690, 745), .1], [P(3, 712, 810), .1], [P(0, 770, 905), .5], [P(2, 1105, 570), 0], [P(2, 1180, 570), 0], [P(1, 640, 655), 1.57], [P(1, 235, 948), .4]].forEach(p => { place('pergola', ...p[0], p[1], 1, .08); place('dining', p[0][0] - 1.2, p[0][1], .3, 1, .08); place('dining', p[0][0] + 1.2, p[0][1] + .2, .9, 1, .08); });
  [[3, 675, 700], [3, 730, 760], [3, 665, 800], [0, 735, 925], [0, 800, 880], [0, 180, 420], [0, 195, 460], [0, 900, 310], [0, 900, 360], [1, 300, 320], [1, 300, 365], [1, 940, 430], [1, 955, 455], [2, 760, 370], [2, 780, 385], [2, 755, 415], [3, 1222, 425], [1, 930, 765], [1, 950, 775], [2, 1145, 595], [1, 1040, 640], [1, 1120, 545]].forEach((p, i) => { const w = P(...p); place('dining', w[0], w[1], i, 1, .08); if (i % 2) place('umbrella', w[0], w[1] + .01, i, .95, .08); });
  [[1, 640, 555], [2, 610, 380], [2, 1168, 690], [0, 640, 990], [3, 1240, 585], [1, 1000, 955], [2, 488, 855], [3, 865, 610], [0, 470, 830], [1, 1290, 295]].forEach(p => place('gazebo', ...P(...p), rnd() * 6, 1));
  [[0, 620, 600], [0, 985, 680], [0, 830, 1080], [1, 445, 550], [1, 895, 560], [1, 1160, 780], [2, 400, 380], [2, 800, 570], [2, 1310, 470], [2, 1035, 1035], [3, 765, 590], [3, 900, 612], [3, 600, 850], [3, 1265, 820], [1, 690, 960], [2, 690, 940]].forEach(p => { const w = P(...p); if (!hard(...w)) place('bench', ...w, rnd() * 6); });
  { const [x, z] = P(3, 330, 402); [0, 4.4].forEach(o => { put('paint', prism(rrect(x + o - 1.37, z - .76, x + o + 1.37, z + .76, .05), .72, .76), null, '#2f5f8f'); net(x + o, z - .82, x + o, z + .82, .77, .92, .05); [-.9, .9].forEach(q => put('metal', tube([[x + o + q, .08, z - .5], [x + o + q, .7, z - .35], [x + o + q, .7, z + .35], [x + o + q, .08, z + .5]], .03, 14, 6), null, BR)); }); }
  { // lòng chảo trượt ván
    const [x, z] = P(1, 1240, 395), prof = [[.01, .1], [1.6, .12], [2.4, .24], [2.9, .55], [3.15, .95], [3.5, .95], [4.6, .3], [5.2, .02]].map(p => new THREE.Vector2(p[0], p[1])), g = new THREE.LatheGeometry(prof, 40); g.scale(1.15, .85, .8); put('coping', g, at(x, 0, z, .3)); }
  // đá quanh hồ, sen, súng
  ponds.forEach((c, k2) => { c.forEach((p, i) => { if (i % 3 === 0) place(i % 2 ? 'rock' : 'rock2', p[0] + rr(-.2, .2), p[1] + rr(-.2, .2), rnd() * 6, rr(.5, 1.25), .1); }); const b = c.reduce((s, p) => [Math.min(s[0], p[0]), Math.min(s[1], p[1]), Math.max(s[2], p[0]), Math.max(s[3], p[1])], [1e9, 1e9, -1e9, -1e9]); for (let i = 0; i < 90; i++) { const x = rr(b[0], b[2]), z = rr(b[1], b[3]); if (inside(offset(c, -.7), x, z)) place(i % 9 ? 'lily' : 'lotus', x, z, rnd() * 6, rr(.7, 1.3), i % 9 ? .162 : .17); } });
  streams.forEach(s => s.forEach((p, i) => { if (i % 2) return; [-1, 1].forEach(e => place(rnd() > .5 ? 'rock' : 'rock2', p[0] + e * rr(.8, 1.1), p[1] + e * rr(.5, 1), rnd() * 6, rr(.4, .9), .1)); }));
  // đèn trụ thấp dọc lối đi và sàn gỗ
  const lamps = []; const lamp = (x, z, y) => { if (place('bollard', x, z, 0, 1, y)) lamps.push([x, (y === undefined ? groundAt(x, z) : y), z]); };
  paths.forEach(p => { let acc = 3, sd = 1; const w = p.w / 2 + .55; for (let i = 1; i < p.s.length - 1; i++) { acc += Math.hypot(p.s[i][0] - p.s[i - 1][0], p.s[i][1] - p.s[i - 1][1]); if (acc < (p.jog ? 7.5 : 8.5)) continue; const a = p.s[i - 1], b = p.s[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), side = p.jog ? -1 : sd, x = p.s[i][0] - (b[1] - a[1]) / l * w * side, z = p.s[i][1] + (b[0] - a[0]) / l * w * side; sd = -sd; if (!hard(x, z)) { lamp(x, z); acc = 0; } } });
  for (let i = 0; i < 9; i++) lamp(OA[0] + 1.4 + i * 5.85, OA[1] - 2.1, .27); for (let i = 0; i < 9; i++) lamp(OA[0] + 1.4 + i * 5.85, OB[1] + 2.35, .26); for (let i = 0; i < 6; i++) lamp(...P(2, 1000 + i * 37, 741), .33);

  /* ---------- cây ---------- */
  const trunks = []; const okTree = (x, z, r, f) => x > X0 + 2 && x < X1 - 2 && z > Z0 + 1 && z < Z1 - 1 && !inTower(x, z) && sample(free, x, z) >= f && trunks.every(t => Math.hypot(t[0] - x, t[1] - z) > (t[2] + r) * .8) && !towerPad.some(c => c.some(p => Math.hypot(p[0] - x, p[1] - z) < r * .9)) && !towers.some(t => inside(offset(t.pts, r * .9), x, z));
  const GREEN = ['#3f6a34', '#4f7d3e', '#628e48'], tree = (x, z, s, col, n) => { n = n || ['treeA', 'treeB', 'treeC'][rnd() * 3 | 0]; const r = (n === 'treeB' ? 4 : n === 'treeA' ? 3.6 : 3) * s; if (place(n, x, z, rnd() * 6.28, s, undefined, col || GREEN[rnd() * 3 | 0])) trunks.push([x, z, r]); }, palm = (x, z, s, y) => { if (place('palm' + 'ABC'[rnd() * 3 | 0], x, z, rnd() * 6.28, s || 1, y, ['#6f8a4a', '#64813f', '#7d9150'][rnd() * 3 | 0])) trunks.push([x, z, 2]); };
  drops.slice(0, 3).forEach(d => tree(d[0], d[1], 1.25, '#628e48', 'treeB')); drops.slice(3).forEach(d => tree(d[0], d[1], .8, '#4f7d3e', 'treeC'));
  isles.forEach((q, i) => { palm(q[0] - .7, q[1] - .3, .95, .45); palm(q[0] + .9, q[1] + .4, .75, .45); for (let j = 0; j < 9; j++) { const t = j * .7; place(['shrub', 'coral', 'white'][j % 3], q[0] + Math.cos(t) * q[2] * .72, q[1] + Math.sin(t) * q[2] * .58, t, .8, .45, j % 3 ? undefined : '#5b7f43'); } });
  // hoa: vài cây điểm sắc đúng vị trí trên mặt bằng (bằng lăng tím, muồng vàng)
  [[0, 425, 872, '#8f6b86'], [0, 545, 855, '#8f6b86'], [0, 835, 760, '#8f6b86'], [0, 212, 205, '#8f6b86'], [0, 235, 790, '#b99a3e'], [1, 995, 240, '#b99a3e'], [1, 1068, 605, '#b99a3e'], [2, 270, 205, '#b99a3e'], [2, 735, 258, '#b99a3e'], [2, 1195, 490, '#b99a3e'], [2, 1315, 910, '#b99a3e'], [2, 505, 905, '#a8893b']].forEach(p => tree(...P(p[0], p[1], p[2]), 1, p[3], 'treeA'));
  // hàng cọ đặc trưng: quảng trường, quanh bể, dọc mặt hồ
  [[1, 995, 540], [1, 1100, 440], [1, 1160, 535], [1, 945, 630], [1, 1012, 688], [1, 1138, 675], [1, 395, 978], [1, 480, 975], [1, 570, 980], [1, 660, 975], [1, 750, 972], [1, 840, 985], [1, 860, 760], [1, 335, 850], [1, 325, 905], [2, 655, 785], [2, 700, 920], [2, 750, 950], [2, 940, 985], [2, 1060, 945], [2, 1215, 860], [2, 1010, 690], [2, 1040, 712], [2, 780, 700], [2, 790, 650], [2, 1215, 720], [2, 540, 725], [2, 420, 620]].forEach(p => { const w = P(...p); let q = w; for (let t = 0; t < 14 && (hard(...q) || inTower(...q)); t++) q = [w[0] + rr(-2.4, 2.4), w[1] + rr(-2.4, 2.4)]; if (!hard(...q)) palm(q[0], q[1], rr(.88, 1.1)); });
  for (let x = X0 + 6; x < X1 - 6; x += 7.5) { const z = Z1 - 3.4 + rr(-.4, .4), xx = x + rr(-.8, .8); if (okTree(xx, z, 2, .7)) palm(xx, z, rr(.95, 1.15)); }
  const TN = LOW ? 260 : 400; for (let i = 0, n = 0; i < 9000 && n < TN; i++) { const x = rr(X0, X1), z = rr(Z0, Z1), edge = Math.abs(z) > 38, s = rr(.72, 1.12); if (lawnAt(x, z) && rnd() > .06) continue; if (okTree(x, z, 3.2 * s, edge ? 1.1 : 1.5)) { rnd() < .16 ? palm(x, z, rr(.8, 1.05)) : tree(x, z, s); n++; } }
  // tầng thấp: bụi và hoa nhiệt đới theo mảng, dày ở mép đường, sàn gỗ, chân toà
  const SN = LOW ? 7500 : 15000; for (let i = 0, n = 0; i < 90000 && n < SN; i++) {
    const x = rr(X0 + .5, X1 - .5), z = rr(Z0 + .5, Z1 - .5); if (hard(x, z) || lawnAt(x, z)) continue; const f = sample(free, x, z); if (f > 3.5 && rnd() < .3) continue;
    const drift = Math.sin(x * .31 + Math.sin(z * .23) * 2) + Math.sin(z * .43 + x * .11), kind = f < 2.2 && drift > .75 ? 'coral' : f < 2.4 && drift < -1.05 ? 'yellow' : f < 2 && drift > .1 && drift < .32 ? 'white' : 'shrub';
    if (place(kind, x, z, rnd() * 6.28, rr(.8, 1.5) * (f < 1 ? .72 : 1), undefined, ['#55793c', '#6a8a48', '#48693a', '#7a8f4e'][rnd() * 4 | 0])) n++;
  }
  lawns.forEach(l => l.forEach((p, i) => { if (i % 2) return; const x = p[0] + rr(-.35, .35), z = p[1] + rr(-.35, .35); if (!hard(x, z)) place(['coral', 'white', 'yellow', 'shrub'][(i / 14 | 0) % 4], x, z, rnd() * 6, rr(.6, .85), undefined, '#6a8a48'); }));

  /* ---------- xuất mesh ---------- */
  const shadow = (m, key) => { m.receiveShadow = !['glow', 'led', 'jet', 'mist'].includes(key); m.castShadow = !NOCAST.has(key); m.renderOrder = ORDER[key] || 0; if (depthOf[key]) m.customDepthMaterial = depthOf[key]; };
  zones.forEach((b, i) => { const g = b.build(); for (const key in g) { const m = new THREE.Mesh(g[key], mats[key]); m.name = `cv${i + 1}-${key}`; shadow(m, key); m.matrixAutoUpdate = false; group.add(m); } });
  const mt = new THREE.Matrix4(), col = new THREE.Color(); const TINTED = new Set(['leaf', 'core', 'frond', 'shrub']);
  for (const n in protos) { const p = protos[n]; stats.instances[n] = p.list.reduce((s, l) => s + l.length, 0); p.list.forEach((l, zi) => { if (!l.length) return; const box = new THREE.Box3(); l.forEach(e => box.expandByPoint(new V3(e[0], e[1], e[2]))); const sph = box.getBoundingSphere(new THREE.Sphere()); sph.radius += 11;
    for (const key in p.geo) { const src = p.geo[key], g = new THREE.BufferGeometry(); for (const a in src.attributes) g.setAttribute(a, src.attributes[a]); g.boundingSphere = sph; const m = new THREE.InstancedMesh(g, mats[key], l.length); m.name = `cv${zi + 1}-${n}-${key}`; const tint = TINTED.has(key) && l.some(e => e[5]); l.forEach((e, i) => { m.setMatrixAt(i, mt.copy(at(e[0], e[1], e[2], e[3], e[4]))); if (tint) { col.set(e[5] || '#ffffff'); col.convertSRGBToLinear().multiplyScalar(key === 'frond' ? 1.25 : 1.6); col.r *= 1.28; col.b *= .8; m.setColorAt(i, col); } }); shadow(m, key); m.matrixAutoUpdate = false; group.add(m); } }); }
  // vệt sáng ấm dưới chân đèn và quầng sáng (chỉ hiện ban đêm)
  const nightGroup = new THREE.Group(); nightGroup.name = 'den-dem'; nightGroup.visible = false; group.add(nightGroup);
  { const g = new THREE.PlaneGeometry(9, 9); g.rotateX(-Math.PI / 2); const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: T.glow, color: '#e8741c', transparent: true, opacity: .62, blending: THREE.AdditiveBlending, depthWrite: false, ...off(14) }), lamps.length); lamps.forEach((l, i) => m.setMatrixAt(i, mt.makeTranslation(l[0], l[1] + .06, l[2]))); m.frustumCulled = false; m.renderOrder = 1; nightGroup.add(m);
    const pg = new THREE.BufferGeometry(), a = lamps.map(l => [l[0], l[1] + .3, l[2]]); ['cabana', 'pergola', 'gazebo'].forEach(n => protos[n].list.forEach(l => l.forEach(e => a.push([e[0], e[1] + 2.35, e[2]])))); pg.setAttribute('position', new THREE.Float32BufferAttribute(a.flat(), 3)); const pt = new THREE.Points(pg, new THREE.PointsMaterial({ map: T.glow, color: '#ff9d3f', size: 2.1, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false })); pt.renderOrder = 6; nightGroup.add(pt); }

  const labels = [['Bể bơi Olympic 50 m', 1, 620, 880], ['Bể bơi tầng trên', 1, 450, 710], ['Sân chơi nước đại dương', 1, 262, 590], ['Quảng trường đa chức năng', 1, 1078, 590], ['Công viên thú cưng', 1, 1110, 270], ['Công viên trượt ván', 1, 1240, 395], ['Sân Pickleball', 0, 1209, 325], ['Thảm cỏ trung tâm', 0, 600, 760], ['Hồ sen an nhiên', 0, 595, 890], ['Khu vui chơi trẻ em', 0, 285, 985], ['Quảng trường BBQ', 0, 770, 905], ['Bể vô cực và đảo Jacuzzi', 2, 930, 880], ['Công viên nước', 2, 560, 780], ['Suối cảnh quan', 2, 265, 310], ['Vườn thiền', 2, 700, 505], ['Sân bóng rổ', 3, 337, 303], ['Sân Futsal mini', 3, 463, 290], ['Thảm cỏ an nhiên', 3, 830, 740], ['Hồ cảnh quan thủy sinh', 3, 1040, 830], ['Quảng trường BBQ', 3, 700, 775]].map(l => ({ text: l[0], pos: new V3(P(l[1], l[2], l[3])[0], 3, P(l[1], l[2], l[3])[1]) }));

  // bớt bụi cây khi nhìn xa
  const lodMeshes = group.children.filter(m => m.isInstancedMesh && /-(shrub|coral|yellow|white)-/.test(m.name)).map(m => [m, m.count]);
  const kit = { Bag, at, tube, cyl, bar, blob, sweep, prism, flat, ring, ribbon, circle, smooth, offset, rrect, inside, paintGeo, foliage, alphaDepth, depthOf, T, mats, std, off, rnd, rr, sstep, clamp, U, protos, palmProto, mk, quad, cv, tex, LOW };

  return {
    kit, lod(p) { lodMeshes.forEach(e => { const c = e[0].geometry.boundingSphere, d = Math.max(0, p.distanceTo(c.center) - c.radius); e[0].count = Math.ceil(e[1] * (d > 190 ? .3 : d > 90 ? .6 : 1)); }); },
    group, paths, pool: [OA, OB], towers, labels, stats, P, bounds: { X0, X1, Z0, Z1 },
    setNight(on) { U.night.value = on ? 1 : 0; nightGroup.visible = !!on; mats.glow.emissiveIntensity = on ? 2.4 : 0; mats.led.emissiveIntensity = on ? 1.7 : 0; mats.curtain.emissive.set(on ? '#3a2412' : '#000000'); mats.water.opacity = on ? .2 : .3; mats.jet.color.set(on ? '#8fc6e0' : '#e9f8fb'); },
    update(t) { U.time.value = t; waves.forEach((w, i) => w.offset.set(t * .012 * (i ? .5 : 1), t * .017 * (i ? .5 : 1))); T.jet.offset.y = t * .9 % 1; }
  };
}
