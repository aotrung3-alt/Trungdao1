/*
 * water-engine.js — water surfaces, underwater depth/caustics, fountain jets, cascades (three.js r128).
 *
 *   const W = WaterEngine.create({ renderer, scene, lighting, quality })
 *   W.surface(geometry, opts) -> Mesh     geometry lies in the local XZ plane (y = 0 of the mesh)
 *      opts: { preset:'pool'|'infinity'|'kids'|'jacuzzi'|'pond'|'lotus'|'koi'|'fountain'|'stream', depth, shallow, deep,
 *              flow:[x,z] m/s, wave (ripple scale), chop (normal strength), foam 0..1, opacity }
 *   W.underwater(material, { waterY, tint, clarity }) -> patched clone: absorption + animated caustics below waterY (world)
 *   W.jets(list, opts) -> Points           list of { p:[x,y,z], v:[vx,vy,vz], spread, rate } in the parent's local frame
 *   W.sheet(width, height, opts) -> Mesh   falling water sheet / cascade lip (scrolling streaks, additive foam)
 *   W.bubbles(radius, opts) -> Points      rising foam for jacuzzi / bubblers
 *   W.update(dt, camera)                   time + (quality 'high') planar reflection & screen refraction passes
 *
 * Quality: 'high' renders a half-res planar reflection (mirror camera at W.reflectionY) and a half-res
 * refraction capture (scene without water) each frame; 'medium'/'low' use analytic sky reflection (same sky as
 * outdoor-lighting) + alpha blending over underwater-tinted floors. All surfaces share one normal texture.
 */
(function (global) {
  'use strict';
  const T = THREE;
  const PRESETS = {
    pool:     { shallow: 0x7fd6e0, deep: 0x1a6f9a, depth: 1.8, wave: 0.55, chop: 0.35, opacity: 0.55, flow: [0.02, 0.01], foam: 0 },
    infinity: { shallow: 0x6cc7d6, deep: 0x0f4f74, depth: 1.4, wave: 0.6, chop: 0.3, opacity: 0.6, flow: [0.03, 0], foam: 0 },
    kids:     { shallow: 0x95e2e6, deep: 0x3aa0bc, depth: 0.5, wave: 0.5, chop: 0.4, opacity: 0.45, flow: [0.02, 0.02], foam: 0 },
    jacuzzi:  { shallow: 0x9fe0e4, deep: 0x2f8fae, depth: 0.9, wave: 0.25, chop: 1.1, opacity: 0.6, flow: [0.0, 0.0], foam: 0.75 },
    pond:     { shallow: 0x5f7f5a, deep: 0x14261c, depth: 0.9, wave: 0.9, chop: 0.25, opacity: 0.86, flow: [0.01, 0.005], foam: 0 },
    lotus:    { shallow: 0x5c7a4c, deep: 0x16261a, depth: 0.8, wave: 1.0, chop: 0.18, opacity: 0.9, flow: [0.005, 0.0], foam: 0 },
    koi:      { shallow: 0x6f9a86, deep: 0x163a34, depth: 1.0, wave: 0.8, chop: 0.25, opacity: 0.7, flow: [0.01, 0.0], foam: 0 },
    fountain: { shallow: 0x7fc4cc, deep: 0x1d4f66, depth: 0.5, wave: 0.35, chop: 0.8, opacity: 0.62, flow: [0, 0], foam: 0.25 },
    stream:   { shallow: 0x88b0a0, deep: 0x23463e, depth: 0.35, wave: 0.6, chop: 0.6, opacity: 0.55, flow: [0.35, 0], foam: 0.12 },
  };

  function noiseNormalTexture() {
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'), img = g.createImageData(N, N), h = new Float32Array(N * N);
    const fbm = InteriorLib.noise.fbm;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = fbm(501, x / N, y / N, 4, 4, 5) * 0.7 + fbm(502, x / N, y / N, 13, 13, 3) * 0.3;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = (h[y * N + (x + 1) % N] - h[y * N + (x - 1 + N) % N]) * 6, dy = (h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x]) * 6;
      const l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
      img.data[i] = (-dx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return t;
  }
  function softDot() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(240,250,255,0.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c);
  }
  function streakTexture() {
    const W = 64, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 140; i++) { const x = Math.random() * W, y = Math.random() * H, l = 20 + Math.random() * 90, a = 0.2 + Math.random() * 0.7; g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(x, y, 1 + Math.random() * 1.5, l); g.fillRect(x, y - H, 1, l); }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  }

  const CAUSTIC_GLSL = /* glsl */`
    float wCaustic(vec2 p, float t){
      vec2 q = p * 1.6; float c = 0.0;
      for (int i = 0; i < 3; i++) {
        float fi = float(i);
        q += vec2(sin(q.y * 1.7 + t * 0.9 + fi), cos(q.x * 1.3 - t * 0.7 + fi * 1.7)) * 0.55;
        c += 1.0 / (1.0 + 18.0 * abs(sin(q.x + q.y * 0.6 + t * 0.4) * cos(q.y - q.x * 0.4 - t * 0.3)));
      }
      return clamp(pow(c / 3.0, 2.2) * 2.6, 0.0, 2.0);
    }`;

  function create({ renderer, scene, lighting, quality = 'high' } = {}) {
    const hi = quality === 'high';
    const time = { value: 0 }, normalTex = noiseNormalTexture(), dotTex = softDot(), streakTex = streakTexture();
    const surfaces = [], jetsList = [];
    const sky = lighting ? lighting.uniforms : null;
    const size = new T.Vector2(); renderer.getDrawingBufferSize(size);
    const rtOpts = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat };
    const reflRT = hi ? new T.WebGLRenderTarget(size.x >> 1, size.y >> 1, rtOpts) : null;
    const refrRT = hi ? new T.WebGLRenderTarget(size.x >> 1, size.y >> 1, rtOpts) : null;
    if (refrRT) { refrRT.texture.encoding = T.LinearEncoding; }
    const mirrorCam = new T.PerspectiveCamera(), textureMatrix = new T.Matrix4();
    const shared = {
      uTime: time, uNormal: { value: normalTex }, uRefl: { value: reflRT ? reflRT.texture : null }, uRefr: { value: refrRT ? refrRT.texture : null },
      uTexMat: { value: textureMatrix }, uRes: { value: size.clone() }, uUseRT: { value: hi ? 1 : 0 },
    };
    const api = { reflectionY: 0, enabled: true };

    function surface(geometry, opts = {}) {
      const P = Object.assign({}, PRESETS[opts.preset || 'pool'], opts);
      const u = Object.assign({}, sky || {
        uSunDir: { value: new T.Vector3(0.3, 0.8, 0.2).normalize() }, uZenith: { value: new T.Color(0x3f78c0) }, uHorizon: { value: new T.Color(0xbfd6e8) },
        uGround: { value: new T.Color(0x6c6a62) }, uSunColor: { value: new T.Color(0xfff2dc) }, uNight: { value: 0 }, uTime: time,
      }, shared, {
        uShallow: { value: new T.Color(P.shallow).convertSRGBToLinear() }, uDeep: { value: new T.Color(P.deep).convertSRGBToLinear() }, uDepth: { value: P.depth },
        uWave: { value: P.wave }, uChop: { value: P.chop }, uOpacity: { value: P.opacity }, uFlow: { value: new T.Vector2(P.flow[0], P.flow[1]) },
        uFoam: { value: P.foam }, uLights: { value: 0 },
      });
      const SKY = (lighting && lighting.SKY_GLSL) || OutdoorLighting.SKY_GLSL;
      const mat = new T.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: true, fog: true,
        vertexShader: `
          uniform mat4 uTexMat; varying vec3 vW; varying vec4 vMirror; varying vec2 vUv;
          #include <fog_pars_vertex>
          void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vUv = uv; vMirror = uTexMat * w;
            vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: SKY + CAUSTIC_GLSL + `
          uniform sampler2D uNormal; uniform sampler2D uRefl; uniform sampler2D uRefr; uniform vec2 uRes; uniform float uUseRT;
          uniform vec3 uShallow; uniform vec3 uDeep; uniform float uDepth; uniform float uWave; uniform float uChop; uniform float uOpacity;
          uniform vec2 uFlow; uniform float uFoam; uniform float uLights;
          varying vec3 vW; varying vec4 vMirror; varying vec2 vUv;
          #include <fog_pars_fragment>
          vec3 waterNormal(vec2 p){
            vec2 f = uFlow * uTime;
            vec3 a = texture2D(uNormal, p * 0.11 / uWave + f * 0.35 + vec2(uTime * 0.012, uTime * 0.007)).xyz * 2.0 - 1.0;
            vec3 b = texture2D(uNormal, p * 0.27 / uWave + f * 0.8 - vec2(uTime * 0.017, -uTime * 0.013)).xyz * 2.0 - 1.0;
            vec3 c = texture2D(uNormal, p * 0.9 / uWave + f * 1.3 + vec2(uTime * 0.05, uTime * 0.04)).xyz * 2.0 - 1.0;
            vec3 n = a * 0.5 + b * 0.35 + c * 0.25 * (1.0 + uFoam);
            return normalize(vec3(n.x * uChop, 1.0, n.y * uChop));
          }
          void main(){
            vec3 V = normalize(cameraPosition - vW), N = waterNormal(vW.xz);
            float cosT = max(dot(V, vec3(0.0, 1.0, 0.0)), 0.02);
            float F = 0.02 + 0.98 * pow(1.0 - max(dot(V, N), 0.0), 5.0);
            vec3 R = reflect(-V, N); R.y = abs(R.y);
            vec3 refl = skyColor(R);
            if (uUseRT > 0.5) { vec2 mc = vMirror.xy / vMirror.w + N.xz * 0.03; vec4 rc = texture2D(uRefl, mc); refl = mix(refl, rc.rgb, 0.85); }
            float path = uDepth / cosT;                                      // view path length through the water
            float absorb = 1.0 - exp(-path * 0.55);
            vec3 body = mix(uShallow, uDeep, clamp(absorb, 0.0, 1.0));
            float night = uNight;
            body *= mix(vec3(1.0), vec3(0.22, 0.3, 0.42), night);
            body += uLights * night * vec3(0.10, 0.45, 0.65) * (0.6 + 0.4 * wCaustic(vW.xz * 0.6, uTime * 0.6));
            vec3 col; float alpha;
            if (uUseRT > 0.5) {
              vec2 sc = gl_FragCoord.xy / uRes + N.xz * 0.025;
              vec3 under = texture2D(uRefr, sc).rgb;
              vec3 trans = mix(under * mix(vec3(1.0), uShallow * 1.2, 0.55), body, clamp(absorb * (1.0 - uOpacity * 0.3) + uOpacity * 0.35, 0.0, 1.0));
              col = mix(trans, refl, F); alpha = 1.0;
            } else {
              col = mix(body, refl, F);
              alpha = clamp(mix(uOpacity * (0.6 + absorb * 0.5), 1.0, F), 0.0, 1.0);
            }
            vec3 H = normalize(uSunDir + V);
            float spec = pow(max(dot(N, H), 0.0), 420.0) * 6.0 + pow(max(dot(N, H), 0.0), 60.0) * 0.25;
            col += uSunColor * spec * (1.0 - night) * smoothstep(0.0, 0.1, uSunDir.y);
            if (uFoam > 0.0) {
              float fo = texture2D(uNormal, vW.xz * 1.7 + vec2(uTime * 0.31, -uTime * 0.27)).r * texture2D(uNormal, vW.xz * 2.9 - vec2(uTime * 0.23, uTime * 0.36)).g;
              fo = smoothstep(0.32, 0.55, fo) * uFoam;
              col = mix(col, vec3(0.95) * (1.0 - night * 0.6), fo); alpha = max(alpha, fo);
            }
            gl_FragColor = vec4(col, alpha);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
            #include <fog_fragment>
          }`,
      });
      mat.uniforms = Object.assign(mat.uniforms, T.UniformsLib.fog);
      mat.extensions = { derivatives: false };
      const m = new T.Mesh(geometry, mat); m.receiveShadow = false; m.castShadow = false; m.renderOrder = 1; m.userData.water = true; m.userData.noMerge = true;
      m.name = 'water:' + (opts.preset || 'pool');
      surfaces.push(m);
      return m;
    }

    // Patch a lit material so fragments below waterY get absorbed (depth) and receive moving caustics.
    function underwater(material, { waterY = 0, tint = 0x2a8fb0, clarity = 0.6, caustics = 1 } = {}) {
      const m = material.clone(); m.userData = Object.assign({}, material.userData, { underwater: true });
      const uw = { uWY: { value: waterY }, uTint: { value: new T.Color(tint).convertSRGBToLinear() }, uClar: { value: clarity }, uCa: { value: caustics } };
      m.userData.uwUniforms = uw;
      m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, uw, { uTime: time });
        if (sky) { sh.uniforms.uNight = sky.uNight; } else sh.uniforms.uNight = { value: 0 };
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vUwW;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvUwW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vUwW; uniform float uWY; uniform vec3 uTint; uniform float uClar; uniform float uCa; uniform float uTime; uniform float uNight;\n' + CAUSTIC_GLSL)
          .replace('#include <dithering_fragment>', `#include <dithering_fragment>
            float dd = uWY - vUwW.y;
            if (dd > 0.0) {
              float k = 1.0 - exp(-dd * (1.6 - uClar));
              float ca = wCaustic(vUwW.xz * 0.9, uTime * 0.8) * exp(-dd * 0.35) * uCa * (1.0 - uNight * 0.9);
              gl_FragColor.rgb = mix(gl_FragColor.rgb * (1.0 + ca * 0.55), uTint * (0.55 - uNight * 0.4), clamp(k * 0.55, 0.0, 0.85));
            }`);
      };
      m.customProgramCacheKey = () => 'uw' + (material.customProgramCacheKey ? material.customProgramCacheKey() : '');
      return m;
    }

    // GPU parabolic jets: positions are computed in the vertex shader from (origin, velocity, phase).
    function jets(list, { color = 0xe8f6ff, size = 0.09, count = 70, gravity = 9.81, life = null } = {}) {
      const n = list.length * count, P = new Float32Array(n * 3), Vv = new Float32Array(n * 3), Ph = new Float32Array(n * 2);
      let k = 0;
      for (const j of list) for (let i = 0; i < count; i++, k++) {
        const s = j.spread || 0.04, a = Math.random() * 6.283, r = Math.random() * s;
        P.set(j.p, k * 3); Vv.set([j.v[0] + Math.cos(a) * r * j.v[1], j.v[1] * (0.94 + Math.random() * 0.08), j.v[2] + Math.sin(a) * r * j.v[1]], k * 3);
        const tl = life || (2 * j.v[1] / gravity) * 1.05 + 0.05; Ph[k * 2] = Math.random(); Ph[k * 2 + 1] = tl;
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('vel', new T.BufferAttribute(Vv, 3)); g.setAttribute('ph', new T.BufferAttribute(Ph, 2));
      const mat = new T.ShaderMaterial({
        uniforms: { uTime: time, uG: { value: gravity }, uSize: { value: size }, uMap: { value: dotTex }, uColor: { value: new T.Color(color) }, uOn: { value: 1 } },
        transparent: true, depthWrite: false,
        vertexShader: `attribute vec3 vel; attribute vec2 ph; uniform float uTime; uniform float uG; uniform float uSize; varying float vA;
          void main(){ float t = fract(uTime / ph.y + ph.x) * ph.y; vec3 p = position + vel * t + vec3(0.0, -0.5 * uG * t * t, 0.0);
            vA = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(ph.y * 0.82, ph.y, t));
            vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uSize * (1.0 + t * 0.8) * 900.0 / -mv.z; }`,
        fragmentShader: `uniform sampler2D uMap; uniform vec3 uColor; uniform float uOn; varying float vA;
          void main(){ vec4 c = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(uColor, c.a * vA * 0.75 * uOn); }`,
      });
      const pts = new T.Points(g, mat); pts.frustumCulled = false; pts.userData.noMerge = true; pts.name = 'jets'; jetsList.push(pts);
      return pts;
    }
    function bubbles(radius = 1, { count = 260, height = 0.12, color = 0xffffff } = {}) {
      const list = []; for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283, r = radius * (0.35 + 0.55 * ((i * 7) % 5) / 5); list.push({ p: [Math.cos(a) * r, -0.05, Math.sin(a) * r], v: [0, 1.0, 0], spread: 0.6 }); }
      return jets(list, { color, size: 0.05, count: Math.ceil(count / 14), gravity: 9.81 * (1 / (height * 4)), life: 0.35 });
    }
    function sheet(width, height, { color = 0xe6f4f8, speed = 1.6, opacity = 0.7 } = {}) {
      const geo = new T.PlaneGeometry(width, height, 1, 8);
      const mat = new T.ShaderMaterial({
        uniforms: { uTime: time, uMap: { value: streakTex }, uColor: { value: new T.Color(color) }, uSpeed: { value: speed }, uOp: { value: opacity }, uAsp: { value: width / Math.max(0.2, height) } },
        transparent: true, depthWrite: false, side: T.DoubleSide,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; vec3 p = position; p.z += sin(uv.y * 3.14) * 0.02; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
        fragmentShader: `uniform sampler2D uMap; uniform vec3 uColor; uniform float uTime; uniform float uSpeed; uniform float uOp; uniform float uAsp; varying vec2 vUv;
          void main(){ vec2 a = vec2(vUv.x * uAsp * 2.0, vUv.y * 0.6 + uTime * uSpeed * 0.5); vec2 b = vec2(vUv.x * uAsp * 3.1 + 0.37, vUv.y * 0.9 + uTime * uSpeed * 0.8);
            float s = texture2D(uMap, a).r * 0.6 + texture2D(uMap, b).r * 0.6; float foot = smoothstep(0.25, 0.0, vUv.y);
            gl_FragColor = vec4(uColor, clamp(s * uOp + foot * 0.5, 0.0, 0.95)); }`,
      });
      const m = new T.Mesh(geo, mat); m.userData.noMerge = true; m.name = 'cascade'; return m;
    }

    // Planar reflection + refraction capture (quality 'high' only).
    const plane = new T.Plane(), clipPlane = new T.Vector4(), q = new T.Vector4();
    const view = new T.Vector3(), target = new T.Vector3(), lookAt = new T.Vector3(), rot = new T.Matrix4(), normal = new T.Vector3(0, 1, 0);
    function update(dt, camera) {
      time.value += dt;
      if (!hi || !camera || !surfaces.length || !api.enabled) return;
      const visible = surfaces.filter(s => s.visible && s.parent);
      if (!visible.length) return;
      renderer.getDrawingBufferSize(size);
      if (reflRT.width !== (size.x >> 1)) { reflRT.setSize(size.x >> 1, size.y >> 1); refrRT.setSize(size.x >> 1, size.y >> 1); }
      shared.uRes.value.copy(size);
      const y = api.reflectionY;
      visible.forEach(s => s.visible = false); jetsList.forEach(j => j.visible = false);
      const prevTarget = renderer.getRenderTarget(), prevXR = renderer.xr.enabled, prevShadow = renderer.shadowMap.autoUpdate;
      renderer.xr.enabled = false; renderer.shadowMap.autoUpdate = false;
      // reflection: mirror the camera about y = reflectionY
      if (camera.position.y > y + 0.05) {
        mirrorCam.copy(camera); mirrorCam.position.y = 2 * y - camera.position.y;
        camera.getWorldDirection(view); lookAt.copy(camera.position).add(view); lookAt.y = 2 * y - lookAt.y;
        mirrorCam.up.set(0, 1, 0).applyQuaternion(camera.quaternion); mirrorCam.up.y *= -1; mirrorCam.lookAt(lookAt);
        mirrorCam.updateMatrixWorld(); mirrorCam.projectionMatrix.copy(camera.projectionMatrix);
        textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
        textureMatrix.multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse);
        // oblique near plane clipping (Lengyel) so nothing below the water shows in the reflection
        plane.setFromNormalAndCoplanarPoint(normal, target.set(0, y, 0)); plane.applyMatrix4(mirrorCam.matrixWorldInverse);
        clipPlane.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
        const pm = mirrorCam.projectionMatrix;
        q.x = (Math.sign(clipPlane.x) + pm.elements[8]) / pm.elements[0]; q.y = (Math.sign(clipPlane.y) + pm.elements[9]) / pm.elements[5]; q.z = -1.0; q.w = (1.0 + pm.elements[10]) / pm.elements[14];
        clipPlane.multiplyScalar(2.0 / clipPlane.dot(q));
        pm.elements[2] = clipPlane.x; pm.elements[6] = clipPlane.y; pm.elements[10] = clipPlane.z + 1.0; pm.elements[14] = clipPlane.w;
        renderer.setRenderTarget(reflRT); renderer.clear(); renderer.render(scene, mirrorCam);
        shared.uUseRT.value = 1;
      }
      renderer.setRenderTarget(refrRT); renderer.clear(); renderer.render(scene, camera);
      renderer.setRenderTarget(prevTarget); renderer.xr.enabled = prevXR; renderer.shadowMap.autoUpdate = prevShadow;
      visible.forEach(s => s.visible = true); jetsList.forEach(j => j.visible = true);
    }
    function setNightLights(on) { surfaces.forEach(s => { if (s.material.uniforms.uLights) s.material.uniforms.uLights.value = s.userData.lit ? (on ? 1 : 0) : 0; }); }
    function forget(root) { root.traverse(o => { let i = surfaces.indexOf(o); if (i >= 0) surfaces.splice(i, 1); i = jetsList.indexOf(o); if (i >= 0) jetsList.splice(i, 1); }); }
    return Object.assign(api, { surface, underwater, jets, bubbles, sheet, update, setNightLights, forget, time, presets: PRESETS, surfaces, quality, normalTexture: normalTex });
  }

  global.WaterEngine = { version: '1.0.0', create, PRESETS };
})(window);
