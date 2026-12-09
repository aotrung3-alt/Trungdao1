/*
 * outdoor-lighting.js — sky, sun, environment and landscape lighting for outdoor amenities (three.js r128).
 *
 *   const L = OutdoorLighting.create({ renderer, scene, quality: 'high'|'medium'|'low', northDeg: 0 })
 *   L.setTime(hours)            0–24; sun path, sky colours, exposure, night lights fade in/out automatically
 *   L.setSunAzimuth(deg)        rotate the sun path (site orientation)
 *   L.fitShadows(box3)          fit the sun shadow frustum to a world box (flycam)
 *   L.followShadows(camera, r)  keep a crisp shadow window of radius r around the camera (walk mode)
 *   L.sync(root)                collect light fixtures (objects with userData.fixture) under root
 *   L.update(dt, camera)        assigns the pooled real lights to the nearest fixtures, sky follows camera
 *   L.uniforms                  shared sky uniforms (water-engine reflects the same sky)
 *
 * Night lighting uses a fixed pool of real PointLights (8 high / 6 medium / 3 low) re-assigned to the
 * fixtures nearest the camera, plus cheap emissive lamps and additive "light pool" decals on the ground for
 * every fixture. The number of lights never changes, so shaders are compiled once.
 */
(function (global) {
  'use strict';
  const T = THREE;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerpC = (a, b, t) => new T.Color(a).lerp(new T.Color(b), t);

  // Shared GLSL: sky radiance for a direction. Used by the dome and by water reflections.
  const SKY_GLSL = /* glsl */`
    uniform vec3 uSunDir; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uGround; uniform vec3 uSunColor;
    uniform float uNight; uniform float uTime;
    float h31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
    float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
      float a = h31(vec3(i,1.0)), b = h31(vec3(i+vec2(1,0),1.0)), c = h31(vec3(i+vec2(0,1),1.0)), d = h31(vec3(i+vec2(1,1),1.0));
      return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
    vec3 skyColor(vec3 d){
      float y = d.y;
      vec3 col = mix(uHorizon, uZenith, pow(clamp(y, 0.0, 1.0), 0.45));
      col = mix(col, uGround, smoothstep(0.0, -0.12, y));
      float s = max(dot(d, uSunDir), 0.0);
      col += uSunColor * (pow(s, 6.0) * 0.18 + pow(s, 64.0) * 0.6) * (1.0 - uNight);
      if (y > 0.0) {                                             // soft cumulus band
        vec2 cp = d.xz / (y + 0.12) * 1.6 + vec2(uTime * 0.004, 0.0);
        float c = vnoise(cp) * 0.6 + vnoise(cp * 2.3) * 0.3 + vnoise(cp * 5.1) * 0.1;
        c = smoothstep(0.55, 0.8, c) * smoothstep(0.0, 0.25, y);
        vec3 cc = mix(vec3(1.0), uSunColor, 0.35) * (1.0 - uNight * 0.85) + uHorizon * 0.2;
        col = mix(col, cc, c * 0.75);
      }
      return col;
    }`;

  function create({ renderer, scene, quality = 'high', northDeg = 0, shadowSize } = {}) {
    const Q = { high: { lights: 8, shadow: 4096, decals: true }, medium: { lights: 6, shadow: 2048, decals: true }, low: { lights: 3, shadow: 1024, decals: true } }[quality] || {};
    const uniforms = {
      uSunDir: { value: new T.Vector3(0.3, 0.8, 0.2).normalize() }, uZenith: { value: new T.Color() }, uHorizon: { value: new T.Color() },
      uGround: { value: new T.Color() }, uSunColor: { value: new T.Color() }, uNight: { value: 0 }, uTime: { value: 0 },
    };
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.outputEncoding = T.sRGBEncoding;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.physicallyCorrectLights = false;

    // ---- sky dome (follows the camera, never clipped)
    const skyMat = new T.ShaderMaterial({
      uniforms, side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: SKY_GLSL + `
        varying vec3 vDir;
        void main(){ vec3 d = normalize(vDir); vec3 c = skyColor(d);
          if (uNight > 0.01 && d.y > 0.0) { vec3 q = floor(d * 420.0); float st = step(0.9975, h31(q)); c += vec3(st) * uNight * 0.9 * d.y; }
          float s = max(dot(d, uSunDir), 0.0); c += uSunColor * smoothstep(0.9993, 0.9997, s) * 8.0 * (1.0 - uNight);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`,
    });
    const sky = new T.Mesh(new T.SphereGeometry(1, 48, 24), skyMat); sky.scale.setScalar(4000); sky.frustumCulled = false; sky.renderOrder = -10; sky.name = 'sky';
    scene.add(sky);

    // ---- sun, sky fill
    const sun = new T.DirectionalLight(0xffffff, 2.6); sun.castShadow = true;
    const ss = shadowSize || Q.shadow || 2048; sun.shadow.mapSize.set(ss, ss); sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.03;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 900; scene.add(sun, sun.target);
    const hemi = new T.HemisphereLight(0xcfe3ff, 0x6c6450, 0.55); scene.add(hemi);
    const fog = new T.Fog(0xcfd8de, 250, 2400); scene.fog = fog;

    // ---- environment (PMREM of a sky-only scene)
    const envScene = new T.Scene(), envSky = new T.Mesh(new T.SphereGeometry(1, 32, 16), skyMat); envSky.scale.setScalar(100); envScene.add(envSky);
    const pmrem = new T.PMREMGenerator(renderer); let envRT = null;
    function refreshEnv() { if (envRT) envRT.dispose(); envRT = pmrem.fromScene(envScene, 0.02); scene.environment = envRT.texture; }

    // ---- night fixtures: pooled real lights + emissive lamps + ground light-pool decals
    const fixtures = [], pool = [];
    for (let i = 0; i < (Q.lights || 6); i++) { const l = new T.PointLight(0xffd8a8, 0, 12, 2); l.castShadow = false; scene.add(l); pool.push(l); }
    const decalTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
    const decalMat = new T.MeshBasicMaterial({ map: decalTex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, vertexColors: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 });
    const decalGeo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    let decals = null, night = 0, lampMats = new Set(), hours = 12, sunAz = 135 + northDeg, dirty = true, poolTimer = 0;

    function sync(root) {
      fixtures.length = 0; lampMats = new Set();
      root.updateMatrixWorld(true);
      root.traverse(o => {
        if (o.userData.fixture) { const f = o.userData.fixture; fixtures.push({ obj: o, pos: new T.Vector3().setFromMatrixPosition(o.matrixWorld), color: new T.Color(f.color || 0xffd6a0), intensity: f.intensity || 1, range: f.range || 8, pool: f.pool != null ? f.pool : (f.range || 8) * 0.45, up: !!f.up }); }
        if (o.material) for (const m of [].concat(o.material)) if (m.userData && m.userData.lamp) lampMats.add(m);
      });
      if (decals) { scene.remove(decals); decals.dispose && decals.dispose(); decals = null; }
      const withPool = fixtures.filter(f => f.pool > 0.2);
      if (Q.decals && withPool.length) {
        decals = new T.InstancedMesh(decalGeo, decalMat, withPool.length); decals.name = 'lightPools'; decals.frustumCulled = false; decals.renderOrder = 2;
        const m = new T.Matrix4(), c = new T.Color();
        withPool.forEach((f, i) => {
          const gy = f.groundY != null ? f.groundY : (f.obj.userData.fixture.groundY != null ? f.obj.userData.fixture.groundY + f.pos.y - f.obj.position.y : null);
          m.makeScale(f.pool * 2, 1, f.pool * 2); m.setPosition(f.pos.x, (f.obj.userData.fixture.groundWorldY != null ? f.obj.userData.fixture.groundWorldY : 0) + 0.02, f.pos.z);
          if (f.obj.userData.fixture.decalY != null) m.elements[13] = f.obj.userData.fixture.decalY;
          decals.setMatrixAt(i, m); decals.setColorAt(i, c.copy(f.color).multiplyScalar(0.55 * f.intensity));
        });
        scene.add(decals);
      }
      apply();
    }
    // Decals are placed at the fixture's ground: modules set userData.fixture.ground (local y of ground below lamp).
    function fixGround(root) {
      root.traverse(o => { const f = o.userData.fixture; if (!f) return; const p = new T.Vector3().setFromMatrixPosition(o.matrixWorld); f.decalY = p.y - (f.height != null ? f.height : p.y) + 0.02; });
    }

    function apply() {
      const t = hours, elev = Math.sin(((t - 6) / 12) * Math.PI);              // -1..1, 0 at 6h/18h
      const az = ((sunAz + (t - 12) * 15) * Math.PI) / 180, el = Math.asin(clamp(elev * 0.92, -1, 1));
      const dir = new T.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();
      const day = smooth(-0.08, 0.25, elev), golden = smooth(0.35, 0.02, elev) * smooth(-0.12, 0.05, elev);
      night = 1 - smooth(-0.15, 0.02, elev);
      uniforms.uSunDir.value.copy(dir.y > -0.05 ? dir : new T.Vector3(-dir.x, 0.35, -dir.z).normalize());
      uniforms.uZenith.value.copy(lerpC(0x0a1020, 0x3f78c0, day)).lerp(new T.Color(0x4a5f8a), golden * 0.5);
      uniforms.uHorizon.value.copy(lerpC(0x1a2236, 0xbfd6e8, day)).lerp(new T.Color(0xf2a868), golden * 0.85);
      uniforms.uGround.value.copy(lerpC(0x0c0e12, 0x6c6a62, day));
      uniforms.uSunColor.value.copy(lerpC(0xff7a3a, 0xfff2dc, smooth(0.0, 0.5, elev)));
      ['uZenith', 'uHorizon', 'uGround', 'uSunColor'].forEach(k => uniforms[k].value.convertSRGBToLinear());
      uniforms.uNight.value = night;
      sun.color.copy(uniforms.uSunColor.value).convertLinearToSRGB(); sun.intensity = 2.1 * smooth(-0.02, 0.2, elev);
      sun.visible = sun.intensity > 0.01; sun.position.copy(sun.target.position).addScaledVector(dir, 400);
      hemi.color.copy(lerpC(0x24324e, 0xcfe3ff, day)); hemi.groundColor.copy(lerpC(0x101014, 0x6c6450, day)); hemi.intensity = 0.3 + 0.22 * day;
      fog.color.copy(uniforms.uHorizon.value).convertLinearToSRGB(); fog.near = 200 + 400 * day; fog.far = 1600 + 1200 * day;
      renderer.toneMappingExposure = 0.9 + night * 0.6;
      for (const m of lampMats) m.emissiveIntensity = (m.userData.lampI || 1) * (0.06 + night * 1.0);
      if (decals) decals.visible = night > 0.05, decalMat.opacity = night;
      dirty = true;
      refreshEnv();
    }

    const tmp = new T.Vector3();
    function update(dt, camera) {
      uniforms.uTime.value += dt;
      if (camera) sky.position.copy(camera.position);
      poolTimer -= dt;
      if (poolTimer <= 0 || dirty) {
        poolTimer = 0.35; dirty = false;
        if (night < 0.05 || !fixtures.length || !camera) pool.forEach(l => { l.intensity = 0; });
        else {
          const cp = camera.position;
          const near = fixtures.map(f => [f, f.pos.distanceToSquared(cp) / (f.intensity * f.range)]).sort((a, b) => a[1] - b[1]);
          pool.forEach((l, i) => {
            const f = near[i] && near[i][0];
            if (!f) { l.intensity = 0; return; }
            l.position.copy(f.pos); if (f.up) l.position.y += 0.4; else l.position.y -= 0.15;
            l.color.copy(f.color); l.distance = f.range; l.intensity = f.intensity * night * 1.4;
          });
        }
      }
    }
    function fitShadows(box) {
      const c = box.getCenter(new T.Vector3()), r = box.getSize(tmp).length() * 0.5 + 4 + box.max.y * 1.2;
      sun.target.position.copy(c); const cam = sun.shadow.camera;
      cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 1; cam.far = 400 + r * 2; cam.updateProjectionMatrix();
      sun.position.copy(c).addScaledVector(uniforms.uSunDir.value, 200 + r);
    }
    function followShadows(camera, r = 40) {
      const c = camera.position.clone(); c.y = 0; const cam = sun.shadow.camera;
      const texel = (2 * r) / sun.shadow.mapSize.x; c.x = Math.round(c.x / texel) * texel; c.z = Math.round(c.z / texel) * texel;
      sun.target.position.copy(c); cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.far = 600; cam.updateProjectionMatrix();
      sun.position.copy(c).addScaledVector(uniforms.uSunDir.value, 250);
    }
    apply();
    return {
      sun, hemi, sky, fog, uniforms, SKY_GLSL,
      setTime(h) { hours = ((h % 24) + 24) % 24; apply(); }, getTime: () => hours,
      setSunAzimuth(deg) { sunAz = deg; apply(); },
      isNight: () => night > 0.5, nightFactor: () => night,
      sync(root) { fixGround(root); sync(root); }, update, fitShadows, followShadows, refreshEnv,
      fixtures: () => fixtures.length,
      dispose() { scene.remove(sky, sun, sun.target, hemi); pool.forEach(l => scene.remove(l)); if (decals) scene.remove(decals); if (envRT) envRT.dispose(); pmrem.dispose(); },
    };
  }

  global.OutdoorLighting = { version: '1.0.0', create, SKY_GLSL };
})(window);
